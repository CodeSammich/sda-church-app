import { AppIcon } from '@/components/AppIcon';
import { useWidestWord } from '@/components/WidestWord';
import { scaleTypographyMetric, type TextScale } from '@/constants/AppPreferences';
import { keepWordsWhole } from '@/constants/LineBreaks';
import { useTextSize } from '@/constants/TextSizeContext';
import { useAppTheme } from '@/constants/Themes';
import { type RefObject, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

export interface NewcomerTimelineStep {
  id: string;
  title: string;
  description: string;
  onPress: () => void;
}

export interface NewcomerTimelineLabels {
  /** "Step 3 of 4", for screen readers. */
  stepOf: (step: number, total: number) => string;
  visited: string;
  notVisited: string;
  /** The chip on the step to open next. */
  next: string;
  /** The same chip before any step is opened. */
  startHere: string;
}

export interface NewcomerTimelineControl {
  /** Ends any movement at once, at its finished state. */
  finish: () => void;
}

interface NewcomerTimelineProps {
  steps: readonly NewcomerTimelineStep[];
  visited: readonly string[];
  /** Steps opened since the page last showed: their check mark pops in, once. */
  celebrate: readonly string[];
  labels: NewcomerTimelineLabels;
  controlRef?: RefObject<NewcomerTimelineControl | null>;
}

// How long each movement takes, all together under a second (#827): the
// check mark pops in, the line fills down to the next step, and that step's
// circle gives one soft ring.
export const NEWCOMER_TIMELINE_MOTION = {
  popMs: 280,
  fillDelayMs: 120,
  fillMs: 320,
  ringDelayMs: 420,
  ringMs: 450,
} as const;

const CIRCLE_SIZE = 30;
const LINE_WIDTH = 3;
const CARD_PADDING = 16;
const TITLE_FONT_SIZE = 18;
const TITLE_LINE_HEIGHT = 24;
const RAIL_GAP = 12;
const CHEVRON_SIZE = 24;
const CHEVRON_GAP = 8;
// Two points spare, since a word exactly as wide as its line broke on Android.
const SPARE = 2;
const FILL = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

// Whether iOS's Reduce Motion or Android's Remove animations is on. Kept for
// the whole app, so it's known before the reader comes back to the page.
let reduceMotion = false;
let watchingReduceMotion = false;
const watchReduceMotion = () => {
  if (watchingReduceMotion) return;
  watchingReduceMotion = true;
  AccessibilityInfo.isReduceMotionEnabled?.()
    .then((on) => {
      reduceMotion = on;
    })
    .catch(() => undefined);
  AccessibilityInfo.addEventListener?.('reduceMotionChanged', (on) => {
    reduceMotion = on;
  });
};

/** Forgets the Reduce Motion setting read, for tests. */
export const resetNewcomerTimelineMotionForTests = () => {
  reduceMotion = false;
  watchingReduceMotion = false;
};

/**
 * How much of its size a step's card text keeps so that the widest word of
 * the path's titles fits its line whole: all of it, unless the text is so
 * large, as at Android's largest font, that a word such as "Denomination"
 * would break inside. The card's other words keep in proportion. A fit worked
 * out from what fits, not a fixed limit, as the grid cards' is
 * (components/GridMenuCard.tsx).
 */
export const fitNewcomerTitle = (titleWidth: number, widestWord: number) => {
  const room = titleWidth - SPARE;
  if (!(titleWidth > 0) || !(widestWord > room)) return 1;
  return room / widestWord;
};

/**
 * A step title's room in a timeline `width` points wide: what's left of a
 * card beside the circle once its padding, border and arrow are taken.
 */
export const getNewcomerTitleRoom = (width: number, circle: number, chevron: number) =>
  width > 0
    ? Math.max(0, width - circle - RAIL_GAP - 2 * (CARD_PADDING + StyleSheet.hairlineWidth) - chevron - CHEVRON_GAP)
    : 0;

/**
 * New Member & Visitor's path (#823): its steps top to bottom, joined by a
 * line, each a numbered circle beside a card that opens the step's page. An
 * opened step's circle fills with a check mark, and the line fills down to the
 * next step, which shows a chip. Nothing is locked: every step opens at any
 * time, in any order. Screen readers hear each step's number, name and whether
 * it's been opened; the circles and the line are decoration, hidden from them.
 */
export function NewcomerTimeline({ steps, visited, celebrate, labels, controlRef }: NewcomerTimelineProps) {
  const theme = useAppTheme();
  const { textScale } = useTextSize();
  const { fontScale } = useWindowDimensions();
  const total = steps.length;
  const nextIndex = steps.findIndex((step) => !visited.includes(step.id));
  const nothingVisited = steps.every((step) => !visited.includes(step.id));

  useEffect(watchReduceMotion, []);

  // The title's room and its widest word, to keep every word whole.
  const titleFontSize = scaleTypographyMetric(TITLE_FONT_SIZE, textScale);
  const words = useMemo(
    () => [...new Set(steps.flatMap((step) => keepWordsWhole(step.title).split(/[^\S\u00a0]+/u).filter(Boolean)))],
    [steps],
  );
  const [titleWidth, setTitleWidth] = useState(0);
  const measureStyle = useMemo(
    () => ({ fontSize: titleFontSize, fontWeight: '700' as const, lineHeight: scaleTypographyMetric(TITLE_LINE_HEIGHT, textScale) }),
    [textScale, titleFontSize],
  );
  const { widest: widestWord, measure } = useWidestWord(words, measureStyle, `${titleFontSize}x${fontScale}`);

  // The circle grows with the text, as the title beside it does, and stays
  // within a sixth of the row.
  const { width: windowWidth } = useWindowDimensions();
  const circle = Math.round(
    Math.min(scaleTypographyMetric(CIRCLE_SIZE, textScale) * Math.min(fontScale, 1.5), windowWidth / 6),
  );
  // The title's room, as laid out, or else worked out from the timeline's
  // width: the web didn't report the title's own layout.
  const [timelineWidth, setTimelineWidth] = useState(0);
  const titleRoom =
    titleWidth ||
    getNewcomerTitleRoom(timelineWidth, circle, scaleTypographyMetric(CHEVRON_SIZE, textScale));
  const titleFit = fitNewcomerTitle(titleRoom, widestWord);
  const titleLineHeight = scaleTypographyMetric(TITLE_LINE_HEIGHT, textScale) * fontScale * titleFit;
  // The circle sits level with the title's first line.
  const circleTop = Math.max(0, Math.round(CARD_PADDING + titleLineHeight / 2 - circle / 2));
  const styles = useMemo(
    () => createStyles(textScale, circle, circleTop, titleFit),
    [circle, circleTop, textScale, titleFit],
  );

  // One value per step for its check mark, one for the line below it, and
  // one ring for the next step.
  const values = useRef(new Map<string, { pop: Animated.Value; fill: Animated.Value }>());
  const ring = useRef(new Animated.Value(0)).current;
  const running = useRef<Animated.CompositeAnimation | null>(null);
  const valuesFor = (id: string) => {
    let entry = values.current.get(id);
    if (!entry) {
      const done = visited.includes(id) && !celebrate.includes(id) ? 1 : 0;
      entry = { pop: new Animated.Value(done), fill: new Animated.Value(done) };
      values.current.set(id, entry);
    }
    return entry;
  };

  const finish = () => {
    running.current?.stop();
    running.current = null;
    for (const step of steps) {
      const done = visited.includes(step.id) ? 1 : 0;
      valuesFor(step.id).pop.setValue(done);
      valuesFor(step.id).fill.setValue(done);
    }
    ring.setValue(0);
  };
  useImperativeHandle(controlRef, () => ({ finish }));

  const visitedKey = visited.join(',');
  const celebrateKey = celebrate.join(',');
  useLayoutEffect(() => {
    running.current?.stop();
    running.current = null;
    ring.setValue(0);
    const moving = steps.filter((step) => celebrate.includes(step.id) && visited.includes(step.id));
    for (const step of steps) {
      const done = visited.includes(step.id) && !moving.includes(step) ? 1 : 0;
      valuesFor(step.id).pop.setValue(done);
      valuesFor(step.id).fill.setValue(done);
    }
    if (!moving.length) return;
    if (reduceMotion) {
      finish();
      return;
    }
    const { popMs, fillDelayMs, fillMs, ringDelayMs, ringMs } = NEWCOMER_TIMELINE_MOTION;
    const animations = moving.flatMap((step) => [
      Animated.timing(valuesFor(step.id).pop, {
        toValue: 1,
        duration: popMs,
        easing: Easing.out(Easing.back(1.7)),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(fillDelayMs),
        Animated.timing(valuesFor(step.id).fill, {
          toValue: 1,
          duration: fillMs,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]);
    if (nextIndex >= 0) {
      animations.push(
        Animated.sequence([
          Animated.delay(ringDelayMs),
          Animated.timing(ring, { toValue: 1, duration: ringMs, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(ring, { toValue: 0, duration: 0, useNativeDriver: true }),
        ]),
      );
    }
    const animation = Animated.parallel(animations);
    running.current = animation;
    animation.start(() => {
      if (running.current === animation) running.current = null;
    });
    // Only the saved steps and the steps to mark decide what moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visitedKey, celebrateKey, steps]);

  useEffect(() => () => running.current?.stop(), []);

  return (
    <View
      testID="newcomer-timeline"
      onTouchStart={finish}
      onLayout={(event) => setTimelineWidth(event.nativeEvent.layout.width)}
    >
      {/* Every word of the titles, measured at the size they're drawn. */}
      {measure}
      {steps.map((step, index) => {
        const isVisited = visited.includes(step.id);
        const isNext = index === nextIndex;
        const chip = isNext ? (nothingVisited ? labels.startHere : labels.next) : null;
        const { pop, fill } = valuesFor(step.id);
        const above = index > 0 ? valuesFor(steps[index - 1].id).fill : null;
        const spoken = [
          labels.stepOf(index + 1, total),
          step.title.replace(/\u200b/gu, ''),
          isVisited ? labels.visited : labels.notVisited,
          chip,
        ]
          .filter(Boolean)
          .join(', ');
        return (
          <Pressable
            key={step.id}
            testID={`newcomer-step-${step.id}`}
            accessibilityRole="button"
            accessibilityLabel={spoken}
            accessibilityHint={step.description}
            accessibilityState={{ disabled: false }}
            onPress={step.onPress}
            style={({ pressed }) => [
              styles.row,
              pressed ? styles.pressed : null,
              Platform.OS === 'web' ? styles.webPressable : null,
            ]}
          >
            {/* The rail: the line from the step above, the circle, and the line on down. */}
            <View
              accessibilityElementsHidden
              aria-hidden
              importantForAccessibility="no-hide-descendants"
              pointerEvents="none"
              style={styles.rail}
            >
              <View style={[styles.lineAbove, index === 0 && styles.hidden]}>
                <View style={[styles.track, { backgroundColor: theme.colors.outline }]} />
                {above ? (
                  <Animated.View
                    style={[
                      styles.track,
                      styles.trackFill,
                      { backgroundColor: theme.colors.primary, transform: [{ scaleY: above }] },
                    ]}
                  />
                ) : null}
              </View>
              <View style={styles.circleBox}>
                {isNext ? (
                  <Animated.View
                    testID="newcomer-step-ring"
                    style={[
                      styles.circle,
                      styles.ring,
                      {
                        borderColor: theme.colors.primary,
                        opacity: ring.interpolate({ inputRange: [0, 0.01, 1], outputRange: [0, 0.7, 0] }),
                        transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }],
                      },
                    ]}
                  />
                ) : null}
                <View
                  testID={`newcomer-step-number-${step.id}`}
                  style={[
                    styles.circle,
                    {
                      backgroundColor: theme.colors.floatingSurface,
                      borderColor: theme.colors.primary,
                    },
                  ]}
                >
                  <Text style={[styles.number, { color: theme.colors.primary }]}>{index + 1}</Text>
                </View>
                {isVisited ? (
                  <Animated.View
                    testID={`newcomer-step-check-${step.id}`}
                    style={[
                      styles.circle,
                      styles.checkCircle,
                      {
                        backgroundColor: theme.colors.primary,
                        borderColor: theme.colors.primary,
                        opacity: pop.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
                        transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }],
                      },
                    ]}
                  >
                    <AppIcon name="check-bold" size={Math.round(circle * 0.55)} scaleWithText={false} color={theme.colors.onPrimary} />
                  </Animated.View>
                ) : null}
              </View>
              <View style={[styles.lineBelow, index === total - 1 && styles.hidden]}>
                <View style={[styles.track, { backgroundColor: theme.colors.outline }]} />
                <Animated.View
                  style={[
                    styles.track,
                    styles.trackFill,
                    { backgroundColor: theme.colors.primary, transform: [{ scaleY: fill }] },
                  ]}
                />
              </View>
            </View>

            {/* The step's card. */}
            <View
              style={[
                styles.card,
                {
                  backgroundColor: theme.colors.floatingSurface,
                  borderColor: theme.colors.outlineVariant,
                },
              ]}
            >
              <View style={styles.titleRow}>
                <View
                  testID={index === 0 ? 'newcomer-title-room' : undefined}
                  style={styles.titleBox}
                  onLayout={index === 0 ? (event) => setTitleWidth(event.nativeEvent.layout.width) : undefined}
                >
                  <Text style={[styles.title, { color: theme.colors.onSurface }]}>{keepWordsWhole(step.title)}</Text>
                </View>
                <AppIcon
                  name="chevron-right"
                  size={CHEVRON_SIZE}
                  textScale={(textScale * titleFit) as TextScale}
                  color={theme.colors.primary}
                  style={styles.chevron}
                />
              </View>
              <Text style={[styles.description, { color: theme.colors.onSurfaceVariant }]}>{step.description}</Text>
              {chip ? (
                <View style={[styles.chip, { backgroundColor: theme.colors.floatingSelected, borderColor: theme.colors.primary }]}>
                  <Text style={[styles.chipText, { color: theme.colors.primary }]}>{chip}</Text>
                </View>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const createStyles = (
  textScale: Parameters<typeof scaleTypographyMetric>[1],
  circle: number,
  circleTop: number,
  titleFit: number,
) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'stretch',
    },
    pressed: {
      opacity: 0.7,
    },
    webPressable: {
      cursor: 'pointer',
    } as object,
    rail: {
      width: circle,
      alignItems: 'center',
    },
    hidden: {
      opacity: 0,
    },
    lineAbove: {
      height: circleTop,
      width: LINE_WIDTH,
    },
    lineBelow: {
      flex: 1,
      width: LINE_WIDTH,
    },
    track: {
      ...FILL,
      borderRadius: LINE_WIDTH / 2,
    },
    trackFill: {
      transformOrigin: 'top',
    },
    circleBox: {
      height: circle,
      width: circle,
    },
    circle: {
      ...FILL,
      alignItems: 'center',
      borderRadius: circle / 2,
      borderWidth: 2,
      justifyContent: 'center',
    },
    checkCircle: {
      borderWidth: 0,
    },
    ring: {
      borderWidth: 3,
      backgroundColor: 'transparent',
    },
    number: {
      fontWeight: '700',
      // The number fills its circle as the circle grows, whatever the phone's
      // own text size: it's drawn as part of the picture.
      fontSize: Math.round(circle * 0.46),
      lineHeight: Math.round(circle * 0.6),
    },
    card: {
      flex: 1,
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth,
      marginBottom: 12,
      marginLeft: RAIL_GAP,
      minWidth: 0,
      padding: CARD_PADDING,
    },
    titleRow: {
      alignItems: 'flex-start',
      flexDirection: 'row',
    },
    titleBox: {
      flex: 1,
      minWidth: 0,
    },
    title: {
      fontSize: scaleTypographyMetric(TITLE_FONT_SIZE, textScale) * titleFit,
      fontWeight: '700',
      lineHeight: scaleTypographyMetric(TITLE_LINE_HEIGHT, textScale) * titleFit,
    },
    chevron: {
      marginLeft: CHEVRON_GAP,
    },
    // The card's other words keep in proportion to its title.
    description: {
      fontSize: scaleTypographyMetric(15, textScale) * titleFit,
      lineHeight: scaleTypographyMetric(21, textScale) * titleFit,
      marginTop: 4,
    },
    chip: {
      alignSelf: 'flex-start',
      borderRadius: 999,
      borderWidth: 1,
      marginTop: 10,
      paddingHorizontal: 12,
      paddingVertical: 4,
    },
    chipText: {
      fontSize: scaleTypographyMetric(14, textScale) * titleFit,
      fontWeight: '700',
      lineHeight: scaleTypographyMetric(20, textScale) * titleFit,
    },
  });
