import { useEffect, useState } from 'react';

import type { AudioPositionStore } from '@/services/BibleAudioStatusUpdates';
import { getWordAtAudioTime, type VerseWordTimes, type WordBeingRead } from '@/services/BibleWordByWord';

/**
 * How long to go on from the player's last report without a new one. It
 * reports about once a second, so a longer silence means the audio is waiting.
 */
const LONGEST_GUESS_MS = 1_500;

export interface VerseReading {
  position: AudioPositionStore;
  times: VerseWordTimes;
  /** Whether sound is coming out: not paused, and not waiting to load. */
  audible: boolean;
}

/**
 * The word of a verse being said aloud, or null when it isn't this verse's
 * turn (`reading` is null). The player reports its position only about once a
 * second, too seldom to follow words, and asking for more reports would redraw
 * more than this. So between reports it counts on from the last one, and wakes
 * only when the word changes.
 */
export function useWordBeingRead(reading: VerseReading | null): WordBeingRead {
  const [word, setWord] = useState<WordBeingRead>(null);
  const position = reading?.position;
  const times = reading?.times;
  const audible = reading?.audible ?? false;
  useEffect(() => {
    if (!position || !times) {
      setWord(null);
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    let reportedAt = Date.now();
    const show = () => {
      clearTimeout(timer);
      const since = audible ? Math.min(Date.now() - reportedAt, LONGEST_GUESS_MS) : 0;
      const now = position.get() + since;
      const { word: current, until } = getWordAtAudioTime(times, now / 1000);
      setWord(current);
      if (!audible || until === null) return;
      const wait = until * 1000 - now;
      if (since + wait <= LONGEST_GUESS_MS) timer = setTimeout(show, Math.max(wait, 16));
    };
    show();
    const stop = position.subscribe(() => {
      reportedAt = Date.now();
      show();
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [position, times, audible]);
  return word;
}
