import { type ReactNode, useCallback, useState } from 'react';
import { type StyleProp, StyleSheet, Text, type TextStyle, View } from 'react-native';

/**
 * The widest of `words`, as drawn in `style`, measured by laying each out on
 * its own, out of sight: on a phone and on the web alike, in the font the
 * app really draws, at the reader's text size and the phone's. `measure` goes
 * anywhere inside the component; it takes no room and screen readers skip it.
 * Until each word has been laid out, `widest` is 0.
 */
export function useWidestWord(
  words: readonly string[],
  style: StyleProp<TextStyle>,
  sizeKey: string | number,
): { widest: number; measure: ReactNode } {
  const [widths, setWidths] = useState<Record<string, number>>({});
  const keyOf = useCallback((word: string) => `${sizeKey}|${word}`, [sizeKey]);
  const widest = Math.max(0, ...words.map((word) => widths[keyOf(word)] ?? 0));
  const measure = (
    <View
      accessibilityElementsHidden
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={styles.measure}
    >
      {words.map((word) => (
        <Text
          key={keyOf(word)}
          numberOfLines={1}
          onLayout={(event) => {
            const { width } = event.nativeEvent.layout;
            setWidths((current) => (current[keyOf(word)] === width ? current : { ...current, [keyOf(word)]: width }));
          }}
          style={[style, styles.word]}
        >
          {word}
        </Text>
      ))}
    </View>
  );
  return { widest, measure };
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
