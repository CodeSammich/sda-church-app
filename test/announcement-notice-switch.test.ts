import { AnnouncementNoticeSwitch } from '@/components/AnnouncementNoticeSwitch';
import { fireEvent } from '@testing-library/react-native';
import { createElement } from 'react';
import { StyleSheet, type TextStyle } from 'react-native';
import { renderWithPreferences } from './helpers/render-preferences';

// The switch in the bulletin's Announcements box (#933): its words stay whole
// beside the switch at any text size, shrinking only as much as that takes.
const LINE = 'Don’t miss future announcements, once every Friday 9 am';

const render = () =>
  renderWithPreferences(
    createElement(AnnouncementNoticeSwitch, { label: LINE, on: false, onToggle: jest.fn(), color: '#000000' }),
  );

describe('the Announcements box’s switch (#933)', () => {
  it('keeps the widest word whole beside the switch, at the largest size that fits', async () => {
    const screen = await render();
    const label = () => StyleSheet.flatten(screen.getByText(LINE).props.style as TextStyle) ?? {};
    const full = label().fontSize as number;

    // A 260-point row leaves 196 beside the 52-point switch and its 12-point gap.
    await fireEvent(screen.getByTestId('announcement-notice-switch'), 'layout', {
      nativeEvent: { layout: { width: 260, height: 48, x: 0, y: 0 } },
    });
    // "announcements," is 230 points wide at full size, and narrower as it shrinks.
    const layWords = async () => {
      for (const word of screen.getAllByTestId('word-measure', { includeHiddenElements: true })) {
        const { fontSize } = StyleSheet.flatten(word.props.style as TextStyle) ?? {};
        const width = (word.props.children === 'announcements,' ? 230 : 80) * ((fontSize as number) / full);
        await fireEvent(word, 'layout', { nativeEvent: { layout: { height: 24, width, x: 0, y: 0 } } });
      }
    };
    await layWords();
    await layWords();
    const drawn = label().fontSize as number;
    expect(drawn).toBeLessThan(full);
    expect((230 * drawn) / full).toBeLessThanOrEqual(194);
    // No smaller than it must be: one step larger wouldn't fit.
    expect((230 * drawn) / 0.98 / full).toBeGreaterThan(194);
  });

  it('keeps its full size where its words fit', async () => {
    const screen = await render();
    const full = StyleSheet.flatten(screen.getByText(LINE).props.style as TextStyle)?.fontSize;
    await fireEvent(screen.getByTestId('announcement-notice-switch'), 'layout', {
      nativeEvent: { layout: { width: 360, height: 48, x: 0, y: 0 } },
    });
    for (const word of screen.getAllByTestId('word-measure', { includeHiddenElements: true })) {
      await fireEvent(word, 'layout', { nativeEvent: { layout: { height: 24, width: 120, x: 0, y: 0 } } });
    }
    expect(StyleSheet.flatten(screen.getByText(LINE).props.style as TextStyle)?.fontSize).toBe(full);
  });
});
