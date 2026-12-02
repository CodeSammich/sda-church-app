export const TEXT_SCALE_STORAGE_KEY = 'user-text-scale';
export const TEXT_SCALE_MIN = 1;
export const TEXT_SCALE_MAX = 2;
export const TEXT_SCALE_STEP = 0.05;
export const TEXT_SCALE_OPTIONS = [1, 1.25, 1.5, 2] as const;

/**
 * Fixed Bible-reader controls and the tab bar share a small mobile viewport
 * with the content. Keep the app's added scaling of them compact. Scripture
 * text gets the app's full setting; the phone's own text size still counts
 * toward MAX_COMBINED_TEXT_SCALE below.
 */
export const BIBLE_READER_UI_TEXT_SCALE_MAX = 1.3;
export const BOTTOM_TAB_ICON_TEXT_SCALE_MAX = 1.3;

export type TextScale =
  | 1
  | 1.05
  | 1.1
  | 1.15
  | 1.2
  | 1.25
  | 1.3
  | 1.35
  | 1.4
  | 1.45
  | 1.5
  | 1.55
  | 1.6
  | 1.65
  | 1.7
  | 1.75
  | 1.8
  | 1.85
  | 1.9
  | 1.95
  | 2;

export const DEFAULT_TEXT_SCALE: TextScale = 1.25;

/**
 * A tablet's text starts at 150% (#324). A tablet is held farther away than a
 * phone, so at 125% its text read small, and members who ask for the app on an
 * iPad often chose one for bigger text. The content column widens with it
 * (getContentMaxWidth), so lines hold as many words as on a phone.
 */
export const TABLET_DEFAULT_TEXT_SCALE: TextScale = 1.5;

/**
 * The shorter side, in points, from which a screen counts as a tablet's:
 * Android's own line for large screens (600 dp), which every iPad passes, the
 * iPad mini at 744, and no phone does.
 */
export const TABLET_MIN_SCREEN_SIDE = 600;

/**
 * The text size a device starts at, before the reader chooses one: 150% on a
 * tablet or an unfolded foldable, 125% on a phone and on the web, whose wide
 * windows are mostly computers. The screen the app first opens on decides,
 * since first-launch setup saves the size.
 */
export const getDefaultTextScale = (
  screen: { width: number; height: number },
  platform: string,
): TextScale =>
  platform !== 'web' && Math.min(screen.width, screen.height) >= TABLET_MIN_SCREEN_SIDE
    ? TABLET_DEFAULT_TEXT_SCALE
    : DEFAULT_TEXT_SCALE;

/**
 * The most the app's text size and the phone's may add up to, since the two
 * multiply: 3.2×, just above the iPhone's second-largest text (3.143×). At its
 * largest (3.571×), the app's own size stays at 100%. So the app never adds to
 * a size past 3.2×, where the app at 200% with the iPhone's largest text was
 * about 7×.
 */
export const MAX_COMBINED_TEXT_SCALE = 3.2;

/**
 * The app's text size to use, given the phone's (`fontScale`): the chosen size,
 * unless together they'd pass MAX_COMBINED_TEXT_SCALE. Then only the app's part
 * gives way, in 5% steps and never below 100%, so someone using just one of the
 * two settings always gets it in full.
 */
export const getEffectiveTextScale = (preferred: TextScale, fontScale: number): TextScale => {
  const phone = Number.isFinite(fontScale) && fontScale > 0 ? fontScale : 1;
  const room = MAX_COMBINED_TEXT_SCALE / phone;
  if (preferred <= room) return preferred;
  const stepped = Math.floor(room / TEXT_SCALE_STEP + 1e-9) * TEXT_SCALE_STEP;
  return Math.max(TEXT_SCALE_MIN, Math.round(stepped * 100) / 100) as TextScale;
};

export interface TypographyVariant {
  fontSize?: number;
  lineHeight?: number;
  [key: string]: unknown;
}

export interface TextScaleStorage {
  setItem: (key: string, value: string) => Promise<unknown>;
}

// Native gesture math can introduce small floating-point representation noise.
const TEXT_SCALE_EPSILON = 1e-6;

const snapTextScale = (value: unknown): TextScale | null => {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < TEXT_SCALE_MIN - TEXT_SCALE_EPSILON ||
    value > TEXT_SCALE_MAX + TEXT_SCALE_EPSILON
  ) {
    return null;
  }

  const stepIndex = Math.round((value - TEXT_SCALE_MIN) / TEXT_SCALE_STEP);
  const snapped = Number(
    (TEXT_SCALE_MIN + stepIndex * TEXT_SCALE_STEP).toFixed(2),
  );

  return Math.abs(value - snapped) <= TEXT_SCALE_EPSILON
    ? (snapped as TextScale)
    : null;
};

export const isTextScale = (value: unknown): value is TextScale =>
  snapTextScale(value) !== null;

export const normalizeTextScale = (
  value: unknown,
  fallback: TextScale = DEFAULT_TEXT_SCALE,
): TextScale => snapTextScale(value) ?? fallback;

/** The saved size, or `fallback`, the device's default, if none is saved. */
export const parseStoredTextScale = (
  value: string | null,
  fallback: TextScale = DEFAULT_TEXT_SCALE,
): TextScale => {
  if (value === null || value.trim() === '') return fallback;
  return normalizeTextScale(Number(value), fallback);
};

export const serializeTextScale = (value: unknown): string => {
  const normalized = snapTextScale(value);
  if (normalized === null) {
    throw new TypeError('Text scale must be between 100% and 200% in 5% steps.');
  }
  return String(normalized);
};

/**
 * Saves the preference before invoking the visible-state update. This keeps
 * the current screen and the next launch in agreement when storage fails.
 */
export const persistTextScalePreference = async (
  storage: TextScaleStorage,
  value: unknown,
  onPersisted: (scale: TextScale) => void | Promise<void>,
): Promise<TextScale> => {
  if (!isTextScale(value)) {
    throw new TypeError('Unsupported text scale.');
  }

  const normalized = normalizeTextScale(value);
  await storage.setItem(TEXT_SCALE_STORAGE_KEY, serializeTextScale(normalized));
  await onPersisted(normalized);
  return normalized;
};

export const scaleTypographyMetric = (value: number, scale: TextScale) =>
  Math.round(value * scale * 100) / 100;

export const getBibleReaderUiTextScale = (scale: TextScale): TextScale =>
  Math.min(scale, BIBLE_READER_UI_TEXT_SCALE_MAX) as TextScale;

export const getBottomTabIconTextScale = (scale: TextScale): TextScale =>
  Math.min(scale, BOTTOM_TAB_ICON_TEXT_SCALE_MAX) as TextScale;

export const scaleTypographyRecord = <T extends Record<string, TypographyVariant>>(
  variants: T,
  scale: TextScale,
): T =>
  Object.fromEntries(
    Object.entries(variants).map(([name, variant]) => [
      name,
      {
        ...variant,
        ...(typeof variant.fontSize === 'number'
          ? { fontSize: scaleTypographyMetric(variant.fontSize, scale) }
          : {}),
        ...(typeof variant.lineHeight === 'number'
          ? { lineHeight: scaleTypographyMetric(variant.lineHeight, scale) }
          : {}),
      },
    ]),
  ) as T;
