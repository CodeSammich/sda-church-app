import { readFileSync } from 'node:fs';

import { APP_TEXT_SIZES, findCardProblem, getCombinedTextSizes, PHONE_TEXT_SIZES } from '@/components/HomeCardSweep';
import { MAX_COMBINED_TEXT_SCALE } from '@/constants/AppPreferences';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/components/HomeCards', () => ({ HOME_CARD_TITLES: {}, HomeCards: () => null }));
jest.mock('@/constants/Themes', () => ({ useAppTheme: jest.fn() }));

// Six cards in a grid 353 points wide, as on a 393-point iPhone.
const GRID = 353;
const twoARow = Array.from({ length: 6 }, (_, index) => ({
  x: 20 + (index % 2) * 180.5,
  y: 400 + Math.floor(index / 2) * 210,
  width: 172.5,
  height: 202,
}));
const titles = Array.from({ length: 6 }, () => ({ x: 39, y: 419, width: 134, height: 25 }));
const words = [2, 2, 3, 1, 3, 4];

// The home-card-sweep key screen's own check, which has to fail on what
// members saw (#1011), or the sweep would pass on anything.
describe("the sweep of Home's cards", () => {
  it('passes six cards two a row', () => {
    expect(findCardProblem(twoARow, titles, GRID, words)).toBeNull();
  });

  it('fails six thin cards in one row', () => {
    const thin = twoARow.map((card, index) => ({ ...card, x: 20 + index * 60.2, y: 400, width: 52.2 }));
    expect(findCardProblem(thin, titles, GRID, words)).toBe('card 1 is 52 wide, not 173');
  });

  it.each([
    ['three in a row', twoARow.map((card, index) => ({ ...card, x: 20 + (index % 3) * 120, width: 112 })), /wide/],
    ['one in a row', twoARow.map((card, index) => ({ ...card, x: 20, y: 400 + index * 210, width: GRID })), /wide/],
    ['a card under its pair', twoARow.map((card, index) => (index === 1 ? { ...card, y: 500 } : card)), /beside its pair/],
    ['a card taller than the rest', twoARow.map((card, index) => (index === 5 ? { ...card, height: 230 } : card)), /tall/],
    ['a card missing', twoARow.slice(1), /5 cards/],
  ])('fails %s', (_, cards, problem) => {
    expect(findCardProblem(cards, titles, GRID, words)).toMatch(problem);
  });

  it('fails a title broken inside a word', () => {
    const broken = titles.map((title, index) => (index === 0 ? { ...title, height: 75 } : title));
    expect(findCardProblem(twoARow, broken, GRID, words)).toBe('title 1 breaks inside a word');
  });

  it("covers every step of the app's text size with every one of the phone's", () => {
    expect(APP_TEXT_SIZES[0]).toBe(1);
    expect(APP_TEXT_SIZES.at(-1)).toBe(2);
    expect(APP_TEXT_SIZES).toHaveLength(21);
    // Jest runs as an iPhone, with its twelve sizes.
    expect(PHONE_TEXT_SIZES).toHaveLength(12);
    const combined = getCombinedTextSizes();
    for (const phone of PHONE_TEXT_SIZES) expect(combined).toContain(Math.round(phone * 100) / 100);
    expect(Math.min(...combined)).toBe(0.82);
    expect(combined.filter((size) => size > MAX_COMBINED_TEXT_SCALE)).toEqual([3.57]);
  });

  it('stays out of the store builds', () => {
    const home = readFileSync('app/(tabs)/index.tsx', 'utf8');
    expect(home).toMatch(/process\.env\.EXPO_PUBLIC_KEY_SCREENS === '1' \? require\('@\/components\/HomeCardSweep'\)\.HomeCardSweep : null/);
    expect(home).not.toMatch(/from '@\/components\/HomeCardSweep'/);
  });
});
