import { LanguageDialog } from '@/components/LanguageDialog';
import { TextSizeDialog } from '@/components/TextSizeDialog';
import { ThemeDialog } from '@/components/ThemeDialog';
import { ContrastDialog } from '@/components/ContrastDialog';
import {
  fitStackedPopupTitleScale,
  getPopupClosePlacement,
  isPopupTitleStacked,
  PopupHeader,
} from '@/components/PopupHeader';
import { act, fireEvent } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderWithPreferences } from './helpers/render-preferences';
import { getRenderedNodes } from './helpers/sheets';

describe('popup close buttons', () => {
  it.each([
    { name: 'Language', dialog: LanguageDialog, close: 'Close', language: 'en' as const },
    { name: 'Theme', dialog: ThemeDialog, close: '關閉', language: 'zh' as const },
    { name: 'Text size', dialog: TextSizeDialog, close: 'Cerrar', language: 'es' as const },
    { name: 'Contrast', dialog: ContrastDialog, close: '关闭', language: 'zh-cn' as const },
  ])('the $name dialog closes with an X, not a Close button', async ({ dialog, close, language }) => {
    const onDismiss = jest.fn();
    const screen = await renderWithPreferences(
      createElement(dialog, { onDismiss, visible: true }),
      { language },
    );

    // The X is an icon, so the word appears only as its screen-reader label.
    expect(screen.queryByText(close)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: close }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('gives every Bible popup without its own buttons the X', () => {
    const source = readFileSync('app/(tabs)/bible/index.tsx', 'utf8');
    // Audio settings, the sleep timer, and the selection sheet (the pickers,
    // and a verse's details, with its hymns at the foot since #870) are
    // sheets, whose X AppSheet draws.
    for (const title of ['labels.audioSettings', 'labels.sleepTimer']) {
      expect(source).toMatch(new RegExp(`title=\\{\\s*${title.replace('.', '\\.')}`));
    }
    expect(source).toMatch(/title=\{\s*sheetType === 'verse-detail'/);
    expect(source.match(/\{\.\.\.bibleSheetHeader\}/g)).toHaveLength(3);
    // Saved verses fill the screen, with the X in their own title row (#750).
    expect(source.match(/\{renderPopupHeader\(/g)).toHaveLength(1);
    expect(source).toContain('{renderPopupHeader(labels.savedVerses, closeModal)}');
    // Only the background-audio note, which asks a question, keeps a plain title.
    expect(source.match(/ReaderStyles\.modalTitle/g)).toHaveLength(1);
  });

  it.each([
    { os: 'ios', placement: 'leading' },
    { os: 'android', placement: 'trailing' },
    { os: 'web', placement: 'trailing' },
  ])('puts the X at the $placement edge on $os (#867)', ({ os, placement }) => {
    // Apple puts a sheet's Close on the leading edge; Material 3's side sheet
    // puts its close button at the trailing end of its title row.
    expect(getPopupClosePlacement(os)).toBe(placement);
  });

  it('puts the X before the title on iOS, and centres the title', async () => {
    const screen = await renderWithPreferences(
      createElement(PopupHeader, { closeLabel: 'Close', onClose: jest.fn(), title: 'Text size' }),
    );
    const nodes = getRenderedNodes(screen);
    const close = nodes.findIndex((node) => node.props.accessibilityLabel === 'Close');
    const title = nodes.findIndex((node) => node.props.accessibilityRole === 'header');
    expect(close).toBeGreaterThanOrEqual(0);
    expect(close).toBeLessThan(title);
    expect(screen.getByText('Text size')).toHaveStyle({ textAlign: 'center' });
  });

  describe('a title with a word too wide to fit beside the X (#933)', () => {
    // iOS's Spanish "Anuncios semanales" at 320%, as #950's iPhone shot had it:
    // "semanales" about 376 points wide, and about 300 between the X and the
    // space that balances it on a 440-point phone, so it broke as
    // "Anuncio / s / semanal / es".
    it('goes below the X only when a word would otherwise break', () => {
      expect(isPopupTitleStacked(376, 300)).toBe(true);
      expect(isPopupTitleStacked(290, 300)).toBe(false);
      // Not before anything is measured.
      expect(isPopupTitleStacked(0, 300)).toBe(false);
      expect(isPopupTitleStacked(376, 0)).toBe(false);
    });

    it('keeps its size where its widest word fits the whole row, and fits it whole where not', () => {
      expect(fitStackedPopupTitleScale(376, 416, 0.3)).toBe(1);
      expect(fitStackedPopupTitleScale(376, 300, 0.3)).toBeCloseTo(296 / 376);
      // Never smaller than at the default sizes.
      expect(fitStackedPopupTitleScale(376, 100, 0.3)).toBe(0.3);
    });

    const layout = (element: Parameters<typeof fireEvent>[0], width: number) =>
      act(() => {
        fireEvent(element, 'layout', { nativeEvent: { layout: { width, height: 0, x: 0, y: 0 } } });
      });

    it('puts the X on a row of its own, and the title across the whole row below it', async () => {
      const screen = await renderWithPreferences(
        createElement(PopupHeader, { closeLabel: 'Cerrar', onClose: jest.fn(), title: 'Anuncios semanales' }),
      );
      const row = () => screen.getByTestId('popup-title-row');
      expect(row()).toHaveStyle({ flexDirection: 'row' });
      expect(screen.getByText('Anuncios semanales')).toHaveStyle({ flex: 1 });

      await layout(screen.getByTestId('popup-title-words-measure', { includeHiddenElements: true }), 376);
      await layout(row(), 396);
      expect(row()).toHaveStyle({ flexDirection: 'column' });
      expect(screen.getByText('Anuncios semanales')).not.toHaveStyle({ flex: 1 });
      expect(screen.getByText('Anuncios semanales')).toHaveStyle({ textAlign: 'center' });
      // The X still closes it, above the title.
      const nodes = getRenderedNodes(screen);
      expect(nodes.findIndex((node) => node.props.accessibilityLabel === 'Cerrar')).toBeLessThan(
        nodes.findIndex((node) => node.props.accessibilityRole === 'header'),
      );
    });

    it('stays beside the X when its words fit there', async () => {
      const screen = await renderWithPreferences(
        createElement(PopupHeader, { closeLabel: 'Close', onClose: jest.fn(), title: 'Weekly Announcements' }),
      );
      await layout(screen.getByTestId('popup-title-words-measure', { includeHiddenElements: true }), 160);
      await layout(screen.getByTestId('popup-title-row'), 396);
      expect(screen.getByTestId('popup-title-row')).toHaveStyle({ flexDirection: 'row' });
    });
  });
});
