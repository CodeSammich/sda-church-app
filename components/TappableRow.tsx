import { AppIcon, type MaterialCommunityIconName } from '@/components/AppIcon';
import { useTextSize } from '@/constants/TextSizeContext';
import { useAppTheme, type AppTheme } from '@/constants/Themes';
import { type ReactNode, useCallback, useMemo, useState } from 'react';
import {
  type LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  type TextStyle,
  useWindowDimensions,
  View,
} from 'react-native';
import { Text } from 'react-native-paper';

/** The least a tappable row's height, in points, on every platform. */
export const TAPPABLE_ROW_MIN_HEIGHT = 48;

/**
 * A tappable row's colours, all in one place (#757). Its words are the page's
 * own colour: blue, or gold in the dark theme, is also the section headings'
 * colour, so coloured words would read as headings. The icon, its circle and
 * the › say "tap me" instead, by their shapes too, not by colour alone. The
 * sheet a hymn row opens uses the same icon and › colours.
 */
export const getTappableRowColors = ({ colors }: Pick<AppTheme, 'colors'>) => ({
  text: colors.onSurface,
  note: colors.onSurfaceVariant,
  icon: colors.primary,
  iconCircle: colors.primaryContainer,
  chevron: colors.primary,
});

// Sizes at 100%. The circle is 32 points at the app's default 125%.
const CIRCLE_SIZE = 25.6;
const ICON_SHARE = 18 / 25.6;
export const ROW_CHEVRON_SIZE = 22;
const GAP = 10;
// Two points spare, since a word exactly as wide as its line broke on Android.
const SPARE = 2;
// The least of the row the words keep beside the icons. In less, such as on a
// 320-point phone at 200%, they were a column of single words.
const LEAST_WORDS_SHARE = 0.6;

// Chinese characters, which a line may break between, so they only need
// room for one. Any other run without a space must stay whole.
const CHINESE = '\\u3400-\\u9fff\\uf900-\\ufaff';
const WORD = new RegExp(`[^\\s${CHINESE}]+`, 'gu');
const CHINESE_CHARACTER = new RegExp(`[${CHINESE}]`, 'u');

/**
 * The pieces of `text` that a line never breaks inside, each once, and one
 * Chinese character for all of them, since they're all as wide.
 */
export const getUnbreakableWords = (text: string) => [
  ...new Set([...(text.match(WORD) ?? []), ...(text.match(CHINESE_CHARACTER) ?? [])]),
];

export type IconTextLine = Readonly<{
  text: string;
  variant: 'titleMedium' | 'bodyMedium' | 'bodySmall';
  color: string;
  fontWeight?: TextStyle['fontWeight'];
  opacity?: number;
}>;

type Size = Readonly<{ width: number; height: number }>;

const NO_LINES: readonly IconTextLine[] = [];

type IconTextRowProps = Readonly<{
  /** The words, the main ones first. */
  lines: readonly [IconTextLine, ...IconTextLine[]];
  /** The icon before the words, drawn in a square `size` points wide. */
  leading: (size: number) => ReactNode;
  /** The square's size at 100%. */
  leadingSize: number;
  /** The icon at the row's end, such as the ›. */
  trailing: (size: number) => ReactNode;
  trailingSize?: number;
  gap?: number;
  /** Other rows' words, such as a sheet's other choices', so they all get the same layout. */
  alongside?: readonly IconTextLine[];
}>;

/**
 * An icon, words, and an icon at the end, such as a tappable row's (#757) or
 * a sheet's choice. Both icons grow with the words and line up with their
 * first line.
 *
 * Sizes come from the words as drawn, measured out of sight, not worked out
 * from the text size: Android 14 and later enlarge small text more than
 * large, so a size worked out from the phone's text size can be far off
 * (#823). The words wrap between them. Where the icons would leave them less
 * than 60% of the row, or a word too little room, as with a long book name at
 * 200%, the words go under the icons and take the whole width, so no word
 * breaks. What's measured doesn't depend on which layout shows, so it can't
 * go back and forth between the two.
 */
export function IconTextRow({
  lines,
  leading,
  leadingSize,
  trailing,
  trailingSize = ROW_CHEVRON_SIZE,
  gap = GAP,
  alongside = NO_LINES,
}: IconTextRowProps) {
  const theme = useAppTheme();
  const { textScale } = useTextSize();
  const { fontScale } = useWindowDimensions();
  const [rowWidth, setRowWidth] = useState(0);
  const [sizes, setSizes] = useState<Readonly<Record<number, Size>>>({});

  const onRowLayout = useCallback(
    (event: LayoutChangeEvent) => setRowWidth(event.nativeEvent.layout.width),
    [],
  );
  const onWordsLayout = (index: number, words: number) => (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    const lineHeight = height / Math.max(1, words);
    setSizes((current) =>
      current[index]?.width === width && current[index].height === lineHeight
        ? current
        : { ...current, [index]: { width, height: lineHeight } },
    );
  };

  // The first line's height as drawn, and how much larger than at 100% that is.
  const unscaledLine = theme.fonts[lines[0].variant].lineHeight;
  const line = sizes[0]?.height || unscaledLine * fontScale;
  const scale = textScale * (line / unscaledLine);
  const leadingBox = Math.round(leadingSize * scale);
  const trailingBox = Math.round(trailingSize * scale);
  const firstLine = Math.max(line, leadingBox, trailingBox);

  const measured = useMemo(
    () => [...lines, ...alongside].map((each) => ({ ...each, words: getUnbreakableWords(each.text) })),
    [alongside, lines],
  );
  const widestWord = Math.max(0, ...measured.map((_each, index) => sizes[index]?.width ?? 0));
  const room = rowWidth - leadingBox - trailingBox - 2 * gap;
  const stacked = rowWidth > 0 && (room < LEAST_WORDS_SHARE * rowWidth || widestWord + SPARE > room);

  const icons = [leading(leadingBox), trailing(trailingBox)].map((icon, index) => (
    <View
      key={index}
      style={[styles.icon, { height: firstLine, width: index === 0 ? leadingBox : trailingBox }]}
    >
      {icon}
    </View>
  ));
  const text = (
    <View style={[styles.text, !stacked && styles.textBeside, !stacked && { paddingTop: (firstLine - line) / 2 }]}>
      {lines.map(({ text: lineText, variant, color, fontWeight, opacity }, index) => (
        <Text key={index} variant={variant} style={[{ color, opacity }, fontWeight ? { fontWeight } : null]}>
          {lineText}
        </Text>
      ))}
    </View>
  );

  return (
    <View onLayout={onRowLayout} style={stacked ? styles.stacked : [styles.beside, { columnGap: gap }]}>
      {/* Each line's words, one to a line, out of sight. */}
      <View
        accessibilityElementsHidden
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={styles.measure}
        testID="icon-text-row-measure"
      >
        {measured.map(({ fontWeight, variant, words }, index) => (
          <Text
            key={index}
            onLayout={onWordsLayout(index, words.length)}
            style={[styles.measuredWords, fontWeight ? { fontWeight } : null]}
            testID="icon-text-row-words"
            variant={variant}
          >
            {words.join('\n')}
          </Text>
        ))}
      </View>
      {stacked ? (
        <>
          <View style={styles.stackedIcons}>{icons}</View>
          {text}
        </>
      ) : (
        <>
          {icons[0]}
          {text}
          {icons[1]}
        </>
      )}
    </View>
  );
}

type TappableRowProps = Readonly<{
  /** What it opens, such as "12. Joyful, Joyful, We Adore Thee". */
  text: string;
  /** A quieter line under it, such as "No Chinese version". */
  note?: string;
  /** What kind of thing it opens, such as a note for a hymn. */
  icon: MaterialCommunityIconName;
  /** What a screen reader says, before the note. */
  accessibilityLabel: string;
  accessibilityHint?: string;
  /** A link opens outside the app, or on a web page. */
  accessibilityRole?: 'button' | 'link';
  onPress: () => void;
}>;

/**
 * One line of a page that opens something (#757): an icon in a circle that
 * says what kind of thing it is, the words, and a ›. It takes the place of a
 * big button under the words, so the whole row is the tap target, at least 48
 * points tall. A line with nothing to open is plain text instead, with no
 * icon and no ›. See "Tappable rows" in docs/UI_UX.md.
 */
export function TappableRow({
  text,
  note,
  icon,
  accessibilityLabel,
  accessibilityHint,
  accessibilityRole = 'button',
  onPress,
}: TappableRowProps) {
  const theme = useAppTheme();
  const colors = getTappableRowColors(theme);
  const lines = useMemo<readonly [IconTextLine, ...IconTextLine[]]>(
    () => [
      { text, variant: 'bodyMedium', color: colors.text },
      ...(note ? [{ text: note, variant: 'bodySmall', color: colors.note } as const] : []),
    ],
    [colors.note, colors.text, note, text],
  );

  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityLabel={note ? `${accessibilityLabel}, ${note}` : accessibilityLabel}
      accessibilityRole={accessibilityRole}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && [styles.pressed, { backgroundColor: colors.iconCircle }],
        Platform.OS === 'web' && styles.webPressable,
      ]}
    >
      <IconTextRow
        lines={lines}
        leadingSize={CIRCLE_SIZE}
        leading={(size) => (
          <View
            style={[
              styles.circle,
              { backgroundColor: colors.iconCircle, borderRadius: size / 2, height: size, width: size },
            ]}
          >
            <AppIcon name={icon} size={size * ICON_SHARE} scaleWithText={false} color={colors.icon} />
          </View>
        )}
        trailing={(size) => (
          <AppIcon name="chevron-right" size={size} scaleWithText={false} color={colors.chevron} />
        )}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  beside: {
    alignItems: 'flex-start',
    flexDirection: 'row',
  },
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    alignItems: 'center',
    flexShrink: 0,
    justifyContent: 'center',
  },
  // Out of sight, and wide enough that no word wraps. It has no height of its
  // own: on a phone, though not in a browser, the layout limits what's in a box
  // to the box's height, so in one 0 tall the words measured 0 tall. The icons
  // then took their size from the phone's text size, and at Android's largest
  // font they were drawn 1.6 times too big.
  measure: {
    left: 0,
    opacity: 0,
    position: 'absolute',
    top: 0,
    width: 4000,
  },
  measuredWords: {
    alignSelf: 'flex-start',
  },
  pressed: {
    opacity: 0.7,
  },
  // The words and the › keep the page's edges. The colour of a press reaches
  // a little past them.
  row: {
    borderRadius: 12,
    justifyContent: 'center',
    marginHorizontal: -8,
    marginTop: 2,
    minHeight: TAPPABLE_ROW_MIN_HEIGHT,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  stacked: {
    alignItems: 'stretch',
  },
  stackedIcons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  text: {
    minWidth: 0,
  },
  textBeside: {
    flex: 1,
  },
  webPressable: {
    cursor: 'pointer',
  },
});
