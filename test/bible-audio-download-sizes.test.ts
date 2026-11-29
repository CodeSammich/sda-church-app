// Cases mutation testing (#600, area 5) showed unchecked in the Bible audio download sizes.

const load = () => {
  jest.resetModules();
  jest.doMock('@/constants/BibleAudioDownloadSizes.json', () => ({
    __esModule: true,
    default: { 'narrator-a': { GEN: [1000, 0, -5, 'x', 2000], EXO: [] }, 'narrator-b': { GEN: [10, 20, 30] } },
  }));
  return require('@/services/BibleAudioDownloadSizes') as typeof import('@/services/BibleAudioDownloadSizes');
};

afterEach(() => {
  jest.dontMock('@/constants/BibleAudioDownloadSizes.json');
  jest.resetModules();
});

describe('Bible audio download sizes', () => {
  it('knows a chapter size only when it is a positive number', () => {
    const { getBibleAudioChapterBytes } = load();
    expect(getBibleAudioChapterBytes('narrator-a', 'GEN', 1)).toBe(1000);
    expect(getBibleAudioChapterBytes('narrator-a', 'GEN', 2)).toBeNull();
    expect(getBibleAudioChapterBytes('narrator-a', 'GEN', 3)).toBeNull();
    expect(getBibleAudioChapterBytes('narrator-a', 'GEN', 4)).toBeNull();
    expect(getBibleAudioChapterBytes('narrator-a', 'GEN', 5)).toBe(2000);
    expect(getBibleAudioChapterBytes('narrator-a', 'GEN', 6)).toBeNull();
    expect(getBibleAudioChapterBytes('narrator-a', 'GEN', 0)).toBeNull();
    expect(getBibleAudioChapterBytes('narrator-a', 'EXO', 1)).toBeNull();
    expect(getBibleAudioChapterBytes('nobody', 'GEN', 1)).toBeNull();
  });

  it('totals a book, and has no bytes for an unknown narrator or book', () => {
    const { getBibleAudioBookBytes } = load();
    expect(getBibleAudioBookBytes('nobody', 'GEN')).toBe(0);
    expect(getBibleAudioBookBytes('narrator-a', 'NUM')).toBe(0);
    expect(getBibleAudioBookBytes('narrator-a', 'EXO')).toBe(0);
    expect(getBibleAudioBookBytes('narrator-b', 'GEN')).toBe(60);
    expect(getBibleAudioBookBytes('narrator-b', 'GEN')).toBe(60);
    expect(getBibleAudioBookBytes('narrator-b', 'EXO')).toBe(0);
  });

  it('keeps a chapter at its recorded size within the tolerance, ends included', () => {
    const { isBibleAudioChapterSizeRight, getBibleAudioChapterSizeRange } = load();
    expect(getBibleAudioChapterSizeRange('narrator-a', 'GEN', 1)).toEqual({ min: 980, max: 1020, known: true });
    expect(isBibleAudioChapterSizeRight('narrator-a', 'GEN', 1, 980)).toBe(true);
    expect(isBibleAudioChapterSizeRight('narrator-a', 'GEN', 1, 979)).toBe(false);
    expect(isBibleAudioChapterSizeRight('narrator-a', 'GEN', 1, 1020)).toBe(true);
    expect(isBibleAudioChapterSizeRight('narrator-a', 'GEN', 1, 1021)).toBe(false);
  });

  it('allows 20 KB to 60 MB for a chapter whose size is unknown, ends included', () => {
    const { isBibleAudioChapterSizeRight, getBibleAudioChapterSizeRange } = load();
    expect(getBibleAudioChapterSizeRange('narrator-a', 'EXO', 1)).toEqual({ min: 20_000, max: 60_000_000, known: false });
    expect(isBibleAudioChapterSizeRight('narrator-a', 'EXO', 1, 19_999)).toBe(false);
    expect(isBibleAudioChapterSizeRight('narrator-a', 'EXO', 1, 20_000)).toBe(true);
    expect(isBibleAudioChapterSizeRight('narrator-a', 'EXO', 1, 60_000_000)).toBe(true);
    expect(isBibleAudioChapterSizeRight('narrator-a', 'EXO', 1, 60_000_001)).toBe(false);
  });
});
