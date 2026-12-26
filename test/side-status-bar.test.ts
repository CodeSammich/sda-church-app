import { renderHook } from '@testing-library/react-native';
import { createElement } from 'react';
import { StyleSheet } from 'react-native';

import { GlobalHeader } from '@/components/GlobalHeader';
import { customLightTheme } from '@/constants/Themes';
import { useContentSafePadding } from '@/hooks/useContentSafePadding';
import { renderWithPreferences } from './helpers/render-preferences';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  useGlobalSearchParams: () => ({}),
  usePathname: () => '/home/first-visit',
  useSegments: () => ['(tabs)', 'home', 'first-visit'],
}));

const mockInsets = { top: 0, right: 0, bottom: 0, left: 0 };
jest.mock('react-native-safe-area-context', () => ({
  ...require('react-native-safe-area-context/jest/mock').default,
  useSafeAreaInsets: () => mockInsets,
}));
jest.mock('@/hooks/useContentColumnScale', () => ({ useContentColumnScale: () => 1 }));

const mockWindow = { width: 466, height: 678, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ default: () => mockWindow }));

// iPhone Duo's clock is down the right side of its screen (#432).
describe('a status bar down one side of the screen', () => {
  afterEach(() => {
    mockInsets.right = 0;
    mockWindow.width = 466;
  });

  const headerMargins = async () => {
    const view = await renderWithPreferences(
      createElement(GlobalHeader, { options: { title: 'Your first visit' }, route: { name: 'first-visit' } }),
      { theme: customLightTheme, textScale: 1 },
    );
    const { marginLeft, marginRight } = StyleSheet.flatten(view.getByTestId('appbar-header-outer-layer').props.style);
    return { marginLeft, marginRight };
  };

  it("keeps a page's first lines clear of it, and changes no page without one", async () => {
    expect((await renderHook(() => useContentSafePadding(16))).result.current).toBeNull();
    mockInsets.right = 84;
    expect((await renderHook(() => useContentSafePadding(16))).result.current).toEqual({ paddingLeft: 16, paddingRight: 92 });
    // Open, the space beside the column already clears it.
    mockWindow.width = 951;
    expect((await renderHook(() => useContentSafePadding(16))).result.current).toBeNull();
  });

  it("leaves the header's back button at the other edge, where Paper would indent both", async () => {
    expect(await headerMargins()).toEqual({ marginLeft: 0, marginRight: 0 });
    mockInsets.right = 84;
    expect(await headerMargins()).toEqual({ marginLeft: -84, marginRight: 0 });
  });
});
