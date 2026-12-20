import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { runGradle, transientFailure, failedAddresses } = require('../scripts/run-gradle.cjs');

// Gradle's report from the Android preview build that failed on 2026-12-03
// and passed on a rerun (#927).
const PLUGIN_NOT_FETCHED = `> Task :gradle-plugin:compileKotlin

FAILURE: Build failed with an exception.

* Where:
Settings file '/home/runner/work/sda-church-app/sda-church-app/node_modules/@react-native/gradle-plugin/settings.gradle.kts' line: 16

* What went wrong:
Plugin [id: 'org.gradle.toolchains.foojay-resolver-convention', version: '1.0.0'] was not found in any of the following sources:

- Gradle Core Plugins (plugin is not in 'org.gradle' namespace)
- Included Builds (No included builds contain this plugin)
- Plugin Repositories (could not resolve plugin artifact 'org.gradle.toolchains.foojay-resolver-convention:org.gradle.toolchains.foojay-resolver-convention.gradle.plugin:1.0.0')
  Searched in the following repositories:
    MavenRepo
    Google
    Gradle Central Plugin Repository

* Try:
> Run with --stacktrace option to get the stack trace.

BUILD FAILED in 22s
`;

const DEPENDENCY_502 = `FAILURE: Build failed with an exception.

* What went wrong:
Execution failed for task ':app:mergeReleaseResources'.
> Could not resolve all files for configuration ':app:releaseRuntimeClasspath'.
   > Could not resolve com.example:library:1.2.3.
      > Could not GET 'https://dl.google.com/dl/android/maven2/com/example/library/1.2.3/library-1.2.3.pom'. Received status code 502 from server: Bad Gateway

BUILD FAILED in 1m 3s
`;

const COMPILE_ERROR = `e: file:///app/src/main/java/MainActivity.kt:12:5 Unresolved reference 'foo'.

FAILURE: Build failed with an exception.

* What went wrong:
Execution failed for task ':app:compileReleaseKotlin'.
> A failure occurred while executing org.jetbrains.kotlin.compilerRunner.GradleCompilerRunnerWithWorkers$GradleKotlinCompilerWorkAction
   > Compilation error. See log for more details

BUILD FAILED in 2m 40s
`;

describe('Gradle retry (#927)', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'run-gradle-'));
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  // A stand-in for gradlew that prints each attempt's output and exits with
  // its status, and records the arguments of each run.
  const fakeGradle = (attempts: { output: string; status: number }[]) => {
    attempts.forEach(({ output }, index) => writeFileSync(join(dir, `out${index + 1}`), output));
    writeFileSync(
      join(dir, 'gradlew'),
      `#!/bin/sh
n=$(( $(cat count 2>/dev/null || echo 0) + 1 ))
echo "$n" > count
echo "$*" >> args
cat "out$n"
case "$n" in
${attempts.map(({ status }, index) => `  ${index + 1}) exit ${status} ;;`).join('\n')}
esac
exit 0
`,
    );
    chmodSync(join(dir, 'gradlew'), 0o755);
  };
  const runs = () => readFileSync(join(dir, 'args'), 'utf8').trim().split('\n');

  const run = async (env: Record<string, string> = {}) => {
    const logs: string[] = [];
    const checked: string[][] = [];
    jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
    jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
    try {
      const status = await runGradle({
        args: [':app:assembleRelease'],
        cwd: dir,
        env: { ...process.env, GITHUB_ACTIONS: '', ...env },
        delaysMs: [0, 0],
        log: (line: string) => logs.push(line),
        check: async (addresses: string[]) => {
          checked.push(addresses);
        },
      });
      return { status, logs, checked };
    } finally {
      jest.restoreAllMocks();
    }
  };

  it('runs Gradle again when a plugin could not be fetched, and passes when the next run does', async () => {
    fakeGradle([
      { output: PLUGIN_NOT_FETCHED, status: 1 },
      { output: 'BUILD SUCCESSFUL in 9m\n', status: 0 },
    ]);
    const { status, logs } = await run({ GITHUB_ACTIONS: 'true' });
    expect(status).toBe(0);
    // The retry refetches, rather than reusing what the failed run recorded.
    expect(runs()).toEqual([':app:assembleRelease', ':app:assembleRelease --refresh-dependencies']);
    expect(logs).toEqual([
      expect.stringMatching(/^::warning::Gradle couldn't fetch a plugin or dependency \(attempt 1 of 3\): - Plugin Repositories \(could not resolve plugin artifact/),
    ]);
  });

  it('stops after three runs that fail to fetch, and checks what the repositories answer', async () => {
    fakeGradle([1, 2, 3].map(() => ({ output: PLUGIN_NOT_FETCHED, status: 1 })));
    const { status, logs, checked } = await run();
    expect(status).toBe(1);
    expect(runs()).toHaveLength(3);
    expect(logs[2]).toMatch(/^Gradle still couldn't fetch a plugin or dependency after 3 attempts: /);
    // The plugin's marker in each repository React Native's settings name.
    const pom =
      'org/gradle/toolchains/foojay-resolver-convention/org.gradle.toolchains.foojay-resolver-convention.gradle.plugin/1.0.0/org.gradle.toolchains.foojay-resolver-convention.gradle.plugin-1.0.0.pom';
    expect(checked).toEqual([
      [
        `https://repo.maven.apache.org/maven2/${pom}`,
        `https://dl.google.com/dl/android/maven2/${pom}`,
        `https://plugins.gradle.org/m2/${pom}`,
      ],
    ]);
  });

  it('fails at once on any other failure, such as a compile error', async () => {
    // Earlier output that mentions a timeout doesn't count: only the report.
    fakeGradle([{ output: `Metro: Read timed out, retrying\n${COMPILE_ERROR}`, status: 1 }]);
    const { status, logs } = await run();
    expect(status).toBe(1);
    expect(runs()).toHaveLength(1);
    expect(logs).toEqual([]);
  });

  it('keeps the exit status Gradle gave', async () => {
    fakeGradle([{ output: COMPILE_ERROR, status: 2 }]);
    expect((await run()).status).toBe(2);
  });

  it('tells a failed fetch from a missing or refused file', () => {
    expect(transientFailure(DEPENDENCY_502)).toMatch(/Received status code 502/);
    expect(failedAddresses(DEPENDENCY_502)).toEqual([
      'https://dl.google.com/dl/android/maven2/com/example/library/1.2.3/library-1.2.3.pom',
    ]);
    expect(transientFailure(DEPENDENCY_502.replace('502 from server: Bad Gateway', '403 from server: Forbidden'))).toBeNull();
    expect(transientFailure(DEPENDENCY_502.replace(/Could not GET[^\n]+/, 'Could not find com.example:library:1.2.3.'))).toBeNull();
    expect(transientFailure('> Could not GET \'https://x\'.\n   > Read timed out\n')).toBeNull();
    expect(
      transientFailure("FAILURE: Build failed with an exception.\n\n* Exception is:\nCaused by: java.net.SocketTimeoutException: Read timed out\n"),
    ).toMatch(/SocketTimeoutException/);
    expect(transientFailure(COMPILE_ERROR)).toBeNull();
  });
});
