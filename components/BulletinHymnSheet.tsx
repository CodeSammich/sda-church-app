import { AppIcon } from '@/components/AppIcon';
import { AppSheet } from '@/components/AppSheet';
import { ExternalBrandIcon } from '@/components/ExternalBrandIcon';
import { PopupScrollView } from '@/components/PopupScrollView';
import { getTappableRowColors, type IconTextLine, IconTextRow } from '@/components/TappableRow';
import { EXTERNAL_BRAND_ASSETS, EXTERNAL_BRAND_ICON_CONTENT_SCALE } from '@/constants/ExternalBrandAssets';
import { LanguageContext, type SupportedLanguage } from '@/constants/LanguageContext';
import { type AppTheme, useAppTheme } from '@/constants/Themes';
import { getHymnLinkLabels, getHymnWebPageNote } from '@/features/hymnal/HymnalLabels';
import { HYMNALS } from '@/features/hymnal/Hymnals';
import { useAfterSheetCloses } from '@/hooks/useAfterSheetCloses';
import { usePhoneOffline } from '@/hooks/usePhoneOffline';
import {
  type BulletinHymnChoice,
  type BulletinHymnDestination,
  type BulletinHymnPresentation,
  getBulletinHymnChoices,
} from '@/services/BulletinHymnalService';
import { useContext, useEffect, useMemo, useRef } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

type Copy = Readonly<{
  close: string;
  hymnal: string;
  /** What Hymnal opens. A sentence about its web page follows (#795). */
  hymnalNote: string;
  pianoNote: string;
  singingNote: string;
  search: string;
  searchNote: string;
  needsInternet: string;
  offline: string;
}>;

const COPY: Record<SupportedLanguage, Copy> = {
  en: {
    close: 'Close',
    hymnal: 'Hymnal',
    hymnalNote: 'Its page in this app.',
    pianoNote: 'Accompaniment, on YouTube',
    singingNote: 'Recordings, on YouTube',
    search: 'Search YouTube',
    searchNote: 'This song isn’t in the app’s hymnals.',
    needsInternet: 'Needs the internet',
    offline: 'No connection: the videos need the internet.',
  },
  zh: {
    close: '關閉',
    hymnal: '詩歌本',
    hymnalNote: '應用程式內的詩歌頁面。',
    pianoNote: 'YouTube 伴奏影片',
    singingNote: 'YouTube 演唱影片',
    search: '在 YouTube 搜尋',
    searchNote: '應用程式的詩歌本中沒有這首詩歌。',
    needsInternet: '需要網路',
    offline: '沒有網路連線：影片需要網路。',
  },
  'zh-cn': {
    close: '关闭',
    hymnal: '诗歌本',
    hymnalNote: '应用内的诗歌页面。',
    pianoNote: 'YouTube 伴奏视频',
    singingNote: 'YouTube 演唱视频',
    search: '在 YouTube 搜索',
    searchNote: '应用的诗歌本中没有这首诗歌。',
    needsInternet: '需要网络',
    offline: '没有网络连接：视频需要网络。',
  },
  es: {
    close: 'Cerrar',
    hymnal: 'Himnario',
    hymnalNote: 'Su página en esta app.',
    pianoNote: 'Acompañamiento, en YouTube',
    singingNote: 'Grabaciones, en YouTube',
    search: 'Buscar en YouTube',
    searchNote: 'Este canto no está en los himnarios de la app.',
    needsInternet: 'Necesita internet',
    offline: 'Sin conexión: los videos necesitan internet.',
  },
};

/**
 * How much of their colour an unavailable choice's icons and name keep. Its
 * reason, "Needs the internet", keeps all of it, since it has to be read.
 */
export const DIMMED_OPACITY = 0.65;

// A choice's icon, in points at 100%.
const ICON_SIZE = 26;

const isChinese = (language: SupportedLanguage) => language === 'zh' || language === 'zh-cn';

const getChoiceWords = (choice: BulletinHymnChoice, language: SupportedLanguage, offline: boolean) => {
  const copy = COPY[language] || COPY.en;
  const { pianoOnly, withSinging } = getHymnLinkLabels(language);
  switch (choice.id) {
    case 'hymnal':
      return {
        label: copy.hymnal,
        note: hymnalOpensWords(choice, offline) ? getHymnWebPageNote(choice.destination.hymnalId, language) : copy.hymnalNote,
      };
    case 'piano':
      return { label: pianoOnly, note: copy.pianoNote };
    case 'singing':
      return { label: withSinging, note: copy.singingNote };
    case 'search':
      return { label: copy.search, note: copy.searchNote };
  }
};

/**
 * Whether Hymnal opens the hymn's words, or sheet music, on their web page
 * (#795): straight there, a tap fewer than its page in the app, whose card
 * opens the same page. Offline, or for a hymn it can't name, it opens that
 * page in the app, as it did, which doesn't need the internet.
 */
export const hymnalOpensWords = (choice: BulletinHymnChoice, offline: boolean) =>
  choice.id === 'hymnal' && choice.destination.hymnNumber !== undefined && !offline;

type ChoiceRow = Readonly<{
  choice: BulletinHymnChoice;
  /** Opens YouTube, and the phone is offline. Hymnal then opens its page in the app. */
  unavailable: boolean;
  /** Hymnal, opening the words on their web page. */
  opensWords: boolean;
  lines: readonly [label: IconTextLine, note: IconTextLine];
}>;

const getChoiceRow = (
  choice: BulletinHymnChoice,
  language: SupportedLanguage,
  offline: boolean,
  theme: AppTheme,
): ChoiceRow => {
  const colors = getTappableRowColors(theme);
  const words = getChoiceWords(choice, language, offline);
  const unavailable = offline && choice.id !== 'hymnal';
  return {
    choice,
    unavailable,
    opensWords: hymnalOpensWords(choice, offline),
    lines: [
      {
        text: words.label,
        variant: 'titleMedium',
        color: colors.text,
        // Bold Chinese is heavy, so it's semibold at most.
        fontWeight: isChinese(language) ? '600' : '700',
        opacity: unavailable ? DIMMED_OPACITY : 1,
      },
      {
        text: unavailable ? (COPY[language] || COPY.en).needsInternet : words.note,
        variant: 'bodyMedium',
        color: colors.note,
      },
    ],
  };
};

function Choice({
  row: { choice, lines, opensWords, unavailable },
  allLines,
  onPress,
}: Readonly<{ row: ChoiceRow; allLines: readonly IconTextLine[]; onPress: () => void }>) {
  const theme = useAppTheme();
  const colors = getTappableRowColors(theme);

  return (
    <Pressable
      accessibilityLabel={lines.map(({ text }) => text).join(', ')}
      // What opens outside the app is a link.
      accessibilityRole={choice.id !== 'hymnal' || opensWords ? 'link' : 'button'}
      accessibilityState={{ disabled: unavailable }}
      disabled={unavailable}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choice,
        { borderTopColor: theme.colors.outlineVariant },
        pressed && [styles.pressed, { backgroundColor: theme.colors.floatingSelected }],
        !unavailable && Platform.OS === 'web' && styles.webPressable,
      ]}
      testID={`bulletin-hymn-${choice.id}`}
    >
      <IconTextRow
        alongside={allLines}
        gap={14}
        lines={lines}
        leadingSize={ICON_SIZE}
        leading={(size) => (
          <View style={{ opacity: unavailable ? DIMMED_OPACITY : 1 }}>
            {choice.id === 'hymnal' || choice.id === 'piano' ? (
              <AppIcon
                name={choice.id === 'hymnal' ? 'music-clef-treble' : 'piano'}
                size={size}
                scaleWithText={false}
                color={colors.icon}
              />
            ) : (
              <ExternalBrandIcon
                source={EXTERNAL_BRAND_ASSETS.youtubeIcon.light}
                darkSource={EXTERNAL_BRAND_ASSETS.youtubeIcon.dark}
                size={size}
                contentScale={EXTERNAL_BRAND_ICON_CONTENT_SCALE.youtube}
                textScale={1}
              />
            )}
          </View>
        )}
        trailing={(size) => (
          <AppIcon
            name={unavailable ? 'wifi-off' : 'chevron-right'}
            size={size}
            scaleWithText={false}
            color={unavailable ? colors.note : colors.chevron}
          />
        )}
      />
    </Pressable>
  );
}

type BulletinHymnSheetProps = Readonly<{
  /** The hymn whose row was tapped. It stays while the sheet closes. */
  hymn: BulletinHymnPresentation | null;
  visible: boolean;
  onDismiss: () => void;
  onOpenHymnal: (destination: BulletinHymnDestination) => void;
}>;

/**
 * What a hymn in the bulletin can open (#757), so one tap on its row offers
 * them all in place of a button that led to one: its words or sheet music on
 * their web page, and on YouTube its piano accompaniment, for churches without
 * a pianist, and its recordings. Each says where it goes before it's tapped
 * (#795).
 *
 * Without a connection, Hymnal opens the hymn's page in the app instead, and
 * the YouTube choices are dimmed and say they need the internet, rather than opening YouTube on its own error (#805). The app asks
 * the phone again at the tap, in case it has only just gone offline. If the
 * phone then says it's online and the link still can't open, the app's usual
 * message says so (`openInItsApp`).
 */
export function BulletinHymnSheet({ hymn, visible, onDismiss, onOpenHymnal }: BulletinHymnSheetProps) {
  const { language } = useContext(LanguageContext);
  const copy = COPY[language] || COPY.en;
  const theme = useAppTheme();
  const choices = useMemo(() => (hymn ? getBulletinHymnChoices(hymn) : []), [hymn]);
  const { afterSheetCloses, onSheetClosed } = useAfterSheetCloses();
  const { offline, checkOffline } = usePhoneOffline(visible);
  const rows = useMemo(
    () => choices.map((choice) => getChoiceRow(choice, language, offline, theme)),
    [choices, language, offline, theme],
  );
  const allLines = useMemo(() => rows.flatMap(({ lines }) => lines), [rows]);
  const videosOffline = rows.some(({ unavailable }) => unavailable);

  // Android and the web read the note out as it appears; iOS has to be told.
  useEffect(() => {
    if (visible && videosOffline && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(copy.offline);
    }
  }, [copy.offline, videosOffline, visible]);

  // A second tap while the first is still opening something does nothing.
  const opening = useRef(false);
  const open = async (choice: BulletinHymnChoice) => {
    if (opening.current) return;
    opening.current = true;
    try {
      // Asked at the tap too, in case the phone has only just gone offline.
      const offlineNow = await checkOffline();
      if (choice.id !== 'hymnal' && offlineNow) return;
      const closed = afterSheetCloses();
      onDismiss();
      await closed;
      if (choice.id !== 'hymnal') choice.open();
      else if (hymnalOpensWords(choice, offlineNow)) {
        HYMNALS[choice.destination.hymnalId].openHymn(choice.destination.hymnNumber!);
      } else onOpenHymnal(choice.destination);
    } finally {
      opening.current = false;
    }
  };

  return (
    <AppSheet
      testID="bulletin-hymn-sheet"
      visible={visible}
      onDismiss={onDismiss}
      onClosed={onSheetClosed}
      closeLabel={copy.close}
      title={hymn?.displayText ?? ''}
      headerVariant="titleLarge"
      // Whole, at every text size, since it's a choice between all of them.
      height="content"
    >
      <PopupScrollView contentContainerStyle={styles.content}>
        {videosOffline && (
          <View
            accessibilityLiveRegion="polite"
            style={[styles.offline, { backgroundColor: theme.colors.tertiaryContainer }]}
          >
            <Text variant="bodyMedium" style={{ color: theme.colors.onTertiaryContainer }}>
              {copy.offline}
            </Text>
          </View>
        )}
        {rows.map((row) => (
          <Choice
            key={row.choice.id}
            row={row}
            allLines={allLines}
            onPress={() => void open(row.choice)}
          />
        ))}
      </PopupScrollView>
    </AppSheet>
  );
}

const styles = StyleSheet.create({
  choice: {
    borderTopWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    minHeight: 56,
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  content: {
    paddingBottom: 8,
    paddingHorizontal: 16,
  },
  offline: {
    borderRadius: 12,
    marginBottom: 12,
    padding: 12,
  },
  pressed: {
    opacity: 0.7,
  },
  webPressable: {
    cursor: 'pointer',
  },
});
