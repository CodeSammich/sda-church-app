import { AppSheet } from '@/components/AppSheet';
import { PopupScrollView } from '@/components/PopupScrollView';
import { WrappingButton as Button } from '@/components/WrappingButton';
import { LanguageContext } from '@/constants/LanguageContext';
import { useAppTheme } from '@/constants/Themes';
import { useAfterSheetCloses } from '@/hooks/useAfterSheetCloses';
import { useContext } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';

type AnnouncementPromptSheetProps = Readonly<{
  visible: boolean;
  /** The X, a tap outside, a swipe down, or Back: nothing is asked. */
  onDismiss: () => void;
  /** Turn on, once the sheet has closed, so the phone's question has the screen. */
  onTurnOn: () => void;
}>;

// Plain, general words (user, 2026-12-20): one notice a week, on Friday at
// 9 am, for church events and reminders, and that the phone may ask next. On
// Android before 13 it doesn't: notifications are allowed from the install.
export const ANNOUNCEMENT_PROMPT_COPY = {
  en: {
    title: 'Weekly Announcements',
    body: 'Get one notification a week, on Friday at 9 am, for church events and reminders. Nothing more.',
    next: 'Your phone may ask you to allow notifications next.',
    turnOn: 'Turn on',
    close: 'Close',
  },
  zh: {
    title: '每週報告事項',
    body: '每週一則通知，於週五上午9時發送，告訴您教會活動與提醒。不會發送其他通知。',
    next: '接下來手機可能會請您允許通知。',
    turnOn: '開啟',
    close: '關閉',
  },
  'zh-cn': {
    title: '每周报告事项',
    body: '每周一条通知，于周五上午9点发送，告诉您教会活动与提醒。不会发送其他通知。',
    next: '接下来手机可能会请您允许通知。',
    turnOn: '开启',
    close: '关闭',
  },
  es: {
    title: 'Anuncios semanales',
    body: 'Reciba una notificación a la semana, el viernes a las 9 a. m., con actividades y recordatorios de la iglesia. Nada más.',
    next: 'Después, su teléfono puede pedirle que permita las notificaciones.',
    turnOn: 'Activar',
    close: 'Cerrar',
  },
} as const;

/**
 * The Bulletin page's one-time sheet (#933). Phones can't have notifications
 * on from the start: iOS and Android 13 and later ask first. So the first
 * time the page opens while the week's notice is off, this explains it, and
 * Turn on goes on to the phone's question. It comes once, whatever the
 * member chooses (services/AnnouncementNotifications.ts says when).
 */
export function AnnouncementPromptSheet({ visible, onDismiss, onTurnOn }: AnnouncementPromptSheetProps) {
  const { language } = useContext(LanguageContext);
  const labels = ANNOUNCEMENT_PROMPT_COPY[language as keyof typeof ANNOUNCEMENT_PROMPT_COPY] || ANNOUNCEMENT_PROMPT_COPY.en;
  const theme = useAppTheme();
  const { afterSheetCloses, onSheetClosed } = useAfterSheetCloses();
  const turnOn = async () => {
    const closed = afterSheetCloses();
    onDismiss();
    await closed;
    onTurnOn();
  };

  return (
    <AppSheet
      visible={visible}
      onDismiss={onDismiss}
      onClosed={onSheetClosed}
      closeLabel={labels.close}
      title={labels.title}
      height="content"
      testID="announcement-prompt-sheet"
    >
      <PopupScrollView contentContainerStyle={styles.scrollContent}>
        <Text variant="bodyLarge" style={{ color: theme.colors.onSurface }}>
          {labels.body}
        </Text>
        <Text variant="bodyMedium" style={[styles.next, { color: theme.colors.onSurfaceVariant }]}>
          {labels.next}
        </Text>
        <Button mode="contained" icon="bell-outline" onPress={() => void turnOn()} style={styles.turnOn}>
          {labels.turnOn}
        </Button>
      </PopupScrollView>
    </AppSheet>
  );
}

const styles = StyleSheet.create({
  next: {
    marginTop: 12,
  },
  scrollContent: {
    paddingBottom: 24,
    paddingHorizontal: 24,
    paddingTop: 4,
  },
  turnOn: {
    alignSelf: 'center',
    marginTop: 20,
  },
});
