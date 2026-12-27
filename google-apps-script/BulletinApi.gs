/**
 * Bulletin API for the SDA Church mobile app.
 * Canonical source:
 * https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/blob/main/google-apps-script/BulletinApi.gs
 *
 * Deployment settings:
 *   Type: Web app
 *   Execute as: Me (the deploying account)
 *   Who has access: Anyone
 *
 * Production endpoint:
 * https://script.google.com/macros/s/AKfycbxN9zD_y3s3KcdXlT0RTbtRQPRlsVPcQJYPCuKXlArqrBEmrwKikAgkZjqKmtwrHnJR_Q/exec
 *
 * Example request: append ?date=<a Sabbath within two weeks back or 120 days
 * ahead, as YYYY-MM-DD> to the production endpoint.
 */

var CONFIG = Object.freeze({
  scheduleSheetName: 'Sabbath Calendar',
  // Replaced the 'Sabbath Sermon Data' tab in #558.
  intakeSheetName: 'Weekly Data',
  cacheSeconds: 120,
  // Bump when the public bulletin shape or source contract changes so cached
  // pre-migration responses do not hide newly added roster fields.
  cacheVersion: 'v9',
  // A machine translation is cached for up to this long, CacheService's
  // longest, so an announcement is translated a few times a day, not per
  // request.
  translationCacheSeconds: 21600,
  dateHeaders: ['Date', 'Service Date', 'Sabbath Date', 'What date is this Sabbath?'],
  // The public API answers only for Sabbaths near today, so the roster's
  // history can't be read week by week. The app asks for this Sabbath and the
  // next; the margins cover a phone with the wrong date and the API checks,
  // which look a few months ahead. The printed bulletin doesn't go through
  // doGet, so it can still be made for any date.
  publicDaysBack: 14,
  publicDaysAhead: 120,
  unavailableMessage: 'The bulletin is unavailable right now. Please try again later.',
});

// The order is intentional: it disambiguates the duplicated Queens/Brooklyn
// headers in the spreadsheet.
var COLUMN_SCHEMA = Object.freeze([
  { header: 'Date', path: ['date'] },
  { header: 'Quarter', path: ['quarter'] },
  { header: 'Special Remark', path: ['specialRemark'] },
  { header: 'Tithe Purpose', path: ['tithePurpose'] },
  { header: 'Pastor Travel', path: ['pastorTravel'] },
  { header: 'Announcements', path: ['announcements'] },
  { header: 'Sunset Time', path: ['sunsetTime'] },
  { header: 'Queens Sermon', path: ['queens', 'sermon'], person: true },
  { header: 'Translation', path: ['queens', 'translation'], person: true },
  { header: 'Chinese Teacher', path: ['queens', 'chineseTeacher'], person: true },
  { header: 'English Teacher', path: ['queens', 'englishTeacher'], person: true },
  { header: 'Youth Teacher', path: ['queens', 'youthTeacher'], person: true },
  { header: 'Kids Teacher', path: ['queens', 'kidsTeacher'], person: true },
  {
    header: 'Chair/Pastoral Prayer',
    path: ['queens', 'chairPastoralPrayer'],
    person: true,
  },
  { header: 'Special Music', path: ['queens', 'specialMusic'], person: true },
  { header: 'Offering Prayer', path: ['queens', 'offeringPrayer'], person: true },
  { header: 'Pianist', path: ['queens', 'pianist'], person: true },
  { header: 'SS Chair', path: ['queens', 'ssChair'], person: true },
  {
    header: 'SS Opening Prayer',
    path: ['queens', 'ssOpeningPrayer'],
    person: true,
  },
  // Keep `closingPrayer` in the public object for backwards compatibility;
  // the spreadsheet header makes its Sabbath School role explicit.
  { header: 'SS Closing Prayer', path: ['queens', 'closingPrayer'], person: true },
  { header: 'Flower Offering', path: ['queens', 'flowerOffering'], person: true },
  { header: 'Brooklyn Sermon', path: ['brooklyn', 'sermon'], person: true },
  {
    header: 'Chair/Pastoral Prayer',
    path: ['brooklyn', 'chairPastoralPrayer'],
    person: true,
  },
  { header: 'Offering Prayer', path: ['brooklyn', 'offeringPrayer'], person: true },
  { header: 'Technician', path: ['brooklyn', 'technician'], person: true },
  { header: 'Encouragement', path: ['brooklyn', 'encouragement'], person: true },
  { header: 'Sabbath School', path: ['brooklyn', 'sabbathSchool'], person: true },
]);

var SAFE_SINGLE_VALUES = Object.freeze([
  'choir',
  'tbd',
  'n/a',
  'na',
  'none',
  'vacant',
  'open',
  '-',
]);

var PRIVATE_NAME_PLACEHOLDER = 'Name withheld';

// The hymns a week gets when its row leaves the cell blank (user, 2026-11-06).
// Each is filed and looked up like a typed entry, so the printed bulletin finds
// its Chinese title, and the app its Chinese hymnal number. A location with
// nothing else in it gets none, so it stays empty: an empty Brooklyn shows the
// app's joint-service note. The Hymn of Praise is picked for each week from
// a short list of well-known praise hymns (getWeeklyHymnOfPraise_, #948); AH 1
// is only its fallback when HymnalData.gs is missing.
var DEFAULT_SERVICE_HYMNS = Object.freeze({
  hymnOfPraise: 'AH 1 Praise to the Lord',
  hymnOfResponse: 'AH 348 The Church Has One Foundation',
});

// The hymns a blank Hymn of Praise is picked from (#948): well-known praise
// and worship hymns, by their 1985 SDA Hymnal number, with nothing seasonal or
// for one occasion (Christmas, Easter, Communion, baptism, weddings, funerals,
// evening or close of worship). Each must have a twin in the 505 Chinese
// Hymnal, with a title in both, so it prints in both languages; one that
// doesn't is left out, and test/apps-script-hymnal-data.test.ts fails. With
// 22 hymns, each comes back about every five months.
var WEEKLY_HYMN_OF_PRAISE_NUMBERS = Object.freeze([
  1, 12, 27, 43, 71, 73, 83, 88, 92, 103, 191,
  223, 229, 240, 249, 250, 334, 341, 462, 506, 559, 565,
]);

// The order the weekly Hymn of Praise walks, one hymn a week. Changing the
// seed, or the list, reshuffles every week's pick, past and future.
var WEEKLY_HYMN_OF_PRAISE_SEED = 948;

var weeklyHymnOfPraiseOrder_ = null;

// The listed hymns that have a title in both hymnals, as "AH 73 Holy, Holy,
// Holy", in a fixed shuffled order. The data is HymnalData.gs (#619), made on
// every deploy; without it the list is empty.
function getWeeklyHymnOfPraiseOrder_() {
  if (weeklyHymnOfPraiseOrder_) {
    return weeklyHymnOfPraiseOrder_;
  }
  var data = typeof BULLETIN_HYMNAL_DATA !== 'undefined' ? BULLETIN_HYMNAL_DATA : {};
  var englishTitles = data.englishTitles || {};
  var chineseTitles = data.chineseTitles || {};
  var twins = (data.numberMaps && data.numberMaps.englishToChinese) || {};
  var hymns = WEEKLY_HYMN_OF_PRAISE_NUMBERS.filter(function (number) {
    var twin = twins[String(number)];
    return (
      String(englishTitles[String(number)] || '').trim() &&
      twin &&
      twin.length &&
      String(chineseTitles[String(twin[0])] || '').trim()
    );
  }).map(function (number) {
    return 'AH ' + number + ' ' + String(englishTitles[String(number)]).trim();
  });
  // A seeded Fisher–Yates shuffle (mulberry32), the same on every run.
  var state = WEEKLY_HYMN_OF_PRAISE_SEED >>> 0;
  var random = function () {
    state = (state + 0x6d2b79f5) >>> 0;
    var t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (var index = hymns.length - 1; index > 0; index -= 1) {
    var other = Math.floor(random() * (index + 1));
    var swap = hymns[index];
    hymns[index] = hymns[other];
    hymns[other] = swap;
  }
  weeklyHymnOfPraiseOrder_ = hymns;
  return hymns;
}

// The Hymn of Praise for a week with the cell blank (#948): the same for a
// date on every rebuild, so the app, the printed bulletin and the Word doc
// agree, and the next hymn in the shuffled order each week, so no hymn comes
// back until the whole list has been sung. Any day of a week gets its
// Saturday's hymn.
function getWeeklyHymnOfPraise_(isoDate) {
  var hymns = getWeeklyHymnOfPraiseOrder_();
  var match = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!hymns.length || !match) {
    return DEFAULT_SERVICE_HYMNS.hymnOfPraise;
  }
  var days = Math.floor(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86400000,
  );
  // 1970-01-01 was a Thursday, so each week counted here runs Sunday to Saturday.
  var week = Math.floor((days + 4) / 7);
  return hymns[((week % hymns.length) + hymns.length) % hymns.length];
}

// The fields the app's isBulletinLocationEmpty (services/BulletinService.ts)
// counts as content. They're the bulletin's field names, not sheet columns:
// columns are found by their header in row 1, wherever they are (the schemas
// below), so moving one changes nothing here.
// test/apps-script-bulletin-merge.test.ts keeps this list the same as the app's.
var BULLETIN_LOCATION_CONTENT_FIELDS = Object.freeze([
  'hymnOfPraise', 'sermonTitle', 'hymnOfResponse', 'bibleVerses', 'sabbathSchoolHymns',
  'specialMusicTitle', 'sermon', 'chairPastoralPrayer', 'offeringPrayer', 'translation',
  'chineseTeacher', 'englishTeacher', 'youthTeacher', 'kidsTeacher', 'specialMusic',
  'pianist', 'ssChair', 'ssOpeningPrayer', 'closingPrayer', 'flowerOffering',
  'sabbathSchool', 'chair', 'songLeader', 'sabbathMessage', 'sabbathMessageTitle',
  'technician', 'encouragement',
]);

// Weekly Data is the reviewed, staff-managed source for sermon content.
// These headers are intentionally concise so final owners can correct a week's
// content directly without an append-only response workflow.
var BULLETIN_INTAKE_SCHEMA = Object.freeze([
  // The week's announcements, for the app and the printed bulletin alike
  // (#562): one a cell, kept short, in any language, and a second in its own
  // column (#862). buildBulletin_ machine-translates them into every language
  // of BULLETIN_ANNOUNCEMENT_LANGUAGES. Two at most, for brevity.
  { headers: ['Announcement 1', 'Announcements'], path: ['announcementText'], canonicalFirst: true },
  { headers: ['Announcement 2', 'Announcements 2'], path: ['announcementText2'], canonicalFirst: true },
  { headers: ['Bible Verses'], path: ['bibleVerses'] },
  { headers: ['English Sermon Title'], path: ['sermonTitle', 'english'] },
  { headers: ['Chinese Sermon Title'], path: ['sermonTitle', 'chinese'] },
  // One hymn per cell, typed in either language. They're sung again as the
  // closing hymns, so there's no closing-hymn column.
  { headers: ['Sabbath School Hymn 1'], path: ['sabbathSchoolHymns', 0] },
  { headers: ['Sabbath School Hymn 2'], path: ['sabbathSchoolHymns', 1] },
  { headers: ['Sabbath School Hymn 3'], path: ['sabbathSchoolHymns', 2] },
  // One cell each, typed in either language like the Sabbath School hymns,
  // and filed under the language it's written in. The hymnal lookup fills in
  // the other.
  { headers: ['Hymn of Praise'], path: ['hymnOfPraise'], hymn: true },
  // The piece performed. Who performs it is the Sabbath Calendar's Special Music.
  { headers: ['Special Music Title'], path: ['specialMusicTitle'] },
  { headers: ['Hymn of Response'], path: ['hymnOfResponse'], hymn: true },
  // Until #558 each of those had an English and a Chinese column. A tab that
  // still has them is read the same way.
  { headers: ['English Hymn of Praise'], path: ['hymnOfPraise', 'english'] },
  { headers: ['Chinese Hymn of Praise'], path: ['hymnOfPraise', 'chinese'] },
  { headers: ['English Hymn of Response'], path: ['hymnOfResponse', 'english'] },
  { headers: ['Chinese Hymn of Response'], path: ['hymnOfResponse', 'chinese'] },
]);

// The columns each tab should have. Every column is read by its header name,
// wherever it is (#558): a column can be moved, and others added, without
// changing anything here. A missing column leaves only its own field blank,
// and opening the spreadsheet names it (getMissingBulletinColumns_). The
// Sabbath Calendar's roster checks find their columns by name too
// (getSchedulePersonColumns_). Its repeated headers can be named with their
// location, or go by which side of Brooklyn Sermon they're on
// (findScheduleColumn_).
var BULLETIN_SHEET_COLUMNS = Object.freeze({
  'Sabbath Calendar': Object.freeze([
    'Date',
    'Quarter',
    'Special Remark',
    'Tithe Purpose',
    'Pastor Travel',
    'Queens Sermon',
    'Translation',
    'Chinese Teacher',
    'English Teacher',
    'Youth Teacher',
    'Kids Teacher',
    'Chair/Pastoral Prayer',
    'Special Music',
    'Offering Prayer',
    'Pianist',
    'SS Chair',
    'SS Opening Prayer',
    'SS Closing Prayer',
    'Flower Offering',
    'Brooklyn Sermon',
    'Chair/Pastoral Prayer',
    'Offering Prayer',
    'Technician',
    'Encouragement',
    'Sabbath School',
  ]),
  // The announcements, then the speaker's columns, then the hymns in the
  // order they're sung (#558, #562).
  'Weekly Data': Object.freeze([
    'Date',
    'Location',
    'Announcement 1',
    'Announcement 2',
    'Bible Verses',
    'English Sermon Title',
    'Chinese Sermon Title',
    'Sabbath School Hymn 1',
    'Sabbath School Hymn 2',
    'Sabbath School Hymn 3',
    'Hymn of Praise',
    'Special Music Title',
    'Hymn of Response',
  ]),
});

// Older names that still count as an expected column.
var BULLETIN_COLUMN_ALTERNATIVES = Object.freeze({
  'Announcement 1': Object.freeze(['Announcements']),
  'Announcement 2': Object.freeze(['Announcements 2']),
  'Hymn of Praise': Object.freeze(['English Hymn of Praise', 'Chinese Hymn of Praise']),
  'Hymn of Response': Object.freeze(['English Hymn of Response', 'Chinese Hymn of Response']),
});

// Every tab the scripts read, with the tag it carries. Opening the spreadsheet
// tags each tab, and each column in BULLETIN_SHEET_COLUMNS, with developer
// metadata, which stays with a tab or column when it's renamed or moved
// (#580; tagBulletinTabsAndColumns_). A tab or column is found by its name
// first, so one made again under the expected name is the one read. Only when
// nothing has the name does the tag find it under its new name. A tab's
// earlier names, if the code ever renames one, are tried last.
var BULLETIN_TAB_TAG_KEY = 'bulletin.tab';
var BULLETIN_COLUMN_TAG_KEY = 'bulletin.column';
var BULLETIN_TABS = Object.freeze({
  'Sabbath Calendar': Object.freeze({ tag: 'sabbath-calendar', earlierNames: Object.freeze([]) }),
  'Weekly Data': Object.freeze({ tag: 'weekly-data', earlierNames: Object.freeze([]) }),
  'Name Dictionary': Object.freeze({ tag: 'name-dictionary', earlierNames: Object.freeze([]) }),
  Leadership: Object.freeze({ tag: 'leadership', earlierNames: Object.freeze([]) }),
});

// The tab the scripts read as this one, or null.
function getBulletinSheet_(spreadsheet, name) {
  var sheet = spreadsheet.getSheetByName(name);
  var tab = BULLETIN_TABS[name];
  if (sheet || !tab) {
    return sheet;
  }
  var tagged = findBulletinTabTags_(spreadsheet, tab.tag);
  if (tagged.length) {
    return tagged[0].sheet;
  }
  for (var index = 0; index < tab.earlierNames.length; index += 1) {
    sheet = spreadsheet.getSheetByName(tab.earlierNames[index]);
    if (sheet) {
      return sheet;
    }
  }
  return null;
}

function isBulletinTab_(sheet, name) {
  if (!sheet) {
    return false;
  }
  if (sheet.getName() === name) {
    return true;
  }
  if (typeof sheet.getParent !== 'function') {
    return false;
  }
  var found = getBulletinSheet_(sheet.getParent(), name);
  return Boolean(found) && found.getSheetId() === sheet.getSheetId();
}

// The tabs carrying this tag, in tab order, each with its tag. Empty where
// developer metadata can't be read, as in the tests' fake spreadsheets.
function findBulletinTabTags_(spreadsheet, tag) {
  if (typeof spreadsheet.createDeveloperMetadataFinder !== 'function') {
    return [];
  }
  try {
    return spreadsheet
      .createDeveloperMetadataFinder()
      .withKey(BULLETIN_TAB_TAG_KEY)
      .withValue(tag)
      .find()
      .map(function (metadata) {
        return { sheet: metadata.getLocation().getSheet(), metadata: metadata };
      })
      .filter(function (entry) {
        return Boolean(entry.sheet);
      })
      .sort(function (left, right) {
        return left.sheet.getIndex() - right.sheet.getIndex();
      });
  } catch (error) {
    logBulletinTagError_('Could not read the tags of tab ' + tag, error);
    return [];
  }
}

// The tab's tagged columns, each with its 0-based index and its tag.
function findBulletinColumnTags_(sheet) {
  if (typeof sheet.createDeveloperMetadataFinder !== 'function') {
    return [];
  }
  try {
    return sheet
      .createDeveloperMetadataFinder()
      .withKey(BULLETIN_COLUMN_TAG_KEY)
      .find()
      .map(function (metadata) {
        var column = metadata.getLocation().getColumn();
        return column
          ? { index: column.getColumn() - 1, tag: metadata.getValue(), metadata: metadata }
          : null;
      })
      .filter(Boolean);
  } catch (error) {
    logBulletinTagError_('Could not read the column tags of ' + sheet.getName(), error);
    return [];
  }
}

function logBulletinTagError_(message, error) {
  if (typeof Logger !== 'undefined') {
    Logger.log(message + ': ' + error);
  }
}

/**
 * A tab's expected columns. A repeated Sabbath Calendar header is labeled
 * with its location, such as "Brooklyn Offering Prayer". A column's tag is its
 * label in lower case.
 */
function getBulletinExpectedColumns_(sheetName) {
  var expected = BULLETIN_SHEET_COLUMNS[sheetName] || [];
  var isSchedule = sheetName === CONFIG.scheduleSheetName;
  var brooklynStart = expected.indexOf('Brooklyn Sermon');
  var seen = {};
  return expected.map(function (header, index) {
    var occurrence = seen[header] || 0;
    seen[header] = occurrence + 1;
    var location = '';
    if (isSchedule && expected.indexOf(header) !== expected.lastIndexOf(header)) {
      location = index >= brooklynStart ? 'brooklyn' : 'queens';
    }
    var label = location ? (location === 'brooklyn' ? 'Brooklyn ' : 'Queens ') + header : header;
    return {
      header: header,
      location: location,
      occurrence: occurrence,
      label: label,
      tag: normalizeHeader_(label),
    };
  });
}

// Existing column tags survive the announcement header migration.
function bulletinColumnTagMatches_(tag, sheetName, column) {
  return tag === column.tag || (sheetName === CONFIG.intakeSheetName &&
    /^Announcement [12]$/.test(column.header) &&
    (BULLETIN_COLUMN_ALTERNATIVES[column.header] || []).some(function (alias) {
      return normalizeHeader_(alias) === tag;
    }));
}

// Where an expected column is among these headers, by name, or -1.
function findBulletinColumn_(sheetName, headers, column) {
  if (sheetName === CONFIG.intakeSheetName && /^Announcement [12]$/.test(column.header)) {
    return findPreferredHeaderIndex_(headers, [column.header].concat(BULLETIN_COLUMN_ALTERNATIVES[column.header]));
  }
  return sheetName === CONFIG.scheduleSheetName
    ? findScheduleColumn_(headers, column.header, column.location, column.occurrence)
    : findFirstHeaderIndex_(
        headers,
        [column.header].concat(BULLETIN_COLUMN_ALTERNATIVES[column.header] || []),
      );
}

/**
 * A tab's header row as the scripts read it, and the columns read under a new
 * name. An expected column whose name isn't in the row, but whose tag is on a
 * column, was renamed: that column reads as the expected one. Columns named
 * for their location go after the rest, since Brooklyn Sermon decides which
 * side of the row a repeated header is on. When more than one column has an
 * expected column's exact name, such as a second Date added for another
 * fellowship, one is read and the others are left out: a column with data
 * before an empty one, then the tagged one, then the first. A repeated
 * header's copies are compared on their own side. So a new column can't take
 * an existing one's place or its tag. Reads no tags while every expected
 * column has its name once.
 */
function resolveBulletinHeaders_(sheet, sheetName, headers) {
  var effective = headers.slice();
  var renamed = [];
  var duplicates = [];
  var tags = null;
  var expectedTags = {};
  var expectedHeaders = {};
  var columns = getBulletinExpectedColumns_(sheetName);
  columns.forEach(function (column) {
    expectedTags[column.tag] = true;
    expectedHeaders[normalizeHeader_(column.header)] = true;
  });
  var readTags = function () {
    tags = tags || findBulletinColumnTags_(sheet);
    return tags;
  };

  // More than one column with an expected column's exact name: one is read
  // and the others are left out. A repeated header is compared on its own
  // side of Brooklyn Sermon, where it's meant to appear once.
  var breakTie = function (column) {
    var normalized = effective.map(normalizeHeader_);
    var from = 0;
    var to = effective.length;
    var where = '';
    if (column.location) {
      var brooklynStart = normalized.indexOf('brooklyn sermon');
      // Without Brooklyn Sermon the sides go by order, and a header named
      // with its location is found anywhere.
      if (brooklynStart === -1 || normalized.indexOf(normalizeHeader_(column.label)) !== -1) {
        return;
      }
      if (column.location === 'brooklyn') {
        from = brooklynStart;
      } else {
        to = brooklynStart;
      }
      where = column.location === 'brooklyn' ? ' Brooklyn' : ' Queens';
    }
    var wanted = normalizeHeader_(column.header);
    var named = [];
    for (var index = from; index < to; index += 1) {
      if (normalized[index] === wanted) {
        named.push(index);
      }
    }
    if (named.length < 2) {
      return;
    }
    // A column with something in it beats an empty one, such as the empty
    // Weekly Data column an open adds when a rename came before any tag, once
    // the old name is put back.
    var filled = named.filter(function (index) {
      return bulletinColumnHasData_(sheet, index);
    });
    var choices = filled.length ? filled : named;
    var read = choices[0];
    readTags().forEach(function (entry) {
      if (bulletinColumnTagMatches_(entry.tag, sheetName, column) && choices.indexOf(entry.index) !== -1) {
        read = entry.index;
      }
    });
    named.forEach(function (index) {
      if (index !== read) {
        effective[index] = '';
      }
    });
    duplicates.push({
      names: named.length + where + ' columns are named ' + (where ? column.header : column.label),
      column: read + 1,
    });
  };

  // An expected column missing by name is read from the column carrying its
  // tag, unless that column now has another expected column's name.
  var findRenamed = function (column) {
    if (findBulletinColumn_(sheetName, effective, column) !== -1) {
      return;
    }
    readTags().forEach(function (entry) {
      var current = normalizeHeader_(effective[entry.index]);
      if (
        !bulletinColumnTagMatches_(entry.tag, sheetName, column) ||
        entry.index >= effective.length ||
        expectedTags[current] ||
        expectedHeaders[current]
      ) {
        return;
      }
      // Named from the sheet's own header, since a tie may have left this
      // column out under it.
      renamed.push({ label: column.label, header: String(headers[entry.index] || '') });
      effective[entry.index] = column.label;
    });
  };

  var single = columns.filter(function (column) {
    return !column.location;
  });
  var repeated = columns.filter(function (column) {
    return Boolean(column.location);
  });
  single.forEach(breakTie);
  // Puts a renamed Brooklyn Sermon back before the repeated headers look for
  // their side.
  single.forEach(findRenamed);
  repeated.forEach(breakTie);
  // Again for every column, since a tie on a side can leave out a renamed
  // column that took a repeated header's name.
  single.concat(repeated).forEach(findRenamed);
  return { headers: effective, renamed: renamed, duplicates: duplicates };
}

// Whether a column has anything below its header row.
function bulletinColumnHasData_(sheet, index) {
  var rows = sheet.getLastRow() - 1;
  if (rows < 1) {
    return false;
  }
  return sheet
    .getRange(2, index + 1, rows, 1)
    .getDisplayValues()
    .some(function (row) {
      return String(row[0] || '').trim() !== '';
    });
}

// A column's letters, such as C for column 3 or AA for column 27.
function getColumnLetters_(columnNumber) {
  var letters = '';
  for (var number = columnNumber; number > 0; number = Math.floor((number - 1) / 26)) {
    letters = String.fromCharCode(65 + ((number - 1) % 26)) + letters;
  }
  return letters;
}

function getBulletinHeaders_(sheet, sheetName, headers) {
  return resolveBulletinHeaders_(sheet, sheetName, headers).headers;
}

function readBulletinTable_(sheet, sheetName) {
  var table = readTable_(sheet);
  table.headers = getBulletinHeaders_(sheet, sheetName, table.headers);
  return table;
}

/**
 * The expected columns a tab is missing, such as "Weekly Data: Bible Verses",
 * or the tab itself. Order and extra columns don't matter, and a renamed tab
 * or column that still has its tag isn't missing. A repeated Sabbath Calendar
 * header is named with its location.
 */
function getMissingBulletinColumns_(spreadsheet) {
  var missing = [];
  Object.keys(BULLETIN_SHEET_COLUMNS).forEach(function (sheetName) {
    var sheet = getBulletinSheet_(spreadsheet, sheetName);
    if (!sheet) {
      missing.push(sheetName + ' (tab)');
      return;
    }
    var headers = readBulletinTable_(sheet, sheetName).headers;
    getBulletinExpectedColumns_(sheetName).forEach(function (column) {
      if (findBulletinColumn_(sheetName, headers, column) === -1) {
        missing.push(sheetName + ': ' + column.label);
      }
    });
  });
  return missing;
}

/**
 * The tabs and columns read under a new name, found by their tags, such as
 * 'Sabbath Calendar: "Speaker" is read as Queens Sermon', and the names more
 * than one column has, such as 'Sabbath Calendar: 2 columns are named Date;
 * column B is read'.
 */
function getRenamedBulletinTabsAndColumns_(spreadsheet) {
  var renamed = [];
  Object.keys(BULLETIN_TABS).forEach(function (name) {
    var sheet = getBulletinSheet_(spreadsheet, name);
    if (!sheet) {
      return;
    }
    if (sheet.getName() !== name) {
      renamed.push('Tab "' + sheet.getName() + '" is read as ' + name);
    }
    if (!BULLETIN_SHEET_COLUMNS[name]) {
      return;
    }
    var resolved = resolveBulletinHeaders_(sheet, name, readTable_(sheet).headers);
    resolved.duplicates.forEach(function (tie) {
      renamed.push(name + ': ' + tie.names + '; column ' + getColumnLetters_(tie.column) + ' is read');
    });
    resolved.renamed.forEach(function (column) {
      renamed.push(name + ': "' + column.header + '" is read as ' + column.label);
    });
  });
  return renamed;
}

function doGet(event) {
  var parameter = (event && event.parameter) || {};
  try {
    if (parameter.changeovers) {
      return jsonResponse_({
        ok: true,
        changeovers: getChangeoverStatus_(getPrintedBulletinToday_()),
      });
    }
    var requestedDate = getRequestedDate_(event);
    checkPublicDateWindow_(requestedDate);
    noteOlderAppCall_(parameter);
    var bulletin = getBulletin_(requestedDate, {
      allowMissingSchedule: isAppVersionAtLeast_(
        event && event.parameter ? event.parameter.appVersion : '',
        SCHEDULE_NOT_SET_APP_VERSION,
      ),
    });

    return jsonResponse_({ ok: true, bulletin: bulletin });
  } catch (error) {
    // Only the messages written for callers reach them. Anything else, such
    // as a Google service error, goes to the execution log instead.
    if (!(error && error.isPublic) && typeof console !== 'undefined') {
      console.error(error && error.stack ? error.stack : String(error));
    }
    return jsonResponse_({
      ok: false,
      error: error && error.isPublic ? error.message : CONFIG.unavailableMessage,
    });
  }
}

// An error whose message the app may show, as it does under the bulletin.
function publicError_(message) {
  var error = new Error(message);
  error.isPublic = true;
  return error;
}

function checkPublicDateWindow_(requestedDate) {
  var today;
  try {
    today = getPrintedBulletinToday_();
  } catch (error) {
    // Without today's date there's no window to check; give the bulletin.
    return;
  }
  var days = getDaysBetweenIsoDates_(today, requestedDate);
  if (days < -CONFIG.publicDaysBack || days > CONFIG.publicDaysAhead) {
    throw publicError_(
      'Bulletins are available from ' +
        addPrintedBulletinDays_(today, -CONFIG.publicDaysBack) +
        ' to ' +
        addPrintedBulletinDays_(today, CONFIG.publicDaysAhead),
    );
  }
}

// The first app version that shows a bulletin whose schedule isn't set
// (#580). Older apps, and the API checks, still get an error, so an older
// app keeps showing the last copy it had rather than a blank one.
var SCHEDULE_NOT_SET_APP_VERSION = '1.6.0';

// Whether an app version such as 1.6.2 is this one or later. Anything that
// isn't a version, such as a request without one, is not.
function isAppVersionAtLeast_(version, minimum) {
  var text = String(version || '').trim();
  if (!/^\d+(\.\d+){0,2}$/.test(text)) {
    return false;
  }
  var have = text.split('.');
  var want = minimum.split('.');
  for (var index = 0; index < 3; index += 1) {
    var difference = Number(have[index] || 0) - Number(want[index] || 0);
    if (difference) {
      return difference > 0;
    }
  }
  return true;
}

// Changeovers (#580): ways of answering kept for older apps beside the new
// one. Each is marked with the app version that makes it unneeded, and can
// be retired once no older app has asked for a bulletin for
// CHANGEOVER_QUIET_DAYS days. The daily external dependency monitor reads
// ?changeovers=1 and opens a cleanup issue for each one that's ready
// (scripts/bulletin-changeovers.cjs).
var BULLETIN_CHANGEOVERS = Object.freeze([
  Object.freeze({
    id: 'schedule-not-set',
    retiresWith: SCHEDULE_NOT_SET_APP_VERSION,
    cleanup:
      'Give every request the bulletin without its schedule: remove ' +
      'SCHEDULE_NOT_SET_APP_VERSION and the error for a missing schedule in ' +
      'buildBulletin_, and make verify-bulletin-api and the external dependency ' +
      'monitor fail on scheduleNotSet instead.',
  }),
]);

var CHANGEOVER_QUIET_DAYS = 14;

// Cache entries last at most 6 hours, so each changeover's day is written
// a few times a day at most, however many older apps call.
var CHANGEOVER_NOTED_SECONDS = 21600;

function getChangeoverPropertyKey_(changeover, name) {
  return 'bulletin.changeover.' + changeover.id + '.' + name;
}

// Notes the day an app older than a changeover's version asked for a
// bulletin. A request without a version is from an app older than 1.6.0.
// The API's own checks send client=check and aren't counted, and a version
// that isn't one isn't from the app. Only that day is kept, nothing about
// who asked, and a failure here never stops the bulletin.
function noteOlderAppCall_(parameter) {
  try {
    var today = getPrintedBulletinToday_();
    var version = String(parameter.appVersion || '').trim();
    if (parameter.client === 'check' || (version && !isAppVersionAtLeast_(version, '0'))) {
      return;
    }
    var cache = CacheService.getScriptCache();
    var properties;
    BULLETIN_CHANGEOVERS.forEach(function (changeover) {
      if (version && isAppVersionAtLeast_(version, changeover.retiresWith)) {
        return;
      }
      var key = getChangeoverPropertyKey_(changeover, 'olderAppLastCalled');
      if (cache.get(key) === today) {
        return;
      }
      properties = properties || PropertiesService.getScriptProperties();
      properties.setProperty(key, today);
      cache.put(key, today, CHANGEOVER_NOTED_SECONDS);
    });
  } catch (error) {
    if (typeof Logger !== 'undefined') {
      Logger.log("Could not note an older app's call: " + error);
    }
  }
}

// What the monitor reads: each changeover, the last day an older app called,
// and whether it can be retired. Watching starts the first time this is
// read, so a changeover is never ready sooner than CHANGEOVER_QUIET_DAYS
// after that, even when no older app has called.
function getChangeoverStatus_(today) {
  var properties = PropertiesService.getScriptProperties();
  return BULLETIN_CHANGEOVERS.map(function (changeover) {
    var sinceKey = getChangeoverPropertyKey_(changeover, 'watchedSince');
    var watchedSince = properties.getProperty(sinceKey);
    if (!watchedSince) {
      watchedSince = today;
      properties.setProperty(sinceKey, today);
    }
    var lastCalled =
      properties.getProperty(getChangeoverPropertyKey_(changeover, 'olderAppLastCalled')) || '';
    var quietSince = lastCalled > watchedSince ? lastCalled : watchedSince;
    return {
      id: changeover.id,
      retiresWith: changeover.retiresWith,
      cleanup: changeover.cleanup,
      watchedSince: watchedSince,
      olderAppLastCalled: lastCalled,
      quietDays: CHANGEOVER_QUIET_DAYS,
      ready: getDaysBetweenIsoDates_(quietSince, today) >= CHANGEOVER_QUIET_DAYS,
    };
  });
}

function getDaysBetweenIsoDates_(from, to) {
  var toTime = function (date) {
    var parts = date.split('-');
    return Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  };
  return Math.round((toTime(to) - toTime(from)) / 86400000);
}

function getBulletin_(requestedDate, options) {
  var cache = CacheService.getScriptCache();
  var cacheKey =
    'bulletin:' +
    CONFIG.cacheVersion +
    ':' +
    (options && options.allowMissingSchedule ? 'schedule-optional:' : '') +
    requestedDate;

  var cachedJson = cache.get(cacheKey);
  if (cachedJson) {
    return JSON.parse(cachedJson);
  }

  var bulletin = buildBulletin_(requestedDate, options);
  cache.put(cacheKey, JSON.stringify(bulletin), CONFIG.cacheSeconds);
  return bulletin;
}

// The bulletin spreadsheet. The sheet's own script, and a library function
// it calls, have it open already. The staff project (#784) has no sheet of
// its own: its web app and triggers open the one named in the Script
// Property BULLETIN_SPREADSHEET_ID.
var BULLETIN_SPREADSHEET_ID_PROPERTY = 'BULLETIN_SPREADSHEET_ID';
var bulletinSpreadsheetById_ = null;

function getBulletinSpreadsheet_() {
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    return active;
  }
  if (!bulletinSpreadsheetById_) {
    var id = String(
      PropertiesService.getScriptProperties().getProperty(BULLETIN_SPREADSHEET_ID_PROPERTY) || '',
    ).trim();
    if (!id) {
      throw new Error(
        'No bulletin spreadsheet: set the Script Property ' + BULLETIN_SPREADSHEET_ID_PROPERTY + '.',
      );
    }
    bulletinSpreadsheetById_ = SpreadsheetApp.openById(id);
  }
  return bulletinSpreadsheetById_;
}

// Small markers the code keeps about the sheet, such as which renames staff
// have seen and the Hymn Bank fingerprint. They're Script Properties, since
// the staff project's triggers run where a sheet has no Document Properties
// (#784). A marker saved as a Document Property before still counts until
// it's rewritten.
function getBulletinMarker_(key) {
  var value = PropertiesService.getScriptProperties().getProperty(key);
  if (value !== null && value !== undefined) {
    return value;
  }
  try {
    var documentProperties = PropertiesService.getDocumentProperties();
    return documentProperties ? documentProperties.getProperty(key) : null;
  } catch (error) {
    return null;
  }
}

function setBulletinMarker_(key, value) {
  PropertiesService.getScriptProperties().setProperty(key, value);
}

function deleteBulletinMarker_(key) {
  PropertiesService.getScriptProperties().deleteProperty(key);
  try {
    var documentProperties = PropertiesService.getDocumentProperties();
    if (documentProperties) {
      documentProperties.deleteProperty(key);
    }
  } catch (error) {
    // Only the Script Property counts from now on.
  }
}

function buildBulletin_(requestedDate, options) {
  var spreadsheet = getBulletinSpreadsheet_();
  var schedule = readScheduleRow_(
    spreadsheet,
    getScheduleSheetName_(requestedDate),
    requestedDate,
  );
  if (schedule.error && !(options && options.allowMissingSchedule)) {
    throw publicError_(schedule.error);
  }
  // Without the tab, its Date column, or this Sabbath's row (#580), every
  // schedule field is blank and the bulletin says the schedule isn't set.
  // Weekly Data's sermon and hymns still come.
  var scheduleTable = schedule.table || { headers: [] };
  var scheduleRow = schedule.row || [];

  var bulletin = {
    date: requestedDate,
    quarter: '',
    specialRemark: '',
    tithePurpose: '',
    pastorTravel: '',
    announcements: '',
    sunsetTime: '',
    queens: createLocation_(),
    brooklyn: createLocation_(),
  };
  if (schedule.error) {
    bulletin.scheduleNotSet = true;
  }

  var headerOccurrences = {};
  COLUMN_SCHEMA.forEach(function (field) {
    var normalizedHeader = normalizeHeader_(field.header);
    var occurrence = headerOccurrences[normalizedHeader] || 0;
    headerOccurrences[normalizedHeader] = occurrence + 1;

    if (field.path.length === 1 && field.path[0] === 'date') {
      return;
    }

    var column = findScheduleColumn_(
      scheduleTable.headers,
      field.header,
      field.path.length > 1 ? field.path[0] : '',
      occurrence,
    );
    var value = column === -1 ? '' : scheduleRow[column];

    if (field.person && !(options && options.includeFullNames)) {
      value = redactNameValue_(value);
    } else {
      value = displayValue_(value);
    }

    setPath_(bulletin, field.path, value);
  });

  // The public bulletin data follows the same field/order contract as the
  // printed Brooklyn bulletin. The mobile UI intentionally renders only the
  // useful subset: redundant fields and fields that are usually TBD remain
  // available for print/admin compatibility but are omitted from the mobile
  // presentation so they do not become dead UI. Person names are always
  // privacy-redacted in the public app to reduce the risk of exposing more
  // personal information than necessary; only the authorized physical-print
  // workflow may request full names.
  populateOptionalBrooklynScheduleFields_(
    bulletin.brooklyn,
    scheduleTable.headers,
    scheduleRow,
    Boolean(options && options.includeFullNames),
  );

  // Weekly Data is the sole reviewed content source for both locations.
  // Nonblank values are applied after the schedule join so a final owner can
  // correct sermon material without changing the roster sheet.
  populateBulletinIntake_(
    bulletin.queens,
    getBulletinIntakeRows_(spreadsheet, requestedDate, 'queens'),
    requestedDate,
  );
  populateBulletinIntake_(
    bulletin.brooklyn,
    getBulletinIntakeRows_(spreadsheet, requestedDate, 'brooklyn'),
    requestedDate,
  );
  // The app and the printed bulletin both get each announcement in English
  // and Chinese, whatever it was typed in, and the app gets Spanish (#562).
  bulletin.queens.announcements = translateBulletinAnnouncements_(bulletin.queens.announcements);
  bulletin.brooklyn.announcements = translateBulletinAnnouncements_(bulletin.brooklyn.announcements);

  // The public app may localize these three English-only schedule metadata
  // fields. Bible text and Bible references must never pass through
  // LanguageApp; they are handled by the exact HelloAO Bible API paths.
  if (!(options && options.includeFullNames)) {
    bulletin.metadataTranslations = buildBulletinMetadataTranslations_(bulletin);
  }

  return bulletin;
}

// This Sabbath's Sabbath Calendar row and the tab's headers, or the error
// saying which of the tab, its Date column, or the row is missing.
function readScheduleRow_(spreadsheet, sheetName, requestedDate) {
  var sheet = getBulletinSheet_(spreadsheet, sheetName);
  if (!sheet) {
    return { error: 'Schedule sheet not found: ' + sheetName };
  }
  var table = readBulletinTable_(sheet, sheetName);
  if (findFirstHeaderIndex_(table.headers, CONFIG.dateHeaders) === -1) {
    return { error: 'Schedule sheet is missing a Date column' };
  }
  var row = findDateRow_(table, requestedDate);
  if (!row) {
    return { error: 'No schedule found for ' + requestedDate };
  }
  return { table: table, row: row };
}

var BULLETIN_METADATA_TRANSLATION_TARGETS = Object.freeze({
  zh: 'zh-TW',
  'zh-cn': 'zh-CN',
  es: 'es',
});

function buildBulletinMetadataTranslations_(bulletin) {
  return {
    specialRemark: translateBulletinMetadataValue_(bulletin.specialRemark),
    tithePurpose: translateBulletinMetadataValue_(bulletin.tithePurpose),
    pastorTravel: translateBulletinMetadataValue_(bulletin.pastorTravel),
  };
}

function translateBulletinMetadataValue_(value) {
  var source = displayValue_(value);
  var translations = {
    en: source,
    zh: source,
    'zh-cn': source,
    es: source,
  };

  if (isBlank_(source) || typeof LanguageApp === 'undefined' || !LanguageApp.translate) {
    return translations;
  }

  Object.keys(BULLETIN_METADATA_TRANSLATION_TARGETS).forEach(function (language) {
    try {
      var translated = displayValue_(
        LanguageApp.translate(
          source,
          'en',
          BULLETIN_METADATA_TRANSLATION_TARGETS[language],
        ),
      );
      if (!isBlank_(translated)) {
        translations[language] = translated;
      }
    } catch (error) {
      // A translation quota/service failure must not hide the original English
      // metadata from the bulletin.
      Logger.log('Bulletin metadata translation failed for ' + language + ': ' + error);
    }
  });

  return translations;
}

// The languages the API sends each announcement in (#562): the field each is
// sent under and the translator's code for it. Each line is typed in any
// language and machine-translated into every one of these. A language is added
// here, as one more field, which older app versions ignore. The Chinese is
// Traditional, as the bulletin prints it; the app converts it for Simplified
// readers. See "Languages" in docs/feature_designs/announcements.md.
var BULLETIN_ANNOUNCEMENT_LANGUAGES = Object.freeze([
  Object.freeze({ field: 'english', code: 'en' }),
  Object.freeze({ field: 'chinese', code: 'zh-TW' }),
  Object.freeze({ field: 'spanish', code: 'es' }),
]);

// Whether an announcement is typed in Chinese: it has more Chinese characters
// than words in Latin letters. Unlike a hymn (getBulletinHymnLanguage_), an
// English line with a name in Chinese, such as "Please pray for 黃姊妹's
// family", isn't, so it isn't printed on the Chinese line as typed.
function isChineseBulletinAnnouncement_(line) {
  var characters = (line.match(/[\u3400-\u9fff]/g) || []).length;
  var words = (line.match(/[A-Za-z]+/g) || []).length;
  return characters > words;
}

// The lines of a location's Announcements cell, which hold one announcement,
// kept as written, without blank lines or a typed TBD.
function splitBulletinAnnouncementLines_(value) {
  return displayValue_(value)
    .split(/\r?\n/)
    .map(function (line) {
      return line.trim();
    })
    .filter(function (line) {
      return line !== '' && line.toUpperCase() !== 'TBD';
    });
}

// The announcements the API sends for a location: one for each cell with any
// (#562, #862), kept as written, in every language of
// BULLETIN_ANNOUNCEMENT_LANGUAGES, or none. Each cell's lines are given as a
// list; a list of lines alone is one cell. Every line is translated, in one
// batch for both cells, one by one, so a line break stays one; a language is
// sent only when every line of that announcement has it. If neither English
// nor Chinese came out whole, it's sent as typed, as the English. Older app
// versions show each announcement in the list.
function translateBulletinAnnouncements_(cells) {
  if (!Array.isArray(cells) || !cells.length) {
    return [];
  }
  if (typeof cells[0] === 'string') {
    cells = [cells];
  }
  cells = cells.filter(function (lines) {
    return Array.isArray(lines) && lines.length > 0;
  });
  var translated = translateBulletinAnnouncementLines_([].concat.apply([], cells));
  var start = 0;
  return cells.map(function (lines) {
    var own = translated.slice(start, start + lines.length);
    start += lines.length;
    var announcement = {};
    BULLETIN_ANNOUNCEMENT_LANGUAGES.forEach(function (language) {
      var parts = own.map(function (line) {
        return line[language.field];
      });
      announcement[language.field] = parts.every(Boolean) ? parts.join('\n') : '';
    });
    if (!announcement.english && !announcement.chinese) {
      announcement.english = lines.join('\n');
    }
    return announcement;
  });
}

// An announcement's lines, each in every language of
// BULLETIN_ANNOUNCEMENT_LANGUAGES, with the free LanguageApp translator the
// metadata above uses (#562). The translator detects the language each line is
// typed in, so a line can be in any language; one typed in Chinese is kept as
// typed, in either script. Lines in Chinese and the rest go in separate
// requests, since the translator detects one language a request. The lines not
// already cached go in one request per target language, and every translation
// is cached for hours (getBulletinTranslationCache_), so a busy Sabbath doesn't
// translate the same line for each reader. A failed translation is blank: the
// app then shows another language, and the printed bulletin prints the other
// line alone. A line not in Chinese whose English failed is sent as typed.
function translateBulletinAnnouncementLines_(lines) {
  if (!Array.isArray(lines)) {
    return [];
  }
  var chinese = lines.map(isChineseBulletinAnnouncement_);
  var announcements = lines.map(function (line, index) {
    var announcement = {};
    BULLETIN_ANNOUNCEMENT_LANGUAGES.forEach(function (language) {
      announcement[language.field] = '';
    });
    if (chinese[index]) {
      announcement.chinese = line;
    }
    return announcement;
  });
  BULLETIN_ANNOUNCEMENT_LANGUAGES.forEach(function (language) {
    [true, false].forEach(function (inChinese) {
      var indexes = [];
      lines.forEach(function (line, index) {
        if (chinese[index] === inChinese && !announcements[index][language.field]) {
          indexes.push(index);
        }
      });
      var texts = indexes.map(function (index) {
        return lines[index];
      });
      translateBulletinTexts_(texts, '', language.code).forEach(function (text, position) {
        if (text) {
          announcements[indexes[position]][language.field] = text;
        }
      });
    });
  });
  announcements.forEach(function (announcement, index) {
    if (!announcement.english && !chinese[index]) {
      announcement.english = lines[index];
    }
  });
  return announcements;
}

// These texts' translations, in order, with '' for any that failed.
function translateBulletinTexts_(texts, source, target) {
  var results = texts.map(function () {
    return '';
  });
  if (!texts.length || typeof LanguageApp === 'undefined' || !LanguageApp.translate) {
    return results;
  }
  var cache = getBulletinTranslationCache_();
  var keys = cache
    ? texts.map(function (text) {
        return getBulletinTranslationCacheKey_(text, source, target);
      })
    : [];
  var cached = {};
  if (cache) {
    try {
      cached = cache.getAll(keys) || {};
    } catch (error) {
      logBulletinMessage_('Could not read cached translations: ' + error);
    }
  }
  var pending = [];
  texts.forEach(function (text, index) {
    if (cache && cached[keys[index]]) {
      results[index] = cached[keys[index]];
    } else {
      pending.push(index);
    }
  });
  if (!pending.length) {
    return results;
  }
  var translated = translateBulletinLinesTogether_(
    pending.map(function (index) {
      return texts[index];
    }),
    source,
    target,
  );
  var fresh = {};
  pending.forEach(function (index, position) {
    if (translated[position]) {
      results[index] = translated[position];
      fresh[keys[index]] = translated[position];
    }
  });
  if (cache && Object.keys(fresh).length) {
    try {
      cache.putAll(fresh, CONFIG.translationCacheSeconds);
    } catch (error) {
      logBulletinMessage_('Could not cache translations: ' + error);
    }
  }
  return results;
}

// One request for all the lines when the translation keeps them apart, as it
// usually does, and otherwise one per line. It stops at the first failure,
// such as the day's quota running out, rather than try every line.
function translateBulletinLinesTogether_(lines, source, target) {
  var oneLine = function (text) {
    return text.replace(/\s*\r?\n\s*/g, ' ').trim();
  };
  var together = callBulletinTranslator_(lines.join('\n'), source, target);
  if (together === null) {
    return lines.map(function () {
      return '';
    });
  }
  var parts = together.split(/\r?\n/).map(function (part) {
    return part.trim();
  });
  if (parts.length === lines.length && parts.every(Boolean)) {
    return parts;
  }
  if (lines.length === 1) {
    return [oneLine(together)];
  }
  var results = [];
  for (var index = 0; index < lines.length; index += 1) {
    var translated = callBulletinTranslator_(lines[index], source, target);
    if (translated === null) {
      break;
    }
    results.push(oneLine(translated));
  }
  while (results.length < lines.length) {
    results.push('');
  }
  return results;
}

// LanguageApp's translation, or null if it failed.
function callBulletinTranslator_(text, source, target) {
  try {
    return displayValue_(LanguageApp.translate(text, source, target));
  } catch (error) {
    logBulletinMessage_('Announcement translation to ' + target + ' failed: ' + error);
    return null;
  }
}

// The script cache, or null where there's none, as in the tests.
function getBulletinTranslationCache_() {
  if (
    typeof CacheService === 'undefined' ||
    typeof Utilities === 'undefined' ||
    typeof Utilities.computeDigest !== 'function'
  ) {
    return null;
  }
  return CacheService.getScriptCache();
}

// A cache key can be at most 250 characters, so the text goes in as a digest.
function getBulletinTranslationCacheKey_(text, source, target) {
  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    text,
    Utilities.Charset.UTF_8,
  );
  return (
    'translation:v1:' + (source || 'auto') + ':' + target + ':' +
    Utilities.base64EncodeWebSafe(digest)
  );
}

function logBulletinMessage_(message) {
  if (typeof Logger !== 'undefined') {
    Logger.log(message);
  }
}

function populateOptionalBrooklynScheduleFields_(location, headers, row, includeFullNames) {
  [
    {
      aliases: ['Brooklyn Chair', 'Brooklyn Chairman', 'Chair', 'Chairman'],
      path: ['chair'],
      person: true,
    },
    {
      aliases: ['Brooklyn Song Leader', 'Song Leader'],
      path: ['songLeader'],
      person: true,
    },
    {
      aliases: ['Brooklyn Sabbath Message', 'Sabbath Message'],
      path: ['sabbathMessage'],
      person: true,
    },
    {
      aliases: ['Brooklyn Sabbath Message Title', 'Sabbath Message Title'],
      path: ['sabbathMessageTitle'],
    },
    {
      aliases: ['Brooklyn Technician', 'Technician'],
      path: ['technician'],
      person: true,
    },
    {
      aliases: [
        'Brooklyn Encouragement',
        'Encouragement',
        // Preserve older schedule rows while the workbook transitions away
        // from the former Testimonies heading.
        'Brooklyn Testimonies',
        'Testimonies',
      ],
      path: ['encouragement'],
      person: true,
    },
    {
      aliases: ['Brooklyn Sunset Time', 'Brooklyn Sunset Times', 'Sunset Time', 'Sunset Times'],
      path: ['sunsetTime'],
    },
  ].forEach(function (field) {
    var value = valueForAliases_(headers, row, field.aliases);
    if (isBlank_(value)) {
      return;
    }
    setPath_(
      location,
      field.path,
      field.person && !includeFullNames ? redactNameValue_(value) : displayValue_(value),
    );
  });
}

function getScheduleSheetName_(requestedDate) {
  return CONFIG.scheduleSheetName;
}

function createLocation_() {
  return {
    hymnOfPraise: { english: '', chinese: '' },
    sermonTitle: { english: '', chinese: '' },
    hymnOfResponse: { english: '', chinese: '' },
    bibleVerses: '',
    sabbathSchoolHymns: [],
    specialMusicTitle: '',
    // Weekly Data's announcements, each { english, chinese, spanish } (#562).
    // Until #562 this was a string, always blank, which the app never read.
    announcements: [],
  };
}

function populateBulletinIntake_(location, intakeRows, requestedDate) {
  if (!intakeRows) {
    return;
  }

  // The sheet is intended to have one row per date/location. Supporting
  // multiple matching rows makes the migration safer and gives the latest
  // nonblank owner entry precedence if a duplicate is ever created.
  intakeRows.rows.forEach(function (row) {
    BULLETIN_INTAKE_SCHEMA.forEach(function (field) {
      var value = field.canonicalFirst
        ? valueForPreferredAliases_(intakeRows.headers, row, field.headers)
        : valueForAliases_(intakeRows.headers, row, field.headers);
      if (isBlank_(value)) {
        return;
      }
      var text = displayValue_(value);
      var sides = field.hymn ? splitBilingualHymnTitle_(text) : null;
      if (sides) {
        setPath_(location, field.path.concat('english'), sides.english);
        setPath_(location, field.path.concat('chinese'), sides.chinese);
        return;
      }
      setPath_(
        location,
        field.hymn ? field.path.concat(getBulletinHymnLanguage_(text)) : field.path,
        text,
      );
    });
  });
  // Each cell's lines, for a cell with any; buildBulletin_ makes them the
  // announcements the API sends. A sheet without Announcements 2 has one.
  location.announcements = [location.announcementText, location.announcementText2]
    .map(splitBulletinAnnouncementLines_)
    .filter(function (lines) {
      return lines.length > 0;
    });
  delete location.announcementText;
  delete location.announcementText2;
  // A blank Hymn of Praise gets the week's pick (#948), and a blank Hymn of
  // Response its default. A typed TBD
  // goes out blank instead, so the app shows its own TBD in the reader's
  // language, with no YouTube search for "TBD", and the printed bulletin its
  // bilingual one.
  var hasContent = bulletinLocationHasContent_(location);
  Object.keys(DEFAULT_SERVICE_HYMNS).forEach(function (key) {
    var hymn = location[key];
    var tbd = ['english', 'chinese'].filter(function (side) {
      return String(hymn[side] || '').trim().toUpperCase() === 'TBD';
    });
    if (tbd.length) {
      tbd.forEach(function (side) {
        hymn[side] = '';
      });
    } else if (hasContent && isBlank_(hymn.english) && isBlank_(hymn.chinese)) {
      var text =
        key === 'hymnOfPraise' ? getWeeklyHymnOfPraise_(requestedDate) : DEFAULT_SERVICE_HYMNS[key];
      setPath_(location, [key, getBulletinHymnLanguage_(text)], text);
    }
  });

  // Keep the entered hymns in order, without the blank cells between them. A
  // cell may hold several separated by semicolons, as staff have typed them
  // (2026-11-06): each becomes its own (splitHymnCell_).
  var hymns = [];
  for (var index = 0; index < location.sabbathSchoolHymns.length; index += 1) {
    splitHymnCell_(location.sabbathSchoolHymns[index]).forEach(function (part) {
      hymns.push(part);
    });
  }
  location.sabbathSchoolHymns = hymns;
}

// Whether a location has anything to show, decided as the app's
// isBulletinLocationEmpty does: any of its content fields with a value but a
// blank or TBD.
function bulletinLocationHasContent_(location) {
  var has = function (value) {
    if (value && typeof value === 'object') {
      return Object.keys(value).some(function (key) {
        return has(value[key]);
      });
    }
    if (typeof value !== 'string' && typeof value !== 'number') {
      return false;
    }
    var text = String(value).trim();
    return text !== '' && text.toUpperCase() !== 'TBD';
  };
  return BULLETIN_LOCATION_CONTENT_FIELDS.some(function (key) {
    return has(location[key]);
  });
}

function getBulletinIntakeRows_(spreadsheet, requestedDate, location) {
  var sheet = getBulletinSheet_(spreadsheet, CONFIG.intakeSheetName);
  if (!sheet) {
    return null;
  }

  var table = readBulletinTable_(sheet, CONFIG.intakeSheetName);
  var dateColumn = findFirstHeaderIndex_(table.headers, ['Date']);
  var locationColumn = findFirstHeaderIndex_(table.headers, ['Location']);
  // Without them no row can be matched, so the week's content stays blank;
  // the rest of the bulletin still loads.
  if (dateColumn === -1 || locationColumn === -1) {
    return null;
  }

  var matchingRows = [];
  table.rows.forEach(function (row, index) {
    if (
      dateMatches_(
        row[dateColumn],
        table.displayRows[index][dateColumn],
        requestedDate,
      ) &&
      normalizeLocationKey_(row[locationColumn]) === location
    ) {
      matchingRows.push({ values: row, sourceIndex: index });
    }
  });

  if (!matchingRows.length) {
    return null;
  }

  var timestampColumn = findFirstHeaderIndex_(table.headers, [
    'Last Updated',
    'Timestamp',
  ]);
  if (timestampColumn !== -1) {
    matchingRows.sort(function (left, right) {
      return (
        toTimestamp_(left.values[timestampColumn]) -
          toTimestamp_(right.values[timestampColumn]) ||
        left.sourceIndex - right.sourceIndex
      );
    });
  }

  return {
    headers: table.headers,
    rows: matchingRows.map(function (row) {
      return row.values;
    }),
  };
}

function normalizeLocationKey_(value) {
  var normalized = String(value || '').trim().toLowerCase();
  if (normalized === 'queens' || normalized === 'queen') {
    return 'queens';
  }
  if (normalized === 'brooklyn') {
    return 'brooklyn';
  }
  return normalized;
}

function readTable_(sheet) {
  var range = sheet.getDataRange();
  var values = range.getValues();
  var displayValues = range.getDisplayValues();
  if (!values.length) {
    throw new Error('Sheet has no header row: ' + sheet.getName());
  }

  return {
    headers: displayValues[0],
    rows: values.slice(1),
    displayRows: displayValues.slice(1),
  };
}

function findDateRow_(table, requestedDate) {
  var dateColumn = findFirstHeaderIndex_(table.headers, CONFIG.dateHeaders);
  if (dateColumn === -1) {
    throw new Error('Schedule sheet is missing a Date column');
  }

  for (var index = 0; index < table.rows.length; index += 1) {
    if (
      dateMatches_(
        table.rows[index][dateColumn],
        table.displayRows[index][dateColumn],
        requestedDate,
      )
    ) {
      return table.rows[index];
    }
  }

  return null;
}

function dateMatches_(rawValue, displayValue, requestedDate) {
  return (
    toIsoDate_(rawValue) === requestedDate || toIsoDate_(displayValue) === requestedDate
  );
}

// Finds a Sabbath Calendar column by its header. Chair/Pastoral Prayer and
// Offering Prayer appear once for each location. A location's copy can be
// named outright, such as "Queens Offering Prayer" or "Brooklyn Chair/Pastoral
// Prayer", and is then found wherever it is. Otherwise it's looked for on its
// own side of Brooklyn Sermon: a column added, moved or removed on one side
// can't shift the other's. Without Brooklyn Sermon, the first copy is Queens's
// and the second Brooklyn's. Other headers are found wherever they are.
function findScheduleColumn_(headers, header, location, occurrence) {
  var wanted = normalizeHeader_(header);
  var expected = BULLETIN_SHEET_COLUMNS[CONFIG.scheduleSheetName];
  var normalized = headers.map(normalizeHeader_);
  if (location && expected.indexOf(header) !== expected.lastIndexOf(header)) {
    var named = normalized.indexOf(normalizeHeader_(location + ' ' + header));
    if (named !== -1) {
      return named;
    }
  }
  var from = 0;
  var to = headers.length;
  var skip = occurrence || 0;
  var brooklynStart = normalized.indexOf('brooklyn sermon');
  if (location && brooklynStart !== -1 && expected.indexOf(header) !== expected.lastIndexOf(header)) {
    if (location === 'brooklyn') {
      from = brooklynStart;
    } else {
      to = brooklynStart;
    }
    skip = 0;
  }
  for (var index = from; index < to; index += 1) {
    if (normalized[index] !== wanted) {
      continue;
    }
    if (skip === 0) {
      return index;
    }
    skip -= 1;
  }
  return -1;
}

// Which side of the bulletin a typed hymn belongs on, as the app reads a
// Sabbath School hymn: Latin letters without Chinese are English; Chinese, or
// a bare number for the Chinese hymnal, is Chinese.
function getBulletinHymnLanguage_(text) {
  return /[A-Za-z]/.test(text) && !/[\u3400-\u9fff]/.test(text) ? 'english' : 'chinese';
}

// The hymns in one Sabbath School cell, split at each semicolon (; or ；)
// outside parentheses. No hymnal title has a semicolon, and a note such as
// "(verses 1; 3)" stays whole. A cell with no semicolon is one hymn, as
// before; a line break isn't a separator, since one hymn may be typed with
// its English and Chinese titles on two lines.
function splitHymnCell_(value) {
  var text = String(value || '');
  var parts = [];
  var depth = 0;
  var start = 0;
  for (var index = 0; index < text.length; index += 1) {
    var character = text.charAt(index);
    if (character === '(' || character === '（') {
      depth += 1;
    } else if ((character === ')' || character === '）') && depth > 0) {
      depth -= 1;
    } else if ((character === ';' || character === '；') && depth === 0) {
      parts.push(text.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(text.slice(start));
  return parts
    .map(function (part) {
      return part.trim();
    })
    .filter(function (part) {
      return part !== '';
    });
}

// A one-cell hymn typed in both languages, "English (中文)" or "中文 (English)",
// such as a song no hymnal has, split into its two sides so it prints Chinese
// over English (user, 2026-11-06). Only when one part is all English and the
// other all Chinese, with no digit and no TBD: anything else, such as
// "Holy, Holy, Holy (Nicaea)", "第5首 讚美上主 (Praise)" or "TBD (待定)", is
// filed whole as before, and a number still finds its twin in the hymnal
// lookup. Parentheses hold only the other language's title: a note in them,
// such as "Amazing Grace (合唱)", would be read as the title (the staff rule
// in docs/operations/bulletin-automation.md). With `allowNumber`, as the printed
// bulletin asks (resolvePrintedTwoLanguageHymn_), a hymn number may come with
// either title, such as "436 歡樂安息日 (O Day of Rest and Gladness)"; any other
// digit in the parentheses, such as "(verses 1, 3)", is still a note.
function splitBilingualHymnTitle_(text, allowNumber) {
  var match = /^(.+?)\s*[(（]([^()（）]+)[)）]$/.exec(String(text).trim());
  if (!match || /TBD|待定|尚未確定|尚未确定/i.test(text)) {
    return null;
  }
  if (/\d/.test(allowNumber ? match[2].replace(/^\s*(?:(?:SD)?AH|第)\s*\d+/i, '') : text)) {
    return null;
  }
  var outer = match[1].trim();
  var inner = match[2].trim();
  var isEnglish = function (part) {
    return /[A-Za-z]/.test(part) && !/[\u3400-\u9fff]/.test(part);
  };
  var isChinese = function (part) {
    return /[\u3400-\u9fff]/.test(part) && !/[A-Za-z]/.test(part);
  };
  if (isEnglish(outer) && isChinese(inner)) {
    return { english: outer, chinese: inner };
  }
  if (isChinese(outer) && isEnglish(inner)) {
    return { english: inner, chinese: outer };
  }
  return null;
}

function valueForAliases_(headers, row, aliases) {
  var index = findFirstHeaderIndex_(headers, aliases);
  return index === -1 ? '' : row[index];
}

// Prefer the canonical column when both it and a legacy column exist.
function valueForPreferredAliases_(headers, row, aliases) {
  var index = findPreferredHeaderIndex_(headers, aliases);
  return index === -1 ? '' : row[index];
}

function findPreferredHeaderIndex_(headers, aliases) {
  for (var i = 0; i < aliases.length; i += 1) {
    var index = findFirstHeaderIndex_(headers, [aliases[i]]);
    if (index !== -1) return index;
  }
  return -1;
}

function findFirstHeaderIndex_(headers, candidates) {
  var normalizedCandidates = candidates.map(normalizeHeader_);
  for (var index = 0; index < headers.length; index += 1) {
    var normalizedHeader = normalizeHeader_(headers[index]);
    for (
      var candidateIndex = 0;
      candidateIndex < normalizedCandidates.length;
      candidateIndex += 1
    ) {
      var candidate = normalizedCandidates[candidateIndex];
      // Imported spreadsheet headers may include translated text after a
      // newline. Matching a normalized prefix keeps the mapping stable. A
      // header that only adds a number, such as Announcements 2 (#862), is a
      // column of its own.
      if (
        normalizedHeader === candidate ||
        (normalizedHeader.indexOf(candidate + ' ') === 0 &&
          !/^\d+$/.test(normalizedHeader.slice(candidate.length + 1)))
      ) {
        return index;
      }
    }
  }
  return -1;
}

/**
 * Converts "First Last" to "First L.". Multiple assignees separated by /, &,
 * +, newlines, or "and" are redacted individually. The literal value "Choir"
 * is preserved. Names that cannot be safely reduced using a Latin-script
 * Latin-script single-token names are treated as first names and preserved.
 * Non-Latin names return a privacy placeholder instead of attempting
 * unreliable transliteration.
 */
function redactNameValue_(value) {
  var text = displayValue_(value).trim();
  if (!text) {
    return '';
  }

  return text
    .split(/(\s*(?:\/|&|\+|\n|\band\b)\s*)/i)
    .map(function (part, index) {
      if (index % 2 === 1) {
        return part.replace(/\s+/g, ' ').trim().toLowerCase() === 'and'
          ? ' and '
          : ' ' + part.trim() + ' ';
      }
      return redactSingleName_(part);
    })
    .join('')
    .trim();
}

function redactSingleName_(value) {
  var text = String(value || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!text) {
    return '';
  }

  var lowered = text.toLowerCase();
  if (SAFE_SINGLE_VALUES.indexOf(lowered) !== -1) {
    return lowered === 'choir' ? 'Choir' : text;
  }

  var words = text.split(' ');
  if (!isLatinName_(text)) {
    return PRIVATE_NAME_PLACEHOLDER;
  }

  if (words.length === 1) {
    return words[0];
  }

  var initialMatch = words[words.length - 1].match(/[\p{L}\p{N}]/u);
  return words[0] + (initialMatch ? ' ' + initialMatch[0].toUpperCase() + '.' : '');
}

function isLatinName_(value) {
  // Allow Latin letters (including common diacritics), spaces, apostrophes,
  // periods, and hyphens. Any other writing system uses the placeholder.
  return /^[A-Za-z\u00C0-\u024F .'’-]+$/.test(value);
}

function getRequestedDate_(event) {
  var date = event && event.parameter ? event.parameter.date : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || toIsoDate_(date) !== date) {
    throw publicError_('A valid date query parameter is required (YYYY-MM-DD)');
  }
  return date;
}

function toIsoDate_(value) {
  if (
    Object.prototype.toString.call(value) === '[object Date]' &&
    !isNaN(value.getTime())
  ) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }

  var text = String(value || '').trim();
  var isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (
    isoMatch &&
    isRealDate_(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]))
  ) {
    return text;
  }

  var usMatch = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (
    usMatch &&
    isRealDate_(Number(usMatch[3]), Number(usMatch[1]), Number(usMatch[2]))
  ) {
    return [usMatch[3], pad2_(usMatch[1]), pad2_(usMatch[2])].join('-');
  }

  return '';
}

function isRealDate_(year, month, day) {
  var date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function toTimestamp_(value) {
  if (Object.prototype.toString.call(value) === '[object Date]') {
    return value.getTime();
  }
  var parsed = new Date(value).getTime();
  return isNaN(parsed) ? 0 : parsed;
}

function pad2_(value) {
  return ('0' + value).slice(-2);
}

function normalizeHeader_(value) {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function displayValue_(value) {
  if (value === null || typeof value === 'undefined') {
    return '';
  }
  if (Object.prototype.toString.call(value) === '[object Date]') {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(value).trim();
}

function isBlank_(value) {
  return value === null || typeof value === 'undefined' || String(value).trim() === '';
}

function setPath_(target, path, value) {
  var cursor = target;
  for (var index = 0; index < path.length - 1; index += 1) {
    cursor[path[index]] = cursor[path[index]] || {};
    cursor = cursor[path[index]];
  }
  cursor[path[path.length - 1]] = value;
}

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
