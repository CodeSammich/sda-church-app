import { showAppAlert } from '@/components/AppAlert';
import { ChildrenLessonDialog, getChildrenLessonStatus } from '@/components/ChildrenLessonDialog';
import { openURL } from '@/constants/ExternalLinks';
import type { SupportedLanguage } from '@/constants/LanguageContext';
import { findChildrenLesson } from '@/features/sabbath-school/ChildrenLessons';
import {
  getChildrenLesson,
  lessonDaysOf,
  lessonFileName,
  previewChildrenLesson,
  pruneChildrenLessons,
} from '@/features/sabbath-school/LessonDownloads';
import { SHEET_CLOSED_FALLBACK_MS } from '@/hooks/useAfterSheetCloses';
import { useChildrenLessonOpener } from '@/hooks/useChildrenLessonOpener';
import { act, fireEvent, renderHook } from '@testing-library/react-native';
import { File } from 'expo-file-system';
import { getNetworkStateAsync } from 'expo-network';
import { createElement } from 'react';
import { PDF as CATALOG_PDF, everything, fakeFetch } from './helpers/adventech-catalog';
import { mockFiles } from './helpers/file-system-mock';
import { renderWithPreferences } from './helpers/render-preferences';

// Children's lesson PDFs kept on the phone for the week (#529).
jest.mock('@/features/sabbath-school/ChildrenLessons', () => ({
  ...jest.requireActual('@/features/sabbath-school/ChildrenLessons'),
  findChildrenLesson: jest.fn(),
}));
jest.mock('expo-network', () => ({
  getNetworkStateAsync: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
}));
jest.mock('@/constants/ExternalLinks', () => ({
  ...jest.requireActual('@/constants/ExternalLinks'),
  openURL: jest.fn(async () => undefined),
}));
jest.mock('@/components/AppAlert', () => ({
  ...jest.requireActual('@/components/AppAlert'),
  showAppAlert: jest.fn(),
}));

const find = findChildrenLesson as jest.MockedFunction<typeof findChildrenLesson>;
const PDF = 'https://sabbath-school-pdf.adventech.io/pdf/en/2026-04-pp/05/student.pdf';
const OTHER_PDF = 'https://sabbath-school-pdf.adventech.io/pdf/en/2026-04-pp/06/student.pdf';
const WEBSITE = 'https://junior.aliveinjesus.info/';
const day = (text: string) => {
  const [year, month, date] = text.split('-').map(Number);
  return new Date(year, month - 1, date);
};
const WEDNESDAY = day('2026-10-28');
const SABBATH = day('2026-10-31');

const lessonFiles = () =>
  [...mockFiles.keys()].filter((path) => path.startsWith('cache/children-lessons/') && path.endsWith('.pdf'));

type Download = (url: string, destination: File, options?: { onProgress?: Function; signal?: AbortSignal }) => Promise<File>;
const mockDownloads = (download?: Download) =>
  jest.spyOn(File, 'downloadFileAsync').mockImplementation(
    (download ??
      (async (url, destination, options) => {
        options?.onProgress?.({ bytesWritten: 4_200_000, totalBytes: 9_300_000 });
        mockFiles.set(destination.uri, `PDF from ${url}`);
        return destination;
      })) as typeof File.downloadFileAsync,
  );

beforeEach(() => {
  find.mockReset();
  jest.restoreAllMocks();
});

// Most tests here give the lookup's answer directly, with fixed dates, so they
// test only downloading, keeping, and deleting, and don't change with today's
// date. test/children-lessons.test.ts tests the lookup itself, including each
// new quarter's; the first test below runs the two together.
describe("children's lesson downloads", () => {
  it("follow the real lookup into a new quarter: keep a lesson for its days, then switch to the new quarter's", async () => {
    const { findChildrenLesson: lookUp } = jest.requireActual('@/features/sabbath-school/ChildrenLessons');
    const catalog = fakeFetch(everything);
    find.mockImplementation((curriculum, language, date) => lookUp(curriculum, language, date, catalog));
    const download = mockDownloads();
    const junior = { curriculum: 'junior', language: 'en' } as const;

    // Sabbath, 19 September: the third quarter's last lesson, Sabbath to Friday.
    const lastLesson = `${CATALOG_PDF}/en/2026-03-pp/13-student.pdf`;
    expect(await getChildrenLesson(junior, { date: day('2026-09-19') })).toMatchObject({ url: lastLesson, file: expect.any(File) });
    // Wednesday: no lookup and no download; it would open offline.
    catalog.mockClear();
    expect(await getChildrenLesson(junior, { date: day('2026-09-23') })).toMatchObject({ url: lastLesson, file: expect.any(File) });
    expect(catalog).not.toHaveBeenCalled();

    // Sabbath, 26 September: a new quarter, found without any change to the app.
    const firstLesson = `${CATALOG_PDF}/en/2026-04-pp/01-student.pdf`;
    expect(await getChildrenLesson(junior, { date: day('2026-09-26') })).toMatchObject({ url: firstLesson, file: expect.any(File) });
    expect(download.mock.calls.map(([url]) => url)).toEqual([lastLesson, firstLesson]);
    // And the last quarter's copy is gone.
    await pruneChildrenLessons(day('2026-09-26'));
    expect(lessonFiles()).toEqual([`cache/children-lessons/${lessonFileName('junior', firstLesson)}`]);
  });

  it('download a lesson once, then open the copy without looking it up or downloading it again', async () => {
    find.mockResolvedValue({ url: PDF });
    const download = mockDownloads();
    const progress = jest.fn();

    const first = await getChildrenLesson({ curriculum: 'junior', language: 'en' }, { date: WEDNESDAY, onProgress: progress });
    expect(first).toMatchObject({ url: PDF, file: expect.any(File) });
    expect(progress.mock.calls).toEqual([
      [{ bytesWritten: 0, totalBytes: -1 }],
      [{ bytesWritten: 4_200_000, totalBytes: 9_300_000 }],
    ]);
    expect(lessonFiles()).toHaveLength(1);

    const again = await getChildrenLesson({ curriculum: 'junior', language: 'en' }, { date: day('2026-10-30') });
    expect(again).toMatchObject({ url: PDF });
    expect('file' in again && again.file.uri).toBe('file' in first && first.file.uri);
    expect(find).toHaveBeenCalledTimes(1);
    expect(download).toHaveBeenCalledTimes(1);
  });

  it("look the lesson up again on a day the saved one doesn't cover, and in another language", async () => {
    find.mockResolvedValue({ url: PDF });
    mockDownloads();
    await getChildrenLesson({ curriculum: 'junior', language: 'en' }, { date: WEDNESDAY });
    await getChildrenLesson({ curriculum: 'junior', language: 'zh' }, { date: WEDNESDAY });
    await getChildrenLesson({ curriculum: 'junior', language: 'en' }, { date: SABBATH });
    expect(find.mock.calls.map(([curriculum, language, date]) => [curriculum, language, date?.getDay()])).toEqual([
      ['junior', 'en', 3],
      ['junior', 'zh', 3],
      ['junior', 'en', 6],
    ]);
  });

  it("open the age group's website when there's no PDF yet, and look again next time", async () => {
    find.mockResolvedValue({ url: WEBSITE });
    const download = mockDownloads();
    expect(await getChildrenLesson({ curriculum: 'junior', language: 'en' }, { date: WEDNESDAY })).toEqual({ url: WEBSITE });
    await getChildrenLesson({ curriculum: 'junior', language: 'en' }, { date: WEDNESDAY });
    expect(find).toHaveBeenCalledTimes(2);
    expect(download).not.toHaveBeenCalled();
  });

  it("say there's no connection, instead of opening a page that can't load, when offline with no copy", async () => {
    jest.mocked(getNetworkStateAsync).mockResolvedValue({ isConnected: false, isInternetReachable: false } as never);
    // The lookup finds nothing offline, and gives the website.
    find.mockResolvedValue({ url: WEBSITE });
    expect(await getChildrenLesson({ curriculum: 'junior', language: 'en' }, { date: WEDNESDAY })).toEqual({ offline: true });

    // A lesson looked up before, but never downloaded.
    find.mockResolvedValue({ url: PDF });
    jest.mocked(getNetworkStateAsync).mockResolvedValue({ isConnected: true, isInternetReachable: true } as never);
    mockDownloads(async () => {
      throw new Error('stopped');
    });
    await getChildrenLesson({ curriculum: 'junior', language: 'en' }, { date: WEDNESDAY });
    jest.mocked(getNetworkStateAsync).mockResolvedValue({ isConnected: true, isInternetReachable: false } as never);
    expect(await getChildrenLesson({ curriculum: 'junior', language: 'en' }, { date: WEDNESDAY })).toEqual({ offline: true });
    jest.mocked(getNetworkStateAsync).mockResolvedValue({ isConnected: true, isInternetReachable: true } as never);
  });

  it("open the PDF in the browser when it can't be downloaded, keeping no partial copy", async () => {
    find.mockResolvedValue({ url: PDF });
    mockDownloads(async (_url, destination) => {
      mockFiles.set(destination.uri, 'half a PDF');
      throw new Error('The network connection was lost.');
    });
    expect(await getChildrenLesson({ curriculum: 'junior', language: 'en' }, { date: WEDNESDAY })).toEqual({ url: PDF });
    expect(lessonFiles()).toEqual([]);
  });

  it('stop the download when the popup closes', async () => {
    find.mockResolvedValue({ url: PDF });
    mockDownloads(
      (_url, _destination, options) =>
        new Promise((_resolve, reject) =>
          options?.signal?.addEventListener('abort', () => reject(new Error('AbortError'))),
        ),
    );
    const controller = new AbortController();
    const lesson = getChildrenLesson({ curriculum: 'junior', language: 'en' }, { date: WEDNESDAY, signal: controller.signal });
    await new Promise((resolve) => setTimeout(resolve, 0));
    controller.abort();
    await expect(lesson).rejects.toThrow('AbortError');
    expect(lessonFiles()).toEqual([]);
  });

  it('start the download again when the popup closes and the lesson is tapped again', async () => {
    find.mockResolvedValue({ url: PDF });
    let calls = 0;
    const download = mockDownloads(async (url, destination, options) => {
      if (++calls === 1) {
        await new Promise((_resolve, reject) =>
          options?.signal?.addEventListener('abort', () => reject(new Error('AbortError'))),
        );
      }
      mockFiles.set(destination.uri, `PDF from ${url}`);
      return destination;
    });
    const controller = new AbortController();
    const first = getChildrenLesson({ curriculum: 'junior', language: 'en' }, { date: WEDNESDAY, signal: controller.signal });
    await new Promise((resolve) => setTimeout(resolve, 0));
    controller.abort();
    const again = getChildrenLesson({ curriculum: 'junior', language: 'en' }, { date: WEDNESDAY });
    await expect(first).rejects.toThrow('AbortError');
    expect(await again).toMatchObject({ url: PDF, file: expect.any(File) });
    expect(download).toHaveBeenCalledTimes(2);
  });

  it('share a download already under way between two requests for the same lesson', async () => {
    find.mockResolvedValue({ url: PDF });
    const download = mockDownloads();
    const [one, two] = await Promise.all([
      getChildrenLesson({ curriculum: 'junior', language: 'en' }, { date: WEDNESDAY }),
      getChildrenLesson({ curriculum: 'junior', language: 'en' }, { date: WEDNESDAY }),
    ]);
    expect(download).toHaveBeenCalledTimes(1);
    expect('file' in one && 'file' in two && one.file.uri === two.file.uri).toBe(true);
  });

  it("open a copy offline on any day its lesson's dates cover, and delete it the day after its last day", async () => {
    // A quarterly lesson, Sabbath to Friday.
    find.mockResolvedValue({ url: PDF, startsOn: SABBATH, endsOn: day('2026-11-06') });
    const download = mockDownloads();
    await getChildrenLesson({ curriculum: 'junior', language: 'en' }, { date: SABBATH });

    find.mockRejectedValue(new Error('offline'));
    expect(await getChildrenLesson({ curriculum: 'junior', language: 'en' }, { date: day('2026-11-02') })).toMatchObject({
      url: PDF,
      file: expect.any(File),
    });
    expect(find).toHaveBeenCalledTimes(1);
    expect(download).toHaveBeenCalledTimes(1);

    await pruneChildrenLessons(day('2026-11-06'));
    expect(lessonFiles()).toHaveLength(1);
    await pruneChildrenLessons(day('2026-11-07'));
    expect(lessonFiles()).toEqual([]);
  });

  it('delete the copies whose days are over, keeping the current ones', async () => {
    find.mockResolvedValueOnce({ url: PDF }).mockResolvedValueOnce({ url: OTHER_PDF });
    mockDownloads();
    await getChildrenLesson({ curriculum: 'junior', language: 'en' }, { date: day('2026-10-14') });
    await getChildrenLesson({ curriculum: 'junior', language: 'en' }, { date: WEDNESDAY });
    expect(lessonFiles()).toHaveLength(2);

    await pruneChildrenLessons(WEDNESDAY);
    expect(lessonFiles()).toEqual([`cache/children-lessons/${lessonFileName('junior', OTHER_PDF)}`]);
    expect(mockFiles.has('cache/children-lessons/index.json')).toBe(true);
  });

  it("save a lesson for the catalog's days, or else the days both kinds of week share", () => {
    expect(lessonDaysOf(WEDNESDAY, SABBATH, day('2026-11-06'))).toEqual({ from: '2026-10-31', until: '2026-11-06' });
    // Without dates: Sunday to Friday, or the Sabbath alone.
    expect(lessonDaysOf(WEDNESDAY)).toEqual({ from: '2026-10-25', until: '2026-10-30' });
    expect(lessonDaysOf(day('2026-11-01'))).toEqual({ from: '2026-11-01', until: '2026-11-06' });
    expect(lessonDaysOf(SABBATH)).toEqual({ from: '2026-10-31', until: '2026-10-31' });
  });

  it('zero-pads single-digit months and days, and needs both catalog dates to use them', () => {
    expect(lessonDaysOf(day('2026-03-04'), day('2026-03-01'), day('2026-03-07'))).toEqual({
      from: '2026-03-01',
      until: '2026-03-07',
    });
    // Only one date: the week both kinds share, Sunday March 1 to Friday March 6.
    expect(lessonDaysOf(day('2026-03-04'), day('2026-03-01'))).toEqual({ from: '2026-03-01', until: '2026-03-06' });
    expect(lessonDaysOf(day('2026-03-04'), undefined, day('2026-03-07'))).toEqual({
      from: '2026-03-01',
      until: '2026-03-06',
    });
  });

  it('name each copy for its age group and guide, which the viewer shows, and its address', () => {
    expect(lessonFileName('junior', PDF)).toMatch(/^junior-[0-9a-f]{8}\.pdf$/);
    expect(lessonFileName('junior', PDF)).not.toBe(lessonFileName('junior', OTHER_PDF));
    expect(lessonFileName('primary-teacher', PDF)).toMatch(/^primary-teacher-/);
  });

  it("open in the phone's PDF viewer, or report that there's none", async () => {
    find.mockResolvedValue({ url: PDF });
    mockDownloads();
    const lesson = await getChildrenLesson({ curriculum: 'junior', language: 'en' }, { date: WEDNESDAY });
    if (!('file' in lesson)) throw new Error('No copy');
    const preview = jest.spyOn(lesson.file, 'preview');
    expect(await previewChildrenLesson(lesson.file, 'Junior (ages 10–12)')).toBe(true);
    expect(preview).toHaveBeenCalledWith({ mimeType: 'application/pdf', title: 'Junior (ages 10–12)' });

    jest.spyOn(lesson.file, 'canPreview').mockResolvedValue(false);
    expect(await previewChildrenLesson(lesson.file, 'Junior (ages 10–12)')).toBe(false);
  });
});

describe("the children's lesson popup", () => {
  it('say it is finding the lesson, then how much has downloaded, in each language', () => {
    expect(getChildrenLessonStatus(null, 'en')).toEqual({ text: 'Finding this week’s lesson…', fraction: null });
    // Until the first progress event, and then without a size if the server gives none.
    expect(getChildrenLessonStatus({ bytesWritten: 0, totalBytes: -1 }, 'zh')).toEqual({ text: '下載中…', fraction: null });
    expect(getChildrenLessonStatus({ bytesWritten: 1_200_000, totalBytes: -1 }, 'en')).toEqual({
      text: 'Downloading · 1.2\u00a0MB',
      fraction: null,
    });
    expect(getChildrenLessonStatus({ bytesWritten: 4_200_000, totalBytes: 9_300_000 }, 'es')).toMatchObject({
      text: 'Descargando · 4,2 de 9,3\u00a0MB',
    });
    expect(getChildrenLessonStatus({ bytesWritten: 16_450_000, totalBytes: 32_900_000 }, 'zh-cn')).toEqual({
      text: '下载中 · 16.4 / 32.9\u00a0MB',
      fraction: 0.5,
    });
  });

  it.each<[SupportedLanguage, string, string]>([
    ['en', 'No connection. Connect to the internet to download this week’s lesson.', 'Close'],
    ['zh', '沒有網路連線。請連上網路以下載本週課程。', '關閉'],
    ['zh-cn', '没有网络连接。请连接网络以下载本周课程。', '关闭'],
    ['es', 'Sin conexión. Conéctate a internet para descargar la lección de esta semana.', 'Cerrar'],
  ])('say when there is no connection, with only the X, in %s (#533)', async (language, offline, close) => {
    const screen = await renderWithPreferences(
      createElement(ChildrenLessonDialog, {
        offline: true,
        onCancel: jest.fn(),
        progress: null,
        title: 'Junior (ages 10–12)',
        visible: true,
      }),
      { language },
    );
    expect(screen.getByText(offline)).toBeTruthy();
    expect(screen.queryByText(getChildrenLessonStatus(null, language).text)).toBeNull();
    expect(screen.getByRole('button', { name: close })).toBeTruthy();
    expect(screen.queryByText(close)).toBeNull();
  });

  it('close with an X, which stops the download', async () => {
    const onCancel = jest.fn();
    const screen = await renderWithPreferences(
      createElement(ChildrenLessonDialog, {
        onCancel,
        progress: { bytesWritten: 4_200_000, totalBytes: 9_300_000 },
        title: 'Junior (ages 10–12)',
        visible: true,
      }),
    );
    expect(screen.getByText('Downloading · 4.2 of 9.3\u00a0MB')).toBeTruthy();
    expect(screen.queryByText('Close')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

// The tap on an age group, from the popup to what opens (#533).
describe("a tap on a children's lesson", () => {
  const TITLE = 'Junior (ages 10–12)';

  it('keep the popup open offline with no copy, saying so, and open nothing; then, back online, a tap again opens the website', async () => {
    // Offline, the lookup finds nothing and gives the website, which couldn't load.
    jest.mocked(getNetworkStateAsync).mockResolvedValueOnce({ isConnected: false, isInternetReachable: false } as never);
    find.mockResolvedValue({ url: WEBSITE });
    const download = mockDownloads();
    const { result } = await renderHook(() => useChildrenLessonOpener('en'));

    await act(() => result.current.open('junior', TITLE));
    expect(result.current.dialog).toEqual({ title: TITLE, progress: null, offline: true });
    expect(openURL).not.toHaveBeenCalled();
    expect(showAppAlert).not.toHaveBeenCalled();
    expect(download).not.toHaveBeenCalled();

    // The X, then the same tap online: the website opens, as before.
    await act(async () => result.current.cancel());
    expect(result.current.dialog).toBeNull();
    await act(() => result.current.open('junior', TITLE));
    expect(openURL).toHaveBeenCalledTimes(1);
    expect(openURL).toHaveBeenCalledWith(WEBSITE, expect.anything(), expect.anything());
    expect(result.current.dialog).toBeNull();
  });

  it("keep the popup open offline when a lesson found earlier wasn't downloaded", async () => {
    find.mockResolvedValue({ url: PDF });
    mockDownloads(async () => {
      throw new Error('The Internet connection appears to be offline.');
    });
    jest.mocked(getNetworkStateAsync).mockResolvedValueOnce({ isConnected: false, isInternetReachable: false } as never);
    const { result } = await renderHook(() => useChildrenLessonOpener('en'));

    await act(() => result.current.open('junior', TITLE));
    expect(result.current.dialog).toEqual({ title: TITLE, progress: null, offline: true });
    expect(openURL).not.toHaveBeenCalled();
  });

  // iOS can't show Quick Look over a sheet still sliding away: the lesson
  // opened in the browser instead, "preview-failed" (#867).
  describe('once the popup, a sheet, has finished closing', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    const advance = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

    // Taps a lesson that downloads, until its popup closes.
    const tapUntilThePopupCloses = async () => {
      find.mockResolvedValue({ url: PDF });
      mockDownloads();
      const preview = jest.spyOn(File.prototype, 'preview');
      const hook = await renderHook(() => useChildrenLessonOpener('en'));
      await act(async () => {
        void hook.result.current.open('junior', TITLE);
      });
      // If it's still downloading, a millisecond at a time, well within the
      // wait's fallback.
      for (let step = 0; step < 50 && hook.result.current.dialog; step += 1) await advance(1);
      expect(hook.result.current.dialog).toBeNull();
      return { ...hook, preview };
    };

    it('open the viewer only when the popup says it has closed, and only once', async () => {
      const { preview, result } = await tapUntilThePopupCloses();
      await advance(1);
      expect(preview).not.toHaveBeenCalled();

      await act(async () => result.current.onSheetClosed());
      await advance(1);
      expect(preview).toHaveBeenCalledTimes(1);
      expect(preview).toHaveBeenCalledWith({ mimeType: 'application/pdf', title: TITLE });

      // The sheet saying so again, or the fallback's time passing, opens nothing more.
      await act(async () => result.current.onSheetClosed());
      await advance(SHEET_CLOSED_FALLBACK_MS * 2);
      expect(preview).toHaveBeenCalledTimes(1);
      expect(openURL).not.toHaveBeenCalled();
    });

    it('open the viewer after a short wait if the popup never says it has closed, and only once', async () => {
      const { preview, result } = await tapUntilThePopupCloses();
      await advance(SHEET_CLOSED_FALLBACK_MS - 100);
      expect(preview).not.toHaveBeenCalled();

      await advance(200);
      expect(preview).toHaveBeenCalledTimes(1);
      // The sheet's word, late, opens nothing more.
      await act(async () => result.current.onSheetClosed());
      await advance(SHEET_CLOSED_FALLBACK_MS);
      expect(preview).toHaveBeenCalledTimes(1);
      expect(openURL).not.toHaveBeenCalled();
    });

    it("open the website, when there's no PDF yet, only when the popup says it has closed", async () => {
      // The answer comes while the popup is still opening. iOS opens it all the
      // way before closing it: opened after 0.6 seconds, the website was over
      // the popup, and iOS closed both.
      find.mockResolvedValue({ url: WEBSITE });
      const { result } = await renderHook(() => useChildrenLessonOpener('en'));
      await act(async () => {
        void result.current.open('junior', TITLE);
      });
      expect(result.current.dialog).toBeNull();
      await advance(2000);
      expect(openURL).not.toHaveBeenCalled();

      await act(async () => result.current.onSheetClosed());
      expect(openURL).toHaveBeenCalledTimes(1);
      expect(openURL).toHaveBeenCalledWith(WEBSITE, expect.anything(), expect.anything());
    });

    it('still open the lesson in the browser when the viewer fails', async () => {
      const { preview, result } = await tapUntilThePopupCloses();
      preview.mockRejectedValue(new Error('Quick Look could not open'));
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
      await act(async () => result.current.onSheetClosed());
      await advance(1);
      expect(preview).toHaveBeenCalledTimes(1);
      expect(openURL).toHaveBeenCalledTimes(1);
      expect(openURL).toHaveBeenCalledWith(PDF, expect.anything(), expect.anything());
      expect(warn).toHaveBeenCalledWith('Children Sabbath School lesson preview failed:', expect.any(Error));
    });
  });
});
