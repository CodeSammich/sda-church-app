import { PopupHeader } from '@/components/PopupHeader';
import { SheetContext, type SheetContextValue } from '@/components/SheetContext';
import {
  DEFAULT_SHEET_DETENTS,
  getAndroidSheetFrame,
  getAndroidSheetWidth,
  getIosSheetFrame,
  getSheetDetents,
  getVisibleSheetHeight,
  sameSheetDetents,
  type SheetDetents,
} from '@/components/SheetDetents';
import type { TextScale } from '@/constants/AppPreferences';
import { useAppTheme } from '@/constants/Themes';
import { getPopupSurfaceStyle, usePopupMaxHeight, usePopupWidthStyle } from '@/styles/PopupStyles';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dimensions,
  type LayoutChangeEvent,
  Platform,
  type StyleProp,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { Modal, Portal } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
// The one place the app uses react-native-screens' experimental API (#867).
import { FormSheet } from 'react-native-screens/experimental';

/**
 * The app's popup: a native bottom sheet (#867), as Apple's and Google's
 * guidance asks for supplementary content such as settings, pickers and
 * details. Questions and alerts stay centred dialogs (`showAppAlert`).
 *
 * - **Native, through one wrapper.** iOS's sheet (UISheetPresentationController)
 *   and Android's Material bottom sheet (BottomSheetDialog), from
 *   react-native-screens' `FormSheet`. It is in that package's experimental
 *   API (`react-native-screens/experimental`), the only native sheet it has
 *   that isn't a route: the stable one, Expo Router's
 *   `presentation: 'formSheet'`, would make every popup a route, and draws no
 *   grabber on Android. This file is the only one that imports it
 *   (test/app-sheet.test.ts), so moving to the stable API later, or back to a
 *   centred popup, changes only this file.
 * - **Height** (`height`, and the rule in docs/UI_UX.md): `auto` is the
 *   content's height up to about half the screen, and taller content opens at
 *   half (medium) and expands to its own height or full height (large);
 *   `content` is the content's whole height, up to large; `large` is full
 *   height only. Each is worked out from the content's measured height, in
 *   fractions of the screen (components/SheetDetents.ts). Scrolling up a
 *   half-height sheet expands it first, each platform's default.
 * - **Closing:** the X in the title row (PopupHeader: leading on iOS, trailing
 *   on Android), a tap on the dim, a swipe down, Android's Back. The grabber
 *   (iOS's own, Android's Material drag handle) also expands the sheet on a
 *   tap, so dragging is never needed; on Android a double tap on it closes it.
 *   `onClosed` says when a sheet has finished closing, for whatever opens
 *   next and is native, such as Quick Look (hooks/useAfterSheetCloses.ts).
 * - **Look:** the platform's own corners, and `sheetSurface`: the floating
 *   bars' colour (#593, #669), except in the dark theme's high contrast. There
 *   it's the page's own near-black at any height, so the cards and buttons on
 *   it stand out, since a whole sheet of the bars' night blue was too much.
 * - **iPad:** Apple's centred form sheet, which the system sizes. **The web:**
 *   no native sheets, so it keeps the centred popup.
 *
 * The content scrolls in a PopupScrollView or PopupFlatList, which reports its
 * height here through SheetContext, and gets the scroll hints (#521).
 */
export type AppSheetHeight = 'auto' | 'content' | 'large';

type AppSheetProps = Readonly<{
  visible: boolean;
  /** The X, a tap outside, a swipe down, or Back. */
  onDismiss: () => void;
  /**
   * Once the sheet has finished closing, its animation over: iOS presents
   * something native, such as Quick Look, only once the sheet has gone
   * (useAfterSheetCloses). Called once for each close.
   */
  onClosed?: () => void;
  title: string;
  /** The X's screen-reader label, "Close" in the app's language. */
  closeLabel: string;
  /** The content, in a PopupScrollView or PopupFlatList. */
  children: ReactNode;
  /** Kept below the scrolling content, such as Text size's Reset. */
  footer?: ReactNode;
  /**
   * Round icon buttons in the title row (SheetTitleButton), such as a verse's
   * Save and Share (#870). At most two: a long title, such as Spanish's, wraps
   * onto a second line beside them already, so a third action needs a section
   * of its own in the sheet.
   */
  headerActions?: ReactNode;
  /** Names the sheet, for tests and to open next time at the height it had. */
  testID?: string;
  /** How tall it opens (see above). */
  height?: AppSheetHeight;
  /**
   * Keeps the height it opened at while it's open, rather than following its
   * content: Text size, whose preview grows as the size changes (#867).
   */
  holdHeight?: boolean;
  /** Centres the title, with a space opposite the X (always on iOS). */
  centeredTitle?: boolean;
  headerStyle?: StyleProp<ViewStyle>;
  headerTextScale?: TextScale;
  headerVariant?: 'headlineSmall' | 'titleLarge';
}>;

export function AppSheet(props: AppSheetProps) {
  return Platform.OS === 'web' ? <CentredPopup {...props} /> : <NativeSheet {...props} />;
}

/** The title row every sheet and its web popup share. */
function SheetHeader({
  centeredTitle,
  closeLabel,
  headerActions,
  headerStyle,
  headerTextScale,
  headerVariant = 'headlineSmall',
  onDismiss,
  title,
}: AppSheetProps) {
  return (
    <PopupHeader
      actions={headerActions}
      centered={centeredTitle}
      closeLabel={closeLabel}
      onClose={onDismiss}
      style={[styles.header, headerStyle]}
      textScale={headerTextScale}
      title={title}
      variant={headerVariant}
    />
  );
}

// What each `auto` sheet last measured, so it opens at that height next time,
// and the large detent's height iOS reported, by window size.
const lastDetents = new Map<string, SheetDetents>();
const lastIosLargeHeights = new Map<string, number>();

// How long a closing sheet's content stays, if the sheet never says it's gone.
const UNMOUNT_FALLBACK_MS = 1000;
// The same for a sheet closed before it said it had finished opening. iOS opens
// it all the way first, and only then closes it, which takes about a second on
// an iPhone, and longer on a slow one.
export const STILL_OPENING_FALLBACK_MS = 3000;
// How long a sheet's layout must stay still before it's measured.
const SETTLE_MS = 80;
// The least time from a sheet closing to its opening again (#905). The
// Bible's menus take turns in one sheet. Opened within about a second of
// closing, while the last menu's native sheet hadn't gone, Android's sheet
// could slide to where that menu rested and stay there, with the page's bars
// showing below it. Both phones wait, so they behave alike.
export const SHEET_REOPEN_GAP_MS = 1000;
// Until iOS reports it, its large detent is taken to start this far below the
// status bar; a sheet's content past it scrolls.
const IOS_LARGE_DETENT_TOP_GAP = 16;
const NOTHING_MEASURED = { root: 0, body: 0, inner: 0, viewport: 0, content: 0 };
const LARGE_ONLY: readonly number[] = [1];

function NativeSheet(props: AppSheetProps) {
  const { children, footer, height = 'auto', holdHeight, onClosed, onDismiss, testID } = props;
  // Asked to open again soon after closing, a sheet waits until its last
  // native sheet has gone and SHEET_REOPEN_GAP_MS has passed (#905), so each
  // opening has a native sheet of its own, and never two at once. A tap in
  // that time isn't lost: the sheet opens when it ends.
  const lastClosed = useRef(Number.NEGATIVE_INFINITY);
  const [asked, setAsked] = useState(props.visible);
  const [waiting, setWaiting] = useState(false);
  const visible = props.visible && !waiting;
  const theme = useAppTheme();
  const onClosedRef = useRef(onClosed);
  onClosedRef.current = onClosed;
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const android = Platform.OS === 'android';
  // Android's sheet is in a window of its own, edge to edge: the screen.
  const screenHeight = Dimensions.get('screen').height;
  // An iPad at a regular width shows Apple's centred form sheet, which the
  // system sizes: the detents apply only at a narrow width (Slide Over).
  const formSheet = Platform.OS === 'ios' && Platform.isPad && windowWidth >= 600;
  const sizeKey = `${Math.round(windowWidth)}x${Math.round(windowHeight)}`;
  const detentKey = `${testID ?? props.title}:${sizeKey}`;

  const [iosLargeHeight, setIosLargeHeight] = useState(() => lastIosLargeHeights.get(sizeKey));
  const frame = useMemo(
    () =>
      android
        ? getAndroidSheetFrame(screenHeight, insets)
        : getIosSheetFrame(iosLargeHeight ?? Math.max(0, windowHeight - insets.top - IOS_LARGE_DETENT_TOP_GAP)),
    [android, insets, iosLargeHeight, screenHeight, windowHeight],
  );

  const initialDetents = (): SheetDetents =>
    formSheet || height === 'large' ? LARGE_ONLY : (lastDetents.get(detentKey) ?? DEFAULT_SHEET_DETENTS);

  const [mounted, setMounted] = useState(visible);
  if (props.visible !== asked) {
    setAsked(props.visible);
    setWaiting(props.visible && (mounted || Date.now() - lastClosed.current < SHEET_REOPEN_GAP_MS));
  }
  const [detents, setDetents] = useState<SheetDetents>(initialDetents);
  const [detentIndex, setDetentIndex] = useState(0);
  const held = useRef(false);
  // Open, or still closing: not yet said to have closed.
  const presented = useRef(false);
  // Said to have finished opening.
  const appeared = useRef(false);
  const measured = useRef({ ...NOTHING_MEASURED });
  const [measureTick, setMeasureTick] = useState(0);

  // The phone closes a sheet itself for Back, a swipe down or a tap on the
  // dim, and shows it again only once isOpen has gone from false to true.
  // When JavaScript is busy, as while the reader follows Bible audio, the
  // next tap can open it again before React has drawn it closed. isOpen then
  // stayed true, so the sheet, and every menu that shares it, never opened
  // again (#888). One still open after the phone closed it is shown in a new
  // native sheet, by its key.
  const [nativeDismissals, setNativeDismissals] = useState(0);
  const [nativeSheet, setNativeSheet] = useState(0);
  useEffect(() => {
    if (visible) setNativeSheet(nativeDismissals);
    // Only as the phone closes it: one opened later goes from false to true.
  }, [nativeDismissals]);

  // What it opens at goes in the update that opens it. Android sets where a
  // sheet rests only then, and the native sheet may be one that just showed
  // another at another height: after Reader languages, the book list's opened
  // at full height, with its content laid out for half. Only then does it go
  // back to its first height: the phone keeps the height a sheet is at when
  // its window changes size, so its content must too.
  const opening = visible ? nativeSheet : null;
  const [opened, setOpened] = useState(opening);
  if (opening !== opened) {
    setOpened(opening);
    if (opening !== null) {
      setDetentIndex(0);
      setDetents(initialDetents());
    }
  }

  // Opening, also in a new native sheet: the content mounts, at the height it
  // had last time.
  useEffect(() => {
    if (!visible) return;
    setMounted(true);
    presented.current = true;
    appeared.current = false;
    held.current = false;
    measured.current = { ...NOTHING_MEASURED };
    setDetents(initialDetents());
    // Only on opening, or at a new size: initialDetents reads these.
  }, [detentKey, formSheet, height, nativeSheet, visible]);

  // Closing: the content stays until the sheet has gone, and onClosed then
  // comes once, when the sheet says so or, if it never does, the fallback.
  const closed = useCallback(() => {
    if (!presented.current) return;
    presented.current = false;
    setMounted(false);
    onClosedRef.current?.();
  }, []);
  useEffect(() => {
    if (visible || !mounted) return;
    lastClosed.current = Date.now();
    const timer = setTimeout(closed, appeared.current ? UNMOUNT_FALLBACK_MS : STILL_OPENING_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [closed, mounted, visible]);
  // Closed again while it waited to open: nothing showed, so it has closed.
  const wasAsked = useRef(props.visible);
  useEffect(() => {
    if (wasAsked.current && !props.visible && !presented.current) onClosedRef.current?.();
    wasAsked.current = props.visible;
  }, [props.visible]);
  // Waiting: opens once the last native sheet has gone and the gap has passed.
  useEffect(() => {
    if (!waiting || mounted) return;
    const left = lastClosed.current + SHEET_REOPEN_GAP_MS - Date.now();
    const timer = setTimeout(() => setWaiting(false), Math.max(0, left));
    return () => clearTimeout(timer);
  }, [mounted, waiting]);

  const fractions = detents;

  // iOS: the large detent's height, from the sheet's height at a detent. A
  // layout from before the sheet has its height, or from between two
  // detents, gives one out of range, which is left out.
  const onContainerLayout = useCallback(
    (event: LayoutChangeEvent) => {
      if (android || formSheet) return;
      const layoutHeight = event.nativeEvent.layout.height;
      const largeHeight = layoutHeight / fractions[Math.min(detentIndex, fractions.length - 1)];
      const most = windowHeight - insets.top;
      if (!(layoutHeight > 0) || largeHeight < 0.6 * most || largeHeight > most + 1) return;
      if (iosLargeHeight !== undefined && Math.abs(iosLargeHeight - largeHeight) < 2) return;
      lastIosLargeHeights.set(sizeKey, largeHeight);
      setIosLargeHeight(largeHeight);
    },
    [android, detentIndex, formSheet, fractions, insets.top, iosLargeHeight, sizeKey, windowHeight],
  );

  const measure = useCallback(
    (part: 'root' | 'body' | 'inner') => (event: LayoutChangeEvent) => {
      const partHeight = event.nativeEvent.layout.height;
      if (measured.current[part] === partHeight) return;
      measured.current = { ...measured.current, [part]: partHeight };
      setMeasureTick((tick) => tick + 1);
    },
    [],
  );

  const reportScroll = useCallback((viewport: number, content: number) => {
    const current = measured.current;
    if (current.viewport === viewport && current.content === content) return;
    measured.current = { ...current, viewport, content };
    setMeasureTick((tick) => tick + 1);
  }, []);

  // The content's own height, once a layout has settled (the parts' heights
  // arrive one by one): the title row and footer, around the body; and in
  // the body, what doesn't scroll, plus all of what does. The body may be
  // taller than what's in it, so what's in it is measured on its own. Text
  // size measures once, and keeps that height while it's open.
  useEffect(() => {
    if (!visible || formSheet || height === 'large' || held.current) return;
    const timer = setTimeout(() => {
      const { root, body, inner, viewport, content } = measured.current;
      if (!(root > 0) || !(inner > 0) || !(content > 0)) return;
      const contentHeight = root - body + (inner - viewport + content);
      const next = getSheetDetents(contentHeight, frame, { full: height === 'content' });
      if (holdHeight) held.current = true;
      lastDetents.set(detentKey, next);
      setDetents((current) => (sameSheetDetents(current, next) ? current : next));
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [detentKey, formSheet, frame, height, holdHeight, measureTick, visible]);

  const sheetContext = useMemo<SheetContextValue>(
    () => ({
      nestedScrollEnabled: android,
      reportScroll,
      surfaceColor: theme.colors.sheetSurface,
    }),
    [android, reportScroll, theme.colors.sheetSurface],
  );

  if (!mounted) return null;

  // Every sheet's content is the height that shows, so whatever is taller
  // scrolls and nothing is out of reach. Android lays a sheet's content out
  // taller than what shows: at its large height while it rests lower, and
  // even at full height it ran under the navigation bar, where Theme's Dark
  // and Contrast's dark Standard were cut off and couldn't be scrolled to.
  // iOS sizes the content to the detent itself; `fill` and `body` shrink to it.
  const restingHeight = android
    ? getVisibleSheetHeight(frame, fractions[Math.min(detentIndex, fractions.length - 1)])
    : undefined;

  const content = (
    <View
      testID={testID}
      onLayout={measure('root')}
      style={[
        styles.root,
        restingHeight !== undefined ? { height: restingHeight } : styles.fill,
        // iOS's sheet runs under the home indicator; Android's stops above
        // the navigation bar.
        !android && { paddingBottom: insets.bottom },
      ]}
    >
      <SheetHeader {...props} />
      <View onLayout={measure('body')} style={styles.body}>
        <View onLayout={measure('inner')} style={styles.bodyFitted}>
          {children}
        </View>
      </View>
      {footer}
    </View>
  );

  // Android's sheet tells React Native its size only once it's on screen, and
  // JavaScript takes it in when it's free (#888). Until then its content was
  // as wide as its widest row: while Bible audio played, a sheet showed
  // squeezed to under half its width, and the book list scrolled past the
  // current book, its wrapped rows taller than they ended up. So it starts at
  // the width it should have; its real size replaces this one when it comes.
  // FormSheet passes a style on to its native sheet in place of its own,
  // which is the rest of this one.
  const startingSize = android
    ? { style: [styles.host, { width: getAndroidSheetWidth(windowWidth, insets) }] }
    : undefined;

  return (
    <FormSheet
      key={nativeSheet}
      {...startingSize}
      isOpen={visible}
      detents={[...fractions]}
      prefersGrabberVisible
      preferredCornerRadius="systemDefault"
      nativeContainerStyle={{ backgroundColor: theme.colors.sheetSurface }}
      onNativeDismiss={() => {
        // In the same update as the owner closing it.
        setNativeDismissals((count) => count + 1);
        onDismiss();
      }}
      onDetentChanged={(event) => setDetentIndex(Math.max(0, event.nativeEvent.index))}
      onDidAppear={() => {
        appeared.current = true;
      }}
      onDidDisappear={() => {
        if (!visible) closed();
      }}
    >
      <SheetContext.Provider value={sheetContext}>
        <View onLayout={onContainerLayout} style={styles.fill}>
          {content}
        </View>
      </SheetContext.Provider>
    </FormSheet>
  );
}

/**
 * The web has no native sheets, so a sheet there is the centred popup the
 * app had before #867: the canvas, the shared corners, and the height limit.
 */
function CentredPopup(props: AppSheetProps) {
  const { children, footer, onClosed, onDismiss, testID, visible } = props;
  const theme = useAppTheme();
  // Nothing native follows a popup on the web: it has closed once it's hidden.
  const wasVisible = useRef(visible);
  useEffect(() => {
    if (wasVisible.current && !visible) onClosed?.();
    wasVisible.current = visible;
  }, [onClosed, visible]);
  const popupMaxHeight = usePopupMaxHeight();
  const popupWidthStyle = usePopupWidthStyle();
  return (
    <Portal>
      <Modal
        testID={testID}
        visible={visible}
        onDismiss={onDismiss}
        contentContainerStyle={[popupWidthStyle, { maxHeight: popupMaxHeight }, getPopupSurfaceStyle(theme)]}
      >
        <View style={styles.webRoot}>
          <SheetHeader {...props} />
          <View style={styles.bodyFitted}>{children}</View>
          {footer}
        </View>
      </Modal>
    </Portal>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, flexShrink: 1, minHeight: 0 },
  bodyFitted: { flexShrink: 1, minHeight: 0 },
  // flexShrink, which `flex: 1` leaves at 0, in `fill` and `body` (#876). On
  // iOS a sheet's first layout, before UIKit gives its size, has no height, so
  // each takes its content's. Yoga keeps that as its flex basis once the sheet
  // has its size, so without flexShrink tall content stayed taller than the
  // sheet: its end couldn't be scrolled to, its buttons sat below the fold,
  // and its current choice was centred in a view as tall as the whole list.
  fill: { flex: 1, flexShrink: 1 },
  // The title row: iOS's grabber sits over the sheet's top edge, so the row
  // starts below it; Android's drag handle has a row of its own above.
  header: {
    marginBottom: 8,
    marginTop: Platform.OS === 'ios' ? 16 : 0,
    paddingLeft: Platform.OS === 'ios' ? 12 : 24,
    paddingRight: 12,
  },
  host: { left: 0, position: 'absolute', top: 0 },
  root: { flexDirection: 'column' },
  webRoot: { flexShrink: 1, minHeight: 0, paddingTop: 16 },
});
