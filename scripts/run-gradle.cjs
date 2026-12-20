// Runs Gradle for build-android-native.mjs, and runs it again, a bounded number
// of times, when it failed only to fetch a plugin or dependency (#927).
//
// Android CI sometimes failed at the start of the build with "Plugin [id:
// 'org.gradle.toolchains.foojay-resolver-convention', version: '1.0.0'] was
// not found", from React Native's own settings file, and passed on a rerun. CI
// keeps no Gradle cache, so every build fetches its plugins and dependencies
// afresh and any network blip fails it. A failure of any other kind, such as a
// compile error, isn't retried: it fails at once, as before.
const { spawn } = require('node:child_process');

// Signs, in Gradle's failure report, that a fetch failed rather than the build.
// A plugin that can't be fetched is reported with no cause, so that report
// counts on its own; the rest are the network errors Gradle names as causes.
const TRANSIENT_FAILURES = [
  /could not resolve plugin artifact '/i,
  /\b(?:read|connect) timed out\b/i,
  /\bSocketTimeoutException\b/,
  /\bconnection (?:reset|refused|timed out)\b/i,
  /\bremote host terminated the handshake\b/i,
  /\bUnknownHostException\b|\btemporary failure in name resolution\b|\bno route to host\b/i,
  /\breceived status code (?:408|429|5\d\d)\b/i,
  /\bpremature end of (?:content-length delimited message body|chunk coded message body)\b/i,
];

// The repositories React Native's settings file names for its plugins, in its
// order: Maven Central, Google, and the Gradle Plugin Portal.
const PLUGIN_REPOSITORIES = [
  'https://repo.maven.apache.org/maven2/',
  'https://dl.google.com/dl/android/maven2/',
  'https://plugins.gradle.org/m2/',
];

const MAX_CAPTURE = 512 * 1024;

// Gradle's failure report: from "FAILURE:" (or "* What went wrong:") to the
// end, so text the build printed earlier, such as the JavaScript bundle's,
// can't make a compile error look like a network one.
const failureReport = (output) => {
  const start = [output.lastIndexOf('FAILURE:'), output.lastIndexOf('* What went wrong:')]
    .filter((index) => index >= 0)
    .reduce((first, index) => Math.min(first, index), Infinity);
  return Number.isFinite(start) ? output.slice(start) : '';
};

// The line of the report that shows the fetch failed, or null if it isn't a
// failed fetch.
const transientFailure = (output) => {
  const report = failureReport(output);
  for (const pattern of TRANSIENT_FAILURES) {
    const match = pattern.exec(report);
    if (match) {
      const lineStart = report.lastIndexOf('\n', match.index) + 1;
      const lineEnd = report.indexOf('\n', match.index);
      return report.slice(lineStart, lineEnd === -1 ? undefined : lineEnd).trim();
    }
  }
  return null;
};

// The addresses worth checking after the last attempt: each plugin Gradle
// couldn't fetch, in each repository, and each address it names as failing.
const failedAddresses = (output) => {
  const report = failureReport(output);
  const addresses = [];
  for (const [, coordinates] of report.matchAll(/could not resolve plugin artifact '([^']+)'/gi)) {
    const [group, artifact, version] = coordinates.split(':');
    if (!group || !artifact || !version) continue;
    const path = `${group.replace(/\./g, '/')}/${artifact}/${version}/${artifact}-${version}.pom`;
    for (const repository of PLUGIN_REPOSITORIES) addresses.push(repository + path);
  }
  for (const [, address] of report.matchAll(/Could not (?:GET|HEAD) '(https:\/\/[^'\s]+)'/g)) {
    addresses.push(address);
  }
  return [...new Set(addresses)].slice(0, 6);
};

// Each address's HTTP status now, or why it couldn't be reached, so the log
// says whether a repository was down or the file is really missing.
const checkAddresses = async (addresses, log) => {
  for (const address of addresses) {
    try {
      const response = await fetch(address, { method: 'HEAD', signal: AbortSignal.timeout(15000) });
      log(`  ${response.status} ${address}`);
    } catch (error) {
      log(`  ${error?.cause?.code || error?.name || 'error'} ${address}`);
    }
  }
};

// Runs the command once, showing its output as it comes, and keeps the end of
// it to read the failure from.
const runOnce = (command, args, options) =>
  new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, { ...options, stdio: ['inherit', 'pipe', 'pipe'] });
    let output = '';
    const keep = (stream) => (chunk) => {
      stream.write(chunk);
      output += chunk.toString();
      if (output.length > MAX_CAPTURE) output = output.slice(-MAX_CAPTURE);
    };
    child.stdout.on('data', keep(process.stdout));
    child.stderr.on('data', keep(process.stderr));
    child.on('error', reject);
    child.on('close', (status, signal) => resolvePromise({ status: status ?? 1, signal, output }));
  });

const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms));

/**
 * Runs Gradle, up to `attempts` times while it fails only to fetch something.
 * Each retry waits the next of `delaysMs` and adds --refresh-dependencies, so
 * nothing the failed attempt recorded about the fetch is reused. Resolves to
 * the last exit status: 0 once a run passes.
 */
const runGradle = async ({
  command = './gradlew',
  args,
  cwd,
  env = process.env,
  attempts = 3,
  delaysMs = [30000, 60000],
  log = (line) => console.error(line),
  check = checkAddresses,
}) => {
  const annotate = env.GITHUB_ACTIONS === 'true';
  let last = { status: 1, output: '' };
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const attemptArgs = attempt === 1 ? args : [...args, '--refresh-dependencies'];
    last = await runOnce(command, attemptArgs, { cwd, env });
    if (last.status === 0 && !last.signal) return 0;
    if (last.signal) return last.status || 1;
    const reason = transientFailure(last.output);
    if (!reason) return last.status;
    if (attempt === attempts) {
      const message = `Gradle still couldn't fetch a plugin or dependency after ${attempts} attempts: ${reason}`;
      log(annotate ? `::error::${message}` : message);
      const addresses = failedAddresses(last.output);
      if (addresses.length) {
        log('What those addresses answer now:');
        await check(addresses, log);
      }
      return last.status;
    }
    const delay = delaysMs[Math.min(attempt - 1, delaysMs.length - 1)] ?? 0;
    const message = `Gradle couldn't fetch a plugin or dependency (attempt ${attempt} of ${attempts}): ${reason}. Trying again in ${Math.round(delay / 1000)} s.`;
    log(annotate ? `::warning::${message}` : message);
    await sleep(delay);
  }
  return last.status;
};

module.exports = { runGradle, transientFailure, failedAddresses, failureReport, checkAddresses };
