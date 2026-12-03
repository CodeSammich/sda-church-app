import { AppAlertHost } from '@/components/AppAlert';
import { InitialSetup } from '@/components/InitialSetup';
import { WhatsNewDialog } from '@/components/WhatsNewDialog';
import { shouldShowWhatsNew, WHATS_NEW_SEEN_KEY, WHATS_NEW_VERSION } from '@/constants/WhatsNew';
import { InstallPrompt } from '@/components/InstallPrompt';
import { LaunchSplash } from '@/components/LaunchSplash';
import {
  getScreenStatusBarStyle,
  useLightStatusBarRequested,
} from '@/components/LightStatusBar';
import {
  getDefaultTextScale,
  getEffectiveTextScale,
  parseStoredTextScale,
  persistTextScalePreference,
  serializeTextScale,
  TEXT_SCALE_STORAGE_KEY,
  type TextScale,
} from '@/constants/AppPreferences';
import {
  getBackAction,
  getBackTarget,
  hasHeaderBackButton,
} from '@/constants/BackNavigation';
import {
  CHURCH_LATITUDE,
  CHURCH_LONGITUDE,
  openIosPwaInstallGuide,
} from '@/constants/ExternalLinks';
import {
  DEFAULT_LANG,
  LanguageContext,
  SupportedLanguage,
} from '@/constants/LanguageContext';
import { hasAndroidWebBackGuard, isInstalledPwa } from '@/constants/InstalledWebApp';
import { getBottomTabContentHeight } from '@/constants/Layout';
import { getBottomTabTextScale } from '@/hooks/useGlobalHeaderHeight';
import { useChildrenLessonCleanup } from '@/hooks/useChildrenLessonCleanup';
import { TextSizeContext } from '@/constants/TextSizeContext';
import {
  AppTheme,
  CONTRAST_STORAGE_KEYS,
  type ContrastMode,
  type ContrastModes,
  DEFAULT_CONTRAST_MODES,
  getAppTheme,
  parseContrastMode,
  type ThemeKind,
  SCRIPTURE_FONT_FAMILIES,
  THEME_DARK,
  THEME_LIGHT,
  THEME_SUNSET,
  THEME_SYSTEM,
  THEME_STORAGE_KEY,
  type ThemeMode,
  ThemeContext,
} from '@/constants/Themes';
import {
  BIBLE_TRANSLATION_STORAGE_KEY,
  DEFAULT_TRANSLATION_MAP,
} from '@/services/BibleService';
import {
  APP_UPDATE_CACHE_BUSTER,
  fetchDeployedAppVersion,
  getUpdateReloadUrl,
  isPwaUpdateCheckDue,
  PWA_UPDATE_LAST_CHECK_KEY,
  waitForServiceWorkerInstallation,
} from '@/services/PwaUpdateService';
import { getSunTimes } from '@/services/SunTimesService';
import packageJson from '@/package.json';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadDownloadNotifications } from '@/services/DownloadNotifications';
import {
  checkAnnouncementNotice,
  loadAnnouncementNotifications,
  refreshAnnouncementNotificationPermission,
} from '@/services/AnnouncementNotifications';
import { isKeyScreensBuild, takeScreenshotRoute } from '@/services/ScreenshotRoute';
import { ThemeProvider } from 'expo-router/react-navigation';
import { useFonts } from 'expo-font';
import * as Localization from 'expo-localization';
import {
  router,
  Stack,
  useGlobalSearchParams,
  usePathname,
  useSegments,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  Appearance,
  AppState,
  BackHandler,
  Dimensions,
  LogBox,
  Platform,
  StatusBar,
  type StatusBarStyle,
  StyleSheet,
  useColorScheme,
  useWindowDimensions,
} from 'react-native';
import { PaperProvider, Snackbar } from 'react-native-paper';
import 'react-native-reanimated';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary
} from 'expo-router';

// Suppress all warning logs in the UI
LogBox.ignoreAllLogs();

export const unstable_settings = {
  // Ensure that reloading on `/language` keeps a back button present.
  anchor: '(tabs)',
};

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
};


const isBibleReaderPath = (pathname: string) =>
  /\/(?:\(tabs\)\/)?bible(?:\/index)?\/?$/.test(pathname);

const DEFERRED_REFRESH_FLAG = '__sdaChurchDeferredRefresh';
const AUTO_UPDATE_CHECK_COOLDOWN_MS = 60 * 60 * 1000;
// The text size this device starts at: 150% on a tablet, 125% elsewhere (#324).
const DEVICE_DEFAULT_TEXT_SCALE = getDefaultTextScale(Dimensions.get('screen'), Platform.OS);
type UpdateStatus = 'idle' | 'checking' | 'up-to-date' | 'updating';

const reloadFromCdn = () => {
  window.location.replace(getUpdateReloadUrl(window.location.href));
};

const reloadAfterUpdate = () => {
  if (isBibleReaderPath(window.location.pathname)) {
    (window as any)[DEFERRED_REFRESH_FLAG] = true;
    return;
  }
  reloadFromCdn();
};

const isAndroidChromeBrowser = () => {
  if (
    Platform.OS !== 'web' ||
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    isInstalledPwa()
  ) {
    return false;
  }

  const userAgent = navigator.userAgent;
  const navigatorWithUserAgentData = navigator as Navigator & {
    userAgentData?: { brands?: { brand: string }[] };
  };
  const brands = navigatorWithUserAgentData.userAgentData?.brands;
  const isGoogleChrome = brands?.length
    ? brands.some(({ brand }) => brand === 'Google Chrome')
    : /Chrome\//i.test(userAgent) &&
      !/(?:EdgA|OPR|SamsungBrowser|YaBrowser|DuckDuckGo)\//i.test(userAgent);

  return /Android/i.test(userAgent) && isGoogleChrome;
};

const isIosSafariBrowser = () => {
  if (
    Platform.OS !== 'web' ||
    typeof navigator === 'undefined' ||
    isInstalledPwa()
  ) {
    return false;
  }

  const userAgent = navigator.userAgent;
  const isIosDevice =
    /iPad|iPhone|iPod/i.test(userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSafari =
    /Safari\//i.test(userAgent) &&
    !/(?:CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo)\//i.test(userAgent);

  return isIosDevice && isSafari;
};

const matchSupportedLanguage = (
  languageTag?: string | null,
  languageCode?: string | null,
  scriptCode?: string | null,
): SupportedLanguage | null => {
  const normalizedTag = languageTag?.toLowerCase().replaceAll('_', '-') ?? '';
  const normalizedCode = languageCode?.toLowerCase() || normalizedTag.split('-')[0];

  if (normalizedCode === 'zh') {
    const isSimplified =
      scriptCode?.toLowerCase() === 'hans' ||
      /(?:^|-)hans(?:-|$)|(?:^|-)(?:cn|sg|my)(?:-|$)/.test(normalizedTag);
    return isSimplified ? 'zh-cn' : 'zh';
  }

  if (normalizedCode === 'en' || normalizedCode === 'es') {
    return normalizedCode;
  }

  return null;
};

const getSystemLanguage = (): SupportedLanguage => {
  // Browsers expose an ordered preference list. Use the first language the app
  // supports rather than assuming the browser's primary language is supported.
  if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
    const browserLanguages = navigator.languages?.length
      ? Array.from(navigator.languages)
      : [navigator.language];

    for (const languageTag of browserLanguages) {
      const supportedLanguage = matchSupportedLanguage(languageTag);
      if (supportedLanguage) return supportedLanguage;
    }
  } else {
    // On native platforms Expo reads the operating system's ordered locales.
    for (const locale of Localization.getLocales()) {
      const supportedLanguage = matchSupportedLanguage(
        locale.languageTag,
        locale.languageCode,
        (locale as any).scriptCode,
      );
      if (supportedLanguage) return supportedLanguage;
    }
  }

  return DEFAULT_LANG;
};

const needsCjkSystemFont = (language: SupportedLanguage) =>
  language === 'zh' || language === 'zh-cn';

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

// The church symbol is drawn while the app loads (#538). The key-screen
// builds skip it so their shots don't wait for it, and the web doesn't play it.
const playsLaunchAnimation = Platform.OS !== 'web' && !isKeyScreensBuild();

/**
 * Context to manage PWA updates across the application.
 */
export const UpdateContext = createContext<{
  updateAvailable: boolean;
  onUpdate: () => void;
  onManualCheck: (options?: { isAuto?: boolean }) => Promise<void>;
  onPassiveCheck: () => Promise<void>;
  updateStatus: UpdateStatus;
}>({
  updateAvailable: false,
  onUpdate: () => {},
  onManualCheck: async () => {},
  onPassiveCheck: async () => {},
  updateStatus: 'idle',
});

export default function RootLayout() {
  const [language, setLanguage] = useState<SupportedLanguage>(DEFAULT_LANG);
  const [languageSelectionRevision, setLanguageSelectionRevision] = useState(0);
  const colorScheme = useColorScheme();
  // System is the predictable default; users can explicitly choose Sunset,
  // Light, or Dark from the theme settings.
  const [themeMode, setThemeMode] = useState<ThemeMode>(THEME_SYSTEM);
  // High contrast unless the member chose standard, for the light and the dark
  // theme each (#669).
  const [contrasts, setContrasts] = useState<ContrastModes>(DEFAULT_CONTRAST_MODES);
  const contrastFor = (dark: boolean) => contrasts[dark ? 'dark' : 'light'];
  const [sunTimes, setSunTimes] = useState<{ sunrise: Date; sunset: Date } | null>(null);
  const [textScale, setTextScale] = useState<TextScale>(DEVICE_DEFAULT_TEXT_SCALE);
  // The app's text size and the phone's multiply. Every screen draws with the
  // chosen size, reduced only if the phone's is so large that together they'd
  // pass MAX_COMBINED_TEXT_SCALE; the Text size setting shows the chosen one.
  const { fontScale: systemFontScale } = useWindowDimensions();
  const effectiveTextScale = getEffectiveTextScale(textScale, systemFontScale);
  const [theme, setTheme] = useState(() =>
    getAppTheme(colorScheme === THEME_DARK, false, DEVICE_DEFAULT_TEXT_SCALE),
  );
  const [isReady, setIsReady] = useState(false);
  const [launchSplashVisible, setLaunchSplashVisible] = useState(playsLaunchAnimation);
  const [showSetup, setShowSetup] = useState(false);
  // "What's new", once, for members who set up an earlier version (#669).
  const [showWhatsNew, setShowWhatsNew] = useState(false);
  const [lastWhatsNewSeen, setLastWhatsNewSeen] = useState<string | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<any>(null);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>('idle');
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installPromptDismissed, setInstallPromptDismissed] = useState(false);
  const updateCheckInProgress = useRef(false);
  const lastUpdateCheckAt = useRef(0);
  const updateStatusTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearUpdateStatusTimeout = () => {
    if (updateStatusTimeout.current) {
      clearTimeout(updateStatusTimeout.current);
      updateStatusTimeout.current = null;
    }
  };

  const dismissUpdateStatus = () => {
    clearUpdateStatusTimeout();
    setUpdateStatus('idle');
  };

  const showUpToDateStatus = () => {
    clearUpdateStatusTimeout();
    setUpdateStatus('up-to-date');
    updateStatusTimeout.current = setTimeout(() => {
      updateStatusTimeout.current = null;
      setUpdateStatus('idle');
    }, 3000);
  };

  useEffect(
    () => () => {
      clearUpdateStatusTimeout();
    },
    [],
  );

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const onBeforeInstallPrompt = (event: Event) => {
      if (!isAndroidChromeBrowser()) return;

      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstallPrompt(null);
      setInstallPromptDismissed(true);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (
      Platform.OS !== 'web' ||
      typeof window === 'undefined' ||
      typeof navigator === 'undefined' ||
      !/Android/i.test(navigator.userAgent) ||
      !isInstalledPwa()
    ) {
      return;
    }

    const requestImmersiveFullscreen = () => {
      if (
        typeof document === 'undefined' ||
        document.fullscreenElement ||
        !document.documentElement.requestFullscreen
      ) {
        return;
      }

      document.documentElement
        .requestFullscreen({ navigationUI: 'hide' })
        .catch(() => undefined);
    };

    // The Fullscreen API needs a real user activation. The window bubble phase
    // runs after the route's click handler, so this does not reload navigation.
    const onUserClick = (event: MouseEvent) => {
      if (event.isTrusted) requestImmersiveFullscreen();
    };

    window.addEventListener('click', onUserClick);

    return () => {
      window.removeEventListener('click', onUserClick);
    };
  }, []);

  const canUseServiceWorker = () =>
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator;

  const getSwUrl = () => {
    // If your app is at the root, use /sw.js. If hosted on GitHub Pages subpath, use /sda-church-app/sw.js
    return window.location.pathname.includes('sda-church-app')
      ? '/sda-church-app/sw.js'
      : '/sw.js';
  };

  const refreshUpdateAvailability = async () => {
    const checkedAt = Date.now();
    lastUpdateCheckAt.current = checkedAt;
    try {
      window.localStorage.setItem(PWA_UPDATE_LAST_CHECK_KEY, String(checkedAt));
    } catch {
      // Storage may be unavailable in private browsing; the in-memory cooldown remains.
    }

    const deployedVersion = await fetchDeployedAppVersion(getSwUrl());
    if (!deployedVersion) return false;
    const available = deployedVersion !== packageJson.version;
    setUpdateAvailable(available);
    return available;
  };

  const handleUpdate = async () => {
    if (!canUseServiceWorker()) return;

    setUpdateStatus('updating');
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      await registration?.update();
      let worker = registration?.waiting || registration?.installing || waitingWorker;
      if (worker) {
        worker = await waitForServiceWorkerInstallation(worker);
        // Resolve the live registration at press time. A state-held worker can be
        // replaced if another release finishes installing while the prompt is open.
        (registration?.waiting || worker).postMessage({ type: 'SKIP_WAITING' });
        // controllerchange normally reloads first. This fallback still reaches the
        // CDN if a browser activates the worker without dispatching that event here.
        window.setTimeout(reloadAfterUpdate, 1500);
      } else {
        reloadAfterUpdate();
      }
    } catch (error) {
      console.error('Unable to activate waiting app update:', error);
      reloadAfterUpdate();
    }
    setUpdateAvailable(false);
  };

  const handlePassiveCheck = async () => {
    if (
      !canUseServiceWorker() ||
      !navigator.onLine ||
      updateCheckInProgress.current
    ) {
      return;
    }

    updateCheckInProgress.current = true;
    try {
      // A main-tab press checks only the small, versioned worker source. If its
      // version differs, the existing update banner lets the user choose when
      // to ask the browser to download and activate the full update.
      await refreshUpdateAvailability();
    } catch (error) {
      console.error('Passive app update check failed:', error);
    } finally {
      updateCheckInProgress.current = false;
    }
  };

  const handleManualCheck = async (options?: { isAuto?: boolean }) => {
    if (!canUseServiceWorker() || !navigator.onLine || updateCheckInProgress.current) {
      return;
    }

    updateCheckInProgress.current = true;
    clearUpdateStatusTimeout();

    // Only show the "Checking..." snackbar for manual clicks to avoid UI noise on launch
    if (!options?.isAuto) {
      setUpdateStatus('checking');
    }

    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration) {
        // updateViaCache: 'none' on registration makes this a network check. Cache
        // deletion is unnecessary and can remove files the currently running app
        // still needs while the replacement worker is installing.
        await registration.update();

        if (registration.waiting) {
          const worker = registration.waiting;
          setWaitingWorker(worker);
          await refreshUpdateAvailability();
          setUpdateStatus('idle');
        } else if (registration.installing) {
          const installingWorker = registration.installing;
          await waitForServiceWorkerInstallation(installingWorker);
          setWaitingWorker(registration.waiting || installingWorker);
          await refreshUpdateAvailability();
          setUpdateStatus('idle');
        } else {
          const available = await refreshUpdateAvailability();
          if (options?.isAuto || available) {
            setUpdateStatus('idle');
          } else {
            showUpToDateStatus();
          }
        }
      } else {
        setUpdateStatus('idle');
      }
    } catch (e) {
      console.error('Manual update check failed:', e);
      setUpdateStatus('idle');
    } finally {
      updateCheckInProgress.current = false;
    }
  };

  useEffect(() => {
    // Register service worker for PWA support on web
    let removeControllerChangeListener: (() => void) | undefined;
    let removeLoadListener: (() => void) | undefined;
    let removeVisibilityListener: (() => void) | undefined;
    let activeRegistration: ServiceWorkerRegistration | undefined;

    if (canUseServiceWorker()) {
      try {
        lastUpdateCheckAt.current = Number(
          window.localStorage.getItem(PWA_UPDATE_LAST_CHECK_KEY),
        );
      } catch {
        lastUpdateCheckAt.current = 0;
      }

      const currentUrl = new URL(window.location.href);
      if (currentUrl.searchParams.has(APP_UPDATE_CACHE_BUSTER)) {
        currentUrl.searchParams.delete(APP_UPDATE_CACHE_BUSTER);
        window.history.replaceState(window.history.state, '', currentUrl.toString());
      }

      let refreshing = false;
      const registerSW = async () => {
        const swUrl = getSwUrl();

        try {
          const registration = await navigator.serviceWorker.register(swUrl, {
            // Always check the network for sw.js, without destroying the active
            // worker's caches while the current page is still using them.
            updateViaCache: 'none',
          });
          activeRegistration = registration;
          console.log('SW registered with scope:', registration.scope);

          let watchedWorker: ServiceWorker | null = null;
          const announceWhenInstalled = (worker: ServiceWorker | null) => {
            if (!worker || worker === watchedWorker) return;
            watchedWorker = worker;

            const onStateChange = () => {
              if (worker.state === 'installed') {
                worker.removeEventListener('statechange', onStateChange);
                if (navigator.serviceWorker.controller) {
                  console.log('New SW content ready. Waiting for user confirmation.');
                  setWaitingWorker(worker);
                  void refreshUpdateAvailability();
                } else {
                  console.log('SW installed for the first time.');
                }
              } else if (worker.state === 'redundant') {
                worker.removeEventListener('statechange', onStateChange);
              }
            };

            worker.addEventListener('statechange', onStateChange);
            onStateChange();
          };

          // Registering may start an update before register() resolves, so attach
          // the listener and inspect any existing installing worker before the
          // explicit freshness check.
          registration.onupdatefound = () => {
            announceWhenInstalled(registration.installing);
          };
          announceWhenInstalled(registration.installing);

          if (
            isPwaUpdateCheckDue(
              lastUpdateCheckAt.current,
              Date.now(),
              AUTO_UPDATE_CHECK_COOLDOWN_MS,
            )
          ) {
            await registration.update();
            await refreshUpdateAvailability();
          }

          // 1. Check if there is already an updated worker waiting
          if (registration.waiting) {
            console.log('New SW already waiting for user confirmation.');
            setWaitingWorker(registration.waiting);
            await refreshUpdateAvailability();
          }
          announceWhenInstalled(registration.installing);

          const checkAfterResume = () => {
            if (
              document.visibilityState !== 'visible' ||
              !navigator.onLine ||
              !isPwaUpdateCheckDue(
                lastUpdateCheckAt.current,
                Date.now(),
                AUTO_UPDATE_CHECK_COOLDOWN_MS,
              )
            ) {
              return;
            }

            void registration
              .update()
              .then(() => refreshUpdateAvailability())
              .catch((error) => {
                console.error('Resumed app update check failed:', error);
              });
          };

          document.addEventListener('visibilitychange', checkAfterResume);
          removeVisibilityListener = () =>
            document.removeEventListener('visibilitychange', checkAfterResume);
        } catch (error) {
          console.error('SW registration failed:', error);
        }
      };

      // Refresh the page automatically when the new service worker takes over
      const onControllerChange = () => {
        if (refreshing) return;

        if (isBibleReaderPath(window.location.pathname)) {
          // Keep the active Sound instance, playback position, and sleep timer intact.
          // The new worker can control subsequent requests without replacing this page.
          (window as any)[DEFERRED_REFRESH_FLAG] = true;
          console.log('New SW activated; deferring reload until leaving Bible reader.');
          return;
        }

        refreshing = true;
        console.log('New SW activated, reloading from CDN...');
        reloadAfterUpdate();
      };
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
      removeControllerChangeListener = () =>
        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);

      // Check both 'complete' and 'interactive' to ensure we start the SW
      // as soon as the browser allows, minimizing the "reversion" window.
      if (document.readyState === 'complete' || document.readyState === 'interactive') {
        registerSW();
      } else {
        window.addEventListener('load', registerSW);
        removeLoadListener = () => window.removeEventListener('load', registerSW);
      }
    }

    async function prepare() {
      try {
        const [savedLang, savedTheme, setupDone, savedTextScale, savedLightContrast, savedDarkContrast, whatsNewSeen] =
          await Promise.all([
            AsyncStorage.getItem('user-language'),
            AsyncStorage.getItem(THEME_STORAGE_KEY),
            AsyncStorage.getItem('has-completed-setup'),
            AsyncStorage.getItem(TEXT_SCALE_STORAGE_KEY),
            AsyncStorage.getItem(CONTRAST_STORAGE_KEYS.light),
            AsyncStorage.getItem(CONTRAST_STORAGE_KEYS.dark),
            AsyncStorage.getItem(WHATS_NEW_SEEN_KEY),
          ]);

        // Always determine fallbacks first
        const systemLang = getSystemLanguage();

        // Use saved settings if they exist, otherwise fallback to system defaults
        const preferredLanguage = (savedLang as SupportedLanguage) || systemLang;
        const useDarkTheme = colorScheme === THEME_DARK;
        const preferredTextScale = parseStoredTextScale(savedTextScale, DEVICE_DEFAULT_TEXT_SCALE);
        setLanguage(preferredLanguage);
        setTextScale(preferredTextScale);
        const preferredThemeMode: ThemeMode =
          savedTheme === THEME_DARK || savedTheme === THEME_LIGHT
            ? savedTheme
            : savedTheme === THEME_SUNSET ||
                savedTheme === THEME_SYSTEM
              ? savedTheme
              : THEME_SYSTEM;
        setThemeMode(preferredThemeMode);
        const preferredContrasts: ContrastModes = {
          light: parseContrastMode(savedLightContrast),
          dark: parseContrastMode(savedDarkContrast),
        };
        setContrasts(preferredContrasts);
        const preferredDark =
          preferredThemeMode === THEME_DARK ||
          (preferredThemeMode === THEME_SYSTEM && colorScheme === THEME_DARK) ||
          (preferredThemeMode === THEME_SUNSET && useDarkTheme);
        setTheme(
          getAppTheme(
            preferredDark,
            needsCjkSystemFont(preferredLanguage),
            getEffectiveTextScale(preferredTextScale, systemFontScale),
            preferredContrasts[preferredDark ? 'dark' : 'light'],
          ),
        );

        if (setupDone !== 'true') {
          setShowSetup(true);
        }
        setLastWhatsNewSeen(whatsNewSeen);
        setShowWhatsNew(shouldShowWhatsNew(setupDone === 'true', whatsNewSeen));
      } catch (e) {
        console.warn('Failed to load settings', e);
      } finally {
        setIsReady(true);
      }
    }
    prepare();

    return () => {
      removeControllerChangeListener?.();
      removeLoadListener?.();
      removeVisibilityListener?.();
      if (activeRegistration) activeRegistration.onupdatefound = null;
    };
  }, []);

  useEffect(() => {
    if (!isReady || themeMode !== THEME_SUNSET) return;
    // Recalculated hourly so the times move to the new day after midnight.
    const updateSunTimes = () =>
      setSunTimes(getSunTimes(CHURCH_LATITUDE, CHURCH_LONGITUDE, new Date()));
    updateSunTimes();
    const timer = setInterval(updateSunTimes, 60 * 60 * 1000);
    return () => clearInterval(timer);
  }, [isReady, themeMode]);

  useEffect(() => {
    if (!isReady) return;
    const now = new Date();
    const isDark =
      themeMode === THEME_DARK ||
      (themeMode === THEME_SYSTEM && colorScheme === THEME_DARK) ||
      (themeMode === THEME_SUNSET &&
        (sunTimes ? now < sunTimes.sunrise || now >= sunTimes.sunset : now.getHours() < 7 || now.getHours() >= 19));
    setTheme(getAppTheme(isDark, needsCjkSystemFont(language), effectiveTextScale, contrasts[isDark ? 'dark' : 'light']));
  }, [colorScheme, contrasts, effectiveTextScale, isReady, language, sunTimes, themeMode]);

  // What the system draws in the app follows the app's theme, not only the
  // phone's setting: a sheet's grabber and dim (#867), the keyboard, and the
  // system's pickers. System hands them back to the phone, so that
  // useColorScheme reads the phone's own setting again.
  useEffect(() => {
    if (!isReady || Platform.OS === 'web') return;
    Appearance.setColorScheme(themeMode === THEME_SYSTEM ? 'auto' : theme.dark ? 'dark' : 'light');
  }, [isReady, theme.dark, themeMode]);

  const handleSetLanguage = async (lang: SupportedLanguage) => {
    setLanguage(lang);
    setLanguageSelectionRevision((revision) => revision + 1);
    setTheme(getAppTheme(theme.dark, needsCjkSystemFont(lang), effectiveTextScale, contrastFor(theme.dark)));
    await AsyncStorage.multiSet([
      ['user-language', lang],
      [BIBLE_TRANSLATION_STORAGE_KEY, DEFAULT_TRANSLATION_MAP[lang] || 'BSB'],
    ]);
  };

  const handleSetThemeMode = async (mode: ThemeMode) => {
    setThemeMode(mode);
    await AsyncStorage.setItem(THEME_STORAGE_KEY, mode);
  };

  const handleSetContrastMode = async (kind: ThemeKind, mode: ContrastMode) => {
    setContrasts((current) => ({ ...current, [kind]: mode }));
    await AsyncStorage.setItem(CONTRAST_STORAGE_KEYS[kind], mode);
  };

  const handleToggleTheme = (dark?: boolean) =>
    handleSetThemeMode(
      typeof dark === 'boolean' ? (dark ? THEME_DARK : THEME_LIGHT) :
        theme.dark ? THEME_LIGHT : THEME_DARK,
    );

  const handleSetTextScale = async (nextScale: TextScale) => {
    await persistTextScalePreference(
      AsyncStorage,
      nextScale,
      (persistedScale) => {
        setTextScale(persistedScale);
        setTheme((currentTheme) =>
          getAppTheme(
            currentTheme.dark,
            needsCjkSystemFont(language),
            getEffectiveTextScale(persistedScale, systemFontScale),
            contrastFor(currentTheme.dark),
          ),
        );
      },
    );
  };

  const onWhatsNewDone = async () => {
    setShowWhatsNew(false);
    await AsyncStorage.setItem(WHATS_NEW_SEEN_KEY, WHATS_NEW_VERSION);
  };

  const onCompleteSetup = async () => {
    // Persist current settings when completing setup to ensure they stick on reload
    // even if the user didn't explicitly change them from system defaults.
    setLanguageSelectionRevision((revision) => revision + 1);
    await Promise.all([
      AsyncStorage.setItem('has-completed-setup', 'true'),
      AsyncStorage.setItem('user-language', language),
      AsyncStorage.setItem(
        BIBLE_TRANSLATION_STORAGE_KEY,
        DEFAULT_TRANSLATION_MAP[language] || 'BSB',
      ),
      AsyncStorage.setItem(THEME_STORAGE_KEY, themeMode),
      AsyncStorage.setItem(TEXT_SCALE_STORAGE_KEY, serializeTextScale(textScale)),
      // Each contrast too, so high contrast kept with Next is saved as chosen
      // (#708), not left to the default, which a later version could change.
      AsyncStorage.setItem(CONTRAST_STORAGE_KEYS.light, contrasts.light),
      AsyncStorage.setItem(CONTRAST_STORAGE_KEYS.dark, contrasts.dark),
      // Setup asked the contrast, so "What's new" has nothing more to ask.
      AsyncStorage.setItem(WHATS_NEW_SEEN_KEY, WHATS_NEW_VERSION),
    ]);
    setShowSetup(false);
  };

  const handleInstall = async () => {
    setInstallPromptDismissed(true);

    if (isIosSafariBrowser()) {
      await openIosPwaInstallGuide();
      return;
    }

    if (!installPrompt || !isAndroidChromeBrowser()) return;

    const prompt = installPrompt;
    setInstallPrompt(null);

    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch (error) {
      console.warn('Unable to show the PWA install prompt', error);
    }
  };

  const [loaded, error] = useFonts({
    'PlusJakartaSans-Regular': require('../assets/fonts/PlusJakartaSans-Regular.ttf'),
    'PlusJakartaSans-Medium': require('../assets/fonts/PlusJakartaSans-Medium.ttf'),
    'PlusJakartaSans-Bold': require('../assets/fonts/PlusJakartaSans-Bold.ttf'),
    [SCRIPTURE_FONT_FAMILIES.greek]: require('../assets/fonts/Gentium-Regular.ttf'),
    [SCRIPTURE_FONT_FAMILIES.hebrew]: require('../assets/fonts/EzraSIL-Regular.ttf'),
    ionicons: require('../assets/fonts/Ionicons.ttf'),
    'material-community': require('../assets/fonts/MaterialCommunityIcons.ttf'),
  });

  // Expo Router uses Error Boundaries to catch errors in the navigation tree.
  useEffect(() => {
    if (error) {
      console.error('Font loading error:', error);
      // Even if fonts fail, we should eventually hide the splash screen
      SplashScreen.hideAsync();
    }
  }, [error]);

  useEffect(() => {
    if (loaded && isReady) {
      // Instant hide for a performance-first experience once assets are ready.
      SplashScreen.hideAsync();
    }
  }, [loaded, isReady]);

  const launchSplash = launchSplashVisible ? (
    <LaunchSplash
      appReady={loaded && isReady}
      onDone={() => setLaunchSplashVisible(false)}
    />
  ) : null;

  // The launch animation keeps its place in the tree when the app appears
  // under it, so it carries on instead of starting again.
  if (!loaded || !isReady) {
    return (
      <>
        {null}
        {launchSplash}
      </>
    );
  }

  return (
    <>
      <SafeAreaProvider>
        <LanguageContext.Provider
          value={{
            language,
            languageSelectionRevision,
            setLanguage: handleSetLanguage,
          }}
        >
          <TextSizeContext.Provider
            value={{
              setTextScale: handleSetTextScale,
              textScale: effectiveTextScale,
              preferredTextScale: textScale,
              defaultTextScale: DEVICE_DEFAULT_TEXT_SCALE,
            }}
          >
            <ThemeContext.Provider
              value={{
                themeMode,
                setThemeMode: handleSetThemeMode,
                toggleTheme: handleToggleTheme,
                contrastModes: contrasts,
                setContrastMode: handleSetContrastMode,
              }}
            >
              <UpdateContext.Provider
                value={{
                  updateAvailable,
                  onUpdate: handleUpdate,
                  onManualCheck: handleManualCheck,
                  onPassiveCheck: handlePassiveCheck,
                  updateStatus,
                }}
              >
                <RootLayoutNav
                  theme={theme}
                  showSetup={showSetup}
                  onCompleteSetup={onCompleteSetup}
                  showWhatsNew={isReady && !showSetup && showWhatsNew}
                  whatsNewSeen={lastWhatsNewSeen}
                  onWhatsNewDone={onWhatsNewDone}
                  installAvailable={
                    !installPromptDismissed &&
                    (installPrompt !== null || isIosSafariBrowser())
                  }
                  onInstall={handleInstall}
                  onDismissInstall={() => setInstallPromptDismissed(true)}
                  updateAvailable={updateAvailable}
                  onUpdate={handleUpdate}
                  updateStatus={updateStatus}
                  onDismissStatus={dismissUpdateStatus}
                  launchSplashVisible={launchSplashVisible}
                />
              </UpdateContext.Provider>
            </ThemeContext.Provider>
          </TextSizeContext.Provider>
        </LanguageContext.Provider>
      </SafeAreaProvider>
      {launchSplash}
    </>
  );
}

/**
 * The app's root Stack. On iOS its screens set the status bar's style, which
 * every screen below falls back to (see components/LightStatusBar.tsx). Only
 * this re-renders when a hero comes out from under the status bar.
 */
function RootStack({ statusBarStyle }: { statusBarStyle: StatusBarStyle }) {
  const lightRequested = useLightStatusBarRequested();
  const screenStatusBarStyle = getScreenStatusBarStyle(statusBarStyle, lightRequested);
  return (
    <Stack
      screenOptions={
        Platform.OS === 'ios' ? { statusBarStyle: screenStatusBarStyle } : undefined
      }
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
    </Stack>
  );
}

function RootLayoutNav({
  theme,
  showSetup,
  onCompleteSetup,
  showWhatsNew,
  whatsNewSeen,
  onWhatsNewDone,
  installAvailable,
  onInstall,
  onDismissInstall,
  updateAvailable,
  onUpdate,
  updateStatus,
  onDismissStatus,
  launchSplashVisible,
}: {
  theme: AppTheme;
  showSetup: boolean;
  onCompleteSetup: () => void;
  showWhatsNew: boolean;
  whatsNewSeen: string | null;
  onWhatsNewDone: () => void;
  installAvailable: boolean;
  onInstall: () => Promise<void>;
  onDismissInstall: () => void;
  updateAvailable: boolean;
  onUpdate: () => void;
  updateStatus: UpdateStatus;
  onDismissStatus: () => void;
  launchSplashVisible: boolean;
}) {
  const { language } = useContext(LanguageContext);
  const { textScale } = useContext(TextSizeContext);
  const { fontScale, width: viewportWidth } = useWindowDimensions();
  // The download notifications (#610): the member's choice, and their words
  // in the app's language, for the phone to use with the app closed.
  useEffect(() => {
    if (Platform.OS !== 'web') void loadDownloadNotifications(language).catch(() => undefined);
  }, [language]);
  // The announcements' notice (#709): the member's choice, the channel's
  // words, and a look at the coming Sabbath's bulletin, as the app opens and
  // each time it comes back. Its background check does the rest.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    void loadAnnouncementNotifications(language).catch(() => undefined);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void refreshAnnouncementNotificationPermission()
        .then(() => checkAnnouncementNotice())
        .catch(() => undefined);
    });
    return () => subscription.remove();
  }, [language]);
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const segments = useSegments();
  const globalParams = useGlobalSearchParams<{ backTo?: string | string[] }>();
  // The header arrow, Android's back gesture, and the browser's back button
  // all go to the same place; see getBackTarget.
  const backTarget = getBackTarget(pathname, globalParams.backTo);
  const gestureBackTarget = hasHeaderBackButton(segments, globalParams.backTo)
    ? backTarget
    : '/';
  const androidBackTarget = backTarget;
  const routeKey = `${pathname}:${JSON.stringify(globalParams)}`;
  // Deletes children's lesson copies whose week is over (#529).
  useChildrenLessonCleanup();

  // Opens the screen the key-screen capture saved before launching the app
  // (#331). Only the iOS key screens workflow's Simulator build does this; see
  // isKeyScreensBuild.
  useEffect(() => {
    if (Platform.OS === 'web' || !isKeyScreensBuild()) return;
    let cancelled = false;
    takeScreenshotRoute()
      .then((route) => {
        // One tick later, so the navigator below has mounted.
        if (route && !cancelled) setTimeout(() => router.replace(route as any), 0);
      })
      .catch((error) => console.warn('Could not read the saved screen', error));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (
      Platform.OS !== 'web' ||
      typeof window === 'undefined' ||
      isBibleReaderPath(pathname) ||
      !(window as any)[DEFERRED_REFRESH_FLAG]
    ) {
      return;
    }

    // An update activated while Bible audio was open. Apply its one deferred
    // page refresh now that leaving the reader cannot discard active playback.
    delete (window as any)[DEFERRED_REFRESH_FLAG];
    window.location.reload();
  }, [pathname]);

  useEffect(() => {
    if (!hasAndroidWebBackGuard()) {
      return;
    }

    const guardKey = '__androidPwaBackGuard';

    const armBackGuard = () => {
      if (window.history.state?.[guardKey]) return;

      window.history.pushState(
        { ...(window.history.state ?? {}), [guardKey]: true },
        '',
        window.location.href,
      );
    };

    const handleBrowserBack = (event: PopStateEvent) => {
      // Moving forward into our guard should remain a browser-history operation.
      if (event.state?.[guardKey]) return;

      // The guard keeps the browser on the same URL. Stop Expo Router from also
      // processing this pop and perform the same app navigation as the header arrow.
      event.stopImmediatePropagation();
      router[getBackAction(pathname, gestureBackTarget, true)](gestureBackTarget as any);

      // Navigating to Home while already there does not cause a route render, so
      // ensure the guard is restored even when the target route stays unchanged.
      window.setTimeout(armBackGuard, 100);
    };

    armBackGuard();
    window.addEventListener('popstate', handleBrowserBack, true);

    return () => {
      window.removeEventListener('popstate', handleBrowserBack, true);
    };
  }, [gestureBackTarget, routeKey]);

  // Native Android's edge gesture dispatches through BackHandler rather than
  // browser history. Consume it here so sub-pages follow the app's explicit
  // route hierarchy instead of popping whatever stack happens to be beneath
  // the current screen.
  useEffect(() => {
    const shouldHandleAndroidBack =
      Platform.OS === 'android' &&
      (hasHeaderBackButton(segments, globalParams.backTo) ||
        pathname === '/bible' ||
        pathname === '/explore' ||
        // Sabbath School shows a back arrow even without a return route.
        pathname === '/sabbath-school');
    if (!shouldHandleAndroidBack) {
      return;
    }

    const handleAndroidBack = () => {
      router[getBackAction(pathname, androidBackTarget)](androidBackTarget as any);
      return true;
    };

    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      handleAndroidBack,
    );
    return () => subscription.remove();
  }, [androidBackTarget, globalParams.backTo, pathname, routeKey, segments]);

  // Light status bar icons on the launch animation's blue, then the theme's.
  const statusBarStyle = launchSplashVisible ? 'light-content' : theme.statusBarScheme;

  // Sync system bars and PWA theme-color meta tag
  useEffect(() => {
    if (Platform.OS === 'android') {
      // Keep the native status bar aligned with the active in-app theme. The
      // app theme already accounts for the system setting when that is the
      // selected appearance mode.
      StatusBar.setBarStyle(statusBarStyle, true);
    }

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const bodyBg = theme.colors.background;
      const systemBarColor = bodyBg;

      // 1. Sync all theme-color meta tags (Primary driver for Android/iOS bar colors)
      // Using querySelectorAll to update both light and dark preference tags
      const metas = document.querySelectorAll('meta[name="theme-color"]');
      metas.forEach((meta) => {
        meta.setAttribute('content', systemBarColor);
        meta.removeAttribute('media');
      });

      // 2. Sync backgrounds to eliminate logic overlap and satisfy Android PWA requirements
      document.documentElement.style.setProperty('--app-bg', bodyBg);
      document.body.style.backgroundColor = bodyBg;
      document.documentElement.style.backgroundColor = bodyBg;
    }
  }, [statusBarStyle, theme]);

  const snackbarLabels = {
    en: {
      checking: 'Checking for updates...',
      updating: 'Updating app...',
      upToDate: 'App is up to date',
      available: 'Update available',
      refresh: 'UPDATE',
    },
    zh: {
      checking: '正在檢查更新...',
      updating: '正在更新應用程式...',
      upToDate: '應用程式已是最新版本',
      available: '發現新版本',
      refresh: '更新',
    },
    'zh-cn': {
      checking: '正在检查更新...',
      updating: '正在更新应用...',
      upToDate: '应用已是最新版本',
      available: '发现新版本',
      refresh: '更新',
    },
    es: {
      checking: 'Buscando actualizaciones...',
      updating: 'Actualizando la aplicación...',
      upToDate: 'La aplicación está actualizada',
      available: 'Actualización disponible',
      refresh: 'ACTUALIZAR',
    },
  };

  const labels =
    snackbarLabels[language as keyof typeof snackbarLabels] || snackbarLabels.en;

  const isFullscreenWeb =
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    window.matchMedia('(display-mode: fullscreen)').matches;
  const fullscreenEdgeInset = isFullscreenWeb ? 12 : 0;
  const bottomTabInset = Math.max(insets.bottom, fullscreenEdgeInset);
  const bottomTabHeight =
    getBottomTabContentHeight(getBottomTabTextScale(textScale, fontScale)) +
    bottomTabInset;
  // Paper already adds the safe-area padding to the Snackbar wrapper, so only
  // add the portion of the tab offset that it does not account for itself.
  const snackbarBottomOffset = bottomTabHeight - insets.bottom;
  const snackbarWidth = Math.min(
    420,
    Math.max(0, viewportWidth - Math.max(insets.left, insets.right) * 2 - 16),
  );

  return (
    <PaperProvider theme={theme as any}>
      <ThemeProvider value={theme as any}>
        <StatusBar
          barStyle={statusBarStyle}
        />
        <RootStack statusBarStyle={statusBarStyle} />
        <AppAlertHost />
        {installAvailable && (
          <InstallPrompt onInstall={onInstall} onDismiss={onDismissInstall} />
        )}
        {showSetup && !installAvailable && (
          <InitialSetup onComplete={onCompleteSetup} />
        )}
        {showWhatsNew && !installAvailable && (
          <WhatsNewDialog onDone={onWhatsNewDone} seen={whatsNewSeen} />
        )}

        <Snackbar
          visible={updateStatus !== 'idle' || updateAvailable}
          onDismiss={onDismissStatus}
          duration={
            updateStatus === 'checking' ||
            updateStatus === 'updating' ||
            updateAvailable
              ? Infinity
              : 3000
          }
          wrapperStyle={[
            styles.snackbarWrapper,
            { bottom: snackbarBottomOffset, top: 'auto' },
          ]}
          style={[styles.snackbar, { width: snackbarWidth }]}
          theme={{
            ...theme,
            colors: {
              ...theme.colors,
              inverseSurface: theme.colors.primaryContainer,
              inverseOnSurface: theme.colors.onPrimaryContainer,
              inversePrimary: theme.colors.primary,
            },
          } as any}
          action={
            updateAvailable
              ? {
                  label: labels.refresh,
                  onPress: onUpdate,
                }
              : undefined
          }
        >
          {updateAvailable
            ? labels.available
            : updateStatus === 'checking'
              ? labels.checking
              : updateStatus === 'updating'
                ? labels.updating
              : labels.upToDate}
        </Snackbar>
      </ThemeProvider>
    </PaperProvider>
  );
}

const styles = StyleSheet.create({
  snackbarWrapper: {
    alignItems: 'flex-end',
  },
  snackbar: { maxWidth: 420 },
});
