import { AppIcon } from '@/components/AppIcon';
import { BibleBookList } from '@/components/BibleBookList';
import { UIStateContext } from '@/components/GlobalHeader';
import { PinyinRubyText } from '@/components/PinyinRubyText';
import { PopupHeader } from '@/components/PopupHeader';
import { SheetTitleButton } from '@/components/SheetTitleButton';
import { SwitchRow } from '@/components/SwitchRow';
import { WrappingButton as Button } from '@/components/WrappingButton';
import { AppSheet } from '@/components/AppSheet';
import { PopupFlatList, PopupScrollView, RevealIfSelected } from '@/components/PopupScrollView';
import { VerseHymnsSection } from '@/components/VerseHymnsSection';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setIsAudioActiveAsync } from 'expo-audio';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { addNetworkStateListener } from 'expo-network';
import {
  Fragment,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import {
  ActivityIndicator,
  AppState,
  Animated,
  FlatList,
  GestureResponderEvent,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Divider, IconButton, Modal, Portal, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  getBibleReaderUiTextScale,
  scaleTypographyMetric,
  type TextScale,
} from '@/constants/AppPreferences';
import { useBottomTabHeight } from '@/constants/BottomTabHeightContext';
import {
  CAPSULE_STACK_GAP,
  getCapsuleBottomGap,
  getCapsuleTabBarWidth,
  FloatingHalo,
  getFloatingSurfaceStyle,
} from '@/components/CapsuleTabBar';
import { getDockControlBorderColor, getDockControlColor, getDockControlContentColor } from '@/components/TabBarItems';
import { LanguageContext } from '@/constants/LanguageContext';
import { CONTENT_MAX_WIDTH, contentColumnStyle, getBottomTabContentHeight, getContentWidth } from '@/constants/Layout';
import { useTextSize } from '@/constants/TextSizeContext';
import { SCRIPTURE_FONT_FAMILIES, useAppTheme } from '@/constants/Themes';
import {
  getBottomTabTextScale,
  getHeaderFontScale,
  HEADER_MAX_FONT_SCALE,
  useGlobalHeaderHeight,
} from '@/hooks/useGlobalHeaderHeight';
import {
  ANDROID_AUDIO_GUIDANCE_INTERRUPTION_THRESHOLD,
  getAndroidAppsSettingsIntent,
  getCurrentAndroidAudioBrowser,
} from '@/services/AndroidBackgroundAudioGuidance';
import { logForAudioE2e } from '@/services/AudioE2eLog';
import { BibleAudioResumeTracker } from '@/services/BibleAudioResume';
import { useBibleAudioPlayer, useBibleAudioSourceErrors } from '@/services/BibleAudioPlayer';
import {
  AudioPositionView,
  createAudioPositionStore,
  useBibleAudioShownStatus,
  useFromAudioPosition,
} from '@/services/BibleAudioStatusUpdates';
import {
  buildBibleAudioQueue,
  shouldStopBibleAudioAtChapterEnd,
  type BibleAudioSleepTimerSetting,
  configureBibleAudioPlayback,
  getBibleAudioArtist,
  getBibleAudioSourceId,
  getBibleAudioSourceLabel,
  getOrderedBibleAudioReaders,
  initializeBibleAudioPlayback,
  prioritizeBibleAudioSource,
  releaseBibleAudioFocus,
  withDownloadedCopy,
} from '@/services/BibleAudioService';
import {
  getDownloadableBibleAudioNarrator,
  snapshotDownloadedChapters,
} from '@/services/BibleAudioDownloads';
import { useDownloadedBibleAudioBytes, useDownloadedChapterUri } from '@/hooks/useBibleAudioDownloads';
import { BibleAudioOfflinePopup } from '@/components/BibleAudioOfflinePopup';
import { getBibleAudioOfflineCopy } from '@/services/BibleAudioOfflineLine';
import {
  loadBibleAudioOfflineTip,
  noteBibleAudioOfflineTipShown,
  shouldShowBibleAudioOfflineTip,
} from '@/services/BibleAudioOfflineTip';
import { hasHadBibleAudioDownloads } from '@/services/BibleAudioDownloadTip';
import { useBibleAudioDownloadTip } from '@/hooks/useBibleAudioDownloadTip';
import { useBibleAudioOfflineLine } from '@/hooks/useBibleAudioOfflineLine';
import { useRenderingRef } from '@/hooks/useRenderingRef';
import {
  BibleAudioOfflineSection,
  getBibleAudioDownloadTipLine,
} from '@/components/BibleAudioOfflineSection';
import { BibleAudioDownloadTipMarks } from '@/components/BibleAudioDownloadTipMarks';
import { getBibleAudioNarratorName } from '@/constants/BibleAudioNarrators';
import { getBibleTextId, getWordByWordEdition } from '@/constants/WordByWordEditions';
import { WordByWordNote } from '@/components/WordByWordNote';
import { WordByWordVerse } from '@/components/WordByWordVerse';
import {
  fetchChapterWords,
  fetchChapterWordTimes,
  getChineseVerseSkip,
  type VerseWord,
  type VerseWordTimes,
} from '@/services/BibleWordByWord';
import {
  BIBLE_AUDIO_READERS_STORAGE_KEY,
  CUV_AUDIO_READERS,
  getAudioReaderPreferenceKey,
  getBibleAudioNarrator,
  WORDPROJECT_CREDITS,
  WORD_BY_WORD_READER,
} from '@/services/BibleAudioSources';
import {
  fetchVerseStartTimes,
  getVerseAtAudioTime,
  type VerseStartTimes,
} from '@/services/BibleAudioTimings';
import type {
  BibleAudioChapterIdentity,
  BibleAudioStatus,
} from '@/services/BibleAudioPlayer.types';
import {
  BibleAudioSourceController,
  type AudioSourceTarget,
  type BibleAudioSourceHost,
  type BibleAudioSourcePlayer,
} from '@/services/BibleAudioSourceController';
import { BibleAudioScrubGesture } from '@/services/BibleAudioScrubGesture';
import { BibleAudioSeekController } from '@/services/BibleAudioSeekController';
import { getBookPillAbbreviation } from '@/services/BibleBookAbbreviations';
import { loadBibleChapterWithRetry } from '@/services/BibleChapterLoader';
import {
  formatBookReference,
  formatChapterTitle,
  formatTwoLanguageName,
  getBookPillName,
  getPickerItemName,
  getSearchBooks,
  type TwoLanguageName,
} from '@/services/BibleNames';
import {
  getParallelStructuralContent,
  getParallelVerseTexts,
  indexChapterVerses,
} from '@/services/BibleDualLanguage';
import {
  isChineseBibleTranslation,
} from '@/services/BiblePinyinService';
import {
  getCenteredVerseScrollY,
  getChapterLoadKey,
  getTopVisibleVerse,
  getTranslationSwitchPosition,
  isNewReaderLink,
  isSameChapter,
  type BibleReaderPosition,
} from '@/services/BibleReaderPosition';
import {
  openBibleRequestEmail,
  openURL,
  TECHNOLOGY_EMAIL,
} from '@/constants/ExternalLinks';
import * as BibleService from '@/services/BibleService';
import type { BibleSearchOptions } from '@/hooks/useBibleSearch';
import {
  getSavedVerseKey,
  groupSavedVerses,
  loadSavedVerses,
  SavedVerseGroup,
  SavedVerseReference,
  SavedVerseSort,
  storeSavedVerses,
} from '@/services/SavedVersesService';
import {
  getScreenshotPopup,
  isScreenshotPlay,
  recordForScreenshot,
} from '@/services/ScreenshotRoute';
import { useNavigationStyles } from '@/styles/NavigationStyles';
import { keepLeadingNumber } from '@/constants/LineBreaks';
import { getHymnsForVerse } from '@/features/hymnal/HymnScripture';
import { HYMNALS } from '@/features/hymnal/Hymnals';
import { getPopupSurfaceStyle, getPopupWidthStyle, usePopupMaxHeight } from '@/styles/PopupStyles';
import { getVerseNumberColumnWidth } from '@/styles/ReaderStyles';
import {
  createReaderStyles,
  getBibleDockLayout,
  getBibleDockViewportLayout,
  getBulletinVerseScrollOffset,
  getDockPillGrowth,
  getAudioControlRowLayout,
  getDockPillLabels,
  getDockPillPaddingHorizontal,
  MIN_TAP_TARGET,
} from '@/styles/ReaderStyles';

const FOOTER_PADDING_GUTTER = 34;
// The floating dock card's widest, on a tablet: room for the pills' tablet
// proportions (getDockPillGrowth) without spanning a wide column.
const DOCK_CARD_MAX_WIDTH = 640;
// Native expo-audio owns one active player. The web adapter may warm one
// immediate next chapter, but native preload downloads an entire file on
// Android, which is too memory-heavy for long Bible chapters.
const NATIVE_AUDIO_FORWARD_BUFFER_SECONDS = 30;
// The status subscription re-renders the whole Bible reader. Keep this low
// frequency so native text drawing cannot compete with playback on phones.
const NATIVE_AUDIO_STATUS_UPDATE_INTERVAL_MS = 1_000;
const NATIVE_AUDIO_AUTOPLAY_RETRY_MS = 2_000;
const NATIVE_AUDIO_RECOVERY_MS = 5_000;
type SleepTimerSetting = BibleAudioSleepTimerSetting;

const BIBLE_TRANS_KEY = BibleService.BIBLE_TRANSLATION_STORAGE_KEY;
const BIBLE_BOOK_KEY = 'user-bible-book';
const BIBLE_CHAPTER_KEY = 'user-bible-chapter';
// Keep jumped-to verses below the translation/menu controls instead of
// positioning them flush against the top edge of the reader.
const VERSE_SCROLL_TOP_OFFSET = 96;
// How many times, 250 ms apart, to look for a linked verse's position: 5 s.
const VERSE_LAYOUT_ATTEMPTS = 20;
// How long after a scroll by hand the reader goes back to the verse being read.
const READING_VERSE_FOLLOW_RESUME_MS = 5000;
const BIBLE_AUDIO_READERS_KEY = BIBLE_AUDIO_READERS_STORAGE_KEY;
const BIBLE_AUDIO_SOURCES_KEY = 'user-bible-audio-sources';
const BIBLE_SHOW_PINYIN_KEY = 'user-bible-show-pinyin';
const BIBLE_DUAL_LANGUAGE_KEY = 'user-bible-dual-language';
const BIBLE_READ_CHINESE_VERSE_KEY = 'user-bible-read-chinese-verse';
const BIBLE_SUPPORTING_TRANSLATION_KEY = 'user-bible-supporting-translation';
const SUPERSCRIPT_MARKER_PATTERN = /([⁰¹²³⁴⁵⁶⁷⁸⁹⁺]+)/g;

const getAudioReaderLabel = (reader: string) =>
  reader
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toLocaleUpperCase() + part.slice(1))
    .join(' ');

type SavedVerseDisplay = SavedVerseGroup & {
  /** The book and verses, as services/BibleNames.ts names them (#723). */
  reference: string;
  text?: string;
};

const getSavedVerseRangeLabel = (
  verse: Pick<SavedVerseGroup, 'verseStart' | 'verseEnd'>,
) =>
  verse.verseStart === verse.verseEnd
    ? String(verse.verseStart)
    : `${verse.verseStart}-${verse.verseEnd}`;

const savedChapterCache = new Map<string, Promise<BibleService.TranslationBookChapter>>();

const getSavedChapter = (translationId: string, bookId: string, chapter: number) => {
  const cacheKey = `${translationId}:${bookId}:${chapter}`;
  let request = savedChapterCache.get(cacheKey);
  if (!request) {
    request = BibleService.fetchChapter(translationId, bookId, chapter).catch((error) => {
      savedChapterCache.delete(cacheKey);
      throw error;
    });
    savedChapterCache.set(cacheKey, request);
  }
  return request;
};

const uiLabels = {
  en: {
    translation: 'Reader languages',
    book: 'Book',
    chapter: 'Chapter',
    verse: 'Verse',
    verseShort: 'Vs.',
    bible: 'Bible',
    footnote: 'Footnote',
    hebrewSubtitle: 'Hebrew (Original)',
    hebrewAramaicOriginal: 'Hebrew / Aramaic (Original)',
    greekOriginal: 'Koine Greek (Original)',
    loadingOriginal: 'Loading original-language text…',
    originalUnavailable: 'Original-language text is unavailable.',
    source: 'Source',
    prevChapter: 'Prev',
    nextChapter: 'Next',
    share: 'Share Verse',
    cancel: 'Cancel',
    closeAction: 'Close',
    shareAction: 'Share',
    saveAction: 'Save',
    removeAction: 'Remove',
    savedVerses: 'Saved Verses',
    savedVersesSubtitle: 'Shown in {translation}',
    noSavedVerses: 'Your saved verses will appear here.',
    sortRecentlySaved: 'Recently saved',
    sortBibleOrder: 'Bible order',
    selectedVersesLabel: (count: number) =>
      count === 1 ? '1 verse selected' : `${count} verses selected`,
    verseInteractionHint: 'Tap a verse for details • Press and hold to select',
    hymnsAction: (count: number) => (count === 1 ? 'Hymn' : 'Hymns'),
    verseHymnsTitle: 'Hymns on this verse',
    verseHymnHint: 'Opens the hymn in the hymnal',
    // Only a verse with 5 or more hymns has it (#870).
    showAllHymns: (count: number) => `Show all ${count} hymns`,
    audioPlayer: 'Bible audio',
    audio: 'Audio',
    narrator: 'Narrator',
    audioLanguage: 'Audio language',
    mandarin: 'Mandarin',
    cantonese: 'Cantonese',
    wordByWord: 'Word by word',
    readChineseVerse: 'Read the Chinese verse first',
    readChineseVerseHelp:
      'Turn this off to hear only the words, each with its English, and then the English verse. A chapter’s first verse is always read.',
    cantoneseAudioCredit: 'Cantonese audio: WordProject (wordproject.org)',
    spanishAudioCredit: 'Spanish audio: WordProject (wordproject.org)',
    chooseNarrator: 'Choose narrator',
    audioSettings: 'Audio settings',
    audioSource: 'Preferred source',
    backgroundPlayback: 'Background playback on Android',
    backgroundPlaybackHelp: 'Fix interrupted background playback',
    backgroundAudioTitle: 'Experiencing interrupted audio?',
    backgroundAudioBody:
      'Android may pause browser audio after the screen locks. For more reliable playback, allow {browser} to use battery in the background.',
    backgroundAudioSteps:
      'Open Android Settings → Apps → {browser} → App battery usage (or Battery) → Allow background usage → Unrestricted. Setting names vary by phone.',
    backgroundAudioNetworkNote:
      'Adaptive Connectivity and automatic mobile-network switching do not need to be changed for this fix.',
    notNow: 'Not now',
    openBrowserSettings: 'Open Android app settings',
    settingsFallback:
      'If Android does not open the browser settings, follow the steps above.',
    audioUnavailable: 'Audio unavailable for this chapter',
    back10: 'Back 10 seconds',
    forward30: 'Forward 30 seconds',
    sleepTimer: 'Sleep timer',
    timerOff: 'Off',
    minutes: '{n} minutes',
    oneHour: '1 hour',
    twoHours: '2 hours',
    endOfChapter: 'End of chapter',
    endOfBook: 'End of book',
    previousChapter: 'Previous chapter',
    nextChapterA11y: 'Next chapter',
    pinyin: 'Pinyin',
    showPinyin: 'Show pinyin above Chinese',
    pinyinHelp: 'Generated on this device for Chinese learning translations.',
    requestTranslation: 'Want another Bible translation or language? Email',
    requestTranslationPrompt: 'Which Bible translation or language would you like in the app?\n\n',
    dualLanguage: 'Dual-language reading',
    dualLanguageHelp: 'Show a supporting translation beneath each verse.',
    dualLanguageAlways:
      'Always on in this Bible, which has the English verse under each one. Your setting for the other Bibles stays the same.',
    wordByWordEditions: 'Machine-Translated Words',
    wordByWordNote:
      'The computer adds English to each word.\nFor learning English only; not a Bible translation.',
    primaryTranslation: 'Primary',
    primaryTranslationHelp: 'Larger text and the default audio.',
    supportingTranslation: 'Supporting',
    supportingTranslationHelp: 'Smaller text for comparison.',
    en: 'English',
    zh: 'Traditional Chinese',
    'zh-cn': 'Simplified Chinese',
    es: 'Spanish',
  },
  zh: {
    translation: '閱讀語言',
    book: '書卷',
    chapter: '章節',
    verse: '節',
    verseShort: '節',
    bible: '聖經',
    footnote: '腳注',
    hebrewSubtitle: '希伯來語 (原文)',
    hebrewAramaicOriginal: '希伯來語／亞蘭語（原文）',
    greekOriginal: '通用希臘語（原文）',
    loadingOriginal: '正在載入原文…',
    originalUnavailable: '無法載入原文。',
    source: '來源',
    prevChapter: '上一章',
    nextChapter: '下一章',
    share: '分享經文',
    cancel: '取消',
    closeAction: '關閉',
    shareAction: '分享',
    saveAction: '儲存',
    removeAction: '移除',
    savedVerses: '已儲存經文',
    savedVersesSubtitle: '以 {translation} 顯示',
    noSavedVerses: '您儲存的經文會顯示在這裡。',
    sortRecentlySaved: '最近儲存',
    sortBibleOrder: '聖經順序',
    selectedVersesLabel: (count: number) => `已選取 ${count} 節經文`,
    verseInteractionHint: '點按經文查看詳情 • 長按以選取',
    hymnsAction: () => '詩歌',
    verseHymnsTitle: '這節經文的詩歌',
    verseHymnHint: '在詩歌本中開啟這首詩歌',
    showAllHymns: (count: number) => `顯示全部 ${count} 首詩歌`,
    audioPlayer: '聖經有聲書',
    audio: '有聲書',
    narrator: '朗讀者',
    audioLanguage: '朗讀語言',
    mandarin: '國語',
    cantonese: '粵語',
    wordByWord: '逐字',
    readChineseVerse: '先讀中文經文',
    readChineseVerseHelp: '關閉後，只讀每個詞和它的英文，再讀英文經文。每章第一節一律先讀中文。',
    cantoneseAudioCredit: '粵語錄音：WordProject (wordproject.org)',
    spanishAudioCredit: '西班牙語錄音：WordProject (wordproject.org)',
    chooseNarrator: '選擇朗讀者',
    audioSettings: '有聲書設定',
    audioSource: '優先音源',
    backgroundPlayback: 'Android 背景播放',
    backgroundPlaybackHelp: '修正背景播放中斷',
    backgroundAudioTitle: '有聲聖經播放中斷嗎？',
    backgroundAudioBody:
      'Android 可能會在鎖定螢幕後暫停瀏覽器音訊。若要提高播放穩定性，請允許 {browser} 在背景使用電池。',
    backgroundAudioSteps:
      '開啟 Android「設定」→「應用程式」→「{browser}」→「應用程式耗電量」（或「電池」）→「允許背景使用」→「不受限制」。不同手機的名稱可能略有不同。',
    backgroundAudioNetworkNote: '此修正不需要更改「自動調整連線」或自動切換行動網路。',
    notNow: '稍後',
    openBrowserSettings: '開啟 Android 應用程式設定',
    settingsFallback: '如果 Android 沒有開啟瀏覽器設定，請依照上方步驟操作。',
    audioUnavailable: '此章節沒有有聲版本',
    back10: '後退 10 秒',
    forward30: '前進 30 秒',
    sleepTimer: '睡眠定時器',
    timerOff: '關閉',
    minutes: '{n} 分鐘',
    oneHour: '1 小時',
    twoHours: '2 小時',
    endOfChapter: '本章結束',
    endOfBook: '本卷結束',
    previousChapter: '上一章',
    nextChapterA11y: '下一章',
    pinyin: '拼音',
    showPinyin: '在中文上方顯示拼音',
    pinyinHelp: '在此裝置上為中文學習譯本自動產生。',
    requestTranslation: '想要其他聖經譯本或語言？請寫信至',
    requestTranslationPrompt: '您希望 App 加入哪個聖經譯本或語言？\n\n',
    dualLanguage: '雙語閱讀',
    dualLanguageHelp: '在每節經文下方顯示輔助譯本。',
    dualLanguageAlways: '此版本每節經文下方都有英文經文，所以一律開啟。其他譯本的設定不變。',
    wordByWordEditions: '逐字機器翻譯',
    // Broken by hand, so its two lines centre well.
    wordByWordNote: '電腦為每個詞配上英文，\n僅供學習英文，不是聖經譯本。',
    primaryTranslation: '主要譯本',
    primaryTranslationHelp: '較大字體和預設有聲書。',
    supportingTranslation: '輔助譯本',
    supportingTranslationHelp: '較小字體方便對照。',
    en: '英文',
    zh: '繁體中文',
    'zh-cn': '簡體中文',
    es: '西班牙文',
  },
  'zh-cn': {
    translation: '阅读语言',
    book: '书卷',
    chapter: '章节',
    verse: '节',
    verseShort: '节',
    bible: '圣经',
    footnote: '脚注',
    hebrewSubtitle: '希伯来语 (原文)',
    hebrewAramaicOriginal: '希伯来语／亚兰语（原文）',
    greekOriginal: '通用希腊语（原文）',
    loadingOriginal: '正在加载原文…',
    originalUnavailable: '无法加载原文。',
    source: '来源',
    prevChapter: '上一章',
    nextChapter: '下一章',
    share: '分享经文',
    cancel: '取消',
    closeAction: '关闭',
    shareAction: '分享',
    saveAction: '保存',
    removeAction: '移除',
    savedVerses: '已保存经文',
    savedVersesSubtitle: '以 {translation} 显示',
    noSavedVerses: '您保存的经文会显示在这里。',
    sortRecentlySaved: '最近保存',
    sortBibleOrder: '圣经顺序',
    selectedVersesLabel: (count: number) => `已选择 ${count} 节经文`,
    verseInteractionHint: '点击经文查看详情 • 长按以选择',
    hymnsAction: () => '诗歌',
    verseHymnsTitle: '这节经文的诗歌',
    verseHymnHint: '在诗歌本中打开这首诗歌',
    showAllHymns: (count: number) => `显示全部 ${count} 首诗歌`,
    audioPlayer: '圣经有声书',
    audio: '有声书',
    narrator: '朗读者',
    audioLanguage: '朗读语言',
    mandarin: '国语',
    cantonese: '粤语',
    wordByWord: '逐字',
    readChineseVerse: '先读中文经文',
    readChineseVerseHelp: '关闭后，只读每个词和它的英文，再读英文经文。每章第一节一律先读中文。',
    cantoneseAudioCredit: '粤语录音：WordProject (wordproject.org)',
    spanishAudioCredit: '西班牙语录音：WordProject (wordproject.org)',
    chooseNarrator: '选择朗读者',
    audioSettings: '有声书设置',
    audioSource: '优先音源',
    backgroundPlayback: 'Android 后台播放',
    backgroundPlaybackHelp: '修复后台播放中断',
    backgroundAudioTitle: '有声圣经播放中断吗？',
    backgroundAudioBody:
      'Android 可能会在锁定屏幕后暂停浏览器音频。若要提高播放稳定性，请允许 {browser} 在后台使用电池。',
    backgroundAudioSteps:
      '打开 Android“设置”→“应用”→“{browser}”→“应用耗电量”（或“电池”）→“允许后台使用”→“不受限制”。不同手机的名称可能略有不同。',
    backgroundAudioNetworkNote: '此修复不需要更改“自适应连接”或自动切换移动网络。',
    notNow: '稍后',
    openBrowserSettings: '打开 Android 应用设置',
    settingsFallback: '如果 Android 没有打开浏览器设置，请按照上方步骤操作。',
    audioUnavailable: '此章节没有有声版本',
    back10: '后退 10 秒',
    forward30: '前进 30 秒',
    sleepTimer: '睡眠定时器',
    timerOff: '关闭',
    minutes: '{n} 分钟',
    oneHour: '1 小时',
    twoHours: '2 小时',
    endOfChapter: '本章结束',
    endOfBook: '本卷结束',
    previousChapter: '上一章',
    nextChapterA11y: '下一章',
    pinyin: '拼音',
    showPinyin: '在中文上方显示拼音',
    pinyinHelp: '在此设备上为中文学习译本自动生成。',
    requestTranslation: '想要其他圣经译本或语言？请写信至',
    requestTranslationPrompt: '您希望 App 加入哪个圣经译本或语言？\n\n',
    dualLanguage: '双语阅读',
    dualLanguageHelp: '在每节经文下方显示辅助译本。',
    dualLanguageAlways: '此版本每节经文下方都有英文经文，所以始终开启。其他译本的设置不变。',
    wordByWordEditions: '逐字机器翻译',
    wordByWordNote: '电脑为每个词配上英文，\n仅供学习英文，不是圣经译本。',
    primaryTranslation: '主要译本',
    primaryTranslationHelp: '较大字体和默认有声书。',
    supportingTranslation: '辅助译本',
    supportingTranslationHelp: '较小字体方便对照。',
    en: '英文',
    zh: '繁体中文',
    'zh-cn': '简体中文',
    es: '西班牙文',
  },
  es: {
    translation: 'Idiomas de lectura',
    book: 'Libro',
    chapter: 'Capítulo',
    verse: 'Versículo',
    verseShort: 'Vers.',
    bible: 'Biblia',
    footnote: 'Footnote',
    hebrewSubtitle: 'Hebreo (Original)',
    hebrewAramaicOriginal: 'Hebreo / arameo (original)',
    greekOriginal: 'Griego koiné (original)',
    loadingOriginal: 'Cargando texto original…',
    originalUnavailable: 'El texto original no está disponible.',
    source: 'Fuente',
    prevChapter: 'Anterior',
    nextChapter: 'Siguiente',
    share: 'Compartir Versículo',
    cancel: 'Cancelar',
    closeAction: 'Cerrar',
    shareAction: 'Compartir',
    saveAction: 'Guardar',
    removeAction: 'Quitar',
    savedVerses: 'Versículos guardados',
    savedVersesSubtitle: 'Mostrados en {translation}',
    noSavedVerses: 'Tus versículos guardados aparecerán aquí.',
    sortRecentlySaved: 'Guardados recientemente',
    sortBibleOrder: 'Orden bíblico',
    selectedVersesLabel: (count: number) =>
      count === 1 ? '1 versículo seleccionado' : `${count} versículos seleccionados`,
    verseInteractionHint:
      'Toca un versículo para ver detalles • Mantén pulsado para seleccionar',
    hymnsAction: (count: number) => (count === 1 ? 'Himno' : 'Himnos'),
    verseHymnsTitle: 'Himnos de este versículo',
    verseHymnHint: 'Abre el himno en el himnario',
    showAllHymns: (count: number) => `Ver los ${count} himnos`,
    audioPlayer: 'Audio de la Biblia',
    audio: 'Audio',
    narrator: 'Narrador',
    audioLanguage: 'Idioma del audio',
    mandarin: 'Mandarín',
    cantonese: 'Cantonés',
    wordByWord: 'Palabra por palabra',
    readChineseVerse: 'Leer primero el versículo en chino',
    readChineseVerseHelp:
      'Desactívelo para oír solo las palabras, cada una con su inglés, y luego el versículo en inglés. El primer versículo del capítulo siempre se lee.',
    cantoneseAudioCredit: 'Audio en cantonés: WordProject (wordproject.org)',
    spanishAudioCredit: 'Audio en español: WordProject (wordproject.org)',
    chooseNarrator: 'Elegir narrador',
    audioSettings: 'Ajustes de audio',
    audioSource: 'Fuente preferida',
    backgroundPlayback: 'Reproducción en segundo plano en Android',
    backgroundPlaybackHelp: 'Corregir interrupciones en segundo plano',
    backgroundAudioTitle: '¿Se interrumpe el audio?',
    backgroundAudioBody:
      'Android puede pausar el audio del navegador al bloquear la pantalla. Para una reproducción más estable, permite que {browser} use la batería en segundo plano.',
    backgroundAudioSteps:
      'Abre Ajustes de Android → Aplicaciones → {browser} → Uso de batería de la aplicación (o Batería) → Permitir uso en segundo plano → Sin restricciones. Los nombres varían según el teléfono.',
    backgroundAudioNetworkNote:
      'No es necesario cambiar la Conectividad adaptativa ni el cambio automático a la red móvil.',
    notNow: 'Ahora no',
    openBrowserSettings: 'Abrir ajustes de aplicaciones',
    settingsFallback:
      'Si Android no abre los ajustes del navegador, sigue los pasos anteriores.',
    audioUnavailable: 'Audio no disponible para este capítulo',
    back10: 'Retroceder 10 segundos',
    forward30: 'Avanzar 30 segundos',
    sleepTimer: 'Temporizador',
    timerOff: 'Desactivado',
    minutes: '{n} minutos',
    oneHour: '1 hora',
    twoHours: '2 horas',
    endOfChapter: 'Fin del capítulo',
    endOfBook: 'Fin del libro',
    previousChapter: 'Capítulo anterior',
    nextChapterA11y: 'Capítulo siguiente',
    pinyin: 'Pinyin',
    showPinyin: 'Mostrar pinyin sobre el chino',
    pinyinHelp: 'Generado en este dispositivo para traducciones de aprendizaje en chino.',
    requestTranslation: '¿Quiere otra traducción o idioma de la Biblia? Escriba a',
    requestTranslationPrompt: '¿Qué traducción o idioma de la Biblia le gustaría en la app?\n\n',
    dualLanguage: 'Lectura bilingüe',
    dualLanguageHelp: 'Muestra una traducción de apoyo debajo de cada versículo.',
    dualLanguageAlways:
      'Siempre activada en esta Biblia, que lleva el versículo en inglés debajo de cada uno. El ajuste de las demás Biblias no cambia.',
    wordByWordEditions: 'Palabras traducidas automáticamente',
    wordByWordNote:
      'La computadora añade el inglés a cada palabra.\nSolo para aprender inglés; no es una traducción de la Biblia.',
    primaryTranslation: 'Principal',
    primaryTranslationHelp: 'Texto más grande y audio predeterminado.',
    supportingTranslation: 'De apoyo',
    supportingTranslationHelp: 'Texto más pequeño para comparar.',
    en: 'Inglés',
    zh: 'Chino tradicional',
    'zh-cn': 'Chino simplificado',
    es: 'Español',
  },
};

export default function BibleScreen() {
  const theme = useAppTheme();
  const { textScale } = useTextSize();
  const {
    fontScale: osFontScale,
    height: viewportHeight,
    width: viewportWidth,
  } = useWindowDimensions();
  const NavigationStyles = useNavigationStyles();
  const ReaderStyles = useMemo(() => createReaderStyles(textScale), [textScale]);
  const bibleUiTextScale = getBibleReaderUiTextScale(textScale);
  const styles = useMemo(
    () => createStyles(textScale, bibleUiTextScale),
    [bibleUiTextScale, textScale],
  );
  // The dock's controls follow the system text size only up to the header's
  // cap, so "Psalms", the chapter, and "Verse" fit at the largest sizes (#376).
  // Their text passes the same cap to React Native. The Bible text itself
  // follows the system size in full.
  const dockTextScale = Math.max(1, bibleUiTextScale * getHeaderFontScale(osFontScale));
  // The text's column on a wide screen (#324), widening with the app's text
  // size and the device's. A tablet gets margins beside the text too: a phone's
  // 4 points left the text against the screen's edge once the column filled it.
  const columnScale = textScale * osFontScale;
  const readingColumnStyle = useMemo(
    () => [
      contentColumnStyle(columnScale),
      viewportWidth > CONTENT_MAX_WIDTH ? { paddingLeft: 24, paddingRight: 24 } : null,
    ],
    [columnScale, viewportWidth],
  );
  const measuredBottomTabHeight = useBottomTabHeight();
  // The dock is a card floating above the tab bar's capsule (#589), as iOS
  // puts a player above its tab bar: at least as wide as the capsule, and at
  // most the content column or DOCK_CARD_MAX_WIDTH.
  const dockCardWidth = Math.min(
    viewportWidth - 32,
    Math.max(getCapsuleTabBarWidth(viewportWidth), Math.min(getContentWidth(viewportWidth, columnScale), DOCK_CARD_MAX_WIDTH)),
  );
  const dockLayout = useMemo(
    () => getBibleDockLayout(dockCardWidth, dockTextScale),
    [columnScale, dockCardWidth, dockTextScale, viewportWidth],
  );
  // When the book, chapter, and verse pills can't all fit in full, the verse
  // pill says "Vs." rather than "Verse", then the pills drop their chevrons,
  // and only then does the book pill show the book's abbreviation, so the book
  // is always named (#376, #681). Hidden copies measure each pill in full,
  // with its chevron, so what they measure doesn't change with the choice. The
  // chapter's copy measures its number alone: on a wide row the pills share its
  // spare room (getDockPillGrowth).
  const [dockPillsWidth, setDockPillsWidth] = useState(0);
  const [bookPillWidth, setBookPillWidth] = useState(0);
  const [shortBookPillWidth, setShortBookPillWidth] = useState(0);
  const [chapterLabelWidth, setChapterLabelWidth] = useState(0);
  const [versePillWidth, setVersePillWidth] = useState(0);
  const [shortVersePillWidth, setShortVersePillWidth] = useState(0);
  const dockPillGrowth = getDockPillGrowth(dockPillsWidth);
  const dockPillLabels = getDockPillLabels({
    rowWidth: dockPillsWidth,
    bookPillWidth,
    shortBookPillWidth,
    chapterPillWidth: chapterLabelWidth,
    versePillWidth,
    shortVersePillWidth,
  });
  const shortVerseLabel = dockPillLabels.shortVerse;
  // The audio row's five buttons narrow their gaps, then shrink, when the card
  // is too narrow for them (#681). The row is the card less the audio dock's
  // 12 points a side and the card's border.
  const audioRowLayout = getAudioControlRowLayout({
    rowWidth: dockCardWidth - 2 * 12 - 2,
    sideButtonSize: dockLayout.stackControls ? Math.max(48, dockLayout.controlHeight) : 48,
    iconSize: scaleTypographyMetric(26, bibleUiTextScale),
  });
  const audioSideButtonStyle = {
    borderRadius: audioRowLayout.sideButtonSize / 2,
    height: audioRowLayout.sideButtonSize,
    width: audioRowLayout.sideButtonSize,
  };
  const insets = useSafeAreaInsets();
  const headerHeight = useGlobalHeaderHeight(true);
  const fullscreenEdgeInset =
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    window.matchMedia('(display-mode: fullscreen)').matches
      ? 12
      : 0;
  const systemBottomInset = Math.max(insets.bottom, fullscreenEdgeInset);
  // The floating card keeps the capsule's gap from the bottom edge when the tab
  // bar hides, and sits CAPSULE_STACK_GAP above the capsule when it shows.
  const bottomDockInset = getCapsuleBottomGap(systemBottomInset);
  const bottomTabContentHeight =
    (measuredBottomTabHeight === null
      ? getBottomTabContentHeight(getBottomTabTextScale(textScale, osFontScale))
      : Math.max(0, measuredBottomTabHeight - bottomDockInset)) + CAPSULE_STACK_GAP;
  const { language, languageSelectionRevision } = useContext(LanguageContext);
  const { menuAnim, setMenuVisible: setGlobalMenuVisible } = useContext(UIStateContext);

  const {
    bookId: paramBookId,
    chapter: paramChapter,
    translationId: paramTransId,
    verseStart: paramVerseStart,
    verseEnd: paramVerseEnd,
    referenceRequest: paramReferenceRequest,
    backTo: paramBackTo,
    popup: paramPopup,
    play: paramPlay,
  } = useLocalSearchParams<{
    bookId?: string;
    chapter?: string;
    translationId?: string;
    verseStart?: string;
    verseEnd?: string;
    referenceRequest?: string;
    backTo?: string;
    popup?: string;
    play?: string;
  }>();

  const labels = uiLabels[language as keyof typeof uiLabels] || uiLabels.en;
  const translationParamSignature = paramTransId
    ? `${paramTransId}:${paramBookId || ''}:${paramChapter || ''}:${
        paramReferenceRequest || ''
      }`
    : null;
  const readerLinkSignature =
    paramBookId || paramChapter
      ? `${paramTransId || ''}:${paramBookId || ''}:${paramChapter || ''}:${
          paramReferenceRequest || ''
        }`
      : null;
  const scriptureParamSignature =
    paramBookId && paramChapter
      ? `${paramTransId || ''}:${paramBookId}:${paramChapter}:${paramVerseStart || ''}:${
          paramVerseEnd || ''
        }:${paramReferenceRequest || ''}`
      : null;
  const getTranslationLabel = (
    translation: (typeof BibleService.SUPPORTED_TRANSLATIONS)[number],
  ) => {
    const wordByWord = getWordByWordEdition(translation.id);
    if (wordByWord) return wordByWord.names[language] ?? wordByWord.names.en;
    if (translation.id === 'cmn_cuv') {
      if (language === 'zh') return 'CUV (和合本繁體)';
      if (language === 'zh-cn') return 'CUV (和合本繁体)';
    }
    if (translation.id === 'cmn_cu1') {
      if (language === 'zh') return 'CUVS (和合本簡體)';
      if (language === 'zh-cn') return 'CUVS (和合本简体)';
    }
    const translationLanguageLabel = {
      en: labels.en,
      es: labels.es,
      zh: labels.zh,
      'zh-cn': labels['zh-cn'],
    }[translation.lang];
    return `${translation.name} (${translationLanguageLabel})`;
  };
  const popupMaxHeight = usePopupMaxHeight();
  // ReaderStyles.modalContent's 20-point margin, held to the You tab's dialog
  // width on a wide screen (#324).
  const popupWidthStyle = useMemo(() => getPopupWidthStyle(viewportWidth - 40), [viewportWidth]);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const versePositions = useRef<Record<number, number>>({});
  const lastScrollY = useRef(0);
  const readerScrollY = useRef(0);
  // Each verse's last layout, for following the verse being read (#561).
  // Never cleared: each chapter load draws new verse rows (getChapterLoadKey),
  // and each overwrites its verse's entry once it's laid out.
  const verseLayouts = useRef<Record<number, { y: number; height: number }>>({});
  // Whether the reader follows the verse being read aloud (#561), and the
  // timer that starts following again after a scroll by hand.
  const followsReadingVerse = useRef(true);
  // Whether the reader's own following made the last scroll. That moves the
  // text, not the tab bar and audio controls, which stay under the finger.
  const followScrolled = useRef(false);
  const lastVerseSkipRef = useRef(0);
  const followResumeTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Selection state
  const [supportedTranslation, setSupportedTranslation] = useState(() => {
    const defaultId = BibleService.DEFAULT_TRANSLATION_MAP[language] || 'BSB';
    return (
      BibleService.SUPPORTED_TRANSLATIONS.find((t) => t.id === defaultId) ||
      BibleService.SUPPORTED_TRANSLATIONS[0]
    );
  });
  const [selectedSupportingTranslation, setSelectedSupportingTranslation] = useState(
    () => {
      const defaultId = BibleService.getDefaultSupportingTranslationId(language);
      return (
        BibleService.SUPPORTED_TRANSLATIONS.find((t) => t.id === defaultId) ||
        BibleService.SUPPORTED_TRANSLATIONS[0]
      );
    },
  );
  const [dualLanguageEnabled, setDualLanguageEnabled] = useState(true);
  const [book, setBook] = useState<BibleService.TranslationBook | null>(null);
  const [chapterNum, setChapterNum] = useState(1);
  // A word-by-word edition always has its own second Bible under each verse
  // (#935), which its recording reads too. The reader's dual-language choices
  // stay as they are for the other Bibles.
  const wordByWordEdition = getWordByWordEdition(supportedTranslation.id);
  const chosenSupportingTranslation = wordByWordEdition
    ? (BibleService.SUPPORTED_TRANSLATIONS.find(
        ({ id }) => id === wordByWordEdition.verseTranslationId,
      ) ?? selectedSupportingTranslation)
    : selectedSupportingTranslation;
  const isDualLanguage = !!wordByWordEdition || dualLanguageEnabled;
  const supportingTranslation =
    isDualLanguage && chosenSupportingTranslation.id !== supportedTranslation.id
      ? chosenSupportingTranslation
      : null;

  // Persistence state
  const [isPersistenceLoaded, setIsPersistenceLoaded] = useState(false);
  const initialBookId = useRef<string | null>(null);
  const handledLanguageSelectionRevision = useRef(languageSelectionRevision);
  const handledTranslationParamSignature = useRef<string | null>(null);
  const handledScriptureParamSignature = useRef<string | null>(null);
  const handledReaderLinkSignature = useRef<string | null>(null);
  const pendingTranslationSwitchPosition = useRef<BibleReaderPosition | null>(null);
  const pendingScriptureRange = useRef<{ start: number; end: number } | null>(null);

  // Data state
  const [books, setBooks] = useState<BibleService.TranslationBook[]>([]);
  const [chapterData, setChapterData] =
    useState<BibleService.TranslationBookChapter | null>(null);
  // Wide enough for the chapter's longest verse number (three digits in
  // Psalm 119), counting the system text size, which iOS applies to the digits
  // on top of the app's. A fixed width wrapped "14" onto two lines there.
  const verseNumberColumnWidth = useMemo(() => {
    const longestVerse = (chapterData?.chapter.content ?? []).reduce(
      (longest, item) => (item.type === 'verse' ? Math.max(longest, item.number) : longest),
      1,
    );
    return getVerseNumberColumnWidth(longestVerse, textScale, osFontScale);
  }, [chapterData, osFontScale, textScale]);
  // Each verse's words, in a word-by-word edition (#935), loaded with its chapter.
  const [chapterWords, setChapterWords] = useState<VerseWord[][] | null>(null);
  const [supportingChapterData, setSupportingChapterData] =
    useState<BibleService.TranslationBookChapter | null>(null);
  const supportingChapterLoadAttemptRef = useRef(0);
  const [selectedAudioReaders, setSelectedAudioReaders] = useState<
    Record<string, string>
  >({});
  const [selectedAudioSources, setSelectedAudioSources] = useState<
    Record<string, string>
  >({});
  const [showPinyin, setShowPinyin] = useState(false);
  // Whether a word-by-word recording reads each verse in Chinese before its words (#935).
  const [readsChineseVerse, setReadsChineseVerse] = useState(true);
  const [loading, setLoading] = useState(false);
  const [chapterReloadToken, setChapterReloadToken] = useState(0);
  const chapterLoadAttemptRef = useRef(0);
  const [savedVerses, setSavedVerses] = useState<SavedVerseReference[]>([]);
  const [savedVerseDisplays, setSavedVerseDisplays] = useState<SavedVerseDisplay[]>([]);
  const [savedVerseSort, setSavedVerseSort] = useState<SavedVerseSort>('recent');
  const [savedVersesLoading, setSavedVersesLoading] = useState(false);
  const [originalVerse, setOriginalVerse] =
    useState<BibleService.OriginalLanguageVerse | null>(null);
  const [originalVerseLoading, setOriginalVerseLoading] = useState(false);
  const [originalVerseError, setOriginalVerseError] = useState(false);
  const pendingSavedVerseScroll = useRef<number | null>(null);

  // Modal states
  const [modalType, setModalType] = useState<
    | 'translation'
    | 'book'
    | 'chapter'
    | 'verse'
    | 'verse-detail'
    | 'saved'
    | null
  >(null);
  const [selectedVerseNum, setSelectedVerseNum] = useState<number | null>(null);
  const [translationSelectionRole, setTranslationSelectionRole] = useState<
    'primary' | 'supporting'
  >('primary');

  // To prevent the "content flash" during modal dismissal
  const [lastActiveType, setLastActiveType] = useState<typeof modalType>(null);
  // The selection sheet's content, kept while it closes (#867). Saved verses
  // fill the screen instead (#750).
  const [lastSheetType, setLastSheetType] = useState<Exclude<typeof modalType, 'saved'>>(null);
  const sheetType = modalType && modalType !== 'saved' ? modalType : lastSheetType;

  // Multi-selection state
  const [selectedVerses, setSelectedVerses] = useState<Set<number>>(new Set());
  const toggleVerseSelection = (num: number) => {
    setSelectedVerses((prev) => {
      const next = new Set(prev);
      if (next.has(num)) {
        next.delete(num);
      } else {
        next.add(num);
      }
      return next;
    });
  };
  const clearSelection = () => setSelectedVerses(new Set());
  const isSelectionActive = selectedVerses.size > 0;

  useEffect(() => {
    if (isSelectionActive) setGlobalMenuVisible(true);
  }, [isSelectionActive, setGlobalMenuVisible]);

  // Load selection from storage on mount
  useEffect(() => {
    const loadSelection = async () => {
      try {
        const [
          savedTransId,
          savedBookId,
          savedChap,
          savedAudioReaders,
          savedAudioSources,
          storedVerses,
          savedShowPinyin,
          savedSupportingTranslationId,
          savedDualLanguage,
          savedReadChineseVerse,
        ] = await Promise.all([
          AsyncStorage.getItem(BIBLE_TRANS_KEY),
          AsyncStorage.getItem(BIBLE_BOOK_KEY),
          AsyncStorage.getItem(BIBLE_CHAPTER_KEY),
          AsyncStorage.getItem(BIBLE_AUDIO_READERS_KEY),
          AsyncStorage.getItem(BIBLE_AUDIO_SOURCES_KEY),
          loadSavedVerses(),
          AsyncStorage.getItem(BIBLE_SHOW_PINYIN_KEY),
          AsyncStorage.getItem(BIBLE_SUPPORTING_TRANSLATION_KEY),
          AsyncStorage.getItem(BIBLE_DUAL_LANGUAGE_KEY),
          AsyncStorage.getItem(BIBLE_READ_CHINESE_VERSE_KEY),
        ]);

        if (savedTransId) {
          const trans = BibleService.SUPPORTED_TRANSLATIONS.find(
            (t) => t.id === savedTransId,
          );
          if (trans) setSupportedTranslation(trans);
        }
        if (savedBookId) initialBookId.current = savedBookId;
        if (savedChap) setChapterNum(parseInt(savedChap, 10));
        if (savedAudioReaders) {
          const parsedAudioReaders = JSON.parse(savedAudioReaders);
          if (
            parsedAudioReaders &&
            typeof parsedAudioReaders === 'object' &&
            !Array.isArray(parsedAudioReaders)
          ) {
            setSelectedAudioReaders(parsedAudioReaders);
          }
        }
        if (savedAudioSources) {
          const parsedAudioSources = JSON.parse(savedAudioSources);
          if (
            parsedAudioSources &&
            typeof parsedAudioSources === 'object' &&
            !Array.isArray(parsedAudioSources)
          ) {
            setSelectedAudioSources(parsedAudioSources);
          }
        }
        if (savedShowPinyin !== null) {
          setShowPinyin(savedShowPinyin !== 'false');
        }
        if (savedSupportingTranslationId) {
          const supporting = BibleService.SUPPORTED_TRANSLATIONS.find(
            (translation) => translation.id === savedSupportingTranslationId,
          );
          if (supporting) setSelectedSupportingTranslation(supporting);
        }
        if (savedDualLanguage !== null) {
          setDualLanguageEnabled(savedDualLanguage !== 'false');
        }
        setReadsChineseVerse(savedReadChineseVerse !== 'false');
        setSavedVerses(storedVerses);
      } catch (e) {
        console.error('Failed to load Bible selection:', e);
      } finally {
        setIsPersistenceLoaded(true);
      }
    };
    loadSelection();
  }, []);

  // Save selection whenever it changes
  useEffect(() => {
    if (!isPersistenceLoaded) return;

    const saveSelection = async () => {
      try {
        await AsyncStorage.setItem(BIBLE_TRANS_KEY, supportedTranslation.id);
        if (book) await AsyncStorage.setItem(BIBLE_BOOK_KEY, book.id);
        await AsyncStorage.setItem(BIBLE_CHAPTER_KEY, chapterNum.toString());
      } catch (e) {
        console.error('Failed to save Bible selection:', e);
      }
    };
    saveSelection();
  }, [supportedTranslation.id, book?.id, chapterNum, isPersistenceLoaded]);

  useEffect(() => {
    if (!isPersistenceLoaded) return;
    AsyncStorage.setItem(
      BIBLE_AUDIO_READERS_KEY,
      JSON.stringify(selectedAudioReaders),
    ).catch((e) => console.error('Failed to save Bible audio narrator:', e));
  }, [isPersistenceLoaded, selectedAudioReaders]);

  useEffect(() => {
    if (!isPersistenceLoaded) return;
    AsyncStorage.setItem(
      BIBLE_AUDIO_SOURCES_KEY,
      JSON.stringify(selectedAudioSources),
    ).catch((e) => console.error('Failed to save Bible audio source:', e));
  }, [isPersistenceLoaded, selectedAudioSources]);

  useEffect(() => {
    if (!isPersistenceLoaded) return;
    AsyncStorage.setItem(BIBLE_SHOW_PINYIN_KEY, String(showPinyin)).catch((e) =>
      console.error('Failed to save Bible pinyin preference:', e),
    );
  }, [isPersistenceLoaded, showPinyin]);

  useEffect(() => {
    if (!isPersistenceLoaded) return;
    AsyncStorage.setItem(BIBLE_READ_CHINESE_VERSE_KEY, String(readsChineseVerse)).catch((e) =>
      console.error('Failed to save whether the Chinese verse is read:', e),
    );
  }, [isPersistenceLoaded, readsChineseVerse]);

  useEffect(() => {
    if (!isPersistenceLoaded) return;
    Promise.all([
      AsyncStorage.setItem(
        BIBLE_SUPPORTING_TRANSLATION_KEY,
        selectedSupportingTranslation.id,
      ),
      AsyncStorage.setItem(BIBLE_DUAL_LANGUAGE_KEY, String(dualLanguageEnabled)),
    ]).catch((e) => console.error('Failed to save Bible dual-language preferences:', e));
  }, [dualLanguageEnabled, isPersistenceLoaded, selectedSupportingTranslation.id]);

  // An app-language choice takes precedence over any Bible translation chosen
  // before it. A later translation choice in this reader is persisted normally
  // and remains in effect until the next app-language choice.
  useEffect(() => {
    if (
      !isPersistenceLoaded ||
      handledLanguageSelectionRevision.current === languageSelectionRevision
    ) {
      return;
    }

    handledLanguageSelectionRevision.current = languageSelectionRevision;
    // Consume any parameters belonging to the route that was already open. They
    // must not undo this newer app-language selection when the books reload.
    handledTranslationParamSignature.current = translationParamSignature;
    const defaultTranslationId = BibleService.DEFAULT_TRANSLATION_MAP[language] || 'BSB';
    const defaultTranslation = BibleService.SUPPORTED_TRANSLATIONS.find(
      (translation) => translation.id === defaultTranslationId,
    );

    if (defaultTranslation) {
      setSupportedTranslation(defaultTranslation);
      const supportingId = BibleService.getDefaultSupportingTranslationId(language);
      const supportingTranslation = BibleService.SUPPORTED_TRANSLATIONS.find(
        (translation) => translation.id === supportingId,
      );
      if (supportingTranslation) setSelectedSupportingTranslation(supportingTranslation);
    }
  }, [
    language,
    languageSelectionRevision,
    isPersistenceLoaded,
    translationParamSignature,
  ]);

  // Reactive effect to sync state with navigation parameters (e.g., from Hymnal)
  useEffect(() => {
    if (!isPersistenceLoaded) return;

    if (!paramTransId) {
      handledTranslationParamSignature.current = null;
    } else if (handledTranslationParamSignature.current !== translationParamSignature) {
      handledTranslationParamSignature.current = translationParamSignature;
      const trans = BibleService.SUPPORTED_TRANSLATIONS.find(
        (t: any) => t.id === paramTransId,
      );
      if (trans && trans.id !== supportedTranslation.id) {
        setSupportedTranslation(trans);
      }
    }

    // A link opens its book and chapter once. The books reload after every
    // translation switch, and applying the link again then would undo the
    // reader's own navigation since the link was opened.
    if (!readerLinkSignature) {
      handledReaderLinkSignature.current = null;
      return;
    }
    if (!isNewReaderLink(readerLinkSignature, handledReaderLinkSignature.current)) return;
    handledReaderLinkSignature.current = readerLinkSignature;

    if (paramBookId) {
      // If the book is already in our current 'books' list, we can set it immediately.
      // While the list is still loading, initialBookId lets the fetchBooks effect pick it up.
      const matchingBook = books.find(
        (b: BibleService.TranslationBook) => b.id === paramBookId,
      );
      if (matchingBook) {
        if (matchingBook.id !== book?.id) {
          setBook(matchingBook);
        }
      } else if (books.length === 0) {
        initialBookId.current = paramBookId;
      }
    }

    if (paramChapter) {
      const chap = parseInt(paramChapter, 10);
      if (!isNaN(chap) && chap !== chapterNum) {
        setChapterNum(chap);
      }
    }
  }, [
    paramTransId,
    paramBookId,
    paramChapter,
    paramReferenceRequest,
    isPersistenceLoaded,
    books,
  ]);

  useEffect(() => {
    if (
      !isPersistenceLoaded ||
      !scriptureParamSignature ||
      handledScriptureParamSignature.current === scriptureParamSignature
    ) {
      return;
    }

    handledScriptureParamSignature.current = scriptureParamSignature;
    const start = Number(paramVerseStart);
    const requestedEnd = Number(paramVerseEnd);
    if (!Number.isInteger(start) || start < 1) {
      pendingScriptureRange.current = null;
      return;
    }

    pendingScriptureRange.current = {
      start,
      end: Number.isInteger(requestedEnd) && requestedEnd >= start ? requestedEnd : start,
    };
  }, [isPersistenceLoaded, scriptureParamSignature, paramVerseStart, paramVerseEnd]);

  // Keep the Bible dock visible at the bottom of the screen at all times.
  // We only animate the height so it "drops" down to the bottom when the tab bar hides.
  const dockTranslateY = 0;

  // Determine navigation boundaries
  const currentBookIdx = books.findIndex(
    (b: BibleService.TranslationBook) => b.id === book?.id,
  );
  const isFirstChapter = chapterNum === 1 && currentBookIdx === 0;
  const isLastChapter = !!(
    book &&
    chapterNum === book.numberOfChapters &&
    currentBookIdx === books.length - 1 &&
    currentBookIdx !== -1
  );

  // Audio playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  // Where the audio is, kept out of React state: the player reports it about
  // once a second, and only the time, the progress bar and the verse being
  // read need it, so the whole page needn't redraw (#906).
  const [audioPosition] = useState(createAudioPositionStore);
  const setAudioPositionMillis = audioPosition.set;
  const [audioDurationMillis, setAudioDurationMillis] = useState(0);
  const [sleepTimerSetting, setSleepTimerSetting] = useState<SleepTimerSetting>(null);
  const [sleepTimerVisible, setSleepTimerVisible] = useState(false);
  const [audioSettingsVisible, setAudioSettingsVisible] = useState(false);
  const [backgroundAudioGuidanceVisible, setBackgroundAudioGuidanceVisible] =
    useState(false);
  const [isScrubGestureActive, setIsScrubGestureActive] = useState(false);
  const scrubGestureRef = useRef(new BibleAudioScrubGesture());
  const [scrubPositionMillis, setScrubPositionMillis] = useState<number | null>(null);
  const audioPlayer = useBibleAudioPlayer(null, {
    updateInterval: NATIVE_AUDIO_STATUS_UPDATE_INTERVAL_MS,
    // Expo 58 keeps the iOS audio session and Android permanent audio focus
    // active through player pauses, finishes, and seek/buffer transitions.
    // We still call
    // setIsAudioActiveAsync(false) for deliberate app-level stops below.
    keepAudioSessionActive: true,
    preferredForwardBufferDuration: NATIVE_AUDIO_FORWARD_BUFFER_SECONDS,
  });
  // The page redraws only when more than the time changes. Every status, the
  // time included, goes to handleAudioStatus without a redraw (#906).
  const handleAudioStatusRef = useRef<(status: BibleAudioStatus) => void>(() => {});
  const [audioStatus, latestAudioStatus] = useBibleAudioShownStatus(audioPlayer, (status) =>
    handleAudioStatusRef.current(status),
  );
  const loadedAudioUrlRef = useRef<string | null>(null);
  // `isLoaded` briefly becomes false while ExoPlayer seeks into an unbuffered
  // range. Track whether this source has loaded at least once so a seek
  // rebuffer is not mistaken for a new source load.
  const audioSourceReadyRef = useRef(false);
  const pendingNativeAutoplayRef = useRef(false);
  const lastNativeAutoplayAttemptRef = useRef(0);
  // Whether the listener is listening: set by the play button and the audio
  // source controller, and shown by the player's line for no connection (#801).
  const nativePlaybackIntentRef = useRenderingRef(false);
  const nativeAutoplayRetryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nativeRecoveryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const preserveAudioOnNextRouteChangeRef = useRef(false);
  const lastSyncedAudioChapterRef = useRef<string | null>(null);
  const chapterAutoplayRetryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chapterAutoplayRetryCountRef = useRef(0);
  const isScrubbingRef = useRef(false);
  const seekController = useMemo(
    () => new BibleAudioSeekController(
      audioPlayer,
      setAudioPositionMillis,
      (error) => console.error('Audio seek error:', error),
    ),
    [audioPlayer],
  );
  useEffect(() => () => seekController.cancel(), [seekController]);
  const audioScrubberWidth = useRef(1);
  const sleepTimerSettingRef = useRef<SleepTimerSetting>(null);
  const sleepTimerTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const safePauseAudio = () => {
    try {
      audioPlayer.pause();
    } catch (error) {
      // expo-audio may release its native shared object before a delayed
      // timer/route cleanup reaches this component. Treat that as already
      // paused instead of surfacing a native cast error to the user.
      console.warn('Audio player was already released while pausing', error);
    }
  };
  // Explicit Play reacquires the session; ordinary seeks preserve it.
  const reactivateNativeAudioFocus = async () => {
    if (Platform.OS !== 'web') {
      await setIsAudioActiveAsync(true);
    }
    await configureBibleAudioPlayback();
  };
  // Gives the platform audio session/focus back only for an intentional stop.
  // A network buffer or ordinary external interruption must not call this.
  // The notification and earbuds can still play afterwards on Android (#804).
  const releaseNativeAudioFocus = () => {
    void releaseBibleAudioFocus(Platform.OS).catch((error) =>
      console.warn('Native Bible audio focus release failed:', error),
    );
  };
  const clearNativeRecoveryTimeout = () => {
    if (nativeRecoveryTimeoutRef.current) {
      clearTimeout(nativeRecoveryTimeoutRef.current);
      nativeRecoveryTimeoutRef.current = null;
    }
  };
  const clearNativeAutoplayRetryTimeout = () => {
    if (nativeAutoplayRetryTimeoutRef.current) {
      clearTimeout(nativeAutoplayRetryTimeoutRef.current);
      nativeAutoplayRetryTimeoutRef.current = null;
    }
  };
  const scheduleNativeAutoplayRetry = () => {
    if (
      Platform.OS === 'web' ||
      !nativePlaybackIntentRef.current ||
      !pendingNativeAutoplayRef.current ||
      isScrubbingRef.current ||
      nativeAutoplayRetryTimeoutRef.current
    ) {
      return;
    }

    nativeAutoplayRetryTimeoutRef.current = setTimeout(() => {
      nativeAutoplayRetryTimeoutRef.current = null;
      if (
        !nativePlaybackIntentRef.current ||
        !pendingNativeAutoplayRef.current ||
        isScrubbingRef.current
      ) {
        return;
      }

      const currentPlayerStatus = audioPlayer.currentStatus;
      if (currentPlayerStatus.isLoaded && currentPlayerStatus.duration > 0) {
        lastNativeAutoplayAttemptRef.current = Date.now();
        void configureBibleAudioPlayback()
          .then(() => {
            if (
              !nativePlaybackIntentRef.current ||
              isScrubbingRef.current ||
              seekController.isSeeking
            ) return;
            audioPlayer.play();
          })
          .catch((error) =>
            console.warn('Native Bible audio autoplay retry failed:', error),
          );
      }
      scheduleNativeAutoplayRetry();
    }, NATIVE_AUDIO_AUTOPLAY_RETRY_MS);
  };
  const backgroundAudioGuidanceCheckedRef = useRef(false);
  const [shouldAutoPlay, setShouldAutoPlay] = useState(false);
  const androidAudioBrowser = useMemo(() => getCurrentAndroidAudioBrowser(), []);
  const androidAudioBrowserName = androidAudioBrowser?.name || null;
  const chapterAudioLinks = chapterData?.thisChapterAudioLinks;
  // Ordering the URLs is metadata-only. The selected recording is still sent
  // to the playback engine only after the user presses Play.
  const audioReaderEntries = getOrderedBibleAudioReaders(
    supportedTranslation.id,
    chapterAudioLinks,
  );
  // Choices saved before CUV and CUVS shared one are still read.
  const audioReaderPreferenceKey = getAudioReaderPreferenceKey(
    supportedTranslation.id,
  );
  const savedAudioReader =
    selectedAudioReaders[audioReaderPreferenceKey] ??
    selectedAudioReaders[supportedTranslation.id];
  const selectedAudioReader = chapterAudioLinks?.[savedAudioReader]
    ? savedAudioReader
    : audioReaderEntries[0]?.[0];
  const selectedAudioSource = selectedAudioReader
    ? chapterAudioLinks?.[selectedAudioReader]
    : undefined;
  // The recording playing, for where it picks up after the app restarts
  // (#803): its narrator, which both CUV scripts share.
  const audioRecording = selectedAudioReader
    ? getBibleAudioNarrator(supportedTranslation.id, selectedAudioReader) ??
      `${supportedTranslation.id}:${selectedAudioReader}`
    : null;
  // The CUV recordings differ in spoken language, so the audio bar names the
  // selected language instead of showing a generic narrator icon.
  const selectedAudioLanguage = selectedAudioReader
    ? CUV_AUDIO_READERS[selectedAudioReader]
    : undefined;
  const getAudioLanguageMark = (reader: {
    traditional: string;
    simplified: string;
  }) =>
    getBibleTextId(supportedTranslation.id) === 'cmn_cu1' ? reader.simplified : reader.traditional;
  const wordProjectCredit = selectedAudioReader
    ? WORDPROJECT_CREDITS[selectedAudioReader]
    : undefined;
  const offersAudioLanguages = audioReaderEntries.some(
    ([reader]) => !!CUV_AUDIO_READERS[reader],
  );
  const rawSelectedAudioUrls = selectedAudioSource
    ? Array.isArray(selectedAudioSource)
      ? selectedAudioSource
      : [selectedAudioSource]
    : [];
  const audioSourcePreferenceKey = `${supportedTranslation.id}:${
    selectedAudioReader || 'default'
  }`;
  const availableAudioSources = rawSelectedAudioUrls.filter(
    (url, index, urls) =>
      urls.findIndex(
        (candidate) => getBibleAudioSourceId(candidate) === getBibleAudioSourceId(url),
      ) === index,
  );
  const savedAudioSource = selectedAudioSources[audioSourcePreferenceKey];
  const selectedAudioSourceId = availableAudioSources.some(
    (url) => getBibleAudioSourceId(url) === savedAudioSource,
  )
    ? savedAudioSource
    : availableAudioSources[0]
      ? getBibleAudioSourceId(availableAudioSources[0])
      : undefined;
  const streamedAudioUrls = prioritizeBibleAudioSource(
    rawSelectedAudioUrls,
    selectedAudioSourceId,
  );
  // A chapter the member downloaded for listening offline plays from the
  // phone first, whatever source is chosen (#556).
  const audioDownloadNarrator = getDownloadableBibleAudioNarrator(
    supportedTranslation.id,
    selectedAudioReader,
  );
  const downloadedAudioUri = useDownloadedChapterUri(
    audioDownloadNarrator,
    book?.id,
    chapterNum,
  );
  // When playback keeps stopping to load, the audio settings button points
  // the listener to Listen offline (#595).
  const downloadTip = useBibleAudioDownloadTip(
    audioDownloadNarrator,
    audioSettingsVisible,
    () => {
      const status = audioPlayer.currentStatus;
      return {
        listening: Platform.OS !== 'web' && nativePlaybackIntentRef.current,
        // Not `!playing`: Android reports a play the listener asked for as
        // playing while it loads.
        waiting: !isScrubbingRef.current && status.isBuffering,
        positionMillis: status.currentTime * 1000,
      };
    },
  );
  // While the phone has no connection and the chapter isn't downloaded, the
  // player says so in place of its progress bar (#801).
  const hasDownloadedBibleAudio = useDownloadedBibleAudioBytes() > 0;
  useEffect(() => {
    void loadBibleAudioOfflineTip();
  }, []);
  const [audioOfflinePopupVisible, setAudioOfflinePopupVisible] = useState(false);
  const audioOfflineCopy = getBibleAudioOfflineCopy(language);
  const audioOfflineLine = useBibleAudioOfflineLine({
    enabled: Platform.OS !== 'web',
    language,
    listening: nativePlaybackIntentRef.current,
    audible: audioStatus.playing && !audioStatus.isBuffering,
    downloaded: !!downloadedAudioUri,
    // The first drop shows the line's popup once by itself, for someone who
    // has never downloaded Bible audio (services/BibleAudioOfflineTip.ts).
    // The hook calls the newest render's onDrop, so its values are current.
    onDrop: () => {
      if (
        !audioDownloadNarrator ||
        !shouldShowBibleAudioOfflineTip({
          appActive: AppState.currentState === 'active',
          chapterDownloaded: !!downloadedAudioUri,
          hasEverDownloaded: hasDownloadedBibleAudio || hasHadBibleAudioDownloads(),
        })
      ) {
        return;
      }
      noteBibleAudioOfflineTipShown();
      logForAudioE2e('showing the one-time offline tip');
      setAudioOfflinePopupVisible(true);
    },
  });
  // Offline Bible Audio, showing the book being read, as Listen offline opens it.
  const openOfflineBibleAudio = () => {
    setAudioOfflinePopupVisible(false);
    router.push({
      pathname: '/you/audio-downloads',
      params: { backTo: '/bible', narrator: audioDownloadNarrator ?? '', bookId: book?.id ?? '' },
    } as any);
  };
  const [audioOfflineLineHeight, setAudioOfflineLineHeight] = useState(0);
  const audioSettingsScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrolledToDownloadTipRef = useRef(false);
  // The queue's chapters downloaded when playback started, so that a chapter
  // downloading meanwhile doesn't change one the native queue already holds.
  const queuedDownloadsRef = useRef<(bookId: string, chapter: number) => string | null>(() => null);
  const selectedAudioUrls = withDownloadedCopy(streamedAudioUrls, downloadedAudioUri);
  const selectedAudioUrlsRef = useRef(selectedAudioUrls);
  selectedAudioUrlsRef.current = selectedAudioUrls;

  // The verse being read aloud is marked while this chapter's recording is
  // loaded (#561). Changing narrator unloads the audio, so the one selected is
  // the one playing.
  const [audioVerseTimes, setAudioVerseTimes] = useState<{
    key: string;
    times: VerseStartTimes | null;
    /** When each word is said, in a word-by-word recording (#935). */
    words: (VerseWordTimes | null)[] | null;
  } | null>(null);
  const audioVerseTimesKey =
    book && selectedAudioReader
      ? `${supportedTranslation.id}:${selectedAudioReader}:${book.id}:${chapterNum}`
      : null;
  useEffect(() => {
    if (!book || !selectedAudioReader || !audioVerseTimesKey) return;
    let cancelled = false;
    fetchVerseStartTimes(supportedTranslation.id, selectedAudioReader, book.id, chapterNum)
      .then(async (times) => {
        const words = await fetchChapterWordTimes(
          supportedTranslation.id,
          getBibleAudioNarrator(supportedTranslation.id, selectedAudioReader),
          book.id,
          chapterNum,
          times,
        );
        if (!cancelled) setAudioVerseTimes({ key: audioVerseTimesKey, times, words });
      })
      .catch((error) => console.warn('Bible audio verse times failed to load', error));
    return () => {
      cancelled = true;
    };
  }, [audioVerseTimesKey]);
  const activeAudioChapter = audioStatus.activeChapter;
  const loadedAudioUrl = loadedAudioUrlRef.current;
  // Android's queue and the web player name the chapter they're playing; the
  // iPhone's single player plays the chapter whose recording it loaded.
  const isThisChapterAudioLoaded =
    !!loadedAudioUrl &&
    (activeAudioChapter
      ? activeAudioChapter.translationId === supportedTranslation.id &&
        activeAudioChapter.bookId === book?.id &&
        activeAudioChapter.chapter === chapterNum
      : selectedAudioUrls.includes(loadedAudioUrl));
  // Where the listener is in this chapter's recording, saved as it plays so
  // that after the app restarts, Play picks up there by itself (#803).
  const [audioResume] = useState(() => new BibleAudioResumeTracker());
  useEffect(() => {
    void audioResume.load();
  }, [audioResume]);
  const audioResumePlace =
    isThisChapterAudioLoaded && book && audioRecording
      ? { recording: audioRecording, bookId: book.id, chapter: chapterNum }
      : null;
  // Saved each time the position moves, without a redraw (#906). A chapter
  // that just finished is forgotten (below), not saved at its end.
  const noteAudioResume = useRef(() => {});
  noteAudioResume.current = () => {
    if (!audioResumePlace || !audioStatus.playing || audioStatus.didJustFinish) return;
    audioResume.note({ ...audioResumePlace, positionMillis: audioPosition.get() });
  };
  useEffect(() => audioPosition.subscribe(() => noteAudioResume.current()), [audioPosition]);
  // Another chapter chosen, or the next one the audio moved on to, forgets the
  // place in the last.
  useEffect(() => {
    if (book) audioResume.follow({ bookId: book.id, chapter: chapterNum });
  }, [book?.id, chapterNum]);
  // Whether sound is coming out, so the word being said can be counted on
  // between the player's reports (#935).
  const isAudioAudible = isPlaying && !audioStatus.isBuffering && scrubPositionMillis === null;
  // The page redraws when this verse changes, not each time the position does.
  const readingVerse = useFromAudioPosition(audioPosition, (audioPositionMillis) =>
    isThisChapterAudioLoaded &&
    audioVerseTimes?.key === audioVerseTimesKey &&
    audioVerseTimes.times &&
    (isPlaying || audioPositionMillis > 0)
      ? getVerseAtAudioTime(
          audioVerseTimes.times,
          (scrubPositionMillis ?? audioPositionMillis) / 1000,
        )
      : null,
  );
  // The reader keeps the verse being read aloud in the middle of the text
  // showing, scrolling as the narrator reaches each verse and when the text
  // around it changes size. Verse 1 shows the chapter's start, with its
  // heading. Scrolling by hand stops this for a few seconds, or until play is
  // pressed.
  const followReadingVerse = (verse: number | null, animated = true) => {
    const layout = verse === null ? undefined : verseLayouts.current[verse];
    if (verse === null || !layout || isSelectionActive) return;
    forgetPendingScrolls();
    logForAudioE2e(`following verse ${verse}`);
    followScrolled.current = true;
    scrollRef.current?.scrollTo({
      y:
        verse === 1
          ? 0
          : getCenteredVerseScrollY(
              layout.y,
              layout.height,
              insets.top,
              viewportHeight - dockViewportLayout.visibleHeight,
            ),
      animated,
    });
  };
  // A word-by-word verse can be taller than the screen, so the reader also
  // follows the word being said, whenever it's out of view (#935).
  const followReadingWord = (verse: number, y: number, height: number) => {
    const layout = verseLayouts.current[verse];
    if (!layout || !followsReadingVerse.current || isSelectionActive) return;
    const visibleBottom = viewportHeight - dockViewportLayout.visibleHeight;
    const wordTop = layout.y + y;
    const onScreen = wordTop - readerScrollY.current;
    if (onScreen >= headerHeight && onScreen + height <= visibleBottom) return;
    forgetPendingScrolls();
    followScrolled.current = true;
    scrollRef.current?.scrollTo({
      y: getCenteredVerseScrollY(wordTop, height, headerHeight, visibleBottom),
      animated: true,
    });
  };
  useEffect(() => {
    if (readingVerse !== null) {
      logForAudioE2e(
        `${book?.id} ${chapterNum}:${readingVerse} is being read at ${Math.round(scrubPositionMillis ?? audioPosition.get())} ms`,
      );
    }
    if (followsReadingVerse.current) followReadingVerse(readingVerse);
  }, [readingVerse]);
  // The timer's callback runs after later renders, so it reads this render's
  // verse and playback state through a ref.
  const resumeFollowingReadingVerse = useRef(() => {});
  resumeFollowingReadingVerse.current = () => {
    followsReadingVerse.current = true;
    logForAudioE2e(isPlaying ? 'following again after a scroll by hand' : 'paused; following again at play');
    if (isPlaying) followReadingVerse(readingVerse);
  };
  useEffect(() => () => clearTimeout(followResumeTimeout.current), []);

  // What the lock screen and the media notification say: the chapter as the
  // recording reads it (#723), and the narrator in the app's language (#804).
  const getAudioChapterTitle = (chapterBook: { name: string }, chapter: number) =>
    formatChapterTitle(chapterBook.name, chapter, supportedTranslation.lang);

  // `fromChapter` is the chapter being loaded, which can differ from both the
  // reader and the native player's current track during a failover.
  const buildUpcomingAudioQueue = (
    fromChapter?: BibleAudioChapterIdentity,
    direction: 'following' | 'preceding' = 'following',
  ) => {
    const activeChapter =
      fromChapter ?? (audioPlayer.currentStatus as BibleAudioStatus).activeChapter;
    return buildBibleAudioQueue({
      direction,
      albumTitle: labels.audioPlayer,
      artist: getBibleAudioArtist(supportedTranslation, selectedAudioReader, language),
      books,
      currentBookId: activeChapter?.bookId || book?.id || '',
      currentChapter: activeChapter?.chapter ?? chapterNum,
      getChapterTitle: getAudioChapterTitle,
      sleepTimer: sleepTimerSettingRef.current,
      preferredSourceId: selectedAudioSourceId,
      getDownloadedUri: (bookId, chapter) => queuedDownloadsRef.current(bookId, chapter),
      selectedAudioUrls: streamedAudioUrls,
      selectedReader: selectedAudioReader,
      translationId: supportedTranslation.id,
    });
  };

  const clearChapterAutoplayRetry = () => {
    if (chapterAutoplayRetryTimeoutRef.current) {
      clearTimeout(chapterAutoplayRetryTimeoutRef.current);
      chapterAutoplayRetryTimeoutRef.current = null;
    }
  };

  const clearSleepTimer = () => {
    if (sleepTimerTimeoutRef.current) {
      clearTimeout(sleepTimerTimeoutRef.current);
      sleepTimerTimeoutRef.current = null;
    }
    sleepTimerSettingRef.current = null;
    setSleepTimerSetting(null);
  };

  const selectSleepTimer = (setting: SleepTimerSetting) => {
    if (sleepTimerTimeoutRef.current) {
      clearTimeout(sleepTimerTimeoutRef.current);
      sleepTimerTimeoutRef.current = null;
    }

    sleepTimerSettingRef.current = setting;
    setSleepTimerSetting(setting);
    setSleepTimerVisible(false);

    if (Platform.OS === 'web' && loadedAudioUrlRef.current) {
      audioPlayer.setQueue?.(buildUpcomingAudioQueue());
    }

    if (typeof setting === 'number') {
      sleepTimerTimeoutRef.current = setTimeout(
        () => {
          setShouldAutoPlay(false);
          nativePlaybackIntentRef.current = false;
          pendingNativeAutoplayRef.current = false;
          clearNativeAutoplayRetryTimeout();
          clearNativeRecoveryTimeout();
          releaseNativeAudioFocus();
          audioResume.save();
          try {
            safePauseAudio();
          } catch (e) {
            console.error('Sleep timer pause error:', e);
          } finally {
            sleepTimerTimeoutRef.current = null;
            sleepTimerSettingRef.current = null;
            setSleepTimerSetting(null);
          }
        },
        setting * 60 * 1000,
      );
    }
  };

  // Every status the player reports, the time included, without a redraw
  // (#906).
  handleAudioStatusRef.current = (status) => {
    // React may consume a queued pre-seek event after seekTo has completed.
    // Use one fresh snapshot for readiness, position, and playback. A queued
    // playing event from the previous chapter must not cancel this source's
    // pending autoplay retry while it is actually paused.
    const currentPlayerStatus = audioPlayer.currentStatus;
    const positionMillis = currentPlayerStatus.currentTime * 1000;
    const isCurrentSourceReady =
      currentPlayerStatus.isLoaded && currentPlayerStatus.duration > 0;
    if (isCurrentSourceReady) {
      audioSourceReadyRef.current = true;
    }
    audioSources.onStatus(currentPlayerStatus as BibleAudioStatus);
    setIsAudioLoading(
      loadedAudioUrlRef.current !== null &&
        !audioSourceReadyRef.current,
    );
    setIsPlaying(currentPlayerStatus.playing);
    if (currentPlayerStatus.duration > 0) {
      setAudioDurationMillis(currentPlayerStatus.duration * 1000);
    }
    if (!isScrubbingRef.current) {
      setAudioPositionMillis(seekController.pendingPositionMillis ?? positionMillis);
    }
    // Leaves out a word-by-word recording's verses in Chinese, if the listener
    // turned them off (#935).
    if (!readsChineseVerse && currentPlayerStatus.playing && isThisChapterAudioLoaded) {
      const times = audioVerseTimes?.key === audioVerseTimesKey ? audioVerseTimes : null;
      const skipTo =
        times?.times && times.words && !isScrubbingRef.current && !seekController.isSeeking
          ? getChineseVerseSkip(times.times, times.words, currentPlayerStatus.currentTime)
          : null;
      // Not again for a report from before the jump.
      if (skipTo !== null && Date.now() - lastVerseSkipRef.current > 1_500) {
        lastVerseSkipRef.current = Date.now();
        logForAudioE2e(`skipping a Chinese verse, ${currentPlayerStatus.currentTime} to ${skipTo} s`);
        audioPlayer
          .seekTo(skipTo)
          .then(() => setAudioPositionMillis(skipTo * 1000))
          .catch((error) => console.warn('Skipping a Chinese verse failed:', error));
      }
    }
    // `replace()` can finish loading after the original play request. Native
    // players need one explicit play request at that point, but only for a
    // source we intentionally loaded. A normal pause from another app never
    // sets this flag, so it is not accidentally resumed here.
    if (
      Platform.OS !== 'web' &&
      pendingNativeAutoplayRef.current &&
      isCurrentSourceReady &&
      !isScrubbingRef.current &&
      !currentPlayerStatus.playing &&
      !currentPlayerStatus.isBuffering &&
      Date.now() - lastNativeAutoplayAttemptRef.current >= 1_000
    ) {
      lastNativeAutoplayAttemptRef.current = Date.now();
      void configureBibleAudioPlayback()
        .then(() => {
          if (
            !nativePlaybackIntentRef.current ||
            isScrubbingRef.current ||
            seekController.isSeeking
          ) return;
          audioPlayer.play();
        })
        .catch((error) => console.warn('Native Bible audio autoplay retry failed:', error));
    }
    if (currentPlayerStatus.playing && isCurrentSourceReady) {
      pendingNativeAutoplayRef.current = false;
      clearNativeAutoplayRetryTimeout();
    } else if (
      Platform.OS !== 'web' &&
      pendingNativeAutoplayRef.current &&
      nativePlaybackIntentRef.current
    ) {
      scheduleNativeAutoplayRetry();
    }

    if (status.didJustFinish) {
      // The next Play of a chapter played to its end starts at its beginning.
      audioResume.finish();
      // Android's AudioPlaylist advances ExoPlayer to the next media item
      // itself. Navigating from this callback races that native transition and
      // can make the route cleanup pause/reconfigure the playlist mid-change.
      // The active-track sync effect below updates the reader after native
      // advancement; the playlist also replenishes its rolling queue there.
      if (Platform.OS === 'android') return;
      setIsPlaying(false);
      const finishedChapter = (currentPlayerStatus as BibleAudioStatus).activeChapter;
      const finishedBook = books.find((candidate) =>
        candidate.id === (finishedChapter?.bookId || book?.id));
      if (shouldStopBibleAudioAtChapterEnd(
        sleepTimerSettingRef.current,
        finishedChapter?.chapter ?? chapterNum,
        finishedBook?.numberOfChapters,
      )) {
        clearSleepTimer();
        setShouldAutoPlay(false);
        nativePlaybackIntentRef.current = false;
        pendingNativeAutoplayRef.current = false;
        clearNativeAutoplayRetryTimeout();
        clearNativeRecoveryTimeout();
        releaseNativeAudioFocus();
        return;
      }
      const hasFollowingChapter = finishedChapter
        ? !!finishedBook && (finishedChapter.chapter < finishedBook.numberOfChapters ||
          books.indexOf(finishedBook) < books.length - 1)
        : !isLastChapter;
      if (hasFollowingChapter) {
        // Signal that the next chapter should start playing automatically
        setShouldAutoPlay(true);
        navigateToChapter('next', finishedChapter?.bookId, finishedChapter?.chapter);
      } else {
        nativePlaybackIntentRef.current = false;
        pendingNativeAutoplayRef.current = false;
        clearNativeAutoplayRetryTimeout();
        releaseNativeAudioFocus();
      }
    }
  };

  // A queued audio transition can happen while React is suspended in the
  // background. Catch the reader up to the chapter
  // already chosen by the audio engine and fetch its text normally.
  useEffect(() => {
    const activeChapter = audioStatus.activeChapter;
    if (!activeChapter) {
      lastSyncedAudioChapterRef.current = null;
      return;
    }
    // A paused Android playlist keeps reporting the chapter it last played.
    // Remember it across a translation switch; forgetting it would send the
    // reader back to that chapter on switching back.
    if (activeChapter.translationId !== supportedTranslation.id) return;

    const syncVisibleChapter = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      const activeKey = `${activeChapter.translationId}:${activeChapter.bookId}:${activeChapter.chapter}`;
      if (lastSyncedAudioChapterRef.current === activeKey) return;
      if (book?.id === activeChapter.bookId && chapterNum === activeChapter.chapter) {
        lastSyncedAudioChapterRef.current = activeKey;
        return;
      }

      const activeBook = books.find((candidate) => candidate.id === activeChapter.bookId);
      if (!activeBook) return;

      const crossedSleepTimerBoundary =
        sleepTimerSettingRef.current === 'chapter' ||
        (sleepTimerSettingRef.current === 'book' &&
          !!book &&
          activeBook.id !== book.id);
      if (crossedSleepTimerBoundary) {
        // Android keeps its native queue append-only for transition safety.
        // Pause at the boundary instead of removing the next media item.
        try {
          audioPlayer.pause();
        } catch (error) {
          console.warn('Bible audio sleep-timer pause failed', error);
        }
        setShouldAutoPlay(false);
        nativePlaybackIntentRef.current = false;
        pendingNativeAutoplayRef.current = false;
        clearNativeAutoplayRetryTimeout();
        clearNativeRecoveryTimeout();
        clearSleepTimer();
        releaseNativeAudioFocus();
      }

      if (Platform.OS === 'android') {
        loadedAudioUrlRef.current = audioStatus.activeSourceUrl || loadedAudioUrlRef.current;
        pendingNativeAutoplayRef.current = false;
        clearNativeAutoplayRetryTimeout();
        seekController.cancel();
      }
      lastSyncedAudioChapterRef.current = activeKey;
      preserveAudioOnNextRouteChangeRef.current = true;
      logForAudioE2e(`following the audio to ${activeBook.id} ${activeChapter.chapter}`);
      setBook(activeBook);
      setChapterNum(activeChapter.chapter);
    };

    syncVisibleChapter();
    if (typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', syncVisibleChapter);
    return () => document.removeEventListener('visibilitychange', syncVisibleChapter);
  }, [
    audioStatus.activeChapter?.translationId,
    audioStatus.activeChapter?.bookId,
    audioStatus.activeChapter?.chapter,
    supportedTranslation.id,
    book?.id,
    chapterNum,
    books,
  ]);

  const getReaderAudioTarget = (): AudioSourceTarget => {
    const artist = getBibleAudioArtist(supportedTranslation, selectedAudioReader, language);
    const title = book ? getAudioChapterTitle(book, chapterNum) : `${labels.bible} ${chapterNum}`;
    return {
      chapter: book
        ? { bookId: book.id, chapter: chapterNum, translationId: supportedTranslation.id }
        : undefined,
      sources: selectedAudioUrlsRef.current.map((uri) => ({
        source: { uri, name: title },
        metadata: { title, artist, albumTitle: labels.audioPlayer },
      })),
    };
  };

  // Chooses the host each chapter plays from and fails over when one fails;
  // see BibleAudioSourceController. It keeps its own state across renders
  // and reaches the screen through this host, which is replaced every render.
  const audioSourceHost: BibleAudioSourceHost = {
    platform: Platform.OS,
    player: audioPlayer as unknown as BibleAudioSourcePlayer,
    listening: nativePlaybackIntentRef,
    pendingAutoplay: pendingNativeAutoplayRef,
    loadedUrl: loadedAudioUrlRef,
    sourceReady: audioSourceReadyRef,
    getReaderTarget: getReaderAudioTarget,
    getPositionMillis: () => Math.max(getCurrentAudioPositionMillis(), audioPosition.get()),
    getSavedPositionMillis: (target) => {
      const millis =
        target.chapter && audioRecording
          ? audioResume.resumeMillis({
              recording: audioRecording,
              bookId: target.chapter.bookId,
              chapter: target.chapter.chapter,
            })
          : 0;
      // Starting there loads as a skip does, which isn't a stall (#595).
      if (millis > 0) downloadTip.watcher.noteSeek();
      return millis;
    },
    initializePlayback: (target, entry) => {
      // Seed the native playlist once, then publish it to lock-screen controls.
      // Android's MediaSession must observe the complete initial playlist
      // before ExoPlayer advances to its first queued chapter.
      queuedDownloadsRef.current = snapshotDownloadedChapters(audioDownloadNarrator);
      initializeBibleAudioPlayback({
        player: audioPlayer,
        currentChapter: target.chapter
          ? { ...target.chapter, source: entry.source, metadata: entry.metadata }
          : undefined,
        queue: buildUpcomingAudioQueue(target.chapter),
        // Android's media buttons skip within the native queue; the web uses
        // the reader's own previous handler.
        previousQueue:
          Platform.OS === 'android'
            ? buildUpcomingAudioQueue(target.chapter, 'preceding')
            : undefined,
        metadata: entry.metadata,
        onQueueError: (error) => {
          // The current source is already loaded; keep playing if a future-track
          // descriptor is rejected by the native bridge.
          console.warn('Bible audio queue seed failed; continuing current track.', error);
        },
        onLockScreenError: (error) => {
          // Lock-screen controls are optional. A canary bridge cast failure must
          // not prevent the recording itself from starting.
          console.warn('Bible audio lock-screen activation failed; continuing playback.', error);
        },
      });
    },
    setLoading: setIsAudioLoading,
    cancelSeek: () => seekController.cancel(),
    scheduleAutoplayRetry: scheduleNativeAutoplayRetry,
    clearAutoplayRetry: clearNativeAutoplayRetryTimeout,
    clearRecoveryTimeout: clearNativeRecoveryTimeout,
    releaseFocus: releaseNativeAudioFocus,
  };
  const audioSourcesRef = useRef<BibleAudioSourceController | null>(null);
  if (!audioSourcesRef.current) {
    audioSourcesRef.current = new BibleAudioSourceController(audioSourceHost);
  }
  const audioSources = audioSourcesRef.current;
  audioSources.host = audioSourceHost;

  // Android pauses JavaScript timers while the screen is off, so a switch
  // waiting between passes would otherwise wait for the phone to be unlocked.
  // Run it as soon as the connection comes back, or the app is opened again.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const network = addNetworkStateListener(({ isConnected, isInternetReachable }) => {
      if (isConnected && isInternetReachable !== false) audioSources.retryNow();
    });
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') audioSources.retryNow();
      // The app can be closed from here without another word (#803).
      else audioResume.save();
    });
    return () => {
      network.remove();
      appState.remove();
    };
  }, [audioSources]);

  // A native player reports each playback error once, as it happens. The web
  // player switches hosts itself.
  useBibleAudioSourceErrors(audioPlayer, (event) => {
    if (Platform.OS !== 'web') audioSources.handleError(event);
  });

  const startAudio = async () => {
    if (selectedAudioUrlsRef.current.length === 0) return;
    const attempt = audioSources.attempt;
    try {
      await reactivateNativeAudioFocus();
      if (attempt !== audioSources.attempt) return;
      await audioSources.start();
    } catch (e) {
      setIsAudioLoading(false);
      clearNativeRecoveryTimeout();
      nativePlaybackIntentRef.current = false;
      pendingNativeAutoplayRef.current = false;
      clearNativeAutoplayRetryTimeout();
      releaseNativeAudioFocus();
      console.error('Audio playback error:', e);
    }
  };

  // Native players normally continue through an ordinary network buffer. If
  // a player reports that it is buffering and then stops advancing, ask it to
  // play again. A plain paused status is deliberately ignored so another app
  // can interrupt Bible audio without us fighting to reclaim audio focus. A
  // playback error goes to the source controller instead: play() cannot
  // revive a failed player.
  useEffect(() => {
    if (
      Platform.OS === 'web' ||
      !nativePlaybackIntentRef.current ||
      isScrubbingRef.current ||
      audioStatus.playing ||
      !audioStatus.isBuffering
    ) {
      clearNativeRecoveryTimeout();
      return;
    }
    if (nativeRecoveryTimeoutRef.current) return;

    nativeRecoveryTimeoutRef.current = setTimeout(() => {
      nativeRecoveryTimeoutRef.current = null;
      if (
        !nativePlaybackIntentRef.current ||
        audioSources.hasFailed(loadedAudioUrlRef.current)
      ) return;

      void configureBibleAudioPlayback()
        .then(() => {
          if (
            !nativePlaybackIntentRef.current ||
            isScrubbingRef.current ||
            seekController.isSeeking
          ) return;
          audioPlayer.play();
        })
        .catch((error) =>
          console.warn('Native Bible audio recovery failed:', error),
        );
    }, NATIVE_AUDIO_RECOVERY_MS);
  }, [audioPlayer, audioStatus.isBuffering, audioStatus.playing]);

  useEffect(() => {
    downloadTip.watcher.update();
  }, [audioStatus.isBuffering, audioStatus.playing, downloadTip.watcher]);

  const offerBackgroundAudioGuidance = () => {
    if (!androidAudioBrowserName || backgroundAudioGuidanceCheckedRef.current) {
      return;
    }
    backgroundAudioGuidanceCheckedRef.current = true;
    setBackgroundAudioGuidanceVisible(true);
  };

  const openBackgroundAudioGuidance = () => {
    setAudioSettingsVisible(false);
    setBackgroundAudioGuidanceVisible(true);
  };

  const openAndroidBackgroundSettings = () => {
    if (!androidAudioBrowser || typeof window === 'undefined') return;
    window.location.assign(getAndroidAppsSettingsIntent());
  };

  const toggleAudio = async () => {
    if (
      isPlaying ||
      // The button shows pause while the line for no connection does (#801).
      !!audioOfflineLine ||
      (Platform.OS !== 'web' &&
        (pendingNativeAutoplayRef.current || audioSources.isResumePending))
    ) {
      clearNativeRecoveryTimeout();
      clearNativeAutoplayRetryTimeout();
      audioSources.cancel();
      nativePlaybackIntentRef.current = false;
      pendingNativeAutoplayRef.current = false;
      if (audioResumePlace) {
        audioResume.save({ ...audioResumePlace, positionMillis: getCurrentAudioPositionMillis() });
      }
      safePauseAudio();
      releaseNativeAudioFocus();
      return;
    }

    clearTimeout(followResumeTimeout.current);
    followsReadingVerse.current = true;
    logForAudioE2e('following again: play pressed');
    followReadingVerse(readingVerse);
    await startAudio();
  };

  useEffect(() => {
    if (
      (audioStatus.interruptionCount || 0) >=
      ANDROID_AUDIO_GUIDANCE_INTERRUPTION_THRESHOLD
    ) {
      offerBackgroundAudioGuidance();
    }
  }, [audioStatus.interruptionCount, androidAudioBrowserName]);

  const unloadAudio = () => {
    // Before a translation switch, say, which keeps the chapter (#803).
    audioResume.save();
    seekController.cancel();
    clearChapterAutoplayRetry();
    chapterAutoplayRetryCountRef.current = 0;
    clearNativeRecoveryTimeout();
    audioSources.reset();
    nativePlaybackIntentRef.current = false;
    pendingNativeAutoplayRef.current = false;
    clearNativeAutoplayRetryTimeout();
    safePauseAudio();
    releaseNativeAudioFocus();
    if (Platform.OS === 'web') {
      // The browser adapter needs an explicit reset. Android's playlist is
      // replaced lazily by the next Play action; clearing it during a native
      // track transition is unsafe.
      try {
        audioPlayer.clearLockScreenControls();
      } catch (error) {
        console.warn('Bible audio lock-screen cleanup failed', error);
      }
      audioPlayer.replace(null);
    } else if (Platform.OS === 'android') {
      try {
        audioPlayer.clearLockScreenControls();
      } catch (error) {
        console.warn('Bible audio lock-screen cleanup failed', error);
      }
    }
    loadedAudioUrlRef.current = null;
    audioSourceReadyRef.current = false;
    isScrubbingRef.current = false;
    setIsPlaying(false);
    setIsAudioLoading(false);
    setAudioPositionMillis(0);
    setAudioDurationMillis(0);
    setScrubPositionMillis(null);
    setIsScrubGestureActive(false);
    scrubGestureRef.current.cancel();
  };

  const selectAudioReader = (reader: string) => {
    if (reader === selectedAudioReader) return;

    unloadAudio();
    setSelectedAudioReaders((current) => ({
      ...current,
      [audioReaderPreferenceKey]: reader,
    }));
  };

  const selectAudioSource = (sourceUrl: string) => {
    const sourceId = getBibleAudioSourceId(sourceUrl);
    if (sourceId === selectedAudioSourceId) return;

    unloadAudio();
    setSelectedAudioSources((current) => ({
      ...current,
      [audioSourcePreferenceKey]: sourceId,
    }));
  };

  const formatAudioTime = (millis: number) => {
    if (!Number.isFinite(millis) || millis < 0) return '0:00';
    const totalSeconds = Math.floor(millis / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const seekAudio = (nextPosition: number) => {
    if (!loadedAudioUrlRef.current) return;
    downloadTip.watcher.noteSeek();
    const nativeDurationMillis = audioPlayer.currentStatus.duration * 1000;
    return seekController.seek(
      nextPosition,
      nativeDurationMillis > 0 ? nativeDurationMillis : audioDurationMillis,
    );
  };

  const getCurrentAudioPositionMillis = () => {
    if (seekController.pendingPositionMillis !== null) return seekController.pendingPositionMillis;
    const nativePositionMillis = audioPlayer.currentStatus.currentTime * 1000;
    if (Number.isFinite(nativePositionMillis)) return nativePositionMillis;
    return latestAudioStatus.current.currentTime * 1000;
  };

  const skipAudio = (offsetMillis: number) => {
    void seekAudio(getCurrentAudioPositionMillis() + offsetMillis);
  };

  useEffect(() => {
    return () => {
      if (sleepTimerTimeoutRef.current) {
        clearTimeout(sleepTimerTimeoutRef.current);
      }
      clearChapterAutoplayRetry();
      clearNativeAutoplayRetryTimeout();
      clearNativeRecoveryTimeout();
    };
  }, []);

  const beginScrubbing = (event: GestureResponderEvent) => {
    const position = scrubGestureRef.current.begin(
      event.nativeEvent.pageX,
      event.nativeEvent.locationX,
      audioScrubberWidth.current,
      audioDurationMillis,
    );
    if (position === null) return;
    setIsScrubGestureActive(true);
    isScrubbingRef.current = true;
    // Prevent the native autoplay/recovery effect from issuing a play command
    // against the old position while the finger is still seeking.
    pendingNativeAutoplayRef.current = false;
    clearNativeAutoplayRetryTimeout();
    clearNativeRecoveryTimeout();
    // Keep the player's play/pause state unchanged while seeking. The skip
    // controls use this same path successfully; pausing here adds an audio
    // session transition that can make Android replay the old position.
    setScrubPositionMillis(position);
    // Like PanResponder's default grant handler, block Android native parents
    // immediately; scrollEnabled updates only after the next React commit.
    return true;
  };

  const updateScrubbing = (event: GestureResponderEvent) => {
    if (isScrubbingRef.current) {
      const position = scrubGestureRef.current.move(event.nativeEvent.pageX);
      if (position === null) return;
      setScrubPositionMillis(position);
    }
  };

  const cancelScrubbing = () => {
    // Native ScrollView/OS cancellation is not a finger-up seek request.
    scrubGestureRef.current.cancel();
    setIsScrubGestureActive(false);
    isScrubbingRef.current = false;
    setScrubPositionMillis(null);
  };

  const finishScrubbing = (event: GestureResponderEvent) => {
    // release() consumes the gesture, so duplicate/cancelled releases do nothing.
    const nextPosition = scrubGestureRef.current.release(event.nativeEvent.pageX);
    if (nextPosition !== null) void seekAudio(nextPosition);
    // seek() publishes its pending target synchronously before this preview clears.
    cancelScrubbing();
  };

  useEffect(() => {
    const autoPlayNext = () => {
      setShouldAutoPlay(false);
      // Chapter completion must start playback explicitly. Reusing the toggle
      // can observe the previous chapter's final `playing` status and pause the
      // newly loaded chapter instead. Avoid a timer here because browsers may
      // throttle it as soon as an installed PWA moves to the background.
      void startAudio().then(() => {
        if (loadedAudioUrlRef.current || chapterAutoplayRetryCountRef.current >= 3) {
          chapterAutoplayRetryCountRef.current = 0;
          return;
        }

        chapterAutoplayRetryCountRef.current += 1;
        clearChapterAutoplayRetry();
        chapterAutoplayRetryTimeoutRef.current = setTimeout(() => {
          chapterAutoplayRetryTimeoutRef.current = null;
          setShouldAutoPlay(true);
        }, 2_000);
      });
    };

    // Only trigger auto-play if:
    // 1. Auto-play was requested (shouldAutoPlay is true)
    // 2. We are not in the middle of a network request (!loading)
    // 3. The loaded chapter data matches the user's current selection (translation/book/chapter)
    // This prevents a race condition where the effect fires for the "old" chapter
    // before the new data has started loading.
    if (
      shouldAutoPlay &&
      !loading &&
      chapterData &&
      chapterData.chapter.number === chapterNum &&
      chapterData.book.id === book?.id &&
      chapterData.translation.id === supportedTranslation.id &&
      chapterData.thisChapterAudioLinks
    ) {
      autoPlayNext();
    }
  }, [
    chapterData,
    loading,
    shouldAutoPlay,
    chapterNum,
    book?.id,
    supportedTranslation.id,
  ]);

  useEffect(() => {
    const activeChapter = audioStatus.activeChapter;
    if (
      !loadedAudioUrlRef.current ||
      !activeChapter ||
      activeChapter.translationId !== supportedTranslation.id
    ) {
      return;
    }

    if (Platform.OS === 'web' || Platform.OS === 'android') {
      try {
        audioPlayer.setQueue?.(buildUpcomingAudioQueue());
      } catch (error) {
        console.warn('Bible audio queue replenishment failed; keeping current queue.', error);
      }
    }
    if (Platform.OS === 'android') {
      try {
        // Going back a chapter uses up one queued before it; top them up.
        audioPlayer.setPreviousQueue?.(buildUpcomingAudioQueue(undefined, 'preceding'));
      } catch (error) {
        console.warn('Bible audio previous-chapter queue failed; keeping current queue.', error);
      }
    }
  }, [audioStatus.activeChapter, supportedTranslation.id]);

  useEffect(() => {
    if (modalType) {
      setLastActiveType(modalType);
    }
    if (modalType && modalType !== 'saved') {
      setLastSheetType(modalType);
    }
  }, [modalType]);

  // The original-language source is selected by canonical book id, not by the
  // displayed translation. This keeps the same Hebrew/Greek lookup available
  // in every application language. The translation is passed only for where it
  // numbers a verse differently from the original.
  useEffect(() => {
    if (modalType !== 'verse-detail' || !book || !selectedVerseNum) return;

    let cancelled = false;
    setOriginalVerse(null);
    setOriginalVerseError(false);
    setOriginalVerseLoading(true);

    BibleService.fetchOriginalLanguageVerse(
      book.id,
      chapterNum,
      selectedVerseNum,
      supportedTranslation.id,
    )
      .then((verse) => {
        if (!cancelled) setOriginalVerse(verse);
      })
      .catch((error) => {
        if (!cancelled) {
          setOriginalVerseError(true);
          console.error('Failed to load original-language Bible verse:', error);
        }
      })
      .finally(() => {
        if (!cancelled) setOriginalVerseLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [modalType, book?.id, chapterNum, selectedVerseNum, supportedTranslation.id]);

  // Initial load: Fetch books for default translation
  // This effect loads the books for the selected translation and sets the current book.
  useEffect(() => {
    if (!isPersistenceLoaded) return;
    // A link can switch the translation while the saved one's books are still
    // loading. The new translation's books may come first, from the cache, so
    // the old list must not replace them when it arrives (#373).
    let cancelled = false;

    const loadBooksAndSetBook = async () => {
      try {
        const fetchedBooks = await BibleService.fetchBooks(supportedTranslation.id);
        if (cancelled) return;
        setBooks(fetchedBooks);

        // Determine the next book based on previous selection or default to Genesis
        setBook((prevBook) => {
          // Use saved book ID if this is the first load after persistence
          const targetBookId = initialBookId.current || prevBook?.id;
          initialBookId.current = null; // Clear it so it doesn't interfere with later changes

          const matchingBook = fetchedBooks.find(
            (b: BibleService.TranslationBook) => b.id === targetBookId,
          );

          if (matchingBook) {
            // If the book exists in the new translation, try to preserve the chapter.
            // We clamp it to 1 if the current number exceeds the new book's chapter count.
            setChapterNum((prev) => (prev > matchingBook.numberOfChapters ? 1 : prev));
            return matchingBook;
          }

          // If the book doesn't exist in the new translation, fallback to Genesis or the first book.
          // Since this is effectively a "new" book selection, we reset chapter to 1.
          setChapterNum(1);
          return (
            fetchedBooks.find((b: BibleService.TranslationBook) => b.id === 'GEN') ||
            fetchedBooks[0] ||
            null
          );
        });
      } catch (e) {
        if (!cancelled) console.error('Error loading books:', e);
      }
    };
    loadBooksAndSetBook();
    return () => {
      cancelled = true;
    };
  }, [supportedTranslation.id, isPersistenceLoaded]);

  // Load chapter content
  useEffect(() => {
    if (!isPersistenceLoaded) return;

    // Only fetch if we have a book and that book belongs to the current translation's book list
    // This prevents "stale" fetches when switching translations where the book IDs might differ.
    const isBookValidForTranslation = books.some(
      (b: BibleService.TranslationBook) => b.id === book?.id,
    );

    if (book && isBookValidForTranslation) {
      const attempt = ++chapterLoadAttemptRef.current;
      let cancelled = false;
      const loadChapter = async () => {
        setLoading(true);
        setChapterData(null); // Clear old content immediately
        try {
          const [data, words] = await Promise.all([
            loadBibleChapterWithRetry(supportedTranslation.id, book.id, chapterNum),
            // Without its words, a word-by-word chapter still shows its verses.
            fetchChapterWords(supportedTranslation.id, book.id, chapterNum).catch((error) => {
              console.warn('Word-by-word English failed to load', error);
              return null;
            }),
          ]);
          if (!cancelled && attempt === chapterLoadAttemptRef.current) {
            setChapterWords(words);
            setChapterData(data);
          }
        } catch (e) {
          if (!cancelled && attempt === chapterLoadAttemptRef.current) {
            console.error('Error loading chapter:', e);
          }
        } finally {
          if (!cancelled && attempt === chapterLoadAttemptRef.current) {
            setLoading(false);
          }
        }
      };
      void loadChapter();
      return () => {
        cancelled = true;
      };
    }
  }, [
    supportedTranslation.id,
    book?.id,
    chapterNum,
    books,
    isPersistenceLoaded,
    chapterReloadToken,
  ]);

  // Pair the learner's selected translation with the user's app-language
  // translation. This request is independent so a slow/unavailable supporting
  // edition never prevents the primary scripture or its audio from loading.
  useEffect(() => {
    const attempt = ++supportingChapterLoadAttemptRef.current;
    let cancelled = false;
    setSupportingChapterData(null);

    if (!supportingTranslation || !book) return;

    void loadBibleChapterWithRetry(supportingTranslation.id, book.id, chapterNum)
      .then((data) => {
        if (!cancelled && attempt === supportingChapterLoadAttemptRef.current) {
          setSupportingChapterData(data);
        }
      })
      .catch((error) => {
        if (!cancelled && attempt === supportingChapterLoadAttemptRef.current) {
          console.warn('Supporting Bible translation is unavailable:', error);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [supportingTranslation?.id, book?.id, chapterNum, chapterReloadToken]);

  // Retry missing scripture when the native app or browser becomes active.
  // Recover text independently of playback: unlocking must not override a
  // pause caused by the user or another audio app.
  useEffect(() => {
    const recoverInterruptedLoads = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const chapterMatchesSelection =
        chapterData?.translation.id === supportedTranslation.id &&
        chapterData?.book.id === book?.id &&
        chapterData?.chapter.number === chapterNum;

      if (loading || !chapterMatchesSelection) {
        setChapterReloadToken((current) => current + 1);
      }
      if (Platform.OS === 'web' && isAudioLoading && !audioStatus.playing) {
        audioPlayer.play();
      }
    };

    if (Platform.OS !== 'web') {
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') recoverInterruptedLoads();
      });
      return () => subscription.remove();
    }
    if (typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', recoverInterruptedLoads);
    window.addEventListener('online', recoverInterruptedLoads);
    return () => {
      document.removeEventListener('visibilitychange', recoverInterruptedLoads);
      window.removeEventListener('online', recoverInterruptedLoads);
    };
  }, [
    loading,
    chapterData,
    supportedTranslation.id,
    book?.id,
    chapterNum,
    isAudioLoading,
    audioStatus.playing,
    audioPlayer,
  ]);

  // Resolve saved references only while the saved-verses view is open. References
  // are translation-independent; chapter requests are deduplicated and cached per
  // translation so changing translations stays responsive.
  useEffect(() => {
    if (modalType !== 'saved') return;

    let cancelled = false;
    const groupedVerses = groupSavedVerses(
      savedVerses,
      books.map((item) => item.id),
      savedVerseSort,
    );
    // Each shows the main translation's words, so its book is named in the
    // translation's language and the app's, as in the book list (#723).
    const initialDisplays = groupedVerses.map((group) => {
      const savedBook = books.find((item) => item.id === group.bookId);
      const verses = `${group.chapter}:${getSavedVerseRangeLabel(group)}`;
      return {
        ...group,
        reference: savedBook
          ? formatBookReference(savedBook, supportedTranslation.lang, language, verses)
          : `${group.bookId} ${verses}`,
      };
    });
    setSavedVerseDisplays(initialDisplays);

    if (groupedVerses.length === 0) {
      setSavedVersesLoading(false);
      return;
    }

    setSavedVersesLoading(true);
    Promise.all(
      initialDisplays.map(async (savedGroup) => {
        try {
          const savedChapter = await getSavedChapter(
            supportedTranslation.id,
            savedGroup.bookId,
            savedGroup.chapter,
          );
          const chapterVerses = indexChapterVerses(savedChapter);
          const text = savedGroup.verses
            .map((savedVerse) => chapterVerses.get(savedVerse.verse))
            .filter((verse): verse is BibleService.ChapterVerse => !!verse)
            .map((verse) =>
              BibleService.renderVerseToPlainText(supportedTranslation.id, verse),
            )
            .join(' ');
          return {
            ...savedGroup,
            text: text || undefined,
          };
        } catch (error) {
          console.error('Failed to load a saved Bible verse:', error);
          return savedGroup;
        }
      }),
    ).then((displays) => {
      if (!cancelled) {
        setSavedVerseDisplays(displays);
        setSavedVersesLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [modalType, savedVerses, savedVerseSort, supportedTranslation.id, supportedTranslation.lang, books, language]);

  const getVersePlainText = (verseNum: number) => {
    if (!chapterData) return '';
    const verse = chapterData.chapter.content.find(
      (c) => c.type === 'verse' && c.number === verseNum,
    ) as BibleService.ChapterVerse;
    if (!verse) return '';

    return BibleService.renderVerseToPlainText(supportedTranslation.id, verse);
  };

  const savedVerseKeys = new Set(savedVerses.map(getSavedVerseKey));
  const isVerseSaved = (verseNumber: number) =>
    !!book &&
    savedVerseKeys.has(
      getSavedVerseKey({ bookId: book.id, chapter: chapterNum, verse: verseNumber }),
    );

  const areVersesSaved = (verseNumbers: number[]) =>
    verseNumbers.length > 0 && verseNumbers.every(isVerseSaved);

  const toggleSavedVerses = async (verseNumbers: number[]) => {
    if (!book || verseNumbers.length === 0) return;

    const uniqueVerseNumbers = [...new Set(verseNumbers)];
    const targetKeys = new Set(
      uniqueVerseNumbers.map((verse) =>
        getSavedVerseKey({ bookId: book.id, chapter: chapterNum, verse }),
      ),
    );
    const shouldRemove = uniqueVerseNumbers.every((verse) => isVerseSaved(verse));
    const previousVerses = savedVerses;
    const nextVerses = shouldRemove
      ? savedVerses.filter((verse) => !targetKeys.has(getSavedVerseKey(verse)))
      : [
          ...savedVerses,
          ...uniqueVerseNumbers
            .filter((verse) => !isVerseSaved(verse))
            .map((verse, index) => ({
              bookId: book.id,
              chapter: chapterNum,
              verse,
              savedAt: Date.now() + index,
            })),
        ];

    setSavedVerses(nextVerses);
    try {
      await storeSavedVerses(nextVerses);
    } catch (error) {
      setSavedVerses(previousVerses);
      console.error('Failed to save Bible verses:', error);
    }
  };

  const removeSavedVerseGroup = async (savedGroup: SavedVerseGroup) => {
    const previousVerses = savedVerses;
    const targetKeys = new Set(savedGroup.verses.map(getSavedVerseKey));
    const nextVerses = savedVerses.filter(
      (verse) => !targetKeys.has(getSavedVerseKey(verse)),
    );
    setSavedVerses(nextVerses);
    try {
      await storeSavedVerses(nextVerses);
    } catch (error) {
      setSavedVerses(previousVerses);
      console.error('Failed to remove saved Bible verse:', error);
    }
  };

  // An explicit jump replaces any scroll still waiting for a link or a
  // translation switch, so neither can pull the reader back later.
  const forgetPendingScrolls = () => {
    pendingScriptureRange.current = null;
    pendingTranslationSwitchPosition.current = null;
  };

  const openSavedVerse = (savedGroup: SavedVerseGroup) => {
    const matchingBook = books.find((item) => item.id === savedGroup.bookId);
    if (!matchingBook) return;

    forgetPendingScrolls();
    const isCurrentChapter =
      book?.id === savedGroup.bookId && chapterNum === savedGroup.chapter;
    pendingSavedVerseScroll.current = isCurrentChapter ? null : savedGroup.verseStart;
    setBook(matchingBook);
    setChapterNum(savedGroup.chapter);
    closeModal();
    if (isCurrentChapter) {
      setTimeout(() => {
        const verseY = versePositions.current[savedGroup.verseStart];
        if (verseY !== undefined) {
          scrollRef.current?.scrollTo({ y: Math.max(0, verseY - VERSE_SCROLL_TOP_OFFSET), animated: true });
        }
      }, 250);
    }
  };

  const handleShare = async () => {
    if (!book || !chapterData) return;

    const isMultiSelect = selectedVerses.size > 0;
    const verseNumbers = isMultiSelect
      ? Array.from(selectedVerses).sort((a, b) => a - b)
      : selectedVerseNum
        ? [selectedVerseNum]
        : [];

    if (verseNumbers.length === 0) return;

    let fullText = '';
    if (verseNumbers.length === 1) {
      fullText = getVersePlainText(verseNumbers[0]);
    } else {
      fullText = verseNumbers.map((num) => getVersePlainText(num)).join('\n\n');
    }

    // Calculate smart ranges for citation (e.g., "1-4, 16")
    const ranges: string[] = [];
    let start = verseNumbers[0];
    let prev = verseNumbers[0];

    for (let i = 1; i <= verseNumbers.length; i++) {
      if (i < verseNumbers.length && verseNumbers[i] === prev + 1) {
        prev = verseNumbers[i];
      } else {
        ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
        if (i < verseNumbers.length) {
          start = verseNumbers[i];
          prev = verseNumbers[i];
        }
      }
    }
    const rangeString = ranges.join(', ');
    const reference = `${book.name} ${chapterNum}:${rangeString}`;

    const translation = supportedTranslation.name;
    const message = `"${fullText}"\n\n— ${reference} (${translation})`;

    try {
      if (typeof navigator !== 'undefined' && (navigator as any).share) {
        await (navigator as any).share({
          title: reference,
          text: message,
        });
      } else {
        await Share.share({
          message: `${message}`,
          title: reference,
        });
      }
      if (isMultiSelect) clearSelection();
    } catch (e) {
      if ((e as any).name !== 'AbortError') {
        console.error('Sharing failed', e);
      }
    }
  };

  /**
   * Navigates to the next or previous chapter.
   * Automatically handles transitioning between books (e.g., Matt 28 -> Mark 1).
   */
  const navigateToChapter = (
    direction: 'prev' | 'next',
    sourceBookId = book?.id,
    sourceChapter = chapterNum,
  ) => {
    if (!sourceBookId || books.length === 0) return;
    forgetPendingScrolls();
    const currentBookIdx = books.findIndex(
      (candidate: BibleService.TranslationBook) => candidate.id === sourceBookId,
    );
    if (currentBookIdx === -1) return;
    const sourceBook = books[currentBookIdx];

    if (isPlaying) {
      setShouldAutoPlay(true);
    }

    if (direction === 'next') {
      if (sourceChapter < sourceBook.numberOfChapters) {
        setBook(sourceBook);
        setChapterNum(sourceChapter + 1);
      } else if (currentBookIdx < books.length - 1) {
        const nextBook = books[currentBookIdx + 1];
        setBook(nextBook);
        setChapterNum(1);
      }
    } else {
      if (sourceChapter > 1) {
        setBook(sourceBook);
        setChapterNum(sourceChapter - 1);
      } else if (currentBookIdx > 0) {
        const prevBook = books[currentBookIdx - 1];
        setBook(prevBook);
        setChapterNum(prevBook.numberOfChapters);
      }
    }
  };

  useEffect(() => {
    audioPlayer.setRemoteChapterHandlers?.({
      onNext: (activeChapter) => {
        setShouldAutoPlay(true);
        navigateToChapter('next', activeChapter?.bookId, activeChapter?.chapter);
      },
      onPrevious: (activeChapter) => {
        setShouldAutoPlay(true);
        navigateToChapter('prev', activeChapter?.bookId, activeChapter?.chapter);
      },
    });
    return () => audioPlayer.setRemoteChapterHandlers?.();
  }, [audioPlayer, isPlaying, book?.id, chapterNum, books]);

  /** Hides the surrounding app chrome while keeping Bible controls visible. */
  const handleScroll = (event: any) => {
    const currentOffset = event.nativeEvent.contentOffset.y;
    readerScrollY.current = Math.max(0, currentOffset);
    if (isSelectionActive) return;
    if (currentOffset < 0) return;
    if (followScrolled.current) {
      lastScrollY.current = currentOffset;
      return;
    }

    if (Math.abs(currentOffset - lastScrollY.current) > 15) {
      if (currentOffset > lastScrollY.current && currentOffset > 100) {
        setGlobalMenuVisible(false);
      } else {
        setGlobalMenuVisible(true);
      }
      lastScrollY.current = currentOffset;
    }
  };

  const handleScrollBeginDrag = () => {
    forgetPendingScrolls();
    followScrolled.current = false;
    clearTimeout(followResumeTimeout.current);
    followsReadingVerse.current = false;
    logForAudioE2e('stopped following: scrolled by hand');
  };

  /** Goes back to the verse being read aloud a few seconds after a scroll by hand. */
  const handleScrollEnd = () => {
    // Android also reports the end of the reader's own scrolls.
    if (followsReadingVerse.current) return;
    clearTimeout(followResumeTimeout.current);
    followResumeTimeout.current = setTimeout(
      () => resumeFollowingReadingVerse.current(),
      READING_VERSE_FOLLOW_RESUME_MS,
    );
  };

  // Forgets the last chapter's verse positions as soon as a new chapter is
  // drawn, before its verses report theirs. Each load draws new verse rows
  // (getChapterLoadKey), and every row reports once it's laid out. Only a new
  // chapter does this. The reset used to sit in the effect below, which also
  // runs whenever the tabs hand down a new setMenuVisible, as every link
  // makes them do. A link to the chapter on screen then wiped positions that
  // no row reported again, and the reader gave up at the chapter's top. A
  // passive effect could also run after some verses had reported and lose
  // them. Either way the widget's verse of the day wasn't found (#742).
  useLayoutEffect(() => {
    if (chapterData) versePositions.current = {};
  }, [chapterData]);

  // Scroll to top when chapter content changes
  useEffect(() => {
    // Restore the surrounding app chrome on mount or chapter change.
    setGlobalMenuVisible(true);

    if (chapterData) {
      clearSelection();
      clearTimeout(followResumeTimeout.current);
      followsReadingVerse.current = true;

      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }

    return () => {
      // Always restore menus when leaving the reader.
      setGlobalMenuVisible(true);
    };
  }, [chapterData, setGlobalMenuVisible]);

  // Playback follows the selected route, not the lifecycle of its text request.
  // A queued transition changes the route after audio has already advanced, so
  // exactly that route cleanup is skipped.
  useEffect(() => {
    return () => {
      // A native playlist transition can update its active track before React
      // commits the matching book/chapter route. In that case the route being
      // cleaned up is stale, and unloading it would pause or clear the native
      // playlist while ExoPlayer is changing media items. Manual navigation
      // still sees the old active track here and unloads normally.
      let activeChapter: BibleAudioStatus['activeChapter'];
      try {
        activeChapter = (audioPlayer.currentStatus as BibleAudioStatus).activeChapter;
      } catch (error) {
        // A native shared object can be released while React is cleaning up a
        // stale route. Cleanup must remain best-effort and never turn that
        // bridge race into a fatal render error.
        console.warn('Bible audio status unavailable during route cleanup', error);
      }
      if (
        Platform.OS === 'android' &&
        activeChapter &&
        activeChapter.translationId === supportedTranslation.id &&
        (activeChapter.bookId !== book?.id || activeChapter.chapter !== chapterNum)
      ) {
        preserveAudioOnNextRouteChangeRef.current = false;
        return;
      }
      if (preserveAudioOnNextRouteChangeRef.current) {
        preserveAudioOnNextRouteChangeRef.current = false;
        return;
      }
      unloadAudio();
    };
  }, [supportedTranslation.id, book?.id, chapterNum]);

  useEffect(() => {
    if (!chapterData || pendingSavedVerseScroll.current === null) return;
    const verseNumber = pendingSavedVerseScroll.current;
    const timeout = setTimeout(() => {
      const verseY = versePositions.current[verseNumber];
      if (verseY !== undefined) {
        scrollRef.current?.scrollTo({ y: Math.max(0, verseY - VERSE_SCROLL_TOP_OFFSET), animated: true });
        pendingSavedVerseScroll.current = null;
      }
    }, 250);
    return () => clearTimeout(timeout);
  }, [chapterData]);

  // Returns to the verse the reader showed before a translation switch. The
  // chapter can load twice while the new translation's books arrive, and the
  // dual-language text makes each verse taller when it loads, so the position
  // is kept, and restored again, until the reader scrolls by hand or leaves
  // the chapter.
  useEffect(() => {
    const position = pendingTranslationSwitchPosition.current;
    if (!chapterData || !position) return;
    const loaded = { bookId: chapterData.book.id, chapter: chapterData.chapter.number };
    if (!isSameChapter(position, loaded)) {
      pendingTranslationSwitchPosition.current = null;
      return;
    }
    if (chapterData.translation.id !== position.translationId) return;
    const timeout = setTimeout(() => {
      const verseY = versePositions.current[position.verse];
      if (verseY !== undefined) {
        scrollRef.current?.scrollTo({
          y: Math.max(0, verseY - VERSE_SCROLL_TOP_OFFSET),
          animated: false,
        });
      }
    }, 250);
    return () => clearTimeout(timeout);
  }, [chapterData, supportingChapterData]);

  /**
   * Where to scroll to show a link's verse at `verseY`, or null when no link is
   * waiting for that verse in the chapter on screen.
   */
  const getLinkedVerseScrollY = (verseNumber: number, verseY: number) => {
    const range = pendingScriptureRange.current;
    if (
      !range ||
      range.start !== verseNumber ||
      !chapterData ||
      chapterData.book.id !== paramBookId ||
      chapterData.chapter.number !== Number(paramChapter) ||
      chapterData.translation.id !== paramTransId
    ) {
      return null;
    }
    return paramBackTo === '/home/bulletin'
      ? getBulletinVerseScrollOffset(verseY, viewportHeight)
      : Math.max(0, verseY - VERSE_SCROLL_TOP_OFFSET);
  };

  // Scrolls to a link's verse, such as the verse of the day. The dual-language
  // text can load after the chapter and make every verse taller, so the verse
  // stays the target, and is scrolled to again, until the reader moves on.
  // Pinyin, made on the device afterwards, moves it again; the verse's own
  // onLayout follows that (#358).
  useEffect(() => {
    const range = pendingScriptureRange.current;
    if (
      !chapterData ||
      !range ||
      chapterData.book.id !== paramBookId ||
      chapterData.chapter.number !== Number(paramChapter) ||
      chapterData.translation.id !== paramTransId
    ) {
      return;
    }

    const targetVerse = chapterData.chapter.content.find(
      (content): content is BibleService.ChapterVerse =>
        content.type === 'verse' && content.number === range.start,
    );

    if (!targetVerse) {
      pendingScriptureRange.current = null;
      return;
    }

    // A verse far into a long chapter, such as Psalm 119:100 in large text,
    // can take more than one try to be laid out, so keep checking for a while.
    let attempts = 0;
    let timeout: ReturnType<typeof setTimeout>;
    const scrollToVerse = () => {
      const verseY = versePositions.current[targetVerse.number];
      if (verseY === undefined) {
        attempts += 1;
        if (attempts < VERSE_LAYOUT_ATTEMPTS) timeout = setTimeout(scrollToVerse, 250);
        return;
      }
      const scrollY = getLinkedVerseScrollY(targetVerse.number, verseY);
      if (scrollY !== null) scrollRef.current?.scrollTo({ y: scrollY, animated: true });
    };
    timeout = setTimeout(scrollToVerse, 250);

    return () => clearTimeout(timeout);
  }, [
    chapterData,
    supportingChapterData,
    scriptureParamSignature,
    paramBookId,
    paramChapter,
    paramTransId,
    paramBackTo,
    viewportHeight,
  ]);

  /**
   * Renders individual content items (text, formatted text, footnotes, etc.)
   * Handles poetic indentation.
   */
  const renderItemContent = (
    item: any,
    i: number,
    contentArray: any[],
    allowFootnoteMarker = true,
    isBold = false,
    translationId = supportedTranslation.id,
    selahStyle: any = ReaderStyles.selahMarker,
    suppressPoeticLineBreak = false,
  ) => {
    const textValue = typeof item === 'string' ? item : (item as any).text || '';
    const isPoetic = typeof item === 'object' && item !== null && 'poem' in item;
    const startsWithNewLine = textValue.startsWith('\n');
    const prevItem = i > 0 ? contentArray[i - 1] : null;
    const prevIsLineBreak = !!(
      prevItem &&
      typeof prevItem === 'object' &&
      'lineBreak' in prevItem
    );
    const followsFootnote = !!(
      prevItem &&
      typeof prevItem === 'object' &&
      'noteId' in prevItem
    );

    // 1. Calculate Poetic Continuity
    // We scan backwards to skip over metadata (like footnotes) to see if this segment
    // is a continuation of a previously split line.
    let isLineContinuation = false;
    let foundPreviousContent = false;

    if (isPoetic && i > 0 && !prevIsLineBreak) {
      let skippedInterruption = false;
      for (let k = i - 1; k >= 0; k--) {
        const prev = contentArray[k];
        const isMetadata = typeof prev === 'object' && prev !== null && 'noteId' in prev;
        const isWhitespace = typeof prev === 'string' && prev.trim().length === 0;

        if (isMetadata || isWhitespace) {
          skippedInterruption = true;
          continue;
        }

        foundPreviousContent = true;
        const prevIsPoetic = typeof prev === 'object' && prev !== null && 'poem' in prev;
        const prevText = typeof prev === 'string' ? prev : (prev as any)?.text || '';
        const prevIsSelah = BibleService.isSelahMarker(translationId, prevText);

        // Only "heal" the line if we are on the exact same poetic level and the
        // raw text doesn't explicitly start with a newline.
        if (
          prevIsPoetic &&
          !prevIsSelah &&
          (prev as any).poem === item.poem &&
          skippedInterruption &&
          !startsWithNewLine
        ) {
          isLineContinuation = true;
        }
        break;
      }
      if (!foundPreviousContent) isLineContinuation = false;
    }

    // Version-specific detection for liturgical/poetic markers.
    // This ensures we don't match modern academic terms in historical translations.
    const isSelah = BibleService.isSelahMarker(translationId, textValue);

    // If we follow a footnote and don't start with whitespace or punctuation,
    // inject a space to prevent "welded" words like "allywith".
    // We only inject if we AREN'T about to start a new poetic line (which adds a newline).
    let contentText = textValue;
    const willAddPoeticNewLine =
      isPoetic &&
      !isLineContinuation &&
      i > 0 &&
      foundPreviousContent &&
      !prevIsLineBreak;
    const willAddSelahNewLine = isSelah && i > 0 && !prevIsLineBreak;

    if (
      (followsFootnote || isSelah) &&
      !(isPoetic && !isLineContinuation && i > 0) &&
      !willAddPoeticNewLine &&
      !willAddSelahNewLine &&
      BibleService.needsSpaceAfterFootnote(contentText)
    ) {
      contentText = ' ' + contentText;
    }

    // Peek ahead for a footnote marker to place after the current word.
    let footnoteCaller: string | null = null;
    if (allowFootnoteMarker) {
      for (let j = i + 1; j < contentArray.length; j++) {
        const next = contentArray[j];
        if (typeof next === 'object' && 'noteId' in next) {
          const footnoteSource =
            translationId === supportedTranslation.id
              ? chapterData
              : supportingChapterData;
          const footnotes = footnoteSource?.chapter.footnotes ?? [];
          const footnoteIndex = footnotes.findIndex(
            (footnote) => footnote.noteId === next.noteId,
          );
          // Use chapter-local numbering instead of source callers such as "+".
          // Footnotes are stored in reading order, so this resets at 1 per chapter.
          footnoteCaller = String(
            (footnoteIndex >= 0 ? footnoteIndex : next.noteId) + 1,
          );
          break;
        }
        if (typeof next === 'string' && next.trim().length > 0) break;
        if (typeof next === 'object' && ('text' in next || 'heading' in next)) break;
      }
    }

    const renderText = (text: string, style?: any) => {
      const { leading, core, trailingPunct, trailingSpace } =
        BibleService.segmentText(text);
      const themeRenderKey = `${i}-${theme.colors.primary}`;
      const footnoteMarker = footnoteCaller ? (
        <Text
          key={`footnote-marker-${themeRenderKey}-${footnoteCaller}`}
          style={{ color: theme.colors.primary }}
        >
          {BibleService.toSuperscript(footnoteCaller)}
        </Text>
      ) : null;

      // 1. Handle Liturgical Markers (Selah/Higgaion)
      if (isSelah) {
        // Wrap Selah in a View to ensure it behaves as a block-level element
        // allowing `textAlign: 'right'` to work consistently across platforms.
        return (
          <View
            key={themeRenderKey}
            style={{ width: '100%', alignItems: 'flex-end' }}
          >
            <Text style={[selahStyle, { textAlign: 'right' }]}>
              <Text
                style={[
                  style,
                  isBold && { fontWeight: 'bold' },
                ]}
              >
                {core}
                {footnoteMarker}
              </Text>
              {trailingPunct}
            </Text>
          </View>
        );
      }

      if (!footnoteCaller || !core) {
        return (
          <Text key={themeRenderKey} style={[style, isBold && { fontWeight: 'bold' }]}>
            {text}
          </Text>
        );
      }

      return (
        <Text key={themeRenderKey} style={[style, isBold && { fontWeight: 'bold' }]}>
          {leading}
          <Text
            key={`footnote-${themeRenderKey}`}
            style={isBold ? { fontWeight: 'bold' } : undefined}
          >
            {core}
            {footnoteMarker}
          </Text>
          <Text style={[style, isBold && { fontWeight: 'bold' }]}>{trailingPunct}</Text>
          {trailingSpace}
        </Text>
      );
    };

    if (typeof item === 'string') {
      return renderText(contentText);
    }

    // Formatted Text (Poetry)
    if ('text' in item) {
      const prefix =
        !suppressPoeticLineBreak &&
        isPoetic &&
        foundPreviousContent &&
        !isLineContinuation &&
        !isSelah &&
        i > 0 &&
        !prevIsLineBreak
          ? '\n'
          : '';

      return renderText(prefix + contentText);
    }

    // Inline Line Breaks (explicitly provided in the data)
    if (typeof item === 'object' && item !== null && 'lineBreak' in item) {
      return <Text key={i}>{'\n'}</Text>;
    }

    // Footnote markers are metadata; their full text is shown in the verse detail modal.
    if ('noteId' in item) return null;

    return null;
  };

  /**
   * Finds the subtitle (e.g., Psalm superscription) associated with a specific verse.
   * Scans backwards from the verse to find an associated subtitle before hitting another verse.
   */
  const getAssociatedSubtitle = (verseNum: number) => {
    if (!chapterData) return null;
    const content = chapterData.chapter.content;
    const vIdx = content.findIndex((c) => c.type === 'verse' && c.number === verseNum);
    if (vIdx === -1) return null;

    for (let i = vIdx - 1; i >= 0; i--) {
      const item = content[i];
      if (item.type === 'hebrew_subtitle')
        return item as BibleService.ChapterHebrewSubtitle;
      if (item.type === 'verse' || item.type === 'heading') break;
    }
    return null;
  };

  /**
   * Helper to check if a verse has footnotes or an associated original language subtitle.
   * This prevents opening empty modals.
   */
  const getVerseExtras = (verseNum: number) => {
    if (!chapterData) return { hasFootnotes: false, hasSubtitle: false };

    const isPsalmVerseOne = book?.id === 'PSA' && verseNum === 1;
    const subtitle = getAssociatedSubtitle(verseNum);
    const subtitleText = subtitle
      ? subtitle.content
          .map((item) => (typeof item === 'string' ? item : (item as any).text || ''))
          .join('')
          .trim()
      : '';

    const uniqueFootnotes = chapterData.chapter.footnotes.filter((f) => {
      if (f.reference?.verse !== verseNum) return false;
      // Filter out footnotes that simply repeat the Hebrew Subtitle / Superscription
      if (subtitleText && f.text.trim() === subtitleText) return false;
      return true;
    });

    // Hardcode exception: Psalm Verse 1 subtitles are already rendered as structural elements.
    return {
      hasFootnotes: uniqueFootnotes.length > 0,
      hasSubtitle: !!subtitle && !isPsalmVerseOne,
    };
  };

  /**
   * Opens the "Verse Detail" modal. This modal aggregates footnotes
   * and Hebrew subtitles relevant to the specific verse tapped.
   */
  const openVerseDetails = (num: number) => {
    setOriginalVerse(null);
    setOriginalVerseError(false);
    setOriginalVerseLoading(true);
    setSelectedVerseNum(num);
    setModalType('verse-detail');
  };

  // The key-screen capture can't tap, so its build opens a popup from the
  // path once the linked chapter has loaded (#372): popup=verse for
  // verseStart's details, or popup=audio-settings once the chapter has audio.
  // popup=audio-download-tip opens it as the marked button would, with the
  // line that playback keeps stopping to load (#595). popup=book opens the
  // book list, as the book pill would (#723), popup=chapter the chapter
  // list, as the chapter pill would (#456), and popup=saved the saved
  // verses, as the header's bookmark would (#750).
  // A chapter change clears chapterData first, so a loaded chapter that
  // matches the link is the linked one.
  const screenshotPopupOpened = useRef(false);
  useEffect(() => {
    if (screenshotPopupOpened.current || !chapterData) return;
    const screenshotPopup = getScreenshotPopup(paramPopup, [
      'verse',
      'audio-settings',
      'audio-download-tip',
      'book',
      'chapter',
      'saved',
    ]);
    if (!screenshotPopup) return;
    if (book?.id !== paramBookId || chapterNum !== Number(paramChapter)) return;
    if (
      screenshotPopup === 'book' ||
      screenshotPopup === 'chapter' ||
      screenshotPopup === 'saved'
    ) {
      screenshotPopupOpened.current = true;
      setModalType(screenshotPopup);
      return;
    }
    if (screenshotPopup !== 'verse') {
      if (audioReaderEntries.length === 0) return;
      screenshotPopupOpened.current = true;
      if (screenshotPopup === 'audio-download-tip') downloadTip.showForKeyScreens();
      setAudioSettingsVisible(true);
      return;
    }
    const verse = Number(paramVerseStart);
    if (!Number.isInteger(verse) || verse < 1) return;
    screenshotPopupOpened.current = true;
    openVerseDetails(verse);
  }, [
    audioReaderEntries.length,
    book?.id,
    chapterData,
    chapterNum,
    paramBookId,
    paramChapter,
    paramPopup,
    paramVerseStart,
  ]);

  // The key-screen capture can't tap Play either, so play=1 starts the linked
  // chapter's audio in its build, and the player's status is saved for the
  // capture, which checks that the elapsed time moves (#551). The hosts it
  // would try go with it, so the capture can tell a network failure from the
  // app's.
  const screenshotPlayStarted = useRef(false);
  const recordScreenshotAudio = () => {
    const status = latestAudioStatus.current;
    recordForScreenshot('audio', {
      playing: status.playing,
      currentTime: status.currentTime,
      duration: status.duration,
      isBuffering: status.isBuffering,
      error: status.error ?? null,
      source: status.activeSourceUrl ?? null,
      sources: selectedAudioUrlsRef.current,
    });
  };
  useEffect(() => {
    if (screenshotPlayStarted.current || !chapterData || !isScreenshotPlay(paramPlay)) return;
    if (book?.id !== paramBookId || chapterNum !== Number(paramChapter)) return;
    if (audioReaderEntries.length === 0) return;
    screenshotPlayStarted.current = true;
    recordScreenshotAudio();
    void toggleAudio();
  }, [audioReaderEntries.length, book?.id, chapterData, chapterNum, paramBookId, paramChapter, paramPlay]);
  useEffect(() => {
    if (screenshotPlayStarted.current) recordScreenshotAudio();
  }, [
    audioStatus.activeSourceUrl,
    audioStatus.error,
    audioStatus.isBuffering,
    audioStatus.playing,
  ]);
  // And each new second of play, without redrawing the page (#906).
  const recordScreenshotAudioRef = useRef(recordScreenshotAudio);
  recordScreenshotAudioRef.current = recordScreenshotAudio;
  useEffect(() => {
    let second = -1;
    return audioPosition.subscribe(() => {
      const now = Math.floor(latestAudioStatus.current.currentTime || 0);
      if (!screenshotPlayStarted.current || now === second) return;
      second = now;
      recordScreenshotAudioRef.current();
    });
  }, [audioPosition]);

  const supportingVerses = useMemo(
    () => indexChapterVerses(supportingChapterData),
    [supportingChapterData],
  );
  const selectedVerseTexts = useMemo(
    () =>
      selectedVerseNum
        ? getParallelVerseTexts(
            chapterData,
            supportedTranslation.id,
          supportingChapterData,
          supportingTranslation?.id || null,
          selectedVerseNum,
          true,
        )
        : null,
    [
      chapterData,
      selectedVerseNum,
      supportedTranslation.id,
      supportingChapterData,
      supportingTranslation?.id,
    ],
  );
  const selectedPrimaryVerseText =
    selectedVerseTexts?.primaryText ||
    (selectedVerseNum ? getVersePlainText(selectedVerseNum) : '');
  const selectedVerseWords =
    selectedVerseNum && selectedPrimaryVerseText ? chapterWords?.[selectedVerseNum - 1] : undefined;
  const showSelectedPrimaryPinyin =
    showPinyin &&
    !!selectedPrimaryVerseText &&
    isChineseBibleTranslation(supportedTranslation.id);
  const showSelectedSupportingPinyin =
    showPinyin &&
    !!selectedVerseTexts?.supportingText &&
    !!supportingTranslation &&
    isChineseBibleTranslation(supportingTranslation.id);

  const renderPopupVerseText = (text: string) =>
    text.split(SUPERSCRIPT_MARKER_PATTERN).map((part, index) =>
      /^[⁰¹²³⁴⁵⁶⁷⁸⁹⁺]+$/.test(part) ? (
        <Text key={`popup-footnote-marker-${index}`} style={{ color: theme.colors.primary }}>
          {part}
        </Text>
      ) : (
        part
      ),
    );

  const renderStructuralText = (
    content: BibleService.ChapterHeading | BibleService.ChapterHebrewSubtitle,
  ) =>
    content.content
      .map((item) =>
        typeof item === 'string' ? item : (item as BibleService.FormattedText).text || '',
      )
      .join(content.type === 'heading' ? ' ' : '')
      .replace(/\s+/g, ' ')
      .trim();

  const renderContent = (content: BibleService.ChapterContent, index: number) => {
    switch (content.type) {
      case 'heading': {
        const primaryText = renderStructuralText(content);
        const supportingContent = getParallelStructuralContent(
          chapterData,
          supportingChapterData,
          index,
        );
        const supportingText = supportingContent
          ? renderStructuralText(supportingContent)
          : null;
        return (
          <View key={index} style={ReaderStyles.headingGroup}>
            {showPinyin && isChineseBibleTranslation(supportedTranslation.id) ? (
              <PinyinRubyText
                bold
                numberColor={theme.colors.onBackground}
                pinyinColor={theme.colors.tertiary}
                text={primaryText}
                textColor={theme.colors.onBackground}
                textScale={textScale}
              />
            ) : (
              <Text
                style={[
                  ReaderStyles.heading,
                  ReaderStyles.groupedHeading,
                  { color: theme.colors.onBackground },
                ]}
              >
                {primaryText}
              </Text>
            )}
            {supportingText &&
              supportingTranslation &&
              (showPinyin && isChineseBibleTranslation(supportingTranslation.id) ? (
                <PinyinRubyText
                  bold
                  numberColor={theme.colors.onBackground}
                  pinyinColor={theme.colors.tertiary}
                  text={supportingText}
                  textColor={theme.colors.onBackground}
                  textScale={textScale}
                  variant="supporting"
                />
              ) : (
                <Text
                  style={[
                    ReaderStyles.supportingHeading,
                    { color: theme.colors.onBackground },
                  ]}
                >
                  {supportingText}
                </Text>
              ))}
          </View>
        );
      }
      case 'hebrew_subtitle': {
        const primaryText = renderStructuralText(content);
        const supportingContent = getParallelStructuralContent(
          chapterData,
          supportingChapterData,
          index,
        );
        const supportingText = supportingContent
          ? renderStructuralText(supportingContent)
          : null;
        return (
          <View key={index} style={ReaderStyles.subtitleGroup}>
            {showPinyin && isChineseBibleTranslation(supportedTranslation.id) ? (
              <PinyinRubyText
                numberColor={theme.colors.onSurface}
                pinyinColor={theme.colors.tertiary}
                text={primaryText}
                textColor={theme.colors.onSurface}
                textScale={textScale}
                variant="supporting"
              />
            ) : (
              <Text
                style={[
                  ReaderStyles.hebrewSubtitle,
                  ReaderStyles.groupedSubtitle,
                  { color: theme.colors.onSurface },
                ]}
              >
                {content.content.map((item, i) =>
                  renderItemContent(item, i, content.content, false),
                )}
              </Text>
            )}
            {supportingText &&
              supportingTranslation &&
              (showPinyin && isChineseBibleTranslation(supportingTranslation.id) ? (
                <PinyinRubyText
                  numberColor={theme.colors.onBackground}
                  pinyinColor={theme.colors.tertiary}
                  text={supportingText}
                  textColor={theme.colors.onBackground}
                  textScale={textScale}
                  variant="supporting"
                />
              ) : (
                <Text
                  style={[
                    ReaderStyles.supportingSubtitle,
                    { color: theme.colors.onBackground },
                  ]}
                >
                  {supportingText}
                </Text>
              ))}
          </View>
        );
      }
      case 'verse':
        const { hasFootnotes, hasSubtitle } = getVerseExtras(content.number);
        const isSelected = selectedVerses.has(content.number);
        const isSaved = isVerseSaved(content.number);
        const isBeingRead = content.number === readingVerse;
        const supportingVerse = supportingVerses.get(content.number);
        const verseWords = chapterWords?.[content.number - 1];
        const verseWordTimes =
          audioVerseTimes?.key === audioVerseTimesKey
            ? audioVerseTimes.words?.[content.number - 1]
            : undefined;
        const primaryVerseText = BibleService.renderVerseToPlainText(
          supportedTranslation.id,
          content,
        );
        const showRubyPinyin =
          showPinyin && isChineseBibleTranslation(supportedTranslation.id);
        const supportingVerseText =
          supportingVerse && supportingTranslation
            ? BibleService.renderVerseToPlainText(
                supportingTranslation.id,
                supportingVerse,
              )
            : null;
        const showSupportingRubyPinyin = Boolean(
          supportingVerseText &&
          supportingTranslation &&
          showPinyin &&
          isChineseBibleTranslation(supportingTranslation.id),
        );

        // To support right-aligned liturgical markers (Selah, Higgaion) while
        // maintaining proper inline word-wrapping for prose/poetry, we segment
        // the verse. Liturgical markers are rendered as block-level right-aligned
        // elements, while the rest of the verse remains inline.
        const verseElements: React.ReactNode[] = [];
        let inlineBuffer: { item: any; index: number }[] = [];

        const flushBuffer = (key: string) => {
          if (inlineBuffer.length === 0) return;
          verseElements.push(
            <Text
              key={key}
              style={[
                ReaderStyles.verseContainer,
                ReaderStyles.hangingVerseLine,
                { color: theme.colors.onBackground },
                isSelected && { fontWeight: 'bold' },
              ]}
            >
              {inlineBuffer.map((entry) =>
                renderItemContent(
                  entry.item,
                  entry.index,
                  content.content,
                  hasFootnotes,
                  isSelected,
                  supportedTranslation.id,
                  ReaderStyles.selahMarker,
                  true,
                ),
              )}
            </Text>,
          );
          inlineBuffer = [];
        };

        content.content.forEach((item, i) => {
          const textValue = typeof item === 'string' ? item : (item as any).text || '';
          const isSelah = BibleService.isSelahMarker(supportedTranslation.id, textValue);

          if (isSelah) {
            flushBuffer(`text-pre-${i}`);
            verseElements.push(
              renderItemContent(item, i, content.content, hasFootnotes, isSelected),
            );
          } else if (typeof item === 'object' && item !== null && 'lineBreak' in item) {
            flushBuffer(`text-line-break-${i}`);
          } else {
            if (
              BibleService.startsNewBiblePoetryLine(
                content.content,
                i,
                supportedTranslation.id,
              )
            ) {
              flushBuffer(`text-line-${i}`);
            }
            inlineBuffer.push({ item, index: i });
          }
        });
        flushBuffer('text-final');

        const supportingVerseElements: React.ReactNode[] = [];
        let supportingInlineBuffer: { item: any; index: number }[] = [];

        const flushSupportingBuffer = (key: string) => {
          if (supportingInlineBuffer.length === 0) return;
          supportingVerseElements.push(
            <Text
              key={key}
              style={[
                ReaderStyles.supportingVerseText,
                ReaderStyles.hangingVerseLine,
                { color: theme.colors.onBackground },
                isSelected && { fontWeight: 'bold' },
              ]}
            >
              {supportingInlineBuffer.map((entry) =>
                renderItemContent(
                  entry.item,
                  entry.index,
                  supportingVerse?.content || [],
                  false,
                  isSelected,
                  supportingTranslation?.id,
                  [
                    ReaderStyles.supportingSelahMarker,
                    { color: theme.colors.onBackground },
                  ],
                  true,
                ),
              )}
            </Text>,
          );
          supportingInlineBuffer = [];
        };

        supportingVerse?.content.forEach((item, i) => {
          const textValue = typeof item === 'string' ? item : (item as any).text || '';
          const isSelah = supportingTranslation
            ? BibleService.isSelahMarker(supportingTranslation.id, textValue)
            : false;

          if (isSelah) {
            flushSupportingBuffer(`supporting-text-pre-${i}`);
            supportingVerseElements.push(
              renderItemContent(
                item,
                i,
                supportingVerse.content,
                false,
                isSelected,
                supportingTranslation?.id,
                [
                  ReaderStyles.supportingSelahMarker,
                  { color: theme.colors.onBackground },
                ],
              ),
            );
          } else if (typeof item === 'object' && item !== null && 'lineBreak' in item) {
            flushSupportingBuffer(`supporting-line-break-${i}`);
          } else {
            if (
              supportingTranslation &&
              BibleService.startsNewBiblePoetryLine(
                supportingVerse.content,
                i,
                supportingTranslation.id,
              )
            ) {
              flushSupportingBuffer(`supporting-line-${i}`);
            }
            supportingInlineBuffer.push({ item, index: i });
          }
        });
        flushSupportingBuffer('supporting-text-final');

        return (
          <TouchableOpacity
            key={index}
            accessibilityRole="button"
            accessibilityHint={labels.verseInteractionHint}
            onPress={() => {
              if (selectedVerses.size > 0) {
                toggleVerseSelection(content.number);
              } else {
                openVerseDetails(content.number);
              }
            }}
            onLongPress={() => toggleVerseSelection(content.number)}
            delayLongPress={400}
            activeOpacity={0.6}
            style={[
              (isSaved || isSelected) && {
                backgroundColor: isSelected
                  ? theme.colors.secondaryContainer
                  : theme.colors.verseHighlight,
                borderRadius: 4,
                marginHorizontal: -8,
                paddingHorizontal: 8,
              },
            ]}
            onLayout={(e) => {
              const { height, y: verseY } = e.nativeEvent.layout;
              const previousY = versePositions.current[content.number];
              versePositions.current[content.number] = verseY;
              verseLayouts.current[content.number] = { y: verseY, height };
              // The verse being read moves when the text size, the window, or
              // the text above it changes; keep it in the middle (#561).
              if (isBeingRead && followsReadingVerse.current) {
                followReadingVerse(content.number, false);
              }
              // A linked verse moves when the text above it grows, such as
              // pinyin made on the device after the chapter loads. Follow it
              // until the reader drags the page (#358).
              if (previousY !== undefined && previousY !== verseY) {
                const scrollY = getLinkedVerseScrollY(content.number, verseY);
                if (scrollY !== null) scrollRef.current?.scrollTo({ y: scrollY, animated: false });
              }
            }}
          >
            <View style={ReaderStyles.verseRow}>
              {isBeingRead && (
                <View
                  pointerEvents="none"
                  style={[
                    ReaderStyles.verseBeingReadMark,
                    { backgroundColor: theme.colors.primary },
                  ]}
                />
              )}
              <View
                style={[
                  ReaderStyles.verseNumberColumn,
                  { width: verseNumberColumnWidth },
                  showRubyPinyin && ReaderStyles.pinyinVerseNumberColumn,
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    ReaderStyles.verseNumber,
                    {
                      color:
                        hasFootnotes || hasSubtitle
                          ? theme.colors.onSurface
                          : theme.colors.onSurfaceVariant,
                      textDecorationLine: 'none',
                    },
                    isSelected && { fontWeight: 'bold' },
                  ]}
                >
                  {content.number}
                </Text>
              </View>
              <View style={ReaderStyles.verseBody}>
                {verseWords ? (
                  <WordByWordVerse
                    bold={isSelected}
                    fallback={
                      <View style={[ReaderStyles.primaryVerseBlock, ReaderStyles.primaryVerseContainer]}>
                        {verseElements}
                      </View>
                    }
                    number={content.number}
                    onWordRead={(y, height) => followReadingWord(content.number, y, height)}
                    reading={
                      isBeingRead && verseWordTimes
                        ? { position: audioPosition, times: verseWordTimes, audible: isAudioAudible }
                        : null
                    }
                    rightAlignedLines={primaryVerseText
                      .split('\n')
                      .map((line) =>
                        BibleService.isSelahMarker(supportedTranslation.id, line),
                      )}
                    showPinyin={showPinyin}
                    text={primaryVerseText}
                    textScale={textScale}
                    words={verseWords}
                  >
                    {supportingVerseText && supportingTranslation ? (
                      <View
                        accessible
                        accessibilityLabel={`${getTranslationLabel(supportingTranslation)}: ${supportingVerseText}`}
                      >
                        {supportingVerseElements}
                      </View>
                    ) : null}
                  </WordByWordVerse>
                ) : showRubyPinyin ? (
                  <PinyinRubyText
                    bold={isSelected}
                    numberColor={
                      hasFootnotes || hasSubtitle
                        ? theme.colors.onSurface
                        : theme.colors.onSurfaceVariant
                    }
                    pinyinColor={theme.colors.tertiary}
                    rightAlignedLines={primaryVerseText
                      .split('\n')
                      .map((line) =>
                        BibleService.isSelahMarker(supportedTranslation.id, line),
                      )}
                    text={primaryVerseText}
                    textColor={theme.colors.onBackground}
                    textScale={textScale}
                  />
                ) : (
                  <View
                    style={[
                      ReaderStyles.primaryVerseBlock,
                      supportingVerse &&
                        supportingTranslation &&
                        ReaderStyles.primaryVerseContainer,
                    ]}
                  >
                    {verseElements}
                  </View>
                )}
                {!verseWords &&
                  supportingVerse &&
                  supportingTranslation &&
                  supportingVerseText &&
                  (showSupportingRubyPinyin ? (
                    <PinyinRubyText
                      bold={isSelected}
                      pinyinColor={theme.colors.tertiary}
                      numberColor={theme.colors.onBackground}
                      rightAlignedLines={supportingVerseText
                        .split('\n')
                        .map((line) =>
                          BibleService.isSelahMarker(supportingTranslation.id, line),
                        )}
                      text={supportingVerseText}
                      textColor={theme.colors.onBackground}
                      textScale={textScale}
                      variant="supporting"
                    />
                  ) : (
                    <View
                      accessible
                      accessibilityLabel={`${getTranslationLabel(supportingTranslation)}: ${supportingVerseText}`}
                      style={ReaderStyles.supportingVerseContainer}
                    >
                      {supportingVerseElements}
                    </View>
                  ))}
              </View>
            </View>
          </TouchableOpacity>
        );
      case 'line_break':
        return <View key={index} style={ReaderStyles.lineBreak} />;
      default:
        return null;
    }
  };

  const closeModal = () => setModalType(null);

  // The selection sheet's list, and which row is the current choice, which
  // shows when it opens (#867). The books have their own, BibleBookList.
  const selectionRows: ((typeof BibleService.SUPPORTED_TRANSLATIONS)[number] | number)[] =
    sheetType === 'translation'
      ? BibleService.SUPPORTED_TRANSLATIONS.filter(
          (translation) =>
            translationSelectionRole === 'primary' ||
            // A word-by-word edition is two Bibles already, so it's never the second.
            (translation.id !== supportedTranslation.id && !getWordByWordEdition(translation.id)),
        )
      : sheetType === 'verse'
        ? Array.from({ length: chapterData?.numberOfVerses || 0 }, (_, i) => i + 1)
        : Array.from({ length: book?.numberOfChapters || 0 }, (_, i) => i + 1);
  const isCurrentSelection = (item: (typeof selectionRows)[number]) =>
    (sheetType === 'translation' &&
      typeof item === 'object' &&
      item.id ===
        (translationSelectionRole === 'primary'
          ? supportedTranslation.id
          : chosenSupportingTranslation.id)) ||
    (sheetType === 'chapter' && item === chapterNum);

  // Every Bible sheet's title row: centred, at the Bible's own text size.
  const bibleSheetHeader = {
    centeredTitle: true,
    closeLabel: labels.closeAction,
    headerTextScale: bibleUiTextScale,
    headerVariant: 'titleLarge' as const,
  };

  // A verse's Save and Share, as icons in its sheet's title row (#870), so
  // the verse and its original language get the room the buttons took. Save
  // shows whether the verse is saved, by a filled or outline bookmark.
  const selectedVerseSaved = isVerseSaved(selectedVerseNum || 0);
  const verseSheetActions = (
    <>
      <SheetTitleButton
        icon={selectedVerseSaved ? 'bookmark' : 'bookmark-outline'}
        label={labels.saveAction}
        onPress={() => toggleSavedVerses([selectedVerseNum || 0])}
        selected={selectedVerseSaved}
        testID="verse-save"
        textScale={bibleUiTextScale}
      />
      <SheetTitleButton
        icon="share-variant"
        label={labels.share}
        onPress={handleShare}
        testID="verse-share"
        textScale={bibleUiTextScale}
        variant="filled"
      />
    </>
  );

  // Saved verses' title row, in its full-screen popup.
  const renderPopupHeader = (title: string, onClose: () => void) => (
    <PopupHeader
      centered
      closeLabel={labels.closeAction}
      onClose={onClose}
      style={styles.popupHeader}
      textScale={bibleUiTextScale}
      title={title}
    />
  );

  // The hymns on the verse whose details are open, the main translation's
  // hymnal first: the reverse of a hymn's verse chip.
  const verseHymns = useMemo(
    () =>
      book && selectedVerseNum
        ? getHymnsForVerse(book.id, chapterNum, selectedVerseNum, supportedTranslation.lang)
        : [],
    [book, chapterNum, selectedVerseNum, supportedTranslation.lang],
  );
  // Opens a hymn on the hymnal page, whose way back returns to this verse.
  const openVerseHymn = ({ hymnalId, number }: (typeof verseHymns)[number]) => {
    closeModal();
    const verse = String(selectedVerseNum || 1);
    const backTo = `/bible?${new URLSearchParams({
      translationId: supportedTranslation.id,
      bookId: book?.id || '',
      chapter: String(chapterNum),
      verseStart: verse,
      verseEnd: verse,
    }).toString()}`;
    router.push({
      pathname: HYMNALS[hymnalId].route,
      params: { hymnNum: String(number), backTo },
    } as any);
  };

  const handleBibleVerseSearchPress = (verseNumber: number) => {
    forgetPendingScrolls();
    const verseY = versePositions.current[verseNumber];
    if (verseY !== undefined) {
      scrollRef.current?.scrollTo({ y: Math.max(0, verseY - VERSE_SCROLL_TOP_OFFSET), animated: true });
    }
  };

  // Whole-Bible search (#516). The header searches the translations on screen,
  // and a result opens here: in this chapter it scrolls to the verse, and
  // elsewhere it opens like a verse link, keeping the reader's translations.
  const openSearchReference = (reference: BibleService.ParsedScriptureReference) => {
    if (reference.bookId === book?.id && reference.chapter === chapterNum) {
      if (reference.verseStart) handleBibleVerseSearchPress(reference.verseStart);
      return;
    }
    forgetPendingScrolls();
    const verseStart = reference.verseStart ? String(reference.verseStart) : '';
    router.setParams({
      translationId: supportedTranslation.id,
      bookId: reference.bookId,
      chapter: String(reference.chapter),
      verseStart,
      verseEnd: verseStart ? String(reference.verseEnd || reference.verseStart) : '',
      referenceRequest: BibleService.createScriptureReferenceRequest(),
    } as any);
  };
  const openSearchReferenceRef = useRef(openSearchReference);
  openSearchReferenceRef.current = openSearchReference;
  const bibleSearch = useMemo<BibleSearchOptions>(
    () => ({
      translationIds: [supportedTranslation.id, ...(supportingTranslation ? [supportingTranslation.id] : [])],
      // Named as the book list names them, as the results show verses' words (#723).
      books: getSearchBooks(books, supportedTranslation.lang, language),
      bookId: book?.id,
      chapter: chapterNum,
      onOpen: (reference) => openSearchReferenceRef.current(reference),
    }),
    [supportedTranslation.id, supportedTranslation.lang, supportingTranslation?.id, books, book?.id, chapterNum, language],
  );

  const hasChapterAudio = audioReaderEntries.length > 0;
  const dockExtraHeight =
    (hasChapterAudio ? dockLayout.audioDockHeight : 0) +
    // The line for no connection can wrap past the progress bar's height.
    (hasChapterAudio && audioOfflineLine
      ? Math.max(0, audioOfflineLineHeight - dockLayout.audioTimelineHeight)
      : 0) +
    (isSelectionActive ? dockLayout.selectionBarHeight : 0);
  const fullDockContentHeight = dockLayout.chapterDockHeight + dockExtraHeight;
  const dockViewportLayout = getBibleDockViewportLayout({
    bottomInset: bottomDockInset,
    bottomTabHeight: bottomTabContentHeight,
    contentHeight: fullDockContentHeight,
    headerHeight,
    hiddenContentHeight: fullDockContentHeight,
    viewportHeight,
  });
  const animatedControlDockHeight = menuAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [dockViewportLayout.hiddenHeight, dockViewportLayout.visibleHeight],
  });
  // Below the card, the room for the capsule while it shows.
  const animatedDockBottomClearance = menuAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [bottomDockInset, bottomDockInset + bottomTabContentHeight],
  });
  const dockNeedsVerticalScroll =
    dockViewportLayout.hiddenNeedsScroll || dockViewportLayout.visibleNeedsScroll;
  // Keep the book/chapter/verse controls between the navigation arrows. Other
  // dock controls may still stack at large text sizes, but these three compact
  // selectors remain a single horizontal navigation row.
  const stackChapterControls = false;
  const chipPaddingHorizontal = getDockPillPaddingHorizontal({ cardWidth: dockCardWidth, dockTextScale, textScale });

  const renderPreviousChapterButton = () =>
    !isFirstChapter ? (
      <IconButton
        icon="chevron-left"
        size={scaleTypographyMetric(26, bibleUiTextScale)}
        onPress={() => navigateToChapter('prev')}
        accessibilityLabel={labels.previousChapter}
        style={ReaderStyles.navIcon}
      />
    ) : (
      <View style={ReaderStyles.buttonPlaceholder} />
    );

  const renderNextChapterButton = () =>
    !isLastChapter ? (
      <IconButton
        icon="chevron-right"
        size={scaleTypographyMetric(26, bibleUiTextScale)}
        onPress={() => navigateToChapter('next')}
        accessibilityLabel={labels.nextChapterA11y}
        style={ReaderStyles.navIcon}
      />
    ) : (
      <View style={ReaderStyles.buttonPlaceholder} />
    );

  // A hidden, full-width copy of a dock pill, for measuring.
  const renderPillMeasure = (label: string, onWidth: (width: number) => void) => (
    <View
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      onLayout={(event) => onWidth(Math.ceil(event.nativeEvent.layout.width))}
      style={[
        ReaderStyles.pill,
        {
          borderWidth: 1,
          minHeight: dockLayout.controlHeight,
          paddingHorizontal: chipPaddingHorizontal,
          minWidth: MIN_TAP_TARGET,
          position: 'absolute',
          left: 0,
          top: 0,
          opacity: 0,
        },
      ]}
    >
      <Text maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE} numberOfLines={1} style={ReaderStyles.pillText}>
        {label}
      </Text>
      <AppIcon name="chevron-down" size={14} scaleWithText={false} color={theme.colors.primary} />
    </View>
  );

  // The pill is a control, so it names the book in the app's language, even
  // while the CUV is read in an English app (#723). The lists name it in both.
  const bookName = book ? getBookPillName(book, supportedTranslation.lang, language) : '...';
  const bookAbbreviation = book ? getBookPillAbbreviation(book.id, language, bookName) : bookName;
  // A shown pill's chevron, dropped when the row is short of room.
  const renderPillChevron = () =>
    dockPillLabels.chevrons ? (
      <AppIcon
        pointerEvents="none"
        name="chevron-down"
        size={14}
        scaleWithText={false}
        color={theme.colors.primary}
      />
    ) : null;

  const renderChapterSelectors = () => (
    <View
      onLayout={(event) => setDockPillsWidth(Math.floor(event.nativeEvent.layout.width))}
      style={[
        ReaderStyles.pillsContainer,
        stackChapterControls && styles.stackedPillsContainer,
      ]}
    >
      {renderPillMeasure(bookName, setBookPillWidth)}
      {renderPillMeasure(bookAbbreviation, setShortBookPillWidth)}
      {renderPillMeasure(String(chapterNum), setChapterLabelWidth)}
      {renderPillMeasure(labels.verse, setVersePillWidth)}
      {renderPillMeasure(labels.verseShort, setShortVersePillWidth)}
      <TouchableOpacity
        style={[
          ReaderStyles.pill,
          stackChapterControls && styles.stackedPill,
          {
            backgroundColor: getDockControlColor(theme),
            borderColor: getDockControlBorderColor(theme),
            borderWidth: 1,
            minHeight: dockLayout.controlHeight,
            // When the three chips don't fit, only the book name shortens. The
            // chapter number and the Verse label keep their width, up to a share
            // of the row that leaves the book chip room even at the largest
            // text sizes, so the row never runs over the chapter arrows.
            // Narrower side padding than other pills leaves room for "Psalms",
            // "119", and "Verse" on most iPhones.
            paddingHorizontal: chipPaddingHorizontal,
            minWidth: MIN_TAP_TARGET,
            flexBasis: 'auto',
            flexGrow: dockPillGrowth.book,
            flexShrink: 1,
          },
        ]}
        onPress={() => setModalType('book')}
        accessibilityRole="button"
        accessibilityLabel={`${labels.book}: ${bookName}`}
      >
        <Text
          maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
          pointerEvents="none"
          numberOfLines={1}
          ellipsizeMode="tail"
          style={[ReaderStyles.pillText, { color: getDockControlContentColor(theme) }]}
        >
          {dockPillLabels.shortBook ? bookAbbreviation : bookName}
        </Text>
        {renderPillChevron()}
      </TouchableOpacity>

      <TouchableOpacity
        style={[
          ReaderStyles.pill,
          stackChapterControls && styles.stackedPill,
          {
            backgroundColor: getDockControlColor(theme),
            borderColor: getDockControlBorderColor(theme),
            borderWidth: 1,
            minHeight: dockLayout.controlHeight,
            paddingHorizontal: chipPaddingHorizontal,
            minWidth: MIN_TAP_TARGET,
            flexBasis: 'auto',
            flexGrow: dockPillGrowth.chapter,
            flexShrink: 0,
            maxWidth: '30%',
          },
        ]}
        onPress={() => setModalType('chapter')}
        accessibilityRole="button"
        accessibilityLabel={`${labels.chapter}: ${chapterNum}`}
      >
        <Text
          maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
          pointerEvents="none"
          numberOfLines={1}
          ellipsizeMode="tail"
          style={[ReaderStyles.pillText, { color: getDockControlContentColor(theme) }]}
        >
          {chapterNum}
        </Text>
        {renderPillChevron()}
      </TouchableOpacity>

      <TouchableOpacity
        style={[
          ReaderStyles.pill,
          stackChapterControls && styles.stackedPill,
          {
            backgroundColor: getDockControlColor(theme),
            borderColor: getDockControlBorderColor(theme),
            borderWidth: 1,
            minHeight: dockLayout.controlHeight,
            paddingHorizontal: chipPaddingHorizontal,
            minWidth: MIN_TAP_TARGET,
            flexBasis: 'auto',
            flexGrow: dockPillGrowth.verse,
            flexShrink: 0,
            // Capped only once the labels are shortened: while all three fit
            // whole, the cap would cut "Versículo" short on a phone's card
            // for nothing.
            maxWidth: shortVerseLabel ? '40%' : undefined,
          },
        ]}
        onPress={() => setModalType('verse')}
        accessibilityRole="button"
        accessibilityLabel={labels.verse}
      >
        <Text
          maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
          pointerEvents="none"
          numberOfLines={1}
          ellipsizeMode="tail"
          style={[ReaderStyles.pillText, { color: getDockControlContentColor(theme) }]}
        >
          {shortVerseLabel ? labels.verseShort : labels.verse}
        </Text>
        {renderPillChevron()}
      </TouchableOpacity>
    </View>
  );

  const renderChapterNavigationDock = () => (
    <View
      style={[
        ReaderStyles.dockInner,
        stackChapterControls && styles.stackedDockInner,
        {
          height: stackChapterControls
            ? dockLayout.dockHeight
            : dockLayout.chapterDockHeight,
          // A faint line between the audio row and this one.
          borderTopColor: theme.colors.outlineVariant,
          borderTopWidth: hasChapterAudio ? StyleSheet.hairlineWidth : 0,
        },
        fullscreenEdgeInset > 0 && { paddingHorizontal: fullscreenEdgeInset },
      ]}
    >
      {stackChapterControls ? (
        <>
          {renderChapterSelectors()}
          <View style={styles.stackedNavigationRow}>
            <View style={ReaderStyles.sideSlot}>{renderPreviousChapterButton()}</View>
            <View style={ReaderStyles.sideSlot}>{renderNextChapterButton()}</View>
          </View>
        </>
      ) : (
        <>
          <View style={ReaderStyles.sideSlot}>{renderPreviousChapterButton()}</View>
          {renderChapterSelectors()}
          <View style={ReaderStyles.sideSlot}>{renderNextChapterButton()}</View>
        </>
      )}
    </View>
  );

  return (
    <View style={NavigationStyles.container}>
      <Stack.Screen
        options={
          {
            title: book ? `${book.name} ${chapterNum}` : labels.bible,
            backTo: paramBackTo,
            bibleTranslation: supportingTranslation
              ? `${supportedTranslation.shortName} + ${supportingTranslation.shortName}`
              : supportedTranslation.shortName,
            bibleTranslationItems: [
              supportedTranslation,
              ...(supportingTranslation ? [supportingTranslation] : []),
            ].map((translation, index) => ({
              badge: BibleService.getBibleTranslationLanguageBadge(translation.lang),
              // A word-by-word edition's name is long, and its English verse is
              // part of it, so EN alone leaves room for the name in large text.
              label: wordByWordEdition && index > 0 ? '' : translation.shortName,
            })),
            bibleTranslationAccessibilityLabel: supportingTranslation
              ? `${labels.primaryTranslation}: ${getTranslationLabel(
                  supportedTranslation,
                )}. ${labels.supportingTranslation}: ${getTranslationLabel(
                  supportingTranslation,
                )}`
              : getTranslationLabel(supportedTranslation),
            onBibleTranslationPress: () => {
              setTranslationSelectionRole('primary');
              setModalType('translation');
            },
            onBibleSavedVersesPress: () => setModalType('saved'),
            bibleSavedVerseCount: savedVerses.length,
            bibleSavedVersesLabel: labels.savedVerses,
            bibleSearch,
          } as any
        }
      />
      <ScrollView
        ref={scrollRef}
        bounces={true}
        alwaysBounceVertical={true}
        scrollEventThrottle={32}
        onScroll={handleScroll}
        onScrollBeginDrag={handleScrollBeginDrag}
        onScrollEndDrag={handleScrollEnd}
        onMomentumScrollEnd={handleScrollEnd}
        contentContainerStyle={[
          ReaderStyles.scrollContent,
          readingColumnStyle,
          {
            paddingTop: headerHeight + 10,
            paddingBottom: dockViewportLayout.visibleHeight + FOOTER_PADDING_GUTTER,
          },
        ]}
      >
        {loading ? (
          <ActivityIndicator style={ReaderStyles.loader} color={theme.colors.primary} />
        ) : (
          <>
            {wordByWordEdition && chapterData && (
              <View style={ReaderStyles.wordByWordNoteBlock}>
                <WordByWordNote style={ReaderStyles.wordByWordNote} text={labels.wordByWordNote} />
              </View>
            )}
            <Fragment key={getChapterLoadKey(chapterData)}>
              {chapterData?.chapter.content.map((c, i) => renderContent(c, i))}
            </Fragment>
            {chapterData?.translation.attribution && !loading && (
              <Text
                variant="labelSmall"
                style={{
                  textAlign: 'center',
                  marginTop: 24,
                  marginBottom: 20,
                  opacity: 0.5,
                }}
              >
                {/* In the app's language (#807). */}
                {BibleService.getTranslationAttribution(chapterData.translation, language)}
              </Text>
            )}
            {/* WordProject asks for a link to its site and app (docs/LEGAL.md). */}
            {wordProjectCredit && !loading && (
              <Text
                variant="labelSmall"
                accessibilityRole="link"
                onPress={() => openURL(wordProjectCredit.url)}
                style={{
                  textAlign: 'center',
                  marginTop: chapterData?.translation.attribution ? 0 : 24,
                  marginBottom: 20,
                  opacity: 0.5,
                  textDecorationLine: 'underline',
                }}
              >
                {wordProjectCredit.language === 'cantonese'
                  ? labels.cantoneseAudioCredit
                  : labels.spanishAudioCredit}
              </Text>
            )}
          </>
        )}
      </ScrollView>

      {/* The header hides while reading; this keeps scrolled text from running
          under the status bar's clock and icons. */}
      <View
        pointerEvents="none"
        style={[
          styles.statusBarBackdrop,
          { backgroundColor: theme.colors.background, height: insets.top },
        ]}
      />

      {/* Control Dock: Sticky Bottom Navigation & Action Bar */}
      <Animated.View
        style={[
          ReaderStyles.controlDock,
          {
            bottom: 0,
            height: animatedControlDockHeight,
            transform: [{ translateY: dockTranslateY }],
            elevation: 5, // Higher than the audio button's 4 to prioritize nav touches
            zIndex: 10,
          },
          {
            left: (viewportWidth - dockCardWidth) / 2,
            right: (viewportWidth - dockCardWidth) / 2,
            overflow: 'visible',
          },
        ]}
      >
        {/* A soft halo of the page's colour around the card, and around the
            capsule's place below it, so the page fades out just around them
            and shows beside them (#681). On a phone the verses' column is no
            wider than the card, so little shows beside it there. The capsule
            has none of its own here: drawn over the page, it would wash over
            the card. */}
        <FloatingHalo
          background={theme.colors.background}
          style={{ borderRadius: 24, top: 0, left: 0, right: 0, bottom: animatedDockBottomClearance }}
        />
        <FloatingHalo
          background={theme.colors.background}
          style={{
            borderRadius: 999,
            bottom: 0,
            height: Animated.add(animatedDockBottomClearance, 24),
            left: (dockCardWidth - getCapsuleTabBarWidth(viewportWidth)) / 2,
            right: (dockCardWidth - getCapsuleTabBarWidth(viewportWidth)) / 2,
          }}
        />
        <View style={[styles.dockCard, getFloatingSurfaceStyle(theme)]}>
        <ScrollView
          style={styles.controlDockScroll}
          scrollEnabled={!isScrubGestureActive}
          contentContainerStyle={styles.controlDockScrollContent}
          alwaysBounceVertical={false}
          bounces={dockNeedsVerticalScroll}
          nestedScrollEnabled
          showsVerticalScrollIndicator={dockNeedsVerticalScroll}
        >
          {/* Selection Actions Bar (Integrated) */}
          {isSelectionActive && (
            <View>
              <View
                style={[
                  styles.selectionBarInner,
                  { minHeight: dockLayout.selectionBarHeight, paddingHorizontal: 8 },
                ]}
              >
                <IconButton
                  icon="close"
                  accessibilityLabel={labels.cancel}
                  onPress={clearSelection}
                  style={styles.selectionIconAction}
                />
                <Text
                  maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
                  accessibilityLiveRegion="polite"
                  numberOfLines={2}
                  style={[styles.selectionCount, { color: theme.colors.onBackground }]}
                >
                  {labels.selectedVersesLabel(selectedVerses.size)}
                </Text>
                <IconButton
                  mode="contained-tonal"
                  icon={
                    areVersesSaved(Array.from(selectedVerses))
                      ? 'bookmark-remove'
                      : 'bookmark-plus'
                  }
                  accessibilityLabel={
                    areVersesSaved(Array.from(selectedVerses))
                      ? labels.removeAction
                      : labels.saveAction
                  }
                  onPress={async () => {
                    await toggleSavedVerses(Array.from(selectedVerses));
                    clearSelection();
                  }}
                  style={styles.selectionIconAction}
                />
                <IconButton
                  mode="contained"
                  icon="share-variant"
                  accessibilityLabel={labels.shareAction}
                  onPress={handleShare}
                  style={styles.selectionIconAction}
                />
              </View>
            </View>
          )}

          {hasChapterAudio && (
            <View
              style={[
                ReaderStyles.audioDock,
                {
                  minHeight: dockLayout.audioDockHeight,
                  // The dock's own colour sets it off from the page now (#589).
                  borderTopWidth: 0,
                  paddingHorizontal: 12,
                },
              ]}
            >
              <View
                style={[
                  ReaderStyles.audioControlRow,
                  dockLayout.stackControls && styles.stackedAudioControlRow,
                  { gap: audioRowLayout.gap },
                ]}
              >
                <TouchableOpacity
                  onPress={() => setAudioSettingsVisible(true)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    selectedAudioLanguage
                      ? `${labels.audioSettings}, ${labels.audioLanguage}: ${labels[selectedAudioLanguage.language]}`
                      : labels.audioSettings
                  }
                  accessibilityHint={`${
                    downloadTip.marksButton ? `${getBibleAudioDownloadTipLine(language)} ` : ''
                  }${
                    offersAudioLanguages ? labels.audioLanguage : labels.narrator
                  }, ${labels.audioSource}`}
                  style={[
                    ReaderStyles.audioSideControl,
                    audioSideButtonStyle,
                    {
                      backgroundColor: getDockControlColor(theme),
                      borderWidth: 1,
                      borderColor: getDockControlBorderColor(theme),
                    },
                  ]}
                >
                  {selectedAudioLanguage ? (
                    <Text
                      maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
                      pointerEvents="none"
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      style={[
                        styles.audioLanguageMark,
                        { color: getDockControlContentColor(theme) },
                      ]}
                    >
                      {getAudioLanguageMark(selectedAudioLanguage)}
                    </Text>
                  ) : (
                    <AppIcon
                      pointerEvents="none"
                      name="account-voice"
                      size={24}
                      textScale={bibleUiTextScale}
                      color={getDockControlContentColor(theme)}
                    />
                  )}
                  <BibleAudioDownloadTipMarks
                    color={theme.colors.primary}
                    visible={downloadTip.marksButton}
                  />
                </TouchableOpacity>

                <View style={[ReaderStyles.audioTransportControls, { gap: audioRowLayout.gap }]}>
                  <IconButton
                    icon="rewind-10"
                    iconColor={theme.colors.onSurface}
                    size={audioRowLayout.iconSize}
                    onPress={() => skipAudio(-10000)}
                    disabled={!loadedAudioUrlRef.current || !audioDurationMillis}
                    accessibilityLabel={labels.back10}
                    style={ReaderStyles.audioAction}
                  />
                  <IconButton
                    // While the line for no connection shows, the player is
                    // still trying, and a tap pauses it (#801).
                    icon={isPlaying || audioOfflineLine ? 'pause' : 'play'}
                    mode="contained"
                    containerColor={theme.colors.tertiary}
                    iconColor={theme.colors.onPrimary}
                    size={audioRowLayout.iconSize}
                    onPress={toggleAudio}
                    disabled={isAudioLoading && !loadedAudioUrlRef.current}
                    accessibilityLabel={labels.audioPlayer}
                    style={ReaderStyles.audioPlayButton}
                  />
                  <IconButton
                    icon="fast-forward-30"
                    iconColor={theme.colors.onSurface}
                    size={audioRowLayout.iconSize}
                    onPress={() => skipAudio(30000)}
                    disabled={!loadedAudioUrlRef.current || !audioDurationMillis}
                    accessibilityLabel={labels.forward30}
                    style={ReaderStyles.audioAction}
                  />
                </View>

                <TouchableOpacity
                  onPress={() => setSleepTimerVisible(true)}
                  accessibilityRole="button"
                  accessibilityLabel={labels.sleepTimer}
                  accessibilityState={{ selected: sleepTimerSetting !== null }}
                  style={[
                    ReaderStyles.audioSideControl,
                    audioSideButtonStyle,
                    {
                      backgroundColor: getDockControlColor(theme),
                      borderWidth: 1,
                      borderColor: getDockControlBorderColor(theme),
                    },
                    // While it's on, it fills in like the play button.
                    sleepTimerSetting !== null && {
                      backgroundColor: theme.colors.tertiary,
                      borderColor: theme.colors.tertiary,
                    },
                  ]}
                >
                  <AppIcon
                    name="timer-outline"
                    size={25}
                    textScale={bibleUiTextScale}
                    color={
                      sleepTimerSetting !== null
                        ? theme.colors.onPrimary
                        : getDockControlContentColor(theme)
                    }
                  />
                </TouchableOpacity>
              </View>

              {audioOfflineLine && (
                // In the progress bar's place until audio plays (#801). Its
                // "not downloaded" opens a popup about listening offline, as a
                // link with a 44-point target that stays clear of the buttons.
                <View
                  accessibilityLiveRegion="polite"
                  onLayout={(event) => setAudioOfflineLineHeight(event.nativeEvent.layout.height)}
                  style={[
                    styles.audioOfflineLineRow,
                    { minHeight: Math.max(dockLayout.audioTimelineHeight, MIN_TAP_TARGET) },
                  ]}
                >
                  <Text
                    maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
                    numberOfLines={1}
                    style={[styles.audioOfflineLine, { color: theme.colors.onSurface }]}
                  >
                    {`${audioOfflineCopy.connection} · `}
                  </Text>
                  {audioDownloadNarrator ? (
                    <TouchableOpacity
                      accessibilityRole="link"
                      accessibilityLabel={audioOfflineCopy.linkLabel}
                      onPress={() => setAudioOfflinePopupVisible(true)}
                      style={styles.audioOfflineLink}
                    >
                      <Text
                        maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
                        numberOfLines={1}
                        style={[styles.audioOfflineLine, styles.audioOfflineLinkText, { color: theme.colors.primary }]}
                      >
                        {audioOfflineCopy.notDownloaded}
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <Text
                      maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
                      numberOfLines={1}
                      style={[styles.audioOfflineLine, { color: theme.colors.onSurface }]}
                    >
                      {audioOfflineCopy.notDownloaded}
                    </Text>
                  )}
                </View>
              )}
              {/* Redraws by itself as the position moves (#906). */}
              <AudioPositionView store={audioPosition}>
                {(audioPositionMillis) => (
                  <View
                    style={[
                      ReaderStyles.audioTimelineRow,
                      // The line for no connection shows instead (#801).
                      !!audioOfflineLine && styles.hiddenAudioTimelineRow,
                    ]}
                  >
                    <Text
                      maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
                      style={[
                        ReaderStyles.audioTimeText,
                        ReaderStyles.audioElapsedTimeText,
                        { color: theme.colors.onSurfaceVariant },
                      ]}
                    >
                      {formatAudioTime(scrubPositionMillis ?? audioPositionMillis)}
                    </Text>
                    <View
                      pointerEvents="box-only"
                      accessible
                      accessibilityRole="adjustable"
                      accessibilityLabel={labels.audioPlayer}
                      accessibilityValue={{
                        min: 0,
                        max: Math.round(audioDurationMillis / 1000),
                        now: Math.round((scrubPositionMillis ?? audioPositionMillis) / 1000),
                        text: `${formatAudioTime(
                          scrubPositionMillis ?? audioPositionMillis,
                        )} / ${formatAudioTime(audioDurationMillis)}`,
                      }}
                      accessibilityActions={[
                        { name: 'decrement', label: labels.back10 },
                        { name: 'increment', label: labels.forward30 },
                      ]}
                      onAccessibilityAction={(event) => {
                        skipAudio(
                          event.nativeEvent.actionName === 'increment' ? 30000 : -10000,
                        );
                      }}
                      style={[
                        ReaderStyles.audioScrubberTouchTarget,
                      ]}
                      onLayout={(event) => {
                        audioScrubberWidth.current = event.nativeEvent.layout.width || 1;
                      }}
                      onStartShouldSetResponder={() =>
                        audioDurationMillis > 0 && !isAudioLoading
                      }
                      onMoveShouldSetResponder={() =>
                        audioDurationMillis > 0 && !isAudioLoading
                      }
                      onResponderTerminationRequest={() => false}
                      onResponderGrant={beginScrubbing}
                      onResponderMove={updateScrubbing}
                      onResponderRelease={finishScrubbing}
                      onResponderTerminate={cancelScrubbing}
                    >
                      <View pointerEvents="none" style={ReaderStyles.audioTrack}>
                        <View
                          style={[
                            ReaderStyles.audioPlayedTrack,
                            {
                              backgroundColor: theme.colors.tertiary,
                              width: `${
                                audioDurationMillis
                                  ? Math.min(
                                      100,
                                      ((scrubPositionMillis ?? audioPositionMillis) /
                                        audioDurationMillis) *
                                        100,
                                    )
                                  : 0
                              }%`,
                            },
                          ]}
                        />
                        <View
                          style={[
                            ReaderStyles.audioThumb,
                            {
                              backgroundColor: theme.colors.tertiary,
                              left: `${
                                audioDurationMillis
                                  ? Math.min(
                                      100,
                                      ((scrubPositionMillis ?? audioPositionMillis) /
                                        audioDurationMillis) *
                                        100,
                                    )
                                  : 0
                              }%`,
                            },
                          ]}
                        />
                      </View>
                    </View>
                    {/* No spinner behind the line for no connection: a hidden
                        one could still animate. */}
                    {isAudioLoading && !audioOfflineLine ? (
                      <ActivityIndicator size={12} color={theme.colors.tertiary} />
                    ) : (
                      <Text
                        maxFontSizeMultiplier={HEADER_MAX_FONT_SCALE}
                        style={[
                          ReaderStyles.audioTimeText,
                          { color: theme.colors.onSurfaceVariant },
                        ]}
                      >
                        {formatAudioTime(audioDurationMillis)}
                      </Text>
                    )}
                  </View>
                )}
              </AudioPositionView>
            </View>
          )}

          {renderChapterNavigationDock()}
        </ScrollView>
        </View>
        {/* Below the card, the capsule's room while it shows. */}
        <Animated.View style={{ height: animatedDockBottomClearance }} />
      </Animated.View>

      <BibleAudioOfflinePopup
        visible={audioOfflinePopupVisible}
        onClose={() => setAudioOfflinePopupVisible(false)}
        onOpen={openOfflineBibleAudio}
      />

      <AppSheet
        testID="bible-audio-settings"
        visible={audioSettingsVisible}
        onDismiss={() => setAudioSettingsVisible(false)}
        title={labels.audioSettings}
        {...bibleSheetHeader}
      >
        <Divider />
        <PopupScrollView ref={audioSettingsScrollRef}>
          {/* A learner's edition has only its own recording, so there's no
              narrator to choose, only who reads it (#1012). */}
          {wordByWordEdition ? (
            <Text
              style={[
                styles.pressRowCaption,
                styles.audioSettingsHelper,
                styles.audioSettingsCredit,
                { color: theme.colors.onSurfaceVariant },
              ]}
            >
              {`${labels.wordByWord} · ${WORD_BY_WORD_READER}`}
            </Text>
          ) : (
            <>
              <Text
                variant="titleMedium"
                style={[
                  styles.audioSettingsSectionTitle,
                  { color: theme.colors.onSurface },
                ]}
              >
                {offersAudioLanguages ? labels.audioLanguage : labels.narrator}
              </Text>
              {audioReaderEntries.map(([reader]) => {
                const isSelected = reader === selectedAudioReader;
                const audioLanguage = CUV_AUDIO_READERS[reader];
                // Chinese interfaces show the mark alone; others add the name.
                // Others lead with their language, as Offline Bible Audio
                // names them: "English – Souer (BSB)" (#556).
                const readerLabel = audioLanguage
                  ? language === 'zh' || language === 'zh-cn'
                    ? getAudioLanguageMark(audioLanguage)
                    : `${getAudioLanguageMark(audioLanguage)} ${labels[audioLanguage.language]}`
                  : getBibleAudioNarratorName(getBibleAudioNarrator(supportedTranslation.id, reader), language) ??
                    getAudioReaderLabel(reader);
                const readerCredit = audioLanguage?.credit;
                return (
                  <TouchableOpacity
                    key={reader}
                    accessibilityRole="button"
                    accessibilityLabel={
                      readerCredit ? `${readerLabel}, ${readerCredit}` : readerLabel
                    }
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => selectAudioReader(reader)}
                    style={styles.pressRow}
                  >
                    <AppIcon
                      pointerEvents="none"
                      name="account-voice"
                      size={24}
                      textScale={bibleUiTextScale}
                      color={theme.colors.onSurface}
                    />
                    <View style={styles.pressRowLabel}>
                      <Text
                        style={[
                          styles.pressRowTitle,
                          isSelected
                            ? { color: theme.colors.primary, fontWeight: '700' }
                            : { color: theme.colors.onSurface },
                        ]}
                      >
                        {readerLabel}
                      </Text>
                      {readerCredit && (
                        <Text
                          style={[
                            styles.pressRowCaption,
                            { color: theme.colors.onSurfaceVariant },
                          ]}
                        >
                          {readerCredit}
                        </Text>
                      )}
                    </View>
                    {isSelected && (
                      <AppIcon
                        pointerEvents="none"
                        name="check"
                        size={24}
                        textScale={bibleUiTextScale}
                        color={theme.colors.primary}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </>
          )}

          {wordByWordEdition && selectedAudioReader === WORD_BY_WORD_READER && (
            <SwitchRow
              label={labels.readChineseVerse}
              description={labels.readChineseVerseHelp}
              value={readsChineseVerse}
              onValueChange={setReadsChineseVerse}
              style={styles.pinyinPreferenceRow}
              labelStyle={styles.pressRowText}
              descriptionStyle={styles.pinyinPreferenceHelp}
            />
          )}

{/* Opened by the tip, the popup scrolls to Listen offline, below
              however many narrators there are. */}
          <View
            onLayout={(event) => {
              if (!downloadTip.showsLine || scrolledToDownloadTipRef.current) return;
              scrolledToDownloadTipRef.current = true;
              audioSettingsScrollRef.current?.scrollTo({
                y: event.nativeEvent.layout.y,
                animated: false,
              });
            }}
          >
            <BibleAudioOfflineSection
              book={book ? { id: book.id, name: bookName } : undefined}
              onOpen={(narrator) => {
                setAudioSettingsVisible(false);
                router.push({
                  pathname: '/you/audio-downloads',
                  params: { backTo: '/bible', narrator, bookId: book?.id ?? '' },
                } as any);
              }}
              reader={selectedAudioReader}
              showsTip={downloadTip.showsLine}
              styles={{
                divider: styles.audioSettingsDivider,
                helper: styles.audioSettingsHelper,
                row: styles.pressRow,
                rowCaption: styles.pressRowCaption,
                rowLabel: styles.pressRowLabel,
                rowTitle: styles.pressRowTitle,
                sectionTitle: styles.audioSettingsSectionTitle,
              }}
              textScale={bibleUiTextScale}
              translationId={supportedTranslation.id}
            />
          </View>

          {availableAudioSources.length > 0 && (
            <>
              <Divider style={styles.audioSettingsDivider} />
              <Text
                variant="titleMedium"
                style={[
                  styles.audioSettingsSectionTitle,
                  { color: theme.colors.onSurface },
                ]}
              >
                {labels.audioSource}
              </Text>
              {availableAudioSources.map((sourceUrl) => {
                const sourceId = getBibleAudioSourceId(sourceUrl);
                const isSelected = sourceId === selectedAudioSourceId;
                return (
                  <TouchableOpacity
                    key={sourceId}
                    accessibilityRole="button"
                    accessibilityLabel={getBibleAudioSourceLabel(sourceUrl)}
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => selectAudioSource(sourceUrl)}
                    style={styles.pressRow}
                  >
                    <AppIcon
                      pointerEvents="none"
                      name="server-network"
                      size={24}
                      textScale={bibleUiTextScale}
                      color={theme.colors.onSurface}
                    />
                    <Text
                      style={[
                        styles.pressRowText,
                        isSelected
                          ? { color: theme.colors.primary, fontWeight: '700' }
                          : { color: theme.colors.onSurface },
                      ]}
                    >
                      {getBibleAudioSourceLabel(sourceUrl)}
                    </Text>
                    {isSelected && (
                      <AppIcon
                        pointerEvents="none"
                        name="check"
                        size={24}
                        textScale={bibleUiTextScale}
                        color={theme.colors.primary}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </>
          )}
          {androidAudioBrowserName && (
            <>
              <Divider style={styles.audioSettingsDivider} />
              <Text
                variant="titleMedium"
                style={[
                  styles.audioSettingsSectionTitle,
                  { color: theme.colors.onSurface },
                ]}
              >
                {labels.backgroundPlayback}
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={labels.backgroundPlaybackHelp}
                onPress={openBackgroundAudioGuidance}
                style={styles.pressRow}
              >
                <AppIcon
                  pointerEvents="none"
                  name="battery-lock-open"
                  size={24}
                  textScale={bibleUiTextScale}
                  color={theme.colors.onSurface}
                />
                <Text
                  style={[styles.pressRowText, { color: theme.colors.onSurface }]}
                >
                  {labels.backgroundPlaybackHelp}
                </Text>
                <AppIcon
                  pointerEvents="none"
                  name="chevron-right"
                  size={24}
                  textScale={bibleUiTextScale}
                  color={theme.colors.primary}
                />
              </TouchableOpacity>
            </>
          )}
        </PopupScrollView>
      </AppSheet>

      <Portal>
        <Modal
          visible={backgroundAudioGuidanceVisible}
          onDismiss={() => setBackgroundAudioGuidanceVisible(false)}
          contentContainerStyle={[
            ReaderStyles.modalContent,
            popupWidthStyle,
            { maxHeight: popupMaxHeight },
            getPopupSurfaceStyle(theme),
          ]}
        >
          <View style={ReaderStyles.modalInner}>
            <Text
              variant="titleLarge"
              style={[ReaderStyles.modalTitle, { color: theme.colors.onSurface }]}
            >
              {labels.backgroundAudioTitle}
            </Text>
            <Divider />
            <PopupScrollView contentContainerStyle={styles.backgroundAudioGuidanceBody}>
              <Text variant="bodyLarge" style={{ color: theme.colors.onSurface }}>
                {labels.backgroundAudioBody.replace(
                  '{browser}',
                  androidAudioBrowserName || 'browser',
                )}
              </Text>
              <Text
                variant="bodyMedium"
                style={[
                  styles.backgroundAudioGuidanceSteps,
                  {
                    color: theme.colors.onPrimaryContainer,
                    backgroundColor: theme.colors.primaryContainer,
                  },
                ]}
              >
                {labels.backgroundAudioSteps.replace(
                  '{browser}',
                  androidAudioBrowserName || 'browser',
                )}
              </Text>
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {labels.backgroundAudioNetworkNote}
              </Text>
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {labels.settingsFallback}
              </Text>
            </PopupScrollView>
            <View style={styles.backgroundAudioGuidanceActions}>
              <Button
                mode="outlined"
                onPress={() => setBackgroundAudioGuidanceVisible(false)}
                style={styles.backgroundAudioGuidanceAction}
              >
                {labels.notNow}
              </Button>
              <Button
                mode="contained"
                icon="open-in-new"
                onPress={openAndroidBackgroundSettings}
                style={styles.backgroundAudioGuidanceAction}
              >
                {labels.openBrowserSettings}
              </Button>
            </View>
          </View>
        </Modal>
      </Portal>

      <AppSheet
        testID="bible-sleep-timer"
        visible={sleepTimerVisible}
        onDismiss={() => setSleepTimerVisible(false)}
        title={labels.sleepTimer}
        {...bibleSheetHeader}
      >
        <Divider />
        <PopupScrollView>
          {(
            [
              { value: null, label: labels.timerOff },
              { value: 5, label: labels.minutes.replace('{n}', '5') },
              { value: 10, label: labels.minutes.replace('{n}', '10') },
              { value: 15, label: labels.minutes.replace('{n}', '15') },
              { value: 30, label: labels.minutes.replace('{n}', '30') },
              { value: 60, label: labels.oneHour },
              { value: 120, label: labels.twoHours },
              { value: 'chapter', label: labels.endOfChapter },
              { value: 'book', label: labels.endOfBook },
            ] as { value: SleepTimerSetting; label: string }[]
          ).map((option) => (
            <RevealIfSelected key={option.value ?? 'off'} selected={option.value === sleepTimerSetting}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={option.label}
              accessibilityState={{
                selected: option.value === sleepTimerSetting,
              }}
              onPress={() => selectSleepTimer(option.value)}
              style={styles.pressRow}
            >
              <AppIcon
                pointerEvents="none"
                name={
                  option.value === 'chapter' ? 'book-clock-outline' : 'timer-outline'
                }
                size={24}
                textScale={bibleUiTextScale}
                color={theme.colors.onSurface}
              />
              <Text
                style={[
                  styles.pressRowText,
                  option.value === sleepTimerSetting
                    ? { color: theme.colors.primary, fontWeight: '700' }
                    : { color: theme.colors.onSurface },
                ]}
              >
                {option.label}
              </Text>
              {option.value === sleepTimerSetting && (
                <AppIcon
                  pointerEvents="none"
                  name="check"
                  size={24}
                  textScale={bibleUiTextScale}
                  color={theme.colors.primary}
                />
              )}
            </TouchableOpacity>
            </RevealIfSelected>
          ))}
        </PopupScrollView>
      </AppSheet>

      {/* The sheets for picking a translation, book, chapter or verse, and a
          verse's details, which take turns in one sheet. */}
      <AppSheet
        testID="bible-selection-sheet"
        visible={!!modalType && modalType !== 'saved'}
        onDismiss={closeModal}
        // Reader languages: a choice made by comparing them all, with its
        // switches at the foot, so full height (#867). The lists and a
        // verse's details open at half, with the current one in view.
        height={sheetType === 'translation' ? 'large' : 'auto'}
        title={
          sheetType === 'verse-detail'
            ? book
              ? // A numbered book keeps its number: beside the title row's
                // buttons, "1 Corinthians 15:5" left "1" alone on a line (#870).
                keepLeadingNumber(
                  formatBookReference(book, supportedTranslation.lang, language, `${chapterNum}:${selectedVerseNum}`),
                )
              : `${chapterNum}:${selectedVerseNum}`
            : sheetType === 'translation'
              ? labels.translation
              : sheetType === 'book'
                ? labels.book
                : sheetType === 'verse'
                  ? labels.verse
                  : labels.chapter
        }
        headerActions={sheetType === 'verse-detail' ? verseSheetActions : undefined}
        {...bibleSheetHeader}
      >
        {sheetType === 'verse-detail' ? (
          <>
            <Divider />
            <PopupScrollView style={ReaderStyles.modalScroll}>
              <View style={ReaderStyles.detailSection}>
                {supportingTranslation && selectedVerseTexts?.supportingText && (
                  <Text
                    variant="labelSmall"
                    style={{ color: theme.colors.primary, marginBottom: 4 }}
                  >
                    {labels.primaryTranslation}:{' '}
                    {getTranslationLabel(supportedTranslation)}
                  </Text>
                )}
                {selectedVerseWords ? (
                  <WordByWordVerse
                    fallback={
                      <Text style={[ReaderStyles.detailText, { fontWeight: '500' }]}>
                        {renderPopupVerseText(selectedPrimaryVerseText)}
                      </Text>
                    }
                    rightAlignedLines={selectedPrimaryVerseText
                      .split('\n')
                      .map((line) =>
                        BibleService.isSelahMarker(supportedTranslation.id, line),
                      )}
                    showPinyin={showPinyin}
                    text={selectedPrimaryVerseText}
                    textScale={textScale}
                    words={selectedVerseWords}
                  />
                ) : showSelectedPrimaryPinyin ? (
                  <PinyinRubyText
                    numberColor={theme.colors.onSurface}
                    pinyinColor={theme.colors.tertiary}
                    rightAlignedLines={selectedPrimaryVerseText
                      .split('\n')
                      .map((line) =>
                        BibleService.isSelahMarker(supportedTranslation.id, line),
                      )}
                    text={selectedPrimaryVerseText}
                    textColor={theme.colors.onSurface}
                    textScale={textScale}
                    footnoteColor={theme.colors.primary}
                  />
                ) : (
                  <Text style={[ReaderStyles.detailText, { fontWeight: '500' }]}>
                    {renderPopupVerseText(selectedPrimaryVerseText)}
                  </Text>
                )}
                {supportingTranslation && selectedVerseTexts?.supportingText && (
                  <View style={ReaderStyles.supportingDetailSection}>
                    <Text
                      variant="labelSmall"
                      style={{ color: theme.colors.tertiary, marginBottom: 4 }}
                    >
                      {labels.supportingTranslation}:{' '}
                      {getTranslationLabel(supportingTranslation)}
                    </Text>
                    {showSelectedSupportingPinyin ? (
                      <PinyinRubyText
                        numberColor={theme.colors.onSurfaceVariant}
                        pinyinColor={theme.colors.tertiary}
                        rightAlignedLines={selectedVerseTexts.supportingText
                          .split('\n')
                          .map((line) =>
                            BibleService.isSelahMarker(
                              supportingTranslation.id,
                              line,
                            ),
                          )}
                        text={selectedVerseTexts.supportingText}
                        textColor={theme.colors.onSurfaceVariant}
                        textScale={textScale}
                        footnoteColor={theme.colors.primary}
                        variant="supporting"
                      />
                    ) : (
                      <Text
                        style={[
                          ReaderStyles.supportingDetailText,
                          { color: theme.colors.onSurfaceVariant },
                        ]}
                      >
                        {renderPopupVerseText(selectedVerseTexts.supportingText)}
                      </Text>
                    )}
                  </View>
                )}
              </View>
              <Divider style={{ marginBottom: 16 }} />
              {/*
                  The verse's notes come before its original-language text
                  (#745): the Hebrew title, then the footnotes. The title is
                  worked out first, to drop footnotes that only repeat it.
              */}
              {(() => {
                const subtitle = getAssociatedSubtitle(selectedVerseNum || 0);
                const subtitleText = subtitle
                  ? subtitle.content
                      .map((item) =>
                        typeof item === 'string' ? item : (item as any).text || '',
                      )
                      .join('')
                      .trim()
                  : '';

                // Hardcode exception: Subtitles for Psalms Verse 1 are already visible in-line.
                const isPsalmVerseOne = book?.id === 'PSA' && selectedVerseNum === 1;
                const showSubtitle = !!subtitle && !isPsalmVerseOne;

                /*
                  Both translations' footnotes, so a note marked in the
                  supporting text (such as the 1919 CUV's) opens here too,
                  as the main translation's do. With two, each names its
                  translation, since both number theirs from 1.
                */
                const footnotes = [
                  { translation: supportedTranslation, data: chapterData },
                  ...(supportingTranslation && selectedVerseTexts?.supportingText
                    ? [{ translation: supportingTranslation, data: supportingChapterData }]
                    : []),
                ].flatMap(({ translation, data }, source, sources) =>
                  (data?.chapter.footnotes ?? [])
                    .filter((f) => {
                      if (f.reference?.verse !== selectedVerseNum) return false;
                      // Filter duplicates
                      if (subtitleText && f.text.trim() === subtitleText)
                        return false;
                      return true;
                    })
                    .map((f, i) => (
                      <View key={`fn-${source}-${i}`} style={ReaderStyles.detailSection}>
                        <Text
                          variant="labelSmall"
                          style={{ color: theme.colors.primary, marginBottom: 4 }}
                        >
                          {labels.footnote}{' '}
                          {BibleService.toSuperscript(
                            BibleService.getChapterFootnoteNumber(
                              data?.chapter.footnotes ?? [],
                              f.noteId,
                            ),
                          )}
                          {sources.length > 1 ? ` · ${getTranslationLabel(translation)}` : ''}
                        </Text>
                        <Text style={ReaderStyles.detailText}>{f.text}</Text>
                      </View>
                    )),
                );

                if (!showSubtitle && footnotes.length === 0) return null;
                return (
                  <>
                    {showSubtitle && (
                      <View style={ReaderStyles.detailSection}>
                        <Text
                          variant="labelSmall"
                          style={{ color: theme.colors.tertiary, marginBottom: 4 }}
                        >
                          {labels.hebrewSubtitle}
                        </Text>
                        <Text
                          style={[ReaderStyles.detailText, { fontStyle: 'italic' }]}
                        >
                          {subtitleText}
                        </Text>
                      </View>
                    )}

                    {footnotes}
                    <Divider style={{ marginBottom: 16 }} />
                  </>
                );
              })()}
              {originalVerseLoading ? (
                <View style={styles.originalVerseStatus}>
                  <ActivityIndicator size="small" color={theme.colors.primary} />
                  <Text style={{ color: theme.colors.onSurfaceVariant }}>
                    {labels.loadingOriginal}
                  </Text>
                </View>
              ) : originalVerse ? (
                <View style={ReaderStyles.detailSection}>
                  <Text
                    variant="labelSmall"
                    style={{ color: theme.colors.tertiary, marginBottom: 6 }}
                  >
                    {originalVerse.textDirection === 'rtl'
                      ? labels.hebrewAramaicOriginal
                      : labels.greekOriginal}
                    {/* Where the original numbers the verse differently. */}
                    {originalVerse.reference ? ` · ${originalVerse.reference}` : ''}
                  </Text>
                  <Text
                    selectable
                    style={[
                      styles.originalVerseText,
                      {
                        color: theme.colors.onSurface,
                        textAlign:
                          originalVerse.textDirection === 'rtl' ? 'right' : 'left',
                        writingDirection: originalVerse.textDirection,
                        fontFamily:
                          originalVerse.textDirection === 'rtl'
                            ? SCRIPTURE_FONT_FAMILIES.hebrew
                            : SCRIPTURE_FONT_FAMILIES.greek,
                      },
                    ]}
                  >
                    {originalVerse.text}
                  </Text>
                  {/*
                    Required CC BY 4.0 attribution for the original-language
                    edition, which ships with the app: the edition, its
                    editor, and links to its source and the license. Do not
                    remove this notice when changing the popup; see
                    docs/LEGAL.md and the Bible design doc.
                  */}
                  <Text
                    variant="labelSmall"
                    style={[
                      styles.originalVerseAttribution,
                      { color: theme.colors.onSurfaceVariant },
                    ]}
                  >
                    {labels.source}:{' '}
                    <Text
                      accessibilityRole="link"
                      onPress={() => openURL(originalVerse.sourceUrl)}
                      style={styles.originalVerseLink}
                    >
                      {originalVerse.edition}
                    </Text>
                    . {originalVerse.attribution} Licensed{' '}
                    <Text
                      accessibilityRole="link"
                      onPress={() => openURL(originalVerse.licenseUrl)}
                      style={styles.originalVerseLink}
                    >
                      {originalVerse.license}
                    </Text>
                    .
                  </Text>
                </View>
              ) : originalVerseError ? (
                <View style={ReaderStyles.detailSection}>
                  <Text style={{ color: theme.colors.error }}>
                    {labels.originalUnavailable}
                  </Text>
                </View>
              ) : null}
              {/* The verse's hymns, at the foot, like its notes (#870). */}
              {verseHymns.length > 0 && (
                <>
                  <Divider style={{ marginBottom: 16 }} />
                  <VerseHymnsSection
                    key={`${book?.id}:${chapterNum}:${selectedVerseNum}`}
                    hymns={verseHymns}
                    labels={{
                      title: labels.verseHymnsTitle,
                      hymn: labels.hymnsAction(1),
                      hint: labels.verseHymnHint,
                      showAll: labels.showAllHymns,
                    }}
                    language={language}
                    onOpenHymn={openVerseHymn}
                  />
                </>
              )}
            </PopupScrollView>
          </>
        ) : sheetType === 'book' ? (
          <>
            <Divider />
            <BibleBookList
              books={books}
              language={language}
              onSelect={(nextBook) => {
                // Audio keeps playing, in the new chapter.
                if (isPlaying) setShouldAutoPlay(true);
                forgetPendingScrolls();
                setBook(nextBook);
                setChapterNum(1);
                closeModal();
              }}
              selectedId={book?.id}
              textScale={bibleUiTextScale}
              translationLanguage={supportedTranslation.lang}
            />
          </>
        ) : sheetType ? (
          <>
            <Divider />
            <PopupFlatList<(typeof BibleService.SUPPORTED_TRANSLATIONS)[number] | number>
              data={selectionRows}
              selectedIndex={selectionRows.findIndex(isCurrentSelection)}
              keyExtractor={(item) =>
                typeof item === 'object' ? item.id : item.toString()
              }
              ListHeaderComponent={
                sheetType === 'translation' ? (
                  <View>
                    <View style={styles.translationRoleRow}>
                      {(['primary', 'supporting'] as const).map((role) => {
                        const isPrimary = role === 'primary';
                        const isActive = translationSelectionRole === role;
                        const disabled = !isPrimary && (!!wordByWordEdition || !dualLanguageEnabled);
                        const roleTranslation = isPrimary
                          ? supportedTranslation
                          : chosenSupportingTranslation;
                        return (
                          <TouchableOpacity
                            key={role}
                            accessibilityRole="button"
                            accessibilityState={{ selected: isActive, disabled }}
                            disabled={disabled}
                            onPress={() => setTranslationSelectionRole(role)}
                            style={[
                              styles.translationRoleButton,
                              {
                                borderColor: isActive
                                  ? theme.colors.primary
                                  : theme.colors.outline,
                                backgroundColor: isActive
                                  ? theme.colors.primaryContainer
                                  : theme.colors.surface,
                              },
                              disabled && styles.disabledTranslationRole,
                            ]}
                          >
                            <Text
                              style={[
                                styles.translationRoleTitle,
                                {
                                  color: isActive
                                    ? theme.colors.onPrimaryContainer
                                    : theme.colors.onSurface,
                                },
                              ]}
                            >
                              {isPrimary
                                ? labels.primaryTranslation
                                : labels.supportingTranslation}
                            </Text>
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.translationRoleValue,
                                { color: theme.colors.onSurfaceVariant },
                              ]}
                            >
                              {roleTranslation.shortName}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                    <Text
                      style={[
                        styles.translationRoleHelp,
                        { color: theme.colors.onSurfaceVariant },
                      ]}
                    >
                      {translationSelectionRole === 'primary'
                        ? labels.primaryTranslationHelp
                        : labels.supportingTranslationHelp}
                    </Text>
                    <Divider />
                  </View>
                ) : undefined
              }
              ListFooterComponent={
                sheetType === 'translation' ? (
                  <View>
                    <Divider />
                    {/* A tap on the words turns each on or off too (#798). */}
                    <SwitchRow
                      label={labels.dualLanguage}
                      description={
                        wordByWordEdition ? labels.dualLanguageAlways : labels.dualLanguageHelp
                      }
                      disabled={!!wordByWordEdition}
                      value={isDualLanguage}
                      onValueChange={(enabled) => {
                        setDualLanguageEnabled(enabled);
                        if (!enabled) setTranslationSelectionRole('primary');
                      }}
                      style={styles.pinyinPreferenceRow}
                      labelStyle={styles.pressRowText}
                      descriptionStyle={styles.pinyinPreferenceHelp}
                    />
                    <Divider />
                    <SwitchRow
                      label={labels.showPinyin}
                      description={labels.pinyinHelp}
                      value={showPinyin}
                      onValueChange={setShowPinyin}
                      style={styles.pinyinPreferenceRow}
                      labelStyle={styles.pressRowText}
                      descriptionStyle={styles.pinyinPreferenceHelp}
                    />
                    <Divider />
                    {/* Requests set which languages come next (#241, #344). */}
                    <TouchableOpacity
                      accessibilityRole="link"
                      onPress={() => openBibleRequestEmail(labels.requestTranslationPrompt)}
                      style={styles.pinyinPreferenceRow}
                    >
                      <Text
                        style={[
                          styles.pinyinPreferenceHelp,
                          { color: theme.colors.onSurfaceVariant },
                        ]}
                      >
                        {labels.requestTranslation}{' '}
                        <Text style={{ color: theme.colors.primary }}>{TECHNOLOGY_EMAIL}</Text>
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : undefined
              }
              renderItem={({ item }) => {
                // A chapter or verse in the translation's language, then the
                // app's, when they differ (#723).
                const itemName: TwoLanguageName =
                  typeof item === 'object'
                    ? { name: getTranslationLabel(item) }
                    : getPickerItemName(
                        sheetType === 'verse' ? 'verse' : 'chapter',
                        item,
                        supportedTranslation.lang,
                        language,
                      );
                const itemLabel = formatTwoLanguageName(itemName);
                const isSelectedItem = isCurrentSelection(item);
                const startsWordByWord =
                  typeof item === 'object' &&
                  item.id ===
                    BibleService.SUPPORTED_TRANSLATIONS.find(({ id }) => getWordByWordEdition(id))?.id;

                const row = (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={itemLabel}
                    accessibilityState={{ selected: isSelectedItem }}
                    onPress={() => {
                      const changesChapter =
                        sheetType === 'chapter' ||
                        (sheetType === 'translation' &&
                          translationSelectionRole === 'primary');
                      // Keep audio playing only when the selection loads a new chapter.
                      if (isPlaying && changesChapter) {
                        setShouldAutoPlay(true);
                      }
                      if (sheetType === 'translation') {
                        pendingScriptureRange.current = null;
                        const translation =
                          item as (typeof BibleService.SUPPORTED_TRANSLATIONS)[number];
                        if (translationSelectionRole === 'primary') {
                          handledTranslationParamSignature.current =
                            translationParamSignature;
                          if (book && translation.id !== supportedTranslation.id) {
                            pendingTranslationSwitchPosition.current =
                              getTranslationSwitchPosition(
                                translation.id,
                                { bookId: book.id, chapter: chapterNum },
                                getTopVisibleVerse(
                                  versePositions.current,
                                  readerScrollY.current + VERSE_SCROLL_TOP_OFFSET,
                                ),
                                pendingTranslationSwitchPosition.current,
                                !!chapterData && !loading,
                              );
                          }
                          if (
                            translation.id === selectedSupportingTranslation.id &&
                            translation.id !== supportedTranslation.id
                          ) {
                            // The Bible just left, or the one a word-by-word
                            // edition is made from.
                            setSelectedSupportingTranslation(
                              BibleService.SUPPORTED_TRANSLATIONS.find(
                                ({ id }) => id === getBibleTextId(supportedTranslation.id),
                              ) ?? supportedTranslation,
                            );
                          }
                          setSupportedTranslation(translation);
                          if (dualLanguageEnabled && !getWordByWordEdition(translation.id)) {
                            setTranslationSelectionRole('supporting');
                            return;
                          }
                        } else {
                          setSelectedSupportingTranslation(translation);
                        }
                      } else if (sheetType === 'chapter') {
                        forgetPendingScrolls();
                        setChapterNum(item as any);
                      } else if (sheetType === 'verse') {
                        forgetPendingScrolls();
                        const verseNumber = item as number;
                        setTimeout(() => {
                          const verseY = versePositions.current[verseNumber];
                          if (verseY !== undefined) {
                            scrollRef.current?.scrollTo({
                              y: Math.max(0, verseY - VERSE_SCROLL_TOP_OFFSET),
                              animated: true,
                            });
                          }
                        }, 250);
                      }
                      closeModal();
                    }}
                    style={styles.pressRow}
                  >
                    {itemName.appName ? (
                      // The app's name in parentheses moves whole to a
                      // second line when both don't fit on one, rather than
                      // breaking inside it: 帖撒羅尼迦前書, then
                      // (1 Thessalonians), at the largest text sizes.
                      <View style={styles.pressRowNames}>
                        {[itemName.name, `(${itemName.appName})`].map((part) => (
                          <Text
                            key={part}
                            style={[
                              styles.pressRowNamePart,
                              isSelectedItem
                                ? { color: theme.colors.primary, fontWeight: '700' }
                                : { color: theme.colors.onSurface },
                            ]}
                          >
                            {part}
                          </Text>
                        ))}
                      </View>
                    ) : (
                      <Text
                        style={[
                          styles.pressRowText,
                          isSelectedItem
                            ? { color: theme.colors.primary, fontWeight: '700' }
                            : { color: theme.colors.onSurface },
                        ]}
                      >
                        {itemLabel}
                      </Text>
                    )}
                    {isSelectedItem && (
                      <AppIcon
                        pointerEvents="none"
                        name="check"
                        size={24}
                        textScale={bibleUiTextScale}
                        color={theme.colors.primary}
                      />
                    )}
                  </TouchableOpacity>
                );
                // The word-by-word editions have a section of their own, whose
                // heading says how their English is made (#935).
                return startsWordByWord ? (
                  <View>
                    <Divider />
                    <Text
                      accessibilityRole="header"
                      style={[styles.translationSectionTitle, { color: theme.colors.onSurfaceVariant }]}
                    >
                      {labels.wordByWordEditions}
                    </Text>
                    {row}
                  </View>
                ) : (
                  row
                );
              }}
            />
          </>
        ) : null}
      </AppSheet>

      {/* Saved verses fill the screen, so more of them, each in full, show at
          once (#750): a full-screen popup, not a sheet. Its X stays in the
          title row, and Back closes it. */}
      <Portal>
        <Modal
          visible={modalType === 'saved'}
          onDismiss={closeModal}
          style={styles.fullScreenPopupWrapper}
          contentContainerStyle={[
            styles.fullScreenPopup,
            {
              width: viewportWidth,
              height: viewportHeight,
              paddingTop: insets.top,
              paddingBottom: insets.bottom,
              backgroundColor: theme.colors.background,
            },
          ]}
        >
          <View style={[ReaderStyles.modalInner, styles.fullScreenPopupInner, readingColumnStyle]}>
              <>
                {renderPopupHeader(labels.savedVerses, closeModal)}
                <Text
                  variant="bodySmall"
                  style={{
                    color: theme.colors.onSurfaceVariant,
                    textAlign: 'center',
                    marginTop: -8,
                    marginBottom: 12,
                  }}
                >
                  {labels.savedVersesSubtitle.replace(
                    '{translation}',
                    supportedTranslation.name,
                  )}
                </Text>
                <Divider />
                <View style={styles.savedSortRow}>
                  {(
                    [
                      { value: 'recent', label: labels.sortRecentlySaved },
                      { value: 'bible', label: labels.sortBibleOrder },
                    ] as const
                  ).map((option) => {
                    const selected = savedVerseSort === option.value;
                    return (
                      <TouchableOpacity
                        key={option.value}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => setSavedVerseSort(option.value)}
                        style={[
                          styles.savedSortButton,
                          {
                            backgroundColor: selected
                              ? theme.colors.secondaryContainer
                              : theme.colors.surface,
                            borderColor: selected
                              ? theme.colors.primary
                              : theme.colors.outlineVariant,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.savedSortText,
                            {
                              color: selected
                                ? theme.colors.onSecondaryContainer
                                : theme.colors.onSurfaceVariant,
                            },
                          ]}
                        >
                          {option.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {savedVerseDisplays.length === 0 ? (
                  <View style={styles.savedEmptyState}>
                    {savedVersesLoading ? (
                      <ActivityIndicator color={theme.colors.primary} />
                    ) : (
                      <>
                        <AppIcon
                          name="bookmark-outline"
                          size={36}
                          textScale={bibleUiTextScale}
                          color={theme.colors.onSurfaceVariant}
                        />
                        <Text
                          style={{
                            color: theme.colors.onSurfaceVariant,
                            textAlign: 'center',
                          }}
                        >
                          {labels.noSavedVerses}
                        </Text>
                      </>
                    )}
                  </View>
                ) : (
                  <PopupFlatList
                    data={savedVerseDisplays}
                    keyExtractor={(item) =>
                      `${item.bookId}:${item.chapter}:${item.verseStart}-${item.verseEnd}`
                    }
                    contentContainerStyle={{ paddingVertical: 4 }}
                    renderItem={({ item }) => (
                      <View style={styles.savedVerseRow}>
                        <TouchableOpacity
                          accessibilityRole="button"
                          accessibilityLabel={item.reference}
                          onPress={() => openSavedVerse(item)}
                          style={styles.savedVerseMainAction}
                        >
                          <AppIcon
                            pointerEvents="none"
                            name="bookmark"
                            size={24}
                            textScale={bibleUiTextScale}
                            color={theme.colors.primary}
                          />
                          <View pointerEvents="none" style={styles.savedVerseText}>
                            <Text
                              style={[
                                styles.pressRowText,
                                {
                                  color: theme.colors.onSurface,
                                  fontWeight: '700',
                                },
                              ]}
                            >
                              {item.reference}
                            </Text>
                            {(item.text || savedVersesLoading) && (
                              // The whole passage: the list has the screen (#750).
                              <Text
                                style={[
                                  styles.savedVerseDescription,
                                  { color: theme.colors.onSurfaceVariant },
                                ]}
                              >
                                {item.text || '…'}
                              </Text>
                            )}
                          </View>
                        </TouchableOpacity>
                        <IconButton
                          icon="bookmark-remove-outline"
                          accessibilityLabel={`${labels.removeAction}: ${item.reference}`}
                          onPress={() => removeSavedVerseGroup(item)}
                        />
                      </View>
                    )}
                  />
                )}
              </>
          </View>
        </Modal>
      </Portal>
    </View>
  );
}

const createStyles = (textScale: TextScale, uiTextScale: TextScale) =>
  StyleSheet.create({
    controlDockScroll: {
      flex: 1,
    },
    dockCard: {
      borderRadius: 24,
      flex: 1,
    },
    controlDockScrollContent: {
      flexGrow: 1,
    },
    popupHeader: {
      marginTop: -8,
      marginBottom: 4,
      paddingHorizontal: 4,
    },
    selectionBarInner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingBottom: 4,
      paddingHorizontal: 8,
      paddingTop: 8,
    },
    selectionCount: {
      flex: 1,
      flexShrink: 1,
      minWidth: 0,
      fontSize: scaleTypographyMetric(14, uiTextScale),
      lineHeight: scaleTypographyMetric(20, uiTextScale),
      fontWeight: '700',
    },
    selectionIconAction: {
      margin: 0,
    },
    stackedAudioControlRow: {
      alignSelf: 'stretch',
      flexWrap: 'nowrap',
      justifyContent: 'space-between',
      paddingVertical: 8,
    },
    stackedAudioTimelineRow: {
      flexDirection: 'column',
      alignItems: 'stretch',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 6,
    },
    stackedAudioScrubber: {
      flex: 0,
      width: '100%',
    },
    audioDurationText: {
      alignSelf: 'flex-end',
    },
    stackedDockInner: {
      flexDirection: 'column',
      alignItems: 'stretch',
      gap: 8,
      paddingHorizontal: 8,
      paddingVertical: 8,
    },
    stackedPillsContainer: {
      flexDirection: 'column',
      alignItems: 'stretch',
      justifyContent: 'center',
      gap: 6,
      width: '100%',
    },
    statusBarBackdrop: {
      left: 0,
      position: 'absolute',
      right: 0,
      top: 0,
    },
    stackedPill: {
      width: '100%',
      paddingHorizontal: 12,
    },
    stackedNavigationRow: {
      minHeight: 52,
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    pressRow: {
      width: '100%',
      minHeight: 44,
      paddingHorizontal: 16,
      paddingVertical: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    pressRowText: {
      flex: 1,
      flexShrink: 1,
      minWidth: 0,
      fontSize: scaleTypographyMetric(16, uiTextScale),
      lineHeight: scaleTypographyMetric(22, uiTextScale),
    },
    pressRowLabel: {
      flex: 1,
      flexShrink: 1,
      minWidth: 0,
    },
    // A list row's two names, each kept whole on a line when it can be.
    pressRowNames: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      flexWrap: 'wrap',
      columnGap: scaleTypographyMetric(5, uiTextScale),
    },
    // pressRowText's size, without its flex: 1, whose zero basis would keep
    // both names on one line however long.
    pressRowNamePart: {
      flexShrink: 1,
      maxWidth: '100%',
      fontSize: scaleTypographyMetric(16, uiTextScale),
      lineHeight: scaleTypographyMetric(22, uiTextScale),
    },
    pressRowTitle: {
      fontSize: scaleTypographyMetric(16, uiTextScale),
      lineHeight: scaleTypographyMetric(22, uiTextScale),
    },
    pressRowCaption: {
      fontSize: scaleTypographyMetric(13, uiTextScale),
      lineHeight: scaleTypographyMetric(18, uiTextScale),
    },
    audioOfflineLineRow: {
      alignItems: 'center',
      flexDirection: 'row',
      justifyContent: 'center',
      paddingBottom: 2,
    },
    audioOfflineLink: {
      justifyContent: 'center',
      minHeight: MIN_TAP_TARGET,
    },
    audioOfflineLinkText: {
      textDecorationLine: 'underline',
    },
    audioOfflineLine: {
      fontSize: scaleTypographyMetric(13, uiTextScale),
      lineHeight: scaleTypographyMetric(18, uiTextScale),
      textAlign: 'center',
    },
    hiddenAudioTimelineRow: {
      display: 'none',
    },
    audioLanguageMark: {
      fontSize: scaleTypographyMetric(16, uiTextScale),
      lineHeight: scaleTypographyMetric(20, uiTextScale),
      fontWeight: '700',
    },
    pinyinPreferenceRow: {
      minHeight: 64,
      paddingHorizontal: 16,
      paddingVertical: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    pinyinPreferenceHelp: {
      fontSize: scaleTypographyMetric(13, uiTextScale),
      lineHeight: scaleTypographyMetric(18, uiTextScale),
      marginTop: 2,
    },
    translationRoleRow: {
      flexDirection: 'row',
      gap: 10,
      paddingHorizontal: 16,
      paddingTop: 12,
    },
    translationRoleButton: {
      flex: 1,
      minWidth: 0,
      minHeight: 58,
      borderWidth: 1.5,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 8,
      justifyContent: 'center',
    },
    disabledTranslationRole: {
      opacity: 0.45,
    },
    translationRoleTitle: {
      fontSize: scaleTypographyMetric(13, uiTextScale),
      lineHeight: scaleTypographyMetric(18, uiTextScale),
      fontWeight: '700',
    },
    translationRoleValue: {
      fontSize: scaleTypographyMetric(12, uiTextScale),
      lineHeight: scaleTypographyMetric(17, uiTextScale),
      marginTop: 1,
    },
    translationRoleHelp: {
      paddingHorizontal: 16,
      paddingTop: 7,
      paddingBottom: 12,
      fontSize: scaleTypographyMetric(12, uiTextScale),
      lineHeight: scaleTypographyMetric(17, uiTextScale),
    },
    translationSectionTitle: {
      paddingHorizontal: 16,
      paddingTop: 14,
      paddingBottom: 2,
      fontSize: scaleTypographyMetric(14, uiTextScale),
      lineHeight: scaleTypographyMetric(20, uiTextScale),
      fontWeight: '700',
    },
    audioSettingsSectionTitle: {
      paddingHorizontal: 16,
      paddingTop: 16,
      paddingBottom: 6,
      fontWeight: '700',
    },
    audioSettingsDivider: {
      marginTop: 8,
    },
    audioSettingsHelper: {
      paddingHorizontal: 16,
      paddingTop: 2,
      paddingBottom: 14,
      fontSize: scaleTypographyMetric(13, uiTextScale),
      lineHeight: scaleTypographyMetric(18, uiTextScale),
    },
    // First under the title's divider, with no heading above it.
    audioSettingsCredit: {
      paddingTop: 14,
    },
    backgroundAudioGuidanceBody: {
      gap: 16,
      paddingHorizontal: 16,
      paddingVertical: 18,
    },
    backgroundAudioGuidanceSteps: {
      borderRadius: 12,
      fontSize: scaleTypographyMetric(15, uiTextScale),
      lineHeight: scaleTypographyMetric(22, uiTextScale),
      padding: 14,
    },
    backgroundAudioGuidanceActions: {
      alignItems: 'stretch',
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
      justifyContent: 'flex-end',
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    backgroundAudioGuidanceAction: {
      flexGrow: 1,
    },
    // Each saved passage shows in full (#750), so a row can be many lines tall:
    // its remove button stays beside the reference, at the top.
    savedVerseRow: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'flex-start',
    },
    savedSortRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    savedSortButton: {
      borderRadius: 999,
      borderWidth: 1,
      flexGrow: 1,
      minHeight: 44,
      minWidth: 120,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    savedSortText: {
      fontSize: scaleTypographyMetric(14, uiTextScale),
      lineHeight: scaleTypographyMetric(20, uiTextScale),
      fontWeight: '700',
      textAlign: 'center',
    },
    savedVerseMainAction: {
      flex: 1,
      minWidth: 0,
      minHeight: 44,
      paddingHorizontal: 16,
      paddingVertical: 12,
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
    },
    savedVerseText: {
      flex: 1,
      flexShrink: 1,
      minWidth: 0,
    },
    savedVerseDescription: {
      flexShrink: 1,
      marginTop: 4,
      fontSize: scaleTypographyMetric(14, textScale),
      lineHeight: scaleTypographyMetric(20, textScale),
    },
    originalVerseStatus: {
      minHeight: 72,
      marginBottom: 16,
      gap: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    originalVerseText: {
      fontSize: scaleTypographyMetric(20, textScale),
      lineHeight: scaleTypographyMetric(32, textScale),
      marginBottom: 10,
    },
    originalVerseAttribution: {
      fontSize: scaleTypographyMetric(11, textScale),
      lineHeight: scaleTypographyMetric(16, textScale),
    },
    originalVerseLink: {
      textDecorationLine: 'underline',
    },
    // Saved verses' full-screen popup (#750): no margins, corners, or height
    // limit, with the safe areas as padding and the reading column inside. It
    // gets the window's height, not flex: on iOS, Paper's Modal draws its
    // Surface as a container, which passes flex only to its outer view, and the
    // list in the inner one shrank to nothing. A height reaches both.
    fullScreenPopupWrapper: {
      marginTop: 0,
      marginBottom: 0,
    },
    fullScreenPopup: {
      alignSelf: 'center',
      borderRadius: 0,
    },
    fullScreenPopupInner: {
      flex: 1,
    },
    savedEmptyState: {
      minHeight: 180,
      padding: 24,
      gap: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
