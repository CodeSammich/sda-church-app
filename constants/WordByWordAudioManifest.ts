/**
 * Where each chapter of the word-by-word recording (#935) is hosted, by its
 * file name in the recording's release, such as `jhn-03.mp3` for John 3.
 *
 * It's empty until the recordings are uploaded (Hosting, in
 * docs/feature_designs/word_by_word_english.md). A chapter that isn't here
 * plays the CUV's other recordings, which read the same text.
 */
export const WORD_BY_WORD_AUDIO_URLS: Readonly<Record<string, string>> = Object.freeze({});
