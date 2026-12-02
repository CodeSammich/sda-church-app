import { AppIcon } from '@/components/AppIcon';
import { scaleTypographyMetric, type TextScale } from '@/constants/AppPreferences';
import { useTextSize } from '@/constants/TextSizeContext';
import { useAppTheme } from '@/constants/Themes';
import type { VerseHymn } from '@/features/hymnal/HymnScripture';
import { getHymnalShortLabel, getHymnTitle } from '@/features/hymnal/HymnalLabels';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  type LayoutChangeEvent,
  Platform,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Text } from 'react-native-paper';

type VerseHymnsSectionProps = Readonly<{
  hymns: readonly VerseHymn[];
  language: string;
  labels: Readonly<{
    /** The section's heading, "Hymns on this verse". */
    title: string;
    /** "Hymn", before a row's number, for screen readers. */
    hymn: string;
    /** "Opens the hymn in the hymnal", each row's hint. */
    hint: string;
    /** "Show all 8 hymns". */
    showAll: (count: number) => string;
  }>;
  onOpenHymn: (hymn: VerseHymn) => void;
}>;

/**
 * A verse with this many hymns or fewer shows them all; one with more shows
 * the first VERSE_HYMNS_FIRST_SHOWN, and "Show all N hymns" (#870). A row
 * saying "Show 1 more" would take a row's room to save one.
 */
export const VERSE_HYMNS_ALL_SHOWN = 4;
export const VERSE_HYMNS_FIRST_SHOWN = 3;

/** How many of a verse's `count` hymns show, before or after "Show all". */
export const getShownVerseHymnCount = (count: number, expanded: boolean) =>
  expanded || count <= VERSE_HYMNS_ALL_SHOWN ? count : VERSE_HYMNS_FIRST_SHOWN;

// A row at 100%: its number and title at the verse's own size in the sheet
// (16 points, ReaderStyles.detailText), and an arrow. Besides them it takes
// the gap after the number and the gap before the arrow.
const ROW_FONT_SIZE = 16;
const ROW_LINE_HEIGHT = 24;
const ARROW_SIZE = 20;
const NUMBER_GAP = 12;
const ARROW_GAP = 8;
// Four points spare: a line exactly as wide as its room broke on Android, as
// with Home's cards' titles, and text drawn smaller than it was measured
// isn't quite in proportion (a web title fitted to the point broke).
const SPARE = 4;

/**
 * The smallest the rows get to keep a title on its line: 80% of their size at
 * the app's 100% on this phone, as Home's cards' (GRID_MENU_CARD_TEXT_MIN_SCALE).
 */
export const VERSE_HYMN_ROWS_MIN_SCALE = 0.8;

/**
 * The hymn rows' text scale (#870). `scale` is the app's text size times the
 * phone's, and `numberWidth` and `titleWidth` the widest number and title of
 * the verse's hymns at that scale, in points. The rows grow with `scale` only
 * as far as every row's number, title and arrow still fit on one line
 * `rowWidth` points wide; past that they stop growing, as Home's cards do
 * (fitGridMenuCardTextScale), so a row never wraps. Where even 100% is too
 * big, as on a 360-point phone, they're drawn smaller, down to `floor`,
 * VERSE_HYMN_ROWS_MIN_SCALE of the app's 100% on this phone. A title too long
 * for its line even then, such as "When I Survey the Wondrous Cross
 * (Rockingham Old)", is cut short in its middle on a phone, so its end, which
 * tells it from "… (Hamburg)", still shows; screen readers and the hymn's page
 * have it whole. (The web can cut only its end.)
 */
export const fitVerseHymnTextScale = (
  scale: number,
  rowWidth: number,
  numberWidth: number,
  titleWidth: number,
  floor = VERSE_HYMN_ROWS_MIN_SCALE,
) => {
  if (!(rowWidth > 0) || !(titleWidth > 0)) return scale;
  const room = rowWidth - NUMBER_GAP - ARROW_GAP - SPARE;
  const needed = numberWidth + titleWidth + ARROW_SIZE * scale;
  if (needed <= room) return scale;
  return Math.max(Math.min(scale, floor), (scale * room) / needed);
};

/**
 * The hymns written on a verse, as a section at the foot of its details
 * (#870), in place of a Hymns button and a second view: each hymn's number,
 * its title and an arrow on one row, a tap opening it in its hymnal. The
 * English hymns and their 505 twins keep a row each, one tap to one hymn.
 *
 * The rows draw their text at the app's size times the phone's themselves,
 * with the phone's scaling turned off, as Home's cards do, so they measure
 * their titles at the size they're drawn and stop growing where the longest
 * would leave its line.
 */
export function VerseHymnsSection({ hymns, labels, language, onOpenHymn }: VerseHymnsSectionProps) {
  const theme = useAppTheme();
  const { textScale } = useTextSize();
  const { fontScale } = useWindowDimensions();
  const phoneScale = Number.isFinite(fontScale) && fontScale > 0 ? fontScale : 1;
  const scale = textScale * phoneScale;
  const [expanded, setExpanded] = useState(false);
  const [rowWidth, setRowWidth] = useState(0);
  const [numberWidth, setNumberWidth] = useState(0);
  const [titleWidth, setTitleWidth] = useState(0);
  const firstRevealed = useRef<ComponentRef<typeof View>>(null);

  // Every hymn of the verse is measured, the hidden ones too, so the rows
  // keep their size when "Show all" adds the rest.
  const titles = hymns.map((hymn) => getHymnTitle(hymn.hymnalId, hymn.title, language));
  const rowScale = fitVerseHymnTextScale(
    scale,
    rowWidth,
    numberWidth,
    titleWidth,
    Math.min(scale, VERSE_HYMN_ROWS_MIN_SCALE * phoneScale),
  );
  const shown = getShownVerseHymnCount(hymns.length, expanded);

  // Once "Show all" is gone, a screen reader moves on to the first hymn it
  // added, rather than losing its place. The web has no such event.
  useEffect(() => {
    if (expanded && firstRevealed.current && Platform.OS !== 'web') {
      AccessibilityInfo.sendAccessibilityEvent(firstRevealed.current, 'focus');
    }
  }, [expanded]);

  if (hymns.length === 0) return null;

  const measured = (set: (width: number) => void) => (event: LayoutChangeEvent) =>
    set(event.nativeEvent.layout.width);
  const textStyle = (rowsScale: number, bold = false) => ({
    fontSize: scaleTypographyMetric(ROW_FONT_SIZE, rowsScale as TextScale),
    fontWeight: bold ? ('700' as const) : ('400' as const),
    lineHeight: scaleTypographyMetric(ROW_LINE_HEIGHT, rowsScale as TextScale),
  });
  const numberColumn = numberWidth > 0 ? Math.ceil((numberWidth * rowScale) / scale) : undefined;

  return (
    <View
      onLayout={measured(setRowWidth)}
      style={styles.section}
      testID="verse-hymns"
    >
      {/* Each column as wide as its widest line, at the unfitted size. */}
      <View
        accessibilityElementsHidden
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={styles.measure}
      >
        <View onLayout={measured(setNumberWidth)} testID="verse-hymns-number-measure">
          {hymns.map((hymn) => (
            <Text allowFontScaling={false} key={`${hymn.hymnalId}:${hymn.number}`} style={textStyle(scale, true)}>
              {hymn.number}
            </Text>
          ))}
        </View>
        <View onLayout={measured(setTitleWidth)} testID="verse-hymns-title-measure">
          {titles.map((title, index) => (
            <Text allowFontScaling={false} key={`${hymns[index].hymnalId}:${hymns[index].number}`} style={textStyle(scale)}>
              {title}
            </Text>
          ))}
        </View>
      </View>

      <View style={styles.heading}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <AppIcon name="music-clef-treble" size={14} color={theme.colors.tertiary} />
        </View>
        <Text accessibilityRole="header" variant="labelSmall" style={[styles.headingText, { color: theme.colors.tertiary }]}>
          {labels.title}
        </Text>
      </View>

      {hymns.slice(0, shown).map((hymn, index) => (
        <TouchableOpacity
          key={`${hymn.hymnalId}:${hymn.number}`}
          ref={index === VERSE_HYMNS_FIRST_SHOWN ? firstRevealed : undefined}
          accessibilityHint={labels.hint}
          accessibilityLabel={`${labels.hymn} ${hymn.number}, ${getHymnalShortLabel(hymn.hymnalId, language)}: ${titles[index]}`}
          accessibilityRole="button"
          onPress={() => onOpenHymn(hymn)}
          style={styles.row}
          testID="verse-hymn-row"
        >
          <Text
            allowFontScaling={false}
            style={[textStyle(rowScale, true), { color: theme.colors.primary, minWidth: numberColumn }]}
          >
            {hymn.number}
          </Text>
          <Text
            allowFontScaling={false}
            ellipsizeMode="middle"
            numberOfLines={1}
            style={[textStyle(rowScale), styles.title, { color: theme.colors.onSurface }]}
          >
            {titles[index]}
          </Text>
          <AppIcon
            name="chevron-right"
            size={ARROW_SIZE}
            textScale={rowScale as TextScale}
            color={theme.colors.onSurfaceVariant}
            style={styles.arrow}
          />
        </TouchableOpacity>
      ))}

      {shown < hymns.length ? (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ expanded: false }}
          onPress={() => setExpanded(true)}
          style={styles.showAll}
          testID="verse-hymns-show-all"
        >
          <Text allowFontScaling={false} style={[textStyle(rowScale, true), { color: theme.colors.primary }]}>
            {labels.showAll(hymns.length)}
          </Text>
          <AppIcon
            name="chevron-down"
            size={ARROW_SIZE}
            textScale={rowScale as TextScale}
            color={theme.colors.primary}
          />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    marginBottom: 2,
  },
  headingText: {
    flexShrink: 1,
  },
  // Out of sight, and wide enough that no line wraps; the section clips it.
  measure: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    left: 0,
    opacity: 0,
    position: 'absolute',
    top: 0,
    width: 4000,
  },
  arrow: {
    marginLeft: ARROW_GAP,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    minHeight: 48,
    paddingVertical: 8,
  },
  section: {
    marginBottom: 4,
    overflow: 'hidden',
  },
  showAll: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    flexDirection: 'row',
    gap: ARROW_GAP,
    minHeight: 48,
    paddingVertical: 8,
  },
  title: {
    flex: 1,
    marginLeft: NUMBER_GAP,
    minWidth: 0,
  },
});
