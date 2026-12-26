import { contentColumnStyle } from '@/constants/Layout';
import {
  getBackAction,
  getBackTarget,
  hasHeaderBackButton,
} from '@/constants/BackNavigation';
import {
  getBibleReaderUiTextScale,
  scaleTypographyMetric,
} from '@/constants/AppPreferences';
import { LanguageContext } from '@/constants/LanguageContext';
import { UIStateContext } from '@/constants/UIStateContext';
import { useTextSize } from '@/constants/TextSizeContext';
import { keepWordsWhole } from '@/constants/LineBreaks';
import {
  fitHeaderTitleScale,
  getGlobalHeaderHeightForScale,
  getHeaderTitleFontSize,
  getHeaderTitleMinWidth,
  getHeaderFontScale,
  HEADER_MAX_FONT_SCALE,
  getBibleControlsLayout,
  isHeroUnderStatusBar,
  shortestTranslationLabel,
} from '@/hooks/useGlobalHeaderHeight';
import { filterHeaderSearchItems } from '@/features/hymnal/HymnalSearch';
import {
  BIBLE_SEARCH_LABELS,
  useBibleSearchRows,
  type BibleSearchOptions,
  type BibleSearchRow,
} from '@/hooks/useBibleSearch';
import { useContentColumnScale } from '@/hooks/useContentColumnScale';
import { prepareBibleSearch } from '@/services/BibleSearch';
import { isKeyScreensBuild } from '@/services/ScreenshotRoute';
import { useAppTheme } from '@/constants/Themes';
import { AppIcon, type MaterialCommunityIconName } from '@/components/AppIcon';
import { getFloatingSurfaceStyle } from '@/components/CapsuleTabBar';
import {
  getDockControlBorderColor,
  getDockControlColor,
  getDockControlContentColor,
} from '@/components/TabBarItems';
import { router, useGlobalSearchParams, usePathname, useSegments } from 'expo-router';
import {
  useContext,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import {
  Animated,
  BackHandler,
  FlatList,
  PixelRatio,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Appbar, List, Portal, Searchbar, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const HERO_HEADER_ROUTES = new Set([
  'about-my-church',
  'about-sda',
  'baptism',
  'bulletin',
  'discover',
  'fellowship',
  'give',
  // The hymnal page, at its own route and each hymnal's.
  'hymnal-selection',
  'english-hymnal',
  'chinese-505-hymnal',
  'chinese-506-hymnal',
  'chinese-707-new-simplified-hymnal',
  'chinese-707-four-part-hymnal',
  'chinese-707-standard-hymnal',
  'team',
]);

// Other routes whose page opens with a hero image under the status bar. The
// `index` routes are Home, Explore, and You; the Bible's is too, so the check
// leaves the Bible out.
const HERO_UNDER_STATUS_BAR_ROUTES = new Set([
  'index',
  'library',
  'library/[collection]',
  'sabbath-school',
]);

export { UIStateContext };

type CustomHeaderSearchItem = {
  icon?: string;
  key: string;
  onPress: () => void;
  searchText?: string;
  subtitle: string;
  title: string;
};
type CustomHeaderSearch = {
  items: readonly CustomHeaderSearchItem[];
  placeholder: string;
};
// A search button beside the title chip, for a page whose search field is in
// the page, such as the hymnal page once its search has scrolled away.
type HeaderSearchButton = {
  label: string;
  onPress: () => void;
  /** Another action in the same round button, such as the Sabbath Encouragement's Hide all (#936). */
  icon?: MaterialCommunityIconName;
};
type HeaderSearchResult = BibleSearchRow | CustomHeaderSearchItem;

type BibleTranslationChipItem = Readonly<{
  badge: string;
  label: string;
}>;

// The space to the right of the title's chip.
const TITLE_CHIP_MARGIN_RIGHT = 12;

export const GlobalHeader = (props: any) => {
  const { language } = useContext(LanguageContext);
  const segments = useSegments();
  const pathname = usePathname();
  const globalParams = useGlobalSearchParams<{ backTo?: string | string[]; search?: string | string[] }>();
  // Expo typed routes expose segments as a tuple union. Widen it for generic
  // route membership checks while preserving the runtime values.
  const routeSegments: readonly string[] = segments;
  const isBiblePage = routeSegments.includes('bible');
  const bibleTranslation = props.options?.bibleTranslation as string | undefined;
  const bibleTranslationItems = props.options?.bibleTranslationItems as
    | readonly BibleTranslationChipItem[]
    | undefined;
  const bibleTranslationAccessibilityLabel =
    (props.options?.bibleTranslationAccessibilityLabel as string | undefined) ||
    bibleTranslation;
  const theme = useAppTheme();
  const { textScale } = useTextSize();
  const columnScale = useContentColumnScale();

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [isSearching, setIsSearching] = useState(false);
  const [isBibleSearchExpanded, setIsBibleSearchExpanded] = useState(false);
  const searchExpansion = useRef(new Animated.Value(0)).current;
  const searchRef = useRef<any>(null);
  const headerRef = useRef<ComponentRef<typeof View>>(null);
  const insets = useSafeAreaInsets();
  const { fontScale, width: windowWidth } = useWindowDimensions();
  const [measuredHeaderContentHeight, setMeasuredHeaderContentHeight] = useState(0);
  const headerTextScale = isBiblePage
    ? getBibleReaderUiTextScale(textScale)
    : textScale;
  // The header follows the system text size only up to a cap; see
  // HEADER_MAX_FONT_SCALE. Every text in it passes the same cap to React Native.
  const effectiveTextScale = Math.max(1, getHeaderFontScale(fontScale) * headerTextScale);
  const compactControlHeight = Math.ceil(44 + (effectiveTextScale - 1) * 24);
  const wrappedControlHeight = Math.max(
    compactControlHeight,
    Math.ceil(40 * effectiveTextScale + 12),
  );

  const { menuAnim, setBibleControlsStacked } = useContext(UIStateContext);
  const [headerHeight, setHeaderHeight] = useState(0);

  // Animate the header off the top of the screen
  const headerTranslateY = menuAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-((headerHeight || 150) + insets.top + 16), 0],
  });

  // Clear search state whenever the navigation path changes (switching tabs or views)
  useEffect(() => {
    setSearchQuery('');
    setIsSearching(false);
    setIsBibleSearchExpanded(false);
    searchExpansion.setValue(0);
  }, [segments.join('/')]);

  // A pillar root is the entry-point for one of our four main tabs (Tenet 5 & 7).
  // We use route segments to identify the root index files of the pillar folders.
  // In Expo Router, the (tabs) group and the tab names form the first 1-2 segments.
  const backTo = props.options?.backTo;
  const isPillarRoot = !hasHeaderBackButton(routeSegments, backTo);

  const customHeaderSearch = props.options?.headerSearch as
    | CustomHeaderSearch
    | undefined;
  const isHeaderSearchPage = Boolean(customHeaderSearch);
  const headerSearchButton = props.options?.headerSearchButton as
    | HeaderSearchButton
    | undefined;
  const isSubPage = !isPillarRoot;

  const title = props.options?.title;
  // In Chinese, a title breaks only between its words, never inside one, as
  // 505 版 did (#797).
  const shownTitle = typeof title === 'string' ? keepWordsWhole(title) : title;
  const onBibleTranslationPress = props.options?.onBibleTranslationPress as
    | (() => void)
    | undefined;
  const onBibleVerseHelpPress = props.options?.onBibleVerseHelpPress as
    | (() => void)
    | undefined;
  const bibleVerseHelpLabel =
    (props.options?.bibleVerseHelpLabel as string | undefined) || 'Using verses';
  const onBibleSavedVersesPress = props.options?.onBibleSavedVersesPress as
    | (() => void)
    | undefined;
  const bibleSavedVerseCount = (props.options?.bibleSavedVerseCount || 0) as number;
  const bibleSavedVersesLabel =
    (props.options?.bibleSavedVersesLabel as string | undefined) || 'Saved verses';
  // Whole-Bible search (#516), from the Bible screen.
  const bibleSearch = props.options?.bibleSearch as BibleSearchOptions | undefined;
  // The translation button shares a row with the icon buttons. When the row
  // is tight it gives up its translation names first, cut short with "…" and
  // then dropped, and last its language badges: it takes a row of its own
  // only when even the badges alone can't fit (#376). Stacking
  // whenever the full button didn't fit left a wide, mostly empty button and a
  // back arrow between the rows. Hidden copies measure each form.
  const [bibleRowWidth, setBibleRowWidth] = useState(0);
  const [fullButtonWidth, setFullButtonWidth] = useState(0);
  const [shortestButtonWidth, setShortestButtonWidth] = useState(0);
  const [badgesOnlyButtonWidth, setBadgesOnlyButtonWidth] = useState(0);
  const bibleControlsLayout =
    isBiblePage && bibleTranslation
      ? getBibleControlsLayout({
          rowWidth: bibleRowWidth,
          fullButtonWidth,
          shortestButtonWidth,
          badgesOnlyButtonWidth,
          iconButtonCount: 1 + (onBibleVerseHelpPress ? 1 : 0) + (onBibleSavedVersesPress ? 1 : 0),
          iconButtonSize: compactControlHeight,
        })
      : { stack: false, hideTranslationNames: false };
  const stackBibleControls = bibleControlsLayout.stack;
  // Every tab's header stays mounted and sees the Bible's route while it's
  // open, so only the header showing the Bible's controls reports them.
  useEffect(() => {
    if (isBiblePage && bibleTranslation) setBibleControlsStacked(stackBibleControls);
  }, [bibleTranslation, isBiblePage, setBibleControlsStacked, stackBibleControls]);
  const isHeroHeaderRoute = HERO_HEADER_ROUTES.has(props.route?.name);
  const showTitleChip = props.options?.showTitleChip ?? !isHeroHeaderRoute;
  const appBarHeight = getGlobalHeaderHeightForScale(
    effectiveTextScale,
    stackBibleControls,
    showTitleChip ? measuredHeaderContentHeight : 0,
  );
  const titleChipAnim = useRef(new Animated.Value(showTitleChip ? 1 : 0)).current;

  useEffect(() => {
    setMeasuredHeaderContentHeight(0);
  }, [effectiveTextScale, title, windowWidth]);

  // The title stays on one line where it can (#797): a hidden copy measures
  // it at its full size, and where it's wider than the chip's room it's drawn
  // smaller, down to HEADER_TITLE_MIN_SCALE, then wraps between its words.
  const [titleAreaWidth, setTitleAreaWidth] = useState(0);
  const [titleWidth, setTitleWidth] = useState(0);
  const titleChipPadding = effectiveTextScale >= 1.75 ? 8 : 16;
  const titleChipMaxWidth =
    windowWidth - insets.left - insets.right - 86 - (headerSearchButton ? compactControlHeight + 12 : 0);
  const titleRoom = Math.min(titleAreaWidth - TITLE_CHIP_MARGIN_RIGHT, titleChipMaxWidth) - 2 * titleChipPadding;
  const titleScale = fitHeaderTitleScale(titleWidth, titleRoom);
  // Pixels a point of the title's text takes: the screen's, times the
  // phone's text size up to the header's cap.
  const titlePixelsPerPoint = PixelRatio.get() * getHeaderFontScale(fontScale);
  const titleTextStyle = (scale: number) => ({
    color: theme.colors.onSurface,
    fontSize: getHeaderTitleFontSize(scaleTypographyMetric(16, textScale), scale, titlePixelsPerPoint),
    fontWeight: 'bold' as const,
    lineHeight: scaleTypographyMetric(20, textScale) * scale,
    textAlign: 'center' as const,
  });

  useEffect(() => {
    Animated.timing(titleChipAnim, {
      toValue: showTitleChip ? 1 : 0,
      duration: 180,
      useNativeDriver: true,
    }).start();
  }, [showTitleChip, titleChipAnim]);

  const titleChipTranslateY = titleChipAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-6, 0],
  });

  // Text scrolled under the status bar runs into the clock, so a strip of the
  // page's background covers it. A hero image may sit there by design
  // (docs/UI_UX.md, Edge-to-Edge Immersive UI), so pages that track their hero
  // hide the strip while it's in view.
  const heroUnderStatusBar = isHeroUnderStatusBar({
    heroUnderStatusBar: props.options?.heroUnderStatusBar,
    showTitleChip: props.options?.showTitleChip,
    hasHero:
      !isBiblePage &&
      (isHeroHeaderRoute || HERO_UNDER_STATUS_BAR_ROUTES.has(props.route?.name)),
  });
  const statusBarBackdropAnim = useRef(
    new Animated.Value(heroUnderStatusBar ? 0 : 1),
  ).current;

  useEffect(() => {
    Animated.timing(statusBarBackdropAnim, {
      toValue: heroUnderStatusBar ? 0 : 1,
      duration: 180,
      useNativeDriver: true,
    }).start();
  }, [heroUnderStatusBar, statusBarBackdropAnim]);

  const searchLabels =
    BIBLE_SEARCH_LABELS[language as keyof typeof BIBLE_SEARCH_LABELS] ||
    BIBLE_SEARCH_LABELS.en;

  const customResults = useMemo(
    () => customHeaderSearch
      ? filterHeaderSearchItems(
          customHeaderSearch.items,
          deferredSearchQuery,
        )
      : [],
    [customHeaderSearch, deferredSearchQuery],
  );

  const bibleRows = useBibleSearchRows(
    isBiblePage ? deferredSearchQuery : '',
    bibleSearch,
    language as keyof typeof BIBLE_SEARCH_LABELS,
  );

  const results: HeaderSearchResult[] = isBiblePage ? bibleRows : customResults;

  // A key-screen path's `search=` opens the Bible's search with that query,
  // such as `bible?…&search=Moriah`, since the capture can't type (#516).
  // Outside a key-screens build a link can't open it.
  const screenshotSearch =
    isKeyScreensBuild() && isBiblePage && typeof globalParams.search === 'string'
      ? globalParams.search
      : null;
  const screenshotSearchOpened = useRef(false);
  useEffect(() => {
    if (!screenshotSearch || screenshotSearchOpened.current || !bibleSearch?.books.length) return;
    screenshotSearchOpened.current = true;
    setIsBibleSearchExpanded(true);
    searchExpansion.setValue(1);
    setSearchQuery(screenshotSearch);
  }, [screenshotSearch, bibleSearch?.books.length, searchExpansion]);

  const handleSelectBibleRow = (row: BibleSearchRow) => {
    if (row.kind !== 'reference' && row.kind !== 'verse') return;
    collapseBibleSearch();
    bibleSearch?.onOpen(row.reference);
  };

  const handleSelectCustomResult = (item: CustomHeaderSearchItem) => {
    setSearchQuery('');
    setIsSearching(false);
    searchRef.current?.blur();
    item.onPress();
  };

  const handleBackPress = () => {
    // Goes where Android's back gesture and the web app's back button go: the
    // screen's backTo, or else its parent. See getBackTarget.
    const target = getBackTarget(pathname, globalParams.backTo);
    router[getBackAction(pathname, target)](target as any);
  };

  const expandBibleSearch = () => {
    // Reads the translations now, so the first search is quick.
    if (bibleSearch) prepareBibleSearch(bibleSearch.translationIds).catch(() => undefined);
    setIsBibleSearchExpanded(true);
    searchExpansion.setValue(0);
    Animated.timing(searchExpansion, {
      toValue: 1,
      duration: 220,
      useNativeDriver: false,
    }).start();
    setTimeout(() => searchRef.current?.focus(), 80);
  };

  const collapseBibleSearch = () => {
    setSearchQuery('');
    setIsSearching(false);
    setIsBibleSearchExpanded(false);
    searchExpansion.setValue(0);
    searchRef.current?.blur();
  };

  // Android's Back closes the Bible's search, as it would leave a page.
  const collapseBibleSearchRef = useRef(collapseBibleSearch);
  collapseBibleSearchRef.current = collapseBibleSearch;
  useEffect(() => {
    if (!isBibleSearchExpanded) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      collapseBibleSearchRef.current();
      return true;
    });
    return () => subscription.remove();
  }, [isBibleSearchExpanded]);

  const expandedBibleSearchWidth = Math.min(
    windowWidth - insets.left - insets.right - (isSubPage ? 82 : 24),
    520,
  );
  const bibleSearchWidth = searchExpansion.interpolate({
    inputRange: [0, 1],
    outputRange: [compactControlHeight, expandedBibleSearchWidth],
  });

  const renderSearchbar = (isExpandableBible = false) => (
    <Searchbar
      ref={searchRef}
      maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
      placeholder={
        isBiblePage
          ? searchLabels.placeholder
          : customHeaderSearch?.placeholder
      }
      onChangeText={setSearchQuery}
      value={searchQuery}
      numberOfLines={1}
      onFocus={() => setIsSearching(true)}
      blurOnSubmit={false}
      returnKeyType="search"
      onSubmitEditing={() => {
        if (isBiblePage) {
          // A reference, such as Jn 3:16, is offered first and goes there.
          // Words leave their results showing with the keyboard put away,
          // to read and pick from: the first match is only a guess.
          const first = bibleRows.find((row) => row.kind === 'reference' || row.kind === 'verse');
          if (first?.kind === 'reference') handleSelectBibleRow(first);
          else searchRef.current?.blur();
        } else if (results.length > 0) {
          handleSelectCustomResult(results[0] as CustomHeaderSearchItem);
        }
      }}
      onBlur={() =>
        setTimeout(() => {
          setIsSearching(false);
          if (isExpandableBible && searchQuery.trim().length === 0) {
            setIsBibleSearchExpanded(false);
            searchExpansion.setValue(0);
          }
        }, 200)
      }
      right={
        isExpandableBible
          ? ({ color }) => (
              <Pressable
                onPress={collapseBibleSearch}
                accessibilityRole="button"
                accessibilityLabel="Close search"
                style={styles.searchCloseButton}
              >
                <AppIcon
                  name="close"
                  size={21}
                  textScale={headerTextScale}
                  color={color}
                />
              </Pressable>
            )
          : undefined
      }
      style={[
        styles.floatingSearchbar,
        isExpandableBible && styles.expandedBibleSearchbar,
        { minHeight: compactControlHeight },
        getFloatingSurfaceStyle(theme),
      ]}
      inputStyle={{
        minHeight: 0,
        paddingBottom: 2,
        paddingRight: 8,
        paddingTop: 0,
        fontSize: scaleTypographyMetric(15, headerTextScale),
      }}
      iconColor={theme.colors.onSurfaceVariant}
      placeholderTextColor={theme.colors.onSurfaceVariant}
    />
  );

  // Each translation's language badge (EN, 繁) and name, with no 文A icon: the
  // badges already say what it said. `shortest` draws each name cut to its
  // first letter, for measuring the narrowest forms of the button. Without
  // names, the badges stand alone, with no "…".
  const renderTranslationChipContent = ({ shortest = false, withNames = true } = {}) => (
    <>
                    {bibleTranslationItems?.length ? (
                      <View style={styles.translationChipItems}>
                        {bibleTranslationItems.map((item, index) => (
                          <View
                            key={`${item.badge}-${item.label}-${index}`}
                            style={styles.translationChipItem}
                          >
                            {index > 0 && (
                              <Text
                                maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
                                style={{
                                  color: theme.colors.onSurfaceVariant,
                                  fontSize: scaleTypographyMetric(13, headerTextScale),
                                  fontWeight: '700',
                                  lineHeight: scaleTypographyMetric(18, headerTextScale),
                                }}
                              >
                                +
                              </Text>
                            )}
                            {/* Like the Bible card's pills, in either contrast. */}
                            <View
                              style={[
                                styles.translationLanguageBadge,
                                {
                                  backgroundColor: getDockControlColor(theme),
                                  borderColor: getDockControlBorderColor(theme),
                                },
                              ]}
                            >
                              <Text
                                maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
                                style={{
                                  color: getDockControlContentColor(theme),
                                  fontSize: scaleTypographyMetric(14, headerTextScale),
                                  fontWeight: '800',
                                  lineHeight: scaleTypographyMetric(19, headerTextScale),
                                }}
                              >
                                {item.badge}
                              </Text>
                            </View>
                            {withNames && (
                              <Text
                                maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
                                numberOfLines={1}
                                style={{
                                  color: theme.colors.primary,
                                  flexShrink: 1,
                                  fontSize: scaleTypographyMetric(14, headerTextScale),
                                  fontWeight: '700',
                                  lineHeight: scaleTypographyMetric(19, headerTextScale),
                                }}
                              >
                                {shortest ? shortestTranslationLabel(item.label) : item.label}
                              </Text>
                            )}
                          </View>
                        ))}
                      </View>
                    ) : (
                      <Text
                        maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
                        numberOfLines={1}
                        style={{
                          color: theme.colors.primary,
                          fontSize: scaleTypographyMetric(14, headerTextScale),
                          fontWeight: '700',
                          lineHeight: scaleTypographyMetric(19, headerTextScale),
                          textAlign: 'center',
                          flexShrink: 1,
                        }}
                      >
                        {shortest && bibleTranslation ? shortestTranslationLabel(bibleTranslation) : bibleTranslation}
                      </Text>
                    )}
                    <AppIcon
                      name="chevron-down"
                      size={17}
                      textScale={headerTextScale}
                      color={theme.colors.primary}
                    />
    </>
  );

  const showResults =
    (isBiblePage ? isBibleSearchExpanded || isSearching : isSearching) &&
    searchQuery.length > 0 &&
    results.length > 0;
  const headerBottom = Math.max(headerHeight, insets.top + appBarHeight);
  const resultsList = showResults ? (
    <FlatList
      data={results}
      initialNumToRender={10}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={isBiblePage ? 'on-drag' : 'none'}
      // iOS draws its keyboard over the app, so the last results scroll above it.
      automaticallyAdjustKeyboardInsets={isBiblePage}
      // In the content column on a wide screen (#324).
      contentContainerStyle={[
        contentColumnStyle(columnScale),
        isBiblePage ? { paddingTop: 8, paddingBottom: insets.bottom + 16 } : null,
      ]}
      keyExtractor={(item) => item.key}
      maxToRenderPerBatch={10}
      renderItem={({ item }) => {
        if (isBiblePage && ((item as BibleSearchRow).kind === 'header' || (item as BibleSearchRow).kind === 'status')) {
          const row = item as BibleSearchRow;
          return (
            <Text
              maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
              accessibilityRole={row.kind === 'header' ? 'header' : undefined}
              style={[
                row.kind === 'header' ? styles.bibleSearchHeader : styles.bibleSearchStatus,
                {
                  color: row.kind === 'header' ? theme.colors.primary : theme.colors.onSurfaceVariant,
                  fontSize: scaleTypographyMetric(row.kind === 'header' ? 13 : 15, textScale),
                  lineHeight: scaleTypographyMetric(row.kind === 'header' ? 18 : 21, textScale),
                },
              ]}
            >
              {row.title}
            </Text>
          );
        }
        const row = item as Extract<BibleSearchRow, { kind: 'reference' | 'verse' }> | CustomHeaderSearchItem;
        const icon = !isBiblePage
          ? (row as CustomHeaderSearchItem).icon || 'book-open-page-variant'
          : (row as BibleSearchRow).kind === 'reference'
            ? 'arrow-right-circle-outline'
            : 'format-quote-open';
        return (
          <List.Item
            title={row.title}
            titleNumberOfLines={0}
            titleStyle={{
              fontSize: scaleTypographyMetric(16, textScale),
              lineHeight: scaleTypographyMetric(22, textScale),
              fontWeight: '700',
            }}
            description={'subtitle' in row ? row.subtitle : undefined}
            descriptionNumberOfLines={0}
            descriptionStyle={{
              fontSize: scaleTypographyMetric(14, textScale),
              lineHeight: scaleTypographyMetric(20, textScale),
            }}
            left={(p) => <List.Icon {...p} icon={icon} color={theme.colors.tertiary} />}
            onPress={() =>
              isBiblePage
                ? handleSelectBibleRow(row as BibleSearchRow)
                : handleSelectCustomResult(row as CustomHeaderSearchItem)
            }
          />
        );
      }}
      style={
        isBiblePage
          ? styles.bibleResultsList
          : [styles.resultsOverlay, { top: headerBottom + 8, backgroundColor: theme.colors.background }]
      }
      windowSize={7}
    />
  ) : null;

  return (
    <Animated.View
      style={[
        styles.headerWrapper,
        {
          backgroundColor: isBiblePage && isBibleSearchExpanded ? theme.colors.background : 'transparent',
          paddingTop: insets.top,
          opacity: menuAnim,
          transform: [{ translateY: headerTranslateY }],
        },
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.statusBarBackdrop,
          {
            height: insets.top,
            backgroundColor: theme.colors.background,
            opacity: statusBarBackdropAnim,
          },
        ]}
      />
      <Appbar.Header
        ref={headerRef}
        statusBarHeight={0}
        // Paper pads both sides by the wider side safe area. Take back what a
        // side doesn't need, so the back button stays at the screen's edge
        // where only the other side has a status bar (iPhone Duo's, #432).
        style={{
          backgroundColor: 'transparent',
          elevation: 0,
          height: appBarHeight,
          marginLeft: insets.left - Math.max(insets.left, insets.right),
          marginRight: insets.right - Math.max(insets.left, insets.right),
        }}
        onLayout={(e) => {
          const { height } = e.nativeEvent.layout;
          setHeaderHeight(height + insets.top);
        }}
      >
        {isSubPage && (
          <Pressable
            onPress={handleBackPress}
            style={({ pressed }) => [
              styles.circleBackButton,
              {
                width: compactControlHeight,
                height: compactControlHeight,
                borderRadius: compactControlHeight / 2,
              },
              getFloatingSurfaceStyle(theme),
              { opacity: pressed ? 0.8 : 1 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <AppIcon
              name="chevron-left"
              size={26}
              textScale={headerTextScale}
              color={theme.colors.primary}
            />
          </Pressable>
        )}
        {!isBiblePage && !isHeaderSearchPage ? (
          <View
            onLayout={(event) => setTitleAreaWidth(event.nativeEvent.layout.width)}
            style={{ flex: 1, justifyContent: 'center' }}
          >
            {isSubPage && title && (
              <View
                aria-hidden
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                pointerEvents="none"
                style={styles.titleMeasureClip}
              >
                <View style={styles.titleMeasure}>
                  <Text
                    maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
                    onLayout={(event) => setTitleWidth(Math.ceil(event.nativeEvent.layout.width))}
                    style={[titleTextStyle(1), styles.titleMeasureText]}
                    testID="header-title-measure"
                    variant="titleMedium"
                  >
                    {shownTitle}
                  </Text>
                </View>
              </View>
            )}
            {isSubPage && title && (
              <Animated.View
                pointerEvents={showTitleChip ? 'auto' : 'none'}
                onLayout={(event) => {
                  const nextHeight = Math.ceil(event.nativeEvent.layout.height);
                  setMeasuredHeaderContentHeight((currentHeight) =>
                    currentHeight === nextHeight ? currentHeight : nextHeight,
                  );
                }}
                style={[
                  styles.floatingTitleChip,
                  {
                    minHeight: compactControlHeight,
                    maxWidth: titleChipMaxWidth,
                    paddingHorizontal: titleChipPadding,
                  },
                  getFloatingSurfaceStyle(theme),
                  {
                    opacity: titleChipAnim,
                    transform: [{ translateY: titleChipTranslateY }],
                  },
                ]}
              >
                <Text
                  maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
                  accessibilityLabel={title}
                  variant="titleMedium"
                  style={[
                    titleTextStyle(titleScale),
                    { minWidth: getHeaderTitleMinWidth(titleWidth, titleScale, titleRoom) },
                  ]}
                  testID="header-title"
                >
                  {shownTitle}
                </Text>
              </Animated.View>
            )}
          </View>
        ) : (
          <View style={{ flex: 1 }}>
            {isBiblePage ? (
              <View
                onLayout={(event) => setBibleRowWidth(event.nativeEvent.layout.width)}
                style={[
                  styles.bibleSearchContainer,
                  stackBibleControls && styles.stackedBibleSearchContainer,
                ]}
              >
                {bibleTranslation && (
                  <View
                    aria-hidden
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    onLayout={(event) =>
                      setFullButtonWidth(Math.ceil(event.nativeEvent.layout.width))
                    }
                    pointerEvents="none"
                    style={styles.translationChipMeasure}
                  >
                    {renderTranslationChipContent({})}
                  </View>
                )}
                {bibleTranslation && (
                  <View
                    aria-hidden
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    onLayout={(event) =>
                      setShortestButtonWidth(Math.ceil(event.nativeEvent.layout.width))
                    }
                    pointerEvents="none"
                    style={styles.translationChipMeasure}
                  >
                    {renderTranslationChipContent({ shortest: true })}
                  </View>
                )}
                {bibleTranslation && (
                  <View
                    aria-hidden
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    onLayout={(event) =>
                      setBadgesOnlyButtonWidth(Math.ceil(event.nativeEvent.layout.width))
                    }
                    pointerEvents="none"
                    style={styles.translationChipMeasure}
                  >
                    {renderTranslationChipContent({ withNames: false })}
                  </View>
                )}
                {!isBibleSearchExpanded && bibleTranslation && onBibleTranslationPress && (
                  <Pressable
                    onPress={onBibleTranslationPress}
                    accessibilityRole="button"
                    accessibilityLabel={`Translation: ${bibleTranslationAccessibilityLabel}`}
                    style={({ pressed }) => [
                      styles.translationChip,
                      {
                        minHeight: stackBibleControls
                          ? wrappedControlHeight
                          : compactControlHeight,
                      },
                      stackBibleControls && styles.stackedTranslationChip,
                      getFloatingSurfaceStyle(theme),
                      { opacity: pressed ? 0.75 : 1 },
                    ]}
                  >
                    {renderTranslationChipContent({
                      withNames: !bibleControlsLayout.hideTranslationNames,
                    })}
                  </Pressable>
                )}
                {/* The icon buttons stay together: beside the translation button,
                    or on their own row beneath it when the header stacks. */}
                <View
                  style={[
                    styles.bibleIconRow,
                    stackBibleControls && styles.stackedBibleIconRow,
                  ]}
                >
                  {!isBibleSearchExpanded && onBibleVerseHelpPress && (
                    <Pressable
                      onPress={onBibleVerseHelpPress}
                      accessibilityRole="button"
                      accessibilityLabel={bibleVerseHelpLabel}
                      style={({ pressed }) => [
                        styles.collapsedSearchButton,
                        { height: compactControlHeight, width: compactControlHeight },
                        getFloatingSurfaceStyle(theme),
                        { opacity: pressed ? 0.75 : 1 },
                      ]}
                    >
                      <AppIcon
                        name="gesture-tap-hold"
                        size={23}
                        textScale={headerTextScale}
                        color={theme.colors.onSurfaceVariant}
                      />
                    </Pressable>
                  )}
                  {!isBibleSearchExpanded && onBibleSavedVersesPress && (
                    <Pressable
                      onPress={onBibleSavedVersesPress}
                      accessibilityRole="button"
                      accessibilityLabel={
                        bibleSavedVerseCount > 0
                          ? `${bibleSavedVersesLabel}: ${bibleSavedVerseCount}`
                          : bibleSavedVersesLabel
                      }
                      style={({ pressed }) => [
                        styles.collapsedSearchButton,
                        { height: compactControlHeight, width: compactControlHeight },
                        getFloatingSurfaceStyle(theme),
                        { opacity: pressed ? 0.75 : 1 },
                      ]}
                    >
                      <AppIcon
                        name={bibleSavedVerseCount > 0 ? 'bookmark' : 'bookmark-outline'}
                        size={23}
                        textScale={headerTextScale}
                        color={
                          bibleSavedVerseCount > 0
                            ? theme.colors.primary
                            : theme.colors.onSurfaceVariant
                        }
                      />
                    </Pressable>
                  )}
                  {isBibleSearchExpanded ? (
                    <Animated.View style={{ width: bibleSearchWidth }}>
                      {renderSearchbar(true)}
                    </Animated.View>
                  ) : (
                    <Pressable
                      onPress={expandBibleSearch}
                      accessibilityRole="button"
                      accessibilityLabel={searchLabels.placeholder}
                      style={({ pressed }) => [
                        styles.collapsedSearchButton,
                        { height: compactControlHeight, width: compactControlHeight },
                        getFloatingSurfaceStyle(theme),
                        { opacity: pressed ? 0.75 : 1 },
                      ]}
                    >
                      <AppIcon
                        name="magnify"
                        size={24}
                        textScale={headerTextScale}
                        color={theme.colors.onSurfaceVariant}
                      />
                    </Pressable>
                  )}
                </View>
              </View>
            ) : (
              renderSearchbar()
            )}
          </View>
        )}
        {!isBiblePage && !isHeaderSearchPage && headerSearchButton && (
          <Pressable
            onPress={headerSearchButton.onPress}
            accessibilityRole="button"
            accessibilityLabel={headerSearchButton.label}
            style={({ pressed }) => [
              styles.collapsedSearchButton,
              styles.headerSearchButton,
              { height: compactControlHeight, width: compactControlHeight },
              getFloatingSurfaceStyle(theme),
              { opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <AppIcon
              name={headerSearchButton.icon ?? 'magnify'}
              size={24}
              textScale={headerTextScale}
              color={theme.colors.onSurfaceVariant}
            />
          </Pressable>
        )}
      </Appbar.Header>
      {/*
        The Bible's results stay up while its search is open, even with the
        keyboard put away, so a long list can be read and scrolled. They're a
        page of their own, from the foot of the header down, over the chapter,
        its audio controls, and the tab bar. Inside the header, whose box has
        no height, Android sent swipes on them to the chapter behind, which
        hid the header and the results with it, and the audio controls were
        drawn over them.
      */}
      {showResults &&
        (isBiblePage ? (
          <Portal>
            <View
              style={[
                styles.bibleResultsPage,
                { top: headerBottom, backgroundColor: theme.colors.background },
              ]}
            >
              {resultsList}
            </View>
          </Portal>
        ) : (
          resultsList
        ))}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  headerWrapper: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1000,
  },
  statusBarBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  circleBackButton: {
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 12,
    marginRight: 8,
  },
  floatingTitleChip: {
    minHeight: 40,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignSelf: 'flex-start',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: TITLE_CHIP_MARGIN_RIGHT,
  },
  // The title's hidden copy: in a frame wide enough that it never wraps,
  // clipped to nothing, so the frame takes no room and, on the web, adds no
  // sideways scrolling.
  titleMeasureClip: {
    height: 0,
    left: 0,
    overflow: 'hidden',
    position: 'absolute',
    top: 0,
    width: 0,
  },
  titleMeasure: {
    width: 4000,
  },
  titleMeasureText: {
    alignSelf: 'flex-start',
  },
  floatingSearchbar: {
    borderRadius: 24,
    minHeight: 44,
    marginRight: 12,
    marginLeft: 12,
  },
  bibleSearchContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingRight: 12,
    gap: 8,
  },
  // Two rows, only when even the shortest translation button can't share a
  // row: the translation button on top, the icon buttons beneath.
  // Explicit rows rather than wrapping: the header stacks only after it
  // measures, and a percentage flex basis set then isn't applied until
  // something else lays the row out again.
  stackedBibleSearchContainer: {
    flexDirection: 'column',
    alignItems: 'stretch',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  bibleIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stackedBibleIconRow: {
    alignSelf: 'flex-end',
  },
  translationChip: {
    minWidth: 68,
    flexShrink: 1,
    minHeight: 44,
    borderRadius: 22,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  // An invisible copy of the translation chip at its natural width, with the
  // chip's padding and gap, to decide whether it fits beside the icon buttons.
  translationChipMeasure: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 3,
    left: 0,
    opacity: 0,
    paddingHorizontal: 12,
    position: 'absolute',
    top: 0,
  },
  translationChipItem: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 1,
    gap: 3,
  },
  translationChipItems: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 1,
    gap: 4,
    justifyContent: 'center',
  },
  // About the size of the 文A icon the button had until 1.7.0, so the
  // language reads at a glance.
  translationLanguageBadge: {
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 26,
    minWidth: 30,
    paddingHorizontal: 6,
  },
  // At its own width, over the icon buttons, rather than stretched across the
  // row with its names in the middle.
  stackedTranslationChip: {
    alignSelf: 'flex-end',
    maxWidth: '100%',
  },
  collapsedSearchButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSearchButton: {
    marginRight: 12,
  },
  expandedBibleSearchbar: {
    marginLeft: 0,
    marginRight: 0,
  },
  searchCloseButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bibleSearchHeader: {
    fontWeight: '700',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 4,
  },
  bibleSearchStatus: {
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  bibleResultsPage: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  bibleResultsList: {
    flex: 1,
  },
  resultsOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    marginHorizontal: 16,
    borderRadius: 12,
    overflow: 'hidden',
    maxHeight: 420,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
});
