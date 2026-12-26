import { AppIcon, type MaterialCommunityIconName } from '@/components/AppIcon';
import { WrappingButton as Button } from '@/components/WrappingButton';
import { scaleTypographyMetric } from '@/constants/AppPreferences';
import { TabBarSpacer } from '@/constants/BottomTabHeightContext';
import { LanguageContext } from '@/constants/LanguageContext';
import { contentColumnStyle } from '@/constants/Layout';
import { useTextSize } from '@/constants/TextSizeContext';
import { useAppTheme } from '@/constants/Themes';
import { useContentColumnScale } from '@/hooks/useContentColumnScale';
import { useContentSafePadding } from '@/hooks/useContentSafePadding';
import { useGlobalHeaderHeight } from '@/hooks/useGlobalHeaderHeight';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useContext, useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

type Part = Readonly<{ icon: MaterialCommunityIconName; title: string; body: string }>;

// The two sentences #816 asked for, as drafted for the pastor, who checks
// them before release (#825). The Chinese follows the order of the Chinese
// name, 基督復臨安息日會.
export const SABBATH_AND_NAME_LABELS = {
  en: {
    title: 'The Sabbath and our name',
    parts: [
      {
        icon: 'calendar-heart',
        title: 'The Sabbath',
        body: 'The Sabbath is Saturday, the seventh day of the week: it begins at sunset on Friday and ends at sunset on Saturday.',
      },
      {
        icon: 'trumpet',
        title: 'Our name',
        body: '“Seventh-day” means we keep that Sabbath, and “Adventist” means we look forward to the advent, the second coming of Jesus.',
      },
    ] as Part[],
    more: 'About Denomination',
  },
  zh: {
    title: '安息日與我們的名字',
    parts: [
      { icon: 'calendar-heart', title: '安息日', body: '安息日就是星期六，一週的第七日：從星期五日落開始，到星期六日落結束。' },
      { icon: 'trumpet', title: '我們的名字', body: '「安息日會」表示我們守第七日的安息日；「基督復臨」表示我們盼望耶穌基督再來。' },
    ] as Part[],
    more: '關於教派',
  },
  'zh-cn': {
    title: '安息日与我们的名字',
    parts: [
      { icon: 'calendar-heart', title: '安息日', body: '安息日就是星期六，一周的第七日：从星期五日落开始，到星期六日落结束。' },
      { icon: 'trumpet', title: '我们的名字', body: '「安息日会」表示我们守第七日的安息日；「基督复临」表示我们盼望耶稣基督再来。' },
    ] as Part[],
    more: '关于教派',
  },
  es: {
    title: 'El sábado y nuestro nombre',
    parts: [
      {
        icon: 'calendar-heart',
        title: 'El sábado',
        body: 'El sábado es el séptimo día de la semana: comienza al atardecer del viernes y termina al atardecer del sábado.',
      },
      {
        icon: 'trumpet',
        title: 'Nuestro nombre',
        body: '“Del Séptimo Día” significa que guardamos ese sábado, y “Adventista” significa que esperamos el advenimiento, la segunda venida de Jesús.',
      },
    ] as Part[],
    more: 'Sobre la Denominación',
  },
};

/**
 * The Sabbath and our name (#816, #823): the visitor path's second step, the
 * two words someone from outside asks about first, one sentence each, and a
 * way on to About Denomination for more.
 */
export default function SabbathAndNameScreen() {
  const { language } = useContext(LanguageContext);
  const { backTo } = useLocalSearchParams();
  const theme = useAppTheme();
  const { textScale } = useTextSize();
  const columnScale = useContentColumnScale();
  const headerHeight = useGlobalHeaderHeight();
  const safePadding = useContentSafePadding(16);
  const styles = useMemo(() => createStyles(textScale), [textScale]);
  const labels = SABBATH_AND_NAME_LABELS[language as keyof typeof SABBATH_AND_NAME_LABELS] || SABBATH_AND_NAME_LABELS.en;

  return (
    <>
      <Stack.Screen options={{ title: labels.title, backTo } as any} />
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, contentColumnStyle(columnScale), { paddingTop: headerHeight + 16 }, safePadding]}
      >
        {labels.parts.map((part) => (
          <View
            key={part.title}
            style={[styles.card, { backgroundColor: theme.colors.floatingSurface, borderColor: theme.colors.outlineVariant }]}
          >
            <View style={[styles.icon, { backgroundColor: theme.colors.floatingSelected }]}>
              <AppIcon name={part.icon} size={26} color={theme.colors.primary} />
            </View>
            <Text accessibilityRole="header" style={[styles.title, { color: theme.colors.onSurface }]}>
              {part.title}
            </Text>
            <Text style={[styles.body, { color: theme.colors.onSurface }]}>{part.body}</Text>
          </View>
        ))}
        <Button
          mode="outlined"
          icon="cross"
          onPress={() => router.push({ pathname: '/home/about-sda', params: { backTo: '/home/sabbath-and-name' } } as any)}
          style={styles.more}
        >
          {labels.more}
        </Button>
        <TabBarSpacer />
      </ScrollView>
    </>
  );
}

const createStyles = (textScale: Parameters<typeof scaleTypographyMetric>[1]) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    content: {
      paddingBottom: 24,
      paddingHorizontal: 16,
    },
    card: {
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth,
      marginBottom: 14,
      padding: 18,
    },
    icon: {
      alignItems: 'center',
      borderRadius: 999,
      height: scaleTypographyMetric(44, textScale),
      justifyContent: 'center',
      marginBottom: 12,
      width: scaleTypographyMetric(44, textScale),
    },
    title: {
      fontSize: scaleTypographyMetric(19, textScale),
      fontWeight: '700',
      lineHeight: scaleTypographyMetric(26, textScale),
    },
    body: {
      fontSize: scaleTypographyMetric(17, textScale),
      lineHeight: scaleTypographyMetric(25, textScale),
      marginTop: 6,
    },
    more: {
      alignSelf: 'flex-start',
      marginTop: 4,
    },
  });
