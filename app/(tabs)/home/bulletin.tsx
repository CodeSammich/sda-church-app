import { BulletinHymnSheet } from '@/components/BulletinHymnSheet';
import { AnnouncementNoticeSwitch } from '@/components/AnnouncementNoticeSwitch';
import { TappableRow } from '@/components/TappableRow';
import { WrappingButton as Button } from '@/components/WrappingButton';
import { usePhoneOffline } from '@/hooks/usePhoneOffline';
import { contentColumnStyle } from '@/constants/Layout';
import { CHURCH_LOCATIONS } from '@/constants/ChurchData';
import {
  CHURCH_BUILDING_IMAGE_URL,
  openInMaps,
  openURL,
} from '@/constants/ExternalLinks';
import { formatAppDate, formatAppTime } from '@/constants/DateFormat';
import {
  getChineseText,
  getSabbathEncouragementPage,
  getSabbathEncouragementPageNumber,
  getSabbathEncouragementTitle,
} from '@/features/sabbath-encouragement/SabbathEncouragement';
import { LanguageContext } from '@/constants/LanguageContext';
import { useAppTheme } from '@/constants/Themes';
import { useGlobalHeaderHeight } from '@/hooks/useGlobalHeaderHeight';
import { useHeroHeaderTitle } from '@/hooks/useHeroHeaderTitle';
import { useContentColumnScale } from '@/hooks/useContentColumnScale';
import {
  createScriptureReferenceRequest,
  formatScriptureReference,
  getScriptureReaderParams,
  parseScriptureReference,
  resolveScriptureReference,
} from '@/services/BibleService';
import {
  BulletinHymnDestination,
  BulletinHymnPresentation,
  getFixedHymnDisplayText,
  QUEENS_FIXED_HYMNS,
  resolveBulletinHymnPresentation,
  toBulletinHymnText,
} from '@/services/BulletinHymnalService';
import {
  type AdultLesson,
  findAdultLesson,
  formatAdultLesson,
} from '@/features/sabbath-school/AdultLesson';
import type { SupportedLanguage } from '@/constants/LanguageContext';
import {
  BULLETIN_LOCATION_STORAGE_KEY,
  Bulletin,
  BulletinLocation,
  BulletinMetadataTranslation,
  fetchBulletin,
  getBulletinAnnouncements,
  getNextBulletinRolloverAt,
  getRefreshAvailableAt,
  getUpcomingSabbathDates,
  getCompactQuarterLabel,
  hasBulletinValue,
  isBulletinLocationEmpty,
  readCachedBulletin,
  setRefreshAvailableAt as persistRefreshAvailableAt,
} from '@/services/BulletinService';
import {
  getAnnouncementNotificationsNeedSettings,
  getAnnouncementNotificationsOn,
  hasAnnouncementNotifications,
  setAnnouncementNotificationsEnabled,
  subscribeAnnouncementNotifications,
} from '@/services/AnnouncementNotifications';
import { getScreenshotPopup, getScreenshotState } from '@/services/ScreenshotRoute';
import { useDocumentStyles } from '@/styles/DocumentStyles';
import { useNavigationStyles } from '@/styles/NavigationStyles';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  type ComponentProps,
  type ComponentRef,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { AccessibilityInfo, AppState, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { ImageBackground } from '@/components/ImageBackground';
import { ActivityIndicator, Card, Divider, IconButton, Text } from 'react-native-paper';
import { TabBarSpacer } from '@/constants/BottomTabHeightContext';

const LABELS = {
  en: {
    title: 'Weekly Bulletin',
    thisWeek: 'This Week',
    nextWeek: 'Next Week',
    loading: 'Loading bulletin…',
    refresh: 'Refresh',
    // What the page has, and what Refresh did (#836). {when} is a time, or a
    // date and a time for a copy from another day.
    updated: 'Updated {when}',
    upToDateChanged: 'Up to date. Changes are shown.',
    upToDateUnchanged: 'Up to date. Nothing has changed.',
    couldNotUpdate: "Couldn't update. Showing the copy from {when}.",
    couldNotUpdateOffline: "Couldn't update: no connection. Showing the copy from {when}.",
    // A saved copy shown while the phone is offline, with nothing failed (#805). Its time is in the line above.
    offlineSavedCopy: 'Offline: showing the saved copy.',
    refreshAgainIn: 'Refresh again in {time}',
    loadError: 'This bulletin could not be loaded.',
    retry: 'Try Again',
    // In words, not "TBD", which staff may type in a cell too (#838).
    notAssigned: 'Not assigned yet',
    notAvailable: 'Not set yet',
    nameWithheld: 'Name withheld',
    nameWithheldNote: 'Some names are not shown in the app, for privacy.',
    choir: 'Choir',
    sabbathSchoolProgram: 'Sabbath School',
    worshipProgram: 'Worship Service',
    serviceRoster: 'Service Roster',
    announcements: 'Announcements',
    notifyMe: 'Notify me',
    notifyMeNote: 'Friday 9 am only',
    notifyMeAlone: 'Don’t miss future announcements, once every Friday 9 am',
    notifyMeSettings: 'Turning it on opens your phone’s settings.',
    queens: 'Queens',
    brooklyn: 'Brooklyn',
    possibleJointService: 'Brooklyn service details are not listed for this Sabbath.',
    possibleJointServiceHint: 'There may be a joint service at Elmhurst.',
    scheduleNotSet: "This Sabbath's schedule isn't set yet.",
    scheduleNotSetHint: 'Speakers and other roles will show here once they are scheduled.',
    openElmhurst: 'Open Elmhurst Church',
    openBibleReference: 'Open {reference} in the Bible reader',
    // What a screen reader says for a hymn's row, from "12. Title" (#757).
    hymnSpoken: 'Hymn {number}, {title}',
    hymnHint: 'Shows what you can open for this hymn',
    openHymnInHymnal: 'Open {hymn} in the hymnal',
    noChineseVersion: 'No Chinese version',
    readLessonOnline: 'Read {lesson} on the Sabbath School website',
    readWholeEncouragement: 'Read the whole reading',
    openEncouragement: 'Read this Sabbath’s Encouragement: {title}',
    metadata: {
      quarter: 'Quarter',
      tithePurpose: 'Tithe Purpose',
      pastorTravel: 'Pastor Travel',
    },
    program: {
      doxology: 'Doxology',
      invocation: 'Invocation / Opening Prayer',
      hymnOfPraise: 'Hymn of Praise',
      sermonTitle: 'Sermon Title',
      bibleVerses: 'Bible Verses',
      pastoralPrayer: 'Pastoral Prayer',
      hymn: 'Hymn',
      titheOffering: 'Tithe & Offering',
      specialMusic: 'Special Music',
      sermon: 'Sermon',
      hymnOfResponse: 'Hymn of Response',
      benediction: 'Benediction',
      postlude: 'Postlude',
      // The closing repeats every opening hymn, so the closing says so
      // rather than listing them twice, as the printed bulletin does (#841).
      openingHymn: 'Opening Hymn',
      openingHymns: 'Opening Hymns',
      closingHymn: 'Closing Hymn',
      closingHymns: 'Closing Hymns',
      sameAsOpeningHymn: 'Same as the opening hymn',
      sameAsOpeningHymns: 'Same as the opening hymns',
      lesson: 'Lesson',
      specialMusicTitle: 'Piece',
    },
    roles: {
      sermon: 'Sermon Speaker',
      translation: 'Translation',
      chineseTeacher: 'Chinese Teacher',
      englishTeacher: 'English Teacher',
      youthTeacher: 'Youth Teacher',
      kidsTeacher: 'Kids Teacher',
      chairPastoralPrayer: 'Chair / Pastoral Prayer',
      specialMusic: 'Special Music',
      offeringPrayer: 'Offering Prayer',
      pianist: 'Pianist',
      ssChair: 'Chair',
      ssOpeningPrayer: 'Opening Prayer',
      ssClosingPrayer: 'Closing Prayer',
      flowerOffering: 'Flower Offering',
      sabbathSchool: 'Sabbath School',
      welcome: 'Welcome',
      songAndBibleVerse: 'Song and Bible Verse',
      openingHymn: 'Opening Hymn',
      prayer: 'Prayer',
      sabbathEncouragement: 'Sabbath Encouragement',
      technician: 'Technician',
      encouragement: 'Encouragement',
    },
  },
  zh: {
    title: '每週週報',
    thisWeek: '本週',
    nextWeek: '下週',
    loading: '正在載入週報…',
    refresh: '重新整理',
    updated: '最後更新：{when}',
    upToDateChanged: '已是最新版本，已顯示更新內容。',
    upToDateUnchanged: '已是最新版本，沒有變更。',
    couldNotUpdate: '無法更新，現在顯示的是{when}的版本。',
    couldNotUpdateOffline: '無法更新：沒有網路連線。現在顯示的是{when}的版本。',
    offlineSavedCopy: '離線：顯示已儲存的版本。',
    refreshAgainIn: '{time} 後可再次重新整理',
    loadError: '無法載入本週週報。',
    retry: '重試',
    notAssigned: '尚未安排',
    notAvailable: '尚未確定',
    nameWithheld: '姓名保留',
    nameWithheldNote: '為保護隱私，部分姓名不顯示。',
    choir: '詩班',
    sabbathSchoolProgram: '安息日學',
    // As on the Queens printed bulletin.
    worshipProgram: '崇拜聚會',
    serviceRoster: '服事安排',
    announcements: '報告事項',
    notifyMe: '通知我',
    notifyMeNote: '只在週五上午9時',
    notifyMeAlone: '不錯過以後的報告事項，每週五上午9時一次',
    notifyMeSettings: '開啟時會打開手機的設定。',
    queens: '皇后區',
    brooklyn: '布魯克林',
    possibleJointService: '本安息日尚未列出布魯克林的聚會資料。',
    possibleJointServiceHint: '當天可能與艾姆赫斯特教會聯合聚會。',
    scheduleNotSet: '本安息日的聚會安排尚未確定。',
    scheduleNotSetHint: '講員和其他同工排定後，會顯示在這裡。',
    openElmhurst: '開啟艾姆赫斯特教會位置',
    openBibleReference: '在聖經閱讀器中開啟 {reference}',
    hymnSpoken: '第 {number} 首，{title}',
    hymnHint: '顯示這首詩歌可以開啟的內容',
    openHymnInHymnal: '在詩歌本中開啟{hymn}',
    noChineseVersion: '無中文版',
    readLessonOnline: '在安息日學網站閱讀{lesson}',
    readWholeEncouragement: '閱讀全文',
    openEncouragement: '閱讀本安息日的勉勵：{title}',
    metadata: {
      quarter: '季度',
      tithePurpose: '什一用途',
      pastorTravel: '牧師行程',
    },
    program: {
      // Not 讚美 ("Praise"), right above 讚美詩, the Hymn of Praise (#843):
      // the Queens printed bulletin's word for the Doxology.
      doxology: '頌讚',
      invocation: '獻禱／開始禱告',
      hymnOfPraise: '讚美詩',
      sermonTitle: '講道題目',
      bibleVerses: '本週經文',
      pastoralPrayer: '牧養禱告',
      hymn: '詩歌',
      titheOffering: '十一與奉獻',
      specialMusic: '特別音樂',
      sermon: '證道',
      hymnOfResponse: '回應詩',
      benediction: '祝福',
      postlude: '後奏曲',
      openingHymn: '開會詩歌',
      openingHymns: '開會詩歌',
      closingHymn: '結會詩歌',
      closingHymns: '結會詩歌',
      sameAsOpeningHymn: '同開會詩歌',
      sameAsOpeningHymns: '同開會詩歌',
      lesson: '課程',
      specialMusicTitle: '曲目',
    },
    roles: {
      sermon: '講員',
      translation: '翻譯',
      chineseTeacher: '中文教師',
      englishTeacher: '英文教師',
      youthTeacher: '青年教師',
      kidsTeacher: '兒童教師',
      // One word for the Pastoral Prayer, as in the program (#843).
      chairPastoralPrayer: '主席／牧養禱告',
      specialMusic: '特別音樂',
      offeringPrayer: '奉獻禱告',
      pianist: '司琴',
      ssChair: '主席',
      ssOpeningPrayer: '開會禱告',
      ssClosingPrayer: '結會禱告',
      flowerOffering: '花卉奉獻',
      sabbathSchool: '安息日學',
      welcome: '歡迎',
      songAndBibleVerse: '詩歌頌讚與存心節',
      openingHymn: '開會唱詩',
      prayer: '祈禱',
      sabbathEncouragement: '安息日勉勵',
      technician: '技術同工',
      encouragement: '勉勵',
    },
  },
  'zh-cn': {
    title: '每周周报',
    thisWeek: '本周',
    nextWeek: '下周',
    loading: '正在加载周报…',
    refresh: '刷新',
    updated: '最后更新：{when}',
    upToDateChanged: '已是最新版本，已显示更新内容。',
    upToDateUnchanged: '已是最新版本，没有变更。',
    couldNotUpdate: '无法更新，现在显示的是{when}的版本。',
    couldNotUpdateOffline: '无法更新：没有网络连接。现在显示的是{when}的版本。',
    offlineSavedCopy: '离线：显示已保存的版本。',
    refreshAgainIn: '{time} 后可再次刷新',
    loadError: '无法加载本周周报。',
    retry: '重试',
    notAssigned: '尚未安排',
    notAvailable: '尚未确定',
    nameWithheld: '姓名保留',
    nameWithheldNote: '为保护隐私，部分姓名不显示。',
    choir: '诗班',
    sabbathSchoolProgram: '安息日学',
    worshipProgram: '崇拜聚会',
    serviceRoster: '服事安排',
    announcements: '报告事项',
    notifyMe: '通知我',
    notifyMeNote: '只在周五上午9点',
    notifyMeAlone: '不错过以后的报告事项，每周五上午9点一次',
    notifyMeSettings: '开启时会打开手机的设置。',
    queens: '皇后区',
    brooklyn: '布鲁克林',
    possibleJointService: '本安息日尚未列出布鲁克林的聚会资料。',
    possibleJointServiceHint: '当天可能与艾姆赫斯特教会联合聚会。',
    scheduleNotSet: '本安息日的聚会安排尚未确定。',
    scheduleNotSetHint: '讲员和其他同工排定后，会显示在这里。',
    openElmhurst: '打开艾姆赫斯特教会位置',
    openBibleReference: '在圣经阅读器中打开 {reference}',
    hymnSpoken: '第 {number} 首，{title}',
    hymnHint: '显示这首诗歌可以打开的内容',
    openHymnInHymnal: '在诗歌本中打开{hymn}',
    noChineseVersion: '无中文版',
    readLessonOnline: '在安息日学网站阅读{lesson}',
    readWholeEncouragement: '阅读全文',
    openEncouragement: '阅读本安息日的勉励：{title}',
    metadata: {
      quarter: '季度',
      tithePurpose: '什一用途',
      pastorTravel: '牧师行程',
    },
    program: {
      doxology: '颂赞',
      invocation: '献祷／开始祷告',
      hymnOfPraise: '赞美诗',
      sermonTitle: '讲道题目',
      bibleVerses: '本周经文',
      pastoralPrayer: '牧养祷告',
      hymn: '诗歌',
      titheOffering: '十一与奉献',
      specialMusic: '特别音乐',
      sermon: '证道',
      hymnOfResponse: '回应诗',
      benediction: '祝福',
      postlude: '后奏曲',
      openingHymn: '开会诗歌',
      openingHymns: '开会诗歌',
      closingHymn: '结会诗歌',
      closingHymns: '结会诗歌',
      sameAsOpeningHymn: '同开会诗歌',
      sameAsOpeningHymns: '同开会诗歌',
      lesson: '课程',
      specialMusicTitle: '曲目',
    },
    roles: {
      sermon: '讲员',
      translation: '翻译',
      chineseTeacher: '中文教师',
      englishTeacher: '英文教师',
      youthTeacher: '青年教师',
      kidsTeacher: '儿童教师',
      chairPastoralPrayer: '主席／牧养祷告',
      specialMusic: '特别音乐',
      offeringPrayer: '奉献祷告',
      pianist: '司琴',
      ssChair: '主席',
      ssOpeningPrayer: '开会祷告',
      ssClosingPrayer: '结会祷告',
      flowerOffering: '花卉奉献',
      sabbathSchool: '安息日学',
      welcome: '欢迎',
      songAndBibleVerse: '诗歌颂赞与存心节',
      openingHymn: '开会唱诗',
      prayer: '祷告',
      sabbathEncouragement: '安息日勉励',
      technician: '技术同工',
      encouragement: '勉励',
    },
  },
  es: {
    title: 'Boletín Semanal',
    thisWeek: 'Esta Semana',
    nextWeek: 'Próxima Semana',
    loading: 'Cargando el boletín…',
    refresh: 'Actualizar',
    updated: 'Actualizado: {when}',
    upToDateChanged: 'Al día. Se muestran los cambios.',
    upToDateUnchanged: 'Al día. No hay cambios.',
    couldNotUpdate: 'No se pudo actualizar. Se muestra la copia guardada ({when}).',
    couldNotUpdateOffline: 'No se pudo actualizar: sin conexión. Se muestra la copia guardada ({when}).',
    offlineSavedCopy: 'Sin conexión: se muestra la copia guardada.',
    refreshAgainIn: 'Puede actualizar de nuevo en {time}',
    loadError: 'No se pudo cargar este boletín.',
    retry: 'Intentar de Nuevo',
    notAssigned: 'Por asignar',
    notAvailable: 'Por determinar',
    nameWithheld: 'Nombre reservado',
    nameWithheldNote: 'Por privacidad, algunos nombres no se muestran en la app.',
    choir: 'Coro',
    sabbathSchoolProgram: 'Escuela Sabática',
    worshipProgram: 'Culto de Adoración',
    serviceRoster: 'Asignaciones de Servicio',
    announcements: 'Anuncios',
    notifyMe: 'Notificarme',
    notifyMeNote: 'Solo los viernes a las 9 a. m.',
    notifyMeAlone: 'No se pierda los próximos anuncios: una vez cada viernes a las 9 a. m.',
    notifyMeSettings: 'Al activarlo se abren los ajustes del teléfono.',
    queens: 'Queens',
    brooklyn: 'Brooklyn',
    possibleJointService: 'No hay detalles del servicio de Brooklyn para este sábado.',
    possibleJointServiceHint: 'Puede haber un servicio conjunto en Elmhurst.',
    scheduleNotSet: 'El programa de este sábado aún no está listo.',
    scheduleNotSetHint: 'Los predicadores y demás participantes aparecerán aquí cuando se asignen.',
    openElmhurst: 'Abrir Iglesia de Elmhurst',
    openBibleReference: 'Abrir {reference} en el lector de la Biblia',
    hymnSpoken: 'Himno {number}, {title}',
    hymnHint: 'Muestra lo que puede abrir de este himno',
    openHymnInHymnal: 'Abrir {hymn} en el himnario',
    noChineseVersion: 'Sin versión en chino',
    readLessonOnline: 'Leer {lesson} en el sitio de la Escuela Sabática',
    readWholeEncouragement: 'Leer la lectura completa',
    openEncouragement: 'Leer el ánimo de este sábado: {title}',
    metadata: {
      quarter: 'Trimestre',
      tithePurpose: 'Propósito del Diezmo',
      pastorTravel: 'Viaje Pastoral',
    },
    program: {
      doxology: 'Doxología',
      invocation: 'Invocación / Oración inicial',
      hymnOfPraise: 'Himno de Alabanza',
      sermonTitle: 'Título del Sermón',
      bibleVerses: 'Versículos Bíblicos',
      pastoralPrayer: 'Oración Pastoral',
      hymn: 'Himno',
      titheOffering: 'Diezmos y Ofrendas',
      specialMusic: 'Música Especial',
      sermon: 'Sermón',
      hymnOfResponse: 'Himno de Respuesta',
      benediction: 'Bendición',
      postlude: 'Postludio',
      openingHymn: 'Himno de apertura',
      openingHymns: 'Himnos de apertura',
      closingHymn: 'Himno de clausura',
      closingHymns: 'Himnos de clausura',
      sameAsOpeningHymn: 'El mismo himno de apertura',
      sameAsOpeningHymns: 'Los mismos himnos de apertura',
      lesson: 'Lección',
      specialMusicTitle: 'Pieza',
    },
    roles: {
      sermon: 'Orador del Sermón',
      translation: 'Traducción',
      chineseTeacher: 'Maestro de Chino',
      englishTeacher: 'Maestro de Inglés',
      youthTeacher: 'Maestro de Jóvenes',
      kidsTeacher: 'Maestro de Niños',
      chairPastoralPrayer: 'Dirección / Oración Pastoral',
      specialMusic: 'Música Especial',
      offeringPrayer: 'Oración de Ofrenda',
      pianist: 'Pianista',
      ssChair: 'Dirección',
      ssOpeningPrayer: 'Oración Inicial',
      ssClosingPrayer: 'Oración Final',
      flowerOffering: 'Ofrenda Floral',
      sabbathSchool: 'Escuela Sabática',
      welcome: 'Bienvenida',
      songAndBibleVerse: 'Canto y versículo bíblico',
      openingHymn: 'Himno de apertura',
      prayer: 'Oración',
      sabbathEncouragement: 'Ánimo sabático',
      technician: 'Técnico',
      encouragement: 'Ánimo',
    },
  },
} as const;

// The Bulletin API caches each answer for 2 minutes, so a Refresh after this
// wait can always get a newer copy (#702).
const REFRESH_COOLDOWN_MS = 2 * 60 * 1000;
// Phones with the bulletin open at midnight, when the Sabbath begins and when
// the page moves on to the next week, ask again at a random moment in the next
// 5 minutes, not all in the same second (#702).
const MIDNIGHT_RELOAD_SPREAD_MS = 5 * 60 * 1000;
const midnightReloadDelay = () =>
  1000 + Math.floor(Math.random() * MIDNIGHT_RELOAD_SPREAD_MS);

type Labels = (typeof LABELS)['en'];
type WeekState = {
  date: string;
  bulletin?: Bulletin;
  /** When the copy shown was downloaded (#836). */
  updatedAt?: number;
  error?: string;
  /** The last download failed for want of a connection, not the API. */
  offline?: boolean;
  /**
   * The copy shown was read from the phone's storage, not downloaded just now
   * (#805), so offline it says it's a saved copy.
   */
  saved?: boolean;
  /** What the member's last Refresh found (#836). */
  refreshOutcome?: 'changed' | 'unchanged';
  loading: boolean;
};
type BulletinLocationTab = 'queens' | 'brooklyn';

/** What a tap on a row's item opens. Without one, the item is plain text. */
type RowAction = Omit<ComponentProps<typeof TappableRow>, 'text'>;

type DataRowProps = {
  label: string;
  value?: string;
  emptyText: string;
  last?: boolean;
  action?: RowAction;
  assignment?: {
    label: string;
    value: string;
    action?: RowAction;
  };
  /** A line under the row, such as why a name is withheld (#838). */
  note?: string;
};

/** An item that opens something is a tappable row (#757); any other is plain text. */
const RowItem = ({ text, action }: { text: string; action?: RowAction }) =>
  action ? <TappableRow text={text} {...action} /> : <Text variant="bodyMedium">{text}</Text>;

/** A short note under a row's value, in the page's quieter text colour. */
const RowNote = ({ text }: { text: string }) => {
  const theme = useAppTheme();
  return (
    <Text variant="bodySmall" style={[styles.rowNote, { color: theme.colors.onSurfaceVariant }]}>
      {text}
    </Text>
  );
};

const DataRow = ({ label, value, emptyText, last, action, assignment, note }: DataRowProps) => (
  <View style={[styles.dataRow, !last && styles.dataRowBorder]}>
    <Text variant="labelLarge" style={styles.dataRowLabel}>
      {label}
    </Text>
    <RowItem text={value || emptyText} action={action} />
    {assignment && (
      <View style={styles.programAssignment}>
        <Text variant="labelMedium" style={styles.programAssignmentLabel}>
          {assignment.label}
        </Text>
        <RowItem text={assignment.value} action={assignment.action} />
      </View>
    )}
    {note && <RowNote text={note} />}
  </View>
);

/**
 * A row of several hymns, each opened by its own tap, such as the Sabbath
 * School's, and a line under them, such as what the closing sings.
 */
const HymnListRow = ({
  label,
  hymns,
  emptyText,
  last,
  assignment,
}: {
  label: string;
  hymns: Array<{ displayText: string; action?: RowAction }>;
  emptyText: string;
  last?: boolean;
  assignment?: { label: string; value: string };
}) => (
  <View style={[styles.dataRow, !last && styles.dataRowBorder]}>
    <Text variant="labelLarge" style={styles.dataRowLabel}>
      {label}
    </Text>
    {hymns.length === 0 && <Text variant="bodyMedium">{emptyText}</Text>}
    {hymns.map((hymn, index) => (
      <View key={`${index}:${hymn.displayText}`} style={index > 0 && styles.hymnListItem}>
        <RowItem text={hymn.displayText} action={hymn.action} />
      </View>
    ))}
    {assignment && (
      <View style={[styles.programAssignment, hymns.length > 0 && styles.hymnListItem]}>
        <Text variant="labelMedium" style={styles.programAssignmentLabel}>
          {assignment.label}
        </Text>
        <Text variant="bodyMedium">{assignment.value}</Text>
      </View>
    )}
  </View>
);

const getProgramValue = (
  value: { english: string; chinese: string },
  language: string,
) =>
  language === 'zh' || language === 'zh-cn'
    ? value.chinese || value.english
    : value.english || value.chinese;

const getRosterValue = (value: string | undefined, labels: Labels) => {
  if (!value) return '';
  if (value === 'Name withheld') return labels.nameWithheld;
  if (value.toLowerCase() === 'choir') return labels.choir;
  return value;
};

const getProgramAssignment = (
  assignmentLabel: string,
  assignment: string | undefined,
  labels: Labels,
) => ({
  label: assignmentLabel,
  value: hasBulletinValue(assignment)
    ? getRosterValue(assignment, labels)
    : labels.notAssigned,
});

const getLocalizedMetadataValue = (
  original: string,
  translations: BulletinMetadataTranslation | undefined,
  language: string,
  includeOriginalEnglish: boolean,
) => {
  const translated =
    translations?.[language as keyof BulletinMetadataTranslation] || original;
  if (!includeOriginalEnglish || !translated || translated.trim() === original.trim()) {
    return translated;
  }
  return `${translated}\n${original}`;
};

export default function WeeklyBulletinScreen() {
  const { language } = useContext(LanguageContext);
  const labels = (LABELS[language as keyof typeof LABELS] || LABELS.en) as Labels;
  const theme = useAppTheme();
  const columnScale = useContentColumnScale();
  const DocumentStyles = useDocumentStyles();
  const NavigationStyles = useNavigationStyles();
  const headerHeight = useGlobalHeaderHeight();
  const { showHeaderTitle, handleHeroScroll } = useHeroHeaderTitle();
  // The key-screen capture can't tap or cut the network, so its build reads
  // the path for a bulletin that couldn't load (state=load-failed), or for the
  // worship program (section=program, #456) or the announcements
  // (section=announcements, #562) scrolled into view, or Brooklyn's Sabbath
  // Encouragement (section=encouragement, #936), or the sheet the Hymn of
  // Praise opens (popup=hymn, #757).
  const { state: paramState, section: paramSection, popup: paramPopup } = useLocalSearchParams();
  const screenshotState = getScreenshotState(paramState, ['load-failed'] as const);
  const screenshotPopup = getScreenshotPopup(paramPopup, ['hymn'] as const);
  const screenshotSection = getScreenshotState(paramSection, ['program', 'announcements', 'encouragement'] as const);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const programRef = useRef<ComponentRef<typeof View>>(null);
  const announcementsRef = useRef<ComponentRef<typeof View>>(null);
  const encouragementRef = useRef<ComponentRef<typeof View>>(null);
  // Each time the section moves, as when the lesson above it loads, so the
  // shot is taken with the section's heading just below the header. Android
  // ignores a scroll while the page slides in, so it's tried again once the
  // page has settled, as Offline Bible Audio does.
  const scrollToScreenshotSection = () => {
    const content = scrollRef.current?.getInnerViewRef();
    const section = {
      announcements: announcementsRef,
      encouragement: encouragementRef,
      program: programRef,
    }[screenshotSection ?? 'program'].current;
    if (!screenshotSection || !content || !section) return;
    section.measureLayout(
      content,
      (_left, top) => {
        const scroll = () =>
          scrollRef.current?.scrollTo({ y: Math.max(0, top - headerHeight - 12), animated: false });
        scroll();
        setTimeout(scroll, 500);
      },
      () => undefined,
    );
  };
  const [weekDates, setWeekDates] = useState(() => getUpcomingSabbathDates());
  const [weeks, setWeeks] = useState<WeekState[]>(() =>
    weekDates.map((date) => ({ date, loading: false })),
  );
  const [selectedWeek, setSelectedWeek] = useState('0');
  // Each Sabbath's adult lesson, by language and date, from the lesson catalog.
  const [lessons, setLessons] = useState<Record<string, AdultLesson | null>>({});
  const selectedDate = weekDates[Number(selectedWeek)];
  const lessonKey = `${language}:${selectedDate}`;
  useEffect(() => {
    let cancelled = false;
    void findAdultLesson(selectedDate, language as SupportedLanguage).then((lesson) => {
      if (!cancelled) setLessons((current) => ({ ...current, [lessonKey]: lesson }));
    });
    return () => {
      cancelled = true;
    };
  }, [language, lessonKey, selectedDate]);
  const lesson = lessons[lessonKey];
  const [selectedLocation, setSelectedLocation] = useState<BulletinLocationTab>(
    screenshotSection === 'encouragement' ? 'brooklyn' : 'queens',
  );
  const [sheetHymn, setSheetHymn] = useState<BulletinHymnPresentation | null>(null);
  const [hymnSheetOpen, setHymnSheetOpen] = useState(false);
  const thisWeeksPraiseHymn = weeks[0].bulletin?.queens.hymnOfPraise;
  useEffect(() => {
    if (screenshotPopup !== 'hymn' || !thisWeeksPraiseHymn) return;
    setSheetHymn(resolveBulletinHymnPresentation(thisWeeksPraiseHymn, language));
    setHymnSheetOpen(true);
  }, [language, screenshotPopup, thisWeeksPraiseHymn]);
  const loadingWeeksRef = useRef(new Set<string>());
  // Weeks whose Refresh is waiting on a download already under way.
  const refreshRequestedRef = useRef(new Set<string>());
  const refreshAvailableAtRef = useRef<[number, number]>([0, 0]);
  const [refreshAvailableAt, setRefreshAvailableAt] = useState<[number, number]>([0, 0]);
  const [cooldownClock, setCooldownClock] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(BULLETIN_LOCATION_STORAGE_KEY)
      .then((storedLocation) => {
        // A key-screen shot of Brooklyn's Encouragement stays on Brooklyn.
        if (
          active &&
          screenshotSection !== 'encouragement' &&
          (storedLocation === 'queens' || storedLocation === 'brooklyn')
        ) {
          setSelectedLocation(storedLocation);
        }
      })
      .catch((error) => {
        console.warn('Could not restore the preferred bulletin location:', error);
      });
    return () => {
      active = false;
    };
  }, []);

  // The switch for the notice of the announcements (#709, #933), the same
  // setting as You → Announcement notifications, so the two always agree.
  const announcementNoticesOn = useSyncExternalStore(
    subscribeAnnouncementNotifications,
    getAnnouncementNotificationsOn,
  );
  const announcementNoticesNeedSettings = useSyncExternalStore(
    subscribeAnnouncementNotifications,
    getAnnouncementNotificationsNeedSettings,
  );

  const selectLocation = (location: BulletinLocationTab) => {
    setSelectedLocation(location);
    void AsyncStorage.setItem(BULLETIN_LOCATION_STORAGE_KEY, location).catch((error) => {
      console.warn('Could not save the preferred bulletin location:', error);
    });
  };

  const syncWeekDates = useCallback(() => {
    const nextDates = getUpcomingSabbathDates();
    if (nextDates[0] === weekDates[0] && nextDates[1] === weekDates[1]) {
      return false;
    }

    loadingWeeksRef.current.clear();
    refreshAvailableAtRef.current = [0, 0];
    setRefreshAvailableAt([0, 0]);
    setCooldownClock(Date.now());
    setSelectedWeek('0');
    setWeeks(nextDates.map((date) => ({ date, loading: false })));
    setWeekDates(nextDates);
    return true;
  }, [weekDates]);

  /**
   * Shows a week's stored copy at once, then, when that copy is out of date
   * (isBulletinCacheFresh) or the member taps Refresh, asks the API for a
   * newer one and swaps it in when it arrives. The spinner shows only for a
   * Refresh, or while there's nothing to show yet.
   */
  const loadWeek = useCallback(
    async (index: number, signal?: AbortSignal, refresh = false) => {
      const date = weekDates[index];
      if (!date || loadingWeeksRef.current.has(date)) return;

      loadingWeeksRef.current.add(date);
      const updateWeek = (update: (week: WeekState) => WeekState) => {
        if (signal?.aborted) return;
        setWeeks((current) =>
          current.map((week, weekIndex) =>
            weekIndex === index && week.date === date ? update(week) : week,
          ),
        );
      };

      // A Refresh tapped while this download was already under way waits
      // for it, and hears what it found too.
      const reportsRefresh = () => refresh || refreshRequestedRef.current.has(date);
      try {
        const stored = await readCachedBulletin(date);
        if (stored?.fresh && !refresh) {
          updateWeek((week) => ({
            ...week,
            date,
            bulletin: stored.bulletin,
            updatedAt: stored.fetchedAt,
            saved: true,
            error: undefined,
            offline: undefined,
            loading: false,
          }));
          return;
        }

        updateWeek((week) => {
          const bulletin = stored?.bulletin ?? week.bulletin;
          const updatedAt = stored?.fetchedAt ?? week.updatedAt;
          // A download that starts on its own keeps any error showing until
          // it succeeds, so the message doesn't flicker.
          return refresh || !bulletin
            ? { ...week, bulletin, updatedAt, error: undefined, offline: undefined, refreshOutcome: undefined, loading: true }
            : { ...week, bulletin, updatedAt };
        });
        const fetched = await fetchBulletin(date, signal, screenshotState);
        // A bulletin without its schedule (#580) gives way to a stored copy
        // that has one, as when the API fails.
        const fallback = fetched.scheduleNotSet ? await readCachedBulletin(date) : undefined;
        const bulletin = fallback?.bulletin ?? fetched;
        const updatedAt = fallback?.fetchedAt ?? Date.now();
        const reported = reportsRefresh();
        updateWeek((week) => ({
          date,
          bulletin,
          updatedAt,
          saved: Boolean(fallback),
          error: undefined,
          offline: undefined,
          // Whether a Refresh brought anything new: a member checking an
          // edit to the sheet wants to know (#836).
          refreshOutcome: reported
            ? JSON.stringify(week.bulletin) === JSON.stringify(bulletin)
              ? 'unchanged'
              : 'changed'
            : undefined,
          loading: false,
        }));
      } catch (error) {
        // Keep showing the last stored copy, even an outdated one, rather than
        // only an error when the bulletin API is busy or unreachable.
        const stale = await readCachedBulletin(date);
        updateWeek((week) => ({
          ...week,
          bulletin: week.bulletin ?? stale?.bulletin,
          updatedAt: week.bulletin ? week.updatedAt : stale?.fetchedAt,
          error: error instanceof Error ? error.message : LABELS.en.loadError,
          // fetch fails with a TypeError when there's no connection; the API
          // being down comes back as an answer, which fetchBulletin turns
          // into an Error.
          offline: error instanceof TypeError,
          refreshOutcome: undefined,
          loading: false,
        }));
      } finally {
        loadingWeeksRef.current.delete(date);
        refreshRequestedRef.current.delete(date);
      }
    },
    [screenshotState, weekDates],
  );

  const refreshWeek = useCallback(
    async (index: number) => {
      const date = weekDates[index];
      if (!date) return;

      const now = Date.now();
      if (refreshAvailableAtRef.current[index] > now) return;

      const nextAvailableAt = now + REFRESH_COOLDOWN_MS;
      refreshAvailableAtRef.current[index] = nextAvailableAt;
      void persistRefreshAvailableAt(date, nextAvailableAt).catch(() => undefined);
      setRefreshAvailableAt((current) => {
        const updated: [number, number] = [...current];
        updated[index] = nextAvailableAt;
        return updated;
      });
      setCooldownClock(now);
      if (loadingWeeksRef.current.has(date)) {
        // A download that started on its own is already under way, so the
        // Refresh waits for it, with the spinner, rather than asking twice.
        refreshRequestedRef.current.add(date);
        setWeeks((current) =>
          current.map((week, weekIndex) =>
            weekIndex === index && week.date === date
              ? { ...week, error: undefined, offline: undefined, refreshOutcome: undefined, loading: true }
              : week,
          ),
        );
        return;
      }
      await loadWeek(index, undefined, true);
    },
    [loadWeek, weekDates],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadWeek(0, controller.signal);
    return () => controller.abort();
  }, [loadWeek]);

  useEffect(() => {
    let cancelled = false;
    void Promise.all(weekDates.map((date) => getRefreshAvailableAt(date))).then(
      (availableAt) => {
        if (cancelled) return;
        const values = availableAt.map((value, index) =>
          Math.max(value, refreshAvailableAtRef.current[index]),
        ) as [number, number];
        refreshAvailableAtRef.current = values;
        setRefreshAvailableAt(values);
        setCooldownClock(Date.now());
      },
    );
    return () => {
      cancelled = true;
    };
  }, [weekDates]);

  // Opening the bulletin (above), switching weeks (selectWeek), and coming
  // back to the app check the stored copy's age. Nothing checks it on a timer
  // while the page stays open, except when the Sabbath begins and when the
  // page moves on to the next week.
  useEffect(() => {
    const refreshSelectedIfStale = () => {
      if (!syncWeekDates()) void loadWeek(Number(selectedWeek));
    };
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshSelectedIfStale();
    });

    const sabbathStart = new Date(`${weekDates[0]}T00:00:00`).getTime();
    const sabbathStartDelay = sabbathStart - Date.now();
    const sabbathStartTimer =
      sabbathStartDelay > 0
        ? setTimeout(() => void loadWeek(0), sabbathStartDelay + midnightReloadDelay())
        : undefined;

    const rolloverDelay = getNextBulletinRolloverAt() - Date.now();
    const rolloverTimer =
      rolloverDelay > 0
        ? setTimeout(() => void syncWeekDates(), rolloverDelay + midnightReloadDelay())
        : undefined;

    return () => {
      subscription.remove();
      if (sabbathStartTimer) clearTimeout(sabbathStartTimer);
      if (rolloverTimer) clearTimeout(rolloverTimer);
    };
  }, [loadWeek, selectedWeek, syncWeekDates, weekDates]);

  useEffect(() => {
    const latestExpiry = Math.max(...refreshAvailableAt);
    if (latestExpiry <= Date.now()) return;

    const timer = setInterval(() => {
      const now = Date.now();
      setCooldownClock(now);
      if (now >= latestExpiry) clearInterval(timer);
    }, 1000);

    return () => clearInterval(timer);
  }, [refreshAvailableAt]);

  const formatDate = (date: string) =>
    formatAppDate(new Date(`${date}T12:00:00`), language, { year: true });
  // When a copy was downloaded: the time today, or the day and the time.
  const formatWhen = (time: number) => {
    const at = new Date(time);
    const clock = formatAppTime(at, language as SupportedLanguage);
    if (at.toDateString() === new Date().toDateString()) return clock;
    const day = formatAppDate(at, language as SupportedLanguage, { shortMonth: true });
    return language === 'zh' || language === 'zh-cn' ? `${day} ${clock}` : `${day}, ${clock}`;
  };

  // A saved copy shown while the phone is known to be offline says so, in one
  // line under "Updated" (#805). Never beside the notice for a failed update,
  // which says it already, and never while the phone can't say.
  const { offline: phoneOffline } = usePhoneOffline(true);
  const showsSavedCopyLine = (week: WeekState) =>
    phoneOffline && Boolean(week.saved && week.bulletin) && !week.loading && !week.error;
  const selectedWeekState = weeks[Number(selectedWeek)];
  const savedLineShowing = Boolean(selectedWeekState && showsSavedCopyLine(selectedWeekState));
  // Android and the web read the line out as it appears; iOS has to be told.
  useEffect(() => {
    if (savedLineShowing && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(labels.offlineSavedCopy);
    }
  }, [labels.offlineSavedCopy, savedLineShowing]);

  const selectWeek = (index: number) => {
    setSelectedWeek(String(index));
    void loadWeek(index);
  };

  const openBulletinHymn = (destination: BulletinHymnDestination) => {
    router.push({
      pathname: destination.route,
      params: {
        backTo: '/home/bulletin',
        ...(destination.hymnNumber ? { hymnNum: destination.hymnNumber.toString() } : {}),
      },
    } as any);
  };

  // The first name the API withholds on the page says why, once, under its
  // row (#838): unexplained, "Name withheld" looked like a lost entry. A
  // plain variable, set again each time the page draws, as it draws its rows
  // in order from the top.
  let nameWithheldNoteShown = false;
  const nameWithheldNote = (...values: Array<string | undefined>) => {
    if (nameWithheldNoteShown || !values.some((value) => value?.trim() === 'Name withheld')) {
      return undefined;
    }
    nameWithheldNoteShown = true;
    return labels.nameWithheldNote;
  };

  // The hymn whose sheet is open, kept while the sheet closes.
  const showHymnSheet = (hymn: BulletinHymnPresentation) => {
    setSheetHymn(hymn);
    setHymnSheetOpen(true);
  };

  /**
   * What a tap on a hymn opens (#757): the sheet with its choices. One with
   * only its hymnal opens that at once, since it's in the app, as a Bible
   * reference does. A song with only a YouTube search still gets the sheet,
   * so nothing leaves the app without saying so, or opens YouTube offline
   * (#805).
   */
  const getBulletinHymnAction = (
    presentation: BulletinHymnPresentation,
  ): DataRowProps['action'] => {
    const { destination, displayText, noChineseVersion, youtubeSearchQuery } = presentation;
    if (!destination && !youtubeSearchQuery) return undefined;
    const row = {
      icon: 'music-note',
      // In the Chinese bulletin, an English hymn with no Chinese version says
      // so (#839), so no one wonders whether its Chinese number was left out.
      note: noChineseVersion ? labels.noChineseVersion : undefined,
    } as const;
    // Only a destination without a hymn's number has no videos.
    if (destination && destination.hymnNumber === undefined) {
      return {
        ...row,
        accessibilityLabel: labels.openHymnInHymnal.replace('{hymn}', displayText),
        onPress: () => openBulletinHymn(destination),
      };
    }
    const [, number, title] = displayText.match(/^(\d+)\. (.+)$/u) ?? [];
    return {
      ...row,
      accessibilityLabel: title
        ? labels.hymnSpoken.replace('{number}', number).replace('{title}', () => title)
        : displayText,
      accessibilityHint: labels.hymnHint,
      onPress: () => showHymnSheet(presentation),
    };
  };

  const renderProgram = (
    location: BulletinLocation,
    isQueens: boolean,
    tithePurpose: string,
  ) => {
    // One resolver owns both visible text and routing for every bulletin hymn.
    // See docs/feature_designs/bulletin_hymn_resolution.md before adding fields.
    const praiseHymn = resolveBulletinHymnPresentation(location.hymnOfPraise, language);
    const responseHymn = resolveBulletinHymnPresentation(
      location.hymnOfResponse,
      language,
    );
    const getFixedHymnPresentation = (
      value: (typeof QUEENS_FIXED_HYMNS)[keyof typeof QUEENS_FIXED_HYMNS],
    ): BulletinHymnPresentation => ({
      ...resolveBulletinHymnPresentation(value, language),
      // Preserve the church-approved wording for fixed weekly responses.
      displayText: getFixedHymnDisplayText(value, language),
    });
    const doxology = getFixedHymnPresentation(QUEENS_FIXED_HYMNS.doxology);
    const pastoralPrayer = getFixedHymnPresentation(QUEENS_FIXED_HYMNS.pastoralPrayer);
    const postlude = getFixedHymnPresentation(QUEENS_FIXED_HYMNS.postlude);
    const parsedBibleReference = parseScriptureReference(location.bibleVerses);
    const localizedBibleReference = parsedBibleReference
      ? formatScriptureReference(parsedBibleReference, language)
      : null;
    const displayedBibleReference = localizedBibleReference || location.bibleVerses;
    const targetBibleReference = resolveScriptureReference(location.bibleVerses);
    const openBibleReference = hasBulletinValue(location.bibleVerses)
      ? () =>
          router.replace({
            pathname: '/bible',
            params: {
              ...getScriptureReaderParams(targetBibleReference, language),
              referenceRequest: createScriptureReferenceRequest(),
              backTo: '/home/bulletin',
            },
          } as any)
      : undefined;
    const openBibleLabel = labels.openBibleReference.replace(
      '{reference}',
      formatScriptureReference(targetBibleReference, language) || displayedBibleReference,
    );

    return (
      <View ref={programRef} onLayout={scrollToScreenshotSection} style={styles.cardSection}>
        <View style={[styles.sectionHeading, { borderLeftColor: theme.colors.primary }]}>
          <Text
            variant="titleMedium"
            style={{ color: theme.colors.primary, fontWeight: '700' }}
          >
            {labels.worshipProgram}
          </Text>
        </View>
        <Divider style={styles.sectionHeadingDivider} />
        {isQueens && (
          <DataRow
            label={labels.program.doxology}
            value={doxology.displayText}
            emptyText={labels.notAvailable}
            action={getBulletinHymnAction(doxology)}
          />
        )}
        {isQueens && (
          <DataRow
            label={labels.program.invocation}
            value={getRosterValue(location.sermon, labels)}
            emptyText={labels.notAssigned}
            note={nameWithheldNote(location.sermon)}
          />
        )}
        <DataRow
          label={labels.program.hymnOfPraise}
          value={praiseHymn.displayText}
          emptyText={labels.notAvailable}
          action={getBulletinHymnAction(praiseHymn)}
        />
        <DataRow
          label={labels.program.bibleVerses}
          value={displayedBibleReference}
          emptyText={labels.notAvailable}
          action={
            openBibleReference && {
              // An entry the app can't read shows as typed but opens Genesis
              // 1:1, so a screen reader hears both.
              accessibilityLabel: localizedBibleReference
                ? openBibleLabel
                : `${displayedBibleReference}, ${openBibleLabel}`,
              icon: 'book-open-page-variant',
              onPress: openBibleReference,
            }
          }
        />
        {isQueens && (
          <DataRow
            label={labels.program.pastoralPrayer}
            value={getRosterValue(location.chairPastoralPrayer, labels)}
            assignment={{
              label: labels.program.hymn,
              value: pastoralPrayer.displayText,
              action: getBulletinHymnAction(pastoralPrayer),
            }}
            emptyText={labels.notAssigned}
            note={nameWithheldNote(location.chairPastoralPrayer)}
          />
        )}
        {isQueens && (
          <DataRow
            label={labels.program.titheOffering}
            value={tithePurpose}
            assignment={getProgramAssignment(
              labels.roles.offeringPrayer,
              location.offeringPrayer,
              labels,
            )}
            emptyText={labels.notAvailable}
            note={nameWithheldNote(location.offeringPrayer)}
          />
        )}
        {(isQueens || hasBulletinValue(location.specialMusicTitle)) && (
          <DataRow
            label={labels.program.specialMusic}
            value={getRosterValue(location.specialMusic, labels)}
            assignment={
              hasBulletinValue(location.specialMusicTitle)
                ? {
                    label: labels.program.specialMusicTitle,
                    value: location.specialMusicTitle!.trim(),
                  }
                : undefined
            }
            emptyText={labels.notAssigned}
            note={nameWithheldNote(location.specialMusic)}
          />
        )}
        {isQueens && (
          <DataRow
            label={labels.roles.flowerOffering}
            value={getRosterValue(location.flowerOffering, labels)}
            emptyText={labels.notAssigned}
            note={nameWithheldNote(location.flowerOffering)}
          />
        )}
        <DataRow
          label={labels.program.sermon}
          value={getRosterValue(location.sermon, labels)}
          assignment={{
            label: labels.program.sermonTitle,
            value: getProgramValue(location.sermonTitle, language) || labels.notAvailable,
          }}
          emptyText={labels.notAssigned}
          note={nameWithheldNote(location.sermon)}
        />
        <DataRow
          label={labels.program.hymnOfResponse}
          value={responseHymn.displayText}
          emptyText={labels.notAvailable}
          action={getBulletinHymnAction(responseHymn)}
          last={!isQueens}
        />
        {isQueens && (
          <DataRow
            label={labels.program.benediction}
            value={getRosterValue(location.sermon, labels)}
            emptyText={labels.notAssigned}
            note={nameWithheldNote(location.sermon)}
          />
        )}
        {isQueens && (
          <DataRow
            label={labels.program.postlude}
            value={postlude.displayText}
            emptyText={labels.notAvailable}
            action={getBulletinHymnAction(postlude)}
            last
          />
        )}
      </View>
    );
  };

  const renderSabbathSchool = (location: BulletinLocation, isQueens: boolean) => {
    type Row = { render: (last: boolean) => ReactNode };
    const person = (label: string, value?: string): Row => ({
      render: (last) => (
        <DataRow
          key={label}
          label={label}
          value={getRosterValue(value, labels)}
          emptyText={labels.notAssigned}
          last={last}
          note={nameWithheldNote(value)}
        />
      ),
    });
    // Each opening hymn is sung again to close (#841), so the row names them
    // as the opening hymns, and says the closing sings the same, as the
    // printed bulletin does. Not hymn 1 opening and hymn 2 closing: the sheet
    // has no closing-hymn column.
    const sabbathSchoolHymns = (location.sabbathSchoolHymns || [])
      .filter(hasBulletinValue)
      .map((value) => {
        const presentation = resolveBulletinHymnPresentation(toBulletinHymnText(value), language);
        return {
          displayText: presentation.displayText,
          action: getBulletinHymnAction(presentation),
        };
      });
    const oneHymn = sabbathSchoolHymns.length === 1;
    const hymns: Row = {
      render: (last) => (
        <HymnListRow
          key="hymns"
          label={oneHymn ? labels.program.openingHymn : labels.program.openingHymns}
          hymns={sabbathSchoolHymns}
          emptyText={labels.notAvailable}
          last={last}
          assignment={
            sabbathSchoolHymns.length
              ? {
                  label: oneHymn ? labels.program.closingHymn : labels.program.closingHymns,
                  value: oneHymn
                    ? labels.program.sameAsOpeningHymn
                    : labels.program.sameAsOpeningHymns,
                }
              : undefined
          }
        />
      ),
    };
    const lessonText = lesson ? formatAdultLesson(lesson, language as SupportedLanguage) : '';
    const lessonRow: Row = {
      render: (last) => (
        <DataRow
          key="lesson"
          label={labels.program.lesson}
          value={lessonText}
          emptyText={labels.notAvailable}
          last={last}
          action={
            lesson
              ? {
                  accessibilityLabel: labels.readLessonOnline.replace('{lesson}', lessonText),
                  accessibilityRole: 'link',
                  icon: 'book-open-variant',
                  onPress: () => void openURL(lesson.url),
                }
              : undefined
          }
        />
      ),
    };
    const rows: Row[] = isQueens
      ? [
          person(labels.roles.ssChair, location.ssChair),
          person(labels.roles.ssOpeningPrayer, location.ssOpeningPrayer),
          hymns,
          lessonRow,
          person(labels.roles.chineseTeacher, location.chineseTeacher),
          person(labels.roles.englishTeacher, location.englishTeacher),
          person(labels.roles.youthTeacher, location.youthTeacher),
          person(labels.roles.kidsTeacher, location.kidsTeacher),
          person(labels.roles.ssClosingPrayer, location.closingPrayer),
        ]
      : [
          hymns,
          person(labels.roles.prayer, location.chairPastoralPrayer),
          person(labels.roles.sabbathEncouragement, location.encouragement),
          person(labels.roles.sabbathSchool, location.sabbathSchool),
          lessonRow,
        ];

    return (
      <View style={styles.cardSection}>
        <View style={[styles.sectionHeading, { borderLeftColor: theme.colors.primary }]}>
          <Text
            variant="titleMedium"
            style={{ color: theme.colors.primary, fontWeight: '700' }}
          >
            {labels.sabbathSchoolProgram}
          </Text>
        </View>
        <Divider style={styles.sectionHeadingDivider} />
        {rows.map((row, index) => row.render(index === rows.length - 1))}
      </View>
    );
  };

  // Brooklyn's Sabbath Encouragement, the reading its printed bulletin
  // carries on a page of its own (#936): the reading's title and opening lines
  // here, in the reader's language, and a row that opens the whole reading,
  // as a hymn's row opens the hymnal.
  const renderEncouragement = (date: string) => {
    const page = getSabbathEncouragementPage(getSabbathEncouragementPageNumber(date));
    const appLanguage = language as SupportedLanguage;
    const title = getSabbathEncouragementTitle(page, appLanguage);
    const opening = page.paragraphs[1];
    const chinese = appLanguage === 'zh' || appLanguage === 'zh-cn';
    return (
      <View ref={encouragementRef} onLayout={scrollToScreenshotSection} style={styles.cardSection}>
        <View style={[styles.sectionHeading, { borderLeftColor: theme.colors.primary }]}>
          <Text
            variant="titleMedium"
            style={{ color: theme.colors.primary, fontWeight: '700' }}
          >
            {labels.roles.sabbathEncouragement}
          </Text>
        </View>
        <Divider style={styles.sectionHeadingDivider} />
        <View style={styles.encouragement}>
          <Text variant="titleSmall" style={{ fontWeight: '700' }}>
            {title}
          </Text>
          {opening && (
            <Text variant="bodyMedium" numberOfLines={8}>
              {chinese
                ? getChineseText(opening, appLanguage)
                : opening.english.replace(/\*([^*]+)\*/g, '$1')}
            </Text>
          )}
          <RowItem
            text={labels.readWholeEncouragement}
            action={{
              accessibilityLabel: labels.openEncouragement.replace('{title}', title),
              accessibilityRole: 'link',
              icon: 'book-open-variant',
              onPress: () =>
                router.push({
                  pathname: '/home/sabbath-encouragement',
                  params: { date: date.substring(0, 10), backTo: '/home/bulletin' },
                } as any),
            }}
          />
        </View>
      </View>
    );
  };

  // The week's announcements, in a box at the top of each location's card,
  // where the Special Remark was (#709): the Sabbath Calendar's Special Remark
  // first, if there is one, then the location's announcements from Weekly
  // Data (#562), the same ones the printed bulletin has. On a phone that can
  // show the notice, the box is always there, with its switch (#933), the
  // same setting as You → Announcement notifications: "Notify me" under the
  // announcements, or, in a week with none, a line of its own. Before the
  // bulletin has loaded, or when it couldn't, the box comes below the page's
  // own message (`location` null). On the web, the box only with
  // announcements, and no switch.
  const renderAnnouncements = (location: BulletinLocation | null, specialRemark: string) => {
    const announcements = location ? getBulletinAnnouncements(location, language) : [];
    const lines = hasBulletinValue(specialRemark) ? [specialRemark, ...announcements] : announcements;
    const notices = hasAnnouncementNotifications();
    if (!lines.length && !notices) return null;
    const color = theme.colors.onBulletinRemarkSurface;
    return (
      <View
        ref={announcementsRef}
        onLayout={scrollToScreenshotSection}
        style={[styles.remarkBanner, { backgroundColor: theme.colors.bulletinRemarkSurface }]}
      >
        {lines.length > 0 && (
          <Text variant="labelLarge" style={{ color }}>
            {labels.announcements}
          </Text>
        )}
        {lines.map((line, index) => (
          <Text key={`${index}:${line}`} variant="titleMedium" style={{ color }}>
            {line}
          </Text>
        ))}
        {notices && (
          <View style={lines.length > 0 ? styles.notifyMeBelow : null}>
            <AnnouncementNoticeSwitch
              label={lines.length > 0 ? labels.notifyMe : labels.notifyMeAlone}
              note={lines.length > 0 ? labels.notifyMeNote : undefined}
              settingsNote={
                !announcementNoticesOn && announcementNoticesNeedSettings ? labels.notifyMeSettings : undefined
              }
              on={announcementNoticesOn}
              onToggle={() => void setAnnouncementNotificationsEnabled(!announcementNoticesOn).catch(() => undefined)}
              color={color}
            />
          </View>
        )}
      </View>
    );
  };

  const renderRoster = (location: BulletinLocation, isQueens: boolean) => {
    const rows: Array<[string, string | undefined]> = isQueens
      ? [
          [labels.roles.translation, location.translation],
          [labels.roles.pianist, location.pianist],
        ]
      : [
          [labels.roles.chairPastoralPrayer, location.chairPastoralPrayer],
          [labels.roles.offeringPrayer, location.offeringPrayer],
          [labels.roles.technician, location.technician],
          [labels.roles.encouragement, location.encouragement],
          [labels.roles.sabbathSchool, location.sabbathSchool],
        ];

    return (
      <View style={styles.cardSection}>
        <View style={[styles.sectionHeading, { borderLeftColor: theme.colors.primary }]}>
          <Text
            variant="titleMedium"
            style={{ color: theme.colors.primary, fontWeight: '700' }}
          >
            {labels.serviceRoster}
          </Text>
        </View>
        <Divider style={styles.sectionHeadingDivider} />
        {rows.map(([label, value], index) => (
          <DataRow
            key={label}
            label={label}
            value={getRosterValue(value, labels)}
            emptyText={labels.notAssigned}
            last={index === rows.length - 1}
            note={nameWithheldNote(value)}
          />
        ))}
      </View>
    );
  };

  const renderLocation = (
    location: BulletinLocation,
    isQueens: boolean,
    specialRemark: string,
    tithePurpose: string,
    scheduleNotSet: boolean,
    date: string,
  ) => (
    <Card
      mode="outlined"
      style={[styles.card, { backgroundColor: theme.colors.bulletinSurface }]}
    >
      <Card.Content>
        {renderAnnouncements(location, specialRemark)}

        {scheduleNotSet && (
          <View
            style={[
              styles.locationNotice,
              { backgroundColor: theme.colors.tertiaryContainer },
            ]}
          >
            <Text
              variant="titleMedium"
              style={{ color: theme.colors.onTertiaryContainer }}
            >
              {labels.scheduleNotSet}
            </Text>
            <Text
              variant="bodyMedium"
              style={{ color: theme.colors.onTertiaryContainer }}
            >
              {labels.scheduleNotSetHint}
            </Text>
          </View>
        )}

        {!scheduleNotSet && !isQueens && isBulletinLocationEmpty(location) && (
          <View
            style={[
              styles.locationNotice,
              { backgroundColor: theme.colors.tertiaryContainer },
            ]}
          >
            <Text
              variant="titleMedium"
              style={{ color: theme.colors.onTertiaryContainer }}
            >
              {labels.possibleJointService}
            </Text>
            <Text
              variant="bodyMedium"
              style={{ color: theme.colors.onTertiaryContainer }}
            >
              {labels.possibleJointServiceHint}
            </Text>
            <Button
              mode="contained"
              icon="map-marker"
              onPress={() => openInMaps(CHURCH_LOCATIONS[0].searchQuery)}
            >
              {labels.openElmhurst}
            </Button>
          </View>
        )}

        {renderSabbathSchool(location, isQueens)}
        {!isQueens && renderEncouragement(date)}
        {renderProgram(location, isQueens, tithePurpose)}
        {renderRoster(location, isQueens)}
      </Card.Content>
    </Card>
  );

  const renderBulletin = (bulletin: Bulletin) => {
    const metadataRows: Array<[string, string]> = hasBulletinValue(bulletin.pastorTravel)
      ? [[
          labels.metadata.pastorTravel,
          getLocalizedMetadataValue(
            bulletin.pastorTravel,
            bulletin.metadataTranslations?.pastorTravel,
            language,
            true,
          ),
        ]]
      : [];
    const isQueens = selectedLocation === 'queens';
    const location = isQueens ? bulletin.queens : bulletin.brooklyn;
    const localizedSpecialRemark = getLocalizedMetadataValue(
      bulletin.specialRemark,
      bulletin.metadataTranslations?.specialRemark,
      language,
      false,
    );
    const localizedTithePurpose = getLocalizedMetadataValue(
      bulletin.tithePurpose,
      bulletin.metadataTranslations?.tithePurpose,
      language,
      true,
    );

    return (
      <>
        {metadataRows.length > 0 && (
          <Card
            mode="outlined"
            style={[styles.card, { backgroundColor: theme.colors.bulletinSurface }]}
          >
            <Card.Content>
              {metadataRows.map(([label, value], index) => (
                <DataRow
                  key={label}
                  label={label}
                  value={value}
                  emptyText={labels.notAvailable}
                  last={index === metadataRows.length - 1}
                />
              ))}
            </Card.Content>
          </Card>
        )}
        <View style={styles.locationTabsContainer}>
          <Button
            accessibilityRole="tab"
            accessibilityState={{ selected: isQueens }}
            mode={isQueens ? 'contained' : 'outlined'}
            labelStyle={styles.tabLabel}
            onPress={() => selectLocation('queens')}
            style={styles.locationTab}
          >
            {labels.queens}
          </Button>
          <Button
            accessibilityRole="tab"
            accessibilityState={{ selected: !isQueens }}
            mode={!isQueens ? 'contained' : 'outlined'}
            labelStyle={styles.tabLabel}
            onPress={() => selectLocation('brooklyn')}
            style={styles.locationTab}
          >
            {labels.brooklyn}
          </Button>
        </View>
        {renderLocation(
          location,
          isQueens,
          localizedSpecialRemark,
          localizedTithePurpose,
          Boolean(bulletin.scheduleNotSet),
          bulletin.date,
        )}
      </>
    );
  };

  // Once the page scrolls, the floating title says which church and which
  // Sabbath it is, such as "Queens · Nov 28" (#837): "Weekly Bulletin" alone
  // left someone checking both churches and both weeks unsure which page
  // they were on. The hero above says "Weekly Bulletin". The header shrinks
  // a title that doesn't fit, then wraps it between words, at 200% too.
  const headerTitle = `${selectedLocation === 'queens' ? labels.queens : labels.brooklyn} · ${formatAppDate(
    new Date(`${selectedDate}T12:00:00`),
    language as SupportedLanguage,
    { shortMonth: true },
  )}`;

  return (
    <>
      <Stack.Screen
        options={{ title: headerTitle, showTitleChip: showHeaderTitle } as any}
      />
      <ScrollView
        ref={scrollRef}
        style={DocumentStyles.container}
        testID="bulletin-scroll"
        onScroll={handleHeroScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.scrollContent}
      >
        <ImageBackground
          source={{ uri: CHURCH_BUILDING_IMAGE_URL }}
          style={[
            NavigationStyles.heroHeader,
            { paddingTop: headerHeight + 6, paddingBottom: 24 },
          ]}
          resizeMode="cover"
        >
          <LinearGradient
            colors={theme.gradients.heroOverlay}
            style={StyleSheet.absoluteFill}
          />
          <Text
            variant="headlineSmall"
            style={[
              NavigationStyles.heroTitle,
              { color: theme.dark ? theme.colors.onSurface : theme.colors.onSecondary },
            ]}
          >
            {labels.title}
          </Text>
        </ImageBackground>

        <View style={[styles.weekTabsContainer, contentColumnStyle(columnScale)]}>
          <Button
            accessibilityRole="tab"
            accessibilityState={{ selected: selectedWeek === '0' }}
            mode={selectedWeek === '0' ? 'contained' : 'outlined'}
            icon="calendar-today"
            labelStyle={styles.tabLabel}
            onPress={() => selectWeek(0)}
            style={styles.weekTab}
          >
            {labels.thisWeek}
          </Button>
          <Button
            accessibilityRole="tab"
            accessibilityState={{ selected: selectedWeek === '1' }}
            mode={selectedWeek === '1' ? 'contained' : 'outlined'}
            icon="calendar-arrow-right"
            labelStyle={styles.tabLabel}
            onPress={() => selectWeek(1)}
            style={styles.weekTab}
          >
            {labels.nextWeek}
          </Button>
        </View>

        {weeks[Number(selectedWeek)] &&
          (() => {
            const index = Number(selectedWeek);
            const week = weeks[index];
            const cooldownSeconds = Math.max(
              0,
              Math.ceil((refreshAvailableAt[index] - cooldownClock) / 1000),
            );
            const cooldownLabel = `${Math.floor(cooldownSeconds / 60)}:${String(
              cooldownSeconds % 60,
            ).padStart(2, '0')}`;
            return (
              <View key={week.date} style={[styles.weekSection, contentColumnStyle(columnScale)]}>
                <View
                  style={[
                    styles.weekHeader,
                    {
                      borderBottomColor: theme.colors.outlineVariant,
                    },
                  ]}
                >
                  <View style={styles.weekHeaderText}>
                    <View style={styles.weekDateGroup}>
                      <Text
                        variant="titleLarge"
                        style={[styles.weekDate, { color: theme.colors.onSurface }]}
                      >
                        {formatDate(week.date)}
                      </Text>
                      {getCompactQuarterLabel(week.bulletin?.quarter, language) && (
                        <Text
                          accessibilityLabel={`${labels.metadata.quarter}: ${week.bulletin?.quarter}`}
                          variant="labelLarge"
                          style={[
                            styles.quarterBadge,
                            {
                              backgroundColor: theme.colors.primaryContainer,
                              color: theme.colors.onPrimaryContainer,
                            },
                          ]}
                        >
                          {getCompactQuarterLabel(week.bulletin?.quarter, language)}
                        </Text>
                      )}
                    </View>
                    {/* When this copy came, what Refresh found, and how long
                        until it can ask again, in words, not only a grey
                        button and a screen reader's countdown (#836). */}
                    {week.bulletin && week.updatedAt !== undefined && (
                      <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                        {labels.updated.replace('{when}', formatWhen(week.updatedAt))}
                      </Text>
                    )}
                    {showsSavedCopyLine(week) && (
                      <Text
                        accessibilityLiveRegion="polite"
                        variant="bodyMedium"
                        style={{ color: theme.colors.onSurfaceVariant }}
                      >
                        {labels.offlineSavedCopy}
                      </Text>
                    )}
                    {week.refreshOutcome && !week.loading && (
                      <Text
                        accessibilityLiveRegion="polite"
                        variant="bodyMedium"
                        style={{ color: theme.colors.onSurfaceVariant }}
                      >
                        {week.refreshOutcome === 'changed'
                          ? labels.upToDateChanged
                          : labels.upToDateUnchanged}
                      </Text>
                    )}
                    {cooldownSeconds > 0 && !week.loading && (
                      <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                        {labels.refreshAgainIn.replace('{time}', cooldownLabel)}
                      </Text>
                    )}
                  </View>
                  <IconButton
                    accessibilityLabel={
                      cooldownSeconds > 0
                        ? `${labels.refresh} (${cooldownLabel})`
                        : labels.refresh
                    }
                    mode="contained"
                    containerColor={theme.colors.primary}
                    iconColor={theme.colors.onPrimary}
                    disabled={week.loading || cooldownSeconds > 0}
                    icon="refresh"
                    onPress={() => void refreshWeek(index)}
                    style={styles.refreshButton}
                  />
                </View>

                {week.loading && (
                  <View style={styles.loadingContainer}>
                    <ActivityIndicator color={theme.colors.primary} />
                    <Text>{labels.loading}</Text>
                  </View>
                )}

                {/* A failed update with a copy to show says so in a line, and
                    when that copy is from, not as a bulletin that couldn't
                    load above one that did (#836, #805). */}
                {week.error && week.bulletin && !week.loading && (
                  <View
                    accessibilityLiveRegion="polite"
                    style={[styles.updateNotice, { backgroundColor: theme.colors.tertiaryContainer }]}
                  >
                    <Text variant="bodyMedium" style={{ color: theme.colors.onTertiaryContainer }}>
                      {(week.offline ? labels.couldNotUpdateOffline : labels.couldNotUpdate).replace(
                        '{when}',
                        week.updatedAt !== undefined ? formatWhen(week.updatedAt) : '—',
                      )}
                    </Text>
                  </View>
                )}

                {week.error && !week.bulletin && (
                  <Card
                    mode="outlined"
                    style={[
                      styles.card,
                      { backgroundColor: theme.colors.bulletinSurface },
                    ]}
                  >
                    <Card.Content>
                      <Text variant="titleMedium">{labels.loadError}</Text>
                      <Text variant="bodyMedium" style={styles.errorDetail}>
                        {week.error}
                      </Text>
                      <Button mode="outlined" onPress={() => void refreshWeek(index)}>
                        {labels.retry}
                      </Button>
                    </Card.Content>
                  </Card>
                )}

                {!week.bulletin && renderAnnouncements(null, '')}

                {week.bulletin && renderBulletin(week.bulletin)}
              </View>
            );
          })()}

        <TabBarSpacer />
      </ScrollView>
      <BulletinHymnSheet
        hymn={sheetHymn}
        visible={hymnSheetOpen}
        onDismiss={() => setHymnSheetOpen(false)}
        onOpenHymnal={openBulletinHymn}
      />
    </>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: 32,
  },
  weekSection: {
    paddingHorizontal: 16,
    marginBottom: 24,
  },
  weekTabsContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
    paddingHorizontal: 16,
  },
  weekTab: {
    flex: 1,
    minWidth: 0,
  },
  // A tab's label fills the rest of its button rather than being exactly as
  // wide as its words (#840). Android drew "This Week" as "This", its second
  // word on a line the label had no height for, after tapping Next Week moved
  // the label by the outline's pixel: a label measured to its words' width can
  // round a pixel short of them and wrap. With room to spare it can't, and a
  // label too long for the button, at 200% text, still wraps to two lines.
  tabLabel: {
    flexGrow: 1,
  },
  weekHeader: {
    alignItems: 'flex-start',
    borderBottomWidth: 2,
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingBottom: 10,
  },
  weekDate: {
    flexShrink: 1,
    fontWeight: 'bold',
    minWidth: 0,
  },
  weekHeaderText: {
    flexGrow: 1,
    flexShrink: 1,
    gap: 2,
    minWidth: 0,
  },
  updateNotice: {
    borderRadius: 12,
    marginBottom: 12,
    padding: 12,
  },
  weekDateGroup: {
    alignItems: 'baseline',
    flexDirection: 'row',
    flexGrow: 1,
    flexShrink: 1,
    flexWrap: 'wrap',
    gap: 8,
    minWidth: 0,
  },
  quarterBadge: {
    borderRadius: 10,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  refreshButton: {
    flexShrink: 0,
    margin: 0,
  },
  card: {
    marginBottom: 16,
  },
  locationTabsContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  locationTab: {
    flex: 1,
    minWidth: 0,
  },
  encouragement: {
    gap: 6,
    paddingTop: 4,
  },
  cardSection: {
    marginBottom: 16,
  },
  sectionHeading: {
    borderLeftWidth: 4,
    paddingLeft: 10,
    paddingVertical: 2,
  },
  sectionHeadingDivider: {
    marginTop: 10,
    marginBottom: 2,
  },
  sabbathSchoolBreak: {
    fontStyle: 'italic',
    marginTop: 10,
    textAlign: 'center',
  },
  remarkBanner: {
    borderRadius: 12,
    gap: 4,
    marginBottom: 20,
    padding: 14,
  },
  locationNotice: {
    borderRadius: 12,
    gap: 10,
    marginBottom: 20,
    padding: 14,
  },
  dataRow: {
    paddingVertical: 10,
    gap: 4,
  },
  dataRowLabel: {
    fontWeight: '700',
  },
  dataRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(128, 128, 128, 0.35)',
  },
  programAssignment: {
    gap: 2,
    marginTop: 4,
  },
  programAssignmentLabel: {
    opacity: 0.72,
  },
  rowNote: {
    marginTop: 2,
  },
  notifyMeBelow: {
    marginTop: 8,
  },
  hymnListItem: {
    marginTop: 10,
  },
  loadingContainer: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 32,
  },
  errorDetail: {
    marginVertical: 12,
  },
});
