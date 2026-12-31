import { StyleSheet, type StyleProp, type TextStyle, View } from 'react-native';
import { Text } from 'react-native-paper';

import { useAppTheme } from '@/constants/Themes';

type WordByWordNoteProps = Readonly<{
  /** The note, with a line break where it should always break. */
  text: string;
  style: StyleProp<TextStyle>;
}>;

/**
 * The note above a word-by-word chapter: how its English is made, and what it's
 * for (#935). In large text a line may not fit. Chinese has no spaces, so it
 * would break anywhere, even before its last character. This breaks it after a
 * comma instead.
 */
export function WordByWordNote({ text, style }: WordByWordNoteProps) {
  const theme = useAppTheme();
  return (
    <View accessible accessibilityLabel={text.replace(/\n/g, ' ')}>
      {text.split('\n').map((line) => (
        <View key={line} style={styles.line}>
          {(line.match(/[^，]+，?/gu) ?? []).map((clause) => (
            <Text key={clause} aria-hidden style={[style, { color: theme.colors.onSurfaceVariant }]}>
              {clause}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
});
