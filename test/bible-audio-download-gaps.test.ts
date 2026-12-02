import {
  BIBLE_AUDIO_DOWNLOAD_NARRATORS,
  getBibleAudioDownloadUrls,
  getBibleAudioScopeBooks,
  getDownloadableBibleAudioNarrator,
  hasRoomForBibleAudio,
} from '@/services/BibleAudioDownloads';
import { Platform } from 'react-native';
import { mockDisk } from './helpers/file-system-mock';

// Cases mutation testing (#600, area 5) showed unchecked in the Bible audio downloads' lookups.

describe('which chapters can be downloaded, and from where', () => {
  it('has addresses for every downloadable narrator, for a chapter in range only', () => {
    for (const narrator of BIBLE_AUDIO_DOWNLOAD_NARRATORS) {
      const urls = getBibleAudioDownloadUrls(narrator, 'PSA', 150);
      expect(urls.length).toBeGreaterThan(0);
      expect(urls.every((url) => /^https:\/\//.test(url))).toBe(true);
      expect(getBibleAudioDownloadUrls(narrator, 'PSA', 1).length).toBeGreaterThan(0);
      expect(getBibleAudioDownloadUrls(narrator, 'PSA', 151)).toEqual([]);
      expect(getBibleAudioDownloadUrls(narrator, 'PSA', 0)).toEqual([]);
      expect(getBibleAudioDownloadUrls(narrator, 'PSA', 1.5)).toEqual([]);
      expect(getBibleAudioDownloadUrls(narrator, 'PSA', Number.NaN)).toEqual([]);
      expect(getBibleAudioDownloadUrls(narrator, 'NOPE', 1)).toEqual([]);
      expect(getBibleAudioDownloadUrls(narrator, 'JUD', 1).length).toBeGreaterThan(0);
      expect(getBibleAudioDownloadUrls(narrator, 'JUD', 2)).toEqual([]);
    }
  });

  it('has none for a narrator that cannot be downloaded', () => {
    expect(getBibleAudioDownloadUrls('gilbert', 'GEN', 1)).toEqual([]);
    expect(getBibleAudioDownloadUrls('', 'GEN', 1)).toEqual([]);
  });

  it('names a downloadable narrator only on a phone, and only for a reader that has sizes', () => {
    expect(getDownloadableBibleAudioNarrator('BSB', 'souer')).toBeTruthy();
    expect(getDownloadableBibleAudioNarrator('BSB', undefined)).toBeNull();
    expect(getDownloadableBibleAudioNarrator('BSB', '')).toBeNull();
    const original = Platform.OS;
    Platform.OS = 'web';
    try {
      expect(getDownloadableBibleAudioNarrator('BSB', 'souer')).toBeNull();
    } finally {
      Platform.OS = original;
    }
  });
});

describe('which books a download covers', () => {
  it('lists the books of a book, section, testament, or the whole Bible, and none for an unknown one', () => {
    expect(getBibleAudioScopeBooks({ kind: 'book', bookId: 'JUD' })).toEqual(['JUD']);
    expect(getBibleAudioScopeBooks({ kind: 'book', bookId: 'NOPE' })).toEqual([]);
    expect(getBibleAudioScopeBooks({ kind: 'section', sectionId: 'nope' })).toEqual([]);
    const old = getBibleAudioScopeBooks({ kind: 'testament', testament: 'old' } as never);
    const added = getBibleAudioScopeBooks({ kind: 'testament', testament: 'new' } as never);
    const all = getBibleAudioScopeBooks({ kind: 'bible' });
    expect(old[0]).toBe('GEN');
    expect(added[0]).toBe('MAT');
    expect(all).toEqual([...old, ...added]);
    expect(all).toHaveLength(66);
  });
});

describe('room for a download', () => {
  it('leaves 500 MB free, to the byte', () => {
    mockDisk.availableBytes = 1_500_000_000;
    expect(hasRoomForBibleAudio(1_000_000_000)).toBe(true);
    expect(hasRoomForBibleAudio(1_000_000_001)).toBe(false);
  });
});
