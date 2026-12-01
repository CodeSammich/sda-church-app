import { AppIcon, type MaterialCommunityIconName } from '@/components/AppIcon';
import { getDockControlBorderColor, getDockControlColor, getDockControlContentColor } from '@/components/TabBarItems';
import { scaleTypographyMetric, type TextScale } from '@/constants/AppPreferences';
import { useTextSize } from '@/constants/TextSizeContext';
import { useAppTheme } from '@/constants/Themes';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from 'react-native-paper';

type SheetTitleButtonProps = Readonly<{
  icon: MaterialCommunityIconName;
  /** What it does, for screen readers, and its tooltip on Android. */
  label: string;
  onPress: () => void;
  /**
   * A toggle's state, such as Save's once the verse is saved: screen readers
   * hear it as selected, and the icon shows it (a filled bookmark, not an
   * outline one).
   */
  selected?: boolean;
  /**
   * `filled`: the sheet's main action, in the theme's blue, or gold in the
   * dark theme, as the Share Verse button was. `tonal`: the Bible card's
   * pills' light blue, or deeper night blue, with a blue or gold icon.
   */
  variant?: 'filled' | 'tonal';
  /** The icon's text scale, the X's beside it (PopupHeader's textScale). */
  textScale?: TextScale;
  testID?: string;
}>;

// How long a tooltip stays after the finger lifts, as Android's own do
// (ViewConfiguration's LONG_PRESS_TOOLTIP_HIDE_TIMEOUT, 1.5 seconds).
const TOOLTIP_LINGER_MS = 1500;
// The tooltip's gap below the button, and its widest, in points.
const TOOLTIP_GAP = 4;
const TOOLTIP_WIDEST = 280;

/** Whether long-pressing an icon button shows its tooltip (#870). */
export const showsIconButtonTooltip = (os: string = Platform.OS) => os === 'android' || os === 'web';

/**
 * A round icon button with no visible label, for a sheet's title row (#870):
 * a verse's Save and Share. It's the X's size beside it, at least 48 points
 * across, and doesn't grow past it, so the row never wraps. Every one has a
 * screen-reader label. On Android, as Material's icon buttons do, a long press
 * shows that label as a tooltip below it, until a moment after the finger
 * lifts; on iOS, VoiceOver reads the label, as Apple's bar buttons do. The web
 * shows the tooltip too.
 *
 * The tooltip is drawn in the sheet, not in a Portal: a Portal draws in the
 * app's own window, under Android's native sheet (#867).
 */
export function SheetTitleButton({
  icon,
  label,
  onPress,
  selected,
  testID,
  textScale,
  variant = 'tonal',
}: SheetTitleButtonProps) {
  const theme = useAppTheme();
  const { textScale: appTextScale } = useTextSize();
  const { width: windowWidth } = useWindowDimensions();
  const iconSize = scaleTypographyMetric(24, textScale ?? appTextScale);
  // The X's size (PopupHeader): Paper pads its icon by 8 on each side.
  const size = Math.max(48, iconSize + 16);
  const [tooltipVisible, setTooltipVisible] = useState(false);
  const tooltipShown = useRef(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(hideTimer.current), []);

  const filled = variant === 'filled';
  const iconColor = filled ? theme.colors.onPrimary : getDockControlContentColor(theme);
  const showTooltip = () => {
    clearTimeout(hideTimer.current);
    tooltipShown.current = true;
    setTooltipVisible(true);
  };
  const hideTooltipSoon = () => {
    if (!tooltipShown.current) return;
    tooltipShown.current = false;
    hideTimer.current = setTimeout(() => setTooltipVisible(false), TOOLTIP_LINGER_MS);
  };

  return (
    <View style={{ height: size, width: size }}>
      <Pressable
        accessibilityLabel={label}
        accessibilityRole="button"
        accessibilityState={selected === undefined ? undefined : { selected }}
        android_ripple={{ color: filled ? theme.colors.onPrimary : theme.colors.primary, foreground: true }}
        onLongPress={showsIconButtonTooltip() ? showTooltip : undefined}
        onPress={onPress}
        onPressOut={hideTooltipSoon}
        style={({ pressed }) => [
          styles.button,
          { borderRadius: size / 2, height: size, width: size },
          filled
            ? { backgroundColor: theme.dark ? undefined : theme.colors.primary }
            : {
                backgroundColor: getDockControlColor(theme),
                borderColor: getDockControlBorderColor(theme),
                borderWidth: 1,
              },
          pressed && Platform.OS !== 'android' ? styles.pressed : null,
        ]}
        testID={testID}
      >
        {filled && theme.dark ? (
          <LinearGradient
            pointerEvents="none"
            colors={theme.gradients.metallicGold}
            locations={[0, 0.38, 0.62, 1]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        <AppIcon pointerEvents="none" name={icon} size={24} textScale={textScale} color={iconColor} />
      </Pressable>
      {tooltipVisible ? (
        // Below the button, from its trailing edge toward the title, so it
        // stays on the screen beside the X.
        <View
          accessibilityElementsHidden
          aria-hidden
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
          style={[
            styles.tooltipAnchor,
            { top: size + TOOLTIP_GAP, width: Math.min(TOOLTIP_WIDEST, windowWidth / 2) },
          ]}
          testID={testID ? `${testID}-tooltip` : undefined}
        >
          <View style={[styles.tooltip, { backgroundColor: theme.colors.inverseSurface }]}>
            <Text
              style={{
                color: theme.colors.inverseOnSurface,
                fontSize: scaleTypographyMetric(14, textScale ?? appTextScale),
                lineHeight: scaleTypographyMetric(20, textScale ?? appTextScale),
              }}
            >
              {label}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  pressed: {
    opacity: 0.6,
  },
  tooltip: {
    borderRadius: 4,
    elevation: 2,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  tooltipAnchor: {
    alignItems: 'flex-end',
    position: 'absolute',
    right: 0,
  },
});
