/**
 * Printed-bulletin hymn lookup between the 1985 SDA Hymnal and the 505 Chinese
 * Hymnal.
 *
 * The data is BULLETIN_HYMNAL_DATA, in HymnalData.gs, which
 * scripts/deploy-apps-script.mjs makes from features/hymnal/ on every deploy
 * (#619). Manually entered bilingual values always take precedence; the lookup
 * fills only the missing side, with the other hymnal's number and title, such
 * as "AH 73 Holy, Holy, Holy" for "第2首 聖哉真神", and never copies English
 * into the Chinese field. A hymn typed by title alone, such as "holy holy
 * holy", is found by its title too (findPrintedHymnByTitle_). A hymn typed with
 * its other title in parentheses prints as two lines, without them
 * (resolvePrintedTwoLanguageHymn_).
 */

// The generated data, or empty data if HymnalData.gs is missing, so a hymn
// still prints as typed.
function getBulletinHymnalData_() {
  return typeof BULLETIN_HYMNAL_DATA !== 'undefined'
    ? BULLETIN_HYMNAL_DATA
    : { englishTitles: {}, chineseTitles: {}, numberMaps: {}, hymnBankRows: [] };
}

// A title as it's compared: lower case, without spaces or punctuation.
function normalizePrintedHymnTitle_(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[\s.,;:!?'"’‘“”()\[\]\-–—、，。！？；：「」『』（）·・･]/g, '');
}

var printedHymnTitleIndex_ = null;

// Each normalized title, in each hymnal, with the numbers that have it.
function getPrintedHymnTitleIndex_() {
  if (printedHymnTitleIndex_) {
    return printedHymnTitleIndex_;
  }
  var data = getBulletinHymnalData_();
  var index = { english: {}, chinese: {} };
  var add = function (titles, map) {
    Object.keys(titles || {}).forEach(function (number) {
      var key = normalizePrintedHymnTitle_(titles[number]);
      if (!key) return;
      map[key] = map[key] || [];
      if (map[key].indexOf(Number(number)) === -1) map[key].push(Number(number));
    });
  };
  add(data.englishTitles, index.english);
  add(data.chineseTitles, index.chinese);
  add(data.chineseTitlesSimplified, index.chinese);
  printedHymnTitleIndex_ = index;
  return index;
}

/**
 * A hymn typed by title alone, in "english" or "chinese": its number, and its
 * twin's in the other hymnal. Only an exact match counts. Where hymns share
 * the title, such as "Holy, Holy, Holy" (#73 and #661), the one with a twin
 * wins; if every one with a twin has the same twin, only the twin is known;
 * otherwise nothing is.
 */
function findPrintedHymnByTitle_(language, text) {
  var numbers = getPrintedHymnTitleIndex_()[language][normalizePrintedHymnTitle_(text)] || [];
  var source = language === 'english' ? 'englishToChinese' : 'chineseToEnglish';
  var twinned = numbers.filter(function (number) {
    return getPrintedMappedHymnNumber_(source, number);
  });
  if (numbers.length === 1 || twinned.length === 1) {
    var number = numbers.length === 1 ? numbers[0] : twinned[0];
    return { number: number, twin: getPrintedMappedHymnNumber_(source, number) };
  }
  var twins = twinned
    .map(function (number) {
      return getPrintedMappedHymnNumber_(source, number);
    })
    .filter(function (twin, index, all) {
      return all.indexOf(twin) === index;
    });
  return twins.length === 1 ? { number: null, twin: twins[0] } : null;
}

function getPrintedHymnNumber_(value) {
  var match = String(value || "").match(/(?:^|[^\d])(\d{1,3})(?=$|[^\d])/);
  return match ? Number(match[1]) : null;
}

function getPrintedMappedHymnNumber_(source, number) {
  if (!number) return null;
  var map = getBulletinHymnalData_().numberMaps[source] || {};
  var mapped = map[String(number)];
  return mapped && mapped.length ? Number(mapped[0]) : null;
}

// "第2首 聖哉真神", or "第2首" if the app has no title for it.
function formatPrintedChineseHymn_(number) {
  var title = getBulletinHymnalData_().chineseTitles[String(number)];
  return "第" + number + "首" + (title ? " " + title : "");
}

// "AH 73 Holy, Holy, Holy", or "AH 73" if the app has no title for it.
function formatPrintedEnglishHymn_(number) {
  var title = getBulletinHymnalData_().englishTitles[String(number)];
  return "AH " + number + (title ? " " + title : "");
}

// A hymn as typed, with a space between its number and its title if they were
// typed together: "436歡樂安息日", "第436首歡樂安息日" or "AH 383O Day of Rest".
function spacePrintedHymnNumber_(text) {
  return String(text || "")
    .trim()
    .replace(/^((?:(?:SD)?AH\s*)?\d{1,3}|第\s*\d{1,3}\s*首)(?=[\u3400-\u9fff])(?!首)/i, "$1 ")
    .replace(/^((?:SD)?AH\s*\d{1,3})(?=[A-Za-z])/i, "$1 ");
}

function resolvePrintedHymnText_(english, chinese) {
  var resolvedEnglish = spacePrintedHymnNumber_(english);
  var resolvedChinese = spacePrintedHymnNumber_(chinese);
  var missing = function (value) {
    return !value || isPhysicalTbd_(value);
  };

  // One side typed by title alone: print it with its number, and its twin.
  if (!missing(resolvedEnglish) && missing(resolvedChinese) && !getPrintedHymnNumber_(resolvedEnglish)) {
    var english = findPrintedHymnByTitle_("english", resolvedEnglish);
    if (english) {
      if (english.number) resolvedEnglish = formatPrintedEnglishHymn_(english.number);
      if (english.twin) resolvedChinese = formatPrintedChineseHymn_(english.twin);
    }
  } else if (!missing(resolvedChinese) && missing(resolvedEnglish) && !getPrintedHymnNumber_(resolvedChinese)) {
    var chineseHymn = findPrintedHymnByTitle_("chinese", resolvedChinese);
    if (chineseHymn) {
      if (chineseHymn.number) resolvedChinese = formatPrintedChineseHymn_(chineseHymn.number);
      if (chineseHymn.twin) resolvedEnglish = formatPrintedEnglishHymn_(chineseHymn.twin);
    }
  }

  if ((!resolvedChinese || isPhysicalTbd_(resolvedChinese)) && resolvedEnglish && !isPhysicalTbd_(resolvedEnglish)) {
    var chineseNumber = getPrintedMappedHymnNumber_(
      "englishToChinese",
      getPrintedHymnNumber_(resolvedEnglish),
    );
    if (chineseNumber) {
      resolvedChinese = formatPrintedChineseHymn_(chineseNumber);
    }
  }

  if ((!resolvedEnglish || isPhysicalTbd_(resolvedEnglish)) && resolvedChinese && !isPhysicalTbd_(resolvedChinese)) {
    var englishNumber = getPrintedMappedHymnNumber_(
      "chineseToEnglish",
      getPrintedHymnNumber_(resolvedChinese),
    );
    if (englishNumber) {
      resolvedEnglish = formatPrintedEnglishHymn_(englishNumber);
    }
  }

  return { english: resolvedEnglish, chinese: resolvedChinese };
}

// Whether `title`, as typed, is that number's in the hymnal, in Traditional or
// Simplified.
function isPrintedHymnTitle_(language, number, title) {
  var numbers = getPrintedHymnTitleIndex_()[language][normalizePrintedHymnTitle_(title)] || [];
  return numbers.indexOf(number) !== -1;
}

// "436 歡樂安息日", "第436首 歡樂安息日" or "AH 383 O Day of Rest and Gladness"
// without its number.
function removePrintedHymnNumber_(text) {
  return String(text || "").replace(/^\s*(?:(?:SD)?AH|第)?\s*\d+\s*首?/i, "").trim();
}

// A plain number in the parentheses, "436 歡樂安息日 (383 O Day of Rest and
// Gladness)", is a hymn number only if a hymnal title follows it, so "(3 verses)"
// is still a note. It's written as "AH 383" or "第436首" if the title, or the
// start of it, is that hymn's, and left out if it's another hymnal's number.
function labelPrintedInnerHymnNumber_(text) {
  var match = /^(.+[(（])\s*(\d{1,3})[\s.]*([^()（）\d]+)([)）])$/.exec(String(text || "").trim());
  if (!match) return text;

  var number = Number(match[2]);
  var isChinese = /[\u3400-\u9fff]/.test(match[3]);
  var data = getBulletinHymnalData_();
  var typed = normalizePrintedHymnTitle_(match[3]);
  var isStartOf = function (titles) {
    return typed && normalizePrintedHymnTitle_((titles || {})[String(number)]).indexOf(typed) === 0;
  };
  var isThatHymn = isChinese
    ? isStartOf(data.chineseTitles) || isStartOf(data.chineseTitlesSimplified)
    : isStartOf(data.englishTitles);
  if (isThatHymn) {
    return match[1] + (isChinese ? "第" + number + "首 " : "AH " + number + " ") + match[3] + match[4];
  }
  return getPrintedHymnTitleIndex_()[isChinese ? "chinese" : "english"][typed]
    ? match[1] + match[3] + match[4]
    : text;
}

/**
 * A hymn typed in one cell with its other title in parentheses, such as
 * "436 歡樂安息日 (O Day of Rest and Gladness)", as its two sides, without the
 * parentheses; null for anything else.
 *
 * The title outside them is looked up as if typed alone, and the hymnal's
 * number and title replace the one inside. If neither typed title is that
 * hymn's, the number may be from another hymnal, so the typed title stays, with
 * its own number if its hymnal has it. It stays too when nothing is found.
 */
function resolvePrintedTwoLanguageHymn_(text) {
  text = labelPrintedInnerHymnNumber_(text);
  var sides = splitBilingualHymnTitle_(text, true);
  if (!sides) return null;

  var outside = String(text).trim().indexOf(sides.chinese) === 0 ? "chinese" : "english";
  var inside = outside === "chinese" ? "english" : "chinese";
  var lookUp = function (language) {
    return language === "english"
      ? resolvePrintedHymnText_(sides.english, "")
      : resolvePrintedHymnText_("", sides.chinese);
  };

  var resolved = lookUp(outside);
  if (resolved[inside]) {
    var typedNumber = getPrintedHymnNumber_(sides[outside]);
    var foundNumber = getPrintedHymnNumber_(resolved[inside]);
    var typedTitle = normalizePrintedHymnTitle_(removePrintedHymnNumber_(sides[inside]));
    var foundTitle = normalizePrintedHymnTitle_(removePrintedHymnNumber_(resolved[inside]));
    if (
      // With no number typed, it was found by its title.
      !typedNumber ||
      isPrintedHymnTitle_(outside, typedNumber, removePrintedHymnNumber_(sides[outside])) ||
      getPrintedHymnNumber_(sides[inside]) === foundNumber ||
      isPrintedHymnTitle_(inside, foundNumber, typedTitle) ||
      // Part of the title, such as "Joyful, Joyful".
      (typedTitle && foundTitle.indexOf(typedTitle) !== -1)
    ) {
      return resolved;
    }
  }
  resolved[inside] = lookUp(inside)[inside];
  return resolved;
}
