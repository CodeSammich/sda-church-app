import { AppIcon } from '@/components/AppIcon';
import { LightStatusBar } from '@/components/LightStatusBar';
import {
  type FeaturedCarouselItem,
  LibraryFeaturedCarousel,
} from '@/components/LibraryFeaturedCarousel';
import { scaleTypographyMetric } from '@/constants/AppPreferences';
import { LanguageContext, type SupportedLanguage } from '@/constants/LanguageContext';
import { contentColumnStyle, DESIGN_TOKENS, getContentWidth } from '@/constants/Layout';
import { useTextSize } from '@/constants/TextSizeContext';
import { useAppTheme } from '@/constants/Themes';
import { useGlobalHeaderHeight } from '@/hooks/useGlobalHeaderHeight';
import { useHeroUnderStatusBar } from '@/hooks/useHeroUnderStatusBar';
import * as BibleService from '@/services/BibleService';
import { getScreenshotState } from '@/services/ScreenshotRoute';
import { useNavigationStyles } from '@/styles/NavigationStyles';
import { router, Stack, useIsFocused, useLocalSearchParams } from 'expo-router';
import {
  memo,
  useCallback,
  useContext,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  FlatList,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Searchbar, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createHymnRowStyles, HymnRow, type HymnRowLabels } from './HymnRow';
import {
  getHymnalLabel,
  getHymnalShortLabel,
  getHymnalTitleParts,
  getHymnTitle,
  type HymnalBookId,
} from './HymnalLabels';
import {
  getDisplayedHymns,
  getHymnalOrder,
  HYMNAL_SELECTION_ROUTE,
  HYMNALS,
  type HymnalHymn,
  isHymnalBookId,
} from './Hymnals';
import type { HymnNumber } from './HymnalNumberMappings';
import {
  getHymnalSearchItems,
  getOtherHymnalSearchGroups,
  type HymnalSearchItem,
} from './HymnalSearch';
import { formatHymnScriptureReference } from './HymnScripture';
import { useTabBarClearance } from '@/constants/BottomTabHeightContext';

const copy = {
  en: {
    title: 'Hymnals',
    english: 'English',
    chinese: 'Chinese',
    hymnalPage: (name: string, page: number, count: number) =>
      `${name}, hymnal ${page} of ${count}`,
    previousHymnal: 'Previous hymnal',
    nextHymnal: 'Next hymnal',
    searchEnglish: 'Search by number, title, or scripture...',
    searchChinese: 'Search by number or title...',
    searchButton: 'Search this hymnal',
    showAll: 'Show all hymns',
    noMatch: 'No hymns match your search.',
    otherHymnals: 'In other hymnals',
    showAllMatches: (count: number) => `Show all ${count}`,
    otherResultLabel: (hymnal: string, number: number | string, title: string) =>
      `${hymnal}, hymn ${number}, ${title}`,
    crossReferenceLabel: (name: string, number: HymnNumber) => `${name}, hymn ${number}`,
    crossReferenceHint: 'Shows this hymn in that hymnal',
    noChineseVersion: 'No Chinese version',
    withSinging: 'With singing',
    pianoOnly: 'Piano only',
    youtubeHint: 'Opens the video on YouTube',
    scriptureHint: 'Opens this passage in the Bible',
    englishWebPage: 'The sheet music opens on a web page.',
    chineseWebPage: 'The words open on a web page, in Simplified Chinese.',
  },
  zh: {
    title: '詩歌本',
    english: '英文',
    chinese: '中文',
    hymnalPage: (name: string, page: number, count: number) =>
      `${name}，第 ${page}/${count} 本`,
    previousHymnal: '上一本詩歌本',
    nextHymnal: '下一本詩歌本',
    searchEnglish: '按編號、標題或經文搜尋...',
    searchChinese: '按編號或標題搜尋...',
    searchButton: '搜尋這本詩歌',
    showAll: '顯示全部詩歌',
    noMatch: '沒有符合搜尋的詩歌。',
    otherHymnals: '其他詩歌本',
    showAllMatches: (count: number) => `顯示全部 ${count} 首`,
    otherResultLabel: (hymnal: string, number: number | string, title: string) =>
      `${hymnal}第 ${number} 首，${title}`,
    crossReferenceLabel: (name: string, number: HymnNumber) => `${name}第 ${number} 首`,
    crossReferenceHint: '在那本詩歌本中顯示這首詩歌',
    noChineseVersion: '無中文版',
    withSinging: '演唱',
    pianoOnly: '鋼琴伴奏',
    youtubeHint: '在 YouTube 開啟影片',
    scriptureHint: '在聖經中開啟這段經文',
    englishWebPage: '樂譜在網頁上開啟。',
    // Only a Simplified copy of the words is online.
    chineseWebPage: '歌詞在網頁上開啟，只有簡體字版。',
  },
  'zh-cn': {
    title: '诗歌本',
    english: '英文',
    chinese: '中文',
    hymnalPage: (name: string, page: number, count: number) =>
      `${name}，第 ${page}/${count} 本`,
    previousHymnal: '上一本诗歌本',
    nextHymnal: '下一本诗歌本',
    searchEnglish: '按编号、标题或经文搜索...',
    searchChinese: '按编号或标题搜索...',
    searchButton: '搜索当前诗歌本',
    showAll: '显示全部诗歌',
    noMatch: '没有符合搜索的诗歌。',
    otherHymnals: '其他诗歌本',
    showAllMatches: (count: number) => `显示全部 ${count} 首`,
    otherResultLabel: (hymnal: string, number: number | string, title: string) =>
      `${hymnal}第 ${number} 首，${title}`,
    crossReferenceLabel: (name: string, number: HymnNumber) => `${name}第 ${number} 首`,
    crossReferenceHint: '在那本诗歌本中显示这首诗歌',
    noChineseVersion: '无中文版',
    withSinging: '演唱',
    pianoOnly: '钢琴伴奏',
    youtubeHint: '在 YouTube 打开视频',
    scriptureHint: '在圣经中打开这段经文',
    englishWebPage: '乐谱在网页上打开。',
    chineseWebPage: '歌词在网页上打开。',
  },
  es: {
    title: 'Himnarios',
    english: 'Inglés',
    chinese: 'Chino',
    hymnalPage: (name: string, page: number, count: number) =>
      `${name}, himnario ${page} de ${count}`,
    previousHymnal: 'Himnario anterior',
    nextHymnal: 'Himnario siguiente',
    searchEnglish: 'Buscar por número, título o referencia...',
    searchChinese: 'Buscar por número o título...',
    searchButton: 'Buscar en este himnario',
    showAll: 'Mostrar todos los himnos',
    noMatch: 'Ningún himno coincide con tu búsqueda.',
    otherHymnals: 'En otros himnarios',
    showAllMatches: (count: number) => `Mostrar los ${count}`,
    otherResultLabel: (hymnal: string, number: number | string, title: string) =>
      `${hymnal}, himno ${number}, ${title}`,
    crossReferenceLabel: (name: string, number: HymnNumber) => `${name}, himno ${number}`,
    crossReferenceHint: 'Muestra este himno en ese himnario',
    noChineseVersion: 'Sin versión en chino',
    withSinging: 'Cantado',
    pianoOnly: 'Solo piano',
    youtubeHint: 'Abre el video en YouTube',
    scriptureHint: 'Abre este pasaje en la Biblia',
    englishWebPage: 'La partitura se abre en una página web.',
    chineseWebPage: 'La letra se abre en una página web, en chino simplificado.',
  },
} as const;

// The list holds the picked hymnal's hymns and, while searching, a heading
// and the other hymnals' matches: each hymnal's name, its first matches, and
// a button for the rest.
const OTHER_HYMNALS_HEADING = { kind: 'heading' } as const;
type OtherHymnalHeading = Readonly<{ kind: 'group'; hymnalId: HymnalBookId }>;
type OtherHymnalResult = Readonly<{ kind: 'other'; item: HymnalSearchItem }>;
type OtherHymnalMore = Readonly<{ kind: 'more'; hymnalId: HymnalBookId; count: number }>;
type HymnalListItem =
  | HymnalHymn
  | typeof OTHER_HYMNALS_HEADING
  | OtherHymnalHeading
  | OtherHymnalResult
  | OtherHymnalMore;

// Another hymnal shows this many matches until its Show all button is pressed.
const OTHER_HYMNAL_MATCH_LIMIT = 10;
const NO_HYMNALS: readonly HymnalBookId[] = [];

const isHymn = (item: HymnalListItem): item is HymnalHymn => !('kind' in item);

/** One hymnal's search, or the hymn a link or cross-reference opened in it. */
type HymnalView = Readonly<{ query: string; hymnNum?: string }>;

const EMPTY_VIEW: HymnalView = { query: '' };

const firstParam = (value?: string | string[]) => (Array.isArray(value) ? value[0] : value);

// A routed hymn shows on its own, as on the old hymnal pages; the search,
// from `highlight`, applies only when the hymnal doesn't have that hymn.
const getRoutedView = (
  hymnalId: HymnalBookId,
  hymnNum: string | undefined,
  highlight: string | undefined,
): HymnalView => {
  const hasHymn =
    !!hymnNum &&
    HYMNALS[hymnalId].getHymns().some((hymn) => hymn.number.toString() === hymnNum);
  return hasHymn ? { query: '', hymnNum } : { query: highlight ?? '', hymnNum };
};

const getHref = (route: string, params: Record<string, string | undefined>) => {
  const query = new URLSearchParams(
    Object.entries(params).filter((entry): entry is [string, string] => !!entry[1]),
  ).toString();
  return query ? `${route}?${query}` : route;
};

type HymnalScreenProps = Readonly<{
  /** The hymnal an old hymnal route opens, such as the English hymnal's. */
  defaultHymnalId?: HymnalBookId;
}>;

/**
 * The hymnal page: a carousel of the hymnals, in the Library's featured style,
 * picks one, and its search and hymns follow below, all in one list. The
 * app language's hymnals come first.
 *
 * It's at /home/hymnal-selection and at each hymnal's own older route, which
 * opens with that hymnal picked. Each route takes `hymnal` (to pick another
 * one), `hymnNum` (to show just that hymn), `highlight` (a search), and
 * `backTo`. Each hymnal keeps its own search while another one is showing,
 * and a search lists the other hymnals' matches after the hymnal's own.
 */
export function HymnalScreen({ defaultHymnalId }: HymnalScreenProps) {
  const theme = useAppTheme();
  const NavigationStyles = useNavigationStyles();
  const { textScale } = useTextSize();
  const { fontScale, width } = useWindowDimensions();
  const effectiveTextScale = fontScale * textScale;
  const useStackedActions =
    (getContentWidth(width, effectiveTextScale) - 48) / 2 < 120 * Math.max(1, effectiveTextScale);
  const rowStyles = useMemo(
    () => createHymnRowStyles(textScale, effectiveTextScale, useStackedActions),
    [effectiveTextScale, textScale, useStackedActions],
  );
  const styles = useMemo(
    () => createStyles(textScale, effectiveTextScale),
    [effectiveTextScale, textScale],
  );
  const insets = useSafeAreaInsets();
  const headerHeight = useGlobalHeaderHeight();
  const isFocused = useIsFocused();
  const { language } = useContext(LanguageContext);
  const labels = copy[language as SupportedLanguage] || copy.en;
  // The carousel is dark in both themes, so the status bar uses light icons
  // while it's behind them, and the header shows the hymnal's name once it
  // has scrolled away.
  const { heroUnderStatusBar, onHeroLayout, onScroll } = useHeroUnderStatusBar();

  const params = useLocalSearchParams<{
    backTo?: string;
    hymnal?: string;
    hymnNum?: string;
    highlight?: string;
    refresh?: string;
    section?: string;
  }>();
  const backTo = firstParam(params.backTo);
  const hymnalParam = firstParam(params.hymnal);
  const hymnNum = firstParam(params.hymnNum);
  const highlight = firstParam(params.highlight);
  const refresh = firstParam(params.refresh);
  // A key-screens build's path can ask for the page scrolled to its hymns,
  // where the header shows the hymnal's name (#797), with `section=hymns`.
  const paramSection = firstParam(params.section);
  const screenshotSection = getScreenshotState(paramSection, ['hymns'] as const);
  const routedHymnalId = isHymnalBookId(hymnalParam) ? hymnalParam : defaultHymnalId;
  const route = defaultHymnalId ? HYMNALS[defaultHymnalId].route : HYMNAL_SELECTION_ROUTE;
  const order = useMemo(() => getHymnalOrder(language), [language]);

  const [selectedId, setSelectedId] = useState<HymnalBookId>(
    () => routedHymnalId ?? order[0],
  );
  const [views, setViews] = useState<Partial<Record<HymnalBookId, HymnalView>>>(() =>
    routedHymnalId ? { [routedHymnalId]: getRoutedView(routedHymnalId, hymnNum, highlight) } : {},
  );
  const viewsRef = useRef(views);
  viewsRef.current = views;
  const listRef = useRef<FlatList<HymnalListItem>>(null);
  // Room for the last hymns to scroll clear of a floating tab bar.
  const tabBarClearance = useTabBarClearance();
  // Like the header's search: Paper's Searchbar handle isn't exported.
  const searchRef = useRef<any>(null);
  const searchTop = useRef(0);

  // A link to this page while it's open, such as the way back from the Bible,
  // picks its hymnal and hymn again.
  const routeKey = [routedHymnalId, hymnNum, highlight, refresh].join('|');
  const appliedRouteKey = useRef(routeKey);
  useEffect(() => {
    if (appliedRouteKey.current === routeKey) return;
    appliedRouteKey.current = routeKey;
    if (!routedHymnalId) return;
    setSelectedId(routedHymnalId);
    setViews((current) => ({
      ...current,
      [routedHymnalId]: getRoutedView(routedHymnalId, hymnNum, highlight),
    }));
    listRef.current?.scrollToOffset({ animated: false, offset: 0 });
  }, [highlight, hymnNum, routeKey, routedHymnalId]);

  const selectedIndex = Math.max(0, order.indexOf(selectedId));
  const selectedLabel = getHymnalLabel(selectedId, language);
  const hymns = HYMNALS[selectedId].getHymns();
  const view = views[selectedId] ?? EMPTY_VIEW;
  // The list catches up with typing a moment later, but never filters a
  // newly picked hymnal by the last one's search.
  const deferred = useDeferredValue(`${selectedId}\n${view.query}`);
  const query = deferred.startsWith(`${selectedId}\n`)
    ? deferred.slice(selectedId.length + 1)
    : view.query;
  const displayHymns = useMemo(
    () => getDisplayedHymns(hymns, view.hymnNum, query),
    [hymns, query, view.hymnNum],
  );
  const routedHymn =
    view.hymnNum !== undefined && displayHymns.length === 1 &&
    displayHymns[0].number.toString() === view.hymnNum
      ? displayHymns[0]
      : undefined;
  // A search also looks through every other hymnal, as the header's search
  // across all hymnals once did, grouped by hymnal: the one a cross-reference
  // table pairs with the picked hymnal first, each in number order.
  const otherGroups = useMemo(
    () =>
      routedHymn || !query.trim()
        ? []
        : getOtherHymnalSearchGroups(getHymnalSearchItems(language), query, {
            activeHymnalId: selectedId,
            hymnalOrder: order,
          }),
    [language, order, query, routedHymn, selectedId],
  );
  // The hymnals whose Show all was pressed, for this hymnal and search only.
  const searchKey = `${selectedId}\n${query}`;
  const [expanded, setExpanded] = useState<{
    searchKey: string;
    hymnalIds: readonly HymnalBookId[];
  }>({ searchKey: '', hymnalIds: NO_HYMNALS });
  const expandedHymnalIds = expanded.searchKey === searchKey ? expanded.hymnalIds : NO_HYMNALS;
  const showAllMatches = useCallback(
    (hymnalId: HymnalBookId) =>
      setExpanded((current) => ({
        searchKey,
        hymnalIds: [...(current.searchKey === searchKey ? current.hymnalIds : []), hymnalId],
      })),
    [searchKey],
  );
  const listData = useMemo<readonly HymnalListItem[]>(
    () =>
      otherGroups.length
        ? [
            ...displayHymns,
            OTHER_HYMNALS_HEADING,
            ...otherGroups.flatMap(({ hymnalId, hymns }): HymnalListItem[] => {
              const shown = expandedHymnalIds.includes(hymnalId)
                ? hymns
                : hymns.slice(0, OTHER_HYMNAL_MATCH_LIMIT);
              return [
                { kind: 'group', hymnalId },
                ...shown.map((item) => ({ kind: 'other' as const, item })),
                ...(shown.length < hymns.length
                  ? [{ kind: 'more' as const, hymnalId, count: hymns.length }]
                  : []),
              ];
            }),
          ]
        : displayHymns,
    [displayHymns, expandedHymnalIds, otherGroups],
  );

  const setView = useCallback(
    (hymnalId: HymnalBookId, next: HymnalView) =>
      setViews((current) => ({ ...current, [hymnalId]: next })),
    [],
  );

  const carouselItems = useMemo<FeaturedCarouselItem[]>(
    () =>
      order.map((hymnalId) => {
        const { title, edition } = getHymnalTitleParts(hymnalId, language);
        return {
          key: hymnalId,
          title,
          author: edition,
          coverSource: HYMNALS[hymnalId].cover,
          eyebrow: HYMNALS[hymnalId].language === 'en' ? labels.english : labels.chinese,
        };
      }),
    [labels, language, order],
  );

  const rowLabels = useMemo<HymnRowLabels>(
    () => ({
      hymnTitle: (hymnalId, title) => getHymnTitle(hymnalId, title, language),
      opensOnWebPage: (hymnalId) =>
        HYMNALS[hymnalId].language === 'zh' ? labels.chineseWebPage : labels.englishWebPage,
      withSinging: labels.withSinging,
      pianoOnly: labels.pianoOnly,
      youtubeHint: labels.youtubeHint,
      scriptureHint: labels.scriptureHint,
      scriptureReference: (hymnalId, reference) =>
        formatHymnScriptureReference(hymnalId, reference, language),
      crossReference: (hymnalId, number) =>
        `${getHymnalShortLabel(hymnalId, language)} · ${number}`,
      crossReferenceLabel: (hymnalId, number) =>
        labels.crossReferenceLabel(getHymnalLabel(hymnalId, language), number),
      crossReferenceHint: labels.crossReferenceHint,
      noChineseVersion: labels.noChineseVersion,
    }),
    [labels, language],
  );

  // Shows a hymn in its hymnal, as a link to it would: the same hymn from a
  // cross-reference, or a search result from another hymnal.
  const openCrossReference = useCallback(
    (hymnalId: HymnalBookId, number: HymnNumber) => {
      setSelectedId(hymnalId);
      setView(hymnalId, { query: '', hymnNum: number.toString() });
      listRef.current?.scrollToOffset({ animated: false, offset: 0 });
    },
    [setView],
  );

  // Coming back from the Bible reopens this hymnal as it was: the same hymn
  // or search, and the same place to go back to, such as the Bulletin. A
  // Chinese hymn's verse opens in the Chinese Bible, in the app's script.
  const openScripture = useCallback(
    (hymnalId: HymnalBookId, reference: string) => {
      const scripture = BibleService.parseScriptureReference(reference);
      const current = viewsRef.current[hymnalId] ?? EMPTY_VIEW;
      router.push({
        pathname: '/bible',
        params: {
          translationId:
            HYMNALS[hymnalId].language === 'zh'
              ? BibleService.DEFAULT_TRANSLATION_MAP[language === 'zh-cn' ? 'zh-cn' : 'zh']
              : 'BSB',
          backTo: getHref(route, {
            hymnal: hymnalId !== defaultHymnalId ? hymnalId : undefined,
            backTo,
            hymnNum: current.hymnNum,
            highlight: current.query,
          }),
          ...(scripture
            ? { bookId: scripture.bookId, chapter: scripture.chapter.toString() }
            : {}),
        },
      } as any);
    },
    [backTo, defaultHymnalId, language, route],
  );

  const focusSearch = useCallback(() => {
    listRef.current?.scrollToOffset({
      animated: true,
      offset: Math.max(0, searchTop.current - headerHeight - 8),
    });
    setTimeout(() => searchRef.current?.focus(), 300);
  }, [headerHeight]);

  const showHymnalName = !heroUnderStatusBar;
  const screenOptions = useMemo(
    () => ({
      title: showHymnalName ? selectedLabel : labels.title,
      backTo,
      heroUnderStatusBar,
      showTitleChip: showHymnalName,
      headerSearchButton: showHymnalName
        ? { label: labels.searchButton, onPress: focusSearch }
        : undefined,
    }),
    [backTo, focusSearch, heroUnderStatusBar, labels, selectedLabel, showHymnalName],
  );

  // Each row is in the content column on a wide screen; the carousel above
  // them spans the screen.
  const columnStyle = useMemo(() => contentColumnStyle(effectiveTextScale), [effectiveTextScale]);
  const renderItem = useCallback(
    ({ item }: { item: HymnalListItem }) => (
      <View style={columnStyle}>
        {isHymn(item) ? (
          <HymnRow
            hymnalId={selectedId}
            hymn={item}
            highlighted={item === routedHymn}
            labels={rowLabels}
            styles={rowStyles}
            onOpenScripture={openScripture}
            onOpenCrossReference={openCrossReference}
          />
        ) : item.kind === 'heading' ? (
          <Text
            accessibilityRole="header"
            style={[styles.otherHeading, { color: theme.colors.onSurface }]}
          >
            {labels.otherHymnals}
          </Text>
        ) : item.kind === 'group' ? (
          <Text
            accessibilityRole="header"
            style={[styles.otherGroupHeading, { color: theme.colors.primary }]}
          >
            {getHymnalLabel(item.hymnalId, language)}
          </Text>
        ) : item.kind === 'more' ? (
          <Pressable
            accessibilityLabel={`${labels.showAllMatches(item.count)}, ${getHymnalLabel(item.hymnalId, language)}`}
            accessibilityRole="button"
            onPress={() => showAllMatches(item.hymnalId)}
            style={({ pressed }) => [
              styles.showMore,
              { opacity: pressed ? 0.7 : 1 },
              Platform.OS === 'web' ? styles.webPressable : null,
            ]}
          >
            <Text style={[styles.showAllText, { color: theme.colors.primary }]}>
              {labels.showAllMatches(item.count)}
            </Text>
          </Pressable>
        ) : (
          <OtherHymnalRow
            accessibilityHint={labels.crossReferenceHint}
            accessibilityLabel={labels.otherResultLabel(
              getHymnalLabel(item.item.hymnalId, language),
              item.item.hymnNumber,
              item.item.title.replace(`${item.item.hymnNumber}. `, ''),
            )}
            item={item.item}
            onOpen={openCrossReference}
            styles={styles}
          />
        )}
      </View>
    ),
    [
      columnStyle,
      labels,
      language,
      openCrossReference,
      openScripture,
      routedHymn,
      rowLabels,
      rowStyles,
      selectedId,
      showAllMatches,
      styles,
      theme,
    ],
  );

  const searchPlaceholder =
    HYMNALS[selectedId].language === 'en' ? labels.searchEnglish : labels.searchChinese;

  const listHeader = (
    <View>
      <View onLayout={onHeroLayout}>
        <LibraryFeaturedCarousel
          books={carouselItems}
          nextLabel={labels.nextHymnal}
          page={selectedIndex}
          pageLabel={(page, count, book) =>
            labels.hymnalPage(`${book.title} — ${book.author}`, page, count)}
          previousLabel={labels.previousHymnal}
          onPageChange={(page) => setSelectedId(order[page] ?? order[0])}
        />
      </View>
      <View
        onLayout={(event: LayoutChangeEvent) => {
          const { height, y } = event.nativeEvent.layout;
          searchTop.current = y;
          if (screenshotSection === 'hymns') {
            // The first hymn at the top of the screen, past the carousel.
            // Android ignores a scroll while the page slides in, so it's
            // tried again once the page has settled, as the bulletin's is.
            const scroll = () => listRef.current?.scrollToOffset({ animated: false, offset: y + height });
            scroll();
            setTimeout(scroll, 500);
          }
        }}
        style={styles.searchArea}
      >
        <Searchbar
          ref={searchRef}
          accessibilityLabel={searchPlaceholder}
          iconColor={theme.colors.onSurfaceVariant}
          inputStyle={styles.searchbarInput}
          onChangeText={(text) => setView(selectedId, { query: text })}
          placeholder={searchPlaceholder}
          placeholderTextColor={theme.colors.onSurfaceVariant}
          returnKeyType="search"
          style={[
            styles.searchbar,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.outline },
          ]}
          value={view.query}
        />
      </View>
    </View>
  );

  return (
    <>
      <Stack.Screen options={screenOptions as any} />
      {isFocused && heroUnderStatusBar && <LightStatusBar />}
      <FlatList
        ref={listRef}
        style={NavigationStyles.container}
        contentContainerStyle={{ paddingBottom: insets.bottom + 50 + tabBarClearance }}
        data={listData}
        initialNumToRender={6}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        keyExtractor={(item) =>
          isHymn(item)
            ? item.number.toString()
            : item.kind === 'heading'
              ? 'other-hymnals'
              : item.kind === 'other'
                ? `${item.item.hymnalId}:${item.item.hymnNumber}`
                : `${item.kind}:${item.hymnalId}`}
        // Only when no hymnal at all has a match.
        ListEmptyComponent={
          <Text style={[styles.message, { color: theme.colors.onSurfaceVariant }]}>
            {labels.noMatch}
          </Text>
        }
        ListFooterComponent={
          routedHymn ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setView(selectedId, EMPTY_VIEW)}
              style={({ pressed }) => [
                styles.showAll,
                { opacity: pressed ? 0.7 : 1 },
                Platform.OS === 'web' ? styles.webPressable : null,
              ]}
            >
              <Text style={[styles.showAllText, { color: theme.colors.primary }]}>
                {labels.showAll}
              </Text>
            </Pressable>
          ) : undefined
        }
        ListHeaderComponent={listHeader}
        onScroll={onScroll}
        renderItem={renderItem}
        scrollEventThrottle={16}
      />
    </>
  );
}

type OtherHymnalRowProps = Readonly<{
  accessibilityHint: string;
  accessibilityLabel: string;
  item: HymnalSearchItem;
  onOpen: (hymnalId: HymnalBookId, hymnNumber: HymnNumber) => void;
  styles: ReturnType<typeof createStyles>;
}>;

/** A search result from another hymnal, under that hymnal's name: its number and title. */
const OtherHymnalRow = memo(function OtherHymnalRow({
  accessibilityHint,
  accessibilityLabel,
  item,
  onOpen,
  styles,
}: OtherHymnalRowProps) {
  const theme = useAppTheme();
  return (
    <View style={styles.otherItem}>
      <Pressable
        accessibilityHint={accessibilityHint}
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="button"
        onPress={() => onOpen(item.hymnalId, item.hymnNumber)}
        style={({ pressed }) => [
          styles.otherRow,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.outlineVariant,
            opacity: pressed ? 0.75 : 1,
          },
          Platform.OS === 'web' ? styles.webPressable : null,
        ]}
      >
        <View style={styles.otherText}>
          <Text style={[styles.otherTitle, { color: theme.colors.onSurface }]}>{item.title}</Text>
        </View>
        <AppIcon
          name="chevron-right"
          size={DESIGN_TOKENS.ICON_SIZE_STANDARD}
          color={theme.colors.onSurfaceVariant}
        />
      </Pressable>
    </View>
  );
});

const createStyles = (
  textScale: Parameters<typeof scaleTypographyMetric>[1],
  effectiveTextScale: number,
) =>
  StyleSheet.create({
    // Under the carousel's dots, which have room below them.
    searchArea: {
      ...contentColumnStyle(effectiveTextScale),
      paddingBottom: 12,
      paddingHorizontal: 20,
    },
    searchbar: {
      borderRadius: 24,
      borderWidth: 1,
      elevation: 0,
      minHeight: Math.ceil(44 + Math.max(0, effectiveTextScale - 1) * 20),
    },
    searchbarInput: {
      minHeight: 0,
      paddingBottom: 0,
      paddingTop: 0,
      fontSize: scaleTypographyMetric(16, textScale),
    },
    message: {
      fontSize: scaleTypographyMetric(15, textScale),
      lineHeight: scaleTypographyMetric(22, textScale),
      paddingHorizontal: 20,
      paddingVertical: 24,
      textAlign: 'center',
    },
    otherHeading: {
      fontSize: scaleTypographyMetric(18, textScale),
      fontWeight: '700',
      lineHeight: scaleTypographyMetric(24, textScale),
      paddingBottom: 10,
      paddingHorizontal: 20,
      paddingTop: 12,
    },
    otherItem: {
      paddingHorizontal: 20,
    },
    otherRow: {
      alignItems: 'center',
      borderRadius: 12,
      borderWidth: 1,
      flexDirection: 'row',
      gap: 8,
      marginBottom: 8,
      minHeight: Math.ceil(48 + Math.max(0, effectiveTextScale - 1) * 20),
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    otherText: {
      flex: 1,
      minWidth: 0,
    },
    // Each other hymnal's name, above its matches.
    otherGroupHeading: {
      fontSize: scaleTypographyMetric(14, textScale),
      fontWeight: '700',
      lineHeight: scaleTypographyMetric(20, textScale),
      paddingBottom: 6,
      paddingHorizontal: 20,
      paddingTop: 8,
    },
    otherTitle: {
      fontSize: scaleTypographyMetric(16, textScale),
      fontWeight: '600',
      lineHeight: scaleTypographyMetric(22, textScale),
    },
    showAll: {
      alignItems: 'center',
      alignSelf: 'center',
      justifyContent: 'center',
      minHeight: Math.ceil(44 + Math.max(0, effectiveTextScale - 1) * 20),
      paddingHorizontal: 20,
    },
    // A hymnal's Show all, under its first matches.
    showMore: {
      alignItems: 'center',
      alignSelf: 'flex-start',
      justifyContent: 'center',
      marginBottom: 8,
      minHeight: Math.ceil(44 + Math.max(0, effectiveTextScale - 1) * 20),
      paddingHorizontal: 20,
    },
    showAllText: {
      fontSize: scaleTypographyMetric(16, textScale),
      fontWeight: '700',
      lineHeight: scaleTypographyMetric(22, textScale),
    },
    webPressable: {
      cursor: 'pointer',
    },
  });
