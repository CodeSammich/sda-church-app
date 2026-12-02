import { act, render } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { Text } from 'react-native';

import type { BibleAudioStatus } from '@/services/BibleAudioPlayer.types';
import {
  AudioPositionView,
  createAudioPositionStore,
  differOnlyInTime,
  useBibleAudioShownStatus,
  useFromAudioPosition,
} from '@/services/BibleAudioStatusUpdates';

// A player that reports what the test tells it to.
let mockStatus: BibleAudioStatus;
const mockListeners = new Set<(status: BibleAudioStatus) => void>();
jest.mock('@/services/BibleAudioPlayer', () => ({
  getBibleAudioStatus: () => mockStatus,
  subscribeBibleAudioStatus: (_player: unknown, listener: (status: BibleAudioStatus) => void) => {
    mockListeners.add(listener);
    return () => mockListeners.delete(listener);
  },
}));

const PSALM_23 = { translationId: 'BSB', bookId: 'PSA', chapter: 23 };
const playingAt = (currentTime: number, changes: Partial<BibleAudioStatus> = {}): BibleAudioStatus => ({
  currentTime,
  didJustFinish: false,
  duration: 120,
  isBuffering: false,
  playing: true,
  isLoaded: true,
  activeChapter: { ...PSALM_23 },
  activeSourceUrl: 'https://example.org/psa-23.mp3',
  ...changes,
});
const report = (status: BibleAudioStatus) =>
  act(async () => {
    mockStatus = status;
    mockListeners.forEach((listener) => listener(status));
  });

beforeEach(() => {
  mockListeners.clear();
  mockStatus = playingAt(0);
});

describe("the Bible page's audio status (#906)", () => {
  const renderPage = async () => {
    const renders = jest.fn();
    const everyStatus = jest.fn();
    let shown: BibleAudioStatus | undefined;
    let latest: { current: BibleAudioStatus } | undefined;
    function Page() {
      const [status, newest] = useBibleAudioShownStatus({}, everyStatus);
      shown = status;
      latest = newest;
      renders();
      return null;
    }
    await render(createElement(Page));
    return { renders, everyStatus, shown: () => shown!, latest: () => latest!.current };
  };

  it("doesn't redraw for the time, but hears every status", async () => {
    const page = await renderPage();
    const drawn = page.renders.mock.calls.length;
    for (let second = 1; second <= 5; second += 1) await report(playingAt(second));
    expect(page.renders).toHaveBeenCalledTimes(drawn);
    // Once as it mounts, then each report.
    expect(page.everyStatus).toHaveBeenCalledTimes(6);
    expect(page.latest().currentTime).toBe(5);
  });

  it('redraws when playback stops, buffers, finishes or moves to another chapter', async () => {
    const page = await renderPage();
    const changes: Partial<BibleAudioStatus>[] = [
      { playing: false },
      { playing: true, isBuffering: true },
      { isBuffering: false, didJustFinish: true },
      { didJustFinish: false, activeChapter: { ...PSALM_23, chapter: 24 } },
      { activeChapter: { ...PSALM_23, chapter: 24 }, error: 'The source failed' },
    ];
    let status = playingAt(1);
    for (const change of changes) {
      const drawn = page.renders.mock.calls.length;
      status = { ...status, ...change, currentTime: status.currentTime + 1 };
      await report(status);
      expect(page.renders.mock.calls.length).toBe(drawn + 1);
      expect(page.shown()).toMatchObject(change);
    }
  });

  it('keeps the chapter it shows when only a pause changes, so what follows it runs once', async () => {
    const page = await renderPage();
    const chapter = page.shown().activeChapter;
    await report(playingAt(3, { playing: false }));
    expect(page.shown().playing).toBe(false);
    expect(page.shown().activeChapter).toBe(chapter);
  });

  it('tells the time apart from the rest', () => {
    expect(differOnlyInTime(playingAt(1), playingAt(2))).toBe(true);
    expect(differOnlyInTime(playingAt(1), playingAt(1, { duration: 0 }))).toBe(false);
    expect(differOnlyInTime(playingAt(1), playingAt(1, { interruptionCount: 1 }))).toBe(false);
    expect(differOnlyInTime(playingAt(1), playingAt(1, { activeSourceUrl: 'https://example.org/b.mp3' }))).toBe(false);
  });
});

describe('where the audio is (#906)', () => {
  it('redraws only what shows the time, and only when it moves', async () => {
    const store = createAudioPositionStore();
    const pageRenders = jest.fn();
    const timeRenders = jest.fn();
    function Page() {
      pageRenders();
      return createElement(AudioPositionView, {
        store,
        children: (millis: number) => {
          timeRenders();
          return createElement(Text, null, `${Math.floor(millis / 1000)} s`);
        },
      });
    }
    const screen = await render(createElement(Page));
    await act(async () => store.set(5000));
    await act(async () => store.set(5000));
    await act(async () => store.set(6000));
    expect(screen.getByText('6 s')).toBeTruthy();
    expect(pageRenders).toHaveBeenCalledTimes(1);
    expect(timeRenders).toHaveBeenCalledTimes(3);
  });

  it('redraws for the verse being read only when the verse changes', async () => {
    const store = createAudioPositionStore();
    const renders = jest.fn();
    function Verse() {
      const verse = useFromAudioPosition(store, (millis) => (millis < 10_000 ? 1 : 2));
      renders(verse);
      return null;
    }
    await render(createElement(Verse));
    for (const millis of [1000, 2000, 3000, 9000]) await act(async () => store.set(millis));
    await act(async () => store.set(10_000));
    await act(async () => store.set(11_000));
    expect(renders.mock.calls.map(([verse]) => verse)).toEqual([1, 2]);
  });
});

describe('the Bible page', () => {
  const bible = readFileSync('app/(tabs)/bible/index.tsx', 'utf8');

  it("keeps the audio's time out of the page's own state (#906)", () => {
    expect(bible).toContain('useBibleAudioShownStatus(audioPlayer');
    expect(bible).not.toContain('useBibleAudioPlayerStatus(');
    expect(bible).not.toMatch(/\[audioPositionMillis, setAudioPositionMillis\] = useState/);
    expect(bible).toContain('<AudioPositionView store={audioPosition}>');
  });
});
