import { AppIcon, type MaterialCommunityIconName } from '@/components/AppIcon';
import { scaleTypographyMetric } from '@/constants/AppPreferences';
import { keepWordsWhole } from '@/constants/LineBreaks';
import { useTextSize } from '@/constants/TextSizeContext';
import { useAppTheme } from '@/constants/Themes';
import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

export interface NewcomerPathChoice<T extends string> {
  id: T;
  label: string;
  icon: MaterialCommunityIconName;
}

const LABEL_FONT_SIZE = 17;
const LABEL_LINE_HEIGHT = 23;
const CHOICE_PADDING = 12;
const GAP = 10;

/**
 * Whether the two choices fit side by side: each label's widest word on one
 * line of a half-width choice. Past that, as at 200% text, they stack, one
 * full-width choice above the other, so no word breaks and none shrinks.
 */
export const newcomerChoicesFitSideBySide = (rowWidth: number, widestWord: number) =>
  !(rowWidth > 0) || !(widestWord > 0) || widestWord <= (rowWidth - GAP) / 2 - 2 * CHOICE_PADDING - 4;

const measureWebWords = (words: readonly string[], fontSize: number) => {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return 0;
  const context = document.createElement('canvas').getContext?.('2d');
  if (!context) return 0;
  const family = getComputedStyle(document.body).fontFamily || 'sans-serif';
  context.font = `700 ${fontSize}px ${family}`;
  return Math.max(0, ...words.map((word) => context.measureText(word).width));
};

/**
 * New Member & Visitor's two paths (#823): I'm visiting, chosen to begin with,
 * or I'm new here. A choice of one, as setup's choices are: screen readers
 * hear a radio group, and the chosen one shows a check mark as well as its
 * colour.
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
  const styles = useMemo(() => createStyles(textScale), [textScale]);
  const words = useMemo(
    () => [...new Set(choices.flatMap((choice) => keepWordsWhole(choice.label).split(/[^\S\u00a0]+/u).filter(Boolean)))],
    [choices],
  );
  const [rowWidth, setRowWidth] = useState(0);
  const [measuredWord, setMeasuredWord] = useState(0);
  const widestWord =
    measuredWord || measureWebWords(words, scaleTypographyMetric(LABEL_FONT_SIZE, textScale) * fontScale);
  const sideBySide = newcomerChoicesFitSideBySide(rowWidth, widestWord);

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      testID="newcomer-path-picker"
      onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)}
      style={[styles.row, !sideBySide && styles.stacked]}
    >
      <View
        accessibilityElementsHidden
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={styles.measure}
      >
        <Text
          onTextLayout={(event) => setMeasuredWord(Math.max(0, ...event.nativeEvent.lines.map((line) => line.width)))}
          style={styles.label}
        >
          {words.join('\n')}
        </Text>
      </View>
      {choices.map((choice) => {
        const isSelected = choice.id === selected;
        return (
          <Pressable
            key={choice.id}
            testID={`newcomer-path-${choice.id}`}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected }}
            accessibilityLabel={choice.label}
            onPress={() => onSelect(choice.id)}
            style={({ pressed }) => [
              styles.choice,
              sideBySide ? styles.half : styles.full,
              {
                backgroundColor: isSelected ? theme.colors.floatingSelected : theme.colors.floatingSurface,
                borderColor: isSelected ? theme.colors.primary : theme.colors.outline,
                borderWidth: isSelected ? 2 : 1,
              },
              pressed ? styles.pressed : null,
              Platform.OS === 'web' ? styles.webPressable : null,
            ]}
          >
            <AppIcon
              name={isSelected ? 'check-circle' : choice.icon}
              size={26}
              color={isSelected ? theme.colors.primary : theme.colors.onSurfaceVariant}
            />
            <Text
              style={[
                styles.label,
                sideBySide ? styles.labelCentered : styles.labelBeside,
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

const createStyles = (textScale: Parameters<typeof scaleTypographyMetric>[1]) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      gap: GAP,
    },
    stacked: {
      flexDirection: 'column',
    },
    measure: {
      left: 0,
      opacity: 0,
      position: 'absolute',
      top: 0,
      width: 4000,
    },
    choice: {
      alignItems: 'center',
      borderRadius: 16,
      gap: 6,
      padding: CHOICE_PADDING,
    },
    half: {
      flex: 1,
      flexBasis: 0,
    },
    full: {
      flexDirection: 'row',
      gap: 12,
    },
    pressed: {
      opacity: 0.7,
    },
    webPressable: {
      cursor: 'pointer',
    } as object,
    label: {
      fontSize: scaleTypographyMetric(LABEL_FONT_SIZE, textScale),
      fontWeight: '700',
      lineHeight: scaleTypographyMetric(LABEL_LINE_HEIGHT, textScale),
    },
    labelCentered: {
      textAlign: 'center',
    },
    labelBeside: {
      flex: 1,
    },
  });
