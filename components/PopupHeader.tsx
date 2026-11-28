import { scaleTypographyMetric, type TextScale } from '@/constants/AppPreferences';
import { useTextSize } from '@/constants/TextSizeContext';
import { useAppTheme } from '@/constants/Themes';
import type { ReactNode } from 'react';
import { Platform, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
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
  const iconSize = scaleTypographyMetric(24, textScale ?? appTextScale);
  // Paper pads the icon by 8 on each side; never under a 48-point target.
  const buttonSize = Math.max(48, iconSize + 16);
  const leading = getPopupClosePlacement() === 'leading';
  const centeredTitle = leading || (centered && !actions);
  const spacer = <View style={{ width: buttonSize }} />;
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

  // iOS: the X, the title centred, then the actions. Android and the web: the
  // title, the actions, then the X, apart from them.
  return (
    <View style={[styles.header, actions ? styles.raised : null, style]}>
      {leading ? close : centeredTitle && spacer}
      <Text
        accessibilityRole="header"
        variant={variant}
        style={[
          styles.title,
          centeredTitle && styles.centeredTitle,
          { color: theme.colors.onSurface },
        ]}
      >
        {title}
      </Text>
      {actions ? (
        <View style={[styles.actions, leading ? null : { marginRight: POPUP_HEADER_CLOSE_GAP }]}>
          {actions}
        </View>
      ) : null}
      {leading ? !actions && spacer : close}
    </View>
  );
}

/**
 * The room between a title row's actions and its X on Android and the web, in
 * points, beyond their 48-point targets (#870). Material asks for at least 8
 * between targets; the verse sheet's Share sits beside the X there, so it gets
 * twice that, and a slip off Share doesn't close the sheet. On iOS the X is at
 * the other end.
 */
export const POPUP_HEADER_CLOSE_GAP = 16;

/** The room between a title row's actions, and between the title and them. */
export const POPUP_HEADER_ACTION_GAP = 8;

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
  // Above what follows, so an action's tooltip shows over the sheet's content.
  raised: {
    zIndex: 1,
  },
  title: {
    flex: 1,
  },
});
