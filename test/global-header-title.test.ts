import { fireEvent, waitFor } from '@testing-library/react-native';
import { createElement } from 'react';
import { StyleSheet } from 'react-native';

import { GlobalHeader } from '@/components/GlobalHeader';
import { customLightTheme } from '@/constants/Themes';
import { renderWithPreferences } from './helpers/render-preferences';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  useGlobalSearchParams: () => ({}),
  usePathname: () => '/home/first-visit',
  useSegments: () => ['(tabs)', 'home', 'first-visit'],
}));

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

// Every page's header shows its title this way, so this is every page's.
describe("a page's title in the header (#823)", () => {
  it('has room to spare on one line, so Android never hides its last word', async () => {
    const view = await renderWithPreferences(
      createElement(GlobalHeader, { options: { title: 'Your first visit' }, route: { name: 'first-visit' } }),
      { theme: customLightTheme, textScale: 1 },
    );
    const title = view.getByTestId('header-title');
    expect(title.props.children).toBe('Your first visit');
    const measured = view.getByTestId('header-title-measure', { includeHiddenElements: true });
    // Its place in the header, then its words, 191 pixels on the 1.875-pixel
    // Android phone. In a box just as wide, Android wrapped "visit" out of it.
    await fireEvent(title.parent!.parent!, 'layout', { nativeEvent: { layout: { width: 316 } } });
    await fireEvent(measured, 'layout', { nativeEvent: { layout: { width: 191 / 1.875 } } });
    await waitFor(() =>
      expect(StyleSheet.flatten(view.getByTestId('header-title').props.style).minWidth).toBe(104),
    );
    expect(StyleSheet.flatten(view.getByTestId('header-title').props.style).fontSize).toBe(16);
  });
});
