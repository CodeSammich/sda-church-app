import { readFileSync } from 'node:fs';
import {
  getBibleControlsLayout,
  getHeaderFontScale,
  HEADER_MAX_FONT_SCALE,
  shortestTranslationLabel,
} from '@/hooks/useGlobalHeaderHeight';

// The Bible header's translation button shares a row with the icon buttons
// (#376). When the row is tight it gives up its names, cut short with "…" and
// then dropped, keeping its language badges, and stacks only as a last resort.
// It used to stack whenever the full button didn't fit,
// as with a back arrow at the app's 150% and 200% text sizes, leaving a wide,
// mostly empty button and a back arrow between the rows.
describe("the Bible header's controls", () => {
  // Room for the translation button: 380 − 2 × (56 + 8) − 12 = 240.
  const phone = { rowWidth: 380, iconButtonCount: 2, iconButtonSize: 56 };
  // The badges with the full names, with each cut to one letter, and alone.
  const widths = { fullButtonWidth: 210, shortestButtonWidth: 160, badgesOnlyButtonWidth: 110 };
  const everything = { stack: false, hideTranslationNames: false };

  it('show everything when the full button fits', () => {
    expect(getBibleControlsLayout({ ...phone, ...widths })).toEqual(everything);
  });

  it('keep the badges and as much of the names as fits, cut short with "…"', () => {
    // 202 left: too little for the full names (210), enough for one letter each (160).
    expect(getBibleControlsLayout({ ...phone, ...widths, rowWidth: 342 })).toEqual(everything);
  });

  it('drop the names, "…" and all, once even one letter each won\'t fit, keeping the badges', () => {
    // 150 left: too little for the badges with first-letter names (160).
    expect(getBibleControlsLayout({ ...phone, ...widths, rowWidth: 290 })).toEqual({
      stack: false,
      hideTranslationNames: true,
    });
  });

  it('stack, with everything, only when even the badges alone overflow', () => {
    expect(getBibleControlsLayout({ ...phone, ...widths, rowWidth: 240 })).toEqual({ ...everything, stack: true });
  });

  it('start on one row, with everything, until the widths are measured', () => {
    expect(getBibleControlsLayout({ ...phone, fullButtonWidth: 0, shortestButtonWidth: 0, badgesOnlyButtonWidth: 0 })).toEqual(everything);
    expect(getBibleControlsLayout({ ...phone, ...widths, rowWidth: 0 })).toEqual(everything);
  });

  it('measure the shortest form with each name cut to its first letter', () => {
    expect(shortestTranslationLabel('BSB')).toBe('B…');
    expect(shortestTranslationLabel('RVR09')).toBe('R…');
    expect(shortestTranslationLabel('和合本')).toBe('和…');
    expect(shortestTranslationLabel('K')).toBe('K');
    const header = readFileSync('components/GlobalHeader.tsx', 'utf8');
    expect(header).toContain('{renderTranslationChipContent({})}');
    expect(header).toContain('{renderTranslationChipContent({ shortest: true })}');
    expect(header).toContain('{renderTranslationChipContent({ withNames: false })}');
    // No 文A icon from 1.7.0: the EN and 繁 badges say what it said, at about its size.
    expect(header).not.toContain('name="translate"');
    expect(header).toMatch(/translationLanguageBadge: \{[^}]*minHeight: 26,[^}]*minWidth: 30,/);
    // Without names, nothing is left to cut short, so no "…" either.
    expect(header).toMatch(/\{withNames && !!item\.label && \(\s*<Text/);
    expect(header).not.toMatch(/translationChip: \{[^}]*maxWidth: 240/);
    // The names are blue, or gold in the dark theme, like the Bible card's
    // pills, both in the list of translations and when one stands alone.
    expect(header.match(/color: theme\.colors\.primary,\n\s*(flexShrink: 1,|fontSize: scaleTypographyMetric\(14)/g)).toHaveLength(2);
    // The EN and 繁 badges look like the card's pills too, in either contrast,
    // not the theme's older selection colour, which was near-black on the dark
    // theme's night blue.
    expect(header).toMatch(
      /styles\.translationLanguageBadge,\s*\{\s*backgroundColor: getDockControlColor\(theme\),\s*borderColor: getDockControlBorderColor\(theme\),/,
    );
    expect(header).toMatch(/color: getDockControlContentColor\(theme\),\s*fontSize: scaleTypographyMetric\(14, headerTextScale\)/);
    expect(header).not.toContain('theme.colors.primaryContainer');
  });

  it('are reported only by the header that shows them', () => {
    // Every tab's header stays mounted and sees the Bible's route while it's
    // open; one without the controls must not overwrite the Bible header's report.
    const header = readFileSync('components/GlobalHeader.tsx', 'utf8');
    expect(header).toContain('if (isBiblePage && bibleTranslation) setBibleControlsStacked(stackBibleControls);');
  });
});

// At the iPhone's accessibility text sizes, the translation button used to fill
// a row of its own with oversized text, and the icon buttons beside it swelled
// around small icons. The header now follows the system text size only up to the
// largest standard size, as Apple's own bars do.
describe("the header's system text size", () => {
  it('follows the phone up to the largest standard size, then stops', () => {
    expect(getHeaderFontScale(1)).toBe(1);
    expect(getHeaderFontScale(1.235)).toBe(1.235); // XXL
    expect(getHeaderFontScale(2.353)).toBe(HEADER_MAX_FONT_SCALE); // Accessibility Large
    expect(getHeaderFontScale(3.118)).toBe(HEADER_MAX_FONT_SCALE); // the largest
  });

  it('never shrinks below the default, or breaks on a bad value', () => {
    expect(getHeaderFontScale(0.82)).toBe(1);
    expect(getHeaderFontScale(Number.NaN)).toBe(1);
  });

  it('caps every text in the header, so its height matches what it draws', () => {
    const header = readFileSync('components/GlobalHeader.tsx', 'utf8');
    const texts = header.match(/<Text\n/g) || [];
    const capped = header.match(/<Text\n\s+maxFontSizeMultiplier=\{HEADER_MAX_FONT_SCALE\}/g) || [];
    expect(texts.length).toBeGreaterThan(0);
    expect(capped).toHaveLength(texts.length);
    expect(header).toMatch(/<Searchbar\n\s+ref=\{searchRef\}\n\s+maxFontSizeMultiplier=\{HEADER_MAX_FONT_SCALE\}/);
    expect(header).toContain('getHeaderFontScale(fontScale) * headerTextScale');
  });
});

// The Bible's search results used to sit inside the header, whose box has no
// height, so Android sent swipes on them to the chapter behind, which hid the
// header and the results with it, and the audio controls were drawn over them.
describe("the Bible's search results", () => {
  const header = readFileSync('components/GlobalHeader.tsx', 'utf8');

  it('are a page of their own, over the chapter, its audio, and the tab bar', () => {
    expect(header).toMatch(/isBiblePage \? \(\n\s+<Portal>\n\s+<View\n\s+style=\{\[\n\s+styles\.bibleResultsPage,\n\s+\{ top: headerBottom,/);
    expect(header).toMatch(/bibleResultsPage: \{\n\s+position: 'absolute',\n\s+left: 0,\n\s+right: 0,\n\s+bottom: 0,\n\s+\}/);
    // The header bar behind the search field is solid while the search is open.
    expect(header).toContain("backgroundColor: isBiblePage && isBibleSearchExpanded ? theme.colors.background : 'transparent'");
  });

  it('open a reference on Enter, and otherwise stay up with the keyboard put away', () => {
    expect(header).toMatch(
      /if \(first\?\.kind === 'reference'\) handleSelectBibleRow\(first\);\n\s+else searchRef\.current\?\.blur\(\);/,
    );
    // Blurring keeps the search open while it has a query, so the results stay.
    expect(header).toContain('if (isExpandableBible && searchQuery.trim().length === 0) {');
  });

  it("close with Android's Back, as a page would", () => {
    expect(header).toMatch(/if \(!isBibleSearchExpanded\) return undefined;\n\s+const subscription = BackHandler\.addEventListener\('hardwareBackPress', \(\) => \{\n\s+collapseBibleSearchRef\.current\(\);\n\s+return true;/);
  });
});
