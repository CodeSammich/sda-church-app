import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { storeBuildNumber } = require('./store-build-number.cjs');

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const androidRoot = resolve(projectRoot, 'android');
const packageJson = JSON.parse(
  await readFile(resolve(projectRoot, 'package.json'), 'utf8'),
);
const appJson = JSON.parse(await readFile(resolve(projectRoot, 'app.json'), 'utf8'));
const isApk = process.argv.includes('--apk');
const isDebugSigning = process.argv.includes('--debug');
const architecturesIndex = process.argv.indexOf('--architectures');
const architecturePreset =
  architecturesIndex === -1 ? undefined : process.argv[architecturesIndex + 1];
const outputIndex = process.argv.indexOf('--output');
const requestedOutput = outputIndex === -1 ? undefined : process.argv[outputIndex + 1];
const forcePrebuild =
  process.argv.includes('--prebuild') || process.env.EXPO_PREBUILD === 'true';

const architecturePresets = {
  arm: 'armeabi-v7a,arm64-v8a',
  intel: 'x86,x86_64',
};

if (outputIndex !== -1 && !requestedOutput) {
  throw new Error('--output requires a destination file');
}

if (architecturesIndex !== -1 && !architecturePreset) {
  throw new Error('--architectures requires arm or intel');
}

if (architecturePreset && !architecturePresets[architecturePreset]) {
  throw new Error(
    `Unknown architecture preset: ${architecturePreset}. Use arm or intel.`,
  );
}

if (isDebugSigning && !isApk) {
  throw new Error('--debug is supported only for an Android APK build');
}

const androidConfig = appJson.expo?.android || {};
if (!androidConfig.package) {
  throw new Error('app.json must define expo.android.package before building Android');
}

// app.config.js computes the versionCode from the version; see
// docs/operations/version-numbers.md. It overrides a hand-set one, which would
// only mislead whoever set it.
if ('versionCode' in androidConfig) {
  throw new Error(
    'Remove expo.android.versionCode from app.json. It is computed from the version; see docs/operations/version-numbers.md.',
  );
}
const versionCode = storeBuildNumber(appJson.expo.version);
console.log(`Building version ${appJson.expo.version} with versionCode ${versionCode}.`);

const requiredSigningVariables = [
  'ANDROID_KEYSTORE_PATH',
  'ANDROID_KEYSTORE_PASSWORD',
  'ANDROID_KEY_ALIAS',
  'ANDROID_KEY_PASSWORD',
];
if (!isDebugSigning) {
  const missingSigningVariables = requiredSigningVariables.filter(
    (name) => !process.env[name],
  );

  if (missingSigningVariables.length > 0) {
    throw new Error(
      `Android release signing is required. Set: ${missingSigningVariables.join(', ')}. For local device testing, use build:android:apk:debug instead.`,
    );
  }

  if (!existsSync(process.env.ANDROID_KEYSTORE_PATH)) {
    throw new Error(
      `Android keystore does not exist: ${process.env.ANDROID_KEYSTORE_PATH}`,
    );
  }
}

// A debug-signed APK is a preview: app.config.js gives it its own app ID and
// name, so it installs beside the store version (#378). A store build always
// clears the variant, even if the shell set it.
if (isDebugSigning) {
  process.env.APP_VARIANT = 'preview';
} else {
  delete process.env.APP_VARIANT;
}
const appPackage = require('../app.config.js')({ config: appJson.expo }).android.package;
console.log(`Android app ID: ${appPackage}.`);

// Tell the config plugin which release signing mode was explicitly requested.
// A debug-signed APK uses Gradle's generated local debug key and never uses the
// production upload keystore or its passwords.
process.env.ANDROID_DEBUG_SIGNING_BUILD = isDebugSigning ? 'true' : 'false';

const run = (command, args, cwd = projectRoot, environment = process.env) => {
  const executable = process.platform === 'win32' && command === 'npx' ? 'npx.cmd' : command;
  const result = spawnSync(executable, args, {
    cwd,
    env: environment,
    stdio: 'inherit',
  });

  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
};

mkdirSync(resolve(projectRoot, 'build'), { recursive: true });

// expo-audio 58's media session misses the player's events, so the media
// notification wouldn't follow chapter changes or pauses (#804). Gradle builds
// expo-audio from node_modules, so fix it there first.
const { ensureExpoAudioPatched } = require('./patch-expo-audio.cjs');
ensureExpoAudioPatched();

// react-native-screens' Android sheet stayed below the screen with animations
// off, leaving only its dim (#867), and could freeze the app (#888). Gradle
// builds it from node_modules too.
const { ensureReactNativeScreensPatched } = require('./patch-react-native-screens.cjs');
ensureReactNativeScreensPatched();

// Expo prebuild only needs the signing mode, not the production keystore or
// passwords. Keep those values out of config plugins and npm child processes;
// expose them only to the Gradle invocation that actually signs the binary.
const prebuildEnvironment = { ...process.env };
for (const name of requiredSigningVariables) {
  delete prebuildEnvironment[name];
}

// Reuse an already generated local project by default. Expo's explicit template
// argument performs an npm registry metadata lookup even with --no-install,
// which makes repeated local builds depend on network access. CI starts from a
// clean checkout, so it still prebuilds normally; pass --prebuild (or set
// EXPO_PREBUILD=true) when native config/plugin changes need regeneration.
// A reused project keeps the app ID it was generated with, so switching
// between a preview and a store build regenerates it.
const appGradle = resolve(androidRoot, 'app', 'build.gradle');
const generatedPackage = existsSync(appGradle)
  ? readFileSync(appGradle, 'utf8').match(/applicationId\s+['"]([^'"]+)['"]/)?.[1]
  : undefined;
const packageChanged = existsSync(androidRoot) && generatedPackage !== appPackage;
if (packageChanged) {
  console.log(
    `Regenerating android/: it was generated for ${generatedPackage || 'an unknown app ID'}, not ${appPackage}.`,
  );
}

if (!existsSync(androidRoot) || forcePrebuild || packageChanged) {
  run('npx', [
    'expo',
    'prebuild',
    '--template',
    'expo-template-bare-minimum@58.0.40',
    '--platform',
    'android',
    '--clean',
    '--no-install',
  ], projectRoot, prebuildEnvironment);
} else {
  console.log(
    'Reusing existing android/ project; pass --prebuild or set EXPO_PREBUILD=true to regenerate it.',
  );
}

const gradleArgs = [':app:' + (isApk ? 'assembleRelease' : 'bundleRelease')];
if (architecturePreset) {
  gradleArgs.push(
    `-PreactNativeArchitectures=${architecturePresets[architecturePreset]}`,
  );
}
// On CI, a failure shows its exception chain (#927). A plugin that couldn't be
// fetched has none, so run-gradle.cjs checks the repositories itself.
if (process.env.CI === 'true') {
  gradleArgs.push('--stacktrace');
}
// Gradle runs again, up to three times in all, when it failed only to fetch a
// plugin or dependency; any other failure stops the build at once (#927).
const { runGradle } = require('./run-gradle.cjs');
const gradleStatus = await runGradle({ args: gradleArgs, cwd: androidRoot });
if (gradleStatus !== 0) {
  process.exit(gradleStatus);
}

const extension = isApk ? 'apk' : 'aab';
const sourcePath = resolve(
  androidRoot,
  'app',
  'build',
  'outputs',
  isApk ? 'apk' : 'bundle',
  'release',
  `app-release.${extension}`,
);
const outputPath = resolve(
  projectRoot,
  requestedOutput ||
    `build/app-${packageJson.version}-build-${new Date()
      .toISOString()
      .replace(/[-:TZ.]/g, '')}${architecturePreset ? `-${architecturePreset}` : ''}.${extension}`,
);

if (!existsSync(sourcePath)) {
  throw new Error(`Expected Android output was not found: ${sourcePath}`);
}

copyFileSync(sourcePath, outputPath);
console.log(
  `Android ${isDebugSigning ? 'debug-signed ' : ''}${extension.toUpperCase()} written to ${outputPath}`,
);
