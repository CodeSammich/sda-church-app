import BaptismScreen from '@/app/(tabs)/home/baptism';
import { InfoCards, stripsFitBeside, withoutNumber } from '@/components/InfoCards';
import { BAPTISMAL_VOWS, CHURCH_LIFE_PILLARS, TEN_COMMANDMENTS } from '@/constants/DoctrineData';
import { createElement } from 'react';
import { StyleSheet, type ViewStyle } from 'react-native';
import { renderWithPreferences } from './helpers/render-preferences';

jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useLocalSearchParams: () => ({}) }));

describe('a card for each point', () => {
  it('drops only a number of the list’s own, since the strip shows it', () => {
    expect(withoutNumber('1. Truth (Apostles’ Teaching)')).toBe('Truth (Apostles’ Teaching)');
    expect(withoutNumber('第十条 不可贪恋人的房屋')).toBe('不可贪恋人的房屋');
    expect(withoutNumber('You shall not steal.')).toBe('You shall not steal.');
    expect(withoutNumber('我接受十條誡命為上帝聖德的副本')).toBe('我接受十條誡命為上帝聖德的副本');
  });

  it('puts the strips across the top only where a word wouldn’t fit beside them', () => {
    const vows = BAPTISMAL_VOWS.en.map((text) => ({ text }));
    expect(stripsFitBeside(vows, 358, 1)).toBe(true);
    expect(stripsFitBeside(vows, 358, 1.5)).toBe(true);
    expect(stripsFitBeside(vows, 288, 3.5)).toBe(false);
    // Chinese breaks between its characters, so it always fits.
    expect(stripsFitBeside([{ text: BAPTISMAL_VOWS['zh-cn'][1] }], 288, 2)).toBe(true);
  });

  it('reads each card whole, with its number, and gives nothing to tap', async () => {
    const view = await renderWithPreferences(createElement(InfoCards, { cards: [{ text: 'One' }, { text: 'Two' }], testID: 'cards' }));
    expect(view.getByLabelText('1. One')).toBeTruthy();
    expect(view.getByLabelText('2. Two')).toBeTruthy();
    expect(view.queryAllByRole('button')).toEqual([]);
    // Without this, iOS can push a long card's text past its side (#876).
    const body = view.getByTestId('cards').children[0] as unknown as { children: { props: { style: ViewStyle } }[] };
    expect(StyleSheet.flatten(body.children[1].props.style)).toMatchObject({ flex: 1, flexShrink: 1, minWidth: 0 });
  });

  it.each(['en', 'zh', 'zh-cn', 'es'] as const)('shows every pillar, vow and commandment in %s', async (language) => {
    const view = await renderWithPreferences(createElement(BaptismScreen), { language });
    const cards = (testID: string) => view.getByTestId(testID).children.length;
    const commandments = TEN_COMMANDMENTS[language].items;
    expect(cards('church-life-pillars')).toBe(4);
    expect(cards('baptismal-vows')).toBe(BAPTISMAL_VOWS[language].length);
    expect(cards('ten-commandments')).toBe(10);
    expect(cards('adventist-lifestyle')).toBe(5);
    for (const vow of BAPTISMAL_VOWS[language]) expect(view.getByText(vow)).toBeTruthy();
    for (const commandment of commandments) expect(view.getByText(withoutNumber(commandment))).toBeTruthy();
    const pillars = CHURCH_LIFE_PILLARS[language] ?? CHURCH_LIFE_PILLARS.en;
    for (const { desc, title } of pillars.items) {
      expect(view.getByText(withoutNumber(title))).toBeTruthy();
      expect(view.getByText(desc)).toBeTruthy();
    }
  });

  it('names no translation in the pillars’ introduction, which quotes no verse', () => {
    for (const { intro } of Object.values(CHURCH_LIFE_PILLARS)) {
      expect(intro).not.toMatch(/NIV|CUVS?|BSB/);
      expect(intro).toMatch(/2:42/);
    }
  });
});
