import { AppIcon, type MaterialCommunityIconName } from '@/components/AppIcon';
import { getGridMenuCardTitleWords } from '@/components/GridMenuCard';
import { useWordFit } from '@/components/WidestWord';
import { scaleTypographyMetric, type TextScale } from '@/constants/AppPreferences';
import { getContentWidth } from '@/constants/Layout';
import { keepWordsWhole } from '@/constants/LineBreaks';
import { useTextSize } from '@/constants/TextSizeContext';
import { useAppTheme } from '@/constants/Themes';
import { useContentColumnScale } from '@/hooks/useContentColumnScale';
import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

export interface NewcomerPathChoice<T extends string> {
  id: T;
  label: string;
  icon: MaterialCommunityIconName;
}

const LABEL_FONT_SIZE = 17;
const LABEL_LINE_HEIGHT = 23;
const ICON_SIZE = 26;
const CHOICE_PADDING = 12;
// The chosen one's border, the wider of the two.
const CHOICE_BORDER = 2;
const GAP = 10;
// The page's side padding around the choices, for the row's width where its
// own layout hasn't been reported, as on the web.
const PAGE_PADDING = 16;

/**
 * The smallest the choices get to keep a word whole, as in a narrow iPad
 * window: 80% of their size at 100%, as Home's cards (GRID_MENU_CARD_TEXT_MIN_SCALE).
 */
export const NEWCOMER_CHOICE_MIN_SCALE = 0.8;

/**
 * The width of a line of a choice's label, in a row of the two choices
 * `rowWidth` points wide. They stay two a row at every text size, as New
 * Member & Visitor's and Home's cards always have (#387).
 */
export const getNewcomerChoiceRoom = (rowWidth: number) =>
  Math.max(0, (rowWidth - GAP) / 2 - 2 * (CHOICE_PADDING + CHOICE_BORDER));

/**
 * New Member & Visitor's two paths (#823): I'm visiting, chosen to begin with,
 * or I'm new here, side by side at every text size. A choice of one, as
 * setup's choices are: screen readers hear a radio group, and the chosen one
 * shows a check mark as well as its colour.
 */
export function NewcomerPathPicker<T extends string>({
  choices,
  selected,
  onSelect,
  label,
}: Readonly<{
  choices: readonly NewcomerPathChoice<T>[];
  selected: T;
  onSelect: (id: T) => void;
  label: string;
}>) {
  const theme = useAppTheme();
  const { textScale } = useTextSize();
  const { fontScale } = useWindowDimensions();
  const words = useMemo(
    () => [...new Set(choices.flatMap((choice) => getGridMenuCardTitleWords(choice.label)))],
    [choices],
  );
  const [rowWidth, setRowWidth] = useState(0);
  const { width: windowWidth } = useWindowDimensions();
  const columnScale = useContentColumnScale();
  // The labels and icons, together, keep the reader's size until the widest
  // word of the two labels no longer fits a line of a half-width choice, then
  // shrink just enough to keep it whole (useWordFit). Words wrap between them
  // and never break. A fit worked out from what fits, not a fixed limit, as
  // Home's cards' is (fitGridMenuCardTextScale).
  const { fit, drawn, measure } = useWordFit({
    words,
    text: {
      fontSize: scaleTypographyMetric(LABEL_FONT_SIZE, textScale),
      fontWeight: '700',
      lineHeight: scaleTypographyMetric(LABEL_LINE_HEIGHT, textScale),
    },
    room: getNewcomerChoiceRoom(rowWidth || getContentWidth(windowWidth, columnScale) - 2 * PAGE_PADDING),
    least: NEWCOMER_CHOICE_MIN_SCALE / Math.max(textScale * fontScale, NEWCOMER_CHOICE_MIN_SCALE),
  });
  const fitted = useMemo(() => createFittedStyles(textScale, fit), [fit, textScale]);

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      testID="newcomer-path-picker"
      onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)}
      style={styles.row}
    >
      {measure}
      {choices.map((choice) => {
        const isSelected = choice.id === selected;
        return (
          <Pressable
            key={choice.id}
            testID={`newcomer-path-${choice.id}`}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected }}
            // Read aloud without the marks between a Chinese label's words.
            accessibilityLabel={choice.label.replace(/\u200b/gu, '')}
            onPress={() => onSelect(choice.id)}
            style={({ pressed }) => [
              styles.choice,
              {
                backgroundColor: isSelected ? theme.colors.floatingSelected : theme.colors.floatingSurface,
                borderColor: isSelected ? theme.colors.primary : theme.colors.outline,
                borderWidth: isSelected ? 2 : 1,
              },
              pressed ? styles.pressed : null,
              Platform.OS === 'web' ? styles.webPressable : null,
            ]}
          >
            {/* The icon stops growing where the label does, so they keep in proportion. */}
            <AppIcon
              name={isSelected ? 'check-circle' : choice.icon}
              size={ICON_SIZE}
              textScale={(textScale * drawn) as TextScale}
              color={isSelected ? theme.colors.primary : theme.colors.onSurfaceVariant}
            />
            <Text
              style={[
                fitted.label,
                { color: isSelected ? theme.colors.primary : theme.colors.onSurface },
              ]}
            >
              {keepWordsWhole(choice.label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Always two a row, at every text size.
  row: {
    flexDirection: 'row',
    gap: GAP,
  },
  choice: {
    alignItems: 'center',
    borderRadius: 16,
    flex: 1,
    flexBasis: 0,
    gap: 6,
    minWidth: 0,
    padding: CHOICE_PADDING,
  },
  pressed: {
    opacity: 0.7,
  },
  webPressable: {
    cursor: 'pointer',
  } as object,
});

const createFittedStyles = (textScale: Parameters<typeof scaleTypographyMetric>[1], fit: number) =>
  StyleSheet.create({
    label: {
      fontSize: scaleTypographyMetric(LABEL_FONT_SIZE, textScale) * fit,
      fontWeight: '700',
      lineHeight: scaleTypographyMetric(LABEL_LINE_HEIGHT, textScale) * fit,
      textAlign: 'center',
    },
  });
