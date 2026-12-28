import { WORD_BY_WORD_AUDIO_URLS } from '@/constants/WordByWordAudioManifest';
import { WORD_BY_WORD_READER, getChurchHostedAudioLinks } from '@/services/BibleAudioSources';
import { fetchBooks } from '@/services/BibleService';

const ASSET_URL_PATTERN =
  /^https:\/\/assets\.adventistconnect\.org\/newyork2\/\d{4}\/\d{2}\/\d+\/([1-3a-z][a-z]{2}-\d{2,3}\.mp3)$/;

describe('the word-by-word recording’s addresses (#935)', () => {
  const entries = Object.entries(WORD_BY_WORD_AUDIO_URLS);

  it("points only at the church's Adventist Connect copies, each once", () => {
    expect(entries.length).toBeGreaterThan(0);
    for (const [filename, url] of entries) {
      expect(ASSET_URL_PATTERN.exec(url)?.[1]).toBe(filename);
    }
    expect(new Set(Object.values(WORD_BY_WORD_AUDIO_URLS)).size).toBe(entries.length);
  });

  it('has every chapter of a book or none, so a book never changes voices part way', async () => {
    let chapters = 0;
    for (const { id, numberOfChapters } of await fetchBooks('cmn_cuv_eng')) {
      const hosted = Array.from({ length: numberOfChapters }, (_, index) =>
        getChurchHostedAudioLinks('cmn_cuv_eng', id, index + 1)[WORD_BY_WORD_READER]?.length === 1,
      );
      expect({ id, hosted: new Set(hosted).size }).toEqual({ id, hosted: 1 });
      chapters += hosted.filter(Boolean).length;
    }
    // Every address belongs to a chapter that exists.
    expect(chapters).toBe(entries.length);
  });
});
