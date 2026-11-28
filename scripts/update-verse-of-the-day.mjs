#!/usr/bin/env node
// Refreshes the copy of HelloAO's verse of the day list that ships with the app
// (assets/verse-of-the-day/verses.json, #858). The daily dependency monitor
// (test/integration/external-dependencies.mjs) fails when HelloAO's list no
// longer matches this copy; run this, review the diff, and run the tests.
//
//   npm run update:verse-of-the-day
//   npm run update:verse-of-the-day -- --file <a verses.json already downloaded>
//
// HelloAO only adds or removes verses from a year that hasn't started yet, so
// a refresh never changes a day that has passed.

import { readFile, writeFile } from 'node:fs/promises';

export const VERSES_URL = 'https://bible.helloao.org/api/d/verse-of-the-day/verses.json';
export const BUNDLED_PATH = 'assets/verse-of-the-day/verses.json';

/** Checks the list's shape, so a broken download never replaces the copy. */
export function checkVerseOfTheDayList(data) {
  const fail = (message) => {
    throw new Error(`Not HelloAO's verse of the day list: ${message}`);
  };
  if (data?.dataset?.id !== 'verse-of-the-day') fail('its dataset id is not verse-of-the-day');
  if (!Array.isArray(data.verses) || data.verses.length < 366) fail('it has fewer than 366 verses');
  for (const verse of data.verses) {
    if (
      !/^[1-3]?[A-Z]{2,3}$/.test(verse?.book) ||
      !Number.isInteger(verse.chapter) ||
      !Number.isInteger(verse.verse) ||
      (verse.endVerse !== undefined && !(Number.isInteger(verse.endVerse) && verse.endVerse > verse.verse)) ||
      !Array.isArray(verse.categories) ||
      verse.categories.length === 0
    ) {
      fail(`an entry isn't a verse with categories: ${JSON.stringify(verse)}`);
    }
  }
  if (!Array.isArray(data.holidays)) fail('it has no holidays');
  for (const holiday of data.holidays) {
    const fixed = Number.isInteger(holiday?.month) && Number.isInteger(holiday?.day);
    const moving = Array.isArray(holiday?.dates) && holiday.dates.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
    if (typeof holiday?.id !== 'string' || fixed === moving) fail(`a holiday has no date: ${JSON.stringify(holiday)}`);
  }
  return data;
}

/** One verse or holiday to a line, so a refresh's diff shows what changed. */
export function formatVerseOfTheDayList(data) {
  const lines = (items) => items.map((item) => `    ${JSON.stringify(item)}`).join(',\n');
  return `{
  "dataset": ${JSON.stringify(data.dataset)},
  "verses": [
${lines(data.verses)}
  ],
  "holidays": [
${lines(data.holidays)}
  ]
}
`;
}

const main = async () => {
  const fileIndex = process.argv.indexOf('--file');
  let text;
  if (fileIndex !== -1) {
    text = await readFile(process.argv[fileIndex + 1], 'utf8');
  } else {
    const response = await fetch(VERSES_URL);
    if (!response.ok) throw new Error(`${VERSES_URL} returned HTTP ${response.status}`);
    text = await response.text();
  }
  const data = checkVerseOfTheDayList(JSON.parse(text));
  await writeFile(BUNDLED_PATH, formatVerseOfTheDayList(data));
  console.log(`Wrote ${data.verses.length} verses and ${data.holidays.length} holidays to ${BUNDLED_PATH}.`);
};

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
