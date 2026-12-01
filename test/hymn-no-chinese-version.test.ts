import { createElement } from 'react';

import { createHymnRowStyles, HymnRow } from '@/features/hymnal/HymnRow';
import { hasNoChineseVersion } from '@/features/hymnal/Hymnals';
import { resolveBulletinHymnPresentation } from '@/services/BulletinHymnalService';
import { renderWithPreferences } from './helpers/render-preferences';

// A hymn with no Chinese version says so, on the hymn page and in the
// Chinese bulletin (#839), where it used to stay English with no reason given.

describe('a hymn with no Chinese version (#839)', () => {
  it('is one the church\'s 1985 ↔ 505 sheet marks with an asterisk', () => {
    // 100, Great Is Thy Faithfulness: an asterisk on the sheet.
    expect(hasNoChineseVersion('sdah-1985-en', 100)).toBe(true);
    // 12 is 505's 16.
    expect(hasNoChineseVersion('sdah-1985-en', 12)).toBe(false);
    // The sheet doesn't list 3, so it may have one: nothing is said.
    expect(hasNoChineseVersion('sdah-1985-en', 3)).toBe(false);
    // A Chinese hymn is its own Chinese version.
    expect(hasNoChineseVersion('chinese-hymnal-505', 100)).toBe(false);
  });

  it('is flagged for a Chinese reader of the bulletin, who gets the English title', () => {
    const hymn = { english: 'AH 100 Great Is Thy Faithfulness', chinese: '' };
    for (const language of ['zh', 'zh-cn']) {
      expect(resolveBulletinHymnPresentation(hymn, language)).toEqual(
        expect.objectContaining({ displayText: '100. Great Is Thy Faithfulness', noChineseVersion: true }),
      );
    }
    expect(resolveBulletinHymnPresentation(hymn, 'en').noChineseVersion).toBeUndefined();
    // One with a Chinese version shows it instead.
    expect(
      resolveBulletinHymnPresentation({ english: 'AH 12 Joyful, Joyful, We Adore Thee', chinese: '' }, 'zh'),
    ).not.toHaveProperty('noChineseVersion');
  });

  it('says so on the hymn page, in words with no border, where the Chinese chip would be', async () => {
    const row = (hymn: { number: number; title: string }) =>
      createElement(HymnRow, {
        key: hymn.number,
        hymnalId: 'sdah-1985-en',
        hymn,
        highlighted: true,
        labels: {
          hymnTitle: (_hymnalId, title) => title,
          opensOnWebPage: () => '',
          withSinging: 'With singing',
          pianoOnly: 'Piano only',
          youtubeHint: '',
          scriptureHint: '',
          scriptureReference: (_hymnalId, reference) => reference,
          crossReference: (_hymnalId, number) => `Chinese 505 · ${number}`,
          crossReferenceLabel: () => '',
          crossReferenceHint: '',
          noChineseVersion: 'No Chinese version',
        },
        styles: createHymnRowStyles(1, 1, false),
        onOpenScripture: jest.fn(),
        onOpenCrossReference: jest.fn(),
      });
    const screen = await renderWithPreferences(
      createElement(
        'View',
        null,
        row({ number: 100, title: 'Great Is Thy Faithfulness' }),
        row({ number: 12, title: 'Joyful, Joyful, We Adore Thee' }),
      ),
    );
    expect(screen.getAllByText('No Chinese version')).toHaveLength(1);
    expect(screen.getByText('Chinese 505 · 16')).toBeTruthy();
  });
});
