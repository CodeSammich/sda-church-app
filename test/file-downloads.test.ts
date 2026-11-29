import { Directory, File } from 'expo-file-system';
import { getNetworkStateAsync } from 'expo-network';
import {
  DownloadSizeError,
  downloadFile,
  isDownloadingInto,
  isPhoneOffline,
} from '@/services/FileDownloads';
import { mockFiles, mockFileSizes } from './helpers/file-system-mock';

// Cases mutation testing (#600, area 5) showed unchecked in the phone's own downloader.

jest.mock('expo-network', () => ({ getNetworkStateAsync: jest.fn() }));

type Options = { signal?: AbortSignal; onProgress?: (progress: { bytesWritten: number; totalBytes: number }) => void };

const folder = () => new Directory('document', 'audio');
const filesIn = () => [...mockFiles.keys()].sort();

/** A download that writes `size` bytes after reporting each progress, or fails if its signal aborts. */
const serve = (size: number, progress: { bytesWritten: number; totalBytes: number }[] = []) =>
  jest.spyOn(File, 'downloadFileAsync').mockImplementation((async (_url: string, destination: File, options: Options) => {
    for (const each of progress) options.onProgress?.(each);
    await Promise.resolve();
    if (options.signal?.aborted) throw new Error('aborted');
    mockFiles.set(destination.uri, 'x');
    mockFileSizes.set(destination.uri, size);
    return destination;
  }) as unknown as typeof File.downloadFileAsync);

describe('downloading a file', () => {
  it('writes into a part file, keeps the file by its name, and asks for the folder and an idempotent download', async () => {
    const create = jest.spyOn(Directory.prototype, 'create');
    const uris: string[] = [];
    const download = serve(500);
    download.mockImplementationOnce((async (_url: string, destination: File) => {
      uris.push(destination.uri);
      mockFiles.set(destination.uri, 'x');
      mockFileSizes.set(destination.uri, 500);
      return destination;
    }) as unknown as typeof File.downloadFileAsync);
    const file = await downloadFile('https://example.org/a.mp3', folder(), 'a.mp3');

    expect(file.uri).toBe('document/audio/a.mp3');
    expect(filesIn()).toEqual(['document/audio/a.mp3']);
    expect(create).toHaveBeenCalledWith({ intermediates: true, idempotent: true });
    expect(uris).toEqual([expect.stringMatching(/^document\/audio\/a\.mp3\.\d+\.part$/)]);
    expect(download).toHaveBeenCalledWith('https://example.org/a.mp3', expect.anything(), expect.objectContaining({ idempotent: true }));
  });

  it('keeps a file of exactly the smallest or largest size, and turns down one byte outside', async () => {
    const range = { min: 100, max: 200 };
    for (const size of [100, 200]) {
      serve(size);
      await expect(downloadFile('https://example.org/a', folder(), `ok${size}`, { sizeRange: range })).resolves.toBeDefined();
    }
    for (const size of [99, 201]) {
      serve(size);
      const error = await downloadFile('https://example.org/a', folder(), `bad${size}`, { sizeRange: range }).catch((e) => e);
      expect(error).toBeInstanceOf(DownloadSizeError);
      expect(error.bytes).toBe(size);
      expect(error.name).toBe('DownloadSizeError');
      expect(error.message).toBe(`The download's size, ${size} bytes, isn't the file's`);
    }
    // Nothing but the two kept files is left, not even a part file.
    expect(filesIn()).toEqual(['document/audio/ok100', 'document/audio/ok200']);
  });

  it('stops a download that grows past the largest size, but not one that reaches it', async () => {
    const range = { min: 1, max: 200 };
    serve(150, [{ bytesWritten: 200, totalBytes: -1 }]);
    await expect(downloadFile('https://example.org/a', folder(), 'at-max', { sizeRange: range })).resolves.toBeDefined();

    serve(150, [{ bytesWritten: 10, totalBytes: 201 }]);
    const error = await downloadFile('https://example.org/a', folder(), 'over', { sizeRange: range }).catch((e) => e);
    expect(error).toBeInstanceOf(DownloadSizeError);
    expect(error.bytes).toBe(201);
    expect(filesIn()).toEqual(['document/audio/at-max']);
  });

  it('reports progress at most every 100 ms, and at exactly 100 ms', async () => {
    const now = jest.spyOn(Date, 'now');
    // First read names the part file; the rest are progress reports.
    now.mockReturnValueOnce(1_000);
    for (const time of [1_500, 1_550, 1_600, 1_699, 1_700]) now.mockReturnValueOnce(time);
    now.mockReturnValue(9_999);
    const progress = [1, 2, 3, 4, 5].map((bytesWritten) => ({ bytesWritten, totalBytes: 10 }));
    serve(5, progress);
    const seen = jest.fn();

    await downloadFile('https://example.org/a', folder(), 'a', { onProgress: seen });

    expect(seen.mock.calls.map(([each]) => each.bytesWritten)).toEqual([1, 3, 5]);
  });

  it('shares one download between requests for the same file, and lets go of a listener when it ends', async () => {
    let finish!: () => void;
    const download = jest.spyOn(File, 'downloadFileAsync').mockImplementation((async (_url: string, destination: File) => {
      await new Promise<void>((resolve) => (finish = resolve));
      mockFiles.set(destination.uri, 'x');
      return destination;
    }) as unknown as typeof File.downloadFileAsync);
    const first = jest.fn();
    const second = jest.fn();

    const one = downloadFile('https://example.org/a', folder(), 'shared', { onProgress: first });
    const two = downloadFile('https://example.org/a', folder(), 'shared', { onProgress: second });
    expect(download).toHaveBeenCalledTimes(1);
    finish();
    await Promise.all([one, two]);
    download.mockClear();

    // A later request starts a new download, which doesn't call the old listeners.
    const next = serve(1, [{ bytesWritten: 1, totalBytes: 1 }]);
    next.mockClear();
    await downloadFile('https://example.org/a', folder(), 'shared');
    expect(next).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
  });

  it('gives a second listener the progress of a download already under way', async () => {
    let report!: (bytes: number) => void;
    let finish!: () => void;
    jest.spyOn(File, 'downloadFileAsync').mockImplementation((async (_url: string, destination: File, options: Options) => {
      report = (bytes) => options.onProgress?.({ bytesWritten: bytes, totalBytes: 100 });
      await new Promise<void>((resolve) => (finish = resolve));
      mockFiles.set(destination.uri, 'x');
      return destination;
    }) as unknown as typeof File.downloadFileAsync);
    const late = jest.fn();
    const one = downloadFile('https://example.org/a', folder(), 'late');
    const two = downloadFile('https://example.org/a', folder(), 'late', { onProgress: late });
    report(40);
    finish();
    await Promise.all([one, two]);
    expect(late).toHaveBeenCalledWith({ bytesWritten: 40, totalBytes: 100 });
  });

  it('stops when its signal aborts, before or during the download, and starts afresh afterwards', async () => {
    serve(5);
    const before = new AbortController();
    before.abort();
    await expect(downloadFile('https://example.org/a', folder(), 'before', { signal: before.signal })).rejects.toThrow('aborted');

    let aborted = false;
    jest.spyOn(File, 'downloadFileAsync').mockImplementation((async (_url: string, _destination: File, options: Options) => {
      await new Promise<void>((_resolve, reject) =>
        options.signal?.addEventListener('abort', () => {
          aborted = true;
          reject(new Error('stopped'));
        }),
      );
    }) as unknown as typeof File.downloadFileAsync);
    const during = new AbortController();
    const running = downloadFile('https://example.org/a', folder(), 'during', { signal: during.signal });
    during.abort();
    await expect(running).rejects.toThrow('stopped');
    expect(aborted).toBe(true);

    // The stopped download isn't shared with the next request.
    const again = serve(5);
    again.mockClear();
    await expect(downloadFile('https://example.org/a', folder(), 'during')).resolves.toBeDefined();
    expect(again).toHaveBeenCalledTimes(1);
    expect(filesIn()).toEqual(['document/audio/during']);
  });

  it('knows a folder has a download under way, however its address ends, and stops knowing after', async () => {
    let finish!: () => void;
    jest.spyOn(File, 'downloadFileAsync').mockImplementation((async (_url: string, destination: File) => {
      await new Promise<void>((resolve) => (finish = resolve));
      mockFiles.set(destination.uri, 'x');
      return destination;
    }) as unknown as typeof File.downloadFileAsync);
    const running = downloadFile('https://example.org/a', folder(), 'busy');

    expect(isDownloadingInto(folder())).toBe(true);
    expect(isDownloadingInto(new Directory('document', 'audio/'))).toBe(true);
    expect(isDownloadingInto(new Directory('document', 'other'))).toBe(false);
    expect(isDownloadingInto(new Directory('document'))).toBe(true);
    expect(isDownloadingInto(new Directory('document', 'aud'))).toBe(false);
    finish();
    await running;
    expect(isDownloadingInto(folder())).toBe(false);
  });
});

describe('asking whether the phone is offline', () => {
  const network = getNetworkStateAsync as jest.Mock;
  it.each([
    [{ isConnected: false, isInternetReachable: true }, true],
    [{ isConnected: true, isInternetReachable: false }, true],
    [{ isConnected: true, isInternetReachable: true }, false],
    [{ isConnected: true }, false],
    [{}, false],
  ])('reads %p as offline: %p', async (state, offline) => {
    network.mockResolvedValue(state);
    await expect(isPhoneOffline()).resolves.toBe(offline);
  });

  it('assumes online when the phone cannot say', async () => {
    network.mockRejectedValue(new Error('no network module'));
    await expect(isPhoneOffline()).resolves.toBe(false);
  });
});
