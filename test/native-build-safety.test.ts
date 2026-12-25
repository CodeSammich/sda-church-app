import { mkdtempSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const androidBuildScript = resolve(
  process.cwd(),
  'scripts/build-android-native.mjs',
);
const androidSigningPlugin = readFileSync(
  resolve(process.cwd(), 'plugins/withAndroidLocalSigning.js'),
  'utf8',
);
const signingVariables = [
  'ANDROID_KEYSTORE_PATH',
  'ANDROID_KEYSTORE_PASSWORD',
  'ANDROID_KEY_ALIAS',
  'ANDROID_KEY_PASSWORD',
];

const runAndroidBuild = (args: string[]) => {
  const environment = { ...process.env };
  for (const variable of signingVariables) {
    delete environment[variable];
  }

  const result = spawnSync(process.execPath, [androidBuildScript, ...args], {
    cwd: process.cwd(),
    encoding: 'utf8',
    env: environment,
  });

  return `${result.stdout || ''}\n${result.stderr || ''}`;
};

describe('native Android build safety gates', () => {
  it('fails a release build before prebuild when signing values are absent', () => {
    const output = runAndroidBuild(['--apk']);

    expect(output).toContain(
      'Android release signing is required',
    );
    expect(output).toContain('build:android:apk:debug');
  });

  it('does not allow debug signing for an AAB build', () => {
    expect(runAndroidBuild(['--debug'])).toContain(
      '--debug is supported only for an Android APK build',
    );
  });

  it('builds a debug-signed APK as the preview app, and a store build never', () => {
    // #378: the preview gets its own app ID, so it installs beside the store app.
    const script = readFileSync(androidBuildScript, 'utf8');
    expect(script).toContain("if (isDebugSigning) {\n  process.env.APP_VARIANT = 'preview';\n} else {\n  delete process.env.APP_VARIANT;\n}");
    // A reused android/ project is regenerated when its app ID doesn't match.
    expect(script).toContain('generatedPackage !== appPackage');
    expect(script).toContain('|| forcePrebuild || packageChanged');
    // The audio test runs against the debug-signed preview by default.
    expect(readFileSync(resolve(process.cwd(), 'scripts/e2e/android-bible-audio.sh'), 'utf8')).toContain(
      'PKG="${E2E_PACKAGE:-org.nyccsda.app.preview}"',
    );
  });

  it('avoids Groovy signing-variable names that shadow DSL methods', () => {
    expect(androidSigningPlugin).toContain('def signingKeyAlias');
    expect(androidSigningPlugin).toContain('def signingKeyPassword');
    expect(androidSigningPlugin).toContain('keyAlias signingKeyAlias');
    expect(androidSigningPlugin).toContain('keyPassword signingKeyPassword');
    expect(androidSigningPlugin).not.toContain('def keyAlias =');
    expect(androidSigningPlugin).not.toContain('def keyPassword =');
  });
});

const readRepoFile = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

// The Android preview workflow, parsed, and the script its notice and comment
// jobs share.
const previewWorkflow = () => require('js-yaml').load(readRepoFile('.github/workflows/android-preview-apk.yml'));
const previewCommentScript = (): string => previewWorkflow().jobs.comment.steps[0].run;

describe('Android preview APK', () => {
  it('keeps the job name the Main protection ruleset requires', () => {
    // Required check: "Build Android debug APK (ARM)". Renaming the job without
    // updating the ruleset blocks every release PR.
    expect(readRepoFile('.github/workflows/android-preview-apk.yml'))
      .toContain('name: Build Android debug APK (ARM)');
  });

  it('builds only release PRs, not Dependabot PRs into main', () => {
    expect(readRepoFile('.github/workflows/android-preview-apk.yml'))
      .toContain("github.event.pull_request.head.ref == 'release-candidate'");
  });

  it('comments a link that downloads the APK itself, replacing only its own earlier links', () => {
    const workflow = readRepoFile('.github/workflows/android-preview-apk.yml');
    // Unzipped, so a phone's browser downloads the .apk (#537).
    expect(workflow).toContain('archive: false');
    // Concurrency groups span the repository, so main's pull_request_target copy,
    // which still runs on the 1.4.0 release PR, mustn't share this group.
    expect(workflow).toContain('group: android-preview-apk-${{ github.event_name }}-');
    expect(workflow).toContain('<!-- android-test-apk sha=$SHA -->');
    // The comment trusts nothing from the build job, which runs pull request
    // code, but its result: it finds each run's APK, and its run's commit,
    // through GitHub's API.
    const comment = previewCommentScript();
    expect(workflow).not.toContain('needs.build.outputs');
    expect(comment).toContain('gh api "repos/$REPO/actions/runs/$1/artifacts"');
    expect(comment).toContain('.workflow_run.head_sha == env.APK_SHA');
    expect(comment).toContain('APK_NAME="sda-church-app-pr-$PR-$1-arm-debug.apk"');
    expect(comment).toContain('found=$(apk "$RUN_ID" "$SHA")');
    expect(workflow.slice(workflow.indexOf('\n  comment:\n'))).toContain('SHA: ${{ github.event.pull_request.head.sha }}');
    expect(comment).toContain('Each SHA-256 is the one its upload recorded with GitHub');
    expect(workflow).toContain(
      'select(.user.login == "github-actions[bot]" and (.body | startswith("<!-- android-test-apk")))',
    );
  });

  it('says at once that a newer build is on the way, then replaces that with its link', () => {
    const { jobs } = previewWorkflow();
    const script = previewCommentScript();
    // The notice starts with the build rather than after it, so the PR's
    // comment never offers the previous build as the newest while this one
    // builds. It never fails the run, so a rerun of failed jobs doesn't post
    // it over the link.
    expect(jobs.notice.needs).toBe('resolve-pr');
    expect(jobs.notice.steps[0]['continue-on-error']).toBe(true);
    expect(jobs.notice.steps[0].env.PHASE).toBe('notice');
    // Both jobs run one script (a YAML anchor), each its own part of it.
    expect(jobs.comment.steps[0].run).toBe(jobs.notice.steps[0].run);
    expect(script.indexOf('if [ "$PHASE" = notice ]; then')).toBeLessThan(
      script.indexOf('<!-- android-test-apk pending sha=$SHA -->'),
    );
    expect(script.indexOf('<!-- android-test-apk pending sha=$SHA -->')).toBeLessThan(
      script.indexOf('<!-- android-test-apk sha=$SHA -->'),
    );
    // A failure posts why, and fails too, so the run shows it.
    expect(script).toMatch(/<!-- android-test-apk failed sha=\$SHA -->[\s\S]+post "\$body"[\s\S]+exit 1\n/);
  });

  it("posts the link only after the build attempt it belongs to, so a rerun can't report an earlier attempt (#927)", () => {
    const { jobs } = previewWorkflow();
    // It needs the build, so it starts once this attempt's build finishes, and
    // reruns after the build when the failed jobs are rerun. It takes the
    // build's result from GitHub rather than polling for it.
    expect(jobs.comment.needs).toEqual(['resolve-pr', 'notice', 'build']);
    expect(jobs.comment.steps[0].env.BUILD_RESULT).toBe('${{ needs.build.result }}');
    expect(jobs.comment.steps[0].env.PHASE).toBe('link');
    expect(previewCommentScript()).not.toContain('/jobs');
    // It reports a failed build too, but a cancelled run, such as one a newer
    // commit replaced, posts nothing over the newer run's notice.
    expect(jobs.comment.if).toBe("${{ !cancelled() && needs.resolve-pr.result == 'success' }}");
    // Its name is the one the PR's checks have shown.
    expect(jobs.comment.name).toBe('Post the test APK link');
  });

  it("lists the pull request's earlier builds under the newest, each checked the same way", () => {
    const comment = readRepoFile('.github/workflows/android-preview-apk.yml');
    expect(comment).toContain('**Newest: commit \\`${SHA:0:7}\\`, built $(built "$created").**');
    // Only this workflow's own pull_request runs, and only an APK named for this
    // pull request and stored for that run's commit.
    expect(comment).toContain('actions/workflows/android-preview-apk.yml/runs?event=pull_request&branch=$HEAD_REF');
    expect(comment).toContain('old=$(apk "$id" "$sha") || old=""');
    // A commit message is shown as plain text, without links or HTML.
    expect(comment).toContain('gsub("[<>\\\\[\\\\]]"; "")');
    // The newest APK's comment posts even if the earlier ones can't be listed.
    expect(comment).toMatch(/runs=\$\(gh api [^\n]+\n[^\n]+\) \|\| runs=""/);
  });
});

// The slow checks run once per release, on the release PR into main, where
// the Main protection ruleset requires most of them (not yet the announcement
// notices, #929). Feature PRs into release-candidate
// get only the quick checks, and PRs into main from any other branch, such as
// Dependabot's, skip them without taking a runner.
describe.each([
  ['android-audio-e2e.yml', 'e2e'],
  ['android-announcement-notifications.yml', 'notices'],
  ['bulletin-integration.yml', 'verify-bulletin-api'],
  ['ios-key-screens.yml', 'simulator'],
  ['android-key-screens.yml', 'screens'],
])('%s runs only on release PRs into main', (file, job) => {
  const workflow = readRepoFile(`.github/workflows/${file}`);

  it('triggers on pull requests into main only, with no path filter', () => {
    // A path filter would skip the release PR, and a required check that
    // never reports blocks the merge.
    const trigger = workflow.slice(workflow.indexOf('\non:'), workflow.indexOf('\npermissions:'));
    expect(trigger).toMatch(/\n  pull_request:\n    branches:\n      - main\n(?! {6}-)/);
    expect(trigger).not.toContain('paths:');
  });

  it('skips PRs whose head is not the release-candidate branch in this repository', () => {
    const jobStart = workflow.indexOf(`\n  ${job}:\n`);
    expect(jobStart).toBeGreaterThan(-1);
    const condition = workflow.slice(jobStart, workflow.indexOf('\n    runs-on:', jobStart));
    expect(condition).toContain("github.head_ref == 'release-candidate'");
    expect(condition).toContain('github.event.pull_request.head.repo.full_name == github.repository');
    expect(condition).toContain("github.event_name != 'pull_request'");
  });
});

describe('Native Android build', () => {
  it('reads the release version for the GitHub Release', () => {
    // A quoting mistake here once failed every release after the binaries built.
    const workflow = readRepoFile('.github/workflows/native-android-build.yml');
    const command = workflow.match(/- name: Read release version\n\s+id: version\n\s+run: (.+)\n/)?.[1];
    expect(command).toBeDefined();
    const output = resolve(mkdtempSync(join(tmpdir(), 'release-version-')), 'output');
    const result = spawnSync('bash', ['-c', command as string], {
      cwd: process.cwd(),
      encoding: 'utf8',
      env: { ...process.env, GITHUB_OUTPUT: output },
    });
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(readFileSync(output, 'utf8')).toBe(
      `version=${JSON.parse(readRepoFile('package.json')).version}\n`,
    );
  });
});

// Store uploads run in their own jobs and environment, apart from the signing
// secrets, and run no npm packages, so a compromised dependency in the build
// job can't reach the store credentials.
describe.each([
  [
    'native-ios-build.yml',
    'testflight_upload',
    ['APP_STORE_CONNECT_API_KEY_ID', 'APP_STORE_CONNECT_API_ISSUER_ID', 'APP_STORE_CONNECT_API_PRIVATE_KEY'],
  ],
  ['native-android-build.yml', 'play_upload', ['GOOGLE_PLAY_WORKLOAD_IDENTITY_PROVIDER', 'GOOGLE_PLAY_SERVICE_ACCOUNT']],
])('%s store upload', (file, job, secrets) => {
  const workflow = readRepoFile(`.github/workflows/${file}`);
  const start = workflow.indexOf(`\n  ${job}:\n`);
  const length = workflow.slice(start + 1).search(/\n {2}[a-z_-]+:\n/);
  const uploadJob = workflow.slice(start, length === -1 ? undefined : start + 1 + length);
  const otherJobs = workflow.replace(uploadJob, '');

  it('runs in the store-upload environment, only for main in this repository', () => {
    expect(start).toBeGreaterThan(-1);
    expect(uploadJob).toContain('environment: store-upload');
    expect(uploadJob).toContain("github.ref == 'refs/heads/main'");
    expect(uploadJob).toContain('github.event.repository.fork == false');
  });

  it('keeps the store credentials out of every other job, and the signing secrets out of it', () => {
    for (const secret of secrets) {
      expect(uploadJob).toContain(`secrets.${secret}`);
      expect(otherJobs).not.toContain(secret);
    }
    expect(uploadJob).not.toMatch(/secrets\.(IOS|ANDROID)_/);
  });

  it('runs no npm packages and never traces the shell', () => {
    expect(uploadJob).not.toMatch(/npm (ci|install)|npx |cache:/);
    expect(uploadJob).not.toMatch(/^\s+set -[a-z]*x/m);
  });

  it('skips with a notice until the secrets are set', () => {
    expect(uploadJob).toContain('::notice title=');
  });
});

describe('Android production build dependencies', () => {
  const yaml = require('js-yaml');
  const workflow = yaml.load(readRepoFile('.github/workflows/native-android-build.yml'));
  const { build_aab: aab, build_apk: apk, play_upload: play, release } = workflow.jobs;

  it('builds both artifacts on main, with separate manual selections and signing guards', () => {
    for (const [job, input, extension, profile] of [
      [aab, 'android', 'aab', 'production'], [apk, 'android_apk', 'apk', 'preview'],
    ]) {
      expect(job.if).toContain("github.event.repository.fork == false");
      expect(job.if).toContain("github.ref == 'refs/heads/main'");
      expect(job.if).toContain(`github.event_name == 'push' || inputs.${input}`);
      expect(job.environment).toBe('production');
      expect(job.env).toMatchObject({ BUILD_EXTENSION: extension, ARTIFACT_PROFILE: profile });
      expect(job.steps.find((step: { name?: string }) => step.name === 'Remove Android signing material').if).toBe('always()');
      expect(job.steps.find((step: { name?: string }) => step.name === 'Upload binary').with.path).toContain('app.${{ env.BUILD_EXTENSION }}');
    }
  });

  it('keeps the two builds on the same guarded signing and cleanup steps', () => {
    expect(aab.steps).toEqual(apk.steps);
  });

  it('lets the Play upload proceed after AAB success without waiting for the APK', () => {
    expect(play.needs).toBe('build_aab');
    expect(play.if).toContain("needs.build_aab.result == 'success'");
    expect(play.if).not.toContain('build_apk');
    expect(play.steps.find((step: { name?: string }) => step.name === 'Download AAB').with.name)
      .toContain('native-android-production-');
  });

  it('publishes both Android artifacts only after both builds succeed on a main push', () => {
    expect(release.needs).toEqual(['build_aab', 'build_apk']);
    expect(release.if).toContain("needs.build_aab.result == 'success'");
    expect(release.if).toContain("needs.build_apk.result == 'success'");
    expect(release.if).toContain("github.event_name == 'push'");
  });
});

describe('Google Play upload', () => {
  it('lets only the upload job ask GitHub for an identity token', () => {
    // The keyless sign-in's token is accepted only for the store-upload
    // environment, but no other job should be able to request one at all.
    const workflow = readRepoFile('.github/workflows/native-android-build.yml');
    expect(workflow.match(/id-token: write/g)).toHaveLength(1);
    const playJob = workflow.slice(workflow.indexOf('\n  play_upload:\n'), workflow.indexOf('\n  release:\n'));
    expect(playJob).toContain('id-token: write');
  });

  it("reads the release notes from git, never by pasting the commit message into the shell", () => {
    // `${{ github.event.head_commit.message }}` inside `run:` would let a
    // commit message run commands.
    const workflow = readRepoFile('.github/workflows/native-android-build.yml');
    expect(workflow).toContain('RELEASE_COMMIT_SUBJECT="$(git log -1 --format=%s)"');
    expect(workflow).not.toContain('head_commit');
  });
});

describe('Apple signing reminders', () => {
  it('reads no secrets in the monitor or in the per-build date check', () => {
    // The dates aren't secret; neither job needs Apple credentials.
    const monitor = readRepoFile('.github/workflows/apple-signing-monitor.yml');
    expect(monitor).not.toMatch(/secrets\./);
    expect(monitor).not.toContain('environment:');
    // Every repository admin gets the Apple reminder by email.
    expect(monitor).toContain('vars.APPLE_SIGNING_ALERT_ASSIGNEES || vars.MONITOR_ALERT_ASSIGNEES');
    const workflow = readRepoFile('.github/workflows/native-ios-build.yml');
    const start = workflow.indexOf('\n  signing_dates:\n');
    const job = workflow.slice(start, workflow.indexOf('\n  release_ipa:\n'));
    expect(start).toBeGreaterThan(-1);
    expect(job).not.toMatch(/\$\{\{\s*secrets\.|^\s+environment:/m);
    expect(job).toContain('node scripts/check-apple-signing-expiry.cjs --profile');
  });
});

// iOS key screens reuses compiled native code that only main saves (#455).
// A pull request must never be able to write that cache, and the signed store
// builds must never read it.
describe('iOS compile cache', () => {
  const saver = readRepoFile('.github/workflows/ios-compile-cache.yml');
  const preview = readRepoFile('.github/workflows/ios-key-screens.yml');
  // A step's run script, from its `run:` line to the next step or job.
  const runOf = (workflow: string, name: string) => {
    const start = workflow.indexOf(`- name: ${name}\n`);
    expect(start).toBeGreaterThan(-1);
    const step = workflow.slice(start, workflow.slice(start + 1).search(/\n {6}- |\n {2}[a-z-]+:\n/) + start + 1);
    // Comments between steps belong to the next step, so they're left out.
    return step
      .slice(step.indexOf('run:'))
      .split('\n')
      .filter((line) => !/^ {6}#/.test(line))
      .join('\n');
  };
  const xcode = (workflow: string) => /\/Applications\/Xcode_([\d.]+)\.app/.exec(workflow)![1];

  it('is saved only on main in this repository, with no secrets and a read-only token', () => {
    const triggers = saver.slice(saver.indexOf('\non:\n'), saver.indexOf('\npermissions:'));
    expect(triggers).toMatch(/push:\n\s+branches:\n\s+- main\n/);
    expect(triggers).not.toContain('pull_request');
    // Every job, the saving one and the scheduled one, runs only there.
    const guards = saver.match(/\n {4}if: >-\n(?: {6}.+\n)+/g)!;
    expect(guards).toHaveLength(2);
    for (const guard of guards) {
      expect(guard).toMatch(
        /github\.ref == 'refs\/heads\/main' &&\n\s+github\.repository == 'New-York-Chinese-Seventh-day-Adventist\/sda-church-app'\n$/,
      );
    }
    const jobs = saver.slice(saver.indexOf('\njobs:\n')).match(/\n {2}[a-z-]+:\n/g)!;
    expect(jobs).toHaveLength(guards.length);
    // A scheduled run keeps the cache from expiring between releases, by
    // restoring it, without building or saving.
    expect(triggers).toMatch(/schedule:\n\s+- cron: /);
    const keep = saver.slice(saver.indexOf('\n  keep:\n'));
    expect(keep).toContain("github.event_name == 'schedule' &&");
    expect(keep).not.toMatch(/xcodebuild|actions\/cache\/save@/);
    expect(saver).not.toMatch(/secrets\./);
    expect(saver).toMatch(/\npermissions:\n {2}contents: read\n\n/);
    expect(saver).toContain('actions/cache/save@');
  });

  it('is only read by iOS key screens, which stores nothing', () => {
    expect(preview).toContain('actions/cache/restore@');
    expect(preview).not.toMatch(/actions\/cache(\/save)?@/);
    // ccache's read-only mode: hits come from the cache; misses are compiled
    // and not stored, even on the runner.
    expect(runOf(preview, 'Set up the compile cache')).toContain('echo "CCACHE_READONLY=1" >> "$GITHUB_ENV"');
    expect(saver).not.toContain('CCACHE_READONLY');
  });

  it('never reaches the signed store builds', () => {
    for (const file of ['native-ios-build.yml', 'native-android-build.yml']) {
      expect(readRepoFile(`.github/workflows/${file}`)).not.toMatch(/ccache|USE_CCACHE|actions\/cache/);
    }
  });

  it('installs and builds as the preview does, under keys naming the same Xcode, so the cache matches', () => {
    for (const step of [
      'Install dependencies',
      'Generate iOS project',
      'Install CocoaPods dependencies',
      'Build for the Simulator without signing',
    ]) {
      expect(runOf(saver, step)).toBe(runOf(preview, step));
    }
    const arch = (workflow: string) => /\n {10}ARCH: (\S+)\n/.exec(workflow)![1];
    expect(arch(saver)).toBe(arch(preview));
    expect(xcode(saver)).toBe(xcode(preview));
    for (const workflow of [saver, preview]) {
      const prefix = `ccache-ios-sim-xcode-${xcode(workflow)}-`;
      // The exact native dependencies first, then the newest cache for the
      // same Xcode. Never a broader key: a new Xcode starts a new cache.
      expect(workflow).toContain(
        `key: ${prefix}\${{ hashFiles('ios/Podfile.lock') }}\n` +
          `          restore-keys: |\n` +
          `            ${prefix}\${{ hashFiles('ios/Podfile.lock') }}-\n` +
          `            ${prefix}\n`,
      );
      for (const key of workflow.match(/ccache-ios-sim-\S*/g)!) expect(key.startsWith(prefix)).toBe(true);
      expect(workflow).not.toContain("hashFiles('package-lock.json')");
      // Podfile.lock exists only after CocoaPods runs.
      expect(workflow.indexOf('actions/cache/restore@')).toBeGreaterThan(workflow.indexOf('pod install'));
      expect(workflow).toContain('echo "USE_CCACHE=1" >> "$GITHUB_ENV"');
      // Without it, React Native's ccache-clang.sh never reaches ccache.
      expect(workflow).toContain('echo "CCACHE_BINARY=$(command -v ccache)" >> "$GITHUB_ENV"');
      expect(workflow).toContain('path: ~/Library/Caches/ccache');
      // ccache keeps its counters in the cache, so they're zeroed only after
      // the restore, or the hits it reports would include earlier runs'.
      expect(workflow.indexOf('ccache --zero-stats')).toBeGreaterThan(workflow.indexOf('actions/cache/restore@'));
    }
  });
});

describe('pull_request_target', () => {
  it('is used only by the two workflows the Actions event policy allows', () => {
    // The repository's Actions event policy allows every event, so this test is
    // the safeguard against a "pwn request": a new pull_request_target workflow
    // must be reviewed (it must never run pull request code while it can read
    // secrets or write) and added here and to the admin runbook.
    const { readdirSync } = require('node:fs');
    // Any mention outside a comment counts, so `on: [push, pull_request_target]`
    // is caught too.
    const withoutComments = (text: string) => text.replace(/(^|\s)#.*$/gm, '');
    const users = readdirSync(resolve(process.cwd(), '.github/workflows'))
      .filter((file: string) => withoutComments(readRepoFile(`.github/workflows/${file}`)).includes('pull_request_target'))
      .sort();
    expect(users).toEqual([
      'android-preview-apk-drive.yml',
      'main-release-source-gate.yml',
      'pending-release-label.yml',
    ]);
    const runbook = readRepoFile('docs/operations/admin-runbook.md');
    for (const file of users) {
      expect(runbook).toContain(`.github/workflows/${file}`);
      expect(readRepoFile(`.github/workflows/${file}`)).toContain('Settings → Actions → Policies');
    }
  });

  it('never checks out pull request code in the gate or the label workflow', () => {
    for (const file of ['main-release-source-gate.yml', 'pending-release-label.yml']) {
      expect(readRepoFile(`.github/workflows/${file}`)).not.toContain('actions/checkout');
    }
  });

  it("uploads the Android preview's APK to Drive without ever checking out pull request code", () => {
    const workflow = readRepoFile('.github/workflows/android-preview-apk-drive.yml');
    const find = workflow.slice(workflow.indexOf('\n  find:\n'), workflow.indexOf('\n  upload:\n'));
    const upload = workflow.slice(workflow.indexOf('\n  upload:\n'));
    // Only this repository's release-candidate, as the APK workflow builds.
    expect(find).toContain("github.event.pull_request.head.ref == 'release-candidate'");
    expect(find).toContain('github.event.pull_request.head.repo.full_name == github.repository');
    // It finds the APK through GitHub's API, as the APK comment does, and
    // checks the download against the SHA-256 the upload recorded.
    expect(find).toContain('APK_NAME="sda-church-app-pr-$PR-$id-arm-debug.apk"');
    expect(find).toContain('.workflow_run.head_sha == env.SHA');
    expect(upload).toContain('sha256sum -c -');
    // Its one checkout is main's helper; it runs nothing else.
    expect(workflow.match(/actions\/checkout@/g)).toHaveLength(1);
    expect(upload).toContain('ref: ${{ github.sha }}');
    expect(workflow).not.toMatch(/ref:\s*\$\{\{\s*github\.event\.pull_request\.head/);
    expect(workflow).not.toMatch(/\bnpm |\bnpx /);
    // Only the upload reads secrets, after approval in production.
    expect(find).not.toMatch(/secrets\.|environment:/);
    expect(upload).toContain('environment: production');
    expect(workflow).not.toMatch(/:\s*write\b/);
  });

  it('builds only the release-candidate branch of this repository in the Android preview, never a fork', () => {
    const workflow = readRepoFile('.github/workflows/android-preview-apk.yml');
    expect(workflow).toContain('github.event.pull_request.head.repo.full_name == github.repository');
    expect(workflow).toContain('test "$HEAD_REPOSITORY" = "$GITHUB_REPOSITORY"');
  });

  it('keeps the Android preview away from secrets, and its pull request code away from write access', () => {
    const workflow = readRepoFile('.github/workflows/android-preview-apk.yml');
    const build = workflow.slice(workflow.indexOf('\n  build:\n'), workflow.indexOf('\n  notice:\n'));
    // The notice and the comment jobs, which share one script.
    const comment = workflow.slice(workflow.indexOf('\n  notice:\n'));
    // It reads no secret and no environment, so it has none to leak (#537).
    expect(workflow).not.toMatch(/\$\{\{\s*secrets\.|^\s+environment:/m);
    // The build job runs the pull request's code with read-only access and no
    // saved credentials.
    expect(build).toContain('ref: ${{ needs.resolve-pr.outputs.head_sha }}');
    expect(build).toContain('persist-credentials: false');
    expect(build).not.toMatch(/:\s*write\b/);
    // Only the notice and comment jobs can write, and they never check out or
    // run code.
    expect(comment).toContain('pull-requests: write');
    expect(comment).not.toMatch(/actions\/checkout@|\bnpm |\bnpx /);
  });

  it('passes pull request text to scripts only through environment variables', () => {
    // A title, body, or branch name pasted into a script as ${{ … }} becomes
    // part of the script, so a pull request could inject commands.
    for (const file of ['android-preview-apk.yml', 'android-preview-apk-drive.yml', 'main-release-source-gate.yml', 'pending-release-label.yml']) {
      const lines = readRepoFile(`.github/workflows/${file}`).split('\n');
      lines.forEach((line, index) => {
        const key = /^(\s*(?:-\s+)?)(?:run|script):(.*)$/.exec(line);
        if (!key) return;
        const script = [key[2]];
        for (const next of lines.slice(index + 1)) {
          if (next.trim() && next.search(/\S/) <= key[1].length) break;
          script.push(next);
        }
        expect(`${file}: ${script.join('\n')}`).not.toContain('${{');
      });
    }
  });

  it('grants write access only to label issues and post the test APK link, and no secret but the workflow token to the gate or labels', () => {
    const writes = (file: string) => (readRepoFile(`.github/workflows/${file}`).match(/^\s+[a-z-]+:\s*write\b/gm) ?? [])
      .map((line) => line.trim());
    expect(writes('android-preview-apk.yml')).toEqual(['pull-requests: write', 'pull-requests: write']);
    expect(writes('main-release-source-gate.yml')).toEqual([]);
    expect(writes('pending-release-label.yml')).toEqual(['issues: write']);
    for (const file of ['main-release-source-gate.yml', 'pending-release-label.yml']) {
      const secrets = [...readRepoFile(`.github/workflows/${file}`).matchAll(/\$\{\{\s*secrets\.(\w+)/g)];
      expect(secrets.map((match) => match[1]).filter((name) => name !== 'GITHUB_TOKEN')).toEqual([]);
    }
  });

  it("never turns off checkout's protection against fork code", () => {
    const { readdirSync } = require('node:fs');
    for (const file of readdirSync(resolve(process.cwd(), '.github/workflows'))) {
      expect(readRepoFile(`.github/workflows/${file}`)).not.toContain('allow-unsafe-pr-checkout');
    }
  });
});

describe('GitHub Release', () => {
  it('attaches the IPA from its own job, keeping the signing job read-only', () => {
    const workflow = readRepoFile('.github/workflows/native-ios-build.yml');
    const signing = workflow.slice(workflow.indexOf('\n  ios_build_ipa:\n'), workflow.indexOf('\n  signing_dates:\n'));
    expect(signing).not.toContain('contents: write');
    const start = workflow.indexOf('\n  release_ipa:\n');
    const job = workflow.slice(start, workflow.indexOf('\n  testflight_upload:\n'));
    expect(start).toBeGreaterThan(-1);
    expect(job).toContain('contents: write');
    expect(job).not.toMatch(/\$\{\{\s*secrets\.|^\s+environment:/m);
    expect(job).toContain("github.event_name == 'push'");
    expect(job).toContain('scripts/publish-github-release.sh');
  });

  it('adds the Android binaries with the same script, so either workflow can finish first', () => {
    const workflow = readRepoFile('.github/workflows/native-android-build.yml');
    expect(workflow).toContain('scripts/publish-github-release.sh "$RELEASE_TAG" release-assets/*');
    // The old step failed whenever the release already existed.
    expect(workflow).not.toContain('Bump package.json version before building another release');
  });
});

describe('TestFlight upload', () => {
  const workflow = readRepoFile('.github/workflows/native-ios-build.yml');

  it('removes the App Store Connect key however the upload ends', () => {
    expect(workflow).toContain(`trap 'rm -f "$KEY_PATH"' EXIT`);
    expect(workflow).toMatch(
      /- name: Remove the IPA and API key\n\s+if: always\(\)\n\s+run: rm -rf [^\n]*\.appstoreconnect\/private_keys/,
    );
  });
});

describe('Store build numbers in CI', () => {
  it('computes the iOS build number from the version', () => {
    expect(readRepoFile('.github/workflows/native-ios-build.yml')).toContain(
      'node scripts/store-build-number.cjs "$APP_VERSION"',
    );
  });

  it('requires each release PR to raise the version, and with it the build number', () => {
    const workflow = readRepoFile('.github/workflows/pr-check.yml');
    expect(workflow).toContain('node scripts/store-build-number.cjs "$HEAD_VER"');
    expect(workflow).toContain('if [ "$HEAD_BUILD" -le "$BASE_BUILD" ]; then');
  });
});

describe('Android audio e2e', () => {
  const workflow = readRepoFile('.github/workflows/android-audio-e2e.yml');

  it('reads no secrets and never runs pull request code with a write token', () => {
    expect(workflow).not.toMatch(/secrets\./);
    expect(workflow).not.toContain('pull_request_target');
    expect(workflow).toMatch(/^permissions:\n  contents: read\n/m);
  });

  it('runs only on release PRs and by hand, with no nightly run or alert', () => {
    // Host outages are the External Dependency Monitor's job, daily; the app
    // code this test checks only changes through a release PR.
    expect(workflow).not.toContain('schedule:');
    expect(workflow).not.toContain('issues: write');
    expect(workflow).not.toContain('\n  alert:\n');
  });

  it('keeps the job name the Main protection ruleset requires', () => {
    expect(workflow).toContain('name: Bible audio on an Android emulator');
  });

  it("runs the scenarios with HelloAO's and the church's hosts blocked, as they expect", () => {
    // Mandarin plays from HelloAO first, then the church's copy (#749), so
    // both are blocked for the Internet Archive to be reached.
    expect(workflow).toContain('--local=/audio.bible.helloao.org/');
    expect(workflow).toContain('--local=/adventistconnect.org/');
    expect(workflow).toContain("E2E_PRIMARY_BLOCKED: '1'");
    expect(workflow).toContain('scripts/e2e/android-bible-audio.sh');
  });

  it('plays only the Mandarin recording, the one with a copy past the two blocked hosts', () => {
    // Cantonese and Spanish play from HelloAO, then the church's copy, and
    // nowhere else (#749, #770): with both blocked, they'd have no audio.
    const script = readRepoFile('scripts/e2e/android-bible-audio.sh');
    const links = script.match(/sdachurchapp:\/\/[^'"]+/g) ?? [];
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(link).toContain('translationId=cmn_cuv');
    expect(script).not.toMatch(/spa_r09|cuv-cantonese|wordproject/i);
  });

  it('bounds the DNS tool install, so a hung Ubuntu mirror fails in minutes, not at the job limit', () => {
    // On 2026-11-05 apt-get hung for 88 minutes, until the 90-minute job limit.
    const start = workflow.indexOf("- name: Make HelloAO's and the church's audio hosts unreachable");
    expect(start).toBeGreaterThan(-1);
    const step = workflow.slice(start, workflow.indexOf('- name:', start + 1));
    expect(step).toContain('timeout-minutes: 10');
    expect(step).toContain('sudo timeout --kill-after=10 240 apt-get update -qq &&');
    expect(step).toContain('sudo timeout --kill-after=10 240 apt-get install -y --no-install-recommends dnsmasq-base');
    // One more try, and only one: two tries of 4 minutes fit in the step's 10.
    expect(step).toMatch(/if ! install_dnsmasq; then\n[^]*?sleep 15\n\s+install_dnsmasq\n\s+fi/);
  });
});

describe('iOS key screens', () => {
  const workflow = readRepoFile('.github/workflows/ios-key-screens.yml');

  it('builds unsigned and never reads secrets, so pull requests can run it', () => {
    expect(workflow).toContain('CODE_SIGNING_ALLOWED=NO');
    expect(workflow).toContain('-sdk iphonesimulator');
    expect(workflow).not.toMatch(/secrets\./);
    expect(workflow).not.toContain('pull_request_target');
  });

  it('builds for Apple Silicon Macs only', () => {
    // The Intel Mac build was dropped in 1.2.1; the Main protection ruleset no
    // longer requires it. Adding it back needs the ruleset check too.
    expect(workflow).toMatch(/\n    runs-on: xcode-27\n/);
    expect(workflow).toContain('ARCH: arm64');
    expect(workflow).not.toContain('macos-26-intel');
  });

  it('keeps the job name the Main protection ruleset requires', () => {
    // Required check: "iOS key screens join", the job that joins the batches,
    // and "Android key screens join" in android-key-screens.yml. Renaming
    // either without updating the ruleset blocks every release PR.
    expect(workflow).toContain('\n    name: iOS key screens join\n');
    expect(readRepoFile('.github/workflows/android-key-screens.yml')).toContain('\n    name: Android key screens join\n');
  });

  it('uses the same Xcode as the signed iOS build', () => {
    const xcode = /\/Applications\/Xcode_[\d.]+\.app/;
    expect(workflow.match(xcode)?.[0]).toBe(
      readRepoFile('.github/workflows/native-ios-build.yml').match(xcode)?.[0],
    );
  });

  // Running the script on a Mac would start a real build, so only check the
  // refusal where it cannot build.
  (process.platform === 'darwin' ? it.skip : it)(
    'explains that the local Simulator needs a Mac',
    () => {
      const result = spawnSync(
        process.execPath,
        [resolve(process.cwd(), 'scripts/build-ios-simulator.mjs')],
        { cwd: process.cwd(), encoding: 'utf8' },
      );
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('The iOS Simulator only runs on macOS with Xcode');
    },
  );
});

describe('Expo template pin', () => {
  it('uses one template version for every native build path', () => {
    const files = [
      'scripts/build-android-native.mjs',
      'scripts/build-ios-simulator.mjs',
      '.github/workflows/native-ios-build.yml',
      '.github/workflows/ios-key-screens.yml',
      '.github/workflows/ios-compile-cache.yml',
      'docs/operations/native-builds.md',
    ];
    const versions = new Set(
      files.flatMap((file) =>
        [...readRepoFile(file).matchAll(/expo-template-bare-minimum@(\d+\.\d+\.\d+)/g)].map(
          ([, version]) => version,
        ),
      ),
    );
    expect([...versions]).toHaveLength(1);
  });
});

describe('Dependency installs', () => {
  // #211: the app is on stable Expo and React Native, whose peer ranges agree,
  // so installs no longer need to override npm's peer-dependency checks.
  it('never forces past peer-dependency conflicts', () => {
    const { readdirSync } = require('node:fs');
    const files = [
      ...readdirSync(resolve(process.cwd(), '.github/workflows')).map(
        (file: string) => `.github/workflows/${file}`,
      ),
      'README.md',
      'docs/README.md',
      'docs/operations/native-builds.md',
    ];
    for (const file of files) {
      expect(readRepoFile(file)).not.toMatch(/npm (ci|install)\b[^\n]*--(force|legacy-peer-deps)/);
    }
  });
});

describe('Bulletin Apps Script deploy', () => {
  const workflow = readRepoFile('.github/workflows/apps-script-deploy.yml');
  const trigger = workflow.slice(workflow.indexOf('\non:'), workflow.indexOf('\npermissions:'));
  const job = workflow.slice(workflow.indexOf('\n  deploy:\n'));

  it('starts on every merge into main, and by hand, but never on a pull request', () => {
    // #442: like the native builds, a release starts it and production approval gates it.
    expect(trigger).toMatch(/\n  push:\n    branches:\n      - main\n(?! {6}-)/);
    expect(trigger).not.toContain('paths:');
    expect(trigger).toContain('workflow_dispatch:');
    expect(trigger).not.toContain('pull_request');
  });

  it('deploys only main in the church repository, after production approval', () => {
    // A manual run from release-candidate would otherwise put unreleased code live.
    const condition = job.slice(job.indexOf('if:'), job.indexOf('environment:'));
    expect(condition).toContain("github.ref == 'refs/heads/main'");
    expect(condition).toContain('github.event.repository.fork == false');
    expect(job).toMatch(/\n    environment: production\n/);
  });

  it('describes a merge deploy with git, never by pasting the commit message into the shell', () => {
    expect(workflow).toContain('DEPLOYMENT_DESCRIPTION="${DEPLOYMENT_DESCRIPTION:-$(git log -1 --format=%s)}"');
    expect(workflow).not.toContain('head_commit');
  });

  it('installs clasp and all its dependencies from a lockfile, without install scripts', () => {
    // It runs on every release with the deploy credentials, so no new clasp
    // or dependency release may reach it unreviewed.
    expect(job).toContain('run: npm ci --ignore-scripts --prefix tools/apps-script\n');
    expect(job).not.toMatch(/npm install\b/);
    const tools = JSON.parse(readRepoFile('tools/apps-script/package.json'));
    expect(tools.dependencies['@google/clasp']).toMatch(/^\d+\.\d+\.\d+$/);
    const lock = JSON.parse(readRepoFile('tools/apps-script/package-lock.json'));
    expect(lock.packages['node_modules/@google/clasp'].version).toBe(tools.dependencies['@google/clasp']);
    for (const [name, entry] of Object.entries(lock.packages) as [string, { resolved?: string; integrity?: string; hasInstallScript?: boolean }][]) {
      if (!name) continue;
      expect(entry.resolved).toMatch(/^https:\/\/registry\.npmjs\.org\//);
      expect(entry.integrity).toBeTruthy();
      // --ignore-scripts skips them; one that needs its script would break the deploy.
      expect(entry.hasInstallScript).toBeUndefined();
    }
  });

  it('compares the live project with the last release before replacing it', () => {
    // The script is bound to the bulletin spreadsheet, so its editors can
    // change the live code by hand; the deploy shows that to the approver.
    expect(job).toMatch(/fetch-depth: 2\n/);
    expect(job).toMatch(/APPS_SCRIPT_PREVIOUS_REF: HEAD\^\n(?:\s+[A-Z_]+: .*\n)*\s+run: npm run apps-script:deploy\n/);
    // The staff project (#784) gets the code when both of its secrets are set.
    expect(job).toMatch(/APPS_SCRIPT_STAFF_PROJECT_ID: \$\{\{ secrets\.APPS_SCRIPT_STAFF_PROJECT_ID \}\}/);
    expect(job).toMatch(/APPS_SCRIPT_STAFF_DEPLOYMENT_ID: \$\{\{ secrets\.APPS_SCRIPT_STAFF_DEPLOYMENT_ID \}\}/);
  });
});
