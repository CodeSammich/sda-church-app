# Accessibility Guidelines

This project uses WCAG 2.1 Level AA as its practical accessibility baseline. The
linked U.S. Department of Justice guide explains requirements for state and local
governments; it is a useful reference, but it does not by itself determine which
ADA provisions apply to this church app. This document describes design intent,
not a legal certification or a claim of complete WCAG conformance.

## Key points

- Keep text readable and functional when resized to 200%.
- Reflow content on a 320 CSS-pixel-wide viewport without losing information or
  requiring two-directional scrolling, except where a two-dimensional layout is
  essential.
- Preserve complete labels and instructions. Wrap or rearrange controls instead
  of clipping important text.
- Provide accessible names for controls, text alternatives for meaningful images,
  visible focus, sufficient contrast, and keyboard and screen-reader operation.
- Keep touch targets comfortably usable. This project generally targets at least
  44 by 44 CSS pixels even though that size is beyond the WCAG 2.1 AA minimum.
- Treat automated checks as a starting point. Test manually with browser zoom,
  enlarged system text, narrow phone widths, keyboard navigation, and screen
  readers.

## Text size

The app has its own **Text size** setting (100% to 200%, under You → Settings) and
also follows the phone's text size. The two multiply:

- Page content follows both. When together they would pass 3.2×
  (`MAX_COMBINED_TEXT_SCALE` in `constants/AppPreferences.ts`), the app's part gives
  way, in 5% steps and never below 100%. Either setting used on its own applies in
  full.
- The header, the tab bar, and the Bible reader's controls follow the phone's text
  size only up to 1.35× (`HEADER_MAX_FONT_SCALE` in `hooks/useGlobalHeaderHeight.ts`,
  passed to React Native as `maxFontSizeMultiplier`). Past that, the accessibility
  sizes enlarge page content but not these bars. The app's own setting still applies
  to them: in full to the header, and up to 130% to the tab bar and the Bible
  reader's controls.
- The cards on Home stay two a row at every size (#387).
  Their titles, icons and heights grow together with both settings, up to the
  largest size at which the widest word of the grid's titles, measured on the
  device, still fits on a line of a card, and stop there
  (`fitGridMenuCardTextScale` in `components/GridMenuCard.tsx`), so no word breaks
  and the title stays in proportion to the icon. Titles wrap between words. Until
  1.9.2 the titles stopped at the default 1.25× while the icons and cards grew on
  with the app's text size, so at 200% the icons were big and the titles small.
  This is a design rule, [Grid Menu Card Text Size](../UI_UX.md#grid-menu-card-text-size):
  never stack the cards one per row, and never break a word.
- A verse's hymns (#870), at the foot of its details, grow the same way: their
  numbers and titles follow both settings up to the largest size at which every
  row of the verse's hymns, measured on the device, still fits on one line, and
  stop there (`fitVerseHymnTextScale` in `components/VerseHymnsSection.tsx`). Where
  even 100% doesn't fit, as on a 360-point phone, they're drawn down to 80% of it;
  a title too long even then is cut short in its middle, and screen readers hear
  it whole.
- New Member & Visitor's steps are full-width rows on a vertical line (#823), which
  wrap at any size. The path's titles keep their size until the widest word of any of
  them would break inside, then shrink together, just enough to keep it whole, with
  their cards' other words. Your first visit's lines do the same. Its two path choices
  stay two a row at every size, their labels and icons stopping together where the
  widest word fills a half-width choice. All three keep the phone's text size and use
  `useWordFit` in `components/WidestWord.tsx`, which measures each size it tries, since
  Android 14 and later enlarge small text more than large. See
  [New Member & Visitor](../UI_UX.md#new-member--visitor-two-short-paths).
- Words stay whole at every size, in Chinese too (#797). Chinese has no spaces
  between its words, so a phone may break a line between any two characters: at
  150%, Home's 分享經文 broke as 分享經 / 文, and the hymnal page's 中文讚美詩 — 505 版
  left 版 alone on a line. So:
  - Home's verse buttons count a Chinese label as one word, and their icons at the
    size they're drawn, and stack where a label wouldn't fit on one line beside
    the other (`labelsFitSideBySide` in `components/WrappingActionButton.tsx`).
  - A page's title in the header stays on one line, a little smaller where it must
    be, down to 80% (`fitHeaderTitleScale` in `hooks/useGlobalHeaderHeight.ts`);
    past that it wraps, and in Chinese only between its words
    (`keepWordsWhole` in `constants/LineBreaks.ts`). On one line, its box is two
    points wider than its words (`getHeaderTitleMinWidth`). React Native measures a
    line by how far each letter moves the next one along. In an app that targets
    Android 15 or later, Android goes by
    [how wide the letters are drawn](https://developer.android.com/about/versions/15/behavior-changes-15#textview-width),
    and wraps a line whose letters are wider than its box. So "Your first visit" lost
    its last word (#823).
  - A reference such as 約翰福音 9:25 moves to the next line whole (`unbroken`).
  - A card's title on Home, and a path's or a step's name on New Member & Visitor,
    breaks only at its spaces, and in Chinese at the zero-width spaces (U+200B) that
    mark the words of a long title, such as 本週 / 安息日學 / 課程. No Chinese word of theirs is over four
    characters, so in Chinese the cards grow all the way to 200% on a phone 375
    points wide or wider.
- `npm run check:text-scale` (`scripts/check-text-scale-coverage.mjs`) fails on raw
  `fontSize` or `lineHeight` numbers in `app/`, `components/`, `features/`, and
  `styles/`, except the Android home screen widget's, which Android draws at the
  phone's own text size; on any `maxFontSizeMultiplier` cap other than the
  header's; on `allowFontScaling` outside the grid cards and a verse's hymn rows
  (#870), which apply the phone's text size themselves; and on a new fixed limit on the text size, a
  constant named with `TEXT` or `FONT` and `MAX` or `CAP`, in those folders: the
  fixed limits above live in `constants/AppPreferences.ts` and
  `hooks/useGlobalHeaderHeight.ts`. A limit worked out from what fits, as the
  cards' is, isn't a constant, and passes. The **PR Unit Tests** workflow runs it.

## Screen readers (VoiceOver and TalkBack)

The app uses React Native's accessibility props rather than web-only ARIA:

- Controls set `accessibilityRole`, and icon-only buttons carry an
  `accessibilityLabel`, as the Bible reader's Share and Cancel buttons do. Selected
  states use `accessibilityState`, as on the bulletin's Queens and Brooklyn tabs.
- An `accessibilityHint` explains a result that isn't obvious, such as the
  bulletin's staff-only schedule sheet.
- Purely visual parts, such as the switch drawing inside a menu card, are hidden
  with `accessibilityElementsHidden` and
  `importantForAccessibility="no-hide-descendants"`, so a control is read once.
- Text that changes in place, such as the Bible reader's selected-verse count, sets
  `accessibilityLiveRegion`. React Native supports that prop only on Android.

## Bible reader scaling

The Bible reader gives reading content and fixed interface controls different
scaling behavior:

- Scripture, headings, footnotes, original-language text, and other reading
  content honor the full in-app text preference from 100% through 200%, until the
  3.2× combined cap above.
- The in-app preference scales fixed Bible controls only through 130%, preventing
  the header and bottom dock from covering most of a phone viewport.
- Browser zoom is not capped. The phone's text size enlarges reading content in
  full, but the header and dock controls follow it only up to 1.35×. When controls
  need more space, they reflow and the dock remains scrollable.
- Interactive controls retain their accessible names and minimum touch areas even
  when their visual labels use the compact control scale.

This split keeps the text people came to read fully adjustable while keeping the
reader operable at the largest in-app setting.

## References

- [ADA.gov small entity compliance guide](https://www.ada.gov/resources/small-entity-compliance-guide/)
- [WCAG 2.1, Success Criterion 1.4.4: Resize Text](https://www.w3.org/TR/WCAG21/#resize-text)
- [WCAG 2.1, Success Criterion 1.4.10: Reflow](https://www.w3.org/TR/WCAG21/#reflow)
- [WCAG 2.1 standard](https://www.w3.org/TR/WCAG21/)
