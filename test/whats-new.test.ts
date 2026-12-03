import { ContrastStep } from '@/components/ContrastChoice';
import { SetupRoomContext } from '@/components/SetupScreen';
import { WhatsNewDialog } from '@/components/WhatsNewDialog';
import {
  CONTRAST_HIGH,
  CONTRAST_STANDARD,
  DEFAULT_CONTRAST_MODES,
  ThemeContext,
  THEME_LIGHT,
  type ContrastMode,
  type ThemeKind,
} from '@/constants/Themes';
import { WHATS_NEW_COPY } from '@/components/WhatsNewFeatures';
import { keepWordsWhole } from '@/constants/LineBreaks';
import { compareVersions, getWhatsNewSteps, shouldShowWhatsNew, WHATS_NEW_VERSION } from '@/constants/WhatsNew';
import { fireEvent } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { readFileSync } from 'node:fs';
import { createElement, useState } from 'react';
import { renderWithPreferences } from './helpers/render-preferences';

// The dialog with its choices kept, as the app keeps them, so a choice shows.
function StatefulWhatsNew({
  onDone,
  save,
}: Readonly<{ onDone: () => void; save: (kind: ThemeKind, mode: ContrastMode) => void }>) {
  const [contrastModes, setContrastModes] = useState(DEFAULT_CONTRAST_MODES);
  const setContrastMode = (kind: ThemeKind, mode: ContrastMode) => {
    save(kind, mode);
    setContrastModes((current) => ({ ...current, [kind]: mode }));
  };
  return createElement(
    ThemeContext.Provider,
    { value: { contrastModes, setContrastMode, setThemeMode: jest.fn(), themeMode: THEME_LIGHT, toggleTheme: jest.fn() } },
    createElement(WhatsNewDialog, { onDone, seen: null }),
  );
}

const checked = (screen: Awaited<ReturnType<typeof renderWithPreferences>>) =>
  screen.getAllByRole('radio').map((option) => option.props.accessibilityState.checked);

describe("What's new (#669)", () => {
  it('compares versions by their numbers', () => {
    expect(compareVersions('1.6.5', '1.7.0')).toBe(-1);
    expect(compareVersions('1.7.0', '1.7.0')).toBe(0);
    expect(compareVersions('1.10.0', '1.9.9')).toBe(1);
    expect(compareVersions('2.0.0', '1.10.0')).toBe(1);
    expect(compareVersions('1.7', '1.7.0')).toBe(0);
  });

  it('shows once to members who set up an earlier version, and never during setup', () => {
    expect(WHATS_NEW_VERSION).toBe('2.0.0');
    // Updated from 1.6 or earlier: set up, nothing seen.
    expect(shouldShowWhatsNew(true, null)).toBe(true);
    expect(shouldShowWhatsNew(true, '1.6.5')).toBe(true);
    // 1.7.0's contrast questions seen, but not this version's features.
    expect(shouldShowWhatsNew(true, '1.7.0')).toBe(true);
    // Updated from 1.10.0, which had no "What's new" of its own.
    expect(shouldShowWhatsNew(true, '1.10.0')).toBe(true);
    // Seen, or a later version with nothing new to tell.
    expect(shouldShowWhatsNew(true, '2.0.0')).toBe(false);
    expect(shouldShowWhatsNew(true, '2.1.0')).toBe(false);
    // A new install sets up instead.
    expect(shouldShowWhatsNew(false, null)).toBe(false);
  });

  it('asks the contrast only of members who have not been asked, then lists the features', () => {
    expect(getWhatsNewSteps(null)).toEqual(['light', 'dark', 'features']);
    expect(getWhatsNewSteps('1.6.5')).toEqual(['light', 'dark', 'features']);
    expect(getWhatsNewSteps('1.7.0')).toEqual(['features']);
  });

  it.each(['en', 'zh', 'zh-cn', 'es'] as const)('lists what members can do, with only Done, in %s', async (language) => {
    const onDone = jest.fn();
    const setContrastMode = jest.fn();
    const screen = await renderWithPreferences(createElement(WhatsNewDialog, { onDone, seen: '1.7.0' }), {
      language,
      setContrastMode,
    });
    const { features, title } = WHATS_NEW_COPY[language];
    expect(screen.getByText(keepWordsWhole(title))).toBeTruthy();
    expect(Object.keys(features)).toEqual(['bulletin', 'announcements', 'newcomers', 'audio']);
    for (const feature of Object.values(features)) {
      expect(screen.getByText(keepWordsWhole(feature.title))).toBeTruthy();
      expect(screen.getByText(feature.text)).toBeTruthy();
    }
    // One page: no contrast question, nothing to go back to, and no step dots.
    expect(screen.queryAllByRole('radio')).toEqual([]);
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(1);
    expect(screen.queryByLabelText(/^(Step|第|Paso) 1/)).toBeNull();
    await fireEvent.press(buttons[0]);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(setContrastMode).not.toHaveBeenCalled();
  });

  it('keeps every word of the list whole when a word is wider than its line', async () => {
    const screen = await renderWithPreferences(createElement(WhatsNewDialog, { onDone: jest.fn(), seen: '1.7.0' }));
    const size = () => StyleSheet.flatten(screen.getByText('Announcements').props.style).fontSize as number;
    const full = size();
    await fireEvent(screen.getByTestId('whats-new-features'), 'layout', {
      nativeEvent: { layout: { height: 600, width: 242, x: 0, y: 0 } },
    });
    // 200 points are left beside the icon. At its full size, "Announcements"
    // would be 260 points wide, and it's as much narrower as it's smaller.
    const lay = async () => {
      for (const word of screen.getAllByTestId('word-measure', { includeHiddenElements: true })) {
        if (word.props.children !== 'Announcements') continue;
        const { fontSize } = StyleSheet.flatten(word.props.style);
        await fireEvent(word, 'layout', {
          nativeEvent: { layout: { height: 24, width: (260 * fontSize) / full, x: 0, y: 0 } },
        });
      }
    };
    await lay();
    await lay();
    expect(size()).toBeLessThan(full);
    expect((260 * size()) / full).toBeLessThanOrEqual(198);
  });

  // As in setup, a tap on a picture only chooses it, and Next, then Done, go
  // on (#708). When a tap went on, a tap on high contrast, chosen already,
  // seemed to do nothing.
  it('asks only the contrast, for light mode and then dark mode, chosen by a tap, with Next and Done', async () => {
    const onDone = jest.fn();
    const save = jest.fn();
    const screen = await renderWithPreferences(createElement(StatefulWhatsNew, { onDone, save }), { language: 'zh' });
    expect(screen.getByText('淺色模式下，哪一個看得比較清楚？')).toBeTruthy();
    // No other text: the question, the hint, the two pictures and the button.
    expect(screen.queryByText(keepWordsWhole('新功能'))).toBeNull();
    expect(checked(screen)).toEqual([true, false]);
    // A question: no X, and nothing to go back to yet.
    expect(screen.queryByRole('button', { name: '關閉' })).toBeNull();
    expect(screen.queryByRole('button', { name: '上一步' })).toBeNull();

    await fireEvent.press(screen.getAllByRole('radio')[1]);
    expect(save).toHaveBeenLastCalledWith('light', CONTRAST_STANDARD);
    expect(checked(screen)).toEqual([false, true]);
    expect(screen.getByText('淺色模式下，哪一個看得比較清楚？')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: '下一步' }));
    expect(save).toHaveBeenLastCalledWith('light', CONTRAST_STANDARD);
    expect(screen.getByText('深色模式下，哪一個看得比較清楚？')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '完成' })).toBeNull();

    // Back and on keep the answer.
    await fireEvent.press(screen.getByRole('button', { name: '上一步' }));
    expect(screen.getByText('淺色模式下，哪一個看得比較清楚？')).toBeTruthy();
    expect(checked(screen)).toEqual([false, true]);
    await fireEvent.press(screen.getByRole('button', { name: '下一步' }));

    // A tap on high contrast, chosen already, only chooses it.
    await fireEvent.press(screen.getAllByRole('radio')[0]);
    expect(save).toHaveBeenLastCalledWith('dark', CONTRAST_HIGH);
    expect(screen.getByText('深色模式下，哪一個看得比較清楚？')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: '下一步' }));
    expect(save).toHaveBeenLastCalledWith('dark', CONTRAST_HIGH);
    // Then this version's features, which save nothing.
    expect(screen.getByText(keepWordsWhole('新功能'))).toBeTruthy();
    const saves = save.mock.calls.length;
    await fireEvent.press(screen.getByRole('button', { name: '完成' }));
    expect(save).toHaveBeenCalledTimes(saves);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('keeps and saves high contrast, chosen already, with Next and Done', async () => {
    const onDone = jest.fn();
    const setContrastMode = jest.fn();
    const screen = await renderWithPreferences(createElement(WhatsNewDialog, { onDone, seen: null }), {
      setContrastMode,
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(setContrastMode).toHaveBeenCalledWith('light', CONTRAST_HIGH);
    expect(screen.getByText('Which is easier to read in dark mode?')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(setContrastMode).toHaveBeenCalledWith('dark', CONTRAST_HIGH);
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(setContrastMode).toHaveBeenCalledTimes(2);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  // A full screen, as setup is, so both pictures and the buttons show
  // without a scroll; a popup's height limit hid Standard (#708).
  it("is setup's own full screen and contrast step, not a popup", () => {
    const whatsNew = readFileSync('components/WhatsNewDialog.tsx', 'utf8');
    expect(whatsNew).toContain('<SetupScreen');
    expect(whatsNew).toContain('<ContrastStep');
    expect(whatsNew).not.toMatch(/<Dialog|<Portal|usePopupMaxHeight/);
    const setup = readFileSync('components/InitialSetup.tsx', 'utf8');
    expect(setup).toContain('<SetupScreen');
    expect(setup).toContain('<ContrastStep');
  });

  it('puts the pictures side by side where one above the other would need a scroll', async () => {
    const rowOf = (screen: Awaited<ReturnType<typeof renderWithPreferences>>) =>
      // The pictures' row: the radio buttons' parent.
      StyleSheet.flatten(screen.getAllByRole('radio')[0].parent!.props.style).flexDirection;
    const step = (room: number) =>
      createElement(
        SetupRoomContext.Provider,
        { value: room },
        createElement(ContrastStep, { kind: 'light', language: 'en', onChoose: jest.fn(), value: CONTRAST_HIGH }),
      );
    const layout = (height: number) => ({ nativeEvent: { layout: { height, width: 360, x: 0, y: 0 } } });

    const roomy = await renderWithPreferences(step(900));
    await fireEvent(roomy.getByText('Which is easier to read in light mode?'), 'layout', layout(700));
    expect(rowOf(roomy)).not.toBe('row');

    const short = await renderWithPreferences(step(500));
    await fireEvent(short.getByText('Which is easier to read in light mode?'), 'layout', layout(700));
    expect(rowOf(short)).toBe('row');
    // It stays side by side once it fits.
    await fireEvent(short.getByText('Which is easier to read in light mode?'), 'layout', layout(450));
    expect(rowOf(short)).toBe('row');
  });

  it('is saved as seen when answered, and when setup finishes', () => {
    const layout = readFileSync('app/_layout.tsx', 'utf8');
    expect(layout).toContain("setShowWhatsNew(shouldShowWhatsNew(setupDone === 'true', whatsNewSeen));");
    expect(layout).toContain('setLastWhatsNewSeen(whatsNewSeen);');
    expect(layout).toContain('whatsNewSeen={lastWhatsNewSeen}');
    expect(layout.match(/AsyncStorage\.setItem\(WHATS_NEW_SEEN_KEY, WHATS_NEW_VERSION\)/g)).toHaveLength(2);
    expect(layout).toContain('showWhatsNew={isReady && !showSetup && showWhatsNew}');
    // Every key screen has seen it, except its own.
    const { BASE_SETTINGS, SETTING_KEYS } = require('../scripts/capture-ios-screens.cjs');
    expect(SETTING_KEYS.whatsNewSeen).toBe('whats-new-seen');
    expect(BASE_SETTINGS.ios.whatsNewSeen).toBe(WHATS_NEW_VERSION);
  });
});
