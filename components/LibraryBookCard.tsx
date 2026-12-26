import { AppIcon } from '@/components/AppIcon';
import { LibraryCoverImage } from '@/components/LibraryCoverImage';
import { scaleTypographyMetric } from '@/constants/AppPreferences';
import { DESIGN_TOKENS } from '@/constants/Layout';
import { useTextSize } from '@/constants/TextSizeContext';
import { useAppTheme } from '@/constants/Themes';
import { useMemo } from 'react';
import {
  ImageSourcePropType,
  Platform,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { Text } from 'react-native-paper';

type LibraryBookCardProps = Readonly<{
  accessibilityHint?: string;
  author: string;
  coverSource?: ImageSourcePropType;
  coverUrls?: readonly string[];
  listLayout: boolean;
  onPress: () => void;
  title: string;
  /** A grid card's width, from getLibraryGridCardWidth; without it, half the row. */
  gridWidth?: number;
}>;

export const shouldUseLibraryListLayout = (
  windowWidth: number,
  effectiveTextScale: number,
) => {
  const safeWidth = Number.isFinite(windowWidth) ? Math.max(0, windowWidth) : 0;
  const safeScale = Number.isFinite(effectiveTextScale)
    ? Math.max(1, effectiveTextScale)
    : 1;

  // Two covers need roughly 150dp each after the page gutter and grid gap.
  // Switch early when enlarged text would leave too little room for titles.
  return safeWidth < 352 || (safeWidth - 52) / 2 < 150 * safeScale;
};

// The grid's side padding and the gap between its covers.
const GRID_PADDING = 20;
const GRID_GAP = 12;

/**
 * How many covers a row of the grid holds: two on a phone, and three once the
 * content is wide enough, as on a tablet (#324), so covers stay a sensible size
 * rather than filling half the screen.
 */
export const getLibraryGridColumns = (contentWidth: number) => (contentWidth >= 600 ? 3 : 2);

/** A grid card's width, so every cover in the grid is the same size. */
export const getLibraryGridCardWidth = (contentWidth: number) => {
  const columns = getLibraryGridColumns(contentWidth);
  return Math.floor((contentWidth - 2 * GRID_PADDING - GRID_GAP * (columns - 1)) / columns);
};

export function LibraryBookCard({
  accessibilityHint,
  author,
  coverSource,
  coverUrls,
  listLayout,
  onPress,
  title,
  gridWidth,
}: LibraryBookCardProps) {
  const theme = useAppTheme();
  const { textScale } = useTextSize();
  const styles = useMemo(() => createStyles(textScale), [textScale]);
  const accessibilityLabel = `${title}. ${author}`;

  return (
    <TouchableOpacity
      accessibilityHint={accessibilityHint}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      activeOpacity={0.72}
      onPress={onPress}
      style={[
        styles.card,
        listLayout ? styles.listCard : gridWidth ? { width: gridWidth } : styles.gridCard,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.outlineVariant,
        },
        Platform.OS === 'web' ? styles.webPressable : null,
      ]}
    >
      <View
        pointerEvents="none"
        style={[
          styles.coverFrame,
          listLayout ? styles.listCoverFrame : styles.gridCoverFrame,
          { backgroundColor: theme.colors.surfaceVariant },
        ]}
      >
        <LibraryCoverImage coverSource={coverSource} coverUrls={coverUrls} />
      </View>

      <View
        pointerEvents="none"
        style={[styles.details, listLayout ? styles.listDetails : styles.gridDetails]}
      >
        <Text style={[styles.title, { color: theme.colors.onSurface }]}>
          {title}
        </Text>
        <View style={styles.authorRow}>
          <Text
            style={[styles.author, { color: theme.colors.onSurfaceVariant }]}
          >
            {author}
          </Text>
          <AppIcon
            name="chevron-right"
            size={DESIGN_TOKENS.ICON_SIZE_STANDARD}
            color={theme.colors.primary}
          />
        </View>
      </View>
    </TouchableOpacity>
  );
}

const createStyles = (textScale: Parameters<typeof scaleTypographyMetric>[1]) =>
  StyleSheet.create({
    card: {
      borderRadius: 14,
      borderWidth: 1,
      overflow: 'hidden',
    },
    gridCard: {
      // Not flexBasis, which Yoga keeps after the window's width changes (#432).
      width: '47%',
      flexGrow: 1,
      maxWidth: '50%',
    },
    listCard: {
      alignItems: 'stretch',
      flexDirection: 'row',
      minHeight: 168,
      width: '100%',
    },
    coverFrame: {
      overflow: 'hidden',
    },
    gridCoverFrame: {
      aspectRatio: 2 / 3,
      width: '100%',
    },
    listCoverFrame: {
      alignSelf: 'center',
      flexShrink: 0,
      height: 168,
      width: 112,
    },
    details: {
      padding: 12,
    },
    // The grid stretches a card to its row's tallest (#777): the details fill
    // the space under the cover, and the author and arrow sit along the bottom.
    gridDetails: {
      flexGrow: 1,
      justifyContent: 'space-between',
    },
    listDetails: {
      flex: 1,
      justifyContent: 'center',
      minWidth: 0,
      padding: 16,
    },
    title: {
      fontSize: scaleTypographyMetric(16, textScale),
      fontWeight: '700',
      lineHeight: scaleTypographyMetric(22, textScale),
    },
    authorRow: {
      alignItems: 'flex-end',
      flexDirection: 'row',
      gap: 6,
      justifyContent: 'space-between',
      marginTop: 5,
    },
    author: {
      flex: 1,
      fontSize: scaleTypographyMetric(13, textScale),
      lineHeight: scaleTypographyMetric(19, textScale),
      minWidth: 0,
    },
    webPressable: {
      cursor: 'pointer',
    },
  });
