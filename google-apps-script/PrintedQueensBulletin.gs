/**
 * Queens printed bulletin layouts: the regular two-page handout and the
 * Communion booklet.
 *
 * Shared building blocks are in PrintedBulletin.gs and the Communion service
 * content is in PrintedCommunionBulletin.gs. Keep the Queens regular renderer as
 * the stable reference layout.
 */

/**
 * The Queens Sabbath School and worship tables' changes to the shared program
 * table, after a test print (#706). The shared table's columns are 105, 160
 * and 95 points (label, middle, names), with half a point under each row. The
 * regular and Communion layouts both print these panels; Brooklyn keeps the
 * shared table.
 */
var PRINTED_QUEENS_LAYOUT = Object.freeze({
  // The Sabbath School's middle column is 10 points (one Chinese character)
  // wider, and its label column that much narrower, so more hymn titles fit on
  // one line.
  studyColumnWidths: Object.freeze([95, 170, 95]),
  // Two points more under each Sabbath School row, so each label's Chinese
  // and English lines read as one item.
  studyRowPaddingBottom: 2.5,
  // Half a point between the numbered Sabbath School hymns. The label and
  // Congregation lines beside them keep their spacing.
  studyHymnGap: 0.5,
  // The same for the worship tables.
  worshipColumnWidths: Object.freeze([95, 170, 95]),
});

function renderQueensRegularPrintedBulletinDocument_(body, bulletin, nextBulletin, format) {
  // The regular Queens reference is a simpler two-page handout: the interior
  // Study/Worship spread comes first, followed by the back/cover spread.
  appendBookletPage_(
    body,
    function (cell) {
      appendStudyPanel_(cell, bulletin);
    },
    function (cell) {
      appendWorshipPanel_(cell, bulletin, true);
    },
    true,
    // The Sabbath School footer and the Tithe & Offering footer (#833).
    function (sabbathSchoolCell, titheOfferingCell, titheOfferingQrCells) {
      appendPrintedFooters_(sabbathSchoolCell, titheOfferingCell, titheOfferingQrCells, 'queens');
    },
    getPrintedFooterOptions_('queens'),
  );
  appendBookletPage_(
    body,
    function (cell) {
      appendAnnouncementsPanel_(cell, bulletin, nextBulletin);
    },
    function (cell) {
      appendCoverPanel_(cell, bulletin, format);
    },
    false,
  );
}

function appendCoverPanel_(cell, bulletin, format) {
  appendSharedCoverPanel_(cell, bulletin, format);
  // Keep Queens regular and communion covers consistent with Brooklyn: the
  // Zoom schedule belongs below the shared cover artwork/contact block.
  appendBrooklynOnlineZoomPanel_(cell);
}

function appendAnnouncementsPanel_(cell, bulletin, nextBulletin) {
  // The same announcements the app shows, from Weekly Data (#562). Until then
  // they were typed in the print dialog and printed only.
  appendCenteredText_(cell, 'Announcements | 報告事項', PRINTED_BULLETIN_TYPE.subheadingSize, true);
  appendPrintedAnnouncementsTable_(
    cell,
    getPhysicalPrintedAnnouncementEntries_(bulletin, 'queens'),
  );
  appendScheduleTable_(cell, bulletin, nextBulletin);
}

function appendScheduleTable_(cell, bulletin, nextBulletin) {
  var current = bulletin.queens;
  var next = nextBulletin ? nextBulletin.queens : null;
  appendHorizontalScheduleTable_(cell, current, next, [
    // The pastor's four-character labels, in the pastor's order; see PRINTED_ROLE_DOT.
    [printedBilingualText_('SS Pianist', '學課' + PRINTED_ROLE_DOT + '司琴'), function (location) { return location.pianist; }],
    [printedBilingualText_('SS Teacher E.', '英文教師'), function (location) { return location.englishTeacher; }],
    [printedBilingualText_('SS Teacher C.', '中文教師'), function (location) { return location.chineseTeacher; }],
    [printedBilingualText_('DS Chair', '崇拜' + PRINTED_ROLE_DOT + '主席'), function (location) { return location.chairPastoralPrayer; }],
    [printedBilingualText_('DS Pianist', '崇拜' + PRINTED_ROLE_DOT + '司琴'), function (location) { return location.pianist; }],
    [printedBilingualText_('Offering Prayer', '奉獻祈禱'), function (location) { return location.offeringPrayer; }],
    [printedBilingualText_('DS Sermon', '崇拜' + PRINTED_ROLE_DOT + '證道'), function (location) { return location.sermon; }],
    [printedBilingualText_('DS Interpreter', '崇拜' + PRINTED_ROLE_DOT + '翻譯'), function (location) { return location.translation; }],
    [printedBilingualText_('Special Music', '特別音樂'), function (location) { return location.specialMusic; }],
    [printedBilingualText_('Offerings', '奉獻事項'), function (location, data) { return formatPhysicalOfferingValue_(data.tithePurpose); }],
    [printedBilingualText_('Flower Offering', '鮮花奉獻'), function (location) { return location.flowerOffering; }],
    [printedBilingualText_('Sunset Times', '日落時間'), function (location, data) { return data.sunsetTime; }],
  ], bulletin, nextBulletin);
}

function appendStudyPanel_(cell, bulletin, format) {
  var location = bulletin.queens;
  appendPanelHeading_(
    cell,
    printedBilingualText_('THE CHURCH AT STUDY', '安息日學'),
  );
  appendCenteredText_(cell, PRINTED_BULLETIN_CONFIG.studyTime, PRINTED_BULLETIN_TYPE.bodySize, false);
  var hymnRows = getPrintedSabbathSchoolHymnRows_(location.sabbathSchoolHymns, '開會詩歌', '結會詩歌');
  var studyRows = [
    [printedBilingualText_('SS Chair', '安息日學主席'), '', printValue_(location.ssChair)],
    [printedBilingualText_('Opening Prayer', '開會禱告'), '', printValue_(location.ssOpeningPrayer)],
    hymnRows.opening,
    [printedBilingualText_('Lesson / Study', '課程／學習'), formatSabbathSchoolLessonForPrint_(bulletin.sabbathSchoolLesson), printedBilingualText_('Congregation', '會眾')],
    hymnRows.closing,
    [printedBilingualText_('Closing Prayer', '結會禱告'), '', printValue_(location.closingPrayer)],
  ];
  appendProgramTable_(cell, studyRows, {
    columnWidths: PRINTED_QUEENS_LAYOUT.studyColumnWidths,
    rowPaddingBottom: PRINTED_QUEENS_LAYOUT.studyRowPaddingBottom,
    numberedListGap: PRINTED_QUEENS_LAYOUT.studyHymnGap,
  });
  appendBibleReadingPanel_(cell, location, true, bulletin.physicalBibleTranslations, studyRows, format);
}

function appendWorshipPanel_(cell, bulletin, includeClosingRows) {
  var location = bulletin.queens;
  appendPanelHeading_(
    cell,
    printedBilingualText_('THE CHURCH AT WORSHIP', '崇拜聚會'),
  );
  appendCenteredText_(cell, PRINTED_BULLETIN_CONFIG.worshipTime, PRINTED_BULLETIN_TYPE.bodySize, false);
  var worshipRowsBeforeSermon = [
    [printedBilingualText_('Chairman', '主席'), '', printValue_(location.chairPastoralPrayer)],
    [printedBilingualText_('Doxology', '頌讚'), printedBilingualText_('SDAH 694 — Praise God', '第497首 讚美上帝'), printedBilingualText_('Congregation', '會眾')],
    // The sermon speaker gives the invocation, as in the app (#707).
    [printedBilingualText_('Invocation', '宣召'), '', printValue_(location.sermon)],
    [printedBilingualText_('Hymn of Praise', '讚美詩'), formatHymnForPrint_(location.hymnOfPraise), printedBilingualText_('Congregation', '會眾')],
    [
      printedBilingualText_('Bible Reading', '讀經'),
      formatBibleReferenceForPrint_(location),
      printedBilingualText_('Congregation', '會眾'),
    ],
    [printedBilingualText_('Pastoral Prayer', '牧者禱告'), '', printValue_(location.chairPastoralPrayer)],
    [printedBilingualText_('Tithe & Offering', '十一奉獻'), formatPhysicalOfferingValue_(bulletin.tithePurpose), printValue_(location.offeringPrayer)],
    [
      printedBilingualText_('Special Music', '特別音樂'),
      formatSpecialMusicTitleForPrint_(location.specialMusicTitle, PRINTED_QUEENS_LAYOUT.worshipColumnWidths[1]),
      printValue_(location.specialMusic),
    ],
  ];
  var worshipRowsAfterSermon = [
    [printedBilingualText_('Hymn of Response', '回應詩'), formatHymnForPrint_(location.hymnOfResponse), printedBilingualText_('Congregation', '會眾')],
  ];
  var sermonRow = [
    printedBilingualText_('Sermon', '講道'),
    formatSermonTitleForPrint_(location),
    printValue_(location.sermon),
  ];
  if (includeClosingRows) {
    worshipRowsAfterSermon.push([
      printedBilingualText_('Benediction', '祝禱'),
      '',
      printValue_(location.sermon),
    ]);
    worshipRowsAfterSermon.push([
      printedBilingualText_('Postlude', '後奏'),
      printedBilingualText_('SDAH 690 — Dismiss Us, Lord', '第504首 散會頌'),
      printedBilingualText_('Congregation', '會眾'),
    ]);
  }
  var worshipColumns = { columnWidths: PRINTED_QUEENS_LAYOUT.worshipColumnWidths };
  appendProgramTable_(cell, worshipRowsBeforeSermon, worshipColumns);
  appendSermonRow_(cell, sermonRow, PRINTED_QUEENS_LAYOUT.worshipColumnWidths);
  appendProgramTable_(cell, worshipRowsAfterSermon, worshipColumns);
  if (includeClosingRows) {
    appendSilentPrayerHeading_(cell, 'Silent Prayer', '請默禱之後散會');
    // When this column is taller than the study column, the Tithe & Offering footer's
    // divider sits right under the prayer. These spacers only add height in
    // that case; a taller study column already leaves room.
    appendSpacer_(cell);
    appendSpacer_(cell);
  }
}

function appendCommunionPanel_(cell, bulletin) {
  var location = bulletin.queens;
  appendPanelHeading_(
    cell,
    printedBilingualText_('HOLY COMMUNION', '聖餐禮'),
  );
  appendProgramTable_(cell, [
    [printedBilingualText_('Hymn of Praise', '讚美詩'), formatHymnForPrint_(location.hymnOfPraise), printedBilingualText_('Congregation', '會眾')],
    [printedBilingualText_('Bible Reading', '讀經'), getPrintedCommunionServiceScripture_(), printedBilingualText_('Congregation', '會眾')],
  ]);
  appendPrintedCommunionPassageBox_(cell, bulletin, 'communion');
  appendCommunionOpeningActionsPanel_(cell, bulletin);
  appendCommunionContinuationActionsPanel_(cell, bulletin);
  appendCommunionClosingRows_(cell, bulletin);
}

// `studyRows` are the rows printed above it, which its verse shares the half
// with. A long verse prints smaller to fit under them, each language at its
// own size (#889). A Communion bulletin has a little more room.
function appendBibleReadingPanel_(cell, location, showPlaceholder, bibleTranslations, studyRows, format) {
  var reference = formatBibleReferenceForPrint_(location);
  if ((!reference || isPhysicalTbd_(reference)) && !showPlaceholder) {
    return;
  }

  var verseText = location.bibleVerseText || {};
  var referenceLabels = formatPhysicalBibleReferenceLabels_(location, bibleTranslations);
  var printedText = {
    chinese: verseText.chinese || referenceLabels.chinese,
    english: verseText.english || referenceLabels.english,
  };
  location.bibleTextFit = pickPrintedBibleTextSizes_(
    getPrintedQueensBibleTextColumns_(printedText, studyRows, format),
  );
  var table = cell.appendTable([
    ['今日經文', "Today's Verse"],
    [referenceLabels.chinese, referenceLabels.english],
    [printedText.chinese, printedText.english],
  ]);
  table.setBorderWidth(0);
  table.setColumnWidth(0, 170);
  table.setColumnWidth(1, 190);

  var alignments = [
    [DocumentApp.HorizontalAlignment.CENTER, DocumentApp.HorizontalAlignment.CENTER],
    [DocumentApp.HorizontalAlignment.CENTER, DocumentApp.HorizontalAlignment.CENTER],
    [DocumentApp.HorizontalAlignment.LEFT, DocumentApp.HorizontalAlignment.LEFT],
  ];
  for (var rowIndex = 0; rowIndex < 3; rowIndex += 1) {
    var row = table.getRow(rowIndex);
    for (var columnIndex = 0; columnIndex < 2; columnIndex += 1) {
      styleTableCell_(
        row.getCell(columnIndex),
        PRINTED_BULLETIN_TYPE.bodySize,
        rowIndex < 2,
        alignments[rowIndex][columnIndex],
      );
      if (rowIndex < 2) {
        var headerParagraph = row.getCell(columnIndex).getChild(0).asParagraph();
        var headerText = headerParagraph.editAsText();
        if (headerText.getText().length > 0) {
          setPrintedLatinBold_(headerText, 0, headerText.getText().length - 1);
        }
      } else {
        var verseCell = row.getCell(columnIndex);
        var verseSize = location.bibleTextFit[columnIndex === 0 ? 'chinese' : 'english'].size;
        for (var childIndex = 0; childIndex < verseCell.getNumChildren(); childIndex += 1) {
          if (verseCell.getChild(childIndex).getType() === DocumentApp.ElementType.PARAGRAPH) {
            setPrintedBibleTextSize_(verseCell.getChild(childIndex).asParagraph(), verseSize);
          }
        }
      }
      row.getCell(columnIndex).setPaddingTop(0);
      row.getCell(columnIndex).setPaddingBottom(0);
    }
  }
}

function renderCommunionPrintedBulletinDocument_(body, bulletin, nextBulletin) {
  // Keep this imposed order in sync with the Communion reference PDF:
  // back/announcements | cover, study | blank, blank | worship,
  // foot washing | the complete Holy Communion service. The regular
  // bulletin's footer (#833) is split over two doc pages here, so each half
  // lands on the right booklet page: the Sabbath School footer under its
  // verses (page 2), and the Tithe & Offering footer under worship (page 3). The
  // left half of the worship doc page is the blank page 6.
  appendBookletPage_(
    body,
    function (cell) {
      appendAnnouncementsPanel_(cell, bulletin, nextBulletin);
    },
    function (cell) {
      appendCoverPanel_(cell, bulletin, 'communion');
    },
    true,
  );
  appendBookletPage_(
    body,
    function (cell) {
      appendStudyPanel_(cell, bulletin, 'communion');
    },
    function (cell) {},
    false,
    function (sabbathSchoolCell, titheOfferingCell, titheOfferingQrCells) {
      appendPrintedFooters_(sabbathSchoolCell, titheOfferingCell, titheOfferingQrCells, 'queens');
    },
    getPrintedFooterOptions_('queens', { titheOffering: false }),
  );
  appendBookletPage_(
    body,
    function (cell) {},
    function (cell) {
      appendWorshipPanel_(cell, bulletin, false);
    },
    false,
    function (sabbathSchoolCell, titheOfferingCell, titheOfferingQrCells) {
      appendPrintedFooters_(sabbathSchoolCell, titheOfferingCell, titheOfferingQrCells, 'queens');
    },
    getPrintedFooterOptions_('queens', { sabbathSchool: false }),
  );
  appendBookletPage_(
    body,
    function (cell) {
      appendFootWashingPanel_(cell, bulletin);
    },
    function (cell) {
      appendCommunionPanel_(cell, bulletin);
    },
    false,
  );
}
