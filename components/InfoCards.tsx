import { AppIcon, type MaterialCommunityIconName } from '@/components/AppIcon';
import { widestWordWidth } from '@/components/WrappingActionButton';
import { scaleTypographyMetric } from '@/constants/AppPreferences';
import { getContentWidth } from '@/constants/Layout';
import { useTextSize } from '@/constants/TextSizeContext';
import { useAppTheme } from '@/constants/Themes';
import { useContentColumnScale } from '@/hooks/useContentColumnScale';
import { useDocumentStyles } from '@/styles/DocumentStyles';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from 'react-native-paper';

export type InfoCard = Readonly<{
  text: string;
  title?: string;
  /** What's in the card's strip: an icon, or else its number in the list. */
  icon?: MaterialCommunityIconName;
}>;

const STRIP_WIDTH = 52;
const STRIP_PADDING = 12;
const BODY_PADDING = 14;
const NUMBER_SIZE = 20;
const TEXT_SIZE = 16;
const TITLE_SIZE = 18;
const ICON_SIZE = 26;
// Two points spare, since a word exactly as wide as its line broke on Android.
const SPARE = 2;

// Chinese can break between its characters, so it never needs a whole line.
const CHINESE_RUN = /[\u3000-\u9fff\uf900-\ufaff\uff00-\uffef]+/gu;

/** The list's own number, such as 1. or 第一条, which the strip shows instead. */
export const withoutNumber = (text: string) => text.replace(/^(?:\d+\.|第[一二三四五六七八九十]+[條条])\s*/u, '');

/**
 * Whether the strips fit beside the cards' words, every word whole, in cards
 * `cardWidth` points wide at `textScale` (the app's size times the phone's).
 * If any doesn't, every strip goes across the top, so the cards look alike.
 */
export const stripsFitBeside = (cards: readonly InfoCard[], cardWidth: number, textScale: number) => {
  const scale = Math.max(1, textScale);
  const digits = String(cards.length).length;
  const strip = Math.max(STRIP_WIDTH, digits * NUMBER_SIZE * scale + 2 * STRIP_PADDING);
  const room = cardWidth - strip - 2 * BODY_PADDING - SPARE;
  const fits = (text: string, size: number) => widestWordWidth(text.replace(CHINESE_RUN, ' '), size * scale) <= room;
  return cards.every(({ text, title = '' }) => fits(text, TEXT_SIZE) && fits(title, TITLE_SIZE));
};

/**
 * A list with a card for each point, such as the Baptismal Vows or the church's
 * four pillars. A tinted strip down its side has its number or icon. They're
 * plain content, so nothing marks them as something to tap: no arrow, and no
 * circle around the icon, which marks a row to tap (#757, #819).
 */
export function InfoCards({ cards, testID }: Readonly<{ cards: readonly InfoCard[]; testID?: string }>) {
  const theme = useAppTheme();
  const { textScale } = useTextSize();
  const { fontScale, width: windowWidth } = useWindowDimensions();
  const DocumentStyles = useDocumentStyles();
  const columnScale = useContentColumnScale();
  // The page's sections sit 16 points in from the content column's sides.
  const cardWidth = getContentWidth(windowWidth, columnScale) - 2 * 16;
  const beside = stripsFitBeside(cards, cardWidth, textScale * fontScale);

  return (
    <View style={styles.list} testID={testID}>
      {cards.map(({ icon, text, title }, index) => (
        <View
          accessible
          accessibilityLabel={[icon ? undefined : `${index + 1}.`, title, text].filter(Boolean).join(' ')}
          key={`${index}:${title ?? text}`}
          style={[
            styles.card,
            beside && styles.cardBeside,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant },
          ]}
        >
          <View
            style={[
              styles.strip,
              beside ? styles.stripBeside : styles.stripAcross,
              { backgroundColor: theme.colors.primaryContainer },
            ]}
          >
            {icon ? (
              <AppIcon color={theme.colors.onPrimaryContainer} name={icon} size={ICON_SIZE} />
            ) : (
              <Text
                style={[
                  styles.number,
                  {
                    color: theme.colors.onPrimaryContainer,
                    fontSize: scaleTypographyMetric(NUMBER_SIZE, textScale),
                    lineHeight: scaleTypographyMetric(26, textScale),
                  },
                ]}
              >
                {index + 1}
              </Text>
            )}
          </View>
          <View style={[styles.body, beside && styles.bodyBeside]}>
            {title ? (
              <Text
                style={[
                  styles.title,
                  {
                    color: theme.colors.onSurface,
                    fontSize: scaleTypographyMetric(TITLE_SIZE, textScale),
                    lineHeight: scaleTypographyMetric(24, textScale),
                  },
                ]}
              >
                {title}
              </Text>
            ) : null}
            <Text style={[DocumentStyles.description, { color: theme.colors.onSurface }]}>{text}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: 4,
    padding: BODY_PADDING,
  },
  bodyBeside: {
    flex: 1,
    // flex: 1 leaves this at 0, and then iOS can push what's beside it off
    // the side, as it did the book list's panels (#876).
    flexShrink: 1,
    justifyContent: 'center',
    minWidth: 0,
  },
  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  cardBeside: {
    flexDirection: 'row',
  },
  list: {
    gap: 12,
    marginBottom: 12,
  },
  number: {
    fontWeight: '800',
  },
  strip: {
    justifyContent: 'center',
    paddingHorizontal: STRIP_PADDING,
  },
  stripAcross: {
    alignItems: 'flex-start',
    paddingVertical: 8,
  },
  stripBeside: {
    alignItems: 'center',
    minWidth: STRIP_WIDTH,
  },
  title: {
    fontWeight: '700',
  },
});
