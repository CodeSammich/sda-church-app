import { scaleTypographyMetric, type TextScale } from '@/constants/AppPreferences';
import { useTextSize } from '@/constants/TextSizeContext';
import { useAppTheme } from '@/constants/Themes';
import { type ReactNode, useState } from 'react';
import {
  type LayoutChangeEvent,
  Platform,
  type StyleProp,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { IconButton, Text } from 'react-native-paper';

type PopupHeaderProps = Readonly<{
  /**
   * Round icon buttons beside the title (SheetTitleButton), such as a verse's
   * Save and Share (#870): after the title, and on Android and the web set
   * apart from the X (see POPUP_HEADER_CLOSE_GAP). With them, the title starts
   * at the leading edge on Android and the web, as in a Material sheet's
   * header, since centring it would leave it little room.
   */
  actions?: ReactNode;
  /**
   * Center the title, with an empty space opposite the X to balance it. On
   * iOS the title is always centred, as in a sheet's toolbar there.
   */
  centered?: boolean;
  closeLabel: string;
  onClose: () => void;
  style?: StyleProp<ViewStyle>;
  /** The X's text scale, where it differs from the app's text size. */
  textScale?: TextScale;
  title: string;
  variant?: 'headlineSmall' | 'titleLarge';
}>;

/**
 * A popup's title row, with an X that closes it. Every popup that doesn't ask
 * a question closes with this X, not a Close button, so closing costs no extra
 * height. Tapping outside the popup, or swiping a sheet down, closes it too.
 *
 * The X sits where each platform puts a sheet's close button (#867):
 * - iOS and iPadOS: the leading (left) edge, with the title centred. Apple's
 *   Human Interface Guidelines, Sheets → Platform considerations → iOS,
 *   iPadOS (updated 2026-03-24): "for sheets with a single view, the Cancel
 *   button belongs on the leading edge of the top
 *   toolbar" (https://developer.apple.com/design/human-interface-guidelines/sheets).
 * - Android: the trailing (right) edge. A Material 3 bottom sheet has no
 *   close button: its anatomy is a container, an optional drag handle, and
 *   the scrim, and it closes by a tap on the scrim, a swipe down, or Back
 *   (Material Components' BottomSheet docs,
 *   https://github.com/material-components/material-components-android/blob/master/docs/components/BottomSheet.md).
 *   The app keeps an X anyway for older members, who don't all know those
 *   (the close rule in docs/UI_UX.md). It goes where Material 3's modal side
 *   sheet, the sheet with a title row, puts its close icon button: at the
 *   header's trailing end, opposite an optional back button (SideSheet docs'
 *   anatomy,
 *   https://github.com/material-components/material-components-android/blob/master/docs/components/SideSheet.md).
 * - The web keeps today's centred popups, with the X at the end.
 */
export function PopupHeader({
  actions,
  centered = false,
  closeLabel,
  onClose,
  style,
  textScale,
  title,
  variant = 'titleLarge',
}: PopupHeaderProps) {
  const theme = useAppTheme();
  const { textScale: appTextScale } = useTextSize();
  const { fontScale } = useWindowDimensions();
  const iconSize = scaleTypographyMetric(24, textScale ?? appTextScale);
  // Paper pads the icon by 8 on each side; never under a 48-point target.
  const buttonSize = Math.max(48, iconSize + 16);
  const leading = getPopupClosePlacement() === 'leading';
  const centeredTitle = leading || (centered && !actions);
  const spacer = <View style={{ width: buttonSize }} />;
  // Beside actions the title has less room, so it's fitted (#870): hidden
  // copies measure it on one line and its widest word, and the title row's
  // own width is its room. Without actions, a title whose widest word won't
  // fit beside the X goes below it, across the whole row (#933).
  const [titleRoom, setTitleRoom] = useState(0);
  const [titleWidth, setTitleWidth] = useState(0);
  const [widestWord, setWidestWord] = useState(0);
  const [rowWidth, setRowWidth] = useState(0);
  const measured = (set: (width: number) => void) => (event: LayoutChangeEvent) =>
    set(event.nativeEvent.layout.width);
  const font = theme.fonts[variant];
  const stacked =
    !actions && isPopupTitleStacked(widestWord, rowWidth - buttonSize * (centeredTitle ? 2 : 1));
  // Below the X, no smaller than the title at the app's and the phone's
  // default sizes: iOS's larger text multiplies the app's own.
  const titleScale = actions
    ? fitPopupTitleScale(titleWidth, widestWord, titleRoom, Math.min(POPUP_TITLE_MIN_SCALE, 1 / appTextScale))
    : stacked
      ? fitStackedPopupTitleScale(widestWord, rowWidth, Math.min(1, 1 / (appTextScale * (fontScale || 1))))
      : 1;
  const close = (
    <IconButton
      icon="close"
      size={iconSize}
      onPress={onClose}
      accessibilityLabel={closeLabel}
      style={[
        styles.close,
        { borderRadius: buttonSize / 2, height: buttonSize, width: buttonSize },
      ]}
    />
  );

  const titleText = (
    <Text
      accessibilityRole="header"
      onLayout={actions ? measured(setTitleRoom) : undefined}
      variant={variant}
      style={[
        !stacked && styles.title,
        centeredTitle && styles.centeredTitle,
        { color: theme.colors.onSurface },
        actions ? styles.fittedTitle : null,
        titleScale < 1 && typeof font.fontSize === 'number' && typeof font.lineHeight === 'number'
          ? { fontSize: font.fontSize * titleScale, lineHeight: font.lineHeight * titleScale }
          : null,
      ]}
    >
      {title}
    </Text>
  );
  const measures = (
    <View
      accessibilityElementsHidden
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={styles.measureClip}
    >
      <View style={styles.measure}>
        {actions ? (
          <Text onLayout={measured(setTitleWidth)} testID="popup-title-measure" variant={variant}>
            {title}
          </Text>
        ) : null}
        <View onLayout={measured(setWidestWord)} testID="popup-title-words-measure">
          {getPopupTitleWords(title).map((word, index) => (
            <Text key={index} variant={variant}>
              {word}
            </Text>
          ))}
        </View>
      </View>
    </View>
  );

  // The row inside the caller's margins and padding, so its width is the
  // title's whole room.
  return (
    <View style={[actions ? styles.raised : null, style]}>
      {stacked ? (
        // A word too wide to fit beside the X: the X on a row of its own, at
        // its edge, and the title below it across the whole row, so it wraps
        // only between words (#933).
        <View onLayout={measured(setRowWidth)} style={styles.stacked} testID="popup-title-row">
          <View style={[styles.stackedClose, leading ? null : styles.stackedCloseTrailing]}>{close}</View>
          {titleText}
          {measures}
        </View>
      ) : (
        // iOS: the X, the title centred, then the actions. Android and the
        // web: the title, the actions, then the X, apart from them.
        <View onLayout={measured(setRowWidth)} style={styles.header} testID="popup-title-row">
          {leading ? close : centeredTitle && spacer}
          {titleText}
          {measures}
          {actions ? (
            <View style={[styles.actions, leading ? null : { marginRight: POPUP_HEADER_CLOSE_GAP }]}>
              {actions}
            </View>
          ) : null}
          {leading ? !actions && spacer : close}
        </View>
      )}
    </View>
  );
}

/**
 * The room between a title row's actions and its X on Android and the web, in
 * points, beyond their 48-point targets (#870). Google asks for at least 8
 * between targets (https://support.google.com/accessibility/android/answer/7101858);
 * the verse sheet's Share sits beside the X there, so it gets twice that, and a
 * slip off Share doesn't close the sheet. On iOS the X is at the other end.
 */
export const POPUP_HEADER_CLOSE_GAP = 16;

/** The room between a title row's actions, and between the title and them. */
export const POPUP_HEADER_ACTION_GAP = 8;

/**
 * The smallest a title beside actions is drawn to stay on one line: 80% of
 * its size, as a page's title is (#797).
 */
export const POPUP_TITLE_MIN_SCALE = 0.8;

// Where a title's line may break: a space or a zero-width space, never a
// no-break space, which holds a reference such as "Luke 2:14 (Lucas)"'s
// "Luke 2:14" together (formatReference).
const TITLE_LINE_BREAK = /[^\S\u00a0]+|\u200b/u;

/** A title's words, as its lines may break between them. */
export const getPopupTitleWords = (title: string) => title.split(TITLE_LINE_BREAK).filter(Boolean);

// Four points spare: a line exactly as wide as its room broke on Android, and
// a title drawn smaller than it was measured isn't quite in proportion: on
// the web, "Psalms 23:2" fitted to the point broke after its colon.
const TITLE_SPARE = 4;

/**
 * The scale a title beside a title row's actions is drawn at (#870), given its
 * width on one line, its widest word's, both at full size, and its room, in
 * points. It stays on one line where it can, drawn smaller down to
 * POPUP_TITLE_MIN_SCALE, as a page's title does (#797). Past that it wraps
 * between its words, as the Spanish "Luke 2:14 (Lucas)" does, and is drawn
 * smaller only where a word wouldn't fit a line whole, down to `floor`: at
 * 200% a 44-point "Luke 2:14" beside Save, Share and the X on a 384-point
 * Android phone. Before anything is measured, its full size.
 */
export const fitPopupTitleScale = (titleWidth: number, widestWord: number, room: number, floor: number) => {
  if (!(titleWidth > 0) || !(room > 0)) return 1;
  const space = room - TITLE_SPARE;
  if (titleWidth <= space) return 1;
  if (space / titleWidth >= POPUP_TITLE_MIN_SCALE) return space / titleWidth;
  if (!(widestWord > space)) return 1;
  return Math.max(floor, space / widestWord);
};

/**
 * Whether a title without actions goes below its X (#933): when its widest
 * word, at full size, is wider than its room beside the X, in points, so it
 * would break inside the word. At 320% iOS's Spanish "Anuncios semanales"
 * broke as "Anuncio / s / semanal / es" between the X and the space that
 * balances it. Before anything is measured, no.
 */
export const isPopupTitleStacked = (widestWord: number, room: number) =>
  widestWord > 0 && room > 0 && widestWord > room - TITLE_SPARE;

/**
 * The scale a title below its X is drawn at (#933): full size where its
 * widest word fits the row, otherwise the largest at which it fits whole, as
 * the Home cards' titles are, down to `floor`.
 */
export const fitStackedPopupTitleScale = (widestWord: number, rowWidth: number, floor: number) => {
  const space = rowWidth - TITLE_SPARE;
  if (!(widestWord > 0) || !(space > 0) || widestWord <= space) return 1;
  return Math.max(floor, space / widestWord);
};

/** Which edge of a popup's title row its X sits at, by platform (see PopupHeader). */
export const getPopupClosePlacement = (os: string = Platform.OS) =>
  os === 'ios' ? ('leading' as const) : ('trailing' as const);

const styles = StyleSheet.create({
  actions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: POPUP_HEADER_ACTION_GAP,
    marginLeft: POPUP_HEADER_ACTION_GAP,
  },
  centeredTitle: {
    textAlign: 'center',
  },
  close: {
    margin: 0,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  // The title's room, however long a word: the web's flexbox would otherwise
  // keep a word whole by pushing the X off the row.
  fittedTitle: {
    minWidth: 0,
  },
  // Out of sight and wide enough that nothing wraps; the clip hides it.
  measure: {
    alignItems: 'flex-start',
    width: 4000,
  },
  measureClip: {
    height: 0,
    left: 0,
    opacity: 0,
    overflow: 'hidden',
    position: 'absolute',
    top: 0,
    width: 0,
  },
  // Above what follows, so an action's tooltip shows over the sheet's content.
  raised: {
    zIndex: 1,
  },
  stacked: {
    alignItems: 'stretch',
    flexDirection: 'column',
  },
  stackedClose: {
    alignItems: 'flex-start',
  },
  stackedCloseTrailing: {
    alignItems: 'flex-end',
  },
  title: {
    flex: 1,
  },
});
