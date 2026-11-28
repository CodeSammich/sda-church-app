import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * New Member & Visitor's two short paths (#823, Option C): a visitor's and a
 * new member's, each a few steps in order, every one opening a page. The order
 * suggests; it never locks a step.
 */
export type NewcomerPathId = 'visiting' | 'new-here';

export type NewcomerStepId =
  | 'first-visit'
  | 'sabbath'
  | 'team'
  | 'fellowship'
  | 'bible'
  | 'about-sda'
  | 'joining'
  | 'locations';

export const NEWCOMER_PATHS: Readonly<Record<NewcomerPathId, readonly NewcomerStepId[]>> = {
  // Can I come and what will it be like, why Saturday, who are they, and
  // what goes on.
  visiting: ['first-visit', 'sabbath', 'team', 'fellowship'],
  // What goes on through the week, what we read, what we believe, how to
  // belong, and where it all began.
  'new-here': ['fellowship', 'bible', 'about-sda', 'joining', 'locations'],
};

export const NEWCOMER_PATH_IDS = Object.keys(NEWCOMER_PATHS) as NewcomerPathId[];

const STEP_IDS = new Set<string>(Object.values(NEWCOMER_PATHS).flat());

/**
 * What's kept, on the phone only: the path last chosen and the steps already
 * opened. No dates, no counts, no account, and nothing sent anywhere. A step
 * is one page, so Fellowships, on both paths, is visited once for both.
 */
export interface NewcomerProgress {
  path: NewcomerPathId;
  visited: readonly NewcomerStepId[];
}

export const NEWCOMER_PATH_STORAGE_KEY = 'newcomer-path';

/** The page before anything is chosen: the visitor's path, so it's never blank. */
export const EMPTY_NEWCOMER_PROGRESS: NewcomerProgress = { path: 'visiting', visited: [] };

const isPathId = (value: unknown): value is NewcomerPathId =>
  typeof value === 'string' && (NEWCOMER_PATH_IDS as string[]).includes(value);

/** Reads saved progress, keeping what it understands and dropping the rest. */
export const parseNewcomerProgress = (raw: string | null): NewcomerProgress => {
  if (!raw) return EMPTY_NEWCOMER_PROGRESS;
  try {
    const value = JSON.parse(raw) as Partial<Record<keyof NewcomerProgress, unknown>>;
    const visited = Array.isArray(value?.visited)
      ? [...new Set(value.visited.filter((step): step is NewcomerStepId => typeof step === 'string' && STEP_IDS.has(step)))]
      : [];
    return { path: isPathId(value?.path) ? value.path : EMPTY_NEWCOMER_PROGRESS.path, visited };
  } catch {
    return EMPTY_NEWCOMER_PROGRESS;
  }
};

/** How many of a path's steps have been opened. */
export const countVisitedSteps = (path: NewcomerPathId, visited: readonly NewcomerStepId[]) =>
  NEWCOMER_PATHS[path].filter((step) => visited.includes(step)).length;

/** The first of a path's steps not yet opened, in its order, or null once all are. */
export const getNextStep = (path: NewcomerPathId, visited: readonly NewcomerStepId[]) =>
  NEWCOMER_PATHS[path].find((step) => !visited.includes(step)) ?? null;

let progress: NewcomerProgress | undefined;
let loading: Promise<NewcomerProgress> | null = null;
// Steps opened since New Member & Visitor last showed, for their check mark
// to pop in when the reader comes back to it, once.
const unseen = new Set<NewcomerStepId>();

const save = (next: NewcomerProgress) => {
  progress = next;
  AsyncStorage.setItem(NEWCOMER_PATH_STORAGE_KEY, JSON.stringify(next)).catch((error) =>
    console.warn('Could not save New Member & Visitor progress:', error),
  );
  return next;
};

/** The progress already read, if it has been, so the page can open on it at once. */
export const peekNewcomerProgress = (): NewcomerProgress | undefined => progress;

/** Reads the saved progress once; later calls get what's in memory. */
export const loadNewcomerProgress = () => {
  if (progress) return Promise.resolve(progress);
  loading ??= AsyncStorage.getItem(NEWCOMER_PATH_STORAGE_KEY)
    .then((raw) => parseNewcomerProgress(raw))
    .catch((error) => {
      console.warn('Could not read New Member & Visitor progress:', error);
      return EMPTY_NEWCOMER_PROGRESS;
    })
    .then((read) => {
      // A step opened while it was being read is newer.
      progress ??= read;
      return progress;
    });
  return loading;
};

/** Notes that a step's page was opened. Nothing else depends on it. */
export const markNewcomerStepVisited = async (step: NewcomerStepId) => {
  const current = await loadNewcomerProgress();
  if (current.visited.includes(step)) return current;
  unseen.add(step);
  return save({ ...current, visited: [...current.visited, step] });
};

/** Remembers which path the reader chose, for the next time the page opens. */
export const chooseNewcomerPath = async (path: NewcomerPathId) => {
  const current = await loadNewcomerProgress();
  return current.path === path ? current : save({ ...current, path });
};

/** Start again: forgets the steps opened, and keeps the path. */
export const clearNewcomerSteps = async () => {
  const current = await loadNewcomerProgress();
  unseen.clear();
  return save({ ...current, visited: [] });
};

/**
 * The steps opened since the page last showed, which it marks with a short
 * movement, once. Taking them forgets them.
 */
export const takeUnseenNewcomerSteps = (): NewcomerStepId[] => {
  const steps = [...unseen];
  unseen.clear();
  return steps;
};

/** Forgets everything in memory, for tests. */
export const resetNewcomerPathForTests = () => {
  progress = undefined;
  loading = null;
  unseen.clear();
};
