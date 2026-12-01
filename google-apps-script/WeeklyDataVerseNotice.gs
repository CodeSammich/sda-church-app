/**
 * Tells staff, as soon as they enter a long passage in Weekly Data's Bible
 * Verses, that it will print smaller in the bulletin (#889), instead of only
 * when they make the bulletin.
 *
 * Bible Verses holds a reference, so the Bible text has to be fetched, which a
 * simple onEdit trigger can't do. This runs at the end of the installable edit
 * trigger for the name check (onScheduleNameCheckEdit), so it needs no trigger
 * of its own. Without that trigger nothing runs here, and the Create dialog
 * still checks the passage.
 *
 * It only shows a short message. It never changes a cell or its note, and any
 * problem, or a slow lookup, means no message. The sizes come from the same
 * functions the printed bulletin uses (pickPrintedBibleTextSizes_), not from a
 * character limit. Nothing else calls this file, so it can be moved or removed
 * with its one call.
 */
var WEEKLY_DATA_VERSE_NOTICE = Object.freeze({
  title: 'Long Bible text / 经文较长',
  // Each passage can mean several lookups, so an edit of more rows, such as a
  // paste, only checks this many.
  maxPassages: 4,
  // A message that comes late can confuse more than it helps.
  maxMilliseconds: 20000,
  seconds: 15,
});

// Never throws: the name check runs first, and nothing here can affect it.
function noticeLongWeeklyDataVerses_(e) {
  try {
    var started = Date.now();
    var isLate = function () {
      return Date.now() - started > WEEKLY_DATA_VERSE_NOTICE.maxMilliseconds;
    };
    var edit = getEditedWeeklyDataVerses_(e && e.range);
    var smaller = edit.entries.filter(function (entry) {
      entry.fit = isLate() ? null : getWeeklyDataVerseFit_(entry);
      return isSmallerPrintedBibleText_(entry.fit);
    });
    // Another edit can change a cell while its passage is looked up.
    smaller = smaller.length ? getUnchangedWeeklyDataVerses_(e.range, smaller) : smaller;
    if (!smaller.length || isLate()) {
      return;
    }
    e.range.getSheet().getParent().toast(
      getWeeklyDataVerseNoticeText_(smaller, edit.skipped),
      WEEKLY_DATA_VERSE_NOTICE.title,
      WEEKLY_DATA_VERSE_NOTICE.seconds,
    );
  } catch (error) {
    Logger.log('Could not check the Weekly Data verse: ' + error);
  }
}

/**
 * The readable Bible Verses cells in an edited range of Weekly Data, up to
 * `maxPassages`, each { row, reference, date, location }; `skipped` is how
 * many more there are. The columns are found by name, wherever they are, as
 * the bulletin finds them. A blank, TBD or unreadable reference is left to the
 * bulletin's own checks. A row without a location or a date is skipped: its
 * room can't be known.
 */
function getEditedWeeklyDataVerses_(range) {
  var result = { entries: [], skipped: 0 };
  var sheet = range && range.getSheet();
  if (!sheet || !isBulletinTab_(sheet, CONFIG.intakeSheetName)) {
    return result;
  }
  var columns = getWeeklyDataVerseColumns_(sheet);
  if (
    !columns ||
    columns.verses < range.getColumn() ||
    columns.verses > range.getColumn() + range.getNumColumns() - 1
  ) {
    return result;
  }
  var firstRow = Math.max(2, range.getRow());
  var lastRow = Math.min(range.getRow() + range.getNumRows() - 1, sheet.getLastRow());
  if (lastRow < firstRow) {
    return result;
  }
  readWeeklyDataVerses_(sheet, columns, firstRow, lastRow - firstRow + 1).forEach(function (entry) {
    if (
      !entry.date ||
      (entry.location !== 'queens' && entry.location !== 'brooklyn') ||
      getPrintedBibleVerseProblem_(entry.reference)
    ) {
      return;
    }
    if (result.entries.length < WEEKLY_DATA_VERSE_NOTICE.maxPassages) {
      result.entries.push(entry);
    } else {
      result.skipped += 1;
    }
  });
  return result;
}

// Weekly Data's Date, Location and Bible Verses columns, from 1, or null when
// one is missing.
function getWeeklyDataVerseColumns_(sheet) {
  var lastColumn = sheet.getLastColumn();
  if (lastColumn < 1) {
    return null;
  }
  var headers = getBulletinHeaders_(
    sheet,
    CONFIG.intakeSheetName,
    sheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0],
  );
  var columns = {
    date: findFirstHeaderIndex_(headers, ['Date']) + 1,
    location: findFirstHeaderIndex_(headers, ['Location']) + 1,
    verses: findFirstHeaderIndex_(headers, ['Bible Verses']) + 1,
  };
  return columns.date && columns.location && columns.verses ? columns : null;
}

function readWeeklyDataVerses_(sheet, columns, firstRow, rowCount) {
  var read = function (column, method) {
    return sheet.getRange(firstRow, column, rowCount, 1)[method]();
  };
  var references = read(columns.verses, 'getDisplayValues');
  var locations = read(columns.location, 'getDisplayValues');
  var dates = read(columns.date, 'getValues');
  var dateTexts = read(columns.date, 'getDisplayValues');
  return references.map(function (cell, index) {
    return {
      row: firstRow + index,
      reference: String(cell[0] || '').trim(),
      date: toIsoDate_(dates[index][0]) || toIsoDate_(dateTexts[index][0]),
      location: normalizeLocationKey_(locations[index][0]),
    };
  });
}

// The sizes a passage prints at, or null when they can't be worked out: its
// text, or Brooklyn's Encouragement for its week, couldn't be read. It uses
// the default English translation, and Queens' ordinary week, since neither
// the bulletin's translation nor its rows are known yet.
function getWeeklyDataVerseFit_(entry) {
  try {
    var passage = resolvePhysicalBiblePassage_(entry.reference);
    if (!passage || !passage.chinese || !passage.english) {
      return null;
    }
    if (
      entry.location === 'brooklyn' &&
      !isSabbathEncouragementTextComplete_(getSabbathEncouragementEnglishText_(entry.date))
    ) {
      return null;
    }
    return pickPrintedBibleTextSizes_(
      getPrintedBibleTextColumnsForReference_(passage, {
        location: entry.location,
        date: entry.date,
      }),
    );
  } catch (error) {
    Logger.log('Could not check the Weekly Data verse ' + entry.reference + ': ' + error);
    return null;
  }
}

function isSmallerPrintedBibleText_(fit) {
  return (
    Boolean(fit) &&
    (fit.chinese.size < PRINTED_BULLETIN_TYPE.bodySize ||
      fit.english.size < PRINTED_BULLETIN_TYPE.bodySize ||
      !fit.chinese.fits ||
      !fit.english.fits)
  );
}

// The entries whose rows still say what was checked. Reads the sheet again,
// with its columns, in case rows or columns moved meanwhile.
function getUnchangedWeeklyDataVerses_(range, entries) {
  if (typeof SpreadsheetApp !== 'undefined' && SpreadsheetApp.flush) {
    SpreadsheetApp.flush();
  }
  var sheet = range.getSheet();
  var columns = getWeeklyDataVerseColumns_(sheet);
  return !columns
    ? []
    : entries.filter(function (entry) {
        if (entry.row > sheet.getLastRow()) {
          return false;
        }
        var now = readWeeklyDataVerses_(sheet, columns, entry.row, 1)[0];
        return (
          now.reference === entry.reference && now.date === entry.date && now.location === entry.location
        );
      });
}

// One message for every passage, in English and then in Simplified Chinese.
function getWeeklyDataVerseNoticeText_(entries, skipped) {
  var smallest = PRINTED_BIBLE_TEXT.minimumSize;
  var hardToRead = PRINTED_BIBLE_TEXT.hardToReadSize;
  var english = ["In the printed bulletin, Today's Verse will be about:"];
  var chinese = ['在印刷的周刊中，今日经文的字号大约为：'];
  entries.forEach(function (entry) {
    var name = (entry.location === 'brooklyn' ? 'Brooklyn' : 'Queens') + ' ' + entry.date;
    var sizes = formatPrintedBibleTextSizes_(entry.fit);
    var fits = entry.fit.chinese.fits && entry.fit.english.fits;
    english.push(
      '• ' + name + ': ' + sizes.english +
        (fits ? '' : ' (it may not fit, even at ' + formatPrintedPoints_(smallest) + ')'),
    );
    chinese.push(
      '• ' + name + '：' + sizes.chinese + (fits ? '' : '（即使缩到 ' + smallest + ' 磅也可能放不下）'),
    );
  });
  if (
    entries.some(function (entry) {
      return Math.min(entry.fit.chinese.size, entry.fit.english.size) < hardToRead;
    })
  ) {
    english.push(
      'Text under ' + formatPrintedPoints_(hardToRead) +
        ' may be hard to read. You could use a shorter passage.',
    );
    chinese.push('小于 ' + hardToRead + ' 磅的文字可能不易阅读，可以换一段较短的经文。');
  }
  if (skipped) {
    english.push('Only the first ' + WEEKLY_DATA_VERSE_NOTICE.maxPassages + ' passages were checked.');
    chinese.push('只检查了前 ' + WEEKLY_DATA_VERSE_NOTICE.maxPassages + ' 段经文。');
  }
  return english.concat(chinese).join('\n');
}
