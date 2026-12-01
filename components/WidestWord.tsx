import { type ReactNode, useState } from 'react';
import { StyleSheet, Text, type TextStyle, useWindowDimensions, View } from 'react-native';

// Two points spare, since a word exactly as wide as its line broke on Android.
const SPARE = 2;

// The sizes tried once text must shrink, as fractions of its full size: 2%
// smaller each time, about a pixel at that size, down to a quarter.
const SMALLER = Array.from({ length: 69 }, (_, step) => 0.98 ** (step + 1));

type Size = Readonly<{ width: number; height: number }>;

/**
 * How much of its size text keeps so that the widest of `words` stays whole
 * on a line `room` points wide: all of it where the word fits, or else the
 * most that does. `text` is the text's style at the app's full size. `beside`
 * is the width of what shares the line and shrinks as the text does, such as
 * an arrow, and `least` the least of its size to keep. Until the words, and
 * `room`, have been laid out, it keeps its full size.
 *
 * Every size is measured, none worked out from another: the word is laid out
 * out of sight, in the font the app really draws, with the phone's text size,
 * on a phone and on the web alike. Android 14 and later don't scale all text
 * alike: at their largest font, 30 sp is drawn 1.3 times as large but 20 sp
 * 1.7 times. So text given 85% of its size was drawn at 96% of it, and
 * "Denomination" broke on a line worked out to hold it (#823).
 *
 * `room` mustn't depend on the result, or the two could go back and forth
 * between two sizes without end.
 *
 * `fit` multiplies the text's font size and line height. `drawn` is how much
 * of its full size the phone then draws, for an icon beside it, which doesn't
 * follow the phone's text size. `lineHeight` is a line's height as drawn, 0
 * until it's laid out. `measure` goes anywhere inside the component; it takes
 * no room and screen readers skip it.
 */
export function useWordFit({
  words,
  text,
  room,
  beside = 0,
  least = 0,
}: Readonly<{
  words: readonly string[];
  text: Readonly<{ fontSize: number; lineHeight: number; fontWeight?: TextStyle['fontWeight'] }>;
  room: number;
  beside?: number;
  least?: number;
}>): { fit: number; drawn: number; lineHeight: number; measure: ReactNode } {
  const { fontScale } = useWindowDimensions();
  const [sizes, setSizes] = useState<Record<string, Size>>({});
  const keyOf = (word: string, fit: number) => `${fontScale}|${text.fontSize}|${text.fontWeight}|${fit}|${word}`;
  const sizeOf = (word: string, fit: number): Size | undefined => sizes[keyOf(word, fit)];
  const widthOf = (word: string, fit: number) => sizeOf(word, fit)?.width ?? 0;

  const widest = words.reduce((most, word) => (widthOf(word, 1) > widthOf(most, 1) ? word : most), words[0] ?? '');
  const fullWidth = widthOf(widest, 1);
  const drawnAt = (fit: number) => (fullWidth > 0 ? widthOf(widest, fit) / fullWidth : 1);
  const fits = (fit: number) => widthOf(widest, fit) + beside * drawnAt(fit) <= room - SPARE;

  // Only a word too wide for its line is tried at smaller sizes.
  const smaller =
    room > 0 && fullWidth > 0 && !fits(1)
      ? [...SMALLER.filter((fit) => fit > least), ...(least > 0 && least < 1 ? [least] : [])]
      : [];
  const measured = smaller.filter((fit) => widthOf(widest, fit) > 0);
  const fit = measured.find(fits) ?? measured[measured.length - 1] ?? 1;

  const measure = (
    <View
      accessibilityElementsHidden
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={styles.measure}
    >
      {[...words.map((word) => [word, 1] as const), ...smaller.map((size) => [widest, size] as const)].map(
        ([word, size]) => {
          const key = keyOf(word, size);
          return (
            <Text
              key={key}
              numberOfLines={1}
              onLayout={(event) => {
                const { width, height = 0 } = event.nativeEvent.layout;
                setSizes((current) =>
                  current[key]?.width === width && current[key].height === height
                    ? current
                    : { ...current, [key]: { width, height } },
                );
              }}
              style={[text, { fontSize: text.fontSize * size, lineHeight: text.lineHeight * size }, styles.word]}
              testID="word-measure"
            >
              {word}
            </Text>
          );
        },
      )}
    </View>
  );
  return { fit, drawn: drawnAt(fit), lineHeight: sizeOf(widest, fit)?.height ?? 0, measure };
}

const styles = StyleSheet.create({
  // Out of sight and wide enough that no word wraps.
  measure: {
    left: 0,
    opacity: 0,
    position: 'absolute',
    top: 0,
    width: 4000,
  },
  word: {
    alignSelf: 'flex-start',
  },
});
