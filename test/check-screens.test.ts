import { describeChineseMissionSpotlight } from '@/features/sabbath-school/ChineseMissionSpotlight';

const {
  checkAdvance,
  checkPopupWidth,
  checkShot,
  fromStrip,
  planChecks,
  REGIONS,
} = require('../scripts/check-screens.cjs');
const { loadConfig } = require('../scripts/capture-ios-screens.cjs');
const samples = require('./screens/ocr-samples.json');

type Line = { text: string; box: number[] };

const shots = planChecks(loadConfig());
const shot = (name: string) => shots.find((candidate: { name: string }) => candidate.name === name);
const line = (text: string, y: number): Line => ({ text, box: [0.1, y, 0.3, 0.02] });
// A group's title in the book list, in a panel at the end of its books (#866).
const bookGroupTitle = (text: string, y: number): Line => ({ text, box: [0.65, y, 0.25, 0.02] });

describe('key-screen text checks on real screenshots', () => {
  it('passes a good Bible screen', () => {
    expect(checkShot(shot('bible-dual-default'), samples.clean['bible-dual-default'])).toEqual([]);
  });

  it('passes a good Home screen', () => {
    expect(checkShot(shot('home-default'), samples.clean['home-default'])).toEqual([]);
  });

  it('passes the Bible while reading, with no tab bar and its verse numbers intact', () => {
    expect(checkShot(shot('bible-scrolled-default'), samples.clean['bible-scrolled-default'])).toEqual([]);
  });

  it('ignores text Vision garbles elsewhere on a good screen', () => {
    // Small print in a book cover image, and a superscript footnote number.
    const text = (sample: string) => (samples.clean[sample] as Line[]).map((each) => each.text);
    expect(text('library-zh')).toEqual(expect.arrayContaining(['ANDKPW MUKKA', 'Andrew Murray']));
    expect(text('bible-scrolled-default')).toContain('eternal life4.');
    expect(checkShot(shot('library-zh'), samples.clean['library-zh'])).toEqual([]);
    expect(checkShot(shot('bible-scrolled-default'), samples.clean['bible-scrolled-default'])).toEqual([]);
  });

  it('catches a screen covered by the "Open in" prompt', () => {
    const problems = checkShot(shot('bible-dual-default'), samples.openPrompt['bible-dual-default']);
    expect(problems).toContain('shows "Open in"');
    // Home behind the prompt says "Read Verse", but not in the chapter controls.
    expect(problems).toContain("the verse button doesn't show \"Verse\"");
  });
});

describe('popup shots (#372)', () => {
  // The verse samples are from before #870, with wide Save, Share Verse and
  // Hymns buttons at the foot, which Save and Share as icons in the title row
  // and the hymns as a section replaced: here without those buttons' lines.
  const oldButton = /^(\S )?(Save|Share Verse|Hymns)$/;
  const verseBefore870 = samples.clean['bible-verse-popup-default'] as Line[];
  const verse = verseBefore870.filter(({ text }) => !oldButton.test(text));
  const footnote = (samples.clean['bible-verse-footnote-default'] as Line[]).filter(({ text }) => !oldButton.test(text));
  const textSize = samples.clean['text-size-xl'] as Line[];

  it("don't need the tab bar or the verse button, which the popup covers or dims", () => {
    expect(checkShot(shot('bible-verse-popup-default'), verse)).toEqual([]);
    expect(checkShot(shot('bible-verse-footnote-default'), footnote)).toEqual([]);
    expect(checkShot(shot('text-size-xl'), textSize)).toEqual([]);
  });

  it('catch the audio settings back in the middle of the screen, since it is a bottom sheet (#867)', () => {
    // What Vision read on the 1.3.2 release PR, where the popup sat at the
    // bottom, its title 47% of the way down, and the Listen offline row
    // added since (#556): a bottom sheet's place again since #867.
    const atBottom = [
      ...(samples.bottomSheet['bible-audio-settings-zh'] as Line[]),
      line('離線收聽', 0.9),
      line('離線聖經音訊', 0.94),
    ];
    expect(checkShot(shot('bible-audio-settings-zh'), atBottom)).toEqual([]);
    // Centred, as from 1.3.2 to #867: everything about 20% higher.
    const centred = atBottom.map(({ text, box }) => ({ text, box: [box[0], box[1] - 0.2, box[2], box[3]] }));
    expect(checkShot(shot('bible-audio-settings-zh'), centred)).toEqual([
      '/^有聲書設定$/ is 27% of the way down, not at least 40%',
    ]);
  });

  it("catch the verse's footnote back below its Greek (#745)", () => {
    const popup = (footnoteTop: number) => [
      line('1 Corinthians 15:5', 0.24),
      line('Footnote 1', footnoteTop),
      line('That is, Peter', footnoteTop + 0.03),
      line('Koine Greek (Original)', 0.45),
      line('Source: Statistical Restoration Greek New Testament. Edited by', 0.55),
      line('Licensed CC BY 4.0.', 0.6),
    ];
    expect(checkShot(shot('bible-verse-footnote-default'), popup(0.36))).toEqual([]);
    expect(checkShot(shot('bible-verse-footnote-default'), popup(0.64))).toEqual([
      '/^Footnote/ is not above /\\bKoine Greek \\(Original\\)/',
    ]);
    // So does the footnote's text (#861's run 46129151454).
    expect(checkShot(shot('bible-verse-footnote-default'), popup(0.36).filter(({ text }) => text !== 'That is, Peter'))).toEqual([
      'no line matches /^That is, Peter\\b/',
    ]);
    // The Greek itself has to show too.
    expect(checkShot(shot('bible-verse-footnote-default'), popup(0.36).filter(({ text }) => !text.startsWith('Koine')))).toEqual([
      'no line matches /\\bKoine Greek \\(Original\\)/',
    ]);
    // What's last in the sheet must stay above its foot: on run 46218968407
    // the iPhone's content was taller than the sheet (#876). Since #870
    // that's the Greek's credit.
    expect(
      checkShot(
        shot('bible-verse-footnote-default'),
        popup(0.36).map((each) => (each.text.startsWith('Source: ') ? line(each.text, 0.959) : each)),
      ),
    ).toEqual(['/^Source: Statistical Restoration\\b/ is 96% of the way down, not at most 94%']);
  });

  it("catch the verse sheet's wide buttons coming back (#870)", () => {
    expect(checkShot(shot('bible-verse-popup-default'), verseBefore870)).toEqual([
      '"Share Verse" matches /\\b(Share Verse|Compartir Vers[ií]culo)$/, which must not show',
      '"$ Hymns" matches /^(\\S ?)?(Hymns?|Himnos?)$/, which must not show',
      '"* Save" matches /^(\\S ?)?(Save|Guardar)$/, which must not show',
    ]);
    // On the iPad, Vision read the clef as part of the word (run 46204108412).
    expect(checkShot(shot('bible-verse-popup-default'), [...verse, line('§Hymns', 0.71)])).toEqual([
      '"§Hymns" matches /^(\\S ?)?(Hymns?|Himnos?)$/, which must not show',
    ]);
  });

  it("check the verse sheet's whole title, beside its icons, and the Greek's credit on the iPhone (#870)", () => {
    // What Vision read on release PR #861's run 46204108412, without the
    // buttons that were cut off at the half-height sheet's foot, below the credit.
    const iphone = shot('bible-verse-footnote-default');
    const read = [
      line('1 Corinthians 15:5', 0.554),
      line("and that He appeared to Cephas'and then to the", 0.616),
      line('Footnote 1', 0.702),
      line('That is, Peter', 0.725),
      line('Koine Greek (Original)', 0.783),
      line('Source: Statistical Restoration Greek New Testament. Edited by Alan', 0.849),
      line('Bunning for the Center for New Testament Restoration. Licensed CC BY', 0.865),
      line('4.0.', 0.881),
    ];
    expect(checkShot(iphone, read)).toEqual([]);
    // The share icon read as part of the title's line.
    expect(checkShot(iphone, [line('1 Corinthians 15:5 <', 0.554), ...read.slice(1)])).toEqual([]);
    // A title cut short by the icons, and a credit below the fold.
    expect(checkShot(iphone, [line('1 Corinthians', 0.554), ...read.slice(1)])).toEqual([
      'no line matches /\\b1 ?Corinthians 15:5\\b/',
    ]);
    expect(checkShot(iphone, read.slice(0, 5))).toEqual(['no line matches /^Source: Statistical Restoration\\b/']);
  });

  it("check the verse sheet's title on Android, whose reader drops spaces, on one line or two (#870)", () => {
    const android = planChecks(loadConfig(), 'android').find(
      (candidate: { name: string }) => candidate.name === 'bible-verse-footnote-default',
    );
    const rest = [line('Footnote1', 0.712), line('That is, Peter', 0.737), line('Koine Greek (Original)', 0.807)];
    expect(checkShot(android, [line('1Corinthians 15:5', 0.541), ...rest])).toEqual([]);
    expect(checkShot(android, [line('1Corinthians15:5', 0.541), ...rest])).toEqual([]);
    expect(checkShot(android, [line('1Corinthians', 0.53), line('15:5', 0.56), ...rest])).toEqual([]);
    // The 1 alone on a line, and a second line cut off.
    expect(checkShot(android, [line('1', 0.53), line('Corinthians 15:5', 0.56), ...rest])).toEqual([
      'no line matches /^1 ?Corinthians/',
    ]);
    expect(checkShot(android, [line('1Corinthians', 0.53), ...rest])).toEqual(['no line matches /15:5\\b/']);
  });

  it('count words RapidOCR read without the space between them, on any screen (#935)', () => {
    const bulletin = planChecks(loadConfig(), 'android').find(
      (candidate: { name: string }) => candidate.name === 'bulletin-default',
    );
    // What it read on release PR #999's first run with the word-by-word screens.
    const read = ['WeeklyBulletin', 'This Week', 'Next Week', 'Updated 8:09 PM', 'Thanksgiving Sabbath: fellowship'].map(
      (text, index) => line(text, 0.19 + index * 0.08),
    );
    const rules = (lines: unknown[]) => checkShot(bulletin, lines).filter((problem: string) => problem.includes('/'));
    expect(rules(read)).toEqual([]);
    expect(rules(read.slice(1))).toEqual(['no line matches /^Weekly Bulletin$/']);
    // A line that must not show still can't, with its space or without.
    for (const withheld of ['Mary C.', 'MaryC.']) {
      expect(rules([...read, line(withheld, 0.7)])).toEqual([`"${withheld}" matches /^Mary C\\.$/, which must not show`]);
    }
  });

  it("don't take the iPad's book pill for the verse sheet's title, and find its hymns' heading by its clef (#870)", () => {
    const ipad = (name: string) => planChecks(loadConfig(), 'ipad').find((candidate: { name: string }) => candidate.name === name);
    // The page shows around the form sheet (run 46204108412).
    const footnoteRead = [
      line('Footnote 1', 0.376),
      line('9 Forlai That is, Peter', 0.409),
      line('Koine Greek (Original)', 0.475),
      line('Source: Statistical Restoration Greek New Testament. Edited by Alan', 0.56),
      line('CC BY 4.0.', 0.608),
      line('1 Corinthians v', 0.948),
    ];
    expect(checkShot(ipad('bible-verse-footnote-landscape'), [line('1 Corinthians 15:5', 0.203), ...footnoteRead])).toEqual([]);
    expect(checkShot(ipad('bible-verse-footnote-landscape'), footnoteRead)).toEqual([
      'no line matches /\\b1 ?Corinthians 15:5\\b/',
    ]);
    const popupRead = [
      line('Luke 2:14', 0.205),
      line('Source: Statistical Restoration Greek New Testament. Edited by Alan', 0.534),
      line('CC BY 4.0.', 0.591),
    ];
    const popup = ipad('bible-verse-popup-landscape');
    for (const heading of ['Hymns on this verse', '§Hymns on this verse', '18 And al § Hymns on this verse']) {
      expect(checkShot(popup, [...popupRead, line(heading, 0.65)])).toEqual([]);
    }
    expect(checkShot(popup, popupRead)).toEqual(['no line matches /Hymns on this verse/']);
  });

  it("read the verse sheet's Spanish title and Greek label, with or without its accent (#870)", () => {
    const spanish = shot('bible-verse-popup-es-default-text');
    const read = (title: string[], greek: string) => [
      ...title.map((text, index) => line(text, 0.55 + index * 0.03)),
      line('"Glory to God in the highest,', 0.64),
      line(greek, 0.75),
    ];
    for (const greek of ['Griego koiné (original)', 'Griego koine (original)']) {
      expect(checkShot(spanish, read(['Luke 2:14 (Lucas)'], greek))).toEqual([]);
      expect(checkShot(spanish, read(['Luke 2:14', '(Lucas)'], greek))).toEqual([]);
      // Vision read the X beside it as part of the title (run 46754774867).
      expect(checkShot(spanish, read(['× Luke 2:14 (Lucas)'], greek))).toEqual([]);
    }
    expect(checkShot(spanish, read(['Luke 2:14'], 'Griego koiné (original)'))).toEqual(['no line matches /\\(Lucas\\)/']);
    expect(checkShot(spanish, [...read(['Luke 2:14 (Lucas)'], 'Griego koiné (original)'), line('Compartir Versículo', 0.9)])).toEqual([
      '"Compartir Versículo" matches /\\b(Share Verse|Compartir Vers[ií]culo)$/, which must not show',
    ]);
  });

  it('catch a Close or Apply button coming back', () => {
    expect(checkShot(shot('bible-verse-popup-default'), [...verse, line('Close', 0.8)])).toEqual([
      '"Close" matches /^(Close|Cerrar)$/, which must not show',
    ]);
    expect(checkShot(shot('text-size-xl'), [...textSize, line('Apply', 0.9)])).toEqual([
      '"Apply" matches /^Apply$/, which must not show',
    ]);
  });
});

describe("the Bible's search results page (#544)", () => {
  // What the page shows for Moriah with Genesis 22 open: the results, over
  // the tab bar and the chapter controls.
  const results = [
    line('This chapter · 1 verse', 0.15),
    line('Genesis 22:2', 0.2),
    line('Whole Bible · 2 verses', 0.4),
    line('Genesis · 1', 0.45),
  ];

  it("doesn't need the tab bar or the verse button, which the page covers", () => {
    expect(checkShot(shot('bible-search-default'), results)).toEqual([]);
  });

  it('catches the chapter controls or tab bar showing through again', () => {
    expect(checkShot(shot('bible-search-default'), [...results, line('Verse', 0.86), line('Explore', 0.95)])).toEqual([
      '"Verse" matches /^Verse$/, which must not show',
      '"Explore" matches /^Explore$/, which must not show',
    ]);
  });
});

describe('the bugs fixed in 0.42.0', () => {
  const bible = samples.clean['bible-dual-default'] as Line[];

  it('catches a verse button cut off to "V"', () => {
    const cutOff = bible.map((each) => (each.text === 'Verse v' ? { ...each, text: 'V v' } : each));
    expect(checkShot(shot('bible-dual-default'), cutOff)).toEqual(["the verse button doesn't show \"Verse\""]);
  });

  it('catches a verse number split across two lines', () => {
    const split = (samples.clean['bible-scrolled-default'] as Line[]).map((each) =>
      each.text.startsWith('14 ') ? { ...each, text: each.text.replace('14 ', '1 ') } : each,
    );
    split.push(line('4 the wilderness, so the Son of Man', 0.12));
    expect(checkShot(shot('bible-scrolled-default'), split)).toEqual(['no line matches /^14\\b/']);
  });

  it('catches a screen in the wrong language', () => {
    const englishTabs = [line('Home', 0.944), line('Bible', 0.944), line('Explore', 0.944), line('You', 0.944)];
    // The Chinese Explore cards' own checks catch it too (#554).
    expect(checkShot(shot('explore-zh'), englishTabs)).toEqual([
      'tab labels missing: 首頁, 聖經, 探索',
      'no line matches /^精選書庫/',
      'no line matches /^安息日勉言/',
    ]);
  });

  it('catches the setup dialog and unfilled values', () => {
    const problems = checkShot(shot('home-default'), [
      ...(samples.clean['home-default'] as Line[]),
      line('Get Started', 0.8),
      line('Sabbath starts in undefined', 0.3),
    ]);
    expect(problems).toEqual(['shows "Get Started"', 'shows "undefined"']);
  });

  it("lets setup's own last step show Get Started, and nothing else it shouldn't (#669)", () => {
    const last = shot('setup-contrast-dark-default');
    expect(last.settings.setupDone).toBe(false);
    const lines = ['Which is easier to read in', 'High contrast', 'Standard', 'Get Started'].map((text, index) =>
      line(text, 0.2 + index * 0.1),
    );
    expect(checkShot(last, lines)).toEqual([]);
    expect(checkShot(last, [...lines, line('undefined', 0.9)])).toEqual(['shows "undefined"']);
  });
});

describe('closer look at a strip', () => {
  it('maps a line read from a strip back onto the screenshot', () => {
    const fromCloserLook = fromStrip({ text: 'Explore', box: [0.58, 0.5, 0.2, 0.2] }, REGIONS.tabs);
    expect(fromCloserLook.box[1]).toBeCloseTo(0.945, 3);
    expect(fromCloserLook.box[3]).toBeCloseTo(0.018, 3);
  });

  it('doesn’t require one-character labels, which Vision often misses', () => {
    // The first pass missed 您 here; the other three labels still show Chinese.
    const lines = samples.clean['library-zh'] as Line[];
    expect(checkShot(shot('library-zh'), lines)).toEqual([]);
    expect(
      checkShot(shot('bible-pinyin-zh'), [line('約翰福音', 0.86), line('首頁', 0.944), line('聖經', 0.944), line('探索', 0.944)]),
    ).toEqual([]);
  });
});

describe('screen rules', () => {
  it('uses each screen’s own rules, even when names share a start', () => {
    // "bible-dual-default" starts with "bible-", but belongs to bible-dual.
    expect(shot('bible-scrolled-default').tabs).toBe(false);
    expect(shot('bible-scrolled-default').mustShowLines).toEqual(['^14\\b', '^15\\b', '^16\\b', '^John\\b']);
    expect(shot('explore-default').mustShowLines).toBeUndefined();
    expect(shot('bible-default').tabs).toBeUndefined();
  });

  it('checks the spoken language on the CUV audio button', () => {
    // The dock's book pill reads 詩篇 too.
    const tabs = [line('首頁', 0.944), line('聖經', 0.944), line('探索', 0.944), line('詩篇', 0.86)];
    expect(checkShot(shot('bible-cuv-cantonese-zh'), [...tabs, line('粵語', 0.88)])).toEqual([]);
    expect(checkShot(shot('bible-cuv-cantonese-zh'), [...tabs, line('國語', 0.88)])).toEqual(['no line matches /粵語/']);
    // Simplified characters for the Simplified edition.
    expect(checkShot(shot('bible-cuvs-zh-cn'), [line('首页', 0.944), line('圣经', 0.944), line('探索', 0.944), line('诗篇', 0.86), line('國語', 0.88)]))
      .toEqual(['no line matches /国语/']);
  });

  it("checks the Bible header's translation button: badges and names, cut short only with a back arrow (#376)", () => {
    // The real text of a good shot from before 1.7.0: "XA EN", "BSB +", "* CUV v"
    // (XA was the 文A icon, which 1.7.0 removed; nothing requires it now).
    const dual = samples.clean['bible-dual-default'] as Line[];
    expect(checkShot(shot('bible-dual-default'), dual)).toEqual([]);
    const withoutHeader = dual.filter((each) => each.box[1] > 0.12);
    expect(checkShot(shot('bible-dual-default'), withoutHeader)).toEqual([
      'no line matches /\\bEN\\b/',
      'no line matches /BSB/',
      'no line matches /[Cc]UV/',
    ]);
    // 1.7.0's header, with no icon.
    const badges = [...withoutHeader, line('EN BSB + * CUV v', 0.05)];
    expect(checkShot(shot('bible-dual-default'), badges)).toEqual([]);
    expect(checkShot(shot('bible-dual-dark'), badges)).toEqual([]);

    // With a back arrow, the iPhone has room for both names at every size.
    expect(checkShot(shot('bible-dual-back-default'), badges)).toEqual([]);
    expect(checkShot(shot('bible-dual-back-xl'), badges)).toEqual([]);
    // What the 0.43.0 preview showed: the names cut short.
    const namesCut = [...withoutHeader, line('EN B... +* C...', 0.05)];
    expect(checkShot(shot('bible-dual-back-default'), namesCut)).toEqual(['no line matches /BSB/', 'no line matches /[Cc]UV/']);
    expect(checkShot(shot('bible-dual-back-xl'), namesCut)).toEqual(['no line matches /BSB/', 'no line matches /[Cc]UV/']);
  });

  it("finds Your first visit's lines where Vision reads an icon before them, and only there", () => {
    // Run 46754774867's iPhone.
    const english = ['Your first visit', 'Where and when', 'Elmhurst Church', '[o Saturdays from 10:00 AM', 'Å Worship and sermon at 11:40 AM', '• Get Directions'];
    const chinese = ['首次到訪', '地點與時間', '艾姆赫斯特教會', '5 每週六上午10:00開始', 'A 崇拜聚會與證道：上午11:40'];
    const tabs = (labels: string[]) => labels.map((label) => line(label, 0.96));
    const read = (texts: string[]) => texts.map((text, index) => line(text, 0.09 + index * 0.06));
    const page = [...read(english), ...tabs(['Home', 'Bible', 'Explore', 'You'])];
    expect(checkShot(shot('first-visit-default'), page)).toEqual([]);
    expect(checkShot(shot('first-visit-zh-large'), [...read(chinese), ...tabs(['首頁', '聖經', '探索', '您'])])).toEqual([]);
    // Other words before one still fail.
    const other = page.map((each) => (each.text === '• Get Directions' ? line('Tap to Get Directions', 0.5) : each));
    expect(checkShot(shot('first-visit-default'), other)).toEqual(['no line matches /^(?:\\S{1,3} )?Get Directions$/']);
  });

  it('catches tab labels that wrap, or rise out of an overgrown tab bar, at about 4× text (#380)', () => {
    const tabs = (labels: string[], y: number) => labels.map((label) => line(label, y));
    expect(checkShot(shot('explore-xl-ios-large-text'), tabs(['Home', 'Bible', 'Explore', 'You'], 0.944))).toEqual([]);
    // "Explore" wrapped onto two lines, as on Android before #380.
    expect(
      checkShot(shot('explore-xl-ios-large-text'), [...tabs(['Home', 'Bible', 'Explor', 'You'], 0.93), line('e', 0.96)]),
    ).toEqual(['tab labels missing: Explore']);
    // An overgrown tab bar: the labels sit above the tab bar's area.
    expect(checkShot(shot('explore-es-xl-ios-large-text'), tabs(['Inicio', 'Biblia', 'Explorar', 'Tú'], 0.86))).toEqual([
      // Tú is too short to require: OCR misses it alone under its icon.
      'tab labels missing: Inicio, Biblia, Explorar',
    ]);
  });

  it("catches the previous Bible's book names after a link opens the CUV (#373)", () => {
    // The book list, which names the CUV's books with the app's English in
    // parentheses since #723; the pill names the book in English whichever
    // names are loaded. Since #867 it's a sheet that opens with the current
    // book, Psalms, in the middle, with its group's title beside it (#866).
    const after = planChecks(loadConfig(), 'android').find(
      (candidate: { name: string }) => candidate.name === 'bible-cuv-after-spanish-default',
    );
    const list = (names: string[]) => [line('Book', 0.55), ...names.map((name, index) => line(name, 0.6 + index * 0.05))];
    const history = bookGroupTitle('History', 0.6);
    const title = [history, bookGroupTitle('Poetry and', 0.7), bookGroupTitle('Wisdom', 0.73)];
    const cuv = ['以斯帖記 (Esther)', '約伯記 (Job)', '詩篇 (Psalms)', '箴言 (Proverbs)'];
    expect(checkShot(after, [...list(cuv), ...title])).toEqual([]);
    // RapidOCR may miss the Chinese.
    expect(checkShot(after, [...list(['(Esther)', '(Job)', '(Psalms)', '(Proverbs)']), ...title])).toEqual([]);
    // The Spanish names, kept after the link.
    expect(
      checkShot(after, [...list(['Ester (Esther)', 'Job (Job)', 'Salmos (Psalms)', 'Proverbios (Proverbs)']), ...title]),
    ).toEqual([
      '"Salmos (Psalms)" matches /Salmos/, which must not show',
      '"Proverbios (Proverbs)" matches /^Proverbios\\b/, which must not show',
      '"Ester (Esther)" matches /^Ester\\b/, which must not show',
    ]);
    // The list before #723, with no English.
    expect(checkShot(after, [...list(['以斯帖記', '約伯記', '詩篇', '箴言']), ...title])).toEqual([
      'no line matches /[(（]Job\\b/',
      'no line matches /[(（]Psalms\\b/',
      'no line matches /[(（]Proverbs\\b/',
    ]);
    // The title above its books, as it was before #866, and beside another group's.
    expect(checkShot(after, [...list([cuv[0], 'Poetry and Wisdom', ...cuv.slice(1)]), history])).toEqual([
      '/\\bWisdom\\b/ starts 10% of the way across, not at least 50%',
      '/[(（]Job\\b/ is not above /\\bWisdom\\b/',
      '/[(（]Psalms\\b/ is not above /\\bWisdom\\b/',
    ]);
    expect(checkShot(after, [...list(cuv), history, bookGroupTitle('Poetry and Wisdom', 0.6)])).toEqual([
      '/[(（]Job\\b/ is not above /\\bWisdom\\b/',
      '/[(（]Psalms\\b/ is not above /\\bWisdom\\b/',
    ]);
    // A long group's title that stays in the middle of its panel, out of sight.
    expect(checkShot(after, [...list(cuv), ...title.slice(1)])).toEqual(['no line matches /\\bHistory\\b/']);
    // What Vision read on the iPhone in run 46754774867: 約伯記 (Job) came out as
    // "#962j0k)", which is fine, but History's panel and title were missing.
    const iphone = shot('bible-cuv-after-spanish-default');
    const read = ['E*Ж*2 (Nehemiah)', 'W#TФGZ (Esther)', '#962j0k)', '## (Psalms) V', 'FXE (Proverbs)'];
    const iphoneList = [line('Book', 0.56), ...read.map((text, index) => line(text, 0.62 + index * 0.05))];
    const wisdom = bookGroupTitle('Wisdom', 0.83);
    expect(checkShot(iphone, [...iphoneList, wisdom, bookGroupTitle('History', 0.64)])).toEqual([]);
    expect(checkShot(iphone, [...iphoneList, wisdom])).toEqual(['no line matches /\\bHistory\\b/']);
    // Squeezed, while the sheet waited for its size (#888): everything else shows.
    const squeezed = [line('Bo', 0.54), line('ok', 0.57), ...list(cuv).slice(1), ...title];
    expect(checkShot(after, squeezed)).toEqual(['no line matches /^Book$/']);
  });

  it.each([
    ['ios', 'default'],
    ['ipad', 'landscape'],
  ])('catches the Bible lists opening away from the current choice on %s (#876)', (platform, variant) => {
    const find = (name: string) =>
      planChecks(loadConfig(), platform).find((candidate: { name: string }) => candidate.name === `${name}-${variant}`);
    const list = (names: string[]) => names.map((name, index) => line(name, 0.6 + index * 0.04));
    const books = find('bible-cuv-after-spanish');
    const titles = [bookGroupTitle('History', 0.6), bookGroupTitle('Poetry and Wisdom', 0.68)];
    expect(checkShot(books, [line('Book', 0.55), ...list(['(Esther)', '(Job)', '(Psalms)', '(Proverbs)']), ...titles])).toEqual([]);
    // The top of the list, as on #861's run 46129151454, with today's titles.
    const top = list(['Old Testament', '(Genesis)', '(Exodus)', '(Leviticus)', '(Numbers)', '(Joshua)']);
    expect(checkShot(books, [line('Book', 0.55), ...top, bookGroupTitle('Law', 0.72)])).toContain(
      'no line matches /[(（]Psalms\\b/',
    );
    const chapters = find('bible-chapter-picker');
    const chapterList = (first: number) =>
      list(['Chapter', ...Array.from({ length: 8 }, (_, index) => `(Chapter ${first + index})`)]);
    expect(checkShot(chapters, chapterList(19))).toEqual([]);
    // Stopped short at chapters 5 to 12, as on run 46218968407's iPhone.
    expect(checkShot(chapters, chapterList(5))).toEqual([
      'no line matches /[(（]Chapter 22[)）]$/',
      'no line matches /[(（]Chapter 23[)）]$/',
    ]);
  });

  it.each([
    ['ios', 'zh'],
    ['ipad', 'landscape-zh'],
    ['android', 'zh'],
  ])('checks the top of the Chinese book list, but not its vertical titles, on %s (#866)', (platform, variant) => {
    const list = planChecks(loadConfig(), platform).find(
      (candidate: { name: string }) => candidate.name === `bible-book-list-${variant}`,
    );
    const rows = (names: string[]) => names.map((name, index) => line(name, 0.6 + index * 0.05));
    // The check mark may be read too, and a vertical title as anything.
    expect(checkShot(list, [...rows(['舊約', '創世記 ✓', '出埃及記']), bookGroupTitle('摩', 0.65)])).toEqual([]);
    expect(checkShot(list, rows(['創世記', '出埃及記', '舊約']))).toEqual(['/^舊約$/ is not above /^創世記/']);
    // The list opened farther down.
    expect(checkShot(list, rows(['約伯記', '詩篇', '箴言']))).toEqual([
      'no line matches /^舊約$/',
      'no line matches /^出埃及記$/',
    ]);
  });

  it.each([
    ['ios', 'es-xl-ios-large-text'],
    ['android', 'es-xl-android-font-max'],
  ])("catches book list titles that don't move across the top at the largest text on %s (#866)", (platform, variant) => {
    const list = planChecks(loadConfig(), platform).find(
      (candidate: { name: string }) => candidate.name === `bible-book-list-${variant}`,
    );
    expect(checkShot(list, [line('Pentateuco', 0.65), line('Génesis ✓', 0.75)])).toEqual([]);
    // The text readers may drop an accent.
    expect(checkShot(list, [line('Pentateuco', 0.65), line('Genesis', 0.75)])).toEqual([]);
    // Beside its books, where the word breaks, as if nothing were measured.
    expect(
      checkShot(list, [line('Génesis', 0.65), bookGroupTitle('Pentat', 0.7), bookGroupTitle('euco', 0.75)]),
    ).toEqual(['no line matches /^Pentateuco$/']);
    expect(checkShot(list, [line('Génesis', 0.65), bookGroupTitle('Pentateuco', 0.75)])).toEqual([
      '/^Pentateuco$/ is not above /^G[ée]nesis\\b/',
    ]);
  });

  it('checks the linked hymn\'s 505 chip at 200% on the page scrolled to it, below the tab bar unscrolled (#810)', () => {
    // On release PR #861's run 46025141242, the title and the note under it
    // pushed the chip behind the tab bar, where Vision read its top as this.
    const tabs = ['Home', 'Bible', 'Explore', 'You'].map((label) => line(label, 0.956));
    const unscrolled = ['SDA', 'Hymnal', '12. Joyful,', 'Joyful, We', 'Adore Thee', 'The sheet music', 'T. nhina'];
    const hymnalXl = shot('hymnal-xl');
    expect(checkShot(hymnalXl, [...tabs, ...unscrolled.map((text, index) => line(text, 0.25 + index * 0.06))])).toEqual([]);
    const scrolled = shot('hymnal-scrolled-xl');
    expect(checkShot(scrolled, [...tabs, line('Adore Thee', 0.13), line('文A Chinese 505 · 16', 0.31)])).toEqual([]);
    // The chip cut short, or a list of every hymn.
    expect(checkShot(scrolled, [...tabs, line('Adore Thee', 0.13), line('文A Chinese 505 ·', 0.31)])).toEqual([
      'no line matches /\\b505\\W+16$/',
    ]);
    expect(checkShot(scrolled, [...tabs, line('文A Chinese 505 · 16', 0.31), line('13. New Songs of', 0.5)])).toEqual([
      '"13. New Songs of" matches /\\b13\\. New Songs/, which must not show',
    ]);
  });

  it("catches the Home verse card's cut-off buttons and broken heading at 3.2× (#385)", () => {
    const tabs = ['Inicio', 'Biblia', 'Explorar', 'Tú'].map((label) => line(label, 0.944));
    const homeEs = shot('home-es-xl-ios-large-text');
    expect(checkShot(homeEs, [...tabs, line('Versículo de', 0.09), line('hoy', 0.17)])).toEqual([]);
    // What the 0.43.0 run showed: the heading broken mid-word.
    expect(checkShot(homeEs, [...tabs, line('Versícul', 0.08), line('o de hoy', 0.12)]))
      .toEqual(['no line matches /^Vers[ií]culo(\\b|de\\b)/']);
    // Vision can drop the accent when the photo's cross runs behind the heading.
    expect(checkShot(homeEs, [...tabs, line('Versiculo de', 0.08), line('hoy', 0.12)])).toEqual([]);
    // Or the space after it, as on the Android phone at its largest font on
    // 2026-11-22, where the cross ran between the two words (fork run 44994494002).
    expect(checkShot(homeEs, [...tabs, line('Versículode', 0.051), line('hoy', 0.124)])).toEqual([]);
    expect(checkShot(homeEs, [...tabs, line('Versículos', 0.051), line('hoy', 0.124)]))
      .toEqual(['no line matches /^Vers[ií]culo(\\b|de\\b)/']);
    // English: Vision reads each button's icon as a character before its label.
    const homeEn = shot('home-xl-ios-large-text');
    const enTabs = ['Home', 'Bible', 'Explore', 'You'].map((label) => line(label, 0.94));
    const heading = line("Today's Verse", 0.09);
    expect(checkShot(homeEn, [...enTabs, heading, line('‹ Share Verse', 0.69), line('a Read Verse', 0.8)]))
      .toEqual([]);
    // A long daily verse pushes Read Verse below the shot, as John 1:1 does, or
    // both buttons, as Genesis 1:27 does.
    expect(checkShot(homeEn, [...enTabs, heading, line('‹ Share Verse', 0.78)])).toEqual([]);
    expect(checkShot(homeEn, [...enTabs, heading, line('male and female', 0.65), line('them.', 0.81)]))
      .toEqual([]);
    // What the 0.43.0 run showed: the buttons cut off.
    const cutOff = '/\\b(Sh|Sha|Shar|Re|Rea|Ve|Ver|Vers)$/, which must not show';
    expect(checkShot(homeEn, [...enTabs, heading, line('‹ Shar', 0.69), line('a Rea', 0.7)])).toEqual([
      `"‹ Shar" matches ${cutOff}`,
    ]);
    expect(checkShot(homeEn, [...enTabs, heading, line('a Rea', 0.7)])).toEqual([`"a Rea" matches ${cutOff}`]);
    expect(checkShot(homeEn, [...enTabs, line("Today's Vers", 0.09), line('e', 0.15)])).toEqual([
      "no line matches /^Today.s Verse$/",
      `"Today's Vers" matches ${cutOff}`,
    ]);
  });

  it("checks Psalm 9's Higgaion Selah and Selah sit on the right, in the BSB", () => {
    const at16 = shot('bible-higgaion-selah-default');
    const at20 = shot('bible-selah-default');
    const verse = line('Verse v', 0.95);
    // A line at a given left edge, as a fraction of the screen's width.
    const at = (text: string, y: number, left: number): Line => ({ text, box: [left, y, 0.3, 0.02] });
    const verse16 = at('16 The LORD is known by the justice', 0.2, 0.05);
    const verse20 = at('20 Lay terror upon them, O LORD;', 0.2, 0.05);
    // Right-aligned, as the reader shows them at the default text size.
    expect(checkShot(at16, [verse16, at('Higgaion Selah2', 0.3, 0.68), verse])).toEqual([]);
    expect(checkShot(at20, [verse20, at('Selah', 0.3, 0.86), verse])).toEqual([]);
    // Left-aligned, or missing.
    expect(checkShot(at16, [verse16, at('Higgaion Selah2', 0.3, 0.1), verse])).toEqual([
      '/\\bHiggaion Selah/ starts 10% of the way across, not at least 50%',
    ]);
    expect(checkShot(at20, [verse20, at('Selah', 0.3, 0.12), verse])).toEqual([
      '/^Selah\\b/ starts 12% of the way across, not at least 50%',
    ]);
    expect(checkShot(at16, [verse16, verse])).toEqual(['no line matches /\\bHiggaion Selah/']);
    // 9:16's line can't stand in for 9:20's lone Selah.
    expect(checkShot(at20, [verse20, at('Higgaion Selah', 0.1, 0.68), verse])).toEqual(['no line matches /^Selah\\b/']);
  });

  it('reads each shot in its language', () => {
    const { OCR_LANGUAGES } = require('../scripts/check-screens.cjs');
    for (const each of shots) expect(OCR_LANGUAGES[each.settings.language]).toBeDefined();
  });
});

describe('Android shots (#372)', () => {
  const androidShots = planChecks(loadConfig(), 'android');
  const androidShot = (name: string) => androidShots.find((candidate: { name: string }) => candidate.name === name);
  const tabs = (y: number) => ['Home', 'Bible', 'Explore', 'You'].map((label) => line(label, y));

  it("get the same screen's rules, under android/", () => {
    expect(androidShot('bible-scrolled-default')).toMatchObject({
      file: 'android/bible-scrolled-default.png',
      platform: 'android',
      tabs: false,
      mustShowLines: ['^14\\b', '^15\\b', '^16\\b', '^John\\b'],
    });
    // The phone's narrower screen may wrap the heading between its words.
    expect(androidShot('home-xl-android-font-max').mustShowLines).toEqual(['^Today.s( Verse)?$']);
  });

  it("look for the tab bar where the Android phone's screen puts it", () => {
    expect(checkShot(androidShot('explore-default'), tabs(0.95))).toEqual([]);
    expect(checkShot(androidShot('explore-default'), tabs(0.8))).toEqual(['tab labels missing: Home, Bible, Explore, You']);
  });

  it("catch Android's crash and not-responding dialogs", () => {
    expect(checkShot(androidShot('explore-default'), [...tabs(0.95), line("NYCCSDA Preview isn't responding", 0.5)])).toEqual([
      'shows "isn\'t responding"',
    ]);
    expect(checkShot(androidShot('explore-default'), [...tabs(0.95), line('NYCCSDA Preview keeps stopping', 0.5)])).toEqual([
      'shows "keeps stopping"',
    ]);
  });
});

describe('rules for one platform (#372)', () => {
  const androidShots = planChecks(loadConfig(), 'android');
  const androidShot = (name: string) => androidShots.find((candidate: { name: string }) => candidate.name === name);
  const tabs = ['Home', 'Bible', 'Explore', 'You'].map((label) => line(label, 0.95));

  it("skip a line only the iPhone's reader can read, and keep it on the iPhone", () => {
    // RapidOCR reads setup's Next button as "Net" on the Android phone.
    const setup = [line('Welcome', 0.3), line('Language', 0.4), line('English', 0.5), line('Net', 0.9)];
    expect(checkShot(androidShot('setup-default'), setup)).toEqual([]);
    expect(checkShot(shot('setup-default'), setup)).toEqual(['no line matches /^Next$/']);
  });

  it("require the Bible header's names on the Android phone only where they fit", () => {
    const header = (text: string) => [line(text, 0.05), line('Psalms', 0.86), line('Verse', 0.86)];
    const namesGone = [...tabs, ...header('EN + 繁')];
    expect(checkShot(androidShot('bible-dual-default'), [...tabs, ...header('EN BSB + 繁 CUV')])).toEqual([]);
    // With a back arrow, both names fit at 100%; at 150% its narrower screen
    // leaves only the badges, where the iPhone keeps the names.
    expect(checkShot(androidShot('bible-dual-back-default'), namesGone)).toEqual(['no line matches /BSB/', 'no line matches /[Cc]UV/']);
    expect(checkShot(androidShot('bible-dual-back-large'), namesGone)).toEqual([]);
    expect(checkShot(shot('bible-dual-back-large'), namesGone)).toEqual(['no line matches /BSB/', 'no line matches /[Cc]UV/']);
  });
});

describe('the verse button’s short label (#372)', () => {
  const androidShots = planChecks(loadConfig(), 'android');
  const longChapter = androidShots.find((candidate: { name: string }) => candidate.name === 'bible-long-chapter-android-font-max');
  const verses = ['100 I discern', '101 I have kept', '102I have not departed', 'Psalms'].map((text, index) => line(text, 0.1 + index * 0.2));

  it('passes "Vs.", which the app shows when the chapter controls are tight, but not a cut-off "V"', () => {
    expect(checkShot(longChapter, [...verses, line('Vs.', 0.92)])).toEqual([]);
    expect(checkShot(longChapter, [...verses, line('V', 0.92)])).toEqual(["the verse button doesn't show \"Verse\""]);
  });

  it('accepts a verse number read without the space after it, but not a longer number', () => {
    expect(checkShot(longChapter, [...verses, line('Vs.', 0.92)])).toEqual([]);
    const split = verses.map((each) => (each.text.startsWith('102') ? { ...each, text: '1020 have not departed' } : each));
    expect(checkShot(longChapter, [...split, line('Vs.', 0.92)])).toEqual(['no line matches /^102(?!\\d)/']);
  });
});

describe('audio that keeps playing (#551)', () => {
  const playing = shot('bible-audio-playing-default');
  // As Vision reads the audio dock: the elapsed time with the slider's thumb
  // after it, the length at the right, and the status bar's clock.
  const dock = (elapsed: string, length = '1:07') => [
    { text: '9:41', box: [0.15, 0.03, 0.09, 0.02] },
    { text: `${elapsed} 0`, box: [0.025, 0.818, 0.098, 0.013] },
    { text: length, box: [0.915, 0.82, 0.057, 0.012] },
  ];

  it('takes a later shot of it, and checks its elapsed time there', () => {
    expect(playing).toMatchObject({ later: 10, laterFile: 'ios/bible-audio-playing-default-later.png' });
    expect(playing.mustAdvance).toBeDefined();
  });

  it('passes an elapsed time that moved on by at least half the time between the shots', () => {
    expect(checkAdvance(playing, dock('0:04'), dock('0:14'))).toEqual([]);
    expect(checkAdvance(playing, dock('0:58'), dock('1:03'))).toEqual([]);
  });

  it('fails one that stood still or barely moved, reading the elapsed time, not the clock or length', () => {
    expect(checkAdvance(playing, dock('0:04'), dock('0:04', '1:20'))).toEqual([
      'the time shown went from 0:04 to 0:04 in 10 seconds, not on by at least 5',
    ]);
    expect(checkAdvance(playing, dock('0:04'), dock('0:07'))).toHaveLength(1);
  });

  it("reads the iPad's elapsed time, not its status bar clock further left (#739)", () => {
    // As Vision read the iPad in landscape: the clock with its date at the
    // far left of the status bar, then the dock's elapsed time and length.
    const ipadDock = (elapsed: string) => [
      { text: '9:41 AM Sun Nov 22', box: [0.017, 0.008, 0.103, 0.016] },
      { text: `${elapsed}→`, box: [0.275, 0.793, 0.057, 0.021] },
      { text: '1:11', box: [0.703, 0.797, 0.022, 0.012] },
    ];
    expect(checkAdvance(playing, ipadDock('0:03'), ipadDock('0:18'))).toEqual([]);
    expect(checkAdvance(playing, ipadDock('0:03'), ipadDock('0:03'))).toEqual([
      'the time shown went from 0:03 to 0:03 in 10 seconds, not on by at least 5',
    ]);
  });

  it('fails when the later shot or its time is missing', () => {
    expect(checkAdvance(playing, dock('0:04'), undefined)).toEqual(['no later screenshot']);
    const noTime = [{ text: 'Psalms v', box: [0.24, 0.865, 0.158, 0.015] }];
    expect(checkAdvance(playing, noTime, dock('0:14'))[0]).toMatch(/in the screenshot$/);
    expect(checkAdvance(playing, dock('0:04'), noTime)[0]).toMatch(/in the later screenshot$/);
  });

  it('leaves other shots alone', () => {
    expect(checkAdvance(shot('bible-default'), dock('0:00'), undefined)).toEqual([]);
  });
});

describe('tab labels in any case (#589)', () => {
  const { showsLabel } = require('../scripts/check-screens.cjs');
  const line = (text: string) => ({ text, box: [0.35, 0.955, 0.05, 0.02] });
  const tabs = [0.91, 0.99];

  it("finds a Latin label Vision read with the wrong case, as the iPad's capsule's \"Inicio\" as \"InIcIo\"", () => {
    expect(showsLabel([line('InIcIo')], 'Inicio', tabs)).toBe(true);
    expect(showsLabel([line('HOME')], 'Home', tabs)).toBe(true);
  });

  it('still fails a label cut short, or one inside a longer word', () => {
    expect(showsLabel([line('Inici')], 'Inicio', tabs)).toBe(false);
    expect(showsLabel([line('Verses')], 'Verse', tabs)).toBe(false);
  });
});

describe("the Chinese mission video card, this week's or the last one found (#726)", () => {
  const androidShots = planChecks(loadConfig(), 'android');
  const iphone = shot('sabbath-school-zh');
  const android = androidShots.find((candidate: { name: string }) => candidate.name === 'sabbath-school-zh');
  const at = (text: string, box: number[]): Line => ({ text, box });
  // The lines the checks look at, as Vision (the iPhone) and RapidOCR (the
  // Android phone) read them on real shots: the lesson card's title, the
  // mission video card, and the tab bar.
  const iphoneTabs = [
    at('首頁', [0.136, 0.959, 0.047, 0.012]),
    at('聖經', [0.363, 0.959, 0.047, 0.012]),
    at('探索', [0.587, 0.959, 0.05, 0.012]),
    at('您', [0.823, 0.959, 0.028, 0.012]),
  ];
  const androidTabs = [
    at('首頁', [0.132, 0.936, 0.071, 0.021]),
    at('聖經', [0.353, 0.936, 0.072, 0.021]),
    at('探索', [0.576, 0.936, 0.072, 0.021]),
    at('您', [0.817, 0.937, 0.04, 0.019]),
  ];
  // Monday 2026-11-09, before CHTV posted the 14th's video: the fork's iOS run
  // 42690519431 and Android run 42651426472, which the old check,
  // /^\d{1,2}月\d{1,2}日安息日/, failed. The note wraps at a different place
  // on each phone, and Vision read its last 上 as 〉.
  const lastWeekIphone = [
    at('本週', [0.192, 0.49, 0.082, 0.02]),
    at('11月7日聖工剪影', [0.192, 0.587, 0.309, 0.02]),
    at('不安歇的心（普通話）。本週的影片出來後會換〉', [0.192, 0.612, 0.704, 0.023]),
    at('上。', [0.192, 0.637, 0.05, 0.017]),
    ...iphoneTabs,
  ];
  const lastWeekAndroid = [
    at('本週', [0.212, 0.561, 0.113, 0.029]),
    at('11月7日聖工剪影', [0.218, 0.671, 0.372, 0.024]),
    at('不安歇的心（普通話)。本週的影片出', [0.218, 0.701, 0.626, 0.022]),
    at('來後會換上。', [0.217, 0.724, 0.212, 0.022]),
    ...androidTabs,
  ];
  // This week's, as the English page when the feed gave no video: the iPhone
  // on 2026-11-08 (run 42532995249), the Android phone on 2026-11-06 (run
  // 42146492850).
  const thisWeekIphone = [
    at('本週', [0.192, 0.49, 0.082, 0.02]),
    at('本週聖工剪影', [0.192, 0.587, 0.246, 0.02]),
    at('11月14日安息日的 Mission Spotlight（英文）', [0.192, 0.615, 0.621, 0.016]),
    ...iphoneTabs,
  ];
  const thisWeekAndroid = [
    at('本週', [0.212, 0.561, 0.113, 0.029]),
    at('本週聖工剪影', [0.218, 0.671, 0.293, 0.025]),
    at('11月7日安息日的 Mission Spotlight', [0.215, 0.7, 0.604, 0.023]),
    at('(英文)', [0.236, 0.722, 0.121, 0.026]),
    ...androidTabs,
  ];
  const titleRule = 'no line matches /^(本週|\\d{1,2}月\\d{1,2}日)聖工剪影$/';
  const dateRule = 'no line matches /^\\d{1,2}月\\d{1,2}日(安息日|聖工剪影$)/';

  it('passes the last video found, with its note, on both phones', () => {
    expect(checkShot(iphone, lastWeekIphone)).toEqual([]);
    expect(checkShot(android, lastWeekAndroid)).toEqual([]);
  });

  it("passes this week's English page on both phones", () => {
    expect(checkShot(iphone, thisWeekIphone)).toEqual([]);
    expect(checkShot(android, thisWeekAndroid)).toEqual([]);
  });

  it("passes the card as the app writes it, for this week's Mandarin video or an older one", () => {
    const card = (sabbath: string) =>
      describeChineseMissionSpotlight({ sabbath, id: 'aaaaaaaaaaa', story: '山上的學校' }, new Date(2026, 10, 14), 'zh');
    expect(card('2026-11-14').title).toBe('本週聖工剪影');
    expect(card('2026-11-07').title).toBe('11月7日聖工剪影');
    for (const { title, description } of [card('2026-11-14'), card('2026-11-07')]) {
      const lines = [at('本週', [0.192, 0.49, 0.082, 0.02]), line(title, 0.587), line(description, 0.612), ...iphoneTabs];
      expect(checkShot(iphone, lines)).toEqual([]);
    }
  });

  it('fails a date not written out in Chinese, or another screen', () => {
    const replaced = (lines: Line[], from: string, to: string) =>
      lines.map((each) => ({ ...each, text: each.text.replace(from, to) }));
    // formatAppDate's date in English, as Hermes once showed it on Android.
    expect(checkShot(iphone, replaced(lastWeekIphone, '11月7日', 'November 7'))).toEqual([titleRule, dateRule]);
    expect(checkShot(android, replaced(lastWeekAndroid, '11月7日', 'November 7'))).toEqual([titleRule, dateRule]);
    expect(checkShot(iphone, replaced(thisWeekIphone, '11月14日', 'November 14'))).toEqual([dateRule]);
    // A date that leads neither 安息日 nor the title doesn't count.
    expect(checkShot(iphone, replaced(thisWeekIphone, '安息日的', '的'))).toEqual([dateRule]);
    // The Library in Chinese, a real shot of another screen.
    expect(checkShot(iphone, samples.clean['library-zh'])).toEqual(['no line matches /^本週$/', titleRule, dateRule]);
  });
});

describe("the lesson open in Quick Look, its title read with the iPad's dropdown arrow (#736)", () => {
  const iphone = shot('sabbath-school-lesson-viewer-default');
  const ipadShots = planChecks(loadConfig(), 'ipad');
  const ipad = ipadShots.find((candidate: { name: string }) => candidate.name === 'sabbath-school-lesson-viewer-landscape');
  const at = (text: string, box: number[]): Line => ({ text, box });
  // The lines the check looks at, as Vision read them: the title Quick Look
  // shows and the top of the PDF's first page under it. On release PR #731's
  // run 42759990060, the iPad read the title's dropdown arrow into its line as
  // " v", and the old check, /^Beginner \(ages 1.3\)$/, failed it. On the
  // fork's run 42690519431 the day before, it left the arrow out. The iPhone
  // shows no arrow.
  const pageIpad = [
    at('BIG IDEA: I can help others.', [0.313, 0.229, 0.376, 0.043]),
    at('Others', [0.298, 0.583, 0.473, 0.154]),
  ];
  const pageIphone = [
    at('BIG IDEA: I can help others.', [0.312, 0.172, 0.375, 0.015]),
    at('Others', [0.29, 0.29, 0.49, 0.059]),
  ];
  const withArrow = at('Beginner (ages 1-3) v', [0.007, 0.045, 0.132, 0.017]);
  const withoutArrow = at('Beginner (ages 1-3)', [0.006, 0.045, 0.118, 0.019]);
  const iphoneTitle = at('Beginner (ages 1-3)', [0.287, 0.081, 0.366, 0.019]);
  const titleRule = 'no line matches /^Beginner \\(ages 1.3\\)(\\s*[vV⌄˅∨﹀])?$|aliveinjesus\\.info/';
  const retitled = (text: string) => ({ ...withArrow, text });

  it('passes the title with or without the arrow read into its line', () => {
    expect(checkShot(ipad, [withArrow, ...pageIpad])).toEqual([]);
    expect(checkShot(ipad, [withoutArrow, ...pageIpad])).toEqual([]);
    expect(checkShot(iphone, [iphoneTitle, ...pageIphone])).toEqual([]);
  });

  it('fails a missing title, another lesson, or more text after the title', () => {
    expect(checkShot(ipad, pageIpad)).toEqual([titleRule]);
    expect(checkShot(iphone, pageIphone)).toEqual([titleRule]);
    expect(checkShot(ipad, [retitled('Kindergarten (ages 4-6) v'), ...pageIpad])).toEqual([titleRule]);
    expect(checkShot(ipad, [retitled('Beginner (ages 1-3) vv'), ...pageIpad])).toEqual([titleRule]);
    expect(checkShot(ipad, [retitled('Beginner (ages 1-3) Students'), ...pageIpad])).toEqual([titleRule]);
  });

  it("passes the lesson's website, whose own menu says Students and Teachers, but not our page beneath", () => {
    // What Vision read on release PR #999's run 52838102327, when the week's
    // lesson had no PDF yet.
    const website = [
      at('beginner.aliveinjesus.info', [0.426, 0.043, 0.148, 0.019]),
      at('Beginner', [0.132, 0.118, 0.061, 0.022]),
      at('Students', [0.453, 0.122, 0.045, 0.012]),
      at('Teachers', [0.519, 0.122, 0.044, 0.012]),
      at('Media', [0.584, 0.122, 0.028, 0.012]),
    ];
    expect(checkShot(ipad, website)).toEqual([]);
    for (const [text, rule] of [
      ["This Week's Mission Video", "^This Week.s Mission Video$"],
      ['All Adult Lessons', '^All Adult Lessons$'],
    ]) {
      expect(checkShot(ipad, [...website, at(text, [0.12, 0.5, 0.2, 0.015])])).toEqual([
        `"${text}" matches /${rule}/, which must not show`,
      ]);
    }
  });
});

describe('the saved verses, full screen on purpose (#750)', () => {
  const ipad = planChecks(loadConfig(), 'ipad').find(
    (candidate: { name: string }) => candidate.name === 'bible-saved-verses-landscape',
  );

  it("skip only the popup width check, which every other popup's shot keeps", async () => {
    expect(ipad).toMatchObject({ fullScreenPopup: true });
    // It returns before reading the screenshot, so no file is needed.
    await expect(checkPopupWidth(ipad, 'no-such-file.png')).resolves.toEqual([]);
    const others = planChecks(loadConfig(), 'ipad').filter(
      (candidate: { name: string; fullScreenPopup?: boolean }) => candidate.fullScreenPopup,
    );
    expect(others.map(({ name }: { name: string }) => name)).toEqual(['bible-saved-verses-landscape']);
    // Its text still has to stay in the column.
    expect(ipad.wideContent).toBeUndefined();
  });
});

describe("the Sabbath countdown, with the colon Vision may read as full-width (#759)", () => {
  // What Vision read on the iPad's Simplified Chinese Home on 2026-11-22 (fork
  // run 44998716858): the countdown's second colon came out as "：".
  const read: Line[] = [
    {text: "9:41AM Sun Nov 22", box: [0.023, 0.007, 0.136, 0.009]},
    {text: "三今0", box: [0.903, 0.007, 0.076, 0.014]},
    {text: "今日经文", box: [0.422, 0.04, 0.155, 0.031]},
    {text: "你们所遇见的试探、无非是人所能受的、神是信实的，必不叫你们受试探过于所", box: [0.107, 0.087, 0.797, 0.022]},
    {text: "能受的，在受试探的时候、总要给你们开一条出路、叫你们能忍受得住。", box: [0.143, 0.115, 0.703, 0.023]},
    {text: "哥林多前书10:13", box: [0.426, 0.141, 0.178, 0.017]},
    {text: "分享经文", box: [0.287, 0.186, 0.082, 0.018]},
    {text: "目查阅经文", box: [0.634, 0.186, 0.12, 0.017]},
    {text: "距离安息日还有", box: [0.436, 0.266, 0.126, 0.015]},
    {text: "5d 12:13：02", box: [0.395, 0.288, 0.211, 0.02]},
    {text: "纽约", box: [0.481, 0.318, 0.037, 0.015]},
    {text: "观看直播", box: [0.118, 0.371, 0.072, 0.015]},
    {text: "每周周报", box: [0.521, 0.371, 0.072, 0.015]},
    {text: "吗", box: [0.533, 0.442, 0.072, 0.052]},
    {text: "奉献", box: [0.118, 0.535, 0.037, 0.015]},
    {text: "诗歌本", box: [0.521, 0.535, 0.054, 0.015]},
    {text: "J", box: [0.545, 0.605, 0.056, 0.055]},
    {text: "本周安息日学课程", box: [0.118, 0.699, 0.145, 0.015]},
    {text: "新会友/访客", box: [0.521, 0.699, 0.109, 0.015]},
    {text: "介", box: [0.298, 0.942, 0.031, 0.022]},
    {text: "首页", box: [0.298, 0.969, 0.031, 0.013]},
    {text: "中", box: [0.422, 0.937, 0.031, 0.028]},
    {text: "圣经", box: [0.422, 0.969, 0.031, 0.013]},
    {text: "◎", box: [0.547, 0.939, 0.031, 0.025]},
    {text: "探索", box: [0.545, 0.969, 0.033, 0.013]},
    {text: "您", box: [0.676, 0.969, 0.017, 0.013]},
  ];
  const ipad = planChecks(loadConfig(), 'ipad').find((candidate: { name: string }) => candidate.name === 'home-zh-cn');
  const withCountdown = (text: string) =>
    read.map((line) => (line.text === '5d 12:13：02' ? { ...line, text } : line));

  it('passes it as Vision read it, and with plain colons', () => {
    expect(checkShot(ipad, read)).toEqual([]);
    expect(checkShot(ipad, withCountdown('5d 12:13:02'))).toEqual([]);
    expect(checkShot(ipad, withCountdown('5d 12：13：02'))).toEqual([]);
  });

  it('passes 天 whether its thin space is read as a space or not', () => {
    expect(checkShot(ipad, withCountdown('5天 12:13:02'))).toEqual([]);
    expect(checkShot(ipad, withCountdown('5 天 12:13:02'))).toEqual([]);
  });

  it('still fails a countdown that is cut off or has another mark', () => {
    const rule = 'no line matches /^((\\d{1,2} ?)?\\S{1,3} ?)?\\d{1,2}[:：]\\d\\d[:：]\\d\\d$/';
    expect(checkShot(ipad, withCountdown('5d 12:13'))).toEqual([rule]);
    expect(checkShot(ipad, withCountdown('5d 12;13:02'))).toEqual([rule]);
  });
});

describe('card titles that grow with the text size (1.9.2)', () => {
  // What RapidOCR read on release-candidate's Android key screens before
  // 1.9.2 (https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/actions/runs/46077462765),
  // where the cards' titles stopped at 1.25× while their icons grew (#387).
  const androidShots = planChecks(loadConfig(), 'android');
  const androidShot = (name: string) => androidShots.find((candidate: { name: string }) => candidate.name === name);
  const homeZhAt150: Line[] = [
    {text: "今日經文", box: [0.268, 0.050, 0.468, 0.063]},
    {text: "分享經文", box: [0.436, 0.289, 0.239, 0.032]},
    {text: "查閱經文", box: [0.421, 0.368, 0.253, 0.033]},
    {text: "安息日快樂！", box: [0.350, 0.498, 0.274, 0.025]},
    {text: "22:30:43", box: [0.289, 0.529, 0.425, 0.041]},
    {text: "紐約", box: [0.443, 0.579, 0.114, 0.030]},
    {text: "觀看直播", box: [0.096, 0.664, 0.161, 0.021]},
    {text: "每週週報", box: [0.557, 0.664, 0.160, 0.021]},
    {text: "首頁", box: [0.125, 0.932, 0.083, 0.024]},
    {text: "聖經", box: [0.344, 0.932, 0.087, 0.023]},
    {text: "探索", box: [0.568, 0.931, 0.087, 0.025]},
    {text: "您", box: [0.812, 0.932, 0.049, 0.022]},
  ];
  const widen = (lines: Line[], text: string, width: number) =>
    lines.map((each) => (each.text === text ? { ...each, box: [each.box[0], each.box[1], width, each.box[3]] } : each));
  const moveLeft = (lines: Line[], text: string, left: number) =>
    lines.map((each) => (each.text === text ? { ...each, box: [left, each.box[1], each.box[2], each.box[3]] } : each));
  // New Member & Visitor's grid, which these checks also watched until 1.10.0,
  // became a list of steps (#823); Home's grid is the one left.
  it("catch Home's Chinese card titles held small, or no longer two a row, at 150% on the Android phone", () => {
    expect(checkShot(androidShot('home-zh-large'), homeZhAt150)).toEqual([
      '/^觀看直播$/ is 16% of the width wide, not at least 20%',
    ]);
    // 4 characters of 22.5 points, on the 384-point phone: 25%.
    const grownZh = widen(homeZhAt150, '觀看直播', 0.253);
    expect(checkShot(androidShot('home-zh-large'), grownZh)).toEqual([]);
    expect(checkShot(androidShot('home-zh-large'), moveLeft(grownZh, '每週週報', 0.094))).toEqual([
      '/^每週週報$/ starts 9% of the way across, not at least 50%',
    ]);
    // The iPhone's wider screen leaves less of a margin, so it isn't checked there.
    expect(checkShot(shot('home-zh-large'), homeZhAt150)).toEqual([]);
  });
});

describe("New Member & Visitor's words on the Android phone (#823)", () => {
  // What RapidOCR read before the fixes, with no rule to catch either
  // (https://github.com/CodeSammich/sda-church-app/actions/runs/46624195479).
  const androidShots = planChecks(loadConfig(), 'android');
  const androidShot = (name: string) => androidShots.find((candidate: { name: string }) => candidate.name === name);
  const tabs: Line[] = [
    {text: "Home", box: [0.094, 0.922, 0.142, 0.026]},
    {text: "Bible", box: [0.328, 0.919, 0.122, 0.029]},
    {text: "Explore", box: [0.529, 0.921, 0.169, 0.028]},
    {text: "You", box: [0.785, 0.920, 0.104, 0.029]},
  ];
  const reword = (lines: Line[], from: string, to: string) =>
    lines.map((each) => (each.text === from ? { ...each, text: to } : each));

  it("catch the header's title cut short", () => {
    const cut: Line[] = [
      {text: "Your first", box: [0.260, 0.053, 0.190, 0.024]},
      {text: "Where and when", box: [0.038, 0.237, 0.399, 0.025]},
      {text: "Elmhurst Church", box: [0.081, 0.303, 0.363, 0.023]},
      {text: "Saturdays from 10:00 AM", box: [0.156, 0.343, 0.464, 0.020]},
      {text: "Worship and sermon at 11:40 AM", box: [0.156, 0.374, 0.608, 0.022]},
      {text: "Get Directions", box: [0.193, 0.519, 0.254, 0.021]},
      ...tabs,
    ];
    expect(checkShot(androidShot('first-visit-default'), cut)).toEqual(['no line matches /^Your first visit$/']);
    expect(checkShot(androidShot('first-visit-default'), reword(cut, 'Your first', 'Your first visit'))).toEqual([]);
  });

  it('catch a step title broken anywhere inside a word, or the word hidden', () => {
    const broken: Line[] = [
      {text: "Get to know us", box: [0.031, 0.157, 0.721, 0.052]},
      {text: "2 of 5 visited", box: [0.029, 0.214, 0.563, 0.049]},
      {text: "Fellowship", box: [0.267, 0.298, 0.481, 0.053]},
      {text: "About Deno", box: [0.281, 0.822, 0.508, 0.041]},
      ...tabs,
    ];
    const check = (lines: Line[]) => checkShot(androidShot('discover-steps-xl-android-font-max'), lines);
    const missing = 'no line matches /\\bDenomination$/';
    const piece = (text: string, pattern: string) => `"${text}" matches /${pattern}/, which must not show`;
    expect(check(broken)).toEqual([missing, piece('About Deno', '\\bDen(?!omination)\\w*$')]);
    expect(check(reword(broken, 'About Deno', 'Denominat'))).toEqual([
      missing,
      piece('Denominat', '\\bDen(?!omination)\\w*$'),
    ]);
    expect(check(reword(broken, 'About Deno', 'mination'))).toEqual([missing, piece('mination', '^e?n?o?m?i?n?a?t?ion$')]);
    expect(check(reword(broken, 'About Deno', 'About'))).toEqual([missing]);
    for (const whole of ['Denomination', 'About Denomination']) expect(check(reword(broken, 'About Deno', whole))).toEqual([]);
  });
});
