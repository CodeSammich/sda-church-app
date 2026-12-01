import { ContactChurchCard } from '@/components/ContactChurchCard';
import { ImageBackground } from '@/components/ImageBackground';
import { NewcomerPathPicker } from '@/components/NewcomerPathPicker';
import {
  NewcomerTimeline,
  type NewcomerTimelineControl,
  type NewcomerTimelineStep,
} from '@/components/NewcomerTimeline';
import { WrappingButton as Button } from '@/components/WrappingButton';
import { scaleTypographyMetric } from '@/constants/AppPreferences';
import { TabBarSpacer } from '@/constants/BottomTabHeightContext';
import { CHURCH_BUILDING_IMAGE_URL, CHURCH_LEGAL_NAME } from '@/constants/ExternalLinks';
import { LanguageContext } from '@/constants/LanguageContext';
import { contentColumnStyle, contentColumnWithin } from '@/constants/Layout';
import { useTextSize } from '@/constants/TextSizeContext';
import { useAppTheme } from '@/constants/Themes';
import { useContentColumnScale } from '@/hooks/useContentColumnScale';
import { useGlobalHeaderHeight } from '@/hooks/useGlobalHeaderHeight';
import { useHeroHeaderTitle } from '@/hooks/useHeroHeaderTitle';
import {
  chooseNewcomerPath,
  clearNewcomerSteps,
  countVisitedSteps,
  EMPTY_NEWCOMER_PROGRESS,
  loadNewcomerProgress,
  markNewcomerStepVisited,
  NEWCOMER_PATHS,
  type NewcomerPathId,
  type NewcomerProgress,
  type NewcomerStepId,
  peekNewcomerProgress,
  takeUnseenNewcomerSteps,
} from '@/services/NewcomerPath';
import { getScreenshotState } from '@/services/ScreenshotRoute';
import { useDocumentStyles } from '@/styles/DocumentStyles';
import { useNavigationStyles } from '@/styles/NavigationStyles';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Text as PaperText } from 'react-native-paper';

type StepCopy = Readonly<{ title: string; description: string }>;

// The page's words. Everything but the six pages' titles, which their cards
// had, is new in #823 and goes to the pastor before release (#825). In a path's
// or a step's name of over four Chinese characters, a zero-width space (\u200b)
// marks where a line may break, since Chinese has no spaces between its words.
// Without one the whole name counts as a single word, too wide to grow.
export const DISCOVER_LABELS = {
  en: {
    title: 'New Member & Visitor',
    churchName: CHURCH_LEGAL_NAME,
    intro: 'Welcome! Start with the path that fits you.',
    paths: { visiting: "I'm visiting", 'new-here': "I'm new here" },
    pathTitles: { visiting: 'Plan your visit', 'new-here': 'Get to know us' },
    steps: {
      'first-visit': { title: 'Your first visit', description: 'Where and when we meet, and what to expect' },
      sabbath: { title: 'The Sabbath and our name', description: 'Why Saturday, and what Seventh-day Adventist means' },
      team: { title: 'Meet Our Team', description: 'Our pastor and the people who serve' },
      fellowship: { title: 'Fellowship', description: 'Groups and gatherings through the week' },
      bible: { title: 'Holy Bible', description: 'Read and listen in your language' },
      'about-sda': { title: 'About Denomination', description: 'What Seventh-day Adventists believe' },
      joining: { title: 'Joining the Church', description: 'Baptism and becoming a member' },
      locations: { title: 'Locations & History', description: 'Our churches and how they began' },
    } satisfies Record<NewcomerStepId, StepCopy>,
    count: (visited: number, total: number) => (visited ? `${visited} of ${total} visited` : `${total} steps`),
    stepOf: (step: number, total: number) => `Step ${step} of ${total}`,
    visited: 'visited',
    notVisited: 'not yet visited',
    next: 'Next',
    startHere: 'Start here',
    startAgain: 'Start again',
  },
  zh: {
    title: '新會友／訪客',
    churchName: '紐約華人基督復臨安息日會',
    intro: '歡迎！請從適合你的路線開始。',
    paths: { visiting: '我是訪客', 'new-here': '我是\u200b新會友' },
    pathTitles: { visiting: '計劃你的到訪', 'new-here': '認識我們' },
    steps: {
      'first-visit': { title: '首次到訪', description: '聚會地點和時間，以及當天的情況' },
      sabbath: { title: '安息日\u200b與我們的\u200b名字', description: '為何是星期六，以及「基督復臨安息日會」的意思' },
      team: { title: '認識\u200b我們的\u200b團隊', description: '我們的牧師和事奉的同工' },
      fellowship: { title: '團契', description: '每週的小組和聚會' },
      bible: { title: '聖經', description: '用你的語言閱讀和聆聽' },
      'about-sda': { title: '關於教派', description: '基督復臨安息日會的信仰' },
      joining: { title: '加入教會', description: '浸禮與成為會友' },
      locations: { title: '地點\u200b與歷史', description: '我們的教會和它們的開始' },
    } satisfies Record<NewcomerStepId, StepCopy>,
    count: (visited: number, total: number) => (visited ? `已看 ${visited}／${total}` : `共 ${total} 步`),
    stepOf: (step: number, total: number) => `第 ${step} 步，共 ${total} 步`,
    visited: '已看過',
    notVisited: '尚未看過',
    next: '下一步',
    startHere: '從這裡開始',
    startAgain: '重新開始',
  },
  'zh-cn': {
    title: '新会友／访客',
    churchName: '纽约华人基督复临安息日会',
    intro: '欢迎！请从适合你的路线开始。',
    paths: { visiting: '我是访客', 'new-here': '我是\u200b新会友' },
    pathTitles: { visiting: '计划你的到访', 'new-here': '认识我们' },
    steps: {
      'first-visit': { title: '首次到访', description: '聚会地点和时间，以及当天的情况' },
      sabbath: { title: '安息日\u200b与我们的\u200b名字', description: '为何是星期六，以及「基督复临安息日会」的意思' },
      team: { title: '认识\u200b我们的\u200b团队', description: '我们的牧师和事奉的同工' },
      fellowship: { title: '团契', description: '每周的小组和聚会' },
      bible: { title: '圣经', description: '用你的语言阅读和聆听' },
      'about-sda': { title: '关于教派', description: '基督复临安息日会的信仰' },
      joining: { title: '加入教会', description: '浸礼与成为会友' },
      locations: { title: '地点\u200b与历史', description: '我们的教会和它们的开始' },
    } satisfies Record<NewcomerStepId, StepCopy>,
    count: (visited: number, total: number) => (visited ? `已看 ${visited}／${total}` : `共 ${total} 步`),
    stepOf: (step: number, total: number) => `第 ${step} 步，共 ${total} 步`,
    visited: '已看过',
    notVisited: '尚未看过',
    next: '下一步',
    startHere: '从这里开始',
    startAgain: '重新开始',
  },
  es: {
    title: 'Nuevo miembro & Visitante',
    churchName: 'Iglesia Adventista del Séptimo Día China de Nueva York',
    intro: '¡Bienvenido! Empieza por el camino que mejor te quede.',
    paths: { visiting: 'Estoy de visita', 'new-here': 'Soy nuevo aquí' },
    pathTitles: { visiting: 'Planea tu visita', 'new-here': 'Conócenos' },
    steps: {
      'first-visit': { title: 'Tu primera visita', description: 'Dónde y cuándo nos reunimos, y qué esperar' },
      sabbath: { title: 'El sábado y nuestro nombre', description: 'Por qué el sábado, y qué significa adventista del séptimo día' },
      team: { title: 'Conoce a nuestro equipo', description: 'Nuestro pastor y quienes sirven' },
      fellowship: { title: 'Compañerismo', description: 'Grupos y reuniones durante la semana' },
      bible: { title: 'Santa Biblia', description: 'Lee y escucha en tu idioma' },
      'about-sda': { title: 'Sobre la Denominación', description: 'Lo que creen los adventistas del séptimo día' },
      joining: { title: 'Unirse a la Iglesia', description: 'El bautismo y hacerse miembro' },
      locations: { title: 'Ubicaciones e Historia', description: 'Nuestras iglesias y cómo comenzaron' },
    } satisfies Record<NewcomerStepId, StepCopy>,
    count: (visited: number, total: number) => (visited ? `${visited} de ${total} vistos` : `${total} pasos`),
    stepOf: (step: number, total: number) => `Paso ${step} de ${total}`,
    visited: 'visto',
    notVisited: 'aún no visto',
    next: 'Siguiente',
    startHere: 'Empieza aquí',
    startAgain: 'Empezar de nuevo',
  },
};

// Where each step goes. Its page's back arrow returns here.
const STEP_ROUTES: Record<NewcomerStepId, string> = {
  'first-visit': '/home/first-visit',
  sabbath: '/home/sabbath-and-name',
  team: '/home/team',
  fellowship: '/home/fellowship',
  bible: '/bible',
  'about-sda': '/home/about-sda',
  joining: '/home/baptism',
  locations: '/home/about-my-church',
};

const PATH_ICONS = { visiting: 'hand-wave', 'new-here': 'account-heart-outline' } as const;

/**
 * A key-screens build's `state=visited`: the new member's path with its first
 * two steps opened, so a shot shows the check marks, the filled line, the
 * count and the Next chip (#828). Never saved, and never outside a
 * key-screens build.
 */
const SCREENSHOT_PROGRESS: NewcomerProgress = { path: 'new-here', visited: ['fellowship', 'bible'] };

/**
 * New Member & Visitor (#823): two short paths, I'm visiting and I'm new here,
 * each a few steps joined by a line that fills as each is opened, then
 * Contact the church. Progress stays on the phone (services/NewcomerPath.ts),
 * nothing is locked, and nothing nags. See docs/UI_UX.md.
 */
export default function DiscoverScreen() {
  const { language } = useContext(LanguageContext);
  const theme = useAppTheme();
  const { textScale } = useTextSize();
  const columnScale = useContentColumnScale();
  const DocumentStyles = useDocumentStyles();
  const NavigationStyles = useNavigationStyles();
  const headerHeight = useGlobalHeaderHeight();
  const { showHeaderTitle, handleHeroScroll } = useHeroHeaderTitle();
  const { state: paramState, section: paramSection } = useLocalSearchParams();
  const screenshotState = getScreenshotState(paramState, ['visited'] as const);
  // A key-screens build's section=steps scrolls to the path's title, so a
  // shot at the largest text shows its steps (#828). Android ignores a scroll
  // while the page slides in, so it's tried again once the page has settled,
  // as the bulletin does.
  const screenshotSection = getScreenshotState(paramSection, ['steps'] as const);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const stepsRef = useRef<ComponentRef<typeof View>>(null);
  const scrollToScreenshotSection = () => {
    const content = scrollRef.current?.getInnerViewRef();
    if (!screenshotSection || !content || !stepsRef.current) return;
    stepsRef.current.measureLayout(
      content,
      (_left, top) => {
        const scroll = () => scrollRef.current?.scrollTo({ y: Math.max(0, top - headerHeight - 12), animated: false });
        scroll();
        setTimeout(scroll, 500);
      },
      () => undefined,
    );
  };
  const styles = useMemo(() => createStyles(textScale), [textScale]);
  const labels = DISCOVER_LABELS[language as keyof typeof DISCOVER_LABELS] || DISCOVER_LABELS.en;

  const [progress, setProgress] = useState<NewcomerProgress>(
    () => (screenshotState ? SCREENSHOT_PROGRESS : (peekNewcomerProgress() ?? EMPTY_NEWCOMER_PROGRESS)),
  );
  const [celebrate, setCelebrate] = useState<NewcomerStepId[]>([]);
  const timeline = useRef<NewcomerTimelineControl | null>(null);

  // Each time the page shows, as when the reader comes back from a step: the
  // saved progress, and the steps opened since, to mark with a short movement.
  useFocusEffect(
    useCallback(() => {
      if (screenshotState) return;
      let live = true;
      loadNewcomerProgress().then((saved) => {
        if (!live) return;
        setCelebrate(takeUnseenNewcomerSteps());
        setProgress(saved);
      });
      return () => {
        live = false;
      };
    }, [screenshotState]),
  );

  const path = progress.path;
  const stepIds = NEWCOMER_PATHS[path];
  const visitedCount = countVisitedSteps(path, progress.visited);
  const complete = visitedCount === stepIds.length;

  const openStep = useCallback((step: NewcomerStepId) => {
    markNewcomerStepVisited(step);
    router.push({ pathname: STEP_ROUTES[step], params: { backTo: '/home/discover' } } as any);
  }, []);

  const steps: NewcomerTimelineStep[] = useMemo(
    () =>
      stepIds.map((id) => ({
        id,
        title: labels.steps[id].title,
        description: labels.steps[id].description,
        onPress: () => openStep(id),
      })),
    [labels, openStep, stepIds],
  );

  const choosePath = (next: NewcomerPathId) => {
    timeline.current?.finish();
    setCelebrate([]);
    setProgress((current) => ({ ...current, path: next }));
    if (!screenshotState) chooseNewcomerPath(next);
  };

  const startAgain = () => {
    setCelebrate([]);
    setProgress((current) => ({ ...current, visited: [] }));
    if (!screenshotState) clearNewcomerSteps();
  };

  return (
    <>
      <Stack.Screen options={{ title: labels.title, showTitleChip: showHeaderTitle } as any} />
      <ScrollView
        ref={scrollRef}
        style={DocumentStyles.container}
        onScroll={handleHeroScroll}
        onScrollBeginDrag={() => timeline.current?.finish()}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingTop: 0 }}
      >
        {/* The church's name above the page's title, in its picture (#817). */}
        <ImageBackground
          source={{ uri: CHURCH_BUILDING_IMAGE_URL }}
          style={[NavigationStyles.heroHeader, { paddingTop: headerHeight + 6, paddingBottom: 24 }]}
          resizeMode="cover"
        >
          <LinearGradient colors={theme.gradients.heroOverlay} style={StyleSheet.absoluteFill} />
          <Text
            style={[
              styles.churchName,
              contentColumnWithin(20, columnScale),
              { color: theme.dark ? theme.colors.onSurface : theme.colors.onSecondary },
            ]}
          >
            {labels.churchName}
          </Text>
          <PaperText
            variant="headlineSmall"
            style={[
              NavigationStyles.heroTitle,
              { color: theme.dark ? theme.colors.onSurface : theme.colors.onSecondary },
            ]}
          >
            {labels.title}
          </PaperText>
        </ImageBackground>

        <View style={[styles.body, contentColumnStyle(columnScale)]}>
          <Text style={[styles.intro, { color: theme.colors.onBackground }]}>{labels.intro}</Text>
          <NewcomerPathPicker
            label={labels.intro}
            choices={(['visiting', 'new-here'] as const).map((id) => ({
              id,
              label: labels.paths[id],
              icon: PATH_ICONS[id],
            }))}
            selected={path}
            onSelect={choosePath}
          />

          <View ref={stepsRef} onLayout={scrollToScreenshotSection} style={styles.pathHeading}>
            <Text accessibilityRole="header" style={[styles.pathTitle, { color: theme.colors.onBackground }]}>
              {labels.pathTitles[path]}
            </Text>
            <Text testID="newcomer-count" style={[styles.count, { color: theme.colors.onSurfaceVariant }]}>
              {labels.count(visitedCount, stepIds.length)}
            </Text>
          </View>

          <NewcomerTimeline
            controlRef={timeline}
            steps={steps}
            visited={progress.visited}
            celebrate={celebrate}
            labels={labels}
          />

          <ContactChurchCard closing={complete} />

          {progress.visited.length ? (
            <Button
              mode="text"
              icon="restart"
              onPress={startAgain}
              style={styles.startAgain}
              textColor={theme.colors.primary}
            >
              {labels.startAgain}
            </Button>
          ) : null}
        </View>
        <TabBarSpacer />
      </ScrollView>
    </>
  );
}

const createStyles = (textScale: Parameters<typeof scaleTypographyMetric>[1]) =>
  StyleSheet.create({
    churchName: {
      fontSize: scaleTypographyMetric(13, textScale),
      fontWeight: '600',
      letterSpacing: 0.3,
      lineHeight: scaleTypographyMetric(18, textScale),
      marginBottom: 4,
      textAlign: 'left',
      textShadowColor: 'rgba(0,0,0,0.6)',
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
    },
    body: {
      paddingHorizontal: 16,
      paddingTop: 20,
      paddingBottom: 8,
    },
    intro: {
      fontSize: scaleTypographyMetric(16, textScale),
      lineHeight: scaleTypographyMetric(22, textScale),
      marginBottom: 12,
    },
    pathHeading: {
      marginBottom: 14,
      marginTop: 24,
    },
    pathTitle: {
      fontSize: scaleTypographyMetric(20, textScale),
      fontWeight: '700',
      lineHeight: scaleTypographyMetric(28, textScale),
    },
    count: {
      fontSize: scaleTypographyMetric(15, textScale),
      lineHeight: scaleTypographyMetric(21, textScale),
      marginTop: 2,
    },
    startAgain: {
      alignSelf: 'center',
      marginTop: 12,
    },
  });
