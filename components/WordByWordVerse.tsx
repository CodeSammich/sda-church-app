import { type ComponentRef, memo, type ReactNode, type Ref, useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { scaleTypographyMetric, type TextScale } from '@/constants/AppPreferences';
import { useAppTheme } from '@/constants/Themes';
import { useWordBeingRead, type VerseReading } from '@/hooks/useWordBeingRead';
import { getWordBlockLines, type VerseWord, type WordBlock } from '@/services/BibleWordByWord';

type WordByWordVerseProps = Readonly<{
  /** The Chinese verse as plain text, with its line breaks. */
  text: string;
  words: readonly VerseWord[];
  number?: number;
  bold?: boolean;
  showPinyin: boolean;
  /** Lines set at the right, such as 細拉 (Selah). */
  rightAlignedLines?: readonly boolean[];
  textScale: TextScale;
  /** Set while this verse's recording is playing, so the word being said is marked. */
  reading?: VerseReading | null;
  /** Where the word being said is in this verse, whenever another is said. */
  onWordRead?: (y: number, height: number) => void;
  /** The verse in English, which the recording reads last. */
  children?: ReactNode;
  /** Shown instead when the words don't fit the text. */
  fallback: ReactNode;
}>;

const FOOTNOTE_MARKER = /^[⁰¹²³⁴⁵⁶⁷⁸⁹⁺]+$/;

type WordProps = Readonly<{
  block: WordBlock;
  bold: boolean;
  isBeingRead: boolean;
  showPinyin: boolean;
  styles: ReturnType<typeof createStyles>;
  viewRef?: Ref<ComponentRef<typeof View>>;
}>;

/** One word: its characters, with their pinyin if that's on, over its English. */
const Word = memo(function Word({ block, bold, isBeingRead, showPinyin, styles, viewRef }: WordProps) {
  const theme = useAppTheme();
  const chineseColor = isBeingRead ? theme.colors.onPrimaryContainer : theme.colors.onBackground;
  const chinese = [styles.chinese, { color: chineseColor }, bold && styles.bold];
  const character = (text: string, key?: number) => (
    <Text
      key={key}
      aria-hidden
      style={FOOTNOTE_MARKER.test(text) ? [chinese, { color: theme.colors.primary }] : chinese}
    >
      {text === ' ' ? '\u00a0' : text}
    </Text>
  );
  const english = (
    <Text
      aria-hidden
      style={[
        styles.english,
        { color: isBeingRead ? theme.colors.onPrimaryContainer : theme.colors.onSurfaceVariant },
      ]}
    >
      {block.english}
    </Text>
  );
  // As wide as the punctuation above it, but unseen, so the English is centred
  // under the characters and not under their punctuation too.
  const spaceFor = (marks: string) =>
    marks ? (
      <Text aria-hidden style={[chinese, styles.punctuationSpace]}>
        {marks}
      </Text>
    ) : null;
  return (
    <View
      ref={viewRef}
      style={[
        styles.word,
        isBeingRead && [styles.marked, { backgroundColor: theme.colors.primaryContainer }],
      ]}
    >
      <View style={styles.characters}>
        {showPinyin ? (
          <>
            {block.prefix ? character(block.prefix) : null}
            {block.characters.map(({ text, pinyin }, index) =>
              pinyin ? (
                <View key={index} style={styles.syllable}>
                  <Text aria-hidden style={[styles.pinyin, { color: theme.colors.tertiary }]}>
                    {pinyin}
                  </Text>
                  {character(text)}
                </View>
              ) : (
                character(text, index)
              ),
            )}
            {[...block.suffix].map((mark, index) => character(mark, block.characters.length + index))}
          </>
        ) : (
          <Text aria-hidden style={chinese}>
            {block.prefix}
            {block.characters.map(({ text }) => text).join('')}
            {[...block.suffix].map((mark, index) =>
              FOOTNOTE_MARKER.test(mark) ? (
                <Text key={index} style={{ color: theme.colors.primary }}>
                  {mark}
                </Text>
              ) : (
                mark
              ),
            )}
          </Text>
        )}
      </View>
      {block.prefix || block.suffix ? (
        <View style={styles.englishRow}>
          {spaceFor(block.prefix)}
          {english}
          {spaceFor(block.suffix)}
        </View>
      ) : (
        english
      )}
    </View>
  );
});

/**
 * A verse of a word-by-word (逐字) edition (#935): each Chinese word over its
 * English, wrapping between words, never inside one, as PinyinRubyText does with
 * characters. Then the English verse. While the recording reads the verse, the
 * word being said is marked: once as the verse is read, and again as each word
 * is said by itself.
 */
export function WordByWordVerse({
  text,
  words,
  number,
  bold = false,
  showPinyin,
  rightAlignedLines = [],
  textScale,
  reading = null,
  onWordRead,
  children,
  fallback,
}: WordByWordVerseProps) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(textScale), [textScale]);
  const lines = useMemo(() => getWordBlockLines(text, words, showPinyin), [text, words, showPinyin]);
  const wordBeingRead = useWordBeingRead(reading);
  const verseRef = useRef<ComponentRef<typeof View>>(null);
  const readRef = useRef<ComponentRef<typeof View>>(null);
  const onWordReadRef = useRef(onWordRead);
  onWordReadRef.current = onWordRead;
  useEffect(() => {
    if (wordBeingRead === null || !readRef.current || !verseRef.current) return;
    readRef.current.measureLayout(verseRef.current, (_x, y, _width, height) =>
      onWordReadRef.current?.(y, height),
    );
  }, [wordBeingRead]);

  return (
    <View ref={verseRef} collapsable={false} style={styles.verse}>
      {lines ? (
        <View
          accessible
          accessibilityLabel={number === undefined ? text : `${number} ${text}`}
          style={styles.lines}
        >
          {lines.map((line, lineIndex) =>
            line.length ? (
              <View
                key={lineIndex}
                style={[styles.line, rightAlignedLines[lineIndex] && styles.rightAlignedLine]}
              >
                {line.map((block) => (
                  <Word
                    key={block.index}
                    block={block}
                    bold={bold}
                    isBeingRead={block.index === wordBeingRead}
                    showPinyin={showPinyin}
                    styles={styles}
                    viewRef={block.index === wordBeingRead ? readRef : undefined}
                  />
                ))}
              </View>
            ) : null,
          )}
        </View>
      ) : (
        fallback
      )}
      {children ? (
        <View
          ref={wordBeingRead === 'english' ? readRef : undefined}
          collapsable={false}
          style={[
            styles.englishVerse,
            wordBeingRead === 'english' && [
              styles.marked,
              { backgroundColor: theme.colors.primaryContainer },
            ],
          ]}
        >
          {children}
        </View>
      ) : null}
    </View>
  );
}

// The space a mark has around the word, which the layout takes back outside it,
// so the words line up with the verse below.
const MARK_PADDING = 4;

const createStyles = (textScale: TextScale) =>
  StyleSheet.create({
    verse: {
      width: '100%',
      marginBottom: 10,
    },
    lines: {
      gap: scaleTypographyMetric(4, textScale),
      marginBottom: 4,
      marginHorizontal: -MARK_PADDING,
    },
    line: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'flex-end',
      columnGap: scaleTypographyMetric(4, textScale),
      rowGap: scaleTypographyMetric(4, textScale),
    },
    rightAlignedLine: {
      justifyContent: 'flex-end',
    },
    word: {
      alignItems: 'center',
      maxWidth: '100%',
      paddingHorizontal: MARK_PADDING,
      paddingVertical: 1,
    },
    characters: {
      flexDirection: 'row',
      alignItems: 'flex-end',
    },
    syllable: {
      alignItems: 'center',
      marginRight: 1,
    },
    pinyin: {
      fontSize: scaleTypographyMetric(10, textScale),
      lineHeight: scaleTypographyMetric(13, textScale),
      fontWeight: '600',
    },
    chinese: {
      fontSize: scaleTypographyMetric(20, textScale),
      lineHeight: scaleTypographyMetric(27, textScale),
    },
    english: {
      fontSize: scaleTypographyMetric(14, textScale),
      lineHeight: scaleTypographyMetric(18, textScale),
      flexShrink: 1,
      textAlign: 'center',
    },
    englishRow: {
      flexDirection: 'row',
      maxWidth: '100%',
    },
    punctuationSpace: {
      height: 0,
      opacity: 0,
    },
    // Set together with the colour: on Android, corners set earlier, on a view
    // with nothing to draw, are lost.
    marked: {
      borderRadius: 6,
    },
    englishVerse: {
      marginHorizontal: -MARK_PADDING,
      paddingHorizontal: MARK_PADDING,
    },
    bold: {
      fontWeight: 'bold',
    },
  });
