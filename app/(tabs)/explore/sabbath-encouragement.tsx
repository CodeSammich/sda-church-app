import { AppSheet } from '@/components/AppSheet';
import { PopupScrollView } from '@/components/PopupScrollView';
import { WrappingButton as Button } from '@/components/WrappingButton';
import { TabBarSpacer } from '@/constants/BottomTabHeightContext';
import { formatAppDate } from '@/constants/DateFormat';
import { openURL } from '@/constants/ExternalLinks';
import { contentColumnStyle } from '@/constants/Layout';
import { LanguageContext, type SupportedLanguage } from '@/constants/LanguageContext';
import { useAppTheme } from '@/constants/Themes';
import {
  addSabbathWeeks,
  dateKeyToLocalDate,
  getChineseHeading,
  getChineseText,
  getComingSabbathDateKey,
  getDefaultSabbathEncouragementView,
  getSabbathDateKeyForPage,
  getSabbathEncouragementPage,
  getSabbathEncouragementPageNumber,
  getSabbathEncouragementTitle,
  isSabbathEncouragementDateKey,
  SABBATH_ENCOURAGEMENT_PAGE_COUNT,
  SABBATH_ENCOURAGEMENT_PAGES,
  type SabbathEncouragementParagraph,
  type SabbathEncouragementView,
} from '@/features/sabbath-encouragement/SabbathEncouragement';
import { useContentColumnScale } from '@/hooks/useContentColumnScale';
import { useContentSafePadding } from '@/hooks/useContentSafePadding';
import { useGlobalHeaderHeight } from '@/hooks/useGlobalHeaderHeight';
import { Stack, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useContext, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import { Divider, IconButton, List, Text } from 'react-native-paper';

// The Chinese PDF the readings come from, which the Library opened before
// it had this reader.
const SOURCE_PDF_URL = 'https://app.nyccsda.org/library/sabbath_encouragement.pdf';
// The same readings in English, built from this page's own text by
// scripts/build-sabbath-encouragement-pdf.cjs.
const ENGLISH_PDF_URL = 'https://app.nyccsda.org/library/sabbath_encouragement_english.pdf';

const allLabels = {
  en: {
    title: 'Sabbath Encouragement',
    forSabbath: 'For the Sabbath of {date}',
    readingOf: 'Reading {page} of {count}',
    previous: 'Previous reading',
    next: 'Next reading',
    thisWeek: 'This week',
    chinese: '中文',
    english: 'English',
    both: 'Both',
    hideAll: 'Hide all',
    showAll: 'Show all',
    hideHelp: 'Hide the text to memorize and recite it. Tap a paragraph to show or hide it.',
    tapToReveal: 'Tap to reveal',
    tapToHide: 'Tap to hide',
    machineTranslation:
      'In English, Ellen G. White’s words are from her original writings, with their English pages. Bible quotations are from the Berean Standard Bible (BSB), and the headings are machine translated from the Chinese.',
    notFound: 'Machine translation: her original wording hasn’t been found yet.',
    source:
      'Bible verses and Ellen G. White quotations, compiled by churches in China. The Brooklyn bulletin prints one reading each Sabbath.',
    allReadings: 'All {count} readings',
    allReadingsLink: 'All readings',
    close: 'Close',
    openPdf: 'Original Chinese PDF',
    openEnglishPdf: 'English PDF',
  },
  zh: {
    title: '安息日勉勵',
    forSabbath: '{date}安息日',
    readingOf: '第 {page} 篇，共 {count} 篇',
    previous: '上一篇',
    next: '下一篇',
    thisWeek: '本週',
    chinese: '中文',
    english: 'English',
    both: '中英對照',
    hideAll: '全部隱藏',
    showAll: '全部顯示',
    hideHelp: '隱藏文字，方便背誦。點一下段落，即可顯示或隱藏。',
    tapToReveal: '點一下顯示',
    tapToHide: '點一下隱藏',
    machineTranslation:
      '英文版中，懷愛倫的話取自她的英文原著，並註明英文版頁碼；聖經經文取自 Berean Standard Bible (BSB)，標題由中文機器翻譯。',
    notFound: '機器翻譯：尚未找到她的英文原文。',
    source: '聖經經文與懷愛倫著作摘錄，由中國教會編輯。布魯克林週報每個安息日刊登一篇。',
    allReadings: '全部 {count} 篇',
    allReadingsLink: '全部讀本',
    close: '關閉',
    openPdf: '原版中文 PDF',
    openEnglishPdf: '英文版 PDF',
  },
  'zh-cn': {
    title: '安息日勉励',
    forSabbath: '{date}安息日',
    readingOf: '第 {page} 篇，共 {count} 篇',
    previous: '上一篇',
    next: '下一篇',
    thisWeek: '本周',
    chinese: '中文',
    english: 'English',
    both: '中英对照',
    hideAll: '全部隐藏',
    showAll: '全部显示',
    hideHelp: '隐藏文字，方便背诵。点一下段落，即可显示或隐藏。',
    tapToReveal: '点一下显示',
    tapToHide: '点一下隐藏',
    machineTranslation:
      '英文版中，怀爱伦的话取自她的英文原著，并注明英文版页码；圣经经文取自 Berean Standard Bible (BSB)，标题由中文机器翻译。',
    notFound: '机器翻译：尚未找到她的英文原文。',
    source: '圣经经文与怀爱伦著作摘录，由中国教会编辑。布鲁克林周报每个安息日刊登一篇。',
    allReadings: '全部 {count} 篇',
    allReadingsLink: '全部读本',
    close: '关闭',
    openPdf: '原版中文 PDF',
    openEnglishPdf: '英文版 PDF',
  },
  es: {
    title: 'Ánimo sabático',
    forSabbath: 'Para el sábado {date}',
    readingOf: 'Lectura {page} de {count}',
    previous: 'Lectura anterior',
    next: 'Lectura siguiente',
    thisWeek: 'Esta semana',
    chinese: '中文',
    english: 'English',
    both: 'Ambos',
    hideAll: 'Ocultar todo',
    showAll: 'Mostrar todo',
    hideHelp: 'Oculta el texto para memorizarlo y recitarlo. Toca un párrafo para mostrarlo u ocultarlo.',
    tapToReveal: 'Toca para mostrar',
    tapToHide: 'Toca para ocultar',
    machineTranslation:
      'En inglés, las palabras de Elena G. de White son de sus escritos originales, con sus páginas en inglés. Las citas bíblicas son de la Berean Standard Bible (BSB) y los títulos son una traducción automática del chino.',
    notFound: 'Traducción automática: aún no se ha encontrado su texto original.',
    source:
      'Versículos bíblicos y citas de Elena G. de White, recopilados por iglesias en China. El boletín de Brooklyn publica una lectura cada sábado.',
    allReadings: 'Las {count} lecturas',
    allReadingsLink: 'Todas las lecturas',
    close: 'Cerrar',
    openPdf: 'PDF original en chino',
    openEnglishPdf: 'PDF en inglés',
  },
} satisfies Record<SupportedLanguage, Record<string, string>>;

// The English marks book titles *like this*; they're shown in italics.
const EnglishText = ({ text, style }: { text: string; style: StyleProp<TextStyle> }) => (
  <Text variant="bodyLarge" style={style}>
    {text.split(/\*([^*]+)\*/).map((part, index) =>
      index % 2 ? (
        <Text key={index} style={styles.italic}>
          {part}
        </Text>
      ) : (
        part
      ),
    )}
  </Text>
);

export default function SabbathEncouragementScreen() {
  const { date, backTo } = useLocalSearchParams<{ date?: string; backTo?: string }>();
  const { language } = useContext(LanguageContext);
  const labels = allLabels[language] ?? allLabels.en;
  const theme = useAppTheme();
  const columnScale = useContentColumnScale();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const comingSabbath = useMemo(() => getComingSabbathDateKey(), []);
  const [sabbath, setSabbath] = useState(isSabbathEncouragementDateKey(date) ? date : comingSabbath);
  const [view, setView] = useState<SabbathEncouragementView>(getDefaultSabbathEncouragementView(language));
  // The paragraphs hidden for memorizing (#936): each one hides and shows
  // again with a tap, and one button hides or shows them all.
  const [hidden, setHidden] = useState<ReadonlySet<number>>(new Set());
  // The page starts below the floating header and the status bar, and scrolls under them.
  const headerHeight = useGlobalHeaderHeight();
  const safePadding = useContentSafePadding(20);
  const [listOpen, setListOpen] = useState(false);
  const comingPage = getSabbathEncouragementPageNumber(comingSabbath);

  const pageNumber = getSabbathEncouragementPageNumber(sabbath);
  const readingOf = labels.readingOf
    .replace('{page}', String(pageNumber))
    .replace('{count}', String(SABBATH_ENCOURAGEMENT_PAGE_COUNT));
  const page = getSabbathEncouragementPage(pageNumber);
  const [heading, ...paragraphs] = page.paragraphs;
  const sabbathDate = dateKeyToLocalDate(sabbath);
  const showChinese = view !== 'english';
  const showEnglish = view !== 'chinese';
  const colors = {
    muted: { color: theme.colors.onSurfaceVariant },
    text: { color: theme.colors.onSurface },
  };

  const goTo = (dateKey: string) => {
    setSabbath(dateKey);
    setHidden(new Set());
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const renderParagraph = (paragraph: SabbathEncouragementParagraph, index: number) => {
    const isHidden = hidden.has(index);
    const toggle = () => {
      const next = new Set(hidden);
      if (isHidden) next.delete(index);
      else next.add(index);
      setHidden(next);
    };
    if (isHidden) {
      return (
        <Pressable
          key={index}
          accessibilityRole="button"
          accessibilityLabel={labels.tapToReveal}
          accessibilityState={{ expanded: false }}
          onPress={toggle}
          style={({ pressed }) => [
            styles.hidden,
            { borderColor: theme.colors.outline, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Text variant="bodyLarge" style={colors.muted}>
            {labels.tapToReveal}
          </Text>
        </Pressable>
      );
    }
    return (
      <Pressable
        key={index}
        accessibilityRole="button"
        accessibilityState={{ expanded: true }}
        accessibilityHint={labels.tapToHide}
        onPress={toggle}
        style={({ pressed }) => [styles.paragraph, { opacity: pressed ? 0.7 : 1 }]}
      >
        {showChinese && (
          <Text variant="bodyLarge" style={colors.text}>
            {getChineseText(paragraph, language)}
          </Text>
        )}
        {showEnglish && (
          <EnglishText
            text={paragraph.english}
            style={view === 'both' ? colors.muted : colors.text}
          />
        )}
        {showEnglish && paragraph.englishSource === 'pending' && (
          <Text variant="bodySmall" style={[styles.italic, colors.muted]}>
            {labels.notFound}
          </Text>
        )}
      </Pressable>
    );
  };

  return (
    <>
      <Stack.Screen
        options={
          {
            title: labels.title,
            backTo,
            // Hide all / Show all, in the header's round button on the right.
            headerSearchButton: {
              label: hidden.size ? labels.showAll : labels.hideAll,
              icon: hidden.size ? 'eye-outline' : 'eye-off-outline',
              onPress: () => setHidden(hidden.size ? new Set() : new Set(paragraphs.map((_, index) => index))),
            },
          } as any
        }
      />
      <ScrollView ref={scrollRef} contentContainerStyle={[styles.scrollContent, { paddingTop: headerHeight + 8 }]}>
        <View style={[styles.content, contentColumnStyle(columnScale), safePadding]}>
          <Text variant="labelLarge" style={colors.muted}>
            {labels.forSabbath.replace(
              '{date}',
              formatAppDate(sabbathDate, language, {
                year: sabbathDate.getFullYear() !== new Date().getFullYear(),
              }),
            )}
          </Text>
          {/* The list of all readings opens from here, in a sheet. */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${readingOf}. ${labels.allReadingsLink}`}
            onPress={() => setListOpen(true)}
            style={({ pressed }) => [styles.readingLink, { opacity: pressed ? 0.7 : 1 }]}
          >
            <Text variant="labelLarge" style={{ color: theme.colors.primary }}>
              {readingOf} · {labels.allReadingsLink} ›
            </Text>
          </Pressable>
          <View accessibilityRole="header">
            {showChinese && (
              <Text variant="headlineSmall" style={[styles.heading, colors.text]}>
                {getChineseHeading(heading, language)}
              </Text>
            )}
            {showEnglish && (
              <Text
                variant={showChinese ? 'titleMedium' : 'headlineSmall'}
                style={[styles.heading, showChinese ? colors.muted : colors.text]}
              >
                {heading.english}
              </Text>
            )}
          </View>

          {/* As the Bible reader steps chapters: chevrons at the outer edges, with
              their names for screen readers, so no label can break mid-word and Next
              never moves; This week is a pill between them when it shows. */}
          <View style={styles.navRow}>
            <IconButton
              icon="chevron-left"
              mode="outlined"
              size={Math.round(26 * columnScale)}
              accessibilityLabel={labels.previous}
              onPress={() => goTo(addSabbathWeeks(sabbath, -1))}
            />
            <View style={styles.navMiddle}>
              {sabbath !== comingSabbath && (
                <Button compact mode="outlined" onPress={() => goTo(comingSabbath)} style={styles.thisWeek}>
                  {labels.thisWeek}
                </Button>
              )}
            </View>
            <IconButton
              icon="chevron-right"
              mode="outlined"
              size={Math.round(26 * columnScale)}
              accessibilityLabel={labels.next}
              onPress={() => goTo(addSabbathWeeks(sabbath, 1))}
            />
          </View>

          <View style={[styles.buttonRow, styles.centred]}>
            {(['chinese', 'english', 'both'] as const).map((option) => (
              <Button
                key={option}
                compact
                mode={view === option ? 'contained' : 'outlined'}
                accessibilityState={{ selected: view === option }}
                onPress={() => setView(option)}
              >
                {labels[option]}
              </Button>
            ))}
          </View>

          <Divider style={styles.divider} />

          {/* What the header's Hide all button is for. */}
          <Text variant="bodySmall" style={colors.muted}>
            {labels.hideHelp}
          </Text>
          {paragraphs.map(renderParagraph)}

          <Divider style={styles.divider} />
          {showEnglish && (
            <Text variant="bodyMedium" style={colors.muted}>
              {labels.machineTranslation}
            </Text>
          )}
          <Text variant="bodyMedium" style={colors.muted}>
            {labels.source}
          </Text>

          <Button mode="text" icon="format-list-bulleted" onPress={() => setListOpen(true)} style={styles.listLink}>
            {labels.allReadings.replace('{count}', String(SABBATH_ENCOURAGEMENT_PAGE_COUNT))}
          </Button>

          <Button icon="file-pdf-box" mode="text" onPress={() => void openURL(SOURCE_PDF_URL)}>
            {labels.openPdf}
          </Button>
          <Button icon="file-pdf-box" mode="text" onPress={() => void openURL(ENGLISH_PDF_URL)}>
            {labels.openEnglishPdf}
          </Button>
        </View>
        <TabBarSpacer />
      </ScrollView>
      <AppSheet
        testID="sabbath-encouragement-readings"
        visible={listOpen}
        onDismiss={() => setListOpen(false)}
        closeLabel={labels.close}
        title={labels.allReadings.replace('{count}', String(SABBATH_ENCOURAGEMENT_PAGE_COUNT))}
        headerVariant="titleLarge"
        height="large"
      >
        <PopupScrollView>
          {SABBATH_ENCOURAGEMENT_PAGES.map((item) => (
            <List.Item
              key={item.page}
              title={getSabbathEncouragementTitle(item, language)}
              titleNumberOfLines={0}
              description={item.page === comingPage ? labels.thisWeek : undefined}
              descriptionStyle={{ color: theme.colors.primary, fontWeight: '700' }}
              accessibilityState={{ selected: item.page === pageNumber }}
              style={item.page === pageNumber ? { backgroundColor: theme.colors.secondaryContainer } : undefined}
              onPress={() => {
                setListOpen(false);
                goTo(getSabbathDateKeyForPage(item.page, comingSabbath));
              }}
            />
          ))}
        </PopupScrollView>
      </AppSheet>
    </>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: 28,
  },
  content: {
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  heading: {
    fontWeight: 'bold',
  },
  buttonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  centred: {
    justifyContent: 'center',
  },
  readingLink: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
    minHeight: 44,
  },
  navRow: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  navMiddle: {
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  // The button pins itself to the start; This week sits in the middle.
  thisWeek: {
    alignSelf: 'center',
  },
  listLink: {
    alignSelf: 'flex-start',
  },
  divider: {
    marginVertical: 4,
  },
  paragraph: {
    gap: 6,
  },
  hidden: {
    alignItems: 'center',
    borderRadius: 12,
    borderStyle: 'dashed',
    borderWidth: 1,
    paddingHorizontal: 16,
    minHeight: 56,
    justifyContent: 'center',
    paddingVertical: 20,
  },
  italic: {
    fontStyle: 'italic',
  },
});
