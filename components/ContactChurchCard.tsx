import { AppIcon } from '@/components/AppIcon';
import { WrappingButton as Button } from '@/components/WrappingButton';
import { scaleTypographyMetric } from '@/constants/AppPreferences';
import { CHURCH_EMAIL, CHURCH_PHONE, openEmail, openPhone } from '@/constants/ExternalLinks';
import { LanguageContext } from '@/constants/LanguageContext';
import { useTextSize } from '@/constants/TextSizeContext';
import { useAppTheme } from '@/constants/Themes';
import { useContext, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

// For the pastor's review before release (#825): every line here is new.
export const CONTACT_CHURCH_LABELS = {
  en: {
    title: 'Contact the church',
    line: "A question before you come? We're glad to help.",
    call: 'Call',
    email: 'Email',
    closing: "You've seen it all. We'd be glad to meet you this Sabbath.",
  },
  zh: {
    title: '聯絡教會',
    line: '來之前有問題嗎？歡迎聯絡我們。',
    call: '致電',
    email: '電郵',
    closing: '你已看完全部內容。期待安息日與你見面。',
  },
  'zh-cn': {
    title: '联络教会',
    line: '来之前有问题吗？欢迎联络我们。',
    call: '致电',
    email: '电邮',
    closing: '你已看完全部内容。期待安息日与你见面。',
  },
  es: {
    title: 'Contacta a la iglesia',
    line: '¿Tienes una pregunta antes de venir? Con gusto te ayudamos.',
    call: 'Llamar',
    email: 'Correo',
    closing: 'Ya lo has visto todo. Nos encantaría conocerte este sábado.',
  },
};

/**
 * Contact the church (#817): the church's phone and email, the same as
 * Fellowships' Call Us and Email Us. It's never a numbered step, so no one
 * feels they must phone to finish (#823). Once a path's steps have all been
 * opened, it opens with the closing line, `closing`.
 */
export function ContactChurchCard({ closing = false }: Readonly<{ closing?: boolean }>) {
  const { language } = useContext(LanguageContext);
  const theme = useAppTheme();
  const { textScale } = useTextSize();
  const styles = useMemo(() => createStyles(textScale), [textScale]);
  const labels = CONTACT_CHURCH_LABELS[language as keyof typeof CONTACT_CHURCH_LABELS] || CONTACT_CHURCH_LABELS.en;

  return (
    <View
      testID="contact-the-church"
      style={[styles.card, { backgroundColor: theme.colors.floatingSurface, borderColor: theme.colors.outlineVariant }]}
    >
      {closing ? (
        <View testID="newcomer-closing" style={[styles.closing, { borderBottomColor: theme.colors.outlineVariant }]}>
          <AppIcon name="check-decagram" size={28} color={theme.colors.primary} />
          <Text style={[styles.closingText, { color: theme.colors.onSurface }]}>{labels.closing}</Text>
        </View>
      ) : null}
      <Text accessibilityRole="header" style={[styles.title, { color: theme.colors.onSurface }]}>
        {labels.title}
      </Text>
      <Text style={[styles.line, { color: theme.colors.onSurfaceVariant }]}>{labels.line}</Text>
      <View style={styles.buttons}>
        <Button
          mode="contained"
          icon="phone"
          buttonColor={theme.colors.primary}
          textColor={theme.colors.onPrimary}
          onPress={() => openPhone(CHURCH_PHONE)}
          style={styles.button}
        >
          {labels.call}
        </Button>
        <Button mode="outlined" icon="email-outline" onPress={() => openEmail(CHURCH_EMAIL)} style={styles.button}>
          {labels.email}
        </Button>
      </View>
    </View>
  );
}

const createStyles = (textScale: Parameters<typeof scaleTypographyMetric>[1]) =>
  StyleSheet.create({
    card: {
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth,
      padding: 16,
    },
    closing: {
      alignItems: 'center',
      borderBottomWidth: StyleSheet.hairlineWidth,
      flexDirection: 'row',
      gap: 12,
      marginBottom: 14,
      paddingBottom: 14,
    },
    closingText: {
      flex: 1,
      fontSize: scaleTypographyMetric(17, textScale),
      fontWeight: '600',
      lineHeight: scaleTypographyMetric(24, textScale),
    },
    title: {
      fontSize: scaleTypographyMetric(18, textScale),
      fontWeight: '700',
      lineHeight: scaleTypographyMetric(24, textScale),
    },
    line: {
      fontSize: scaleTypographyMetric(15, textScale),
      lineHeight: scaleTypographyMetric(21, textScale),
      marginTop: 4,
    },
    buttons: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
      marginTop: 12,
    },
    button: {
      flexGrow: 1,
    },
  });
