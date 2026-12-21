import { SwitchRow } from '@/components/SwitchRow';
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
import { Stack, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useContext, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import { Divider, List, Text } from 'react-native-paper';

// The Chinese PDF the readings come from, which the Library opened before
// it had this reader.
const SOURCE_PDF_URL = 'https://app.nyccsda.org/library/sabbath_encouragement.pdf';

const allLabels = {
  en: {
    title: 'Sabbath Encouragement',
    forSabbath: 'For the Sabbath of {date}',
    readingOf: 'Reading {page} of {count}',
    previous: 'Previous',
    next: 'Next',
    thisWeek: 'This week',
    chinese: '中文',
    english: 'English',
    both: 'Both',
    practice: 'Practice',
    practiceHelp: 'Hides each paragraph. Recite it, then tap to check.',
    tapToReveal: 'Tap to reveal',
    machineTranslation:
      'In English, Ellen G. White’s words are from her original writings, with their English pages. Bible quotations are from the Berean Standard Bible (BSB), and the headings are machine translated from the Chinese.',
    notFound: 'Machine translation: her original wording hasn’t been found yet.',
    source:
      'Bible verses and Ellen G. White quotations, compiled by churches in China. The Brooklyn bulletin prints one reading each Sabbath.',
    allReadings: 'All {count} readings',
    openPdf: 'Original Chinese PDF',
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
    practice: '背誦練習',
    practiceHelp: '隱藏每一段。先背誦，再點一下核對。',
    tapToReveal: '點一下顯示',
    machineTranslation:
      '英文版中，懷愛倫的話取自她的英文原著，並註明英文版頁碼；聖經經文取自 Berean Standard Bible (BSB)，標題由中文機器翻譯。',
    notFound: '機器翻譯：尚未找到她的英文原文。',
    source: '聖經經文與懷愛倫著作摘錄，由中國教會編輯。布魯克林週報每個安息日刊登一篇。',
    allReadings: '全部 {count} 篇',
    openPdf: '原版中文 PDF',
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
    practice: '背诵练习',
    practiceHelp: '隐藏每一段。先背诵，再点一下核对。',
    tapToReveal: '点一下显示',
    machineTranslation:
      '英文版中，怀爱伦的话取自她的英文原著，并注明英文版页码；圣经经文取自 Berean Standard Bible (BSB)，标题由中文机器翻译。',
    notFound: '机器翻译：尚未找到她的英文原文。',
    source: '圣经经文与怀爱伦著作摘录，由中国教会编辑。布鲁克林周报每个安息日刊登一篇。',
    allReadings: '全部 {count} 篇',
    openPdf: '原版中文 PDF',
  },
  es: {
    title: 'Ánimo sabático',
    forSabbath: 'Para el sábado {date}',
    readingOf: 'Lectura {page} de {count}',
    previous: 'Anterior',
    next: 'Siguiente',
    thisWeek: 'Esta semana',
    chinese: '中文',
    english: 'English',
    both: 'Ambos',
    practice: 'Practicar',
    practiceHelp: 'Oculta cada párrafo. Recítalo y toca para comprobar.',
    tapToReveal: 'Toca para mostrar',
    machineTranslation:
      'En inglés, las palabras de Elena G. de White son de sus escritos originales, con sus páginas en inglés. Las citas bíblicas son de la Berean Standard Bible (BSB) y los títulos son una traducción automática del chino.',
    notFound: 'Traducción automática: aún no se ha encontrado su texto original.',
    source:
      'Versículos bíblicos y citas de Elena G. de White, recopilados por iglesias en China. El boletín de Brooklyn publica una lectura cada sábado.',
    allReadings: 'Las {count} lecturas',
    openPdf: 'PDF original en chino',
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
  const [practice, setPractice] = useState(false);
  const [revealed, setRevealed] = useState<ReadonlySet<number>>(new Set());
  const [listExpanded, setListExpanded] = useState(false);

  const pageNumber = getSabbathEncouragementPageNumber(sabbath);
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
    setRevealed(new Set());
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const renderParagraph = (paragraph: SabbathEncouragementParagraph, index: number) => {
    if (practice && !revealed.has(index)) {
      return (
        <Pressable
          key={index}
          accessibilityRole="button"
          accessibilityLabel={labels.tapToReveal}
          onPress={() => setRevealed(new Set(revealed).add(index))}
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
      <View key={index} style={styles.paragraph}>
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
      </View>
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: labels.title, backTo } as any} />
      <ScrollView ref={scrollRef} contentContainerStyle={styles.scrollContent}>
        <View style={[styles.content, contentColumnStyle(columnScale)]}>
          <Text variant="labelLarge" style={colors.muted}>
            {labels.forSabbath.replace(
              '{date}',
              formatAppDate(sabbathDate, language, {
                year: sabbathDate.getFullYear() !== new Date().getFullYear(),
              }),
            )}
          </Text>
          <Text variant="labelLarge" style={colors.muted}>
            {labels.readingOf
              .replace('{page}', String(pageNumber))
              .replace('{count}', String(SABBATH_ENCOURAGEMENT_PAGE_COUNT))}
          </Text>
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

          <View style={styles.buttonRow}>
            <Button
              compact
              icon="chevron-left"
              mode="outlined"
              onPress={() => goTo(addSabbathWeeks(sabbath, -1))}
            >
              {labels.previous}
            </Button>
            {sabbath !== comingSabbath && (
              <Button compact mode="outlined" onPress={() => goTo(comingSabbath)}>
                {labels.thisWeek}
              </Button>
            )}
            <Button
              compact
              icon="chevron-right"
              mode="outlined"
              onPress={() => goTo(addSabbathWeeks(sabbath, 1))}
            >
              {labels.next}
            </Button>
          </View>

          <View style={styles.buttonRow}>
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

          <SwitchRow
            label={labels.practice}
            description={labels.practiceHelp}
            value={practice}
            onValueChange={(enabled) => {
              setPractice(enabled);
              setRevealed(new Set());
            }}
            style={styles.practice}
          />
          <Divider style={styles.divider} />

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

          <List.Accordion
            title={labels.allReadings.replace('{count}', String(SABBATH_ENCOURAGEMENT_PAGE_COUNT))}
            titleNumberOfLines={0}
            expanded={listExpanded}
            onPress={() => setListExpanded(!listExpanded)}
            style={styles.accordion}
          >
            {SABBATH_ENCOURAGEMENT_PAGES.map((item) => (
              <List.Item
                key={item.page}
                title={getSabbathEncouragementTitle(item, language)}
                titleNumberOfLines={0}
                accessibilityState={{ selected: item.page === pageNumber }}
                style={item.page === pageNumber ? { backgroundColor: theme.colors.secondaryContainer } : undefined}
                onPress={() => goTo(getSabbathDateKeyForPage(item.page, comingSabbath))}
              />
            ))}
          </List.Accordion>

          <Button icon="file-pdf-box" mode="text" onPress={() => void openURL(SOURCE_PDF_URL)}>
            {labels.openPdf}
          </Button>
        </View>
        <TabBarSpacer />
      </ScrollView>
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
  practice: {
    marginTop: 4,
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
    paddingVertical: 20,
  },
  accordion: {
    paddingHorizontal: 0,
  },
  italic: {
    fontStyle: 'italic',
  },
});
