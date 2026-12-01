import {
  deleteBibleAudio,
  downloadBibleAudio,
  getBibleAudioDownloadUrls,
  getBibleAudioDownloadsVersion,
  getBibleAudioScopeStatus,
  hasRoomForBibleAudio,
  isDownloadingBibleAudio,
  listDownloadedBibleAudio,
  loadBibleAudioDownloads,
  resetBibleAudioDownloadsForTests,
  setBibleAudioDownloadLanguage,
  stopBibleAudioDownload,
  subscribeBibleAudioDownloads,
} from '@/services/BibleAudioDownloads';
import { excludeFromBackup } from '@/modules/backup-exclusion';
import { File, Paths } from 'expo-file-system';
import { getNetworkStateAsync } from 'expo-network';
import { AppState, Platform } from 'react-native';
import { mockChapterFile } from './helpers/bible-audio-chapter-files';
import { mockFileSizes, mockFiles } from './helpers/file-system-mock';

// The download queue's moving parts (#600, area 5b): the order chapters start
// in, what a lost connection or a returning app does to them, retries, the
// phone's downloader being polled, and stopping. test/bible-audio-downloads.test.ts
// and test/bible-audio-system-downloads.test.ts cover the main paths; this file
// holds the harness for the rest. Two stand-ins:
//  - the in-app downloader (File.downloadFileAsync), whose downloads wait until
//    a test finishes or fails them, so the queue can be looked at mid-way;
//  - the phone's downloader (modules/bible-audio-downloads), which keeps its
//    tasks in memory, and is switched off by `phone.on = false`.
// AppState and network events are sent by calling the handlers the service
// registered.
jest.mock('expo-audio', () => ({ setAudioModeAsync: jest.fn() }));
jest.mock('@/modules/backup-exclusion', () => ({ excludeFromBackup: jest.fn(() => true) }));

type MockNetwork = { type?: string; isConnected?: boolean; isInternetReachable?: boolean };
const mockNetwork: { state: MockNetwork; listeners: Set<(state: MockNetwork) => void> } = {
  state: { type: 'WIFI', isConnected: true, isInternetReachable: true },
  listeners: new Set(),
};
jest.mock('expo-network', () => ({
  NetworkStateType: { CELLULAR: 'CELLULAR', WIFI: 'WIFI' },
  getNetworkStateAsync: jest.fn(async () => mockNetwork.state),
  addNetworkStateListener: jest.fn((listener: (state: MockNetwork) => void) => {
    mockNetwork.listeners.add(listener);
    return { remove: () => mockNetwork.listeners.delete(listener) };
  }),
}));

type Task = {
  id: string;
  path: string;
  mobileData: boolean;
  state: 'waiting' | 'running' | 'paused' | 'failed' | 'stopped';
  reason: 'wifi' | 'network' | 'retry' | 'paused' | null;
  bytesWritten: number;
  totalBytes: number;
};
type Enqueued = { id: string; url: string; path: string; fallbacks?: string[]; group?: string };
const tasks = new Map<string, Task>();
const mockSystem = {
  triesEverySource: false,
  enqueue: jest.fn(async (downloads: Enqueued[], mobileData: boolean) => {
    for (const { id, path } of downloads) {
      tasks.set(id, { id, path, mobileData, state: 'waiting', reason: null, bytesWritten: 0, totalBytes: -1 });
    }
  }),
  list: jest.fn(async () => [...tasks.values()].map(({ path, ...status }) => status)),
  cancel: jest.fn(async (ids: string[]) => {
    ids.forEach((id) => tasks.delete(id));
  }),
};
const phone = { on: true };
jest.mock('@/modules/bible-audio-downloads', () => ({ getBibleAudioSystemDownloads: () => (phone.on ? mockSystem : null) }));

const MANDARIN = 'cuv-mandarin';
const JUD = { kind: 'book', bookId: 'JUD' } as const;
const PHM = { kind: 'book', bookId: 'PHM' } as const;
const JHN = { kind: 'book', bookId: 'JHN' } as const;
const GOSPELS = { kind: 'section', sectionId: 'gospels' } as const;
const REQUESTS = 'document/bible-audio/requests.json';
const exclude = excludeFromBackup as jest.MockedFunction<typeof excludeFromBackup>;

// ---- The in-app downloader ----
type Pending = {
  url: string;
  /** "JUD/1" */
  label: string;
  signal: AbortSignal;
  progress: (bytesWritten: number) => void;
  finish: () => void;
  fail: () => void;
  settled: boolean;
};
let pending: Pending[] = [];
let autoFail = false;
const labelOf = (path: string) => {
  const [, book, chapter] = /([^/]+)\/(\d+)\.mp3\./.exec(path)!;
  return `${book}/${chapter}`;
};
const mockInApp = () =>
  jest
    .spyOn(File, 'downloadFileAsync')
    .mockImplementation((async (url: string, destination: File, options?: { onProgress?: Function; signal?: AbortSignal }) => {
      if (autoFail) throw new Error('HTTP 503');
      return new Promise<File>((resolve, reject) => {
        const entry: Pending = {
          url,
          label: labelOf(destination.uri),
          signal: options!.signal!,
          progress: (bytesWritten) => options?.onProgress?.({ bytesWritten, totalBytes: bytesWritten }),
          finish: () => {
            entry.settled = true;
            mockChapterFile(destination.uri, url);
            resolve(destination);
          },
          fail: () => {
            entry.settled = true;
            reject(new Error('The Internet connection appears to be offline.'));
          },
          settled: false,
        };
        options?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        pending.push(entry);
      });
    }) as unknown as typeof File.downloadFileAsync);
const open = () => pending.filter(({ settled }) => !settled);
const openLabels = () => open().map(({ label }) => label);
const started = () => pending.map(({ label }) => label);

const settle = async () => {
  for (let round = 0; round < 8; round += 1) await jest.advanceTimersByTimeAsync(0);
};
const status = (scope: Parameters<typeof getBibleAudioScopeStatus>[1], narrator = MANDARIN) =>
  getBibleAudioScopeStatus(narrator, scope);

// ---- Network and app events ----
const setNetwork = (state: MockNetwork) => {
  mockNetwork.state = state;
  mockNetwork.listeners.forEach((listener) => listener(state));
};
let appHandlers: ((state: string) => void)[] = [];
let appSubscriptionRemoved: jest.Mock;
const setAppState = (state: string) => {
  Object.defineProperty(AppState, 'currentState', { configurable: true, value: state, writable: true });
};
const appEvent = (state: string) => {
  setAppState(state);
  appHandlers.forEach((handler) => handler(state));
};

// ---- The phone's downloader ----
const poll = async (seconds = 1) => {
  for (let second = 0; second < seconds; second += 1) await jest.advanceTimersByTimeAsync(1_000);
};
const finish = (id: string) => {
  mockChapterFile(tasks.get(id)!.path);
  tasks.delete(id);
};
const lastEnqueue = () => mockSystem.enqueue.mock.lastCall!;
const setTask = (id: string, change: Partial<Task>) => Object.assign(tasks.get(id)!, change);

beforeEach(() => {
  jest.useFakeTimers();
  resetBibleAudioDownloadsForTests();
  tasks.clear();
  pending = [];
  autoFail = false;
  phone.on = true;
  mockSystem.triesEverySource = false;
  jest.clearAllMocks();
  mockNetwork.state = { type: 'WIFI', isConnected: true, isInternetReachable: true };
  mockNetwork.listeners.clear();
  exclude.mockReturnValue(true);
  setAppState('active');
  appHandlers = [];
  appSubscriptionRemoved = jest.fn();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, handler: (state: string) => void) => {
    appHandlers.push(handler);
    return { remove: appSubscriptionRemoved };
  }) as unknown as typeof AppState.addEventListener);
});

afterEach(() => {
  resetBibleAudioDownloadsForTests();
  setBibleAudioDownloadLanguage('en');
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('the in-app queue: order, dequeue, no duplicates', () => {
  beforeEach(() => {
    phone.on = false;
    mockInApp();
  });

  it('start three chapters at a time, in order, and start the next as one finishes', async () => {
    downloadBibleAudio(MANDARIN, GOSPELS);
    await settle();
    expect(started()).toEqual(['MAT/1', 'MAT/2', 'MAT/3']);
    expect(status(GOSPELS)).toMatchObject({ downloading: true, active: true });

    pending[1].finish();
    await settle();
    expect(started()).toEqual(['MAT/1', 'MAT/2', 'MAT/3', 'MAT/4']);
    expect(openLabels()).toEqual(['MAT/1', 'MAT/3', 'MAT/4']);

    pending[0].finish();
    pending[2].finish();
    await settle();
    expect(started().slice(4)).toEqual(['MAT/5', 'MAT/6']);
    expect(open()).toHaveLength(3);
    expect(status(GOSPELS).downloadedChapters).toBe(3);
  });

  it("ask for a chapter once, whatever asks for it: the same book again, or a section that holds it", async () => {
    downloadBibleAudio(MANDARIN, JUD);
    downloadBibleAudio(MANDARIN, JUD);
    downloadBibleAudio(MANDARIN, { kind: 'section', sectionId: 'general-letters' });
    await settle();
    const first = started();
    expect(first.filter((label) => label === 'JUD/1')).toHaveLength(1);
    expect(new Set(first).size).toBe(first.length);
    // Everything the section holds, once, as it finishes.
    while (open().length) {
      open().forEach((download) => download.finish());
      await settle();
    }
    const all = started();
    expect(new Set(all).size).toBe(all.length);
    expect(all.filter((label) => label.startsWith('JUD/'))).toEqual(['JUD/1']);
  });

  it('start a chapter again only after the member stops it and asks anew', async () => {
    downloadBibleAudio(MANDARIN, PHM);
    await settle();
    expect(started()).toEqual(['PHM/1']);
    stopBibleAudioDownload(MANDARIN, PHM);
    await settle();
    downloadBibleAudio(MANDARIN, PHM);
    await settle();
    expect(started()).toEqual(['PHM/1', 'PHM/1']);
    expect(pending[0].signal.aborted).toBe(true);
    expect(pending[1].signal.aborted).toBe(false);
  });

  it("skip a chapter that needs Wi-Fi on mobile data and start the next that was allowed", async () => {
    mockNetwork.state = { type: 'CELLULAR', isConnected: true, isInternetReachable: true };
    downloadBibleAudio(MANDARIN, JUD);
    downloadBibleAudio(MANDARIN, PHM, { mobileData: true });
    await settle();
    expect(started()).toEqual(['PHM/1']);
    expect(status(JUD)).toMatchObject({ downloading: true, active: false, waitingFor: 'wifi' });
    expect(status(PHM)).toMatchObject({ active: true, waitingFor: null });

    setNetwork({ type: 'WIFI', isConnected: true, isInternetReachable: true });
    await settle();
    expect(started()).toEqual(['PHM/1', 'JUD/1']);
    expect(status(JUD)).toMatchObject({ active: true, waitingFor: null });
  });

  it("start nothing until the connection's known, so nothing starts on mobile data unasked", async () => {
    let known: (state: MockNetwork) => void = () => undefined;
    (getNetworkStateAsync as jest.Mock).mockImplementationOnce(() => new Promise((resolve) => (known = resolve)));
    downloadBibleAudio(MANDARIN, JUD);
    await settle();
    expect(started()).toEqual([]);
    known({ type: 'CELLULAR', isConnected: true, isInternetReachable: true });
    await settle();
    expect(started()).toEqual([]);
    expect(status(JUD).waitingFor).toBe('wifi');
  });

  it("show a download only on its own narrator", async () => {
    downloadBibleAudio('rv1909', JUD);
    await settle();
    expect(started()).toEqual(['JUD/1']);
    expect(isDownloadingBibleAudio('rv1909')).toBe(true);
    expect(isDownloadingBibleAudio(MANDARIN)).toBe(false);
    expect(status(JUD, 'rv1909')).toMatchObject({ downloading: true, active: true });
    expect(status(JUD, MANDARIN)).toMatchObject({ downloading: false, active: false, downloadedBytes: 0 });
  });

  it("show a waiting chapter on its own narrator, and not on another's", async () => {
    mockNetwork.state = { type: 'CELLULAR', isConnected: true, isInternetReachable: true };
    downloadBibleAudio('rv1909', JUD);
    await settle();
    expect(isDownloadingBibleAudio('rv1909')).toBe(true);
    expect(isDownloadingBibleAudio(MANDARIN)).toBe(false);
    expect(status(JUD, 'rv1909')).toMatchObject({ downloading: true, active: false, waitingFor: 'wifi' });
    expect(status(JUD, MANDARIN)).toMatchObject({ downloading: false, waitingFor: null });
  });
});

describe('the in-app queue: stopping', () => {
  beforeEach(() => {
    phone.on = false;
    mockInApp();
  });

  it("stop one book of a section and leave the rest of the section going", async () => {
    downloadBibleAudio(MANDARIN, GOSPELS);
    await settle();
    stopBibleAudioDownload(MANDARIN, JHN);
    expect(status(JHN).downloading).toBe(false);
    expect(status(GOSPELS).downloading).toBe(true);
    // The three running are Matthew's, so they weren't stopped.
    expect(pending.every(({ signal }) => !signal.aborted)).toBe(true);
    stopBibleAudioDownload(MANDARIN, GOSPELS);
    expect(pending.every(({ signal }) => signal.aborted)).toBe(true);
    expect(status(GOSPELS).downloading).toBe(false);
    await settle();
    expect(isDownloadingBibleAudio(MANDARIN)).toBe(false);
  });

  it("stop only the narrator asked for", async () => {
    downloadBibleAudio(MANDARIN, JUD);
    downloadBibleAudio('rv1909', PHM);
    await settle();
    stopBibleAudioDownload('rv1909', { kind: 'bible' });
    expect(pending.map(({ label, signal }) => [label, signal.aborted])).toEqual([
      ['JUD/1', false],
      ['PHM/1', true],
    ]);
    expect(status(JUD).active).toBe(true);
  });

  it("keep nothing of a chapter that finishes as it's stopped, and stop watching once nothing's left", async () => {
    downloadBibleAudio(MANDARIN, JUD);
    await settle();
    expect(mockNetwork.listeners.size).toBe(1);
    stopBibleAudioDownload(MANDARIN, JUD);
    pending[0].finish();
    await settle();
    expect(listDownloadedBibleAudio()).toEqual([]);
    expect([...mockFiles.keys()].filter((path) => path.endsWith('.mp3'))).toEqual([]);
    expect(mockNetwork.listeners.size).toBe(0);
    expect(appSubscriptionRemoved).toHaveBeenCalledTimes(1);
  });
});

describe('the in-app queue: retries and backoff', () => {
  beforeEach(() => {
    phone.on = false;
    mockInApp();
  });

  it('try every source of a chapter, three times round in all, then leave it', async () => {
    autoFail = true;
    const download = jest.mocked(File.downloadFileAsync);
    downloadBibleAudio(MANDARIN, JUD);
    await settle();
    const sources = getBibleAudioDownloadUrls(MANDARIN, 'JUD', 1);
    expect(sources.length).toBeGreaterThan(1);
    expect(download).toHaveBeenCalledTimes(sources.length * 3);
    expect(download.mock.calls.map(([url]) => url)).toEqual([...sources, ...sources, ...sources]);
    expect(status(JUD)).toMatchObject({ downloading: false, downloadedChapters: 0 });
  });

  it('stop asking after six chapters in a row fail every source', async () => {
    autoFail = true;
    const download = jest.mocked(File.downloadFileAsync);
    downloadBibleAudio('rv1909', GOSPELS);
    await settle();
    expect(isDownloadingBibleAudio('rv1909')).toBe(false);
    expect(status(GOSPELS, 'rv1909').downloadedChapters).toBe(0);
    // Far fewer than the 89 chapters of the four Gospels.
    expect(download.mock.calls.length).toBeLessThan(60);
  });

  it("wait for the app to come back when every source failed while it was away, and not count it a failure", async () => {
    setAppState('background');
    autoFail = true;
    const download = jest.mocked(File.downloadFileAsync);
    downloadBibleAudio(MANDARIN, JUD);
    await settle();
    const round = getBibleAudioDownloadUrls(MANDARIN, 'JUD', 1).length;
    expect(download).toHaveBeenCalledTimes(round);
    expect(status(JUD)).toMatchObject({ downloading: true, waitingFor: 'connection' });

    // Back in the app: it asks the network again, and goes on.
    autoFail = false;
    appEvent('active');
    await settle();
    expect(open()).toHaveLength(1);
    open()[0].finish();
    await settle();
    expect(status(JUD)).toMatchObject({ downloading: false, downloadedChapters: 1 });
  });

  it("wait for the connection when every source failed and the phone is offline, and go on when it's back", async () => {
    autoFail = true;
    mockNetwork.state = { type: 'NONE', isConnected: false, isInternetReachable: false };
    downloadBibleAudio(MANDARIN, JUD);
    await settle();
    expect(status(JUD)).toMatchObject({ downloading: true, waitingFor: 'connection' });

    // Still offline: nothing changes, and nothing is asked for.
    const calls = jest.mocked(File.downloadFileAsync).mock.calls.length;
    setNetwork({ type: 'NONE', isConnected: false, isInternetReachable: false });
    await settle();
    expect(status(JUD).waitingFor).toBe('connection');
    expect(jest.mocked(File.downloadFileAsync).mock.calls.length).toBe(calls);

    autoFail = false;
    setNetwork({ type: 'WIFI', isConnected: true, isInternetReachable: true });
    await settle();
    expect(open()).toHaveLength(1);
  });
});

describe('the connection watcher', () => {
  beforeEach(() => {
    phone.on = false;
    mockInApp();
  });

  it('watch once however many downloads start, and not at all when nothing is left', async () => {
    downloadBibleAudio(MANDARIN, JUD);
    downloadBibleAudio(MANDARIN, PHM);
    await settle();
    expect(mockNetwork.listeners.size).toBe(1);
    expect(appHandlers).toHaveLength(1);
    open().forEach((download) => download.finish());
    await settle();
    expect(mockNetwork.listeners.size).toBe(0);
    expect(appSubscriptionRemoved).toHaveBeenCalledTimes(1);
  });

  it("go on as if connected when the phone can't say, rather than wait for ever", async () => {
    (getNetworkStateAsync as jest.Mock).mockRejectedValueOnce(new Error('no network module'));
    downloadBibleAudio(MANDARIN, JUD);
    await settle();
    expect(started()).toEqual(['JUD/1']);
  });

  it("tell screens when the network changes", async () => {
    downloadBibleAudio(MANDARIN, JUD);
    await settle();
    const listener = jest.fn();
    subscribeBibleAudioDownloads(listener);
    setNetwork({ type: 'WIFI', isConnected: true, isInternetReachable: true });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("look at the network again when the app comes back only if a download was waiting for it", async () => {
    downloadBibleAudio(MANDARIN, JUD);
    await settle();
    const asked = jest.mocked(getNetworkStateAsync).mock.calls.length;
    // Nothing is waiting for the connection: coming back needs no look.
    appEvent('background');
    appEvent('active');
    await settle();
    expect(jest.mocked(getNetworkStateAsync).mock.calls.length).toBe(asked);
  });

  it("ignore the app going to the background", async () => {
    autoFail = true;
    mockNetwork.state = { type: 'NONE', isConnected: false, isInternetReachable: false };
    downloadBibleAudio(MANDARIN, JUD);
    await settle();
    expect(status(JUD).waitingFor).toBe('connection');
    autoFail = false;
    mockNetwork.state = { type: 'WIFI', isConnected: true, isInternetReachable: true };
    const asked = jest.mocked(getNetworkStateAsync).mock.calls.length;
    appEvent('background');
    await settle();
    expect(jest.mocked(getNetworkStateAsync).mock.calls.length).toBe(asked);
    expect(open()).toHaveLength(0);
    appEvent('inactive');
    await settle();
    expect(jest.mocked(getNetworkStateAsync).mock.calls.length).toBe(asked);
    appEvent('active');
    await settle();
    expect(open()).toHaveLength(1);
  });

  it('keep the backup rule only where the phone has one: iPhone excludes each file, Android does not ask', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    downloadBibleAudio(MANDARIN, JUD);
    await settle();
    open()[0].finish();
    await settle();
    expect(exclude).not.toHaveBeenCalled();
    expect(status(JUD).downloadedChapters).toBe(1);
  });
});

describe('screens are told, and progress is told less often', () => {
  beforeEach(() => {
    phone.on = false;
    mockInApp();
  });

  it('tell a listener when a download starts, never twice for one unsubscribed, and move the version on', async () => {
    const listener = jest.fn();
    const before = getBibleAudioDownloadsVersion();
    const unsubscribe = subscribeBibleAudioDownloads(listener);
    downloadBibleAudio(MANDARIN, JUD);
    await settle();
    expect(listener).toHaveBeenCalled();
    expect(getBibleAudioDownloadsVersion()).toBeGreaterThan(before);

    unsubscribe();
    listener.mockClear();
    open()[0].finish();
    await settle();
    expect(listener).not.toHaveBeenCalled();
  });

  it('tell a listener of progress at most every quarter second, in one call', async () => {
    downloadBibleAudio(MANDARIN, JUD);
    await settle();
    const listener = jest.fn();
    subscribeBibleAudioDownloads(listener);
    const version = getBibleAudioDownloadsVersion();
    open()[0].progress(1_000);
    await jest.advanceTimersByTimeAsync(120);
    open()[0].progress(2_000);
    await jest.advanceTimersByTimeAsync(100);
    expect(listener).not.toHaveBeenCalled();
    // The bytes are there for anyone who asks, even before the screens are told.
    expect(status(JUD).downloadedBytes).toBe(2_000);
    await jest.advanceTimersByTimeAsync(30);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getBibleAudioDownloadsVersion()).toBe(version + 1);
    await jest.advanceTimersByTimeAsync(1_000);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("not tell a listener again for progress that something else has already told", async () => {
    downloadBibleAudio(MANDARIN, JUD);
    await settle();
    open()[0].progress(1_000);
    await jest.advanceTimersByTimeAsync(10);
    const listener = jest.fn();
    subscribeBibleAudioDownloads(listener);
    stopBibleAudioDownload(MANDARIN, JUD);
    await settle();
    const told = listener.mock.calls.length;
    expect(told).toBeGreaterThan(0);
    // The progress waiting to be told went with the change that told everyone.
    await jest.advanceTimersByTimeAsync(1_000);
    expect(listener).toHaveBeenCalledTimes(told);
  });
});

describe('finding what is on the phone', () => {
  const chapterAt = (path: string) => mockChapterFile(path);

  it('look once, and tell screens when it has', () => {
    phone.on = false;
    chapterAt('document/bible-audio/souer/JHN/1.mp3');
    const listener = jest.fn();
    subscribeBibleAudioDownloads(listener);
    loadBibleAudioDownloads();
    expect(listener).toHaveBeenCalledTimes(1);
    chapterAt('document/bible-audio/souer/JHN/2.mp3');
    loadBibleAudioDownloads();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listDownloadedBibleAudio()[0].books[0].downloadedChapters).toBe(1);
  });

  it("not look at all on the web, which streams", () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    chapterAt('document/bible-audio/souer/JHN/1.mp3');
    const listener = jest.fn();
    subscribeBibleAudioDownloads(listener);
    loadBibleAudioDownloads();
    expect(listener).not.toHaveBeenCalled();
    expect(listDownloadedBibleAudio()).toEqual([]);
    expect(mockSystem.list).not.toHaveBeenCalled();
  });

  it('skip what is not a chapter, delete only what a closed app left half done, and not warn', () => {
    phone.on = false;
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    // Strays first, so a crash on one would lose the chapters after it.
    mockFiles.set('document/bible-audio/stray.txt', 'x');
    mockFiles.set('document/bible-audio/souer/stray.txt', 'x');
    mockFiles.set('document/bible-audio/souer/JHN/notes.txt', 'x');
    mockFiles.set('document/bible-audio/souer/JHN/2.mp3.1761000000000.part', 'x');
    // A name that only ends like a chapter, at the right size for chapter 1.
    mockFiles.set('document/bible-audio/souer/JHN/a1.mp3', 'x');
    mockFileSizes.set('document/bible-audio/souer/JHN/a1.mp3', 1_000_000);
    chapterAt('document/bible-audio/souer/JHN/1.mp3');
    loadBibleAudioDownloads();
    expect(warn).not.toHaveBeenCalled();
    expect(listDownloadedBibleAudio()[0].books).toEqual([
      expect.objectContaining({ bookId: 'JHN', downloadedChapters: 1 }),
    ]);
    expect(mockFiles.has('document/bible-audio/souer/JHN/notes.txt')).toBe(true);
    expect(mockFiles.has('document/bible-audio/souer/JHN/2.mp3.1761000000000.part')).toBe(false);
  });

  it("start with what the phone's downloader is doing, when it has one and something is on the phone", async () => {
    chapterAt('document/bible-audio/souer/JHN/1.mp3');
    loadBibleAudioDownloads();
    await settle();
    expect(mockSystem.list).toHaveBeenCalled();
  });

  it('look at nothing, and tell no one, when there is no folder of audio yet', async () => {
    const listener = jest.fn();
    subscribeBibleAudioDownloads(listener);
    loadBibleAudioDownloads();
    await settle();
    expect(listener).not.toHaveBeenCalled();
    expect(mockSystem.list).not.toHaveBeenCalled();
  });

  it("not ask a phone with no downloader of the kind", async () => {
    phone.on = false;
    chapterAt('document/bible-audio/souer/JHN/1.mp3');
    loadBibleAudioDownloads();
    await settle();
    expect(mockSystem.list).not.toHaveBeenCalled();
  });

  it('say there is room unless the phone cannot tell', () => {
    expect(hasRoomForBibleAudio(1)).toBe(true);
    jest.spyOn(Paths, 'availableDiskSpace', 'get').mockImplementation(() => {
      throw new Error('unavailable');
    });
    expect(hasRoomForBibleAudio(1)).toBe(true);
  });
});

describe("the phone's downloader: polling and what it reports", () => {
  it('ask the phone once a second while the app is open, only once however many scopes, and stop when done', async () => {
    downloadBibleAudio(MANDARIN, JUD);
    downloadBibleAudio(MANDARIN, PHM);
    await poll(3);
    // One timer, a look a second: not one per scope.
    expect(mockSystem.list).toHaveBeenCalledTimes(3);
    tasks.forEach((_, id) => finish(id));
    await poll(1);
    const asked = mockSystem.list.mock.calls.length;
    await poll(5);
    expect(mockSystem.list.mock.calls.length).toBe(asked);
    expect(status(JUD).downloading).toBe(false);
  });

  it('not ask while the app is in the background, and look when it comes back', async () => {
    downloadBibleAudio(MANDARIN, JUD);
    await poll(1);
    mockSystem.list.mockClear();
    setAppState('background');
    await poll(3);
    expect(mockSystem.list).not.toHaveBeenCalled();
    finish('cuv-mandarin/JUD/1');
    appEvent('active');
    await settle();
    expect(mockSystem.list).toHaveBeenCalled();
    expect(status(JUD)).toMatchObject({ downloading: false, downloadedChapters: 1 });
  });

  it('not look at the phone when the app goes to the background', async () => {
    downloadBibleAudio(MANDARIN, JUD);
    await poll(1);
    mockSystem.list.mockClear();
    appHandlers.forEach((handler) => handler('background'));
    await settle();
    expect(mockSystem.list).not.toHaveBeenCalled();
  });

  it('tell screens after each look', async () => {
    downloadBibleAudio(MANDARIN, JUD);
    await poll(1);
    const listener = jest.fn();
    subscribeBibleAudioDownloads(listener);
    await poll(1);
    expect(listener).toHaveBeenCalled();
  });

  it("note a failure of the phone's downloader, and go on to the next call", async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    downloadBibleAudio(MANDARIN, JUD);
    await poll(1);
    mockSystem.list.mockRejectedValueOnce(new Error('service died'));
    await poll(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('downloader failed'), expect.any(Error));
    finish('cuv-mandarin/JUD/1');
    await poll(1);
    expect(status(JUD)).toMatchObject({ downloading: false, downloadedChapters: 1 });
  });

  it('hand over nothing for a narrator it has no source for', async () => {
    downloadBibleAudio('nobody', JUD);
    await poll(1);
    expect(lastEnqueue()[0]).toEqual([]);
  });

  it("name a download in the app's language in the phone's notification", async () => {
    downloadBibleAudio(MANDARIN, JUD);
    await poll(1);
    expect(lastEnqueue()[0][0].group).toBe('Mandarin (Chinese Union Version)');
    tasks.clear();
    setBibleAudioDownloadLanguage('zh');
    downloadBibleAudio(MANDARIN, PHM);
    await poll(1);
    expect(lastEnqueue()[0][0].group).toBe('國語（和合本）');
  });

  it('read a chapter the phone lists that the app did not ask for this run, but not nonsense', async () => {
    mockFiles.set(REQUESTS, JSON.stringify([{ narrator: MANDARIN, scope: GOSPELS, mobileData: false }]));
    const make = (id: string): Task => ({
      id,
      path: `document/bible-audio/${id}.mp3`,
      mobileData: false,
      state: 'running',
      reason: null,
      bytesWritten: 10,
      totalBytes: 100,
    });
    for (const id of [
      'cuv-mandarin/MAT/1',
      'cuv-mandarin/NOPE/1',
      'cuv-mandarin/MAT/0',
      'cuv-mandarin/MAT/x',
      '/MAT/2',
      'cuv-mandarin',
    ]) {
      tasks.set(id, make(id));
    }
    loadBibleAudioDownloads();
    await settle();
    // Only the first is a chapter: the rest were never handed in as tasks of the app's.
    expect(status({ kind: 'book', bookId: 'MAT' })).toMatchObject({ active: true, downloadedBytes: 10 });
    expect(status({ kind: 'book', bookId: 'NOPE' as 'MAT' }).downloadedBytes).toBe(0);
    expect(isDownloadingBibleAudio(MANDARIN)).toBe(true);
  });

  it('say the phone is waiting for Wi-Fi when it says paused for it, and not when it paused for another reason', async () => {
    downloadBibleAudio(MANDARIN, JUD);
    await poll(1);
    setTask('cuv-mandarin/JUD/1', { state: 'paused', reason: 'wifi' });
    await poll(1);
    expect(status(JUD)).toMatchObject({ downloading: true, active: false, waitingFor: 'wifi' });
    setTask('cuv-mandarin/JUD/1', { state: 'paused', reason: 'paused' });
    await poll(1);
    expect(status(JUD)).toMatchObject({ downloading: true, active: false, waitingFor: null });
    setTask('cuv-mandarin/JUD/1', { state: 'waiting', reason: 'network' });
    await poll(1);
    expect(status(JUD).waitingFor).toBe(null);
  });

  it('keep the bytes of a chapter held part way only while it is held', async () => {
    mockNetwork.state = { type: 'CELLULAR', isConnected: true, isInternetReachable: true };
    downloadBibleAudio(MANDARIN, JUD);
    await poll(1);
    setTask('cuv-mandarin/JUD/1', { state: 'running', bytesWritten: 400 });
    await poll(1);
    expect(status(JUD)).toMatchObject({ active: false, downloadedBytes: 400, waitingFor: 'wifi' });
    // The phone starts it over: nothing is held any more.
    setTask('cuv-mandarin/JUD/1', { state: 'waiting', bytesWritten: 0 });
    await poll(1);
    expect(status(JUD).downloadedBytes).toBe(0);
  });

  it('run on mobile data only a chapter the member allowed there', async () => {
    mockNetwork.state = { type: 'CELLULAR', isConnected: true, isInternetReachable: true };
    downloadBibleAudio(MANDARIN, JUD, { mobileData: true });
    downloadBibleAudio(MANDARIN, PHM);
    await poll(1);
    tasks.forEach((task) => (task.state = 'running'));
    await poll(1);
    expect(status(JUD)).toMatchObject({ active: true, waitingFor: null });
    expect(status(PHM)).toMatchObject({ active: false, waitingFor: 'wifi' });
  });

  it('not treat a retry on a chapter with one source as a failure', async () => {
    downloadBibleAudio('souer', JUD);
    await poll(1);
    expect(getBibleAudioDownloadUrls('souer', 'JUD', 1)).toHaveLength(1);
    setTask('souer/JUD/1', { state: 'paused', reason: 'retry' });
    await poll(2);
    expect(mockSystem.enqueue).toHaveBeenCalledTimes(1);
    expect(status(JUD, 'souer').downloading).toBe(true);
  });

  it('not stop what the member did not stop', async () => {
    downloadBibleAudio(MANDARIN, JUD);
    await poll(3);
    expect(mockSystem.cancel).not.toHaveBeenCalled();
  });

  it('ask for a chapter stopped from the notification from its first source again, when asked anew', async () => {
    downloadBibleAudio(MANDARIN, JUD);
    await poll(1);
    const [first, second] = getBibleAudioDownloadUrls(MANDARIN, 'JUD', 1);
    setTask('cuv-mandarin/JUD/1', { state: 'failed' });
    await poll(2);
    expect(lastEnqueue()[0][0].url).toBe(second);
    setTask('cuv-mandarin/JUD/1', { state: 'stopped' });
    await poll(1);
    expect(mockSystem.cancel).toHaveBeenCalledWith(['cuv-mandarin/JUD/1']);
    downloadBibleAudio(MANDARIN, JUD);
    await poll(1);
    expect(lastEnqueue()[0][0].url).toBe(first);
  });
});

describe("the phone's downloader: connection changes", () => {
  const onWifi = { type: 'WIFI', isConnected: true, isInternetReachable: true };

  it('wait for the connection whenever the phone says it is offline, in either of its two ways, and go on when it is back', async () => {
    downloadBibleAudio(MANDARIN, JUD);
    await poll(1);
    expect(status(JUD)).toMatchObject({ downloading: true, active: false, waitingFor: null });
    for (const offline of [
      { isConnected: false, isInternetReachable: true },
      { isConnected: true, isInternetReachable: false },
      { isConnected: false, isInternetReachable: false },
    ]) {
      setNetwork(offline);
      expect(status(JUD).waitingFor).toBe('connection');
      setNetwork(onWifi);
      expect(status(JUD).waitingFor).toBe(null);
    }
    // A phone that cannot say either way is taken to be online.
    setNetwork({ type: 'WIFI' });
    expect(status(JUD).waitingFor).toBe(null);
    setNetwork({ isConnected: true });
    expect(status(JUD).waitingFor).toBe(null);
    setNetwork({ isInternetReachable: true });
    expect(status(JUD).waitingFor).toBe(null);
  });

  it('say a chapter that is arriving is not waiting, even with the connection gone', async () => {
    downloadBibleAudio(MANDARIN, JUD);
    await poll(1);
    setTask('cuv-mandarin/JUD/1', { state: 'running', bytesWritten: 5 });
    await poll(1);
    setNetwork({ isConnected: false, isInternetReachable: false });
    expect(status(JUD)).toMatchObject({ downloading: true, active: true, waitingFor: null });
  });

  it('say nothing is waiting for a scope nobody asked for', async () => {
    downloadBibleAudio(MANDARIN, JUD);
    await poll(1);
    setNetwork({ isConnected: false, isInternetReachable: false });
    expect(status(JUD).waitingFor).toBe('connection');
    expect(status(PHM)).toMatchObject({ downloading: false, waitingFor: null });
  });

  it('keep a queue that came back when the connection did, and stop watching when done', async () => {
    downloadBibleAudio(MANDARIN, JUD);
    await poll(1);
    expect(mockNetwork.listeners.size).toBe(1);
    finish('cuv-mandarin/JUD/1');
    await poll(1);
    expect(mockNetwork.listeners.size).toBe(0);
    expect(appSubscriptionRemoved).toHaveBeenCalledTimes(1);
    expect(mockFiles.has(REQUESTS)).toBe(false);
  });
});

describe("the phone's downloader: retry, backoff and giving up", () => {
  it('count a round only once every source has failed, and give up after three rounds', async () => {
    downloadBibleAudio(MANDARIN, JUD);
    await poll(1);
    const sources = getBibleAudioDownloadUrls(MANDARIN, 'JUD', 1).length;
    for (let failure = 1; failure < sources * 3; failure += 1) {
      setTask('cuv-mandarin/JUD/1', { state: 'failed' });
      await poll(2);
      expect(mockSystem.enqueue).toHaveBeenCalledTimes(failure + 1);
      expect(status(JUD).downloading).toBe(true);
    }
    setTask('cuv-mandarin/JUD/1', { state: 'failed' });
    await poll(2);
    expect(mockSystem.enqueue).toHaveBeenCalledTimes(sources * 3);
    expect(mockSystem.cancel).toHaveBeenCalledWith(['cuv-mandarin/JUD/1']);
    expect(status(JUD).downloading).toBe(false);
  });

  it('clear the phone only of what it gives up, not of each retry', async () => {
    downloadBibleAudio(MANDARIN, JUD);
    await poll(1);
    setTask('cuv-mandarin/JUD/1', { state: 'failed' });
    await poll(2);
    expect(mockSystem.cancel).not.toHaveBeenCalled();
  });

  it('hand a retried chapter back as it came: Wi-Fi only, or on mobile data if the member allowed it', async () => {
    downloadBibleAudio(MANDARIN, PHM);
    downloadBibleAudio(MANDARIN, JUD, { mobileData: true });
    await poll(1);
    mockSystem.enqueue.mockClear();
    tasks.forEach((task) => (task.state = 'failed'));
    await poll(1);
    expect(mockSystem.enqueue).toHaveBeenCalledTimes(2);
    const [[wifiOnly, wifiFlag], [mobile, mobileFlag]] = mockSystem.enqueue.mock.calls;
    expect(wifiOnly.map(({ id }) => id)).toEqual(['cuv-mandarin/PHM/1']);
    expect(wifiFlag).toBe(false);
    expect(mobile.map(({ id }) => id)).toEqual(['cuv-mandarin/JUD/1']);
    expect(mobileFlag).toBe(true);
  });

  it('stop when exactly six chapters fail in a row, and not when five do', async () => {
    mockSystem.triesEverySource = true;
    downloadBibleAudio(MANDARIN, GOSPELS);
    await poll(1);
    const ids = [...tasks.keys()];
    expect(ids.length).toBe(89);
    ids.slice(0, 5).forEach((id) => setTask(id, { state: 'failed' }));
    await poll(2);
    // Five failures: all five go round again.
    expect(status(GOSPELS).downloading).toBe(true);
    expect(mockSystem.cancel).not.toHaveBeenCalled();
    expect(lastEnqueue()[0]).toHaveLength(5);
    expect(tasks.size).toBe(89);

    setTask(ids[5], { state: 'failed' });
    await poll(2);
    // The sixth: the host is down, so everything is cancelled and forgotten.
    expect(status(GOSPELS).downloading).toBe(false);
    expect(tasks.size).toBe(0);
    expect(mockSystem.cancel.mock.calls.flat(2)).toHaveLength(89);
    expect(mockFiles.has(REQUESTS)).toBe(false);
    expect(isDownloadingBibleAudio(MANDARIN)).toBe(false);
  });

  it('start the count again from a chapter that arrives, and from a new ask', async () => {
    mockSystem.triesEverySource = true;
    downloadBibleAudio(MANDARIN, GOSPELS);
    await poll(1);
    const ids = [...tasks.keys()];
    ids.slice(0, 5).forEach((id) => setTask(id, { state: 'failed' }));
    await poll(2);
    // One arrives; five more fail: ten failures in all, but not six in a row.
    finish(ids[10]);
    ids.slice(5, 10).forEach((id) => setTask(id, { state: 'failed' }));
    await poll(2);
    expect(status(GOSPELS).downloading).toBe(true);
    expect(mockSystem.cancel).not.toHaveBeenCalled();
    // And the first of its sources again on a new ask.
    downloadBibleAudio(MANDARIN, GOSPELS);
    ids.slice(11, 16).forEach((id) => setTask(id, { state: 'failed' }));
    await poll(2);
    expect(status(GOSPELS).downloading).toBe(true);
  });
});

describe("the phone's downloader: no duplicates, ordering, cancel", () => {
  it("hand over only what is new to the phone when a scope that overlaps is asked for", async () => {
    downloadBibleAudio(MANDARIN, JHN);
    await poll(1);
    expect(lastEnqueue()[0]).toHaveLength(21);
    downloadBibleAudio(MANDARIN, GOSPELS);
    await poll(1);
    const second = lastEnqueue()[0].map(({ id }: { id: string }) => id);
    expect(second).toHaveLength(89 - 21);
    expect(second.some((id: string) => id.startsWith('cuv-mandarin/JHN/'))).toBe(false);
    // The same ask again hands nothing over.
    mockSystem.enqueue.mockClear();
    downloadBibleAudio(MANDARIN, GOSPELS);
    await poll(1);
    expect(mockSystem.enqueue).not.toHaveBeenCalled();
  });

  it("hand a chapter over again only to upgrade it to mobile data, once", async () => {
    downloadBibleAudio(MANDARIN, JUD);
    await poll(1);
    downloadBibleAudio(MANDARIN, JUD, { mobileData: true });
    await poll(1);
    expect(mockSystem.enqueue).toHaveBeenCalledTimes(2);
    expect(lastEnqueue()[1]).toBe(true);
    // A later ask for Wi-Fi only does not take the permission back.
    downloadBibleAudio(MANDARIN, JUD);
    await poll(1);
    expect(mockSystem.enqueue.mock.calls.slice(2).every(([downloads]) => downloads.length === 0)).toBe(true);
  });

  it("hand the chapters over in the order of the Bible, each chapter of a book in turn", async () => {
    downloadBibleAudio(MANDARIN, GOSPELS);
    await poll(1);
    const ids = lastEnqueue()[0].map(({ id }: { id: string }) => id);
    expect(ids.slice(0, 3)).toEqual(['cuv-mandarin/MAT/1', 'cuv-mandarin/MAT/2', 'cuv-mandarin/MAT/3']);
    expect(ids[27]).toBe('cuv-mandarin/MAT/28');
    expect(ids[28]).toBe('cuv-mandarin/MRK/1');
    expect(ids.at(-1)).toBe('cuv-mandarin/JHN/21');
  });

  it('cancel what the member stops, and nothing else, and forget it was asked for', async () => {
    downloadBibleAudio(MANDARIN, JUD);
    downloadBibleAudio(MANDARIN, PHM);
    await poll(1);
    stopBibleAudioDownload(MANDARIN, JUD);
    await poll(1);
    expect(mockSystem.cancel).toHaveBeenCalledWith(['cuv-mandarin/JUD/1']);
    expect([...tasks.keys()]).toEqual(['cuv-mandarin/PHM/1']);
    expect(JSON.parse(mockFiles.get(REQUESTS)!)).toEqual([{ narrator: MANDARIN, scope: PHM, mobileData: false }]);
    expect(status(JUD).downloading).toBe(false);
    expect(status(PHM).downloading).toBe(true);
  });

  it('delete a book, and not bring a chapter back that the phone finished as it went', async () => {
    downloadBibleAudio(MANDARIN, JUD);
    await poll(1);
    finish('cuv-mandarin/JUD/1');
    deleteBibleAudio(MANDARIN, JUD);
    await poll(2);
    expect(status(JUD)).toMatchObject({ downloading: false, downloadedChapters: 0 });
  });
});
