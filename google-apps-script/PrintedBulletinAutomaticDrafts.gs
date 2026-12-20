/**
 * The weekly automatic draft of the printed bulletin (#855).
 *
 * Each Saturday around 9:30 am New York time, unless IT sets another time, a
 * weekly trigger makes that day's bulletin for each location as a separate
 * "(automatic draft)" Google Doc and Word copy, in an "Automatic drafts"
 * folder inside the location's folder, and leaves them there. It sends no
 * email or other notice. People still check and print the bulletin, and
 * Printed Bulletin → Create Word Doc… works as before.
 *
 * - No draft is made for a location whose hand copy (Create's Doc) already
 *   exists for that Sabbath.
 * - A draft someone has edited is never made again.
 * - Making the hand copy moves the draft's Word copy to the trash
 *   (trashAutomaticDraftWordCopy_), so each week has one .docx to print.
 *
 * Nothing here runs when the sheet opens: onOpen has no time to spare (#639).
 * The triggers belong to the account that installs them with
 * installAutomaticBulletinDrafts: the technology account, in the staff script
 * project (#784), never in the sheet's own script. The code reaches the sheet
 * only through buildBulletin_ and the other shared readers, which open it by
 * its ID there.
 *
 * The settings are Script Properties:
 * - PRINTED_BULLETIN_AUTO_SCHEDULE: the day and time, New York time, such as
 *   "SAT 09:30", the default. installAutomaticBulletinDrafts sets the weekly
 *   trigger from it, so run that again after changing it. Apps Script runs a
 *   weekly trigger within about 15 minutes either side of its time. A run
 *   makes the bulletin for the Sabbath on or after its day, so Saturday's
 *   makes that same day's.
 * - PRINTED_BULLETIN_AUTO_SKIP: Sabbaths to skip, such as
 *   "2026-12-26, 2027-01-02 brooklyn", or "off" to stop every week. No
 *   install needed.
 *
 * Each location is made in turn, and one that fails is tried again 5 minutes
 * later, 3 times in all. A location starts only in a run's first 2.5 minutes,
 * which leaves the rest of Apps Script's 6 minutes for it to finish; any left
 * go on in a run a minute later. What each run did, and any setting it can't
 * read, goes to its log (Apps Script → Executions).
 */
var AUTOMATIC_DRAFT_CONFIG = Object.freeze({
  scheduleProperty: 'PRINTED_BULLETIN_AUTO_SCHEDULE',
  skipProperty: 'PRINTED_BULLETIN_AUTO_SKIP',
  // The schedule the weekly trigger was installed with, which a run goes by.
  installedProperty: 'PRINTED_BULLETIN_AUTO_INSTALLED',
  defaultSchedule: 'SAT 09:30',
  timeZone: 'America/New_York',
  locations: ['queens', 'brooklyn'],
  folderName: 'Automatic drafts',
  titleSuffix: ' (automatic draft)',
  weeklyHandler: 'runAutomaticBulletinDrafts',
  soonHandler: 'runAutomaticBulletinDraftsSoon',
  // A run counts from this long before the set time, as the weekly trigger
  // can come 15 minutes early, to this long after it, for the retries.
  earlyMinutes: 20,
  lateMinutes: 180,
  startBudgetMs: 150000,
  continueAfterMs: 60000,
  retryAfterMs: 300000,
  maxTries: 3,
  // A run that stopped without letting go of the week (a timeout) is taken
  // over after this.
  claimMs: 420000,
  lockWaitMs: 90000,
});

var AUTOMATIC_DRAFT_DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
var AUTOMATIC_DRAFT_WEEKDAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

// The statuses that end a location's week. 'retry' doesn't.
var AUTOMATIC_DRAFT_DONE = ['made', 'hand', 'edited', 'notMade', 'skipped', 'failed'];

/**
 * Starts the weekly drafts, at the time in PRINTED_BULLETIN_AUTO_SCHEDULE:
 * run it in the staff project's editor, as the technology account, or through
 * #784's setUpStaffTriggers, and again after changing the time. Safe to run
 * again, as it replaces its own triggers. Only an account in
 * PHYSICAL_BULLETIN_ADMIN_EMAILS can. The run handlers are public, as
 * triggers need, and harmless when called by hand: a run counts only around
 * the set time, and the week's record lets each Sabbath run once.
 */
function installAutomaticBulletinDrafts() {
  requirePrintedBulletinAdmin_();
  var properties = PropertiesService.getScriptProperties();
  var schedule = parseAutomaticDraftSchedule_(properties.getProperty(AUTOMATIC_DRAFT_CONFIG.scheduleProperty));
  if (schedule.problem) {
    throw new Error(schedule.problem);
  }
  removeAutomaticDraftTriggers_([AUTOMATIC_DRAFT_CONFIG.weeklyHandler, AUTOMATIC_DRAFT_CONFIG.soonHandler]);
  ScriptApp.newTrigger(AUTOMATIC_DRAFT_CONFIG.weeklyHandler)
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay[AUTOMATIC_DRAFT_WEEKDAYS[schedule.day]])
    .atHour(Math.floor(schedule.minutes / 60))
    .nearMinute(schedule.minutes % 60)
    .create();
  properties.setProperty(AUTOMATIC_DRAFT_CONFIG.installedProperty, formatAutomaticDraftSchedule_(schedule));
  return 'Weekly automatic drafts installed for ' + formatAutomaticDraftSchedule_(schedule) + ', New York time.';
}

/** Run from the Apps Script editor to stop the weekly drafts for good. */
function uninstallAutomaticBulletinDrafts() {
  requirePrintedBulletinAdmin_();
  removeAutomaticDraftTriggers_([AUTOMATIC_DRAFT_CONFIG.weeklyHandler, AUTOMATIC_DRAFT_CONFIG.soonHandler]);
  PropertiesService.getScriptProperties().deleteProperty(AUTOMATIC_DRAFT_CONFIG.installedProperty);
  return 'Weekly automatic drafts removed.';
}

/** The weekly trigger. */
function runAutomaticBulletinDrafts() {
  return runAutomaticBulletinDraftsAt_(new Date());
}

/** The one-off trigger that goes on with a run, or tries a location again. */
function runAutomaticBulletinDraftsSoon() {
  removeAutomaticDraftTriggers_([AUTOMATIC_DRAFT_CONFIG.soonHandler]);
  return runAutomaticBulletinDraftsAt_(new Date());
}

function runAutomaticBulletinDraftsAt_(nowDate) {
  var config = AUTOMATIC_DRAFT_CONFIG;
  var startedAt = nowDate.getTime();
  var properties = PropertiesService.getScriptProperties();
  var settings = readAutomaticDraftSettings_(properties);
  settings.problems.forEach(function (problem) {
    Logger.log(problem);
  });
  if (settings.skip.off) {
    Logger.log(config.skipProperty + ' is off: no drafts.');
    return 'off';
  }
  var sabbath = getAutomaticDraftSabbath_(getAutomaticDraftClock_(nowDate), settings.schedule);
  if (!sabbath) {
    Logger.log('Not around the set time, ' + formatAutomaticDraftSchedule_(settings.schedule) + ': no drafts.');
    return 'not due';
  }

  var key = PRINTED_BULLETIN_CONFIG.automaticDraftPropertyPrefix + sabbath;
  var claim = updateAutomaticDraftRecord_(properties, key, function (record) {
    if (record.done || (record.claimedAt && startedAt - record.claimedAt < config.claimMs)) {
      return false;
    }
    record.claimedAt = startedAt;
    return true;
  });
  if (!claim.locked) {
    setAutomaticDraftSoonTrigger_(new Date(startedAt + config.continueAfterMs));
    return 'busy';
  }
  if (!claim.result) {
    return 'done or running';
  }

  var record = claim.record;
  var waitUntil = 0;
  config.locations.forEach(function (location) {
    var previous = record.locations[location] || {};
    if (AUTOMATIC_DRAFT_DONE.indexOf(previous.status) !== -1) {
      return;
    }
    var now = getAutomaticDraftTime_();
    if (now - startedAt > config.startBudgetMs || (previous.retryAt && previous.retryAt > now)) {
      waitUntil = Math.max(waitUntil, previous.retryAt || 0, now + config.continueAfterMs);
      return;
    }
    var result = makeAutomaticDraftSafely_(properties, sabbath, location, settings, previous);
    record = updateAutomaticDraftRecord_(properties, key, function (fresh) {
      fresh.locations[location] = settleAutomaticDraft_(properties, sabbath, location, result);
      return true;
    }, true).record;
    Logger.log(describeAutomaticDraftResult_(sabbath, location, record.locations[location]));
    if (result.status === 'retry') {
      waitUntil = Math.max(waitUntil, result.retryAt);
    }
  });

  var finished = config.locations.every(function (location) {
    return AUTOMATIC_DRAFT_DONE.indexOf((record.locations[location] || {}).status) !== -1;
  });
  if (finished) {
    prunePrintedBulletinProperties_();
  } else if (waitUntil) {
    setAutomaticDraftSoonTrigger_(new Date(Math.max(waitUntil, getAutomaticDraftTime_() + config.continueAfterMs)));
  }
  updateAutomaticDraftRecord_(properties, key, function (fresh) {
    delete fresh.claimedAt;
    if (finished) {
      fresh.done = true;
    }
    return true;
  }, true);
  return finished ? 'finished' : 'continues';
}

// The time now, in milliseconds: one place, so tests can move it.
function getAutomaticDraftTime_() {
  return new Date().getTime();
}

// ---------- Settings and the schedule ----------

/**
 * The settings, and what's wrong with them, for the log. A run goes by the
 * schedule the trigger was installed with; a changed setting waits for the
 * next install.
 */
function readAutomaticDraftSettings_(properties) {
  var config = AUTOMATIC_DRAFT_CONFIG;
  var wanted = parseAutomaticDraftSchedule_(properties.getProperty(config.scheduleProperty));
  var installedText = properties.getProperty(config.installedProperty);
  var schedule = installedText ? parseAutomaticDraftSchedule_(installedText) : wanted;
  var skip = parseAutomaticDraftSkip_(properties.getProperty(config.skipProperty));
  var problems = [wanted.problem]
    .concat(
      !wanted.problem && formatAutomaticDraftSchedule_(wanted) !== formatAutomaticDraftSchedule_(schedule)
        ? [
            config.scheduleProperty + ' is ' + formatAutomaticDraftSchedule_(wanted) + ', but the trigger runs at ' +
              formatAutomaticDraftSchedule_(schedule) + '. Run installAutomaticBulletinDrafts to change it.',
          ]
        : [],
    )
    .concat(skip.problems.map(function (entry) {
      return config.skipProperty + ': "' + entry + '" can\'t be read, so it skips nothing. Write a Saturday as ' +
        'YYYY-MM-DD, then queens or brooklyn to skip only one.';
    }))
    .filter(Boolean);
  return { schedule: schedule, skip: skip, problems: problems };
}

/**
 * "SAT 09:30" as { day: 6, minutes: 570 }: the day, Sunday 0, and minutes
 * after midnight. Days can be written in full, and the time in 24 hours. One
 * it can't read is the default, with a problem saying so.
 */
function parseAutomaticDraftSchedule_(value) {
  var text = String(value || '').trim();
  var match = (text || AUTOMATIC_DRAFT_CONFIG.defaultSchedule)
    .toUpperCase()
    .match(/^(SUN|MON|TUE|WED|THU|FRI|SAT)[A-Z]*\.?\s+(\d{1,2}):(\d{2})$/);
  var hours = match ? Number(match[2]) : -1;
  var minutes = match ? Number(match[3]) : -1;
  if (!match || hours > 23 || minutes > 59) {
    var fallback = parseAutomaticDraftSchedule_('');
    fallback.problem =
      AUTOMATIC_DRAFT_CONFIG.scheduleProperty + ' "' + text + '" isn\'t a day and time such as ' +
      AUTOMATIC_DRAFT_CONFIG.defaultSchedule + ', so the default is used.';
    return fallback;
  }
  return { day: AUTOMATIC_DRAFT_DAYS.indexOf(match[1]), minutes: hours * 60 + minutes, problem: '' };
}

function formatAutomaticDraftSchedule_(schedule) {
  return AUTOMATIC_DRAFT_DAYS[schedule.day] + ' ' + pad2_(Math.floor(schedule.minutes / 60)) + ':' + pad2_(schedule.minutes % 60);
}

/**
 * The skip setting: "off" (or "all") stops every week; otherwise Sabbaths,
 * each with the locations to skip, or both when none is named. Commas,
 * semicolons or new lines separate them. What it can't read is listed for the
 * log, and skips nothing.
 */
function parseAutomaticDraftSkip_(value) {
  var skip = { off: false, sabbaths: {}, problems: [] };
  String(value || '')
    .split(/[,;\n\r]+/)
    .forEach(function (entry) {
      var words = entry.trim().toLowerCase().split(/\s+/).filter(Boolean);
      if (!words.length) {
        return;
      }
      if (words.length === 1 && (words[0] === 'off' || words[0] === 'all')) {
        skip.off = true;
        return;
      }
      var date = /^\d{4}-\d{2}-\d{2}$/.test(words[0]) ? toIsoDate_(words[0]) : '';
      var locations = words.slice(1);
      var readable =
        date &&
        getAutomaticDraftWeekday_(date) === 6 &&
        locations.every(function (location) {
          return AUTOMATIC_DRAFT_CONFIG.locations.indexOf(location) !== -1;
        });
      if (!readable) {
        skip.problems.push(entry.trim());
        return;
      }
      var skipped = skip.sabbaths[date] || [];
      (locations.length ? locations : AUTOMATIC_DRAFT_CONFIG.locations).forEach(function (location) {
        if (skipped.indexOf(location) === -1) {
          skipped.push(location);
        }
      });
      skip.sabbaths[date] = skipped;
    });
  return skip;
}

function isAutomaticDraftSkipped_(skip, sabbath, location) {
  return skip.off || (skip.sabbaths[sabbath] || []).indexOf(location) !== -1;
}

// Now in New York: { date: 'yyyy-MM-dd', minutes } after midnight.
function getAutomaticDraftClock_(nowDate) {
  var parts = Utilities.formatDate(nowDate, AUTOMATIC_DRAFT_CONFIG.timeZone, 'yyyy-MM-dd HH:mm').split(' ');
  var time = parts[1].split(':');
  return { date: parts[0], minutes: Number(time[0]) * 60 + Number(time[1]) };
}

function getAutomaticDraftWeekday_(date) {
  var parts = date.split('-');
  return new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))).getUTCDay();
}

/**
 * The Sabbath a run now makes, the first on or after today, if now is the
 * schedule's day and around its time: from 20 minutes before, as the weekly
 * trigger can come 15 minutes early, to 3 hours after, for the retries.
 * Otherwise null, as for a run by hand on another day. The clocks change at
 * 2 am on Sundays, so New York time is all it needs.
 */
function getAutomaticDraftSabbath_(now, schedule) {
  var config = AUTOMATIC_DRAFT_CONFIG;
  var since = now.minutes - schedule.minutes;
  if (getAutomaticDraftWeekday_(now.date) !== schedule.day || since < -config.earlyMinutes || since > config.lateMinutes) {
    return null;
  }
  return getClosestSaturdayDate_(now.date);
}

// ---------- One location's draft ----------

/**
 * What to do for a location: skip it, leave it to the hand copy, leave a
 * draft someone edited, or make the draft (again).
 */
function decideAutomaticDraft_(facts) {
  if (facts.skipped) {
    return 'skipped';
  }
  if (facts.handCopy) {
    return 'hand';
  }
  if (facts.draftEdited) {
    return 'edited';
  }
  return 'make';
}

function makeAutomaticDraftSafely_(properties, sabbath, location, settings, previous) {
  try {
    return makeAutomaticDraft_(properties, sabbath, location, settings, previous);
  } catch (error) {
    var tries = (Number(previous.tries) || 0) + 1;
    return {
      status: tries >= AUTOMATIC_DRAFT_CONFIG.maxTries ? 'failed' : 'retry',
      tries: tries,
      retryAt: getAutomaticDraftTime_() + AUTOMATIC_DRAFT_CONFIG.retryAfterMs,
      error: String((error && error.message) || error).split('\n')[0],
      doc: previous.doc || '',
      docx: previous.docx || '',
      updated: previous.updated || 0,
    };
  }
}

function makeAutomaticDraft_(properties, sabbath, location, settings, previous) {
  var handCopy = findPrintedBulletinDocFile_(properties, location, sabbath);
  var draftFile = openAutomaticDraftFile_(previous.doc);
  var action = decideAutomaticDraft_({
    skipped: isAutomaticDraftSkipped_(settings.skip, sabbath, location),
    handCopy: Boolean(handCopy),
    draftEdited: Boolean(draftFile && draftFile.getLastUpdated().getTime() !== previous.updated),
  });
  if (action === 'skipped') {
    return { status: 'skipped' };
  }
  if (action === 'hand') {
    return { status: 'hand' };
  }
  if (action === 'edited') {
    return { status: 'edited', doc: previous.doc, docx: previous.docx || '', updated: previous.updated };
  }

  // Queens chooses Regular or Holy Communion from Special Remark, as Create's
  // automatic choice does. Brooklyn has no Communion layout yet.
  var prepared = preparePrintedBulletinToRender_(
    sabbath,
    location === 'queens' ? 'auto' : 'regular',
    location,
    {},
    null,
  );
  if (prepared.verseProblem) {
    return { status: 'notMade', reason: 'Weekly Data has no readable Bible Verses' };
  }
  var title = getPrintedBulletinTitle_(location, sabbath, prepared.format) + AUTOMATIC_DRAFT_CONFIG.titleSuffix;
  var document = draftFile ? DocumentApp.openById(previous.doc) : DocumentApp.create(title);
  try {
    return renderAutomaticDraft_(properties, document, title, location, prepared, previous);
  } catch (error) {
    // A Doc this try made goes, so the next try starts again.
    if (!draftFile) {
      trashAutomaticDraftFile_(document.getId());
    }
    throw error;
  }
}

function renderAutomaticDraft_(properties, document, title, location, prepared, previous) {
  renderPrintedBulletinDocument_(document, prepared.bulletin, prepared.nextBulletin, prepared.format, location);
  document.saveAndClose();

  var file = DriveApp.getFileById(document.getId());
  file.setName(title);
  file.moveTo(getAutomaticDraftFolder_(location));
  var copy = makePrintedBulletinWordCopyFile_(file, properties);
  if (previous.docx && previous.docx !== copy.file.getId()) {
    // Made again under another name, as Holy Communion after Regular.
    trashAutomaticDraftFile_(previous.docx);
  }
  return {
    status: 'made',
    format: prepared.format,
    doc: file.getId(),
    docx: copy.file.getId(),
    // Read last, after every change the script makes: a later time means
    // someone edited the draft.
    updated: DriveApp.getFileById(file.getId()).getLastUpdated().getTime(),
  };
}

/**
 * The location's record once its result is in. Inside the script lock, which
 * Create also holds while it makes the hand copy: a hand copy made while the
 * draft rendered wins, and the draft's Word copy goes to the trash.
 */
function settleAutomaticDraft_(properties, sabbath, location, result) {
  if (result.status !== 'made' || !findPrintedBulletinDocFile_(properties, location, sabbath)) {
    return result;
  }
  trashAutomaticDraftFile_(result.docx);
  return { status: 'hand' };
}

// One line for the run's log: what happened to a location's draft.
function describeAutomaticDraftResult_(sabbath, location, result) {
  var what = {
    made: 'made (' + result.format + ')',
    hand: 'not made: the hand copy exists',
    edited: 'left as it is: someone edited the draft',
    notMade: 'not made: ' + result.reason,
    skipped: 'skipped, as ' + AUTOMATIC_DRAFT_CONFIG.skipProperty + ' says',
    retry: 'failed, try ' + result.tries + ', tried again in 5 minutes: ' + result.error,
    failed: 'failed ' + result.tries + ' times; make it by hand: ' + result.error,
  }[result.status];
  return 'Automatic draft, ' + location + ', ' + sabbath + ': ' + what + '.';
}

function openAutomaticDraftFile_(fileId) {
  if (!fileId) {
    return null;
  }
  try {
    var file = DriveApp.getFileById(fileId);
    return file.isTrashed() ? null : file;
  } catch (error) {
    return null;
  }
}

function trashAutomaticDraftFile_(fileId) {
  var file = openAutomaticDraftFile_(fileId);
  if (file) {
    file.setTrashed(true);
  }
}

// The location folder's "Automatic drafts" folder, made the first time.
function getAutomaticDraftFolder_(location) {
  var parent = DriveApp.getFolderById(getPrintedBulletinOutputFolderId_(location));
  var folders = parent.getFoldersByName(AUTOMATIC_DRAFT_CONFIG.folderName);
  while (folders.hasNext()) {
    var folder = folders.next();
    if (!folder.isTrashed()) {
      return folder;
    }
  }
  return parent.createFolder(AUTOMATIC_DRAFT_CONFIG.folderName);
}

// ---------- The week's record ----------

/**
 * Reads the Sabbath's record, lets change() edit it, and saves it, all in the
 * script lock. change() returns its result, or false to save nothing. If the
 * lock is still busy after a wait, as during a long Create, it returns
 * { locked: false } with nothing read or saved, unless evenUnlocked: a
 * finished draft's files are recorded anyway, so the next run doesn't make
 * them again.
 */
function updateAutomaticDraftRecord_(properties, key, change, evenUnlocked) {
  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(AUTOMATIC_DRAFT_CONFIG.lockWaitMs);
  if (!locked && !evenUnlocked) {
    return { locked: false, result: false, record: null };
  }
  try {
    var record = null;
    try {
      record = JSON.parse(properties.getProperty(key) || 'null');
    } catch (error) {
      record = null;
    }
    record = record && typeof record === 'object' ? record : {};
    record.locations = record.locations || {};
    var result = change(record);
    if (result !== false) {
      properties.setProperty(key, JSON.stringify(record));
    }
    return { locked: locked, result: result, record: record };
  } finally {
    if (locked) {
      lock.releaseLock();
    }
  }
}

// ---------- Triggers ----------

function setAutomaticDraftSoonTrigger_(at) {
  removeAutomaticDraftTriggers_([AUTOMATIC_DRAFT_CONFIG.soonHandler]);
  ScriptApp.newTrigger(AUTOMATIC_DRAFT_CONFIG.soonHandler).timeBased().at(at).create();
}

function removeAutomaticDraftTriggers_(handlers) {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (handlers.indexOf(trigger.getHandlerFunction()) !== -1) {
      ScriptApp.deleteTrigger(trigger);
    }
  });
}
