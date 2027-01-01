import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import * as ReactNative from 'react-native';
import { StyleSheet, Text } from 'react-native';

import {
  getGridMenuCardTitleBlockMinHeight,
  GridMenuCard,
} from '@/components/GridMenuCard';
import { MenuCard, MenuCardSwitchVisual } from '@/components/MenuCard';
import { ExternalBrandIcon } from '@/components/ExternalBrandIcon';
import { AppIcon } from '@/components/AppIcon';
import {
  EXTERNAL_BRAND_ASSETS,
  EXTERNAL_BRAND_ICON_CONTENT_SCALE,
} from '@/constants/ExternalBrandAssets';
import { TextSizeContext } from '@/constants/TextSizeContext';

jest.mock('@/constants/Themes', () => {
  const themes = jest.requireActual('@/constants/Themes');
  return {
    ...themes,
    useAppTheme: () => themes.customLightTheme,
  };
});

jest.mock('@expo/vector-icons', () => {
  const React = require('react');
  const MockIcon = (props: { name: string }) =>
    React.createElement('MockIcon', {
      ...props,
      testID: `icon-${props.name}`,
    });
  MockIcon.font = {};
  MockIcon.glyphMap = {};
  return { Ionicons: MockIcon, MaterialCommunityIcons: MockIcon };
});

const renderAtScale = async (element: React.ReactElement, textScale: 1 | 2) =>
  await render(
    React.createElement(
      TextSizeContext.Provider,
      {
        value: {
          setTextScale: jest.fn(async () => {}),
          textScale,
        },
      },
      element,
    ),
  );

describe('menu card press surfaces', () => {
  it('reserves the same two-line text region at every effective scale', () => {
    expect(getGridMenuCardTitleBlockMinHeight(1)).toBe(41);
    expect(getGridMenuCardTitleBlockMinHeight(1.15)).toBe(48);
    expect(getGridMenuCardTitleBlockMinHeight(1.25)).toBe(52);
    expect(getGridMenuCardTitleBlockMinHeight(4)).toBe(164);
  });

  it('reserves three lines as tall as each phone draws them (#1011)', () => {
    const pixelRatio = jest.spyOn(ReactNative.PixelRatio, 'get');
    const platform = jest.replaceProperty(ReactNative.Platform, 'OS', 'android');
    pixelRatio.mockReturnValue(2);
    expect(getGridMenuCardTitleBlockMinHeight(1, 3)).toBe(60);
    expect(getGridMenuCardTitleBlockMinHeight(1.25, 3)).toBe(75);
    // At 2.625 pixels a point, 34 points is 89.25 pixels, drawn as 90, so three
    // lines at 170% take 102.9 points, not 102.
    pixelRatio.mockReturnValue(2.625);
    expect(getGridMenuCardTitleBlockMinHeight(1.7, 3)).toBe(103);
    expect(getGridMenuCardTitleBlockMinHeight(1.05, 3)).toBe(64);

    // On an iPad, three lines at 120% are 72 points, already whole pixels, and
    // iOS makes the title 72.5. At 121% they're 72.6, which it makes 73.
    platform.replaceValue('ios');
    pixelRatio.mockReturnValue(2);
    expect(getGridMenuCardTitleBlockMinHeight(1.2, 3)).toBe(73);
    expect(getGridMenuCardTitleBlockMinHeight(1.21, 3)).toBe(73);
    pixelRatio.mockReturnValue(3);
    expect(getGridMenuCardTitleBlockMinHeight(1, 3)).toBe(61);
    platform.restore();
    pixelRatio.mockRestore();
  });

  beforeEach(() => {
    jest.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({
      fontScale: 1,
      height: 640,
      scale: 1,
      width: 320,
    });
  });

  it('routes title and icon presses through one MenuCard hit target', async () => {
    const onPress = jest.fn();
    const view = await renderAtScale(
      React.createElement(MenuCard, {
        description: 'A private request',
        icon: 'hands-pray',
        onPress,
        rightElement: () => React.createElement(Text, null, 'control'),
        title: 'Prayer',
      }),
      2,
    );

    expect(view.getAllByRole('button')).toHaveLength(1);
    expect(view.getByText('Prayer').parent?.props.pointerEvents).toBe('none');
    expect(view.getByTestId('icon-hands-pray').props.pointerEvents).toBe('none');
    expect(view.getByTestId('icon-hands-pray').props.size).toBe(64);
    expect(view.getByText('control').parent?.props.pointerEvents).toBe('none');

    const card = view.getByLabelText('Prayer. A private request');
    expect(card.props.accessibilityRole).toBe('button');
    await fireEvent.press(card);
    expect(onPress).toHaveBeenCalledTimes(1);

    const titleStyle = StyleSheet.flatten(view.getByText('Prayer').props.style);
    expect(titleStyle.fontSize).toBe(36);
    expect(titleStyle.lineHeight).toBe(48);
  });

  it('announces and ignores a disabled MenuCard', async () => {
    const onPress = jest.fn();
    const view = await renderAtScale(
      React.createElement(MenuCard, {
        description: 'Not available in this language',
        disabled: true,
        icon: 'book-open-page-variant',
        onPress,
        title: 'Primary',
      }),
      1,
    );

    const card = view.getByRole('button');
    expect(card.props.accessibilityState).toEqual(
      expect.objectContaining({ disabled: true }),
    );
    expect(StyleSheet.flatten(card.props.style).opacity).toBe(0.5);
    await fireEvent.press(card);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('allows reader UI icons to use a capped text scale', async () => {
    const view = await renderAtScale(
      React.createElement(AppIcon, {
        name: 'play',
        size: 20,
        textScale: 1.3,
      }),
      2,
    );

    expect(view.getByTestId('icon-play').props.size).toBe(26);
  });

  it('renders padded YouTube artwork larger inside a fixed visual frame', async () => {
    const view = await renderAtScale(
      React.createElement(ExternalBrandIcon, {
        contentScale: EXTERNAL_BRAND_ICON_CONTENT_SCALE.youtube,
        size: 68,
        source: EXTERNAL_BRAND_ASSETS.youtubeIcon.light,
      }),
      1,
    );

    const [image] = view.container.queryAll((node) => node.type === 'Image');
    const imageStyle = StyleSheet.flatten(image.props.style);
    const frameStyle = StyleSheet.flatten(image.parent?.props.style);

    expect(imageStyle).toEqual(expect.objectContaining({ width: 102, height: 102 }));
    expect(frameStyle).toEqual(
      expect.objectContaining({
        height: 68,
        overflow: 'hidden',
        width: 68,
      }),
    );
  });

  it('keeps official colored provider marks in dark mode', () => {
    expect(EXTERNAL_BRAND_ASSETS.youtubeIcon.dark).toBe(
      EXTERNAL_BRAND_ASSETS.youtubeIcon.light,
    );
    expect(EXTERNAL_BRAND_ASSETS.spotifyIcon.dark).toBe(
      EXTERNAL_BRAND_ASSETS.spotifyIcon.light,
    );
  });

  it('announces a switch card description and checked state', async () => {
    const onPress = jest.fn();
    const view = await renderAtScale(
      React.createElement(MenuCard, {
        accessibilityRole: 'switch',
        accessibilityState: { checked: true },
        description: 'Toggle between light and dark themes',
        icon: 'theme-light-dark',
        onPress,
        rightElement: () =>
          React.createElement(MenuCardSwitchVisual, {
            active: true,
            activeColor: '#0066cc',
            inactiveColor: '#dddddd',
            thumbColor: '#ffffff',
          }),
        title: 'Dark Mode',
      }),
      1,
    );

    const card = view.getByRole('switch');
    expect(view.getAllByRole('switch')).toHaveLength(1);
    expect(card.props.accessibilityLabel).toBe(
      'Dark Mode. Toggle between light and dark themes',
    );
    expect(card.props.accessibilityState).toEqual(
      expect.objectContaining({ checked: true }),
    );
    expect(
      view.getByTestId('menu-card-switch-visual', {
        includeHiddenElements: true,
      }).props.accessible,
    ).toBe(false);
    await fireEvent.press(card);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('keeps GridMenuCard content decorative while enlarging its layout', async () => {
    const onPress = jest.fn();
    const view = await renderAtScale(
      React.createElement(GridMenuCard, {
        color: '#eeeeee',
        icon: 'calendar',
        onPress,
        subtitle: 'Church calendar',
        title: 'Upcoming Events',
      }),
      2,
    );

    expect(view.getAllByRole('button')).toHaveLength(1);
    expect(view.getByText('Upcoming Events').parent?.props.pointerEvents).toBe(
      'none',
    );
    expect(view.getByTestId('icon-arrow-top-right').props.size).toBe(28);
    expect(
      StyleSheet.flatten(view.getByTestId('grid-menu-card-arrow-badge').props.style)
        .width,
    ).toBe(56);

    const card = view.getByLabelText('Upcoming Events. Church calendar');
    expect(card.props.accessibilityLabel).toContain('Church calendar');
    await fireEvent.press(card);
    expect(onPress).toHaveBeenCalledTimes(1);

    const buttonStyle = StyleSheet.flatten(
      card.props.style,
    );
    expect(buttonStyle.minHeight).toBeGreaterThan(148);
  });

  it('keeps one uncapped GridMenuCard target at 200% app and 200% OS text', async () => {
    jest.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({
      fontScale: 2,
      height: 568,
      scale: 1,
      width: 320,
    });
    const view = await renderAtScale(
      React.createElement(GridMenuCard, {
        color: '#eeeeee',
        icon: 'video',
        onPress: jest.fn(),
        subtitle: 'Livestream status remains fully announced',
        title: 'Watch Livestream',
      }),
      2,
    );

    expect(view.getAllByRole('button')).toHaveLength(1);
    const card = view.getByLabelText(
      'Watch Livestream. Livestream status remains fully announced',
    );
    // Until it knows its width, the card follows both text sizes in full, 2×
    // each here, and grows 64 points for each 100% past 100%. Once it does, it
    // stops where its grid's widest word fills its title (#387).
    expect(StyleSheet.flatten(card.props.style).minHeight).toBe(148 + 3 * 64);
    expect(view.getByText('Watch Livestream').props.numberOfLines).toBeUndefined();
  });
});
