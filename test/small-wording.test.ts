import { useTopAfterOtherTabs } from '@/hooks/useTopAfterOtherTabs';
import { getCompactQuarterLabel } from '@/services/BulletinService';
import { render } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { createElement, useImperativeHandle } from 'react';

let mockPath = '/you';
jest.mock('expo-router', () => ({ usePathname: () => mockPath }));

describe('small points from a first run in Traditional Chinese (#799)', () => {
  it('opens a tab at its top after another tab, and keeps its place after its own pages', async () => {
    const scrollTo = jest.fn();
    function Tab({ path }: Readonly<{ path: string }>) {
      mockPath = path;
      useImperativeHandle(useTopAfterOtherTabs('/you') as never, () => ({ scrollTo }), []);
      return null;
    }
    const screen = await render(createElement(Tab, { path: '/you' }));
    const go = async (path: string) => {
      scrollTo.mockClear();
      await screen.rerender(createElement(Tab, { path }));
      return scrollTo.mock.calls.length;
    };
    // One of its own pages, and back.
    expect(await go('/you/audio-downloads')).toBe(0);
    expect(await go('/you')).toBe(0);
    // Another tab, one whose name only starts the same, and back.
    expect(await go('/bible')).toBe(1);
    expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
    expect(await go('/youth')).toBe(0);
    expect(await go('/you')).toBe(1);
    expect(await go('/you/licenses')).toBe(0);
  });

  it('gives the You tab that ref', () => {
    const you = readFileSync('app/(tabs)/you/index.tsx', 'utf8');
    expect(you).toContain("const scrollRef = useTopAfterOtherTabs('/you');");
    expect(you).toContain('ref={scrollRef}');
  });

  it("names the quarter's chip in Chinese, in both scripts", () => {
    const label = (quarter: string | undefined) =>
      ['en', 'zh', 'zh-cn', 'es'].map((language) => getCompactQuarterLabel(quarter, language));
    expect(label('Q4')).toEqual(['Q4', '第4季', '第4季', 'Q4']);
    expect(label('Quarter 2')).toEqual(['Q2', '第2季', '第2季', 'Q2']);
    // Anything else staff type shows as it is, and nothing shows for none.
    expect(label(' Special ')).toEqual(['Special', 'Special', 'Special', 'Special']);
    expect(label(undefined)).toEqual(['', '', '', '']);
    const bulletin = readFileSync('app/(tabs)/home/bulletin.tsx', 'utf8');
    expect(bulletin.match(/getCompactQuarterLabel\(week\.bulletin\?\.quarter, language\)/g)).toHaveLength(2);
  });

  it('calls each setting one name in Chinese', () => {
    const setup = readFileSync('components/InitialSetup.tsx', 'utf8');
    const dialog = readFileSync('components/TextSizeDialog.tsx', 'utf8');
    expect(setup).toContain("appearance: '主題'");
    expect(setup).toContain("appearance: '主题'");
    expect(setup + dialog).not.toMatch(/外觀模式|外观模式|字體大小|字体大小/);
  });
});
