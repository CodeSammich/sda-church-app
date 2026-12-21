import { MenuCardSwitchVisual } from '@/components/MenuCard';
import { useWordFit } from '@/components/WidestWord';
import { useAppTheme } from '@/constants/Themes';
import { useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

type AnnouncementNoticeSwitchProps = Readonly<{
  /** Beside the switch: "Notify me", or the whole line in a week with no announcements. */
  label: string;
  /** Under it, such as "Friday 9 am only". */
  note?: string;
  /** Under that, when turning it on opens the phone's settings, not its question. */
  settingsNote?: string;
  on: boolean;
  onToggle: () => void;
  /** The Announcements box's text colour. */
  color: string;
}>;

// MenuCard's switch, and the room between it and the words.
const SWITCH_WIDTH = 52;
const GAP = 12;

const wordsOf = (...texts: (string | undefined)[]) =>
  texts.flatMap((text) => (text ?? '').split(/\s+/)).filter(Boolean);

/**
 * The switch for the notice of the announcements in the bulletin's
 * Announcements box (#933), the same setting as You → Announcement
 * notifications. The whole row is the switch, for screen readers and for
 * fingers, so it stays easy to press at any text size. The words keep the
 * reader's size until their widest no longer fits beside the switch, then
 * shrink just enough to keep it whole (useWordFit): they wrap between words
 * and never break. Regular weight throughout: Chinese is never bold.
 */
export function AnnouncementNoticeSwitch({ label, note, settingsNote, on, onToggle, color }: AnnouncementNoticeSwitchProps) {
  const theme = useAppTheme();
  const [rowWidth, setRowWidth] = useState(0);
  const room = rowWidth > 0 ? rowWidth - SWITCH_WIDTH - GAP : 0;
  const labelFont = theme.fonts.bodyLarge;
  const noteFont = theme.fonts.bodyMedium;
  const labelFit = useWordFit({
    words: wordsOf(label),
    text: { fontSize: labelFont.fontSize, lineHeight: labelFont.lineHeight },
    room,
  });
  const noteFit = useWordFit({
    words: wordsOf(note, settingsNote),
    text: { fontSize: noteFont.fontSize, lineHeight: noteFont.lineHeight },
    room,
  });
  const fitted = (font: typeof labelFont, fit: number) =>
    fit < 1 ? { fontSize: font.fontSize * fit, lineHeight: font.lineHeight * fit } : null;

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={[label, note].filter(Boolean).join(', ')}
      accessibilityHint={settingsNote}
      onPress={onToggle}
      testID="announcement-notice-switch"
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      onLayout={(event: LayoutChangeEvent) => setRowWidth(event.nativeEvent.layout.width)}
    >
      <View style={styles.words}>
        <Text variant="bodyLarge" style={[{ color }, fitted(labelFont, labelFit.fit)]}>
          {label}
        </Text>
        {note ? (
          <Text variant="bodyMedium" style={[{ color }, fitted(noteFont, noteFit.fit)]}>
            {note}
          </Text>
        ) : null}
        {settingsNote ? (
          <Text variant="bodyMedium" style={[{ color }, fitted(noteFont, noteFit.fit)]}>
            {settingsNote}
          </Text>
        ) : null}
      </View>
      <MenuCardSwitchVisual
        active={on}
        activeColor={theme.colors.primary}
        inactiveColor={theme.colors.outline}
        thumbColor={theme.colors.onPrimary}
      />
      {labelFit.measure}
      {noteFit.measure}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: {
    opacity: 0.7,
  },
  row: {
    alignItems: 'center',
    columnGap: GAP,
    flexDirection: 'row',
    minHeight: 48,
  },
  words: {
    flex: 1,
    gap: 2,
  },
});
