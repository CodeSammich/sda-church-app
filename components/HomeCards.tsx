import { GridMenuCard } from '@/components/GridMenuCard';
import { GridMenuCardGrid } from '@/components/GridMenuCardGrid';
import {
  EXTERNAL_BRAND_ASSETS,
  EXTERNAL_BRAND_ICON_CONTENT_SCALE,
} from '@/constants/ExternalBrandAssets';
import { openSabbathStream } from '@/constants/ExternalLinks';
import type { SupportedLanguage } from '@/constants/LanguageContext';
import { useAppTheme } from '@/constants/Themes';
import { openVideoIfOnline } from '@/services/OfflineVideoNotice';
import { router } from 'expo-router';
import { useMemo } from 'react';

type HomeCard = 'livestream' | 'bulletin' | 'give' | 'hymnal' | 'sabbathSchool' | 'discover';

/**
 * The cards' titles. A zero-width space (\u200b) marks where a Chinese title
 * may break, between its words, since Chinese has none between them. The card
 * keeps each word whole, so its title can grow further before the widest word
 * fills a card (#797).
 */
export const HOME_CARD_TITLES: Readonly<Record<SupportedLanguage, Readonly<Record<HomeCard, string>>>> = {
  en: {
    livestream: 'Watch Livestream',
    bulletin: 'Weekly Bulletin',
    give: 'Tithe & Offering',
    hymnal: 'Hymnal',
    sabbathSchool: 'This Week’s Lesson',
    discover: 'New Member & Visitor',
  },
  zh: {
    livestream: '觀看直播',
    bulletin: '每週週報',
    give: '奉獻',
    hymnal: '詩歌本',
    sabbathSchool: '本週\u200b安息日學\u200b課程',
    discover: '新會友／\u200b訪客',
  },
  'zh-cn': {
    livestream: '观看直播',
    bulletin: '每周周报',
    give: '奉献',
    hymnal: '诗歌本',
    sabbathSchool: '本周\u200b安息日学\u200b课程',
    discover: '新会友／\u200b访客',
  },
  es: {
    livestream: 'Ver Transmisión',
    bulletin: 'Boletín Semanal',
    give: 'Diezmos y Ofrendas',
    hymnal: 'Himnario',
    sabbathSchool: 'Lección de esta semana',
    discover: 'Nuevo miembro & Visitante',
  },
};

/** Home's six cards, two a row at every text size (GridMenuCardGrid). */
export function HomeCards({ language }: Readonly<{ language: SupportedLanguage }>) {
  const theme = useAppTheme();
  const titles = HOME_CARD_TITLES[language] ?? HOME_CARD_TITLES.en;
  // One size for every card's text: the largest, up to the reader's, at which
  // the widest word of these titles fits a card, so no word breaks.
  const fitTitles = useMemo(() => Object.values(titles), [titles]);
  return (
    <GridMenuCardGrid>
      <GridMenuCard
        fitTitles={fitTitles}
        title={titles.livestream}
        titleBlockLines={3}
        imageSource={EXTERNAL_BRAND_ASSETS.youtubeIcon.light}
        darkImageSource={EXTERNAL_BRAND_ASSETS.youtubeIcon.dark}
        imageContentScale={EXTERNAL_BRAND_ICON_CONTENT_SCALE.youtube}
        color={theme.colors.cardBgColors.livestream}
        onPress={() => void openVideoIfOnline(openSabbathStream)}
        showArrow={false}
      />
      <GridMenuCard
        fitTitles={fitTitles}
        title={titles.bulletin}
        titleBlockLines={3}
        icon="newspaper-variant-outline"
        color={theme.colors.cardBgColors.bulletin}
        iconColor={theme.colors.iconColors.bulletin}
        onPress={() =>
          router.push({
            pathname: '/home/bulletin',
            params: { backTo: '/' },
          } as any)
        }
        showArrow={false}
      />
      <GridMenuCard
        fitTitles={fitTitles}
        title={titles.give}
        titleBlockLines={3}
        icon="hand-heart-outline"
        color={theme.colors.cardBgColors.tithe}
        iconColor={theme.colors.iconColors.tithe}
        onPress={() =>
          router.push({
            pathname: '/home/give',
            params: { backTo: '/' },
          } as any)
        }
        showArrow={false}
      />
      <GridMenuCard
        fitTitles={fitTitles}
        title={titles.hymnal}
        titleBlockLines={3}
        icon="music-note"
        color={theme.colors.cardBgColors.hymnal}
        iconColor={theme.colors.iconColors.hymnal}
        onPress={() =>
          router.push({
            pathname: '/home/hymnal-selection',
            params: { backTo: '/' },
          } as any)
        }
        showArrow={false}
      />
      <GridMenuCard
        fitTitles={fitTitles}
        title={titles.sabbathSchool}
        titleBlockLines={3}
        icon="book-open-page-variant"
        color={theme.colors.cardBgColors.sabbathSchool}
        iconColor={theme.colors.iconColors.sabbathSchool}
        onPress={() =>
          router.push({
            pathname: '/sabbath-school',
            params: { backTo: '/' },
          } as any)
        }
        showArrow={false}
      />
      <GridMenuCard
        fitTitles={fitTitles}
        title={titles.discover}
        titleBlockLines={3}
        icon="compass"
        color={theme.colors.cardBgColors.discover}
        iconColor={theme.colors.iconColors.discover}
        onPress={() =>
          router.push({
            pathname: '/home/discover',
            params: { backTo: '/' },
          } as any)
        }
        showArrow={false}
      />
    </GridMenuCardGrid>
  );
}
