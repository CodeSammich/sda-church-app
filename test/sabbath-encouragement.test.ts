import { act, fireEvent } from '@testing-library/react-native';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createContext, runInContext } from 'node:vm';
import { createElement } from 'react';

import SabbathEncouragementScreen from '@/app/(tabs)/home/sabbath-encouragement';
import { openURL } from '@/constants/ExternalLinks';
import { customLightTheme } from '@/constants/Themes';

import {
  addSabbathWeeks,
  getComingSabbathDateKey,
  getDefaultSabbathEncouragementView,
  getSabbathDateKeyForPage,
  getSabbathEncouragementPage,
  getSabbathEncouragementPageNumber,
  getSabbathEncouragementTitle,
  SABBATH_ENCOURAGEMENT_PAGE_COUNT,
  SABBATH_ENCOURAGEMENT_PAGES,
} from '@/features/sabbath-encouragement/SabbathEncouragement';
import { renderWithPreferences } from './helpers/render-preferences';

// The Brooklyn bulletin's own copy and rules, from the Apps Script (#936).
const loadAppsScript = () => {
  const context = createContext({});
  runInContext(
    readFileSync(join(process.cwd(), 'google-apps-script/SabbathEncouragement.gs'), 'utf8') +
      '\nthis.exported = { pages: SABBATH_ENCOURAGEMENT_PAGES, pageNumber: getSabbathEncouragementPageNumber_, ' +
      'normalize: normalizeSabbathEncouragementText_, toTraditional: toPrintedTraditionalChinese_, quote: quoteSabbathBsbText_ };',
    context,
  );
  return context.exported as {
    pages: string[];
    pageNumber: (date: string) => number;
    normalize: (text: string) => string;
    toTraditional: (text: string) => string;
    quote: (text: string) => string;
  };
};

describe('Sabbath Encouragement in the app (#936)', () => {
  const appsScript = loadAppsScript();

  it('carries the same 52 readings as the printed bulletin, in both Chinese scripts', () => {
    // Out of step: run node scripts/build-sabbath-encouragement.cjs.
    expect(SABBATH_ENCOURAGEMENT_PAGES).toHaveLength(appsScript.pages.length);
    expect(SABBATH_ENCOURAGEMENT_PAGE_COUNT).toBe(appsScript.pages.length);
    SABBATH_ENCOURAGEMENT_PAGES.forEach((page, index) => {
      expect(page.page).toBe(index + 1);
      const printed = appsScript
        .normalize(appsScript.pages[index])
        .split('\n\n')
        // The first page opens with the book's title, which the screen shows.
        .filter((paragraph) => paragraph !== '安息日勉言');
      expect(page.paragraphs.map(({ simplified }) => simplified)).toEqual(printed);
      page.paragraphs.forEach(({ simplified, traditional }) => {
        expect(traditional).toBe(appsScript.toTraditional(simplified));
      });
    });
  });

  it('opens every reading with its title, and has English for every paragraph', () => {
    SABBATH_ENCOURAGEMENT_PAGES.forEach(({ page, paragraphs }) => {
      expect(paragraphs[0].heading).toBe(true);
      expect(paragraphs[0].english).toMatch(new RegExp(`^${page}\\. \\S`));
      expect(paragraphs.slice(1).some(({ heading }) => heading)).toBe(false);
      paragraphs.forEach(({ english }) => {
        expect(english.trim()).not.toBe('');
        expect(english).not.toMatch(/[\u3400-\u9fff]/);
        expect(english).not.toMatch(/SABBATH_BSB_TOKEN|unavailable/i);
      });
    });
  });

  it('gives Ellen G. White’s quotations in her original English, and marks any still to be found', () => {
    // scripts/match-sabbath-encouragement-originals.cjs found them; the
    // unmatched are listed there for a person to look up (#936).
    const originals = JSON.parse(
      readFileSync(join(process.cwd(), 'scripts/data/sabbath-encouragement-originals.json'), 'utf8'),
    ) as {
      matched: Record<string, { text: string; title: string; where: string }>;
      unmatched: Array<{ chinese: string }>;
    };
    const paragraphs = SABBATH_ENCOURAGEMENT_PAGES.flatMap((page) => page.paragraphs);
    const containing = (chinese: string) => paragraphs.find(({ simplified }) => simplified.includes(chinese));
    // Looked up by hand, from EGW Writings: these win over the matches.
    const lookedUp = JSON.parse(
      readFileSync(join(process.cwd(), 'scripts/data/sabbath-encouragement-looked-up.json'), 'utf8'),
    ) as Record<string, { text: string; title: string; where: string; reference: string } | { bible: string }>;
    // A match shows her words with her English page, unless the build sent
    // it back to the list (another book than the cited one) or another
    // quotation in its paragraph is still to be found.
    let shown = 0;
    Object.entries(originals.matched).forEach(([chinese, matched]) => {
      const entry = lookedUp[chinese];
      const original = entry && !('bible' in entry) ? entry : matched;
      const paragraph = containing(chinese);
      expect(paragraph?.englishSource).toMatch(/^(original|pending)$/);
      if (paragraph?.englishSource !== 'original') return;
      shown += 1;
      expect(paragraph.english).toContain(`— *${original.title}*, ${original.where}`);
      expect(paragraph.english).toContain(original.text.split(' ').slice(0, 6).join(' '));
    });
    expect(shown).toBeGreaterThan(60);
    originals.unmatched.forEach(({ chinese }) => {
      const entry = lookedUp[chinese];
      // Or part of a whole paragraph of hers looked up by hand.
      const inParagraph = Object.entries(lookedUp).some(
        ([key, found]) => key !== chinese && key.includes(chinese) && !('bible' in found),
      );
      const expected = entry && 'bible' in entry ? undefined : entry || inParagraph ? 'original' : 'pending';
      expect(containing(chinese)?.englishSource).toBe(expected);
    });
    // A note on one still to find is shown with it, and never outlives it.
    const notes = JSON.parse(
      readFileSync(join(process.cwd(), 'scripts/data/sabbath-encouragement-lookup-notes.json'), 'utf8'),
    ) as Record<string, string>;
    const list = readFileSync(join(process.cwd(), 'docs/operations/sabbath-encouragement-lookup.md'), 'utf8');
    Object.entries(notes).forEach(([chinese, note]) => {
      expect(list).toContain(`${chinese}\n\`\`\``);
      expect(list).toContain(`Note: ${note}`);
      expect(lookedUp[chinese]).toBeUndefined();
    });
    // Each one looked up shows her words, with its page and paragraph; a
    // Bible verse taken for hers prints as BSB.
    Object.entries(lookedUp).forEach(([chinese, original]) => {
      const paragraph = containing(chinese);
      if ('bible' in original) {
        expect(paragraph?.englishSource).toBeUndefined();
        expect(paragraph?.english).toMatch(/, BSB\)$/);
        return;
      }
      expect(paragraph?.english).toContain(`${original.text} — *${original.title}*, ${original.where}`);
      expect(paragraph?.references).toContain(original.reference);
    });
    // Every paragraph the reader marks as machine translated is on the list
    // for a person to look up, and each one of hers names its source.
    const lookupList = readFileSync(join(process.cwd(), 'docs/operations/sabbath-encouragement-lookup.md'), 'utf8');
    const listed = [...lookupList.matchAll(/```text\n([^]*?)\n```/g)].map(([, chinese]) => chinese);
    // Listed when, and only when, some paragraph still shows a machine translation.
    expect(listed.length > 0).toBe(paragraphs.some(({ englishSource }) => englishSource === 'pending'));
    paragraphs.forEach(({ englishSource, references, simplified }) => {
      if (englishSource === 'pending') expect(listed.some((chinese) => simplified.includes(chinese))).toBe(true);
      if (englishSource === 'original') expect(references?.length).toBeGreaterThan(0);
    });
  });

  it('shows each quotation of hers whole, with no BSB verse mixed in or in its place', () => {
    SABBATH_ENCOURAGEMENT_PAGES.forEach(({ paragraphs }) => {
      const verses: string[] = [];
      paragraphs.forEach(({ english, englishSource, heading, simplified }) => {
        if (heading || englishSource === 'pending') return;
        if (englishSource === 'original') {
          // Her words, with the verses as she quoted them, then one source.
          expect(english).not.toMatch(/BSB/);
          expect(english).toMatch(/^[^*]+ — \*[^*]+\*[^*]*$/);
          return;
        }
        // The rest are Bible quotations, which open with 「. Hers open with “,
        // and one that ends in a Bible reference once showed only the verse.
        expect(english).toMatch(/^“[^]*, BSB\)$/);
        if (simplified.startsWith('“')) expect(simplified).toContain('论到第七日，有一处说');
        const verse = english.replace(/^“|”?\s*\([^()]*, BSB\)$/g, '');
        verses.forEach((earlier) => expect(verse).not.toContain(earlier));
        verses.push(verse);
      });
    });
    const reading18 = getSabbathEncouragementPage(18).paragraphs.map(({ english }) => english);
    expect(reading18).toContainEqual(expect.stringMatching(/^At the very beginning of the fourth commandment/));
  });

  it('pairs every quotation mark around and inside the Bible verses', () => {
    // Each as the BSB has it, starting or ending partway through someone's words.
    const cases = [
      ['God is Spirit.', '“God is Spirit.”'],
      // Said from an earlier verse on: the extra mark at the end goes.
      ['you are to keep your Sabbath.”', '“you are to keep your Sabbath.”'],
      ['He rested and was refreshed.’”', '“He rested and was refreshed.”'],
      // Said on into the next verse.
      ['Then Jesus declared, “The Sabbath was made for man.', '“Then Jesus declared, “The Sabbath was made for man.””'],
      ['“Tell the Israelites, ‘Surely you must', '““Tell the Israelites, ‘Surely you must’””'],
      // Said from an earlier verse, and finished partway through this one.
      ['your father Jacob.” For the mouth', '““your father Jacob.” For the mouth”'],
      // Already in pairs, with an apostrophe that isn't a quotation mark.
      ['He said, “It is the LORD’s, and the Israelites’ too.”', '“He said, “It is the LORD’s, and the Israelites’ too.””'],
    ];
    for (const [verses, quoted] of cases) expect(appsScript.quote(verses)).toBe(quoted);

    const verses = SABBATH_ENCOURAGEMENT_PAGES.flatMap(({ paragraphs }) => paragraphs)
      .map(({ english }) => english)
      .filter((english) => english.endsWith(', BSB)'));
    expect(verses.length).toBeGreaterThan(70);
    const marks = (text: string, mark: string) => text.split(mark).length;
    expect(verses.filter((text) => marks(text, '“') !== marks(text, '”'))).toEqual([]);
  });

  it('serves an English PDF built from the same text', () => {
    // Out of date: run scripts/build-sabbath-encouragement-pdf.cjs.
    const { englishHash, sha256 } = require('../scripts/build-sabbath-encouragement-pdf.cjs');
    const built = JSON.parse(
      readFileSync(join(process.cwd(), 'scripts/data/sabbath-encouragement-pdf.json'), 'utf8'),
    ) as { english: string; pdf: string };
    expect(built.english).toBe(englishHash(SABBATH_ENCOURAGEMENT_PAGES));
    expect(built.pdf).toBe(
      sha256(readFileSync(join(process.cwd(), 'public/library/sabbath_encouragement_english.pdf'))),
    );
  });

  it('picks the same reading for each Sabbath as the printed bulletin', () => {
    for (let week = -60; week <= 160; week += 1) {
      const sabbath = addSabbathWeeks('2026-08-22', week);
      expect(getSabbathEncouragementPageNumber(sabbath)).toBe(appsScript.pageNumber(sabbath));
    }
    expect(getSabbathEncouragementPageNumber('2026-08-22')).toBe(20);
    expect(getSabbathEncouragementPageNumber('2027-08-21')).toBe(20);
  });

  it('gives Thursday’s fellowship the coming Sabbath’s reading', () => {
    // Thursday, Friday and the Sabbath itself: that Sabbath. Sunday: the next.
    expect(getComingSabbathDateKey(new Date(2026, 11, 24, 19, 30))).toBe('2026-12-26');
    expect(getComingSabbathDateKey(new Date(2026, 11, 25, 23, 59))).toBe('2026-12-26');
    expect(getComingSabbathDateKey(new Date(2026, 11, 26, 9, 0))).toBe('2026-12-26');
    expect(getComingSabbathDateKey(new Date(2026, 11, 27, 0, 1))).toBe('2027-01-02');
  });

  it('finds the next Sabbath a reading is read on, for the list of all readings', () => {
    const from = '2026-12-26';
    const fromPage = getSabbathEncouragementPageNumber(from);
    expect(getSabbathDateKeyForPage(fromPage, from)).toBe(from);
    for (let page = 1; page <= SABBATH_ENCOURAGEMENT_PAGE_COUNT; page += 1) {
      const date = getSabbathDateKeyForPage(page, from);
      expect(getSabbathEncouragementPageNumber(date)).toBe(page);
      expect(date >= from && date < addSabbathWeeks(from, SABBATH_ENCOURAGEMENT_PAGE_COUNT)).toBe(true);
    }
  });

  it('titles a reading in the reader’s language and starts Chinese readers in Chinese', () => {
    const page = getSabbathEncouragementPage(21);
    expect(getSabbathEncouragementTitle(page, 'zh-cn')).toBe('二十一、当谨守安息日的边缘');
    expect(getSabbathEncouragementTitle(page, 'zh')).toBe('二十一、當謹守安息日的邊緣');
    expect(getSabbathEncouragementTitle(page, 'en')).toMatch(/^21\. /);
    expect(getSabbathEncouragementTitle(page, 'es')).toBe(getSabbathEncouragementTitle(page, 'en'));
    expect(getSabbathEncouragementTitle(getSabbathEncouragementPage(1), 'zh-cn')).toBe('一、安息日的设立');
    expect(getDefaultSabbathEncouragementView('zh')).toBe('chinese');
    expect(getDefaultSabbathEncouragementView('zh-cn')).toBe('chinese');
    expect(getDefaultSabbathEncouragementView('en')).toBe('english');
    expect(getDefaultSabbathEncouragementView('es')).toBe('english');
  });
});

jest.mock('@/constants/ExternalLinks', () => ({
  ...jest.requireActual('@/constants/ExternalLinks'),
  openURL: jest.fn(),
}));

let mockParams: Record<string, string> = {};
let mockScreenOptions: any = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  Stack: {
    Screen: ({ options }: { options: unknown }) => {
      mockScreenOptions = options;
      return null;
    },
  },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);

describe('the Sabbath Encouragement reader', () => {
  const page20 = getSabbathEncouragementPage(20);

  const renderReader = (language: 'en' | 'zh' | 'zh-cn' | 'es', date = '2026-08-22') => {
    mockParams = { date };
    return renderWithPreferences(createElement(SabbathEncouragementScreen), { language, theme: customLightTheme });
  };

  it('shows the Sabbath’s reading in the reader’s language, and the other on request', async () => {
    const view = await renderReader('zh');
    expect(view.getByText('二十、安息日時間的起止')).toBeTruthy();
    expect(view.getByText(page20.paragraphs[1].traditional)).toBeTruthy();
    expect(view.queryByText(page20.paragraphs[1].english)).toBeNull();
    await act(async () => fireEvent.press(view.getByText('中英對照')));
    expect(view.getByText(page20.paragraphs[1].traditional)).toBeTruthy();
    expect(view.getByText(page20.paragraphs[0].english)).toBeTruthy();
    expect(view.getByText(/懷愛倫的話取自她的英文原著/)).toBeTruthy();
  });

  it('starts English readers in English, and steps a week at a time', async () => {
    const view = await renderReader('en');
    expect(view.getByText(/Reading 20 of 52/)).toBeTruthy();
    expect(view.getByText(page20.paragraphs[0].english)).toBeTruthy();
    await act(async () => fireEvent.press(view.getByLabelText('Next reading')));
    expect(view.getByText('This week')).toBeTruthy();
    expect(view.queryByText('Next')).toBeNull();
    expect(view.getByText(/Reading 21 of 52/)).toBeTruthy();
    expect(view.getByText(getSabbathEncouragementPage(21).paragraphs[0].english)).toBeTruthy();
  });

  it('opens the list of all readings from the reading’s number, and goes to the one picked', async () => {
    const view = await renderReader('en');
    await act(async () => fireEvent.press(view.getByLabelText('Reading 20 of 52. All readings')));
    const first = getSabbathEncouragementTitle(getSabbathEncouragementPage(1), 'en');
    await act(async () => fireEvent.press(view.getByText(first)));
    expect(view.getByText(/Reading 1 of 52/)).toBeTruthy();
    expect(view.getByText(getSabbathEncouragementPage(1).paragraphs[1].english)).toBeTruthy();
  });

  it.each([
    ['en', 'Original Chinese PDF', 'English PDF'],
    ['zh', '原版中文 PDF', '英文版 PDF'],
    ['zh-cn', '原版中文 PDF', '英文版 PDF'],
    ['es', 'PDF original en chino', 'PDF en inglés'],
  ] as const)('links the Chinese and the English PDF, both served from public/ (%s)', async (language, chinese, english) => {
    const view = await renderReader(language);
    for (const [label, file] of [
      [chinese, 'library/sabbath_encouragement.pdf'],
      [english, 'library/sabbath_encouragement_english.pdf'],
    ]) {
      await act(async () => fireEvent.press(view.getByText(label)));
      expect(openURL).toHaveBeenLastCalledWith(`https://app.nyccsda.org/${file}`);
      expect(existsSync(join(process.cwd(), 'public', file))).toBe(true);
    }
  });

  it('hides the text to memorize, and a tap shows or hides each paragraph again', async () => {
    const view = await renderReader('zh-cn');
    const paragraph = page20.paragraphs[1].simplified;
    const count = page20.paragraphs.length - 1;
    // Each paragraph hides and shows with a tap, both ways.
    await act(async () => fireEvent.press(view.getByText(paragraph)));
    expect(view.queryByText(paragraph)).toBeNull();
    expect(mockScreenOptions.headerSearchButton.label).toBe('全部显示');
    const box = view.getByLabelText('点一下显示');
    expect(box.props.accessibilityState).toMatchObject({ expanded: false });
    await act(async () => fireEvent.press(box));
    expect(view.getByText(paragraph)).toBeTruthy();
    expect(view.queryByText('点一下显示')).toBeNull();
    // The header's Hide all, then one shown and hidden again, then Show all.
    expect(mockScreenOptions.headerSearchButton).toMatchObject({ label: '全部隐藏', icon: 'eye-off-outline' });
    await act(async () => mockScreenOptions.headerSearchButton.onPress());
    expect(view.getAllByText('点一下显示')).toHaveLength(count);
    await act(async () => fireEvent.press(view.getAllByText('点一下显示')[0]));
    expect(view.getByText(paragraph)).toBeTruthy();
    expect(view.getAllByText('点一下显示')).toHaveLength(count - 1);
    await act(async () => fireEvent.press(view.getByText(paragraph)));
    expect(view.getAllByText('点一下显示')).toHaveLength(count);
    await act(async () => mockScreenOptions.headerSearchButton.onPress());
    expect(view.queryByText('点一下显示')).toBeNull();
    expect(view.getByText(/隐藏文字，方便背诵/)).toBeTruthy();
  });
});
