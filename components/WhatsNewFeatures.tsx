import { AppIcon, type MaterialCommunityIconName } from '@/components/AppIcon';
import { getGridMenuCardTitleWords } from '@/components/GridMenuCard';
import { useWordFit } from '@/components/WidestWord';
import { scaleTypographyMetric } from '@/constants/AppPreferences';
import type { SupportedLanguage } from '@/constants/LanguageContext';
import { keepWordsWhole } from '@/constants/LineBreaks';
import { useTextSize } from '@/constants/TextSizeContext';
import { useAppTheme } from '@/constants/Themes';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

type FeatureId = 'bulletin' | 'announcements' | 'newcomers' | 'audio';

/** The order they show in. Each is something members can do, not a new look. */
const FEATURES: readonly Readonly<{ id: FeatureId; icon: MaterialCommunityIconName }>[] = [
  { id: 'announcements', icon: 'bullhorn-outline' },
  { id: 'bulletin', icon: 'newspaper-variant-outline' },
  { id: 'newcomers', icon: 'compass' },
  { id: 'audio', icon: 'headphones' },
];

type Copy = Readonly<{
  title: string;
  subtitle: string;
  features: Readonly<Record<FeatureId, Readonly<{ title: string; text: string }>>>;
}>;

/**
 * 2.0.0's, for members who had 1.9.0 or earlier, the last in the stores, so
 * it covers 1.9.1 to 2.0.0. The names are the app's own. Announcement
 * notifications (#709) are 2.0.0's own; the rest came in 1.9.2 and 1.10.0.
 */
export const WHATS_NEW_COPY: Readonly<Record<SupportedLanguage, Copy>> = {
  en: {
    title: "What's new",
    subtitle: 'What you can do in the app',
    features: {
      bulletin: {
        title: 'Weekly Bulletin',
        text: 'Tap a hymn to open it or find its videos. You can also see when the bulletin was last updated.',
      },
      announcements: {
        title: 'Announcements',
        text: 'Turn on Announcement notifications to get the church’s announcements on Friday morning.',
      },
      newcomers: {
        title: 'New Member & Visitor',
        text: 'Follow a step-by-step guide, with what to expect on your first visit.',
      },
      audio: { title: 'Bible audio', text: 'Continue where you stopped, even after closing the app.' },
    },
  },
  zh: {
    title: '新功能',
    subtitle: '您可以在應用程式中使用這些功能',
    features: {
      bulletin: { title: '每週週報', text: '點一下詩歌，即可開啟詩歌或尋找影片，也能看到週報的最後更新時間。' },
      announcements: { title: '報告事項', text: '開啟「報告事項通知」，週五早上就能收到教會的報告事項。' },
      newcomers: { title: '新會友／訪客', text: '按照逐步指南，了解首次到訪的情況。' },
      audio: { title: '聖經有聲書', text: '從上次停止的地方繼續播放，關閉應用程式後也一樣。' },
    },
  },
  'zh-cn': {
    title: '新功能',
    subtitle: '您可以在应用中使用这些功能',
    features: {
      bulletin: { title: '每周周报', text: '点一下诗歌，即可打开诗歌或查找视频，也能看到周报的最后更新时间。' },
      announcements: { title: '报告事项', text: '开启“报告事项通知”，周五早上就能收到教会的报告事项。' },
      newcomers: { title: '新会友／访客', text: '按照逐步指南，了解首次到访的情况。' },
      audio: { title: '圣经有声书', text: '从上次停止的地方继续播放，关闭应用后也一样。' },
    },
  },
  es: {
    title: 'Novedades',
    subtitle: 'Lo que puedes hacer en la App',
    features: {
      bulletin: {
        title: 'Boletín Semanal',
        text: 'Toca un himno para abrirlo o buscar sus videos. También puedes ver cuándo se actualizó el boletín.',
      },
      announcements: {
        title: 'Anuncios',
        text: 'Activa Notificaciones de anuncios para recibir los anuncios de la iglesia el viernes por la mañana.',
      },
      newcomers: {
        title: 'Nuevo miembro & Visitante',
        text: 'Sigue una guía paso a paso, con qué esperar en tu primera visita.',
      },
      audio: { title: 'Audio de la Biblia', text: 'Continúa donde lo dejaste, aunque cierres la App.' },
    },
  },
};

const ICON_SIZE = 28;
const GAP = 14;

/**
 * What's new in this version, a short list (#669). Its text follows the
 * reader's text size, except where a word would be too wide for its line:
 * then every title, or every description, shrinks together, so no word
 * breaks. The icons keep their size, to leave the words their room, and have
 * no circle: a circled icon marks a row to tap (#757), and these aren't.
 */
export function WhatsNewFeatures({ language }: Readonly<{ language: SupportedLanguage }>) {
  const theme = useAppTheme();
  const { textScale } = useTextSize();
  const copy = WHATS_NEW_COPY[language] ?? WHATS_NEW_COPY.en;
  const [width, setWidth] = useState(0);
  const room = Math.max(0, width - ICON_SIZE - GAP);

  const items = useMemo(() => FEATURES.map((feature) => ({ ...feature, ...copy.features[feature.id] })), [copy]);
  const titleWords = useMemo(
    () => [...new Set(items.flatMap(({ title }) => getGridMenuCardTitleWords(title)))],
    [items],
  );
  // Chinese text may break between any two characters, so only words with
  // spaces around them are measured.
  const textWords = useMemo(
    () => [...new Set([copy.subtitle, ...items.map((item) => item.text)].flatMap((line) => line.match(/[A-Za-zÀ-ÿ’.,-]+/g) ?? []))],
    [copy, items],
  );
  const titleStyle = {
    fontSize: scaleTypographyMetric(18, textScale),
    fontWeight: '700',
    lineHeight: scaleTypographyMetric(24, textScale),
  } as const;
  const textStyle = {
    fontSize: scaleTypographyMetric(16, textScale),
    lineHeight: scaleTypographyMetric(23, textScale),
  };
  const headingStyle = {
    fontSize: scaleTypographyMetric(28, textScale),
    fontWeight: '700',
    lineHeight: scaleTypographyMetric(36, textScale),
  } as const;
  const heading = useWordFit({ words: getGridMenuCardTitleWords(copy.title), text: headingStyle, room: width });
  const title = useWordFit({ words: titleWords, text: titleStyle, room });
  const text = useWordFit({ words: textWords, text: textStyle, room });
  const shrunk = <T extends { fontSize: number; lineHeight: number }>(style: T, fit: number) => ({
    ...style,
    fontSize: style.fontSize * fit,
    lineHeight: style.lineHeight * fit,
  });

  return (
    <View onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)} testID="whats-new-features">
      {heading.measure}
      {title.measure}
      {text.measure}
      <Text
        accessibilityRole="header"
        style={[shrunk(headingStyle, heading.fit), styles.centred, { color: theme.colors.onSurface }]}
      >
        {keepWordsWhole(copy.title)}
      </Text>
      <Text
        style={[
          shrunk(textStyle, text.fit),
          styles.centred,
          styles.subtitle,
          { color: theme.colors.onSurfaceVariant },
        ]}
      >
        {copy.subtitle}
      </Text>
      {items.map((item) => (
        <View key={item.id} style={styles.item}>
          <AppIcon
            color={theme.colors.onSurfaceVariant}
            name={item.icon}
            scaleWithText={false}
            size={ICON_SIZE}
          />
          <View style={styles.words}>
            <Text
              accessibilityRole="header"
              style={[shrunk(titleStyle, title.fit), { color: theme.colors.onSurface }]}
            >
              {keepWordsWhole(item.title)}
            </Text>
            <Text style={[shrunk(textStyle, text.fit), { color: theme.colors.onSurface }]}>{item.text}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  centred: {
    textAlign: 'center',
  },
  item: {
    flexDirection: 'row',
    gap: GAP,
    marginBottom: 20,
  },
  subtitle: {
    marginBottom: 24,
    marginTop: 8,
  },
  words: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
});
