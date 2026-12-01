import { AppIcon } from '@/components/AppIcon';
import { PopupScrollView, useRevealWhenSelected } from '@/components/PopupScrollView';
import { SheetContext } from '@/components/SheetContext';
import { scaleTypographyMetric, type TextScale } from '@/constants/AppPreferences';
import {
  type BookGroupTitleDirection,
  type BookListGroup,
  getBookGroupTitleDirection,
  getBookListGroups,
} from '@/constants/BibleSections';
import type { SupportedLanguage } from '@/constants/LanguageContext';
import { type AppTheme, useAppTheme } from '@/constants/Themes';
import { formatTwoLanguageName, getBookListName, type TwoLanguageName } from '@/services/BibleNames';
import { getPopupSurfaceStyle } from '@/styles/PopupStyles';
import { MIN_TAP_TARGET } from '@/styles/ReaderStyles';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  type ComponentRef,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { Text } from 'react-native-paper';

/**
 * The Bible's book list (#807), with each group of books in a shaded box
 * (#866). A darker panel down the box's side, as tall as the group, holds its
 * title, so the title clearly belongs to every book in it, not only the one
 * beside it. A long group's title moves with the scroll to stay in view.
 *
 * The title is written as the app's language is: vertically in Chinese, and
 * as normal text in English and Spanish (getBookGroupTitleDirection). If one
 * doesn't fit, every title goes across the top of its box instead, so all the
 * groups look the same.
 */

// THROWAWAY DIAGNOSTIC: never merge. Read as the app starts, well before the list opens.
let diag = 'base';
void AsyncStorage.getItem('screenshot-book-list-diag').then((value) => {
  if (value) diag = value;
});
const seen: Record<string, string> = {};

/** `share` of one colour mixed into another, each written as #RRGGBB. */
const mixColors = (color: string, into: string, share: number) => {
  const channel = (hex: string, index: number) => parseInt(hex.slice(1 + 2 * index, 3 + 2 * index), 16);
  return `#${[0, 1, 2]
    .map((index) => Math.round(channel(color, index) * share + channel(into, index) * (1 - share)))
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
};

/**
 * Every colour in the list, on a sheet of the colour `sheet`. Only the
 * Testaments and the selected book are in the primary colour.
 *
 * On white, the box and its panel are the theme's two warm shades. Elsewhere
 * a token would be the sheet's own colour, and so wouldn't show (`surface` in
 * the light theme's standard contrast, `background` in the web's popup), or
 * would be near black or brown on the dark theme's blue. So there the text's
 * colour is mixed into the sheet's: 5% for a box, 13% for a panel. A stronger
 * box would leave the dark theme's gold under 4.5:1 on it.
 */
export const getBookListColors = ({ colors, dark }: Pick<AppTheme, 'colors' | 'dark'>, sheet: string) => {
  const warmBox = !dark && sheet !== colors.surface;
  return {
    book: colors.onSurface,
    box: warmBox ? colors.surface : mixColors(colors.onSurface, sheet, 0.05),
    panel: warmBox && sheet !== colors.background ? colors.background : mixColors(colors.onSurface, sheet, 0.13),
    selected: colors.primary,
    testament: colors.primary,
    title: colors.onSurface,
  };
};

const ROW_PADDING_HORIZONTAL = 16;
const ROW_PADDING_VERTICAL = 12;
const BOX_MARGIN = 10;
// The least it's narrowed to (getRowPadding). With the box's margin, it's the
// usual padding, so a name has as much room as it would with no box around
// it. At 4, the box cut off the left of each J at the iPhone's largest text.
const ROW_PADDING_LEAST = ROW_PADDING_HORIZONTAL - BOX_MARGIN;
const PANEL_PADDING = 8;
const TITLE_PADDING = 8;
// A title's size at 100%, and the least it can be across the top: the size the
// headings were before they had boxes (#866).
const TITLE_SIZE = 17;
const TITLE_SIZE_LEAST = 13;
const TITLE_LINE_HEIGHT = 22;
/** Each size the titles across the top can be, the largest first. */
export const ACROSS_TITLE_SIZES = Array.from(
  { length: 2 * (TITLE_SIZE - TITLE_SIZE_LEAST) + 1 },
  (_, index) => TITLE_SIZE - index / 2,
);
// A vertical title's panel, unless its characters need more.
const VERTICAL_PANEL_WIDTH = 56;
// A normal title's panel: its share of the box, up to a width at 100%.
const NORMAL_PANEL_SHARE = 0.39;
const NORMAL_PANEL_MAX_WIDTH = 180;
// Two points spare, since a word exactly as wide as its line broke on Android.
const SPARE = 2;

/** Text as drawn, each of its words on a line: the widest one, and a line's height. */
type MeasuredWords = Readonly<{ width: number; line: number }>;
const NOT_MEASURED: MeasuredWords = { width: 0, line: 0 };

/**
 * Whether every title fits beside its books. If any doesn't, they all go
 * across the top. A normal title fits if its words do, each on one line. A
 * vertical one fits if it's no taller than its group with each book's name on
 * one line. The books' words must fit in what the panel leaves too, so none
 * breaks there. None of these sizes depends on where the titles are, so the
 * answer can't go back and forth.
 */
export const titlesFitBeside = ({
  book,
  boxWidth,
  direction,
  groups,
  textScale,
  title,
}: Readonly<{
  book: MeasuredWords;
  boxWidth: number;
  direction: BookGroupTitleDirection;
  groups: readonly Pick<BookListGroup<unknown>, 'books' | 'title'>[];
  textScale: TextScale;
  title: MeasuredWords;
}>) => {
  // Beside them until everything is measured.
  if (!(boxWidth > 0 && book.width > 0 && title.width > 0)) return true;
  const vertical = direction === 'vertical';
  const panel = vertical
    ? Math.max(VERTICAL_PANEL_WIDTH, title.width + 2 * PANEL_PADDING)
    : Math.min(boxWidth * NORMAL_PANEL_SHARE, scaleTypographyMetric(NORMAL_PANEL_MAX_WIDTH, textScale));
  if (book.width + SPARE > boxWidth - panel - 2 * ROW_PADDING_HORIZONTAL) return false;
  if (!vertical) return title.width + SPARE <= panel - 2 * PANEL_PADDING;
  const row = Math.max(MIN_TAP_TARGET, book.line + 2 * ROW_PADDING_VERTICAL);
  return groups.every(
    ({ books, title: name = '' }) => [...name].length * title.line + 2 * TITLE_PADDING <= books.length * row,
  );
};

/**
 * The padding at each end of the books' names, and of the titles across the
 * top. Even there, at the largest text sizes, the widest word may not fit with
 * the usual padding, so it narrows first, as far as ROW_PADDING_LEAST. Only
 * then do the titles shrink (getAcrossTitleSize); a book's name never does. It
 * depends only on what's measured, as titlesFitBeside does.
 */
export const getRowPadding = ({
  beside,
  boxWidth,
  widest,
}: Readonly<{ beside: boolean; boxWidth: number; widest: number }>) => {
  if (beside) return ROW_PADDING_HORIZONTAL;
  const room = Math.floor((boxWidth - widest - SPARE) / 2);
  return Math.max(ROW_PADDING_LEAST, Math.min(room, ROW_PADDING_HORIZONTAL));
};

/**
 * The size at 100% of every title across the top (#866). At the iPhone's
 * largest text, a word may be too wide even there, with the least padding.
 * Words never break, so then all the titles shrink together, to the largest
 * size at which every word fits on a line, but never below TITLE_SIZE_LEAST.
 * They grow back when there's room. `widths` has their widest word's width at
 * each of ACROSS_TITLE_SIZES, measured as drawn: a phone needn't enlarge each
 * size alike, so a width worked out from another size's could be too small.
 * Until all are measured, nothing shrinks. None of them depends on the size
 * or the layout, so the answer can't go back and forth.
 */
export const getAcrossTitleSize = ({
  beside,
  boxWidth,
  rowPadding,
  widths,
}: Readonly<{ beside: boolean; boxWidth: number; rowPadding: number; widths: readonly number[] }>) => {
  if (beside || rowPadding > ROW_PADDING_LEAST || widths.some((width) => !(width > 0))) return TITLE_SIZE;
  const room = boxWidth - 2 * rowPadding - SPARE;
  return ACROSS_TITLE_SIZES.find((_size, index) => widths[index] <= room) ?? TITLE_SIZE_LEAST;
};

/**
 * How far to move a title from the middle of its panel to the middle of the
 * part of the panel that shows, without leaving the panel. All in points,
 * with `top` and `offset` from the top of the list.
 */
export const getTitleShift = ({
  height,
  offset,
  title,
  top,
  viewport,
}: Readonly<{ height: number; offset: number; title: number; top: number; viewport: number }>) => {
  if (!(viewport > 0 && title > 0)) return 0;
  const shownFrom = Math.max(top, offset);
  const shownTo = Math.min(top + height, offset + viewport);
  const room = Math.max(0, (height - title) / 2);
  return Math.max(-room, Math.min((shownFrom + shownTo) / 2 - (top + height / 2), room));
};

/**
 * The words in some text, each of which should stay on one line. A line could
 * break between any two Chinese characters, but a Chinese name counts as one
 * word, so 帖撒羅尼迦前書 isn't split where it would fit across the box.
 */
const getWords = (texts: readonly string[]) => [...new Set(texts.flatMap((text) => text.split(/\s+/)).filter(Boolean))];

const nameParts = ({ appName, name }: TwoLanguageName) => (appName ? [name, `(${appName})`] : [name]);

type HostView = ComponentRef<typeof View>;
type Size = Readonly<{ width: number; height: number }>;

/** A view's size now, as a phone knows it in a layout effect, once it has one. */
const measureNow = (view: HostView | null, onSize: (size: Size) => void) =>
  view?.measure((_x, _y, width, height) => {
    if (width > 0 && height > 0) onSize({ width, height });
  });

type ListBook = Readonly<{ id: string; name: string }>;
type Styles = ReturnType<typeof createStyles>;
type Colors = ReturnType<typeof getBookListColors>;

function BookRow({
  colors,
  name,
  onPress,
  selected,
  styles,
  textScale,
}: Readonly<{
  colors: Colors;
  name: TwoLanguageName;
  onPress: () => void;
  selected: boolean;
  styles: Styles;
  textScale: TextScale;
}>) {
  const reveal = useRevealWhenSelected(selected);
  return (
    <TouchableOpacity
      accessibilityLabel={formatTwoLanguageName(name)}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={styles.row}
    >
      {/* What the sheet scrolls to as it opens: the current book, and as much
          above and below it as the ⌄ covers, so it's never under the ⌄. */}
      {selected && (
        <View
          collapsable={false}
          onLayout={reveal.onLayout}
          pointerEvents="none"
          ref={reveal.ref}
          style={styles.reveal}
          testID="book-list-current"
        />
      )}
      {/* Each name moves to a second line whole when both don't fit on one,
          rather than breaking inside it: 帖撒羅尼迦前書, then
          (1 Thessalonians), at the largest text sizes. */}
      {nameParts(name).map((part) => (
        <Text
          key={part}
          style={[
            styles.nameText,
            styles.namePart,
            selected ? [styles.selectedName, { color: colors.selected }] : { color: colors.book },
          ]}
        >
          {part}
        </Text>
      ))}
      {selected && (
        <AppIcon
          color={colors.selected}
          name="check"
          pointerEvents="none"
          size={22}
          style={styles.check}
          testID="book-list-check"
          textScale={textScale}
        />
      )}
    </TouchableOpacity>
  );
}

/** Where a group is in the list, its title's height, and how far the title has moved. */
type TitlePlace = { top: number; height: number; title: number; moved: number; shift: Animated.Value };

export function BibleBookList<Book extends ListBook>({
  books,
  language,
  onSelect,
  selectedId,
  textScale,
  translationLanguage,
}: Readonly<{
  books: readonly Book[];
  language: SupportedLanguage;
  onSelect: (book: Book) => void;
  selectedId?: string;
  textScale: TextScale;
  /** The main translation's language, which its books are named in first (#723). */
  translationLanguage: string;
}>) {
  const theme = useAppTheme();
  // The sheet's own colour, or the web popup's.
  const sheet = useContext(SheetContext).surfaceColor ?? getPopupSurfaceStyle(theme).backgroundColor;
  const colors = getBookListColors(theme, sheet);

  const groups = useMemo(() => getBookListGroups(books, language), [books, language]);
  const direction = getBookGroupTitleDirection(language);
  const vertical = direction === 'vertical';

  // What decides where the titles go and how large they are, measured as
  // drawn. Android 14 and later enlarge small text more than large, so sizes
  // worked out from the phone's text size can be far off. Nothing here depends
  // on the layout they decide.
  const measuredTexts = useMemo(() => {
    const titles = groups.flatMap(({ title }) => title ?? []);
    const words = getWords(titles);
    return [
      {
        id: 'title-words',
        style: [getTitleStyle(TITLE_SIZE, textScale), vertical && getVerticalTitleStyle(textScale)],
        words: vertical ? [...new Set(titles.flatMap((title) => [...title]))] : words,
      },
      {
        id: 'book-words',
        // Bold, as the selected book's name is.
        style: [getNameStyle(textScale), SELECTED_NAME_STYLE],
        words: getWords(books.flatMap((book) => nameParts(getBookListName(book, translationLanguage, language)))),
      },
      // Whole, as they go across the top in every language.
      ...ACROSS_TITLE_SIZES.map((size) => ({
        id: `title-words-${size}`,
        style: [getTitleStyle(size, textScale)],
        words,
      })),
    ];
  }, [books, groups, language, textScale, translationLanguage, vertical]);
  const [boxWidth, setBoxWidth] = useState(0);
  const [measured, setMeasured] = useState<Readonly<Record<string, MeasuredWords>>>({});
  const onWords = (id: string, words: readonly string[], { width, height }: Size) => {
    const line = height / Math.max(1, words.length);
    setMeasured((current) =>
      current[id]?.width === width && current[id].line === line ? current : { ...current, [id]: { width, line } },
    );
  };
  // On a phone, they're also measured before the list is drawn. If its sheet
  // has its width by then (#888), no title is drawn in one place or at one
  // size and then changed, which would also change the list's height.
  // onLayout comes later, once JavaScript is free, and reports every change
  // after that, such as a new width. A browser measures only later.
  const wordsViews = useRef<Record<string, HostView | null>>({});
  const firstBox = useRef<HostView>(null);
  useLayoutEffect(() => {
    if (Platform.OS === 'web' || diag === 'nomeasure') return;
    for (const { id, words } of measuredTexts) measureNow(wordsViews.current[id], (size) => onWords(id, words, size));
    measureNow(firstBox.current, ({ width }) => setBoxWidth(width));
  }, [measuredTexts]);
  const book = measured['book-words'] ?? NOT_MEASURED;
  const title = measured['title-words'] ?? NOT_MEASURED;
  const acrossWidths = ACROSS_TITLE_SIZES.map((size) => measured[`title-words-${size}`]?.width ?? 0);
  // First where the titles go, then the padding, and only then their size.
  const beside = titlesFitBeside({ book, boxWidth, direction, groups, textScale, title });
  const rowPadding = getRowPadding({ beside, boxWidth, widest: Math.max(book.width, acrossWidths[0]) });
  const titleSize = getAcrossTitleSize({ beside, boxWidth, rowPadding, widths: acrossWidths });
  const styles = useMemo(
    () => createStyles(textScale, rowPadding, titleSize),
    [rowPadding, textScale, titleSize],
  );
  const titleText = [styles.title, vertical && styles.verticalTitle];

  // Each title beside its books moves by a transform, which changes no layout.
  // The list's height comes only from its layout: a scroll event can come
  // late, with the height it had before (#888).
  const scroll = useRef({ offset: 0, viewport: 0 });
  const places = useRef(new Map<string, TitlePlace>());
  const getPlace = (id: string) => {
    const place = places.current.get(id) ?? { top: 0, height: 0, title: 0, moved: 0, shift: new Animated.Value(0) };
    places.current.set(id, place);
    return place;
  };
  const [plain, setPlain] = useState<Record<string, number>>({});
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((tick) => tick + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  const moveTitles = useCallback(() => {
    if (diag === 'noshift') return;
    for (const [id, place] of places.current.entries()) {
      const moved = getTitleShift({ ...place, ...scroll.current });
      if (moved === place.moved) continue;
      place.moved = moved;
      if (diag === 'plain') setPlain((current) => ({ ...current, [id]: moved }));
      else place.shift.setValue(moved);
    }
  }, []);
  const onListLayout = useCallback(
    ({ nativeEvent }: LayoutChangeEvent) => {
      scroll.current.viewport = nativeEvent.layout.height;
      moveTitles();
    },
    [moveTitles],
  );
  const onScroll = useCallback(
    ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
      scroll.current.offset = nativeEvent.contentOffset.y;
      moveTitles();
    },
    [moveTitles],
  );

  const history = places.current.get('history');
  return (
    <>
    <PopupScrollView
      contentContainerStyle={styles.content}
      onLayout={onListLayout}
      onScroll={onScroll}
      testID="book-list"
    >
      {/* Each word on a line of its own, out of sight. */}
      <View
        accessibilityElementsHidden
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={styles.measure}
      >
        {measuredTexts.map(({ id, style, words }) => (
          <View
            key={id}
            collapsable={false}
            onLayout={({ nativeEvent: { layout } }) => onWords(id, words, layout)}
            ref={(view) => {
              wordsViews.current[id] = view;
            }}
            style={styles.measuredWords}
            testID={`book-list-${id}`}
          >
            <Text style={style}>{words.join('\n')}</Text>
          </View>
        ))}
      </View>
      {groups.map((group, index) => {
        const besideTitle = beside ? group.title : undefined;
        const place = getPlace(group.id);
        return (
          <Fragment key={group.id}>
            {group.testament && (
              <Text accessibilityRole="header" style={[styles.testament, { color: colors.testament }]}>
                {group.testament}
              </Text>
            )}
            <View
              onLayout={({ nativeEvent: { layout } }) => {
                place.top = layout.y;
                place.height = layout.height;
                setBoxWidth(layout.width);
                moveTitles();
              }}
              ref={index === 0 ? firstBox : undefined}
              style={[styles.box, besideTitle !== undefined && styles.boxBeside, { backgroundColor: colors.box }, diag === 'noclip' && { overflow: 'visible' }]}
              testID={`book-group-${group.id}`}
            >
              {group.title && !beside && (
                <View style={[styles.band, { backgroundColor: colors.panel }]} testID={`book-group-band-${group.id}`}>
                  <Text accessibilityRole="header" style={[styles.acrossTitle, { color: colors.title }]}>
                    {group.title}
                  </Text>
                </View>
              )}
              <View style={besideTitle !== undefined && styles.booksBeside}>
                {/* A title beside its books, for screen readers. They read
                    from the top down, so it's above the first book, where
                    its panel's title usually isn't, and it's read whole,
                    where a vertical title would be read by character. */}
                {besideTitle !== undefined && (
                  <View
                    accessibilityLabel={besideTitle}
                    accessibilityRole="header"
                    accessible
                    style={styles.spokenTitle}
                    testID={`book-group-heading-${group.id}`}
                  />
                )}
                {group.books.map((each) => (
                  <BookRow
                    key={each.id}
                    colors={colors}
                    name={getBookListName(each, translationLanguage, language)}
                    onPress={() => onSelect(each)}
                    selected={each.id === selectedId}
                    styles={styles}
                    textScale={textScale}
                  />
                ))}
              </View>
              {besideTitle !== undefined && (
                <View
                  {...(diag === 'noaria'
                    ? {}
                    : ({
                        accessibilityElementsHidden: true,
                        'aria-hidden': true,
                        importantForAccessibility: 'no-hide-descendants',
                        pointerEvents: 'none',
                      } as const))}
                  {...(diag === 'nocollapse' ? { collapsable: false } : {})}
                  onLayout={({ nativeEvent: { layout } }) => {
                    seen[group.id] = `${Math.round(layout.x)},${Math.round(layout.y)} ${Math.round(layout.width)}x${Math.round(layout.height)}`;
                  }}
                  style={[
                    styles.panel,
                    vertical ? styles.verticalPanel : styles.normalPanel,
                    { backgroundColor: colors.panel },
                  ]}
                  testID={`book-group-panel-${group.id}`}
                >
                  <Animated.View
                    onLayout={({ nativeEvent: { layout } }) => {
                      place.title = layout.height;
                      moveTitles();
                    }}
                    style={[
                      styles.panelTitle,
                      { transform: [{ translateY: diag === 'plain' ? (plain[group.id] ?? 0) : place.shift }] },
                    ]}
                    testID={`book-group-title-${group.id}`}
                  >
                    <Text style={[titleText, styles.centeredText, { color: colors.title }]}>
                      {vertical ? [...besideTitle].join('\n') : besideTitle}
                    </Text>
                  </Animated.View>
                </View>
              )}
            </View>
          </Fragment>
        );
      })}
    </PopupScrollView>
      <View pointerEvents="none" style={{ backgroundColor: '#FFFFFF', bottom: 34, left: 8, position: 'absolute' }}>
        <Text style={{ color: '#000000', fontSize: 11, lineHeight: 14 }}>
          {`diag=${diag} beside=${beside} box=${Math.round(boxWidth)} panel=${seen.history ?? 'none'} top=${Math.round(history?.top ?? -1)} h=${Math.round(history?.height ?? -1)} title=${Math.round(history?.title ?? -1)} moved=${Math.round(history?.moved ?? -1)} off=${Math.round(scroll.current.offset)} view=${Math.round(scroll.current.viewport)}`}
        </Text>
      </View>
    </>
  );
}

// The text styles that are measured too. None depends on the layout.
const getTitleStyle = (size: number, textScale: TextScale) =>
  ({
    fontSize: scaleTypographyMetric(size, textScale),
    fontWeight: '700',
    lineHeight: scaleTypographyMetric((TITLE_LINE_HEIGHT * size) / TITLE_SIZE, textScale),
  }) as const;
const getVerticalTitleStyle = (textScale: TextScale) => ({ fontSize: scaleTypographyMetric(18, textScale) });
const getNameStyle = (textScale: TextScale) => ({
  fontSize: scaleTypographyMetric(16, textScale),
  lineHeight: scaleTypographyMetric(22, textScale),
});
const SELECTED_NAME_STYLE = { fontWeight: '700' } as const;

const createStyles = (textScale: TextScale, rowPadding: number, titleSize: number) =>
  StyleSheet.create({
    acrossTitle: getTitleStyle(titleSize, textScale),
    band: {
      paddingHorizontal: rowPadding,
      paddingVertical: 10,
    },
    booksBeside: {
      flex: 1,
      minWidth: 0,
    },
    box: {
      borderRadius: 18,
      marginHorizontal: BOX_MARGIN,
      marginTop: BOX_MARGIN,
      overflow: 'hidden',
    },
    // The panel is as tall as the books beside it. It comes after them, on
    // the right, or on the left in a right-to-left language.
    boxBeside: {
      flexDirection: 'row',
    },
    centeredText: {
      textAlign: 'center',
    },
    // Just after the name. It may use the empty space at the row's end, up to
    // the panel but never over it, so fewer names leave it on a line of its
    // own: at 125% on a 360-point phone, 1 Thessalonians did. Its icon has
    // space of its own on each side.
    check: {
      marginEnd: -rowPadding,
      marginStart: -scaleTypographyMetric(3, textScale),
    },
    content: {
      paddingBottom: BOX_MARGIN,
    },
    // Out of sight, and wide enough that no word wraps. It has no height of
    // its own: on a phone, though not in a browser, words in a box 0 tall
    // measured 0 tall (#901). They're side by side, so in a browser it isn't
    // taller than the list, which would add empty space to scroll to.
    measure: {
      flexDirection: 'row',
      opacity: 0,
      position: 'absolute',
      start: 0,
      top: 0,
      width: 4000,
    },
    measuredWords: {
      alignSelf: 'flex-start',
      flexShrink: 0,
    },
    namePart: {
      flexShrink: 1,
      maxWidth: '100%',
    },
    nameText: getNameStyle(textScale),
    normalPanel: {
      maxWidth: scaleTypographyMetric(NORMAL_PANEL_MAX_WIDTH, textScale),
      width: `${NORMAL_PANEL_SHARE * 100}%`,
    },
    panel: {
      justifyContent: 'center',
      paddingHorizontal: PANEL_PADDING,
    },
    panelTitle: {
      paddingVertical: TITLE_PADDING,
    },
    reveal: {
      bottom: -MIN_TAP_TARGET,
      end: 0,
      position: 'absolute',
      start: 0,
      top: -MIN_TAP_TARGET,
    },
    row: {
      alignItems: 'center',
      columnGap: scaleTypographyMetric(5, textScale),
      flexDirection: 'row',
      flexWrap: 'wrap',
      minHeight: MIN_TAP_TARGET,
      paddingHorizontal: rowPadding,
      paddingVertical: ROW_PADDING_VERTICAL,
    },
    selectedName: SELECTED_NAME_STYLE,
    spokenTitle: {
      height: 1,
    },
    // Small and close to its first box, so the list stays quick to scroll. It
    // lines up with the books' names.
    testament: {
      fontSize: scaleTypographyMetric(14, textScale),
      fontWeight: '700',
      lineHeight: scaleTypographyMetric(19, textScale),
      marginBottom: 2 - BOX_MARGIN,
      paddingHorizontal: BOX_MARGIN + rowPadding,
      paddingTop: 12,
    },
    title: getTitleStyle(TITLE_SIZE, textScale),
    verticalPanel: {
      minWidth: VERTICAL_PANEL_WIDTH,
    },
    verticalTitle: getVerticalTitleStyle(textScale),
  });
