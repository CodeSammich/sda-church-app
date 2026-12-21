/**
 * The staff project (#784): this code, deployed as a standalone Apps Script
 * project that the technology group edits. It serves the bulletin API as a
 * web app, and the bulletin spreadsheet uses it as the library `Staff`. The
 * sheet's own script (google-apps-script/sheet/) only builds the menus and
 * passes each click, dialog call and edit to the functions here.
 *
 * Code in the staff project runs in one of three ways:
 * - as the person at the sheet, through the library: the menus, the dialog,
 *   the open-time alerts and the edit-time checks (handleBulletinSheetEdit);
 * - as the account that set up its triggers: the open-time upkeep and the
 *   long-verse notice, created for the sheet by its ID (setUpStaffTriggers);
 * - as the account that deployed it: the web app (doGet).
 * Only a script bound to the sheet can show an alert or a dialog, so whatever
 * shows one runs through the library.
 *
 * Every function without a trailing underscore can be called by anyone who
 * can view the staff project, from a script of their own, running as them.
 * Keep each one harmless that way, or admin-only.
 */

// The handlers setUpStaffTriggers owns. It replaces their triggers, and no
// others, so #855's automatic-draft triggers are left alone.
var STAFF_TRIGGER_HANDLERS = ['runBulletinOpenUpkeep', 'noticeWeeklyDataVersesOnEdit'];

/**
 * Run once in the staff project's editor, as the account that deploys its web
 * app, right after the first deploy. Running it asks Google for every
 * permission the code uses; until then the new web app answers "authorization
 * required". It checks the one required setting, BULLETIN_SPREADSHEET_ID, and
 * whether this account can run setUpStaffTriggers. It also names the optional
 * settings that are set and those using the built-in default, never values.
 */
function authorizeStaffProject() {
  var spreadsheet = getBulletinSpreadsheet_();
  var properties = PropertiesService.getScriptProperties();
  var names = getStaffOptionalSettingNames_();
  var set = names.filter(function (name) {
    return Boolean(properties.getProperty(name));
  });
  var unset = names.filter(function (name) {
    return set.indexOf(name) === -1;
  });
  var lines = [
    'Authorized. The bulletin sheet is "' + spreadsheet.getName() + '".',
    isPrintedBulletinAdmin_()
      ? 'This account can run setUpStaffTriggers.'
      : 'Before running setUpStaffTriggers, add this account\'s address to the Script Property ' +
        PRINTED_BULLETIN_CONFIG.adminEmailsProperty +
        '.',
    'Optional settings that are set: ' + (set.length ? set.join(', ') : 'none') + '.',
    'Using the built-in default: ' + (unset.length ? unset.join(', ') : 'none') + '.',
  ];
  Logger.log(lines.join('\n'));
  return lines;
}

// The optional settings: each overrides a built-in default (a font, the Word
// copy's line height, a Drive folder or image), so none has to be set.
function getStaffOptionalSettingNames_() {
  var config = PRINTED_BULLETIN_CONFIG;
  return [
    PRINTED_BULLETIN_TYPE.latinFontProperty,
    PRINTED_BULLETIN_TYPE.chineseFontProperty,
    PRINTED_BULLETIN_TYPE.chineseFallbackFontProperty,
    PRINTED_BULLETIN_WORD_COPY.lineHeightProperty,
    config.outputFolderProperty,
    config.queensOutputFolderProperty,
    config.brooklynOutputFolderProperty,
    config.churchSketchImageProperty,
    config.lastSupperImageProperty,
    config.sdaLogoImageProperty,
    config.zelleQrImageProperty,
    config.mobileAppQrImageProperty,
    config.qrImageFolderProperty,
  ];
}

/**
 * Run once in the staff project's editor, after authorizeStaffProject, as an
 * admin (PHYSICAL_BULLETIN_ADMIN_EMAILS). It creates the staff project's
 * triggers for the bulletin sheet, by its ID, owned by whoever runs it: the
 * upkeep when the sheet opens, and the long-verse notice on each edit. It
 * also installs #855's automatic drafts. Safe to run again: it replaces its
 * own triggers.
 */
function setUpStaffTriggers() {
  requirePrintedBulletinAdmin_();
  if (SpreadsheetApp.getActiveSpreadsheet()) {
    // The sheet's own script handles its open and its edits itself.
    throw new Error('Run setUpStaffTriggers in the staff project, not in the sheet\'s script.');
  }
  var spreadsheet = getBulletinSpreadsheet_();
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (STAFF_TRIGGER_HANDLERS.indexOf(trigger.getHandlerFunction()) !== -1) {
      ScriptApp.deleteTrigger(trigger);
    }
  });
  ScriptApp.newTrigger('runBulletinOpenUpkeep').forSpreadsheet(spreadsheet).onOpen().create();
  ScriptApp.newTrigger('noticeWeeklyDataVersesOnEdit').forSpreadsheet(spreadsheet).onEdit().create();
  var installed = ['the upkeep when the sheet opens', 'the long-verse notice on each edit'];
  if (typeof installAutomaticBulletinDrafts === 'function') {
    installAutomaticBulletinDrafts();
    installed.push('the automatic drafts (#855)');
  }
  Logger.log('Installed: ' + installed.join('; ') + '.');
  return installed;
}

/**
 * The staff project's trigger when the sheet opens: the upkeep, then the Hymn
 * Bank check (#619). It has six minutes, where the sheet's own open has 30
 * seconds (#639), and shows nothing: the sheet's script shows the alerts
 * (showBulletinOpenNotices).
 */
function runBulletinOpenUpkeep() {
  try {
    maintainBulletinScheduleOnOpen_();
  } catch (error) {
    Logger.log('Automatic schedule maintenance skipped: ' + error);
  }
  ensureHymnBankTabSafely_();
}

/**
 * The staff project's trigger on each edit: the long-verse notice (#889),
 * which looks up passages, so it needs permissions the sheet's simple onEdit
 * doesn't have. It never throws.
 */
function noticeWeeklyDataVersesOnEdit(e) {
  noticeLongWeeklyDataVerses_(e);
}

/**
 * The sheet's onEdit passes each edit here, as the person editing: the
 * English-only guard, the roster checks, and the name check's plain alert.
 * Google lets only an installable trigger in the sheet's own script show the
 * name check's dialog, and the sheet's script has none, so the alert is it.
 */
function handleBulletinSheetEdit(e) {
  onEdit(e);
}
