import {
  getDisplayedHymns,
  getHymnCrossReferences,
  isHymnalBookId,
  type HymnalHymn,
} from '@/features/hymnal/Hymnals';
import { getHymnalCrossReferences, invertNumberMap } from '@/features/hymnal/HymnalNumberMappings';

// Cases mutation testing (#600, area 3) showed unchecked in the hymn number mapping.

describe('inverting a one-way mapping', () => {
  it('turns plain numbers into numbers and leaves lettered ones as text', () => {
    const inverse = invertNumberMap({ '12': [3], '260B': [4, 5], '1a2': [6], '86': null, '300': [3] });
    expect(inverse).toEqual({ '3': [12, 300], '4': ['260B'], '5': ['260B'], '6': ['1a2'] });
    expect(typeof inverse['3']![0]).toBe('number');
    expect(typeof inverse['4']![0]).toBe('string');
  });
});

describe('looking up a pair of hymnals', () => {
  it('has no answer for a pair no table joins, in either direction', () => {
    expect(getHymnalCrossReferences('sdah-1985-en', 1, 'chinese-hymnal-707-v1')).toBeUndefined();
    expect(getHymnalCrossReferences('chinese-hymnal-707-v1', 1, 'sdah-1985-en')).toBeUndefined();
    expect(getHymnalCrossReferences('chinese-hymnal-505', 1, 'chinese-hymnal-707-v1')).toBeUndefined();
    expect(getHymnalCrossReferences('chinese-hymnal-707-v1', 1, 'chinese-hymnal-505')).toBeUndefined();
    expect(getHymnalCrossReferences('sdah-1985-en', 1, 'chinese-hymnal-505')).toEqual([5]);
    expect(getHymnalCrossReferences('chinese-hymnal-505', 5, 'sdah-1985-en')).toEqual(expect.arrayContaining([1]));
  });
});

describe('building the tables from the mapping data', () => {
  const load = () => {
    jest.resetModules();
    jest.doMock('@/features/hymnal/HymnalNumberMappings.json', () => ({
      hymnals: {},
      mappings: [
        // A hymnal the app doesn't list, either side: left out.
        { sourceHymnalId: 'not-a-hymnal', targetHymnalId: 'sdah-1985-en', numberMap: { '1': [9] } },
        { sourceHymnalId: 'sdah-1985-en', targetHymnalId: 'not-a-hymnal', numberMap: { '1': [9] } },
        // A pair given both ways.
        { sourceHymnalId: 'sdah-1985-en', targetHymnalId: 'chinese-hymnal-505', numberMap: { '1': [5, 5, 6] } },
        { sourceHymnalId: 'chinese-hymnal-505', targetHymnalId: 'sdah-1985-en', numberMap: { '5': [1], '7': null } },
        // A pair given one way: the other is its inverse.
        { sourceHymnalId: 'chinese-hymnal-506', targetHymnalId: 'sdah-1985-en', numberMap: { '5': [1], '8': [2] } },
      ],
    }));
    return require('@/features/hymnal/HymnalNumberMappings') as typeof import('@/features/hymnal/HymnalNumberMappings');
  };
  afterEach(() => {
    jest.dontMock('@/features/hymnal/HymnalNumberMappings.json');
    jest.resetModules();
  });

  it('makes one table per pair of listed hymnals, both ways', () => {
    const { HYMNAL_CROSS_REFERENCE_TABLES, getHymnalCrossReferences: lookup } = load();
    expect(HYMNAL_CROSS_REFERENCE_TABLES.map(({ hymnalIds }) => hymnalIds)).toEqual([
      ['sdah-1985-en', 'chinese-hymnal-505'],
      ['chinese-hymnal-506', 'sdah-1985-en'],
    ]);
    expect(lookup('sdah-1985-en', 1, 'chinese-hymnal-505')).toEqual([5, 5, 6]);
    expect(lookup('chinese-hymnal-505', 5, 'sdah-1985-en')).toEqual([1]);
    expect(lookup('chinese-hymnal-505', 7, 'sdah-1985-en')).toBeNull();
    expect(lookup('chinese-hymnal-506', 5, 'sdah-1985-en')).toEqual([1]);
    expect(lookup('sdah-1985-en', 1, 'chinese-hymnal-506')).toEqual([5]);
    expect(lookup('sdah-1985-en', 2, 'chinese-hymnal-506')).toEqual([8]);
    expect(lookup('sdah-1985-en', 3, 'chinese-hymnal-506')).toBeUndefined();
  });

  it('lists each equivalent hymn once, across every table', () => {
    const { getHymnEquivalents } = load();
    expect(getHymnEquivalents('sdah-1985-en', 1)).toEqual([
      { hymnalId: 'chinese-hymnal-505', number: 5 },
      { hymnalId: 'chinese-hymnal-505', number: 6 },
      { hymnalId: 'chinese-hymnal-506', number: 5 },
    ]);
    expect(getHymnEquivalents('chinese-hymnal-707-v1', 1)).toEqual([]);
  });
});

describe('hymnal ids and cross-reference chips', () => {
  it('knows only the app’s hymnal ids', () => {
    expect(isHymnalBookId('sdah-1985-en')).toBe(true);
    expect(isHymnalBookId('chinese-hymnal-505')).toBe(true);
    expect(isHymnalBookId('toString')).toBe(false);
    expect(isHymnalBookId('nope')).toBe(false);
    expect(isHymnalBookId(5)).toBe(false);
    expect(isHymnalBookId(undefined)).toBe(false);
    expect(isHymnalBookId(['sdah-1985-en'])).toBe(false);
  });

  it('says whether the other hymnal has the hymn', () => {
    const chips = getHymnCrossReferences('sdah-1985-en', 1);
    expect(chips).toEqual(expect.arrayContaining([{ hymnalId: 'chinese-hymnal-505', number: 5, available: true }]));
    expect(getHymnCrossReferences('sdah-1985-en', 99999)).toEqual([]);
  });
});

describe('searching a hymnal', () => {
  const hymn = (number: number | string, title: string, scriptureReference?: string) =>
    ({ number, title, scriptureReference } as unknown as HymnalHymn);
  const hymns = [
    hymn(1, 'Praise to the Lord'),
    hymn('260B', 'Another Song', 'Psalm 23'),
    hymn(261, 'Third Song', 'John 3:16'),
  ];

  it('returns the same list when nothing is asked', () => {
    expect(getDisplayedHymns(hymns, undefined, '')).toBe(hymns);
    expect(getDisplayedHymns(hymns, '', '  ')).toBe(hymns);
  });

  it('matches a lettered number in either case, and an English hymn’s scripture reference', () => {
    expect(getDisplayedHymns(hymns, undefined, '260b').map((each) => each.number)).toEqual(['260B']);
    expect(getDisplayedHymns(hymns, undefined, 'psalm 23').map((each) => each.number)).toEqual(['260B']);
    expect(getDisplayedHymns(hymns, undefined, 'john').map((each) => each.number)).toEqual([261]);
  });

  it('does not match words the code adds for a hymn without a reference', () => {
    for (const query of ['true', 'false', 'undefined', 'null', 'stryker']) {
      expect(getDisplayedHymns([hymn(1, 'Praise to the Lord')], undefined, query)).toEqual([]);
    }
  });

  it('puts an exact number first', () => {
    const list = [hymn(12, 'A'), hymn(112, 'B'), hymn(1, 'C')];
    expect(getDisplayedHymns(list, undefined, '1').map((each) => each.number)).toEqual([1, 12, 112]);
  });
});
