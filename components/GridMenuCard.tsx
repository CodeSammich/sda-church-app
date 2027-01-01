import { useAppTheme } from '@/constants/Themes';
import { scaleTypographyMetric, type TextScale } from '@/constants/AppPreferences';
import { useTextSize } from '@/constants/TextSizeContext';
import { AppIcon, type MaterialCommunityIconName } from '@/components/AppIcon';
import { keepWordsWhole } from '@/constants/LineBreaks';
import React, { useMemo, useRef, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Animated,
  type ImageSourcePropType,
  PixelRatio,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { ExternalBrandIcon } from '@/components/ExternalBrandIcon';

interface GridMenuCardProps {
  title: string;
  subtitle?: string;
  /** MaterialCommunityIcons glyph for the decorative illustration area */
  icon?: MaterialCommunityIconName;
  imageSource?: ImageSourcePropType;
  darkImageSource?: ImageSourcePropType;
  /** Optional visual scale for provider assets with transparent canvas padding. */
  imageContentScale?: number;
  /** Pastel background color for the card */
  color: string;
  /** Icon tint — defaults to a semi-transparent dark of the card color */
  iconColor?: string;
  onPress?: () => void;
  style?: ViewStyle | any;
  /** Lines reserved equally across a grid so translated titles cannot resize one card. */
  titleBlockLines?: 2 | 3;
  showArrow?: boolean;
  /**
   * Every title in the card's grid. A card's text grows with the text size
   * until the widest word of any of them fills a line of its title, so cards
   * that share a grid keep one size (fitGridMenuCardTextScale). Without it, the
   * card's own title.
   */
  fitTitles?: string[];
}

export const getGridMenuCardTitleBlockMinHeight = (
  effectiveScale: number,
  titleBlockLines: 2 | 3 = 2,
) => {
  const safeScale = Number.isFinite(effectiveScale)
    ? Math.max(1, effectiveScale)
    : 1;
  // Two lines also fit one title plus its subtitle (20 + 3 + 18). Compact
  // translated grids can opt into three lines so every card reserves enough
  // room for their longest label.
  const unscaledHeight = titleBlockLines === 3 ? 60 : 41;
  // A title stands a little taller than its lines' heights added up, so a row
  // with a three-line title stood a point taller than the others (#1011).
  // Android draws each line a whole number of pixels tall, rounded up. iOS
  // rounds the whole title up, and adds a pixel when it's already whole
  // (TextMeasurementRounding.h in React Native).
  const pixels = PixelRatio.get();
  const lineHeight = scaleTypographyMetric(TITLE_LINE_HEIGHT, safeScale as TextScale);
  const titleHeight =
    Platform.OS === 'ios'
      ? Math.ceil((titleBlockLines * lineHeight + 0.001) * pixels) / pixels
      : (titleBlockLines * Math.ceil(lineHeight * pixels - 0.001)) / pixels;
  return Math.ceil(Math.max(unscaledHeight * safeScale, titleHeight) - 0.001);
};

/**
 * The card's scale before it's fitted: the app's text size times the phone's,
 * in full. The card applies it itself, with the phone's scaling turned off on
 * its Text, so it measures its words at the size they're drawn. Until 1.9.2
 * the text stopped at the default 1.25× (#387) while the card's icon and
 * height grew with the app's text size, so at 200% the icons were big and the
 * titles small.
 */
export const getGridMenuCardTextScale = (textScale: TextScale, fontScale: number) => {
  const phoneScale = Number.isFinite(fontScale) && fontScale > 0 ? fontScale : 1;
  return (textScale * phoneScale) as TextScale;
};

/** What the home-card-sweep key screen finds a card and its title by, to measure them. */
export const GRID_MENU_CARD_ID = 'grid-menu-card';
export const GRID_MENU_CARD_TITLE_ID = 'grid-menu-card-title';

// The card's padding and border on each side. The title has all the width
// between them: with 90% of it, as until 1.9.2, it stopped growing sooner.
const CARD_PADDING = 18;
const CARD_BORDER = 1;
const TITLE_FONT_SIZE = 15;
const TITLE_LINE_HEIGHT = 20;
const ICON_SIZE = 68;
// How far the icon reaches into the padding, left and below.
const ICON_BLEED = 6;
// Two points spare, since a word exactly as wide as its line broke on Android.
const SPARE = 2;
// Where a line of a title may break: a space, or a zero-width space, which
// marks the words of a long Chinese title, such as 本週 / 安息日學 / 課程, since
// Chinese has no spaces between its words. keepWordsWhole holds the rest of
// the Chinese together, and keeps its no-break spaces.
const LINE_BREAK = /[^\S\u00a0]+|\u200b/u;

/**
 * The smallest the card gets to keep a word whole, as in a narrow iPad
 * window: 80% of its size at 100%.
 */
export const GRID_MENU_CARD_TEXT_MIN_SCALE = 0.8;

/** The width of a title's lines in a card `cardWidth` points wide. */
export const getGridMenuCardTitleWidth = (cardWidth: number) => cardWidth - 2 * (CARD_PADDING + CARD_BORDER);

/** The words of a card's title, as a line may break between them. */
export const getGridMenuCardTitleWords = (title: string) =>
  keepWordsWhole(title).split(LINE_BREAK).filter(Boolean);

/**
 * The card's scale, for its title, its icon and its height alike: the reader's
 * text size, up to the largest at which the widest word of the grid's titles
 * still fits on one line of the card's title. `widthAt` is that word's width,
 * in points, as the phone draws it at a scale, or 0 until it's measured there. Home's and New Member & Visitor's cards stay
 * two a row at every size, by design (#387), so past that size a word would
 * break mid-word, as "Compañerismo" and "Denomination" did (#324). The icon and
 * the card stop growing there too, so the title stays in proportion to them;
 * until 1.9.2 they grew on with the text size while the title stayed at 1.25×.
 *
 * A word too wide is tried at the size that would fit it in proportion, then
 * measured there, and so on until it fits. One step isn't enough on the
 * iPhone, whose font is relatively wider at small sizes: "Livestream" measured
 * at its largest text, and worked out to fit, still broke (#1011).
 */
export const fitGridMenuCardTextScale = (
  scale: TextScale,
  cardWidth: number,
  widthAt: (scale: number) => number,
): TextScale => {
  const room = getGridMenuCardTitleWidth(cardWidth) - SPARE;
  let fit: number = scale;
  while (cardWidth > 0 && fit > GRID_MENU_CARD_TEXT_MIN_SCALE && widthAt(fit) > room) {
    // Rounded down to a whole percent, so each try is smaller than the last.
    fit = Math.max(GRID_MENU_CARD_TEXT_MIN_SCALE, Math.floor(((fit * room) / widthAt(fit)) * 100) / 100);
  }
  return fit as TextScale;
};

/**
 * The widest of `words` in a bold title at `scale`, measured with the
 * browser's canvas. The web has no onTextLayout, which measures them on a
 * phone.
 */
const measureWebWords = (words: string[], scale: number) => {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return 0;
  const context = document.createElement('canvas').getContext?.('2d');
  if (!context) return 0;
  const family = getComputedStyle(document.body).fontFamily || 'sans-serif';
  context.font = `700 ${TITLE_FONT_SIZE * scale}px ${family}`;
  return Math.max(0, ...words.map((word) => context.measureText(word).width));
};

export const GridMenuCard: React.FC<GridMenuCardProps> = ({
  title,
  subtitle,
  icon,
  imageSource,
  darkImageSource,
  imageContentScale = 1,
  color,
  iconColor,
  onPress,
  style,
  titleBlockLines = 2,
  showArrow = true,
  fitTitles,
}) => {
  const theme = useAppTheme();
  const { textScale } = useTextSize();
  const { fontScale } = useWindowDimensions();
  const scale = getGridMenuCardTextScale(textScale, fontScale);
  // The grid's words, each measured on a line of its own at the size the card
  // draws them, and the card's width, so the card stops growing where the
  // widest word fills its title's line.
  const fitWords = useMemo(
    () => [...new Set((fitTitles ?? [title]).flatMap(getGridMenuCardTitleWords))],
    [fitTitles, title],
  );
  const [cardWidth, setCardWidth] = useState(0);
  // The widest word's width at each size it's been measured at, by the words
  // and the size, so no width is ever taken for another size's.
  const [widths, setWidths] = useState<Readonly<Record<string, number>>>({});
  const words = fitWords.join('\n');
  const widthKey = (at: number) => `${at}|${words}`;
  const cardTextScale = fitGridMenuCardTextScale(
    scale,
    cardWidth,
    (at) => widths[widthKey(at)] ?? measureWebWords(fitWords, at),
  );
  const measureKey = widthKey(cardTextScale);
  const styles = useMemo(
    () => createStyles(textScale, cardTextScale, titleBlockLines),
    [cardTextScale, textScale, titleBlockLines],
  );
  const measureTextStyle = useMemo(
    () => ({
      fontSize: scaleTypographyMetric(TITLE_FONT_SIZE, cardTextScale),
      fontWeight: '700' as const,
      lineHeight: scaleTypographyMetric(TITLE_LINE_HEIGHT, cardTextScale),
    }),
    [cardTextScale],
  );
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.96,
      useNativeDriver: true,
      speed: 30,
      bounciness: 4,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 20,
      bounciness: 6,
    }).start();
  };

  const cardColors = theme.colors.gridMenuCard;
  const resolvedIconColor = iconColor ?? cardColors.decorativeIcon;
  // Read aloud without the marks between a Chinese title's words.
  const spokenTitle = title.replace(/\u200b/gu, '');
  return (
    <Animated.View style={[{ flexGrow: 1, transform: [{ scale: scaleAnim }] }, style]}>
      <TouchableOpacity
        nativeID={GRID_MENU_CARD_ID}
        accessibilityLabel={subtitle ? `${spokenTitle}. ${subtitle}` : spokenTitle}
        accessibilityRole={onPress ? 'button' : undefined}
        disabled={!onPress}
        style={[
          styles.card,
          { backgroundColor: color, borderColor: cardColors.border },
          onPress && Platform.OS === 'web' ? styles.webPressable : null,
        ]}
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onLayout={(event) => setCardWidth(event.nativeEvent.layout.width)}
        activeOpacity={1}
      >
        <View
          accessibilityElementsHidden
          aria-hidden
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
          style={styles.measure}
        >
          <Text
            key={measureKey}
            allowFontScaling={false}
            onTextLayout={(event) => {
              const width = Math.max(0, ...event.nativeEvent.lines.map((line) => line.width));
              setWidths((current) => (current[measureKey] === width ? current : { ...current, [measureKey]: width }));
            }}
            style={measureTextStyle}
            testID="grid-menu-card-word-measure"
          >
            {words}
          </Text>
        </View>
        {/* Title block — top left */}
        <View pointerEvents="none" style={styles.titleBlock}>
            <Text
              nativeID={GRID_MENU_CARD_TITLE_ID}
              allowFontScaling={false}
              style={[styles.title, { color: theme.colors.onSurface }]}
            >
              {keepWordsWhole(title)}
            </Text>
            {subtitle ? (
              <Text
                allowFontScaling={false}
                style={[styles.subtitle, { color: theme.colors.onSurfaceVariant }]}
              >
                {subtitle}
              </Text>
            ) : null}
        </View>

        {/* Illustration + arrow row — bottom */}
        <View pointerEvents="none" style={styles.bottomRow}>
          {/* The icon grows with the title, and stops where it does. */}
          <View style={styles.decorIconContainer}>
            {imageSource ? (
              <ExternalBrandIcon
                source={imageSource}
                darkSource={darkImageSource}
                size={ICON_SIZE}
                contentScale={imageContentScale}
                style={styles.decorIcon}
                textScale={cardTextScale}
              />
            ) : icon ? (
              <AppIcon
                name={icon}
                size={ICON_SIZE}
                color={resolvedIconColor}
                style={styles.decorIcon}
                textScale={cardTextScale}
              />
            ) : null}
          </View>
          {/* Diagonal arrow affordance */}
          {showArrow && <LinearGradient
            testID="grid-menu-card-arrow-badge"
            colors={
              theme.dark
                ? theme.gradients.metallicGold
                : [cardColors.arrowBackground, cardColors.arrowBackground]
            }
            locations={theme.dark ? [0, 0.38, 0.62, 1] : [0, 1]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.arrowBadge,
              {
                borderColor: cardColors.arrowBorder,
              },
            ]}
          >
            <AppIcon
              name="arrow-top-right"
              size={14}
              color={cardColors.arrowForeground}
            />
          </LinearGradient>}
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
};

const createStyles = (
  textScale: TextScale,
  cardTextScale: TextScale,
  titleBlockLines: 2 | 3,
) => StyleSheet.create({
  // As tall as its row, so the two cards side by side always match.
  card: {
    borderRadius: 20,
    borderWidth: CARD_BORDER,
    flexGrow: 1,
    padding: CARD_PADDING,
    minHeight: 148 + Math.round(Math.max(0, cardTextScale - 1) * 64),
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  webPressable: {
    cursor: 'pointer',
  },
  titleBlock: {
    flex: 0,
    minHeight: getGridMenuCardTitleBlockMinHeight(cardTextScale, titleBlockLines),
  },
  title: {
    fontSize: scaleTypographyMetric(TITLE_FONT_SIZE, cardTextScale),
    fontWeight: '700',
    // color will be set via theme (onSurface) in component
    lineHeight: scaleTypographyMetric(TITLE_LINE_HEIGHT, cardTextScale),
  },
  // Out of sight and wide enough that no word wraps; the card clips it.
  measure: {
    left: 0,
    opacity: 0,
    position: 'absolute',
    top: 0,
    width: 4000,
  },
  subtitle: {
    fontSize: scaleTypographyMetric(12, cardTextScale),
    lineHeight: scaleTypographyMetric(18, cardTextScale),
    // color will be set via theme (onSurfaceVariant) in component
    marginTop: 3,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  decorIcon: {
    // Offset slightly so it bleeds toward the edge for a richer look
    marginLeft: -ICON_BLEED,
    marginBottom: -ICON_BLEED,
  },
  // One height for every icon: Android draws an icon font's up to three pixels
  // taller than its size, and a picture exactly, so the rows would differ.
  decorIconContainer: {
    height: scaleTypographyMetric(ICON_SIZE, cardTextScale) - ICON_BLEED,
    position: 'relative',
  },
  decorIconBackground: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  arrowBadge: {
    width: scaleTypographyMetric(28, textScale),
    height: scaleTypographyMetric(28, textScale),
    borderRadius: scaleTypographyMetric(14, textScale),
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-end',
  },
});
