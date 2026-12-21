import { comingSabbath } from './coming-sabbath.mjs';

const API_BASE_URL =
  process.env.BULLETIN_API_URL ||
  'https://script.google.com/macros/s/AKfycbxN9zD_y3s3KcdXlT0RTbtRQPRlsVPcQJYPCuKXlArqrBEmrwKikAgkZjqKmtwrHnJR_Q/exec';
const TEST_DATE = process.env.BULLETIN_TEST_DATE || comingSabbath();

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const assertString = (value, path) => {
  assert(typeof value === 'string', `${path} must be a string`);
};

const assertMetadataTranslations = (value, path) => {
  assert(value && typeof value === 'object', `${path} must be an object`);
  for (const language of ['en', 'zh', 'zh-cn', 'es']) {
    assertString(value[language], `${path}.${language}`);
  }
};

const assertBilingual = (value, path) => {
  assert(value && typeof value === 'object', `${path} must be an object`);
  assertString(value.english, `${path}.english`);
  assertString(value.chinese, `${path}.chinese`);
};

const forbiddenKeyPattern = /(email|timestamp)/i;
const assertNoPrivateKeys = (value, path = 'response') => {
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    assert(!forbiddenKeyPattern.test(key), `${path}.${key} must not be public`);
    assertNoPrivateKeys(child, `${path}.${key}`);
  }
};

const safeRosterValues = new Set([
  '',
  '-',
  'choir',
  'name withheld',
  'n/a',
  'na',
  'none',
  'open',
  'tbd',
  'vacant',
]);
const latinNamePattern = /^[A-Za-z\u00C0-\u024F.'’-]+(?: [A-Za-z\u00C0-\u024F]\.)?$/;

const assertPrivateRosterValue = (value, path) => {
  assertString(value, path);
  if (safeRosterValues.has(value.toLowerCase())) return;

  const people = value.split(/\s*(?:\/|&|\+|\band\b)\s*/i);
  assert(
    people.every(
      (person) =>
        safeRosterValues.has(person.toLowerCase()) || latinNamePattern.test(person),
    ),
    `${path} must contain only a Latin first name, First L., or a privacy placeholder`,
  );
};

const assertLocation = (location, path, rosterFields) => {
  assert(location && typeof location === 'object', `${path} must be an object`);
  assertBilingual(location.hymnOfPraise, `${path}.hymnOfPraise`);
  assertBilingual(location.sermonTitle, `${path}.sermonTitle`);
  assertBilingual(location.hymnOfResponse, `${path}.hymnOfResponse`);
  assertString(location.bibleVerses, `${path}.bibleVerses`);
  // Weekly Data's announcements (#562), each in English, Chinese and Spanish.
  // Until that script is deployed the field is a blank string, so either passes.
  if (Array.isArray(location.announcements)) {
    location.announcements.forEach((announcement, index) => {
      const item = `${path}.announcements[${index}]`;
      assertString(announcement?.english, `${item}.english`);
      assertString(announcement?.chinese, `${item}.chinese`);
      assertString(announcement?.spanish, `${item}.spanish`);
    });
  } else if (location.announcements !== undefined) {
    assertString(location.announcements, `${path}.announcements`);
  }

  for (const field of rosterFields) {
    assertPrivateRosterValue(location[field], `${path}.${field}`);
  }
};

// client=check: the API doesn't take this check for an older app (#580).
const response = await fetch(`${API_BASE_URL}?date=${encodeURIComponent(TEST_DATE)}&client=check`, {
  headers: { Accept: 'application/json' },
  signal: AbortSignal.timeout(45_000),
});

assert(response.ok, `Bulletin API returned HTTP ${response.status}`);
const contentType = response.headers.get('content-type') || '';
assert(contentType.includes('application/json'), 'Bulletin API must return JSON');

const payload = await response.json();
assert(payload?.ok === true, `Bulletin API error: ${payload?.error || 'unknown error'}`);
assert(payload.bulletin?.date === TEST_DATE, 'Bulletin date does not match the request');
// The API gives the bulletin without its schedule rather than an error (#963),
// so a broken Sabbath Calendar still fails this check.
assert(!payload.bulletin.scheduleNotSet, `The Sabbath Calendar has no schedule for ${TEST_DATE}`);

for (const field of ['quarter', 'specialRemark', 'tithePurpose', 'pastorTravel']) {
  assertString(payload.bulletin[field], `bulletin.${field}`);
}
for (const field of ['specialRemark', 'tithePurpose', 'pastorTravel']) {
  assertMetadataTranslations(
    payload.bulletin.metadataTranslations[field],
    `bulletin.metadataTranslations.${field}`,
  );
}

assertLocation(payload.bulletin.queens, 'bulletin.queens', [
  'sermon',
  'translation',
  'chineseTeacher',
  'englishTeacher',
  'youthTeacher',
  'kidsTeacher',
  'chairPastoralPrayer',
  'specialMusic',
  'offeringPrayer',
  'pianist',
  'ssChair',
  'ssOpeningPrayer',
  'closingPrayer',
  'flowerOffering',
]);
assertLocation(payload.bulletin.brooklyn, 'bulletin.brooklyn', [
  'sermon',
  'chairPastoralPrayer',
  'offeringPrayer',
  'technician',
  'encouragement',
  'sabbathSchool',
]);
assertNoPrivateKeys(payload);

console.log(`Bulletin integration passed for ${TEST_DATE} with one read-only request.`);
