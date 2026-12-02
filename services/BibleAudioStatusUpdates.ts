import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { getBibleAudioStatus, subscribeBibleAudioStatus } from './BibleAudioPlayer';
import type { BibleAudioChapterIdentity, BibleAudioStatus } from './BibleAudioPlayer.types';

/*
 * The player reports its status about once a second while it plays, and the
 * Bible page is large. Redrawing all of it for each report kept JavaScript
 * busy enough that its menus could open late, or not at all for a while
 * (#906). So the page redraws only when something other than the time
 * changes, and the time goes to the few things that show it.
 */

const sameChapter = (a?: BibleAudioChapterIdentity, b?: BibleAudioChapterIdentity) =>
  a === b ||
  (!!a &&
    !!b &&
    a.translationId === b.translationId &&
    a.bookId === b.bookId &&
    a.chapter === b.chapter);

/** Whether two statuses differ only in their time. */
export const differOnlyInTime = (a: BibleAudioStatus, b: BibleAudioStatus) =>
  a.playing === b.playing &&
  a.isBuffering === b.isBuffering &&
  a.isLoaded === b.isLoaded &&
  a.didJustFinish === b.didJustFinish &&
  a.activeSourceUrl === b.activeSourceUrl &&
  (a.error ?? null) === (b.error ?? null) &&
  a.interruptionCount === b.interruptionCount &&
  a.duration > 0 === b.duration > 0 &&
  sameChapter(a.activeChapter, b.activeChapter);

/**
 * The player's status, as state that changes only when more than the time
 * does. `onEveryStatus` gets every status the player reports, the time
 * included, without a redraw, and once with the status as the page mounts.
 * The second value holds the newest status.
 */
export function useBibleAudioShownStatus<Player>(
  player: Player,
  onEveryStatus: (status: BibleAudioStatus) => void,
) {
  const onEveryStatusRef = useRef(onEveryStatus);
  onEveryStatusRef.current = onEveryStatus;
  const [initial] = useState(() => getBibleAudioStatus(player as never) as BibleAudioStatus);
  const latest = useRef(initial);
  const shownRef = useRef(initial);
  const [shown, setShown] = useState(initial);
  useEffect(() => {
    const take = (status: BibleAudioStatus) => {
      latest.current = status;
      if (!differOnlyInTime(shownRef.current, status)) {
        // The same chapter keeps its object, so that what follows it doesn't
        // run again for a pause.
        const next = sameChapter(shownRef.current.activeChapter, status.activeChapter)
          ? { ...status, activeChapter: shownRef.current.activeChapter }
          : status;
        shownRef.current = next;
        setShown(next);
      }
      onEveryStatusRef.current(status);
    };
    take(getBibleAudioStatus(player as never) as BibleAudioStatus);
    return subscribeBibleAudioStatus(player as never, take as never);
  }, [player]);
  return [shown, latest] as const;
}

/** Where the audio is, in milliseconds, kept out of React state. */
export interface AudioPositionStore {
  get: () => number;
  set: (millis: number) => void;
  subscribe: (listener: () => void) => () => void;
}

export const createAudioPositionStore = (): AudioPositionStore => {
  let millis = 0;
  const listeners = new Set<() => void>();
  return {
    get: () => millis,
    set: (next) => {
      if (next === millis) return;
      millis = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};

/**
 * What `select` makes of the position. The component redraws only when that
 * changes, so `select` should give a number, a string or null.
 */
export const useFromAudioPosition = <T>(store: AudioPositionStore, select: (millis: number) => T) =>
  useSyncExternalStore(
    store.subscribe,
    () => select(store.get()),
    () => select(store.get()),
  );

/** Draws `children` with the position, redrawing only them as it moves. */
export function AudioPositionView({
  store,
  children,
}: Readonly<{ store: AudioPositionStore; children: (millis: number) => ReactNode }>) {
  return children(useFromAudioPosition(store, (millis) => millis));
}
