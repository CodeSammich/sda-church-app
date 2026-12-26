import { AppIcon, type MaterialCommunityIconName } from '@/components/AppIcon';
import { ContactChurchCard } from '@/components/ContactChurchCard';
import { useWordFit } from '@/components/WidestWord';
import { WrappingButton as Button } from '@/components/WrappingButton';
import { scaleTypographyMetric } from '@/constants/AppPreferences';
import { TabBarSpacer } from '@/constants/BottomTabHeightContext';
import {
  CHURCH_LOCATIONS,
  CHURCH_TRANSIT,
  findSabbathEvent,
  formatClockSpan,
  formatClockTime,
  getLocationNames,
  SABBATH_SCHEDULES,
  THURSDAY_GATHERING,
} from '@/constants/ChurchData';
import { openInMaps } from '@/constants/ExternalLinks';
import { LanguageContext } from '@/constants/LanguageContext';
import { contentColumnStyle } from '@/constants/Layout';
import { useTextSize } from '@/constants/TextSizeContext';
import { useAppTheme } from '@/constants/Themes';
import { useContentColumnScale } from '@/hooks/useContentColumnScale';
import { useContentSafePadding } from '@/hooks/useContentSafePadding';
import { useGlobalHeaderHeight } from '@/hooks/useGlobalHeaderHeight';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useContext, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

type Expect = Readonly<{ icon: MaterialCommunityIconName; title: string; strong?: string; body: string }>;

// Every line here is new in #823 and goes to the pastor before release
// (#825). The facts are the church's own answers (2026-11-27); the times come
// from SABBATH_SCHEDULES, and the stations and buses from the MTA.
export const FIRST_VISIT_LABELS = {
  en: {
    title: 'Your first visit',
    lead: "You're welcome any Sabbath. Plan to stay the whole morning: songs, Sabbath School, the worship service, and lunch together.",
    whereTitle: 'Where and when',
    saturdaysFrom: (time: string) => `Saturdays from ${time}`,
    worshipAt: (time: string) => `Worship and sermon at ${time}`,
    thursdays: (span: string) => `Thursdays, ${span}`,
    language: [
      'In Mandarin and English: the speaker uses one, and the other is interpreted.',
      'Mostly in Mandarin. When the speaker speaks English, an interpreter may be there.',
      null,
    ],
    getDirections: 'Get Directions',
    subway: 'Subway',
    bus: 'Bus',
    train: 'Train',
    parking: 'Parking',
    parkingText: ['A small lot for 5 cars, and street parking: some free, some 2-hour metered.', 'Street parking.', null],
    flushingMeals: "Dinner is free. Please contact us first, in person, by phone or by email, and we'll add you.",
    fullSchedule: 'Full Saturday schedule',
    expectTitle: 'What to expect',
    expect: (youthTime: string): Expect[] => [
      {
        icon: 'tshirt-crew-outline',
        title: 'What to wear',
        body: 'Come as you are. Dress up if you like, but no one minds at all: God looks at the heart.',
      },
      { icon: 'door-open', title: 'Arriving', body: 'Come in through the main door. Greeters there will welcome you.' },
      {
        icon: 'translate',
        title: 'Language',
        body: "Interpretation is spoken from the front. There's no Cantonese service, though many members speak Cantonese.",
      },
      {
        icon: 'forum-outline',
        title: 'Sabbath School',
        body: 'Classes in English and in Mandarin, and a class for children and young adults.',
      },
      {
        icon: 'human-child',
        title: 'Children',
        body: `Children are welcome. At Elmhurst, Youth Ministry (ages 8–18) meets at ${youthTime}.`,
      },
      {
        icon: 'silverware-fork-knife',
        title: 'Lunch: newcomers eat first',
        strong: 'Please line up at the front: newcomers are served first.',
        body: "Lunch is a free potluck, and you're our guest. If you'd like only vegetarian food, just ask.",
      },
      {
        icon: 'hand-heart-outline',
        title: 'Offering',
        body: "Giving is entirely your choice. Guests aren't expected to give; we're simply glad you came.",
      },
    ],
  },
  zh: {
    title: '首次到訪',
    lead: '歡迎你在任何一個安息日來。請預留整個上午：詩歌、安息日學、崇拜聚會，然後一起吃午餐。',
    whereTitle: '地點與時間',
    saturdaysFrom: (time: string) => `每週六 ${time}開始`,
    worshipAt: (time: string) => `崇拜聚會與證道：${time}`,
    thursdays: (span: string) => `每週四 ${span}`,
    language: ['國語和英語：講員用其中一種，另一種有傳譯。', '以國語為主。講員說英語時，或會有傳譯。', null],
    getDirections: '獲取路線',
    subway: '地鐵',
    bus: '巴士',
    train: '火車',
    parking: '停車',
    parkingText: ['小停車場可停 5 輛車，另有路邊停車：部分免費，部分為 2 小時計時收費。', '路邊停車。', null],
    flushingMeals: '晚餐免費。請先聯絡我們（當面、致電或電郵），我們會為你登記。',
    fullSchedule: '完整的星期六時間表',
    expectTitle: '當天情況',
    expect: (youthTime: string): Expect[] => [
      { icon: 'tshirt-crew-outline', title: '衣著', body: '隨意就好。想穿得正式也可以，但沒有人會介意：上帝看的是內心。' },
      { icon: 'door-open', title: '到達', body: '請從正門進來，接待同工會在那裡歡迎你。' },
      { icon: 'translate', title: '語言', body: '傳譯在台前進行。目前沒有粵語聚會，但許多會友都會說粵語。' },
      { icon: 'forum-outline', title: '安息日學', body: '設有英語班和國語班，另有兒童及青年班。' },
      { icon: 'human-child', title: '兒童', body: `歡迎兒童參加。在艾姆赫斯特，青年事工（8–18 歲）${youthTime}開始。` },
      {
        icon: 'silverware-fork-knife',
        title: '午餐：新朋友先用',
        strong: '請到隊伍最前面排隊：新朋友優先取餐。',
        body: '午餐是免費的百樂餐，你是我們的客人。如果你只想吃素，請告訴我們。',
      },
      { icon: 'hand-heart-outline', title: '奉獻', body: '奉獻完全自願。我們不期望訪客奉獻，很高興你來。' },
    ],
  },
  'zh-cn': {
    title: '首次到访',
    lead: '欢迎你在任何一个安息日来。请预留整个上午：诗歌、安息日学、崇拜聚会，然后一起吃午餐。',
    whereTitle: '地点与时间',
    saturdaysFrom: (time: string) => `每周六 ${time}开始`,
    worshipAt: (time: string) => `崇拜聚会与证道：${time}`,
    thursdays: (span: string) => `每周四 ${span}`,
    language: ['普通话和英语：讲员用其中一种，另一种有传译。', '以普通话为主。讲员说英语时，或会有传译。', null],
    getDirections: '获取路线',
    subway: '地铁',
    bus: '巴士',
    train: '火车',
    parking: '停车',
    parkingText: ['小停车场可停 5 辆车，另有路边停车：部分免费，部分为 2 小时计时收费。', '路边停车。', null],
    flushingMeals: '晚餐免费。请先联络我们（当面、致电或电邮），我们会为你登记。',
    fullSchedule: '完整的星期六时间表',
    expectTitle: '当天情况',
    expect: (youthTime: string): Expect[] => [
      { icon: 'tshirt-crew-outline', title: '衣着', body: '随意就好。想穿得正式也可以，但没有人会介意：上帝看的是内心。' },
      { icon: 'door-open', title: '到达', body: '请从正门进来，接待同工会在那里欢迎你。' },
      { icon: 'translate', title: '语言', body: '传译在台前进行。目前没有粤语聚会，但许多会友都会说粤语。' },
      { icon: 'forum-outline', title: '安息日学', body: '设有英语班和普通话班，另有儿童及青年班。' },
      { icon: 'human-child', title: '儿童', body: `欢迎儿童参加。在艾姆赫斯特，青年事工（8–18 岁）${youthTime}开始。` },
      {
        icon: 'silverware-fork-knife',
        title: '午餐：新朋友先用',
        strong: '请到队伍最前面排队：新朋友优先取餐。',
        body: '午餐是免费的百乐餐，你是我们的客人。如果你只想吃素，请告诉我们。',
      },
      { icon: 'hand-heart-outline', title: '奉献', body: '奉献完全自愿。我们不期望访客奉献，很高兴你来。' },
    ],
  },
  es: {
    title: 'Tu primera visita',
    lead: 'Eres bienvenido cualquier sábado. Ven a pasar toda la mañana: cantos, Escuela Sabática, el culto y el almuerzo juntos.',
    whereTitle: 'Dónde y cuándo',
    saturdaysFrom: (time: string) => `Sábados desde las ${time}`,
    worshipAt: (time: string) => `Culto y sermón a las ${time}`,
    thursdays: (span: string) => `Jueves, ${span}`,
    language: [
      'En mandarín e inglés: el predicador usa uno, y el otro se interpreta.',
      'Mayormente en mandarín. Cuando el predicador habla inglés, puede haber un intérprete.',
      null,
    ],
    getDirections: 'Obtener Direcciones',
    subway: 'Metro',
    bus: 'Autobús',
    train: 'Tren',
    parking: 'Estacionamiento',
    parkingText: [
      'Un estacionamiento pequeño para 5 autos, y estacionamiento en la calle: parte gratis, parte con parquímetro de 2 horas.',
      'Estacionamiento en la calle.',
      null,
    ],
    flushingMeals: 'La cena es gratis. Por favor, contáctanos antes, en persona, por teléfono o por correo, y te anotaremos.',
    fullSchedule: 'Horario completo del sábado',
    expectTitle: 'Qué esperar',
    expect: (youthTime: string): Expect[] => [
      {
        icon: 'tshirt-crew-outline',
        title: 'Qué ponerte',
        body: 'Ven como eres. Si quieres vestirte formal, adelante, pero a nadie le importa: Dios mira el corazón.',
      },
      { icon: 'door-open', title: 'Al llegar', body: 'Entra por la puerta principal. Allí te recibirán con gusto.' },
      {
        icon: 'translate',
        title: 'Idioma',
        body: 'La interpretación se hace desde el frente. No hay culto en cantonés, aunque muchos miembros lo hablan.',
      },
      { icon: 'forum-outline', title: 'Escuela Sabática', body: 'Clases en inglés y en mandarín, y una clase para niños y jóvenes.' },
      {
        icon: 'human-child',
        title: 'Niños',
        // No period of its own: a Spanish time ends with one, as in a. m.
        body: `Los niños son bienvenidos. En Elmhurst, el Ministerio Juvenil (de 8 a 18 años) se reúne a las ${youthTime}`,
      },
      {
        icon: 'silverware-fork-knife',
        title: 'Almuerzo: los nuevos primero',
        strong: 'Ponte al frente de la fila: los recién llegados se sirven primero.',
        body: 'El almuerzo es una comida compartida gratis, y eres nuestro invitado. Si prefieres solo comida vegetariana, solo pídelo.',
      },
      {
        icon: 'hand-heart-outline',
        title: 'Ofrenda',
        body: 'Dar es totalmente tu decisión. No esperamos que los visitantes den; simplemente nos alegra que hayas venido.',
      },
    ],
  },
};

const CARD_PADDING = 16;
const LINE_FONT_SIZE = 15;
const LINE_LINE_HEIGHT = 21;
const LINE_ICON_SIZE = 20;
const LINE_ICON_GAP = 10;
// Only a word this long could be wider than its line. Chinese may break
// between any two characters of a sentence, so it has none.
const LONG_WORD = /[^\s\p{Script=Han}]{10,}/gu;

// Which Saturday schedule each of CHURCH_LOCATIONS keeps; Flushing meets on Thursdays.
const SCHEDULE_OF = ['elmhurst', 'brooklyn', null] as const;

/**
 * Your first visit (#815, #823): the visitor path's first step. Where and
 * when each place meets, with Get Directions, which opens Google Maps (the
 * address and times #808 put at the top of New Member & Visitor now live
 * here), how to get there, and what to expect, then Contact the church. The
 * address is in English in every language, as maps and drivers need it, and
 * can be selected to copy.
 */
export default function FirstVisitScreen() {
  const { language } = useContext(LanguageContext);
  const { backTo } = useLocalSearchParams();
  const theme = useAppTheme();
  const { textScale } = useTextSize();
  const columnScale = useContentColumnScale();
  const headerHeight = useGlobalHeaderHeight();
  const safePadding = useContentSafePadding(16);
  const labels = FIRST_VISIT_LABELS[language as keyof typeof FIRST_VISIT_LABELS] || FIRST_VISIT_LABELS.en;
  const names = getLocationNames(language);
  const clock = (time: string) => formatClockTime(time, language);
  const youth = findSabbathEvent('elmhurst', 'youth');

  // The cards' lines keep the reader's size until their widest word would
  // break, as Spanish's "Estacionamiento:" would at Android's largest font.
  // Then they shrink together, just enough to keep it whole (useWordFit). The
  // labels are bold, so they're measured apart from the rest.
  const [cardWidth, setCardWidth] = useState(0);
  const boldWords = useMemo(
    () => [labels.subway, labels.bus, labels.train, labels.parking].map((label) => `${label}:`),
    [labels],
  );
  const plainWords = useMemo(
    () => [...new Set([...labels.language, ...labels.parkingText, labels.flushingMeals].join(' ').match(LONG_WORD))],
    [labels],
  );
  const lineText = {
    fontSize: scaleTypographyMetric(LINE_FONT_SIZE, textScale),
    lineHeight: scaleTypographyMetric(LINE_LINE_HEIGHT, textScale),
  };
  const lineRoom =
    cardWidth -
    2 * (CARD_PADDING + StyleSheet.hairlineWidth) -
    scaleTypographyMetric(LINE_ICON_SIZE, textScale) -
    LINE_ICON_GAP;
  const bold = useWordFit({ words: boldWords, text: { ...lineText, fontWeight: '700' }, room: lineRoom });
  const plain = useWordFit({ words: plainWords, text: lineText, room: lineRoom });
  const lineFit = Math.min(bold.fit, plain.fit);
  const styles = useMemo(() => createStyles(textScale, lineFit), [lineFit, textScale]);

  const line = (icon: MaterialCommunityIconName, children: ReactNode, key?: string) => (
    <View key={key} style={styles.line}>
      <AppIcon name={icon} size={LINE_ICON_SIZE} color={theme.colors.primary} style={styles.lineIcon} />
      <Text style={[styles.lineText, { color: theme.colors.onSurface }]}>{children}</Text>
    </View>
  );
  const labelled = (label: string, text: string) => (
    <>
      <Text style={styles.strong}>{label}: </Text>
      {text}
    </>
  );

  return (
    <>
      <Stack.Screen options={{ title: labels.title, backTo } as any} />
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, contentColumnStyle(columnScale), { paddingTop: headerHeight + 8 }, safePadding]}
      >
        {bold.measure}
        {plain.measure}
        <Text style={[styles.lead, { color: theme.colors.onBackground }]}>{labels.lead}</Text>

        <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.colors.onBackground }]}>
          {labels.whereTitle}
        </Text>
        {CHURCH_LOCATIONS.map((location, index) => {
          const church = SCHEDULE_OF[index];
          const start = church ? SABBATH_SCHEDULES[church][0]?.start : null;
          const worship = church ? findSabbathEvent(church, 'worship') : null;
          const transit = CHURCH_TRANSIT[index];
          const languageLine = labels.language[index];
          const parking = labels.parkingText[index];
          return (
            <View
              key={location.address}
              testID="first-visit-location"
              onLayout={index === 0 ? (event) => setCardWidth(event.nativeEvent.layout.width) : undefined}
              style={[styles.card, { backgroundColor: theme.colors.floatingSurface, borderColor: theme.colors.outlineVariant }]}
            >
              <Text accessibilityRole="header" style={[styles.placeName, { color: theme.colors.onSurface }]}>
                {names[index]}
              </Text>
              {church && start ? line('calendar-clock', labels.saturdaysFrom(clock(start))) : null}
              {worship ? line('church', labels.worshipAt(clock(worship.start))) : null}
              {!church
                ? line('calendar-clock', labels.thursdays(formatClockSpan(THURSDAY_GATHERING.start, THURSDAY_GATHERING.end, language)))
                : null}
              {languageLine ? line('translate', languageLine) : null}
              {!church ? line('silverware-fork-knife', labels.flushingMeals) : null}
              <Text selectable style={[styles.address, { color: theme.colors.onSurface }]}>
                {location.address}
              </Text>
              <Button
                mode="contained"
                icon="map-marker"
                buttonColor={theme.colors.primary}
                textColor={theme.colors.onPrimary}
                onPress={() => openInMaps(location.searchQuery)}
                style={styles.directions}
              >
                {labels.getDirections}
              </Button>
              <View style={[styles.transit, { borderTopColor: theme.colors.outlineVariant }]}>
                {transit?.subway ? line('subway-variant', labelled(labels.subway, transit.subway.join('\n'))) : null}
                {transit?.bus.length ? line('bus', labelled(labels.bus, transit.bus.join(' · '))) : null}
                {transit?.train ? line('train', labelled(labels.train, transit.train)) : null}
                {parking ? line('car', labelled(labels.parking, parking)) : null}
              </View>
            </View>
          );
        })}
        <Button
          mode="text"
          icon="calendar-text-outline"
          textColor={theme.colors.primary}
          onPress={() => router.push({ pathname: '/home/worship', params: { backTo: '/home/first-visit' } } as any)}
          style={styles.fullSchedule}
        >
          {labels.fullSchedule}
        </Button>

        <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.colors.onBackground }]}>
          {labels.expectTitle}
        </Text>
        <View style={styles.expectList}>
          {labels.expect(youth ? clock(youth.start) : '').map((item) => (
            <View
              key={item.title}
              style={[
                styles.expectItem,
                // What the church most wants a guest to know stands out:
                // newcomers go first at lunch.
                item.strong
                  ? [styles.highlight, { backgroundColor: theme.colors.floatingSurface, borderColor: theme.colors.primary }]
                  : null,
              ]}
            >
              <View style={[styles.expectIcon, { backgroundColor: theme.colors.floatingSelected }]}>
                <AppIcon name={item.icon} size={22} color={theme.colors.primary} />
              </View>
              <View style={styles.expectText}>
                <Text accessibilityRole="header" style={[styles.expectTitle, { color: theme.colors.onBackground }]}>
                  {item.title}
                </Text>
                {item.strong ? (
                  <Text style={[styles.expectBody, styles.strong, { color: theme.colors.onBackground }]}>{item.strong}</Text>
                ) : null}
                <Text style={[styles.expectBody, { color: theme.colors.onBackground }]}>{item.body}</Text>
              </View>
            </View>
          ))}
        </View>

        <ContactChurchCard />
        <TabBarSpacer />
      </ScrollView>
    </>
  );
}

const createStyles = (textScale: Parameters<typeof scaleTypographyMetric>[1], lineFit: number) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    content: {
      paddingBottom: 24,
      paddingHorizontal: 16,
    },
    lead: {
      fontSize: scaleTypographyMetric(17, textScale),
      lineHeight: scaleTypographyMetric(25, textScale),
      marginBottom: 8,
    },
    sectionTitle: {
      fontSize: scaleTypographyMetric(20, textScale),
      fontWeight: '700',
      lineHeight: scaleTypographyMetric(28, textScale),
      marginBottom: 12,
      marginTop: 20,
    },
    card: {
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth,
      marginBottom: 12,
      padding: CARD_PADDING,
    },
    placeName: {
      fontSize: scaleTypographyMetric(18, textScale),
      fontWeight: '700',
      lineHeight: scaleTypographyMetric(24, textScale),
      marginBottom: 4,
    },
    line: {
      alignItems: 'flex-start',
      flexDirection: 'row',
      marginTop: 6,
    },
    lineIcon: {
      marginRight: LINE_ICON_GAP,
      marginTop: 1,
    },
    lineText: {
      flex: 1,
      fontSize: scaleTypographyMetric(LINE_FONT_SIZE, textScale) * lineFit,
      lineHeight: scaleTypographyMetric(LINE_LINE_HEIGHT, textScale) * lineFit,
    },
    strong: {
      fontWeight: '700',
    },
    address: {
      fontSize: scaleTypographyMetric(15, textScale),
      lineHeight: scaleTypographyMetric(21, textScale),
      marginTop: 10,
    },
    directions: {
      marginTop: 10,
    },
    transit: {
      borderTopWidth: StyleSheet.hairlineWidth,
      marginTop: 14,
      paddingTop: 8,
    },
    fullSchedule: {
      alignSelf: 'flex-start',
    },
    expectList: {
      gap: 16,
      marginBottom: 20,
    },
    expectItem: {
      flexDirection: 'row',
    },
    highlight: {
      borderRadius: 16,
      borderWidth: 2,
      marginHorizontal: -4,
      padding: 12,
    },
    expectIcon: {
      alignItems: 'center',
      borderRadius: 999,
      height: scaleTypographyMetric(36, textScale),
      justifyContent: 'center',
      marginRight: 12,
      width: scaleTypographyMetric(36, textScale),
    },
    expectText: {
      flex: 1,
      minWidth: 0,
    },
    expectTitle: {
      fontSize: scaleTypographyMetric(17, textScale),
      fontWeight: '700',
      lineHeight: scaleTypographyMetric(23, textScale),
    },
    expectBody: {
      fontSize: scaleTypographyMetric(15, textScale),
      lineHeight: scaleTypographyMetric(22, textScale),
      marginTop: 2,
    },
  });
