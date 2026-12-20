/**
 * The bulletin spreadsheet's own script (#784). All the code is in the staff
 * project, which this script uses as the library `Staff`, pinned to the
 * version each deploy saves. Only the technology group can change that code.
 * This file builds the menus and passes each click, dialog call and edit to
 * the library, which runs it as the person at the sheet.
 *
 * Every deploy from main replaces this file, so a change made here in the
 * editor doesn't last. See docs/operations/bulletin-automation.md.
 */

function onOpen() {
  // The menu first, with no library call, so nothing can keep it from showing.
  SpreadsheetApp.getUi()
    .createMenu('Printed Bulletin')
    .addItem('Create Word Doc…', 'createPrintedBulletinFromPrompt')
    .addToUi();
  try {
    Staff.showBulletinOpenNotices();
  } catch (error) {
    Logger.log('Bulletin open notices skipped: ' + error);
  }
}

function onEdit(e) {
  Staff.handleBulletinSheetEdit(e);
}

function createPrintedBulletinFromPrompt() {
  return Staff.openPrintedBulletinDialog();
}

// The dialogs call these, and a dialog can only call the sheet's own script.
// The Create Word Doc dialog:
function getPrintedBulletinPromptData(requestedDate, requestedLocation) {
  return Staff.getPrintedBulletinPromptData(requestedDate, requestedLocation);
}

function getPrintedBulletinPromptWarning(reference, confirmed, options) {
  return Staff.getPrintedBulletinPromptWarning(reference, confirmed, options);
}

function createPrintedBulletinFromRequest(request) {
  return Staff.createPrintedBulletinFromRequest(request);
}

// The name check's dialog:
function addScheduleNameToDictionary(request) {
  return Staff.addScheduleNameToDictionary(request);
}

function openNameDictionaryFromDialog() {
  return Staff.openNameDictionaryFromDialog();
}
