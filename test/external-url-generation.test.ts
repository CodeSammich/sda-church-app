import { CUV_ADVENTIST_AUDIO_URLS } from '@/constants/CuvAdventistAudioManifest';
import { RV1909_ADVENTIST_AUDIO_URLS } from '@/constants/Rv1909AdventistAudioManifest';
import {
  getAppAndSystemLine,
  getBibleRequestEmailUrl,
  getBabiesSabbathSchoolUrl,
  getCurrentSabbathSchoolUrl,
  getMissionSpotlightSabbath,
  getMissionSpotlightUrl,
  getSupportEmailUrl,
} from '@/constants/ExternalLinks';
import { getAudioPowerCuvChapterLinks, getRv1909ChapterLinks } from '@/services/BibleAudioSources';
import { getEnglishHymnUrl, getSortedHymns } from '@/features/hymnal/EnglishHymnal';
import {
  getChinese505HymnUrl,
  getSortedChinese505Hymns,
} from '@/features/hymnal/Chinese505Hymnal';
import {
  getChinese506HymnUrl,
  getSortedChinese506Hymns,
} from '@/features/hymnal/Chinese506Hymnal';
import {
  getChinese707HymnUrl,
  getSortedChinese707Hymns,
  type Chinese707Version,
} from '@/features/hymnal/Chinese707Hymnal';
import { EGW_BOOKS } from '@/features/library/EgwBookCatalog';

const CUV_BOOKS = [
  ['GEN', 50], ['EXO', 40], ['LEV', 27], ['NUM', 36], ['DEU', 34],
  ['JOS', 24], ['JDG', 21], ['RUT', 4], ['1SA', 31], ['2SA', 24],
  ['1KI', 22], ['2KI', 25], ['1CH', 29], ['2CH', 36], ['EZR', 10],
  ['NEH', 13], ['EST', 10], ['JOB', 42], ['PSA', 150], ['PRO', 31],
  ['ECC', 12], ['SNG', 8], ['ISA', 66], ['JER', 52], ['LAM', 5],
  ['EZK', 48], ['DAN', 12], ['HOS', 14], ['JOL', 3], ['AMO', 9],
  ['OBA', 1], ['JON', 4], ['MIC', 7], ['NAM', 3], ['HAB', 3],
  ['ZEP', 3], ['HAG', 2], ['ZEC', 14], ['MAL', 4], ['MAT', 28],
  ['MRK', 16], ['LUK', 24], ['JHN', 21], ['ACT', 28], ['ROM', 16],
  ['1CO', 16], ['2CO', 13], ['GAL', 6], ['EPH', 6], ['PHP', 4],
  ['COL', 4], ['1TH', 5], ['2TH', 3], ['1TI', 6], ['2TI', 4],
  ['TIT', 3], ['PHM', 1], ['HEB', 13], ['JAS', 5], ['1PE', 5],
  ['2PE', 3], ['1JN', 5], ['2JN', 1], ['3JN', 1], ['JUD', 1],
  ['REV', 22],
] as const;

const urls = (links: ReturnType<typeof getAudioPowerCuvChapterLinks>) =>
  ([] as string[]).concat(Object.values(links)[0]);

const assertHttpsUrls = (values: string[], expectedHost: string) => {
  expect(new Set(values).size).toBe(values.length);
  for (const value of values) {
    const url = new URL(value);
    expect(url.protocol).toBe('https:');
    expect(url.hostname).toBe(expectedHost);
    expect(value).not.toMatch(/placeholder|undefined|null/i);
  }
};

describe('Bible translation requests', () => {
  it('emails the technology team with an English subject and a prompt in the reader\'s language', () => {
    const url = getBibleRequestEmailUrl('您希望 App 加入哪個聖經譯本或語言？\n\n');
    expect(url.startsWith('mailto:technology@nyccsda.org?subject=%5BNYCCSDA%20App%5D%20Bible%20translation%20request&body=')).toBe(true);
    const params = new URLSearchParams(url.slice(url.indexOf('?') + 1));
    expect(params.get('subject')).toBe('[NYCCSDA App] Bible translation request');
    expect(params.get('body')).toBe('您希望 App 加入哪個聖經譯本或語言？\n\n');
  });
});

describe('Help & Feedback emails (#541)', () => {
  it('emails the technology team with an English subject, a prompt in the reader\'s language, and the app version', () => {
    const url = getSupportEmailUrl('請告訴我們遇到了什麼問題：', getAppAndSystemLine('1.4.0', 'ios', '18.2'));
    expect(url.startsWith('mailto:technology@nyccsda.org?subject=%5BNYCCSDA%20App%5D%20Help%20or%20feature%20request&body=')).toBe(true);
    const params = new URLSearchParams(url.slice(url.indexOf('?') + 1));
    // The same prefix on every email the app drafts, to spot, filter, and label them.
    expect(params.get('subject')).toBe('[NYCCSDA App] Help or feature request');
    expect(params.get('body')).toBe('請告訴我們遇到了什麼問題：\n\n\n\nApp 1.4.0 · iOS 18.2');
  });

  it('names the phone system, and the API level on Android', () => {
    expect(getAppAndSystemLine('1.4.0', 'android', 36)).toBe('App 1.4.0 · Android, API level 36');
    expect(getAppAndSystemLine('1.4.0', 'web', '')).toBe('App 1.4.0 · web app');
  });
});

describe('generated external dependency URLs', () => {
  it('opens Babies resources in the selected app language', () => {
    expect(getBabiesSabbathSchoolUrl('en')).toBe(
      'https://babies.aliveinjesus.info/resources',
    );
    expect(getBabiesSabbathSchoolUrl('zh')).toBe(
      'https://babies.aliveinjesus.info/zh/resources',
    );
    expect(getBabiesSabbathSchoolUrl('zh-cn')).toBe(
      'https://babies.aliveinjesus.info/zh/resources',
    );
    expect(getBabiesSabbathSchoolUrl('es')).toBe(
      'https://babies.aliveinjesus.info/es/resources',
    );
  });

  it('moves to next year’s first quarter in the last days of December', () => {
    // The 2027 first quarter starts on Sabbath, December 26, 2026.
    expect(getCurrentSabbathSchoolUrl('en', new Date(2026, 11, 28))).toBe(
      'https://sabbath-school.adventech.io/en/2027-01/01',
    );
    expect(getCurrentSabbathSchoolUrl('en', new Date(2026, 11, 25))).toBe(
      'https://sabbath-school.adventech.io/en/2026-04/13',
    );
  });

  it('names the Sabbath ending the week, Sabbath itself included', () => {
    for (const day of [22, 23, 25, 27, 28]) {
      expect(getMissionSpotlightSabbath(new Date(2026, 10, day, 15)).toDateString()).toBe(
        new Date(2026, 10, 28).toDateString(),
      );
    }
  });

  it('links directly to the lesson containing the requested Sabbath School week', () => {
    expect(getCurrentSabbathSchoolUrl('en', new Date(2026, 7, 23))).toBe(
      'https://sabbath-school.adventech.io/en/2026-03/09',
    );
    expect(getCurrentSabbathSchoolUrl('zh-cn', new Date(2026, 7, 23))).toBe(
      'https://sabbath-school.adventech.io/zh/2026-03/09',
    );
    expect(getCurrentSabbathSchoolUrl('en', new Date(2026, 8, 26))).toBe(
      'https://sabbath-school.adventech.io/en/2026-04/01',
    );
  });

  it('opens the Mission Spotlight page in Spanish for Spanish, and in English otherwise (#508)', () => {
    const english =
      'https://adventistmission.org/mission-plus/mission-promotion/for-sabbath-school/mission-spotlight';
    expect(getMissionSpotlightUrl('en')).toBe(english);
    expect(getMissionSpotlightUrl('zh')).toBe(english);
    expect(getMissionSpotlightUrl('zh-cn')).toBe(english);
    expect(getMissionSpotlightUrl('es')).toBe(`${english}/mission-spotlight-spanish`);
  });

  it("names this week's Sabbath for the mission video: today on a Sabbath, otherwise the next", () => {
    const sabbath = (date: Date) => getMissionSpotlightSabbath(date).toDateString();
    // Adventist Mission dated 2026 Q4's stories October 3, 10, 17, and so on.
    expect(sabbath(new Date(2026, 9, 3, 9, 30))).toBe(new Date(2026, 9, 3).toDateString());
    expect(sabbath(new Date(2026, 9, 3, 23, 59))).toBe(new Date(2026, 9, 3).toDateString());
    expect(sabbath(new Date(2026, 9, 4, 0, 1))).toBe(new Date(2026, 9, 10).toDateString());
    // November 1, 2026 is the Sunday clocks fall back in New York.
    expect(sabbath(new Date(2026, 10, 1, 1, 30))).toBe(new Date(2026, 10, 7).toDateString());
    expect(sabbath(new Date(2026, 10, 6, 20))).toBe(new Date(2026, 10, 7).toDateString());
    // Across a month, a quarter, and a year.
    expect(sabbath(new Date(2026, 8, 29))).toBe(new Date(2026, 9, 3).toDateString());
    expect(sabbath(new Date(2026, 11, 28))).toBe(new Date(2027, 0, 2).toDateString());
  });

  it('generates all 1,189 CUV chapters with four ordered, valid origins', () => {
    const chapters = CUV_BOOKS.flatMap(([book, count]) =>
      Array.from({ length: count }, (_, index) =>
        urls(getAudioPowerCuvChapterLinks(book, index + 1)),
      ),
    );

    expect(chapters).toHaveLength(1189);
    for (const chapter of chapters) {
      expect(chapter).toHaveLength(4);
      expect(chapter.map((value) => new URL(value).hostname)).toEqual([
        'audio.bible.helloao.org',
        'assets.adventistconnect.org',
        'archive.org',
        'theaudiopower.com',
      ]);
      expect(chapter.join(' ')).not.toMatch(/placeholder|undefined|null/i);
    }

    const allUrls = chapters.flat();
    expect(new Set(allUrls).size).toBe(1189 * 4);
    expect(Object.keys(CUV_ADVENTIST_AUDIO_URLS)).toHaveLength(1189);
  });

  it("generates all 1,189 RV1909 chapters with HelloAO's copy, then the church's (#770)", () => {
    const chapters = CUV_BOOKS.flatMap(([book, count]) =>
      Array.from({ length: count }, (_, index) => ({
        book,
        chapter: index + 1,
        urls: urls(getRv1909ChapterLinks(book, index + 1)),
      })),
    );

    expect(chapters).toHaveLength(1189);
    for (const { book, chapter, urls: links } of chapters) {
      expect(links).toEqual([
        `https://audio.bible.helloao.org/api/spa_r09/${book}/${chapter}/audio/wordproject.mp3`,
        expect.stringMatching(/^https:\/\/assets\.adventistconnect\.org\/newyork2\/.+\/RV1909_B\d\dC\d{3}\.mp3$/),
      ]);
    }
    expect(new Set(chapters.flatMap(({ urls: links }) => links)).size).toBe(1189 * 2);
    expect(Object.keys(RV1909_ADVENTIST_AUDIO_URLS)).toHaveLength(1189);
  });

  it('generates every English hymnal page URL', () => {
    const hymns = getSortedHymns();
    expect(hymns.map(({ number }) => number)).toEqual(
      Array.from({ length: 695 }, (_, index) => index + 1),
    );
    assertHttpsUrls(
      hymns.map(({ number }) => getEnglishHymnUrl(number)),
      'hymnsforworship.org',
    );
  });

  it('generates every Chinese hymnal page URL from its published page ID', () => {
    // Six 505 hymns have no page online and open the directory (#606).
    const urls505 = getSortedChinese505Hymns()
      .filter(({ pageId }) => pageId)
      .map(({ number }) => getChinese505HymnUrl(number));
    const urls506 = getSortedChinese506Hymns().map(({ number }) =>
      getChinese506HymnUrl(number),
    );
    const urls707 = ([1, 2, 3] as Chinese707Version[]).flatMap((version) =>
      getSortedChinese707Hymns(version).map(({ number }) =>
        getChinese707HymnUrl(version, number),
      ),
    );

    assertHttpsUrls([...urls505, ...urls506, ...urls707], 'm.zgaxr.com');
    expect(urls505).toHaveLength(499);
    expect(urls506).toHaveLength(506);
    expect(urls707).toHaveLength(2137);
  });

  it('generates every curated EGW edition URL on its reader', () => {
    const editions = EGW_BOOKS.flatMap((work) => work.editions);

    expect(editions).toHaveLength(33);
    expect(editions.filter(({ language }) => language === 'en')).toHaveLength(11);
    expect(editions.filter(({ language }) => language === 'zh')).toHaveLength(11);
    expect(editions.filter(({ language }) => language === 'es')).toHaveLength(11);
    assertHttpsUrls(
      editions.filter(({ language }) => language !== 'zh').map(({ url }) => url),
      'text.egwwritings.org',
    );
    // The Chinese editions open in the Chinese Union Mission's reader (#554).
    assertHttpsUrls(
      editions.filter(({ language }) => language === 'zh').map(({ url }) => url),
      'read.sdabible.org',
    );
  });
});
