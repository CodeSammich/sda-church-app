import { act } from '@testing-library/react-native';
import { createElement } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';
import { WordByWordNote } from '@/components/WordByWordNote';
import { WordByWordVerse } from '@/components/WordByWordVerse';
import { createAudioPositionStore } from '@/services/BibleAudioStatusUpdates';
import { renderWithPreferences } from './helpers/render-preferences';

jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn().mockResolvedValue(undefined),
}));

const HIDDEN = { includeHiddenElements: true };
const words = [
  { length: 1, english: 'say' },
  { length: 2, english: 'come' },
];
const verse = (props: Partial<Parameters<typeof WordByWordVerse>[0]> = {}) =>
  createElement(
    WordByWordVerse,
    {
      text: '說、「你來。」',
      words,
      number: 3,
      showPinyin: false,
      textScale: 1,
      fallback: createElement(Text, null, 'plain verse'),
      ...props,
    },
    createElement(Text, null, 'He said, “Come.”'),
  );

describe('a word-by-word verse (#935)', () => {
  it('is one verse to a screen reader, then the English verse, not a word at a time', async () => {
    const view = await renderWithPreferences(verse());
    expect(view.getByLabelText('3 說、「你來。」')).toBeTruthy();
    expect(view.queryByText('come')).toBeNull();
    expect(view.getByText('come', HIDDEN)).toBeTruthy();
    expect(view.getByText('He said, “Come.”')).toBeTruthy();
  });

  it('centres the English under the characters, leaving unseen room under their punctuation', async () => {
    const view = await renderWithPreferences(verse());
    const row = view.getByText('come', HIDDEN).parent!;
    const [before, english, after] = row.children as any[];
    expect([before, english, after].map(({ props }) => props.children)).toEqual(['「', 'come', '。」']);
    for (const space of [before, after]) {
      expect(StyleSheet.flatten(space.props.style)).toMatchObject({ height: 0, opacity: 0, fontSize: 20 });
    }
  });

  it('marks the word being said, then the English verse', async () => {
    const position = createAudioPositionStore();
    const times = { read: [0, 0.4], said: [1, 3], english: 5 };
    const view = await renderWithPreferences(verse({ reading: { position, times, audible: false } }));
    const isMarked = (text: string) => {
      for (let node: any = view.getByText(text, HIDDEN).parent; node; node = node.parent) {
        const { backgroundColor, borderRadius } = StyleSheet.flatten(node.props.style) ?? {};
        if (backgroundColor && borderRadius === 6) return true;
      }
      return false;
    };
    for (const [seconds, marked] of [
      [0.1, 'say'],
      [0.5, 'come'],
      [2, 'say'],
      [4, 'come'],
      [6, 'He said, “Come.”'],
    ] as const) {
      await act(async () => position.set(seconds * 1000));
      expect(['say', 'come', 'He said, “Come.”'].filter(isMarked)).toEqual([marked]);
    }
  });

  it('shows the plain verse when the words do not fit it', async () => {
    const view = await renderWithPreferences(verse({ words: words.slice(1) }));
    expect(view.getByText('plain verse')).toBeTruthy();
    expect(view.queryByText('come', HIDDEN)).toBeNull();
  });
});

describe('the note above a word-by-word chapter', () => {
  it('breaks a line too long for the screen after a comma', async () => {
    const view = await renderWithPreferences(
      createElement(WordByWordNote, { text: '電腦配上英文，\n僅供學習英文，不是聖經譯本。', style: null }),
    );
    for (const clause of ['電腦配上英文，', '僅供學習英文，', '不是聖經譯本。']) {
      expect(view.getByText(clause, HIDDEN)).toBeTruthy();
    }
    expect(view.getByLabelText('電腦配上英文， 僅供學習英文，不是聖經譯本。')).toBeTruthy();
  });
});
