# Native mobile binary builds

This page is for developers and maintainers. Church admins who approve, download, or
ship a build start at the [admin runbook](admin-runbook.md#native-app-binaries).

How the iPhone and Android apps are built, signed, checked, and sent to testers: the
signed builds that run after a release merges into `main`, and where their credentials
are kept; the unsigned builds and checks on each release pull request into `main`;
building on your own computer, including on Windows through WSL; and the automatic
uploads to TestFlight and Google Play internal testing. Who owns the store accounts, and
how to recover them, is in [App Store and Google Play setup](app-store-setup.md).

Signed builds run only after a change reaches `main`, or from a manual run on `main`;
`release-candidate` and pull requests are never signed. Each signing job has a guard
that allows only `main` in the church's repository, so a manual run from another branch
can't reach the `production` Environment and its signing secrets. That guard is part of
the credential boundary and must stay. Every merge into `main` starts **Native Android
build** and **Native iOS build**, which wait for `production` approval. Pull requests
get only unsigned builds that read no signing secrets: on the release pull request into
`main`, **Android preview APK** builds a debug APK for ARM phones and **iOS key screens**
builds the app for the iOS Simulator on Apple Silicon Macs. Fork pull requests
get no native builds. Signed builds upload to TestFlight and Google Play internal testing
only; nothing is released to the public automatically (see
[Automatic store uploads](#automatic-store-uploads)).

The same Expo source is used for all platforms. The native apps are the primary release
targets. The web build, which **Deploy Website and Tag** publishes to `app.nyccsda.org`
on every push to `main`, is kept for browser testing and previews; see
[The app website](admin-runbook.md#the-app-website-appnyccsdaorg). A local
`npm run deploy` builds the web output without publishing it.

## Contents

- [Current setup](#current-setup), including
  [how the signed builds work](#how-the-signed-builds-work)
- [GitHub Actions minutes and maintenance](#github-actions-minutes-and-maintenance)
- [Expo 58 Android prebuild](#expo-58-android-prebuild)
- [Building an independent fork](#building-an-independent-fork)
- [Store accounts and recovery](#store-accounts-and-recovery)
- [GitHub-hosted signing and submission credentials](#github-hosted-signing-and-submission-credentials):
  every signing and store-upload secret
- [iOS setup](#ios-setup-github-hosted-direct-builds) and
  [Android setup](#android-setup-github-hosted-direct-builds)
- [External account cleanup](#external-account-cleanup)
- [Build commands](#build-commands)
  - [Android preview APK](#android-preview-apk)
  - [iOS key screens](#ios-key-screens-unsigned-simulator-builds), including the
    [key screens](#key-screens) on the iPhone and
    [on Android](#android-key-screens), and
    [one-off store sets](#one-off-store-sets) for a newer language
  - [Android audio test on release PRs](#android-audio-test-on-release-prs)
  - [Android announcement notice test](#android-announcement-notice-test)
- [Automatic store uploads](#automatic-store-uploads)
- [Versions and maintenance](#versions-and-maintenance), including
  [Play Console recommendations](#play-console-recommendations)
- [Decision record](#decision-record): why the builds and credentials are set up this way
- [Research basis](#research-basis)

## Current setup

Neither platform needs an Expo account, an Expo token, or EAS credential storage.
Android runs `expo prebuild` and then Gradle on a GitHub-hosted Linux runner
(`npm run build:android` and `npm run build:android:apk`); a committed config plugin,
`plugins/withAndroidLocalSigning.js`, teaches the generated Gradle project to use a
keystore supplied through environment variables, and
`plugins/withAndroidPhonePortrait.js` keeps phones in portrait, and
`plugins/withAndroidVerseWidget.js` adds the home screen widget (see
[Versions and maintenance](#versions-and-maintenance)). iOS runs Expo prebuild and Xcode on a
GitHub-hosted macOS runner, in its own workflow, `.github/workflows/native-ios-build.yml`.
The church added its Apple signing secrets to the `production` Environment in September
2026; how they were created is in [App Store and Google Play setup](app-store-setup.md).
Which secrets each job reads is under
[GitHub-hosted signing and submission credentials](#github-hosted-signing-and-submission-credentials).

### How the signed builds work

1. Generate temporary `android/` and `ios/` projects with `npx expo prebuild`. No
   keystore or password is passed to Expo prebuild.
2. Restore signing material from `production` Environment secrets into the runner's
   temporary directory. Android decodes `ANDROID_KEYSTORE_BASE64` into a keystore file
   and derives `ANDROID_KEYSTORE_PATH` from its location; the path isn't a secret. iOS
   restores the Apple distribution `.p12` and App Store provisioning profile, checks
   that the profile matches the team and app ID, and imports the certificate into a
   temporary keychain.
3. Build Android with Gradle (`bundleRelease` or `assembleRelease`). The signing config
   plugin changes only the generated `android/app/build.gradle`, which reads
   `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and
   `ANDROID_KEY_PASSWORD` at Gradle runtime; only the Gradle step gets them.
4. Archive and export iOS with Xcode's manual signing (`xcodebuild archive` and
   `xcodebuild -exportArchive`), with an export-options plist generated on the runner
   rather than committed. Both stores' build numbers are computed from the version; see
   [Version numbers](version-numbers.md).
5. Delete the signing files, and on iOS the temporary keychain, installed profile,
   archive, and export files, in an `always()` step, whether the build passed or failed.
   No private key is committed or included in a build artifact.
6. In separate jobs that never see the signing files, upload the AAB to Google Play
   internal testing and the IPA to TestFlight; see
   [Automatic store uploads](#automatic-store-uploads). Releasing to the public stays a
   manual step in each store's console. Before each public release, install the builds
   on a physical iPhone and Android phone, and check that each updates over the previous
   one.

The Android AAB and APK build independently on `main`. Google Play internal
testing waits only for the AAB; an APK failure does not block it. The GitHub
Release waits for both Android builds so it can attach both binaries. Manual runs
select either build separately and do not publish a GitHub Release.

So the workflows own the Android signing configuration, the iOS keychain and export
options, and the build numbers; this isn't a package-only setup. Keep native
customization in `app.json` and config plugins; Expo warns that manual changes to
generated projects can be overwritten by a later clean prebuild. See
[Continuous Native Generation](https://docs.expo.dev/workflow/continuous-native-generation/)
and [config plugins](https://docs.expo.dev/config-plugins/introduction/). What needs
upkeep, such as yearly Apple renewals and runner image retirements, is under
[GitHub Actions minutes and maintenance](#github-actions-minutes-and-maintenance).

### Local Expo template lookup

`scripts/build-android-native.mjs` reuses an existing generated `android/` project
for repeat local builds. This avoids an unnecessary npm registry metadata lookup for
`expo-template-bare-minimum@58.0.40`, including when `--no-install` is used. A clean
GitHub Actions checkout still runs Expo prebuild. When `app.json`, a native config
plugin, or another native setting changes, force regeneration with either:

```bash
npm run build:android:apk:debug -- --prebuild
EXPO_PREBUILD=true npm run build:android:apk:debug
```

The execution environment may still require network approval for a clean prebuild;
that permission is controlled by the runner or sandbox, not by repository settings.

## GitHub Actions minutes and maintenance

Standard GitHub-hosted runners, including standard macOS runners, are currently free for
public repositories such as this one; concurrency and fair-use limits still apply. See
[GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions)
and [GitHub's runner reference](https://docs.github.com/en/actions/reference/runners/github-hosted-runners).
If the repository ever became private, its builds would draw on the plan's monthly
minutes, with macOS minutes counted at a much higher rate than Linux ones (roughly ten
times), so check the billing page before relying on a quota.

The direct native approaches have similar platform-tool maintenance:

| Area | Maintenance required |
| --- | --- |
| Expo/React Native | Update dependencies and rerun prebuild checks when SDK/native dependencies change |
| GitHub runner | Review `runs-on`, Xcode, Node, Java, Android SDK, and NDK versions when images retire |
| iOS | Renew distribution certificates/profiles, retest after Xcode updates, and replace the App Store Connect API key if it's compromised or someone who had it leaves |
| Android | Keep the upload keystore backed up; reset it through Play if compromised |
| Workflow | Keep signing/upload steps, cleanup traps, permissions, and action versions current |

Updating Xcode is usually a workflow YAML/runner-image change plus a validation
build, not a `package.json` edit. Pinning the runner (the current workflows use
`xcode-27` and explicitly select Xcode 27.2) avoids surprise upgrades, but requires a
deliberate update when GitHub retires that image. From April 2027, App Store Connect
takes only apps
[built with the iOS 27 SDK or later](https://developer.apple.com/app-store/submissions/)
(#432), and GitHub has Xcode 27 only on its `xcode-27` runners, not `macos-26`. Expo SDK 58 needs Xcode 26.6 or
later: with Xcode 26.2, its `ExpoModulesJSI` framework fails to compile. The iOS PR
preview uses the same Xcode as the signed build, so a toolchain problem shows up on a
release PR before a signed build. Change it in `ios-compile-cache.yml` too, including its
cache keys, which name the Xcode version (a test checks it matches the preview); the
first build after starts a new compile cache. The direct workflows keep build
orchestration visible in this repository and avoid another credential boundary.

## Expo 58 Android prebuild

The app uses Expo SDK 58 with React Native 0.88.1 (the exact `expo` version is in
`package.json`), and the matching template package. Use Node 22, the version the native workflows use. Generate the
Android project with the exact template version used by the build script:

```sh
npm install
npx expo prebuild \
  --template expo-template-bare-minimum@58.0.40 \
  --platform android
```

The direct-native script generates the ignored Android project from this template
when `android/` doesn't exist yet, was generated for the other app ID (preview or
store), or when you pass `--prebuild`; otherwise it reuses the existing project (see
[Local Expo template lookup](#local-expo-template-lookup)).
Do not hand-edit `android/`; put durable changes in
`app.json` or a config plugin. A manual prebuild can use:

```sh
npx expo prebuild \
  --template expo-template-bare-minimum@58.0.40 \
  --platform android \
  --no-install
```

Then use `npm run build:android`, `npm run build:android:apk`, or
`npm run build:android:apk:debug`; those scripts prebuild on their own when there is no
`android/` project yet.

When the Expo SDK version changes, update the template version in this section, in
the build scripts, and in the iOS workflows to the matching template before
regenerating native files. A test fails if they differ.

## Building an independent fork

The checked-in configuration points to the church's package and bundle identifiers
and its public app assets. A third party must not use the church's signing or store
credentials. Choose identifiers owned by the fork, create its own Apple Developer
and Google Play accounts if it intends to distribute the apps, and create its own
GitHub Environment secrets; GitHub doesn't share the church's with forks, such as
`<your-fork>/sda-church-app`. The direct-native workflow architecture can be reused,
but signing material and account access must remain separate.

## Store accounts and recovery

Who should own the Apple Developer, Google Play, and D&B accounts, how to recover each
one if the organization loses access, and how Apple Developer differs from Apple
Business Manager are in
[Account ownership and recovery](app-store-setup.md#account-ownership-and-recovery).

## GitHub-hosted signing and submission credentials

These are the secrets the signed builds and store uploads read. Who holds each
credential, and why, is in the [credential-custody decision](#credential-custody-decision).

The signing values are Environment secrets in the protected `production` Environment of
the church's upstream repository, not Repository secrets:

```text
ANDROID_KEYSTORE_BASE64       # base64 of the upload keystore (.jks)
ANDROID_KEYSTORE_PASSWORD
ANDROID_KEY_ALIAS              # e.g. nyccsda-upload
ANDROID_KEY_PASSWORD
IOS_DISTRIBUTION_CERTIFICATE_BASE64
IOS_DISTRIBUTION_CERTIFICATE_PASSWORD
IOS_PROVISIONING_PROFILE_BASE64
IOS_TEAM_ID
```

The store-upload credentials are kept apart from these, in a separate `store-upload`
Environment used only by the upload jobs:

```text
APP_STORE_CONNECT_API_KEY_ID
APP_STORE_CONNECT_API_ISSUER_ID
APP_STORE_CONNECT_API_PRIVATE_KEY
GOOGLE_PLAY_WORKLOAD_IDENTITY_PROVIDER
GOOGLE_PLAY_SERVICE_ACCOUNT
```

The two Google Play values aren't keys: the upload signs in without one. Setting up
`store-upload` is under [Automatic store uploads](#automatic-store-uploads).
`production` also holds the other workflows' secrets: `CLASPRC_JSON` (the Apps Script
deploy, the QR code upload, and the optional test APK upload to Drive),
`GOOGLE_DRIVE_FOLDER_ID` (the Drive folder for test APKs), and `APPS_SCRIPT_PROJECT_ID`
and `APPS_SCRIPT_DEPLOYMENT_ID` (the Apps Script deploy). A third environment,
`screenshot-review`, holds no secrets; it only holds the
[Screenshots reviewed](#key-screens) check for approval.

To set up `production`, open **Settings → Environments** in the upstream repository and
create or select `production`. Its current setting: the required reviewers are the
`release-approvers` team, so only church IT admins approve its jobs, and its deployment
branches are `main` and `release-candidate`. Every job that uses it runs only on `main`:
the signed builds, the Apps Script deploy and the QR code upload skip on any other branch,
and the test APK upload to Drive runs in `main`'s context. Then:

- **Store binary files base64-encoded.** The keystore, `.p12`, and provisioning profile
  are binary, so their secrets hold base64 text. Base64 is only an encoding; the GitHub
  secret is the protection. Never echo the encoded or the decoded value.
- **Don't store `ANDROID_KEYSTORE_PATH`.** The workflow writes the keystore to a fresh
  runner-temporary path and passes that path to the build script.
- **Delete duplicates and leftovers.** If a name exists at both scopes, the Environment
  value wins, but a Repository-secret copy is readable by every workflow and weakens the
  boundary. To move one, add the value to `production`, check that the protected
  workflow uses it, then delete the repository copy. No workflow reads `EXPO_TOKEN`; if
  one is still set anywhere, delete it. Keep `GOOGLE_DRIVE_FOLDER_ID`: the optional
  test APK upload reads it (the QR workflow names its own folder in the file).
- **Review before approving.** The build jobs have read-only repository permissions and
  pin their third-party Actions, but anyone who can change a trusted workflow and get it
  approved can use its secrets. Review workflow changes before approving a signing run.

## iOS setup: GitHub-hosted direct builds

**Native iOS build** (`.github/workflows/native-ios-build.yml`) needs the four `IOS_*`
secrets above in `production`. What each one holds, how to create the certificate and
profile and encode them on Windows or macOS, and the yearly renewal are in
[App Store and Google Play setup](app-store-setup.md#apple-app-store).

On the runner, the workflow installs dependencies and CocoaPods and generates the
ignored iOS project. It checks that the profile belongs to `IOS_TEAM_ID` and to
`org.nyccsda.app` before importing anything, refuses to run if `app.json` sets
`expo.ios.buildNumber`, and then signs, archives, and exports an App Store IPA as in
[How the signed builds work](#how-the-signed-builds-work). Only the IPA is uploaded as an
artifact. The build job has no App Store Connect API key; the separate **Upload to
TestFlight** job, in `store-upload`, uploads the IPA. Two more jobs take the IPA
artifact, on Linux and with no secrets:

- **Check the recorded Apple signing dates** compares the provisioning profile inside
  the IPA with `.github/apple-signing-expiry.json`, which the Apple Signing Monitor
  reads, and warns if they differ, such as after a renewal that forgot the file
  (`scripts/check-apple-signing-expiry.cjs --profile`; see
  [Apple signing reminders](admin-runbook.md#apple-signing-reminders)).
- **Attach the IPA to the GitHub Release**, after a push to `main`, adds it to the
  version's release beside the AAB and APK. It's its own job so the signing job keeps
  read-only repository permissions.

## Android setup: GitHub-hosted direct builds

The church has completed these steps; its first Play upload, 0.39.0, was made by hand
(see [Signing and the first upload](app-store-setup.md#signing-and-the-first-upload)).
They're kept here, in order, for replacing a lost or compromised upload key and for
anyone setting up a fork.

### 1. Identify the key Google Play expects

Open Play Console → **Test and release → Setup → App integrity** and inspect
**App signing** and **Upload key certificate**.

- If this app has already had an AAB uploaded, keep using the matching upload
  private key. A newly generated key will not sign updates unless Google resets
  the upload key for the app.
- The Play Console's app-signing private key is held by Google and is not
  something to download; CI needs only the upload key. If an existing upload key
  was generated elsewhere, recover it from the church's encrypted backup rather
  than creating a replacement.
- If no release has ever been uploaded and there is no existing upload key,
  generate a new one as described below.
- If the current upload key is lost or compromised, use Play Console's upload
  key reset process. Do not silently create a second keystore and hope that
  Play accepts it.

### 2. Generate an upload key only when needed

Run this outside the repository, on an organization-controlled computer. Replace
the placeholder path with a protected location. Do not commit the `.jks` file.

```sh
umask 077
keytool -genkeypair -v \
  -storetype JKS \
  -keystore /path/outside/repo/nyccsda-upload.jks \
  -alias nyccsda-upload \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000

keytool -list -v \
  -keystore /path/outside/repo/nyccsda-upload.jks \
  -alias nyccsda-upload
```

Use a unique, long password for both the keystore and private key unless the
church's existing key uses different values. Save the file, alias, and
passwords in an encrypted organization password manager and in a separate
encrypted offline backup. The `.jks` is an upload key, not the Play app-signing
key. The `10000`-day validity is deliberate: Android upload keys do not need
annual rotation and should normally remain stable for the life of the app.

### 3. The Play version code

`app.config.js` computes the `versionCode` from the version (`1.0.1` becomes
`1000001`); see [Version numbers](version-numbers.md).

### 4. Configure the protected GitHub Environment

Add the four `ANDROID_*` values to `production`, set up as described under
[GitHub-hosted signing and submission credentials](#github-hosted-signing-and-submission-credentials).
Create the base64 value locally and paste it into the secret without printing the
keystore or password. On macOS, for example:

```sh
base64 -i /path/outside/repo/nyccsda-upload.jks | tr -d '\n' | pbcopy
```

On Linux, use `base64 -w 0 /path/outside/repo/nyccsda-upload.jks` and paste the output
directly into GitHub.

### 5. Build and verify before uploading

For ordinary local smoke testing, use the debug-signed APK. It does not need
the production upload keystore or any signing secrets:

```sh
npm ci
npm run build:android:apk:debug -- --output /tmp/nyccsda-local-preview.apk
```

The debug APK is suitable for installing on a test device, but it must never
be uploaded to Google Play. A truly unsigned APK is generally not installable.

**The debug APK is a separate app, "NYCCSDA Preview".** It's built with the app ID
`org.nyccsda.app.preview` instead of `org.nyccsda.app`, so it installs beside the
Play or internal-testing version rather than conflicting with its signature, and
keeps its own settings and saved verses (#378). `app.config.js` sets the ID and name
when `scripts/build-android-native.mjs` builds with `--debug`; store builds never get
them. With both installed, an `sdachurchapp://` link asks which app to open. Commands
that name the app, such as `adb shell am start … org.nyccsda.app.preview` and the
Android audio test (`E2E_PACKAGE`), use the preview ID. A reused `android/` project
is regenerated whenever the ID it was generated with doesn't match.

Only a maintainer on a trusted machine should create a locally signed release
artifact. If that is necessary, set the four signing variables only in the
current terminal session. `ANDROID_KEYSTORE_PATH` points to the real JKS file;
the other values are the values recorded in the password manager:

```sh
export ANDROID_KEYSTORE_PATH=/path/outside/repo/nyccsda-upload.jks
export ANDROID_KEYSTORE_PASSWORD='paste-only-in-your-terminal'
export ANDROID_KEY_ALIAS='nyccsda-upload'
export ANDROID_KEY_PASSWORD='paste-only-in-your-terminal'

npm ci
npm run build:android:apk -- --output /tmp/nyccsda-preview.apk
npm run build:android -- --output /tmp/nyccsda-release.aab

unset ANDROID_KEYSTORE_PATH ANDROID_KEYSTORE_PASSWORD ANDROID_KEY_ALIAS ANDROID_KEY_PASSWORD
```

Both paths generate the ignored Android project with Expo prebuild (or reuse an
existing one; see [Local Expo template lookup](#local-expo-template-lookup)), apply
the committed signing plugin, invoke Gradle, and copy the result to the requested
path. The signed path refuses to build without complete signing values, and every
build refuses a hand-set `versionCode` in `app.json`. The signed APK is useful for
physical-device testing; the AAB is what goes to Google Play.

**Gradle tries again when a download fails (#927).** CI keeps no Gradle cache, so
every build downloads its Gradle plugins and dependencies, and a network blip used to
fail it. It once failed at the start, with React Native's
`org.gradle.toolchains.foojay-resolver-convention` plugin "not found" in Maven
Central, Google and the Gradle Plugin Portal, and passed on a rerun. The build script
runs Gradle through `scripts/run-gradle.cjs`, which reads Gradle's failure report. If
the report shows that a plugin or dependency failed to download (a plugin that
couldn't be fetched, a timeout, a refused or reset connection, an unknown host, or
status 408, 429 or 5xx), Gradle runs again, after 30 and then 60 seconds, up to three
times in all, with `--refresh-dependencies`. Each retry adds a warning to the run's
summary. After the last attempt, the log shows what each failing address answers at
that moment. That tells a repository outage apart from a file that's really missing.
Gradle names no cause for a plugin it couldn't fetch, even with `--stacktrace`, so this
check is the only way to see which repository failed. The foojay plugin is only on the
Gradle Plugin Portal: Maven Central and Google answer 404 for it, so the failed build's
request to the Plugin Portal is the one that failed. Any other failure, such as a
compile error, a 403 or a missing version, stops the build at once, as before. On CI,
Gradle also runs with `--stacktrace`, so a dependency failure shows its exception
chain. All four Android workflows build through this script.

Verify the artifact locally before uploading:

```sh
jarsigner -verify -verbose -certs /tmp/nyccsda-release.aab
```

Every release uploads its AAB to internal testing automatically; see
[Automatic store uploads](#automatic-store-uploads).

### Android rotation and recovery policy

There is no annual Android upload-certificate expiration requirement. Keep the
same upload keystore indefinitely, rotate it only for a compromise, loss of
organizational control, or a deliberate security policy, and retain two
independent encrypted backups. If it must change, initiate the Google Play
upload-key reset and wait for Play to confirm the new certificate before using
the replacement in GitHub.

The automatic Google Play upload doesn't use the upload keystore to sign in. It signs
in as the `play-upload` service account **without a key**, so there's no second
credential to back up or rotate; see
[Setting up the Google Play service account](#setting-up-the-google-play-service-account).
When an administrator leaves, remove them as an Owner of the Google Cloud project and
from Play Console.

## External account cleanup

The repository no longer uses EAS. Before deleting any external Expo account, a separate
manual step, confirm that the church doesn't need its project history, exported
credentials, or records.

## Build commands

### Android direct-native commands

The Android scripts generate the ignored native project with Expo prebuild when needed
(see [Local Expo template lookup](#local-expo-template-lookup)), apply the config
plugins in `plugins/`, and invoke Gradle directly. Signed release
commands require the four `ANDROID_*` variables (see
[Android setup](#android-setup-github-hosted-direct-builds)); the debug commands do not:

```sh
npm run build:android:apk -- --output /absolute/path/app.apk
npm run build:android -- --output /absolute/path/app.aab
npm run build:android:apk:debug -- --output /absolute/path/local-preview.apk
npm run build:android:apk:debug:arm -- --output /absolute/path/preview-arm.apk
npm run build:android:apk:debug:intel -- --output /absolute/path/preview-intel.apk
```

The debug commands use Gradle's automatically generated debug key and do not require
or touch the production upload keystore. They create a standalone APK for local device
testing that must never be uploaded to Google Play. A truly unsigned APK is generally
not installable.

`build:android:apk:debug` builds for all four Android processor types, the generated
project's default. The `:arm` and `:intel` versions pass `--architectures arm`
(`armeabi-v7a` and `arm64-v8a`, for phones and other ARM devices) or
`--architectures intel` (`x86` and `x86_64`, for emulators on Intel and AMD computers)
to `scripts/build-android-native.mjs`, which builds only those, so the build is faster
and the APK smaller. **Android preview APK** uses `:arm`; **Android audio e2e** and
**Android announcement notices** use `:intel` for their emulators. Without `--output`, the file name ends in `-arm` or
`-intel`.

The signed APK is for direct installation/testing, and the AAB is the Google Play artifact.

| Target | Recommended build path |
| --- | --- |
| iOS IPA (TestFlight/App Store) | **Native iOS build** workflow |
| Android AAB (Google Play) | `npm run build:android` |
| Android APK (direct installation) | `npm run build:android:apk` |
| Android APK (local debug key) | `npm run build:android:apk:debug` |
| Android APK (local debug key, ARM devices such as phones) | `npm run build:android:apk:debug:arm` |
| Android APK (local debug key, emulators on Intel or AMD) | `npm run build:android:apk:debug:intel` |

The direct Android commands output a binary on this computer; append
`--output /absolute/path/app.aab` or `.apk` to choose its destination. Without it,
the file goes in `build/`. The
preview APK is standalone and does not require Metro. The direct iOS workflow
uses the App Store distribution profile and a build number computed from the version;
internal iOS distribution is not TestFlight.

Local iOS builds require macOS, Xcode with command-line tools, and CocoaPods. Local
Android builds require macOS or Linux, Node 22 or 24, Java 17, the Android SDK and NDK, and
accepted SDK licenses. The workflows install `platforms;android-37.0`,
`build-tools;37.0.0`, and `ndk;27.1.12297006` through `scripts/sdkmanager-install.sh`,
which downloads again, up to three tries, when a download arrives broken; install the
same with Android Studio or `sdkmanager`. Configure `ANDROID_HOME` and the Android
command-line tools on PATH.
Direct Android and iOS compilation require network access for npm dependencies,
the Expo template, and CocoaPods, but not Expo authentication. They are not
offline build paths. Build one platform at a time.

**On Windows, use WSL.** The Android build script runs Gradle as `./gradlew`, which
works on macOS and Linux but not in a Windows command prompt or PowerShell. Inside WSL
it's a Linux build: install Node 22, Java 17, and the Linux Android SDK in WSL, as
above, and run the commands there. iOS builds, including
`npm run build:ios:simulator`, need a Mac. To run the
[Android audio test](#android-audio-test-on-release-prs) script from WSL against an
emulator or phone that Windows manages, set `ADB` to Windows's `adb.exe`.

In GitHub Actions, select **Native Android build → Run workflow** for an Android AAB
or APK. Select **Native iOS build → Run workflow** for an iOS IPA; its build number
is computed from the version. Both must run on `main`. Android compiles
directly with Gradle on Ubuntu 24.04 / Java 17; iOS compiles directly with Xcode
with Xcode 27.2. Download the signed binaries from the run's Artifacts
section: Android's are kept 14 days and the iOS IPA 90 days. A merge into `main`
also attaches the AAB, APK, and IPA to that version's GitHub Release, where they stay.
Neither workflow requires Expo authentication.
GitHub compilation uses GitHub runner minutes/storage.
On `main`, a manual Android run builds the AAB and/or APK selected by its boxes.
Selecting the AAB also uploads it to Google Play internal testing. Native failures do not block the website deployment.

### Android preview APK

**Android preview APK** builds with no signing credentials: it makes a debug APK, signed
only with Gradle's local debug key, for ARM phones and tablets
(`npm run build:android:apk:debug:arm`), with the JavaScript bundled in. A debug-signed
APK builds as the preview variant, **NYCCSDA Preview**, with its own app ID
(`org.nyccsda.app.preview`), so it installs beside the Play version (#378).
It runs automatically for release pull requests into `main`, from `release-candidate`
in this repository, and skips fork PRs. It does not accept manual commit or pull-request
SHA inputs.

The build uploads the APK unzipped (`archive: false`) as
`sda-church-app-pr-<number>-<run>-arm-debug.apk`, kept 14 days. Two jobs keep one test
APK comment on the release PR, about its newest commit, and share one script.
**Say the test APK is on the way** starts with the build. It replaces the comment with
a notice that this commit's build is on the way, with a progress link, so nobody tests
the previous build by mistake. The earlier builds stay listed under it. It never fails
the run. **Post the test APK link** needs the build, so it starts only when that
build attempt has finished, and takes its result from GitHub (#927). It replaces the
notice with a link that downloads the APK itself. If the build failed or timed out, or
its APK can't be found, the comment says so, with the attempt number on a rerun, and
links the run, and the job fails too. So rerunning the failed jobs reruns the build
and this job, which waits for the rerun build. The comment always reports the attempt
that just finished, never an earlier one. While a rerun
builds, the comment still shows the earlier failure; the notice doesn't post again,
since its job passed. A newer push cancels the run, and the newer run replaces the
notice. A cancelled run posts no link, so a run cancelled by hand leaves the notice up. The finished comment shows the newest
build in bold,
with its commit, the time it was built in New York time, and the commit message's
first line. Under it, a collapsed list links the PR's earlier builds that haven't
expired, newest first: the last build of each other commit, up to ten. GitHub gives
artifact downloads only to signed-in users, so on a phone, sign in to GitHub in the
browser first.

The comment jobs take nothing from the build job, which runs the pull request's code,
but its result, not even the link. It asks GitHub's API for each run's artifacts and requires exactly
one with the expected name, which includes the PR and run numbers, that hasn't expired
and was stored for that run's commit. The earlier builds come from GitHub's list of
this workflow's `pull_request` runs for the branch, each checked the same way. It links
only those, so a link can't be swapped for another file or site. Commit messages are
cut to their first line, at most 120 characters, with angle and square brackets
removed, so they can't carry HTML or markdown links. It also gives each APK's SHA-256
as the upload step recorded it with GitHub (an earlier build may lack one), which matches
`sha256sum` of the download. That shows a download is the file the run uploaded, not that the
build was clean: the upload step computes it inside the build job. A compromised
dependency could still change the APK during the build, as it could change any build.
`npm ci` installs exactly the npm packages in the reviewed lockfile, and Dependabot
alerts flag npm packages with known vulnerabilities.

The workflow reads no secrets and uses no environment, so nothing waits for approval.
The build job checks out the pull request without saved credentials and with a
read-only token. Only the comment job can write, to pull requests, and it never checks
out or runs code. Until 1.4.0 it used `pull_request_target` to upload the APK to Google
Drive through `production`; a download link reaches more testers, and needs neither
(#537).

**On Google Drive, optionally.** A phone's Drive app installs an APK without a GitHub
sign-in, so `.github/workflows/android-preview-apk-drive.yml` can put the release PR's
APK in Drive too. It needs `production`, whose branch rule accepts `main`'s context but
not a pull request's own ref, so it uses `pull_request_target`, and it never checks out or
runs the pull request's code:

- **Find the preview APK** waits for this workflow's run of the PR's head commit and
  finds its APK through GitHub's API, with the same checks as the comment: the name with
  the PR and run numbers, not expired, stored for that commit, and with the SHA-256 the
  upload recorded.
- **Upload APK to Google Drive** waits for approval in `production`. Approved, it
  downloads that APK, checks its SHA-256, and uploads it to the `GOOGLE_DRIVE_FOLDER_ID`
  folder with `main`'s `scripts/upload-google-drive.mjs` and `CLASPRC_JSON`, under the
  same file name. The run's summary links the file. Leave it waiting, or reject it, and
  nothing is uploaded; it isn't a required check.

### iOS key screens (unsigned Simulator builds)

The iOS counterpart of the Android preview APK and Android key screens. A Simulator
build runs the app on a simulated iPhone on a Mac. It needs no Apple signing,
certificate, developer account, or iPhone, but it can't be installed on a real iPhone;
use the signed **Native iOS build** and TestFlight for that. Only GitHub
Actions and a local Mac are used; no other build service.

**On a Mac.** Install Xcode 26.6 or later and CocoaPods, then:

```sh
npm install
npm run build:ios:simulator                          # Release build, JavaScript bundled in
npm run build:ios:simulator -- --debug               # Debug build that loads JavaScript from Metro
npm run build:ios:simulator -- --device "iPhone 17"  # Choose the simulated iPhone
npm run build:ios:simulator -- --prebuild            # Regenerate ios/ after native config changes
```

`scripts/build-ios-simulator.mjs` generates the ignored `ios/` project with the same
Expo template as the other native builds (a test keeps the versions in step). It then
runs `expo run:ios`, which installs CocoaPods, builds, installs the app on the
Simulator, and opens it. Xcode builds for the Mac's own processor, so the same command
works on Intel and Apple Silicon Macs. On Windows or Linux, the command explains that it
needs a Mac.

**In GitHub Actions.** The **iOS key screens** workflow (`ios-key-screens.yml`) builds
each release PR into `main` without signing, on Apple Silicon runners (`xcode-27`,
arm64), with the same Xcode as the signed iOS build. It runs five `capture` jobs at
once, one per key-screen group, numbered in the groups' order: **iOS key screens batch
1** (`home`) to **batch 5** (`worship-and-you`). The names carry only the number; a
failed batch's log says which group it took:

- The `bible-text` runner (batch 3), which has the lightest group, compiles the app once,
  reusing what it can from the compile cache (below), and shares it with the others as
  an artifact. It boots its own simulated iPhone after the compile when it restored a
  compile cache, and during the compile when there was none.
- The other four install packages, start booting their iPhones, and wait for the shared
  app, giving up at once if the compiling runner's job ends without it. As a defense
  against GitHub's degraded availability, when its Mac runners are in short supply,
  they wait as long as the compiling runner is compiling, and up to 45 minutes while
  it's still queued for a Mac. Their job limit is 180 minutes, against the compiling
  runner's 120: up to 45 minutes while it's queued, its 120, and about 15 to install the
  app and take their shots (`ios-key-screens.yml`;
  [iPad key screens](#ipad-key-screens)). A fixed 25-minute wait used to fail runs whose compiling runner merely
  got its Mac late.
- Each then installs the app on the simulated iPhone that `test/screens/screens.json`
  names (an iPhone 17 Pro Max, on the newest iOS runtime), fails if it isn't still
  running 45 seconds after launch, and takes its group's key screens, there, then on the
  [iPad](#ipad-key-screens) and the [iPhone Duo](#iphone-duo-key-screens).
- Batch 5 (`worship-and-you`) also presses each tab, after its iPhone shots and again
  after its iPad shots, and fails if the app stops (**Press each tab**,
  `--press-tabs` in `scripts/capture-ios-screens.cjs`). The shots open every screen by
  deep link and never press a tab, so they missed 1.7.0's first builds crashing on
  every tab press. A screenshot of each press goes in `ios-tabs/` and `ipad-tabs/`.

**iOS key screens join** then joins the batches, on Linux, and uploads these downloads
(14-day retention). Each screenshot download stays under the 50 MB Chrome looks inside
([Downloads under 50 MB](#downloads-under-50-mb)):

- `ios-key-screens-<number>-<run>-iphone-1`, and `-iphone-2` and so on if the shots need
  more than one, which the review comment links as the iPhone screenshots: the key
  screens in `screens/ios/<screen>-<variant>.png` (described below), with the text checks.
- `ios-key-screens-<number>-<run>-ipad-1` and so on: the iPad's, in `screens/ipad/`.
- `ios-key-screens-<number>-<run>-duo-1`: the iPhone Duo's, in `screens/duo/`.
- `ios-key-screens-<number>-<run>-app-store`: the App Store's iPhone copies, in
  `screens/app-store/`, `…-app-store-ipad`: its iPad copies, in
  `screens/app-store-ipad/`, and `…-app-store-duo`: its iPhone Duo copies, in
  `screens/app-store-duo/`.
- The download ending in `-arm64`: the app, `sda-church-app-pr-<number>-<run>-arm64-simulator.zip`,
  and a screenshot of its first screen, `…-arm64-first-screen.png`, named like the
  Android preview's `sda-church-app-pr-<number>-<run>-arm-debug.apk`. Chrome may block
  it, since it's an unsigned app; `gh run download <run> --pattern '*-arm64'` gets it.

Pull requests into `release-candidate` don't run it, and neither do other pull
requests into `main`, such as Dependabot's security updates. To test a change to the
workflow, `scripts/build-ios-simulator.mjs`, or the key screens before the release PR,
start it by hand on your branch from the Actions tab. The workflow reads no secrets, so it is safe on pull requests.

**How long it takes, and why it varies.** A run finishes when its slowest runner does.
Each release's review comment gives its own times. Measured in October and November
2026, to the end of the join:

| Setup | Whole run |
| --- | --- |
| One runner took every key screen (average of 13 runs) | 47 min |
| Five runners, each compiling the app | 40 min |
| Five runners, one compile shared, no compile cache (two trial runs, October 11, 2026) | 25.2 min average (22.4 and 28.0) |
| Five runners, one compile shared, with a matching compile cache, before the iPad's shots (two trial runs, October 11, 2026) | 19.0 min average (14.8 and 23.2) |
| The current setup, with the iPad's shots too ([1.8.0's release run](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/actions/runs/42843605635), November 10, and [1.9.0's](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/actions/runs/45462956251), November 24) | 47.6 min average (45.7 and 49.6) |

With no compile cache to restore, the current setup boots the compiling runner's iPhone
during the compile, as in the 25.2-minute runs.

In the faster of the October runs with a matching compile cache:

| Step | Time |
| --- | --- |
| Setup, packages, and CocoaPods on the compiling runner | 2.1 min |
| Compile, once | 2.3 min |
| Each other runner: download the shared app | 0.3–0.6 min after the compile |
| Compiling runner: boot its iPhone, install the app, check it launches | 3.8 min |
| Each other runner: install the app and check it launches | 1.1–1.7 min |
| Each group's key screens | 3.4–5.2 min |
| Text checks | 0.6–1.3 min |
| Joining the groups | 0.5 min |

In the slower one, the compiling runner was slow throughout: 3 minutes just to list its
simulated iPhones, then 3.7 to compile and 6.0 to boot, install, and launch, so it finished
last. After a library update, the compile reuses less of the cache: 3.7 to 6.1 minutes in
the compile-only runs under **Compile cache**, so expect a run a few minutes longer. A
dependency update can miss most of the cache: the first build after Expo SDK 58's November
2026 patch releases (#604) took 28.6 minutes to compile. So the compiling job's limit
went to 50 minutes, to 70 once it took the iPad's shots too, and to 120 with the iPhone
Duo's on the slower `xcode-27` runners, where the first compile with a new Xcode, with no
cache to reuse, took 34.8 minutes and an 80-minute limit cut the job off (#432); the
others, whose time includes waiting for it, time out after 180
([iPad key screens](#ipad-key-screens)).
Before that update, the longest job took 27.2.

From the logs of earlier runs:

- Without a cache, the compile step took 6.4 to 14.9 minutes for the same code. Part of
  that was the iPhone booting alongside it, which no longer happens (below). GitHub
  doesn't say which machine a run got or how busy it was, so the rest can't be traced
  from the logs.
- A simulated iPhone's first boot takes about 5.5 minutes, 3.8 of them iOS's one-time
  data migration for location services, and on these 3-processor runners it slows
  whatever runs alongside it. Started with the package installs, it slowed them from
  about half a minute to as much as 7.7. Started with the compile, it held up Xcode's
  start by about 3 minutes, and a build from a matching compile cache took 10.8 minutes
  instead of 2.3 (a trial run, October 11, 2026).
  So the four runners that wait for the app boot their iPhones after installing
  packages, while they wait, and the compiling runner boots its own after the compile.
  With no cache to restore, though, booting after an 11.4-minute compile left that
  runner finishing last, at 28.6 minutes (a trial run, October 11, 2026), so then it
  boots during the compile.
- Installing the app on a booted iPhone usually takes about a minute, but once took 11.4
  minutes. The log shows only when `simctl install` returned, so the cause is unknown; if
  it recurs, look there first.
- The launch step prints the boot's own log, with timestamps, under **Simulated iPhone
  boot log**, to show what a slow boot was waiting on.

**Compile cache.** The app's own code is JavaScript, which Xcode doesn't compile, and
React Native's core and most of Expo's modules arrive precompiled. What Xcode compiles is
the rest of the native libraries: C, C++, and Objective-C, mostly in react-native-screens,
Reanimated, and Worklets, plus Swift in Expo's modules. These change only when a library
is updated. So the compiling runner uses ccache, which stores each compiled C, C++, and
Objective-C file and reuses it when nothing that went into it has changed. Swift is
always compiled.

- `ios-compile-cache.yml` builds the app the same way on every push to `main` and saves
  the cache, dropping files no build has used for 30 days, such as those from library
  versions the app no longer uses. Twice a week it only restores the newest cache,
  because GitHub deletes a cache no one has used for 7 days.
- The preview restores the newest cache for the same native libraries, or else `main`'s
  newest for the same Xcode. The first is keyed on the hash of `ios/Podfile.lock`, which
  CocoaPods writes with every native library and its version. A new Xcode starts a new
  cache.
- The preview prints its build's hits under **Show how much the compile cache saved**.

Measured in October 2026, the build step alone, with nothing else running on the runner
(compile-only runs, listed in #455):

| Compile cache | Runs | Build step |
| --- | --- | --- |
| None | 2 | 9.8 and 13.0 min |
| Empty | 2 | 11.2 and 12.7 min |
| Matching: all 453 C, C++, and Objective-C files reused | 1 | 2.3 min |
| From before #444's updates to Expo, Reanimated, and safe-area-context: 70% reused | 3 | 3.7 to 6.1 min |

**An older cache can't put an outdated file in the build.** ccache doesn't compare
against the last build. For each file it hashes the compiler, the flags, the source, and
every header the file includes, and reuses a stored result only on an exact match;
anything else is compiled fresh. React Native's `ccache.conf` relaxes a few checks for
speed, such as on Xcode's own system headers, which is why a new Xcode starts a new
cache. To force a fresh compile anyway, delete the `ccache-ios-sim-…` caches under
**Actions → Caches**.

**A pull request can't poison it.** Cache poisoning means getting one's own compiled code
into a cache that a later build trusts. Here:

- only `ios-compile-cache.yml`, on `main` in this repository, saves the cache, so it holds
  only code that was reviewed and merged. GitHub doesn't let a pull request's run write a
  cache that `main`'s runs read;
- that workflow reads no secrets and has a read-only token;
- the preview only restores the cache, in ccache's read-only mode, so nothing a pull
  request compiles is stored, even on its own runner;
- the signed store builds never use ccache or the cache, and compile from scratch. Even
  a bad cache could affect only the unsigned preview, never what reaches the stores.

`test/native-build-safety.test.ts` fails if the cache workflow runs anywhere but `main`,
reads a secret, or builds on its scheduled run; if the preview saves the cache or isn't
read-only; if a signed build uses it; if a restore key is broader than the Xcode version;
or if the two workflows' install and build commands differ.

Both workflows set `USE_CCACHE=1`, which makes React Native's CocoaPods setup compile
through its `ccache-clang.sh`, and put `CCACHE_BINARY` in the environment: that script
calls ccache by it, and Xcode passes the build setting of that name to script phases but
not to the compiler, so without it every compile quietly skips ccache. Xcode's own build
caching, which also covers Swift, hasn't been tried. The cache is empty until the first
push to `main` after it was added, so that release's own PR compiles everything.

**Install a downloaded build on a Mac.** From the run's Artifacts section, download the
artifact ending in `-arm64` and unzip it, or, if Chrome blocks it, get it with
`gh run download <run> --pattern '*-arm64'`, which unzips it for you. Then unzip the
`.zip` inside to get the `.app`. It runs on an Apple Silicon Mac; for an Intel Mac, see below. Open the Simulator
(Xcode > Open Developer Tool > Simulator) and drag the `.app` onto the simulated
iPhone, or run:

```sh
xcrun simctl install booted /path/to/the.app
xcrun simctl launch booted org.nyccsda.app
```

**On an Intel Mac.** The workflow builds only for Apple Silicon, which most Macs in use
have; Apple sold its last Intel Mac in 2023. The Intel build was dropped in 1.2.1:
it took 25–49 minutes and only served the Simulator on an Intel Mac. On an Intel Mac,
build the app yourself with `npm run build:ios:simulator` (**On a Mac**, above), which
builds for the Mac's own processor. To build it in the workflow again:

1. Add a job to `.github/workflows/ios-key-screens.yml` modelled on `capture`'s compiling
   runner, without its matrix, sharing, or key-screen steps, that runs on
   `macos-26-intel` and builds with `ARCH: x86_64`. It should zip the app and take the
   first screenshot, name them `…-x86_64`, and upload them as an artifact ending in
   `-x86_64`, kept 14 days.
2. Update the test in `test/native-build-safety.test.ts` that checks the workflow
   builds for Apple Silicon only.
3. Once that's in `release-candidate`, add the new job's name to the
   **Main protection** ruleset's required checks; see
   [Changing a required check](admin-runbook.md#changing-a-required-check).

#### Downloads under 50 MB

Every download a reviewer opens in Chrome must stay **under 50 MB, with no app inside**.
Chrome looks inside a zip only up to 50 MB (Chromium's `download_file_types.asciipb` sets
`max_file_size_to_analyze` to 52428800 for zip). Past that, Google's servers judge it
without seeing that it holds only pictures, and may call it dangerous. That has happened
twice:

- Before #484, Chrome blocked the one download that held both the screenshots and the
  unsigned Simulator app, about 160 MB. The app became its own download.
- 1.7.0's iPad shots took the joined iPhone and iPad download to 349 MB, and Chrome
  called it dangerous. Through 1.6.x, about 150 MB had passed, by luck rather than by
  rule.

So both joins run `scripts/pack-review-downloads.cjs`. It writes each device's shots as
palette PNGs: the same names and sizes, at about a quarter of the bytes. The app's flat
colours stay exact, and the photos are dithered, which looks the same at a glance. If a
device's shots still pass 45 MB, it splits them, in name order, into parts of about equal
size, each with the run's `ocr.json`, `checks.json`, and `settle-times.json`; a device's
parts unzip into the same folders. Each store's copies are a download of their own,
untouched: the App Store's iPhone copies, its iPad copies, and Google Play's. 1.7.1's
English, Traditional and Simplified Chinese sets took the App Store's iPhone and iPad
copies together to 52.6 MB, so they're apart (#681).
The review comment links every part. On 1.7.0's run the downloads were:

| Download | Shots | Zip |
| --- | --- | --- |
| iPhone, 2 parts | 126 | 23 and 24 MB |
| iPad | 72 | 33 MB |
| App Store copies | 18 | 23 MB |
| Android | 167 | 27 MB |
| Google Play copies | 13 | 7 MB |

The Android tablet's (#695) are two more: its 22 shots came to 8.3 MB and its 15 Google
Play copies to 19.8 MB on their first full run, apart from the phone's 14.0 MB of copies
so neither passes 50 MB as sets are added.

Each workflow uploads at most three parts a device. The join fails if a device would need
a fourth, or a download would pass 50 MB. Then add an upload step for the next part in
`ios-key-screens.yml` or `android-key-screens.yml`, and raise `MAX_PARTS` in
`scripts/pack-review-downloads.cjs` and its test to match; the review comment
(`key-screens-review.yml`) finds every part by its name. Don't put an app, a build, or
anything but screenshots and their results in a download a reviewer opens. Each group's own
download, kept a day, has the original shots, which **Key screens recheck** reads over
the palette copies while they last.

RapidOCR used to read a palette PNG's colour indexes as grey, which failed 24 of 123
Android checks on the copies. `scripts/ocr-screens.py` now gives it those in full colour,
and the copies pass all 123.

#### Key screens

The five runners screenshot the 68 screens listed in `test/screens/screens.json`, 149
iPhone shots in all, so a layout problem on iPhone shows up before release rather than in
TestFlight (#331). Each runner then takes its group's iPad shots; see
[iPad key screens](#ipad-key-screens). Each runner takes one group (`--group <name>`) of related
screens, such as the Bible reader's layout or the library, listed under `groups` in
`screens.json` with what each holds. Each runner checks its shots' text, and
`scripts/merge-key-screens.cjs` joins the groups into one `screens/` folder and makes
the App Store copies. The release PR waits only for the slowest group.

**Adding a key screen.** Give it the `group` for its part of the app, as `groups`
describes. A test fails if any group would take more than 9 minutes to capture on the
iPhone or Android, or 8 on the iPad. The limit is a reminder to prune, not a rule:

1. Prune first: drop variants that repeat what another shot already shows, such as a
   dark or Chinese copy of a screen whose layout doesn't change, and screens no longer
   worth a check.
2. Spend the time saved on what the key screens miss: screens, popups, and states no
   shot covers yet (#456).
3. Then rebalance: move some related screens to a lighter group, or split one,
   and update the `group` list in `ios-key-screens.yml`, which a test keeps in step with
   `screens.json`. GitHub's free plan runs five Mac jobs at once, so keep to five
   groups.
4. If a group is still over after that, raise the limit in `test/screens.test.ts`
   rather than cutting screenshots that earn their place.

`scripts/capture-ios-screens.cjs` takes each shot:

1. It saves the settings the app reads at startup into the app's storage: setup
   finished, the language, theme, and text size for that shot, and the screen to
   open. Nothing on a build runner can tap the Simulator's screen, which rules out
   both first-launch setup and the "Open in …?" prompt iOS shows before
   following a deep link. So the app reads the screen from its storage once at launch
   (`services/ScreenshotRoute.ts`) and forgets it. Only this Simulator build does
   that: its build step sets `EXPO_PUBLIC_KEY_SCREENS=1`, which Expo writes into the
   app, and the store builds never set it, so on a real phone the app never looks for
   a saved screen. A test checks that no other workflow sets it.

   Nothing can tap a popup or dialog open either, so a screen's path can ask for one
   with `popup=`, such as `you?popup=text-size`, the Bible's `popup=verse`, which
   opens the popup for `verseStart` once the chapter loads, or its
   `popup=audio-settings`, once the chapter has audio (#372), or its
   `popup=audio-download-tip`, the same popup as the tip opens it when playback keeps
   stopping to load (#595), or its `popup=book`, the book list (#723), or its
   `popup=chapter`, the chapter list (#456), or its `popup=saved`, the saved
   verses (#750), or the bulletin's `popup=hymn`, the sheet its Hymn of Praise opens
   (#757), or Sabbath School's
   `popup=lesson-download` and `popup=lesson-offline`, the children's lesson popup with
   a fixed download or offline (#529). Only the key-screen
   builds read it (`getScreenshotPopup`), so on a real phone a link with `popup=` opens
   just the screen. Two shots go further and start something real (#551): the Bible's
   `play=1` plays the chapter's audio as a tap on Play would (`isScreenshotPlay`), and
   Sabbath School's `popup=lesson-viewer` downloads the Beginner student lesson and
   opens it, as a tap would. The bulletin's path can ask for a state no tap brings
   about (`getScreenshotState`, #456): `state=load-failed`, a bulletin that couldn't
   load, or `section=program`, the page scrolled to its worship service. So can the
   hymnal page's: `section=hymns`, scrolled past its carousel to its hymns, where the
   header shows the hymnal's name (#797).

   **Made-up data.** These screenshots, the text read from them, and the run's
   downloads are public, so the pages that show members' names or faces show made-up
   data or no faces in a key-screens build (#456):

   - The bulletin's network call returns a made-up answer of the Bulletin API's shape
     (`services/KeyScreensFixtures.ts`),
     which goes through the same checks as a real one. Its names are shortened as the
     public API shortens them, and it holds the worst cases on purpose, such as the
     longest first name and a role with three people, so the text checks can name
     exact lines. The bulletin keeps no stored copy there, so each shot gets the same
     bulletin whichever shot came before it.
   - The Team page shows made-up staff from the same file, and Team and Fellowships
     show the church building's photo in place of faces (Fellowships' in
     `app/(tabs)/home/fellowship.tsx`).

   Expo writes `EXPO_PUBLIC_KEY_SCREENS` into the app when it's built, and the
   made-up data is loaded only behind that condition, written out where it's loaded,
   so Metro leaves it out of store builds. `test/key-screens-fixtures.test.ts` checks
   that, that the made-up bulletin never reaches the network, and that every name in
   it is "Name withheld" or one the API's shortening leaves as it is.
2. It launches the app, waits for the screen to load, and saves
   `screens/ios/<screen>-<variant>.png`. Each shot gets a fresh launch and a 10-second
   wait (9 for the Bible, which measured settles within 6), so a group's 21 to 31 shots
   take about 6 to 10 minutes: 5.6 to 9.7 on [1.8.0's release run](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/actions/runs/42843605635),
   before #456 added 13 shots. While it
   waits, it takes a screenshot every 2 seconds and records in
   `screens/settle-times.json` when each screen stopped changing, so the waits can be
   shortened from measurements (#453). Three Simulators on one runner were tried and
   were slower: the runner's 3 processors couldn't keep up.
3. The status bar is fixed (9:41, full battery and signal), so images differ only when
   the app does. The iOS 26 Simulator draws the Dynamic Island into its screenshots,
   although a real iPhone's screenshots leave it out.

Variants cover dark mode, 150% and 200% app text, the iPhone's own largest text sizes,
and the Chinese and Spanish interfaces. Some screens reproduce bugs fixed before:
Psalm 119's three-digit verse numbers at 200%, a chapter opened at verse 14 so text sits
under the status bar, and the Bible header with two translations and a back arrow.

**Automatic checks.** The run fails, and the step summary says why, if the app isn't
running after launch, if it didn't open the saved screen, if a screenshot is blank or
still shows the launch splash, or if a screen marked `statusBarClear` shows anything
behind the status bar. On the iPhone, it also fails if a screen marked
`lightStatusBarIcons` (Library and the hymnal page, under their carousels) doesn't show
light status bar icons, or one marked `themeStatusBarIcons` (Home) doesn't show the
theme's: dark in the light theme, light in the dark (#733). The colour comes from the
clock: the pixels in its box much brighter or darker than the rest. A clock that doesn't
stand out at all fails too. The iPad and Android skip both. A blank or splash
screenshot is retaken every 2 seconds, up to 10 times, before it counts. So is a
screen still changing at the end of its wait, where more
than 1% of the screenshot differs from the one before it, up to 6 times, until it
stops: on a slow runner, a Bible shot was once taken before it scrolled to its verse.
Home's countdown changes far less than that, so it doesn't hold up a shot. A shot whose
launch goes wrong (the app not running, the saved screen not opened, or still blank or
on the splash after its retakes) is launched once more, as when a busy runner once left
Home on the splash for 41 seconds. The step summary lists each such shot, and the run
shows it as a warning, so a launch problem that keeps coming back is noticed; failing
twice fails the run.

**Audio and Quick Look.** Bible audio plays only on Android in the other checks
([Android audio test on release PRs](#android-audio-test-on-release-prs)), so two
iPhone-only shots check it there, on the app the run already builds (#551): Bible
audio in the `worship-and-you` group, and the lesson, with Sabbath School, in `library`.
The two shots take about 50 seconds with their launches. In the first trial
the audio started a second after its 6-second wait, and the lesson took 22 seconds
from launch to the shot.

- `bible-audio-playing` starts Psalm 23's Mandarin recording with `play=1`. A second
  screenshot, `bible-audio-playing-default-later.png`, is taken 10 seconds after the
  first (`later`), and the elapsed time left of the timeline must have moved on by at
  least 5 seconds (`mustAdvance`, a text check).
- `sabbath-school-lesson-viewer` must show the lesson open in Quick Look, the iPhone's
  own PDF viewer. If the week's lesson has no PDF yet, the app opens its website in the
  browser instead; the run then warns that Quick Look wasn't checked, and passes.

For both, the key-screens build also saves what happened into its storage
(`recordForScreenshot` in `services/ScreenshotRoute.ts`): the player's status, with
the addresses it streams from, or how the lesson opened. The capture reads it back
(`scripts/key-screen-records.cjs`, named by the screen's `record`) and fails the shot
if the audio didn't play or Quick Look didn't open, after launching it once more, as
for a stuck launch: on 1.7.0's runs the iPad Simulator's audio stayed buffering at 0:00
on half of them, with the network fine, while the iPhone played it every time. Both need the network, so when one
fails, the runner asks those addresses itself, since the Simulator shares its network,
and the failure ends either "The network was the cause, not the app: this runner
couldn't reach them either", or that the runner reached them, so the app is at fault.
The lock screen's 10- and 30-second skips can't be pressed in the Simulator; a unit
test (`test/bible-audio-service.test.ts`) checks the app passes those intervals, and the
TestFlight check covers the rest.

**Text checks.** `scripts/check-screens.cjs` then reads each screenshot's text with
[RapidOCR](https://github.com/RapidAI/RapidOCR) (`scripts/ocr-screens.py`) and checks what
every screen must show:

- the tab labels, in the shot's language, in the tab bar;
- on Bible screens, the verse button's whole label in the chapter controls, so a
  cut-off "V" fails. Its short label, "Vs." ("Vers." in Spanish), which the app shows
  when the controls are tight, as on Android's largest font, passes too;
- a screen's `mustShowLines`, regular expressions some line must start with, so a verse
  number split across two lines fails, and its `mustNotShowLines`, which no line may
  match. A `mustShowLines` rule can also be `{ "line": …, "minLeft": 0.5 }`, for a
  line that must start at least that far across, such as Psalm 9's right-aligned
  "Selah", or `{ "line": …, "above": … }`, for one that must start higher than the
  first line another pattern matches, such as the verse popup's footnote above its
  Greek (#745), or `{ "line": …, "maxTop": 0.4 }`, for one that must start no farther
  down than that, such as the centred audio settings popup's title. `variantRules` adds any of these for one variant. The Bible header opened from Home uses
  them: its translation button must show both full names at 100%, and on the iPhone at
  150% and 200% too, while the Android phone's narrower screen may drop them there;
- no system prompt ("Open in"), setup screen ("Get Started"), or unfilled value
  ("undefined", "NaN").

Each label counts only where it belongs, so "Read Verse" on Home isn't the verse button.
A missing label gets a second read of its strip, enlarged and with its contrast
stretched. One-character labels, such as 您 and 節, aren't required: the reader can miss
a lone Chinese character, and it can't be cut short anyway. A screen without the tab bar,
such as the Bible while reading, sets `"tabs": false`. A popup's shot (`popup=` in its
path) skips the tab labels and the verse button, which the popup covers or dims, and
relies on its own `mustShowLines` and `mustNotShowLines`, and so does the Bible's search
results page (`search=`), which covers them. The text it read is saved as
`ocr.json` beside the screenshots, and the results as `checks.json`.

The first real runs showed what this catches. Every screen covered by iOS's "Open in"
prompt failed, and so did one screenshot the app hadn't drawn yet, which the blank check
then missed. To try a rule change without waiting for a full run, start **Key screens
recheck** (`key-screens-recheck.yml`) by hand on your branch, with **platform** `ios`
and **screens_from_run** set to an earlier run's ID: it downloads that run's screenshots
and only checks them, the iPhone's, the iPad's, and the iPhone Duo's, on Linux. It's a
workflow of its own, started only by hand, so it never shows as a skipped check on pull
requests.

Until #432 the iPhone's and iPad's shots were read by Apple's Vision framework. It fails on
every image on GitHub's `xcode-27` runners (macOS 27), whichever way it's called, except in
its fast mode, which can't read Chinese. RapidOCR already read Android's, so it now reads
every device's, by the same rules. Those Macs' own Python is newer than its engine
supports, so the workflow sets up Python 3.13 first. It often drops the space between
two words (`5.1of 14.2 MB`), so a space in a rule also matches none.

The tests use text Vision read from real screenshots
(`test/screens/ocr-samples.json`), unedited. It includes Vision's mistakes on text
that's fine on screen, such as "ANDKPW MUKKA" for the "ANDREW MURRAY" printed small on
the *Humility* cover image, and "eternal life4." for a verse with footnote 4. The
checks look only for particular labels in particular places, so text like that can't
pass or fail them, and a test makes sure of it.

**Human review.** Other layout problems, such as a cut-off label, need a person. On the
release pull request into `main`, the iOS preview posts a notice when the pull request
opens or gets a push (on the 1.8.0 and 1.9.0 release pull requests, the screenshots
took 46 and 50 minutes, the iOS run being the slower; see
[How long it takes](#ios-key-screens-unsigned-simulator-builds)) and removes the comment with the
earlier, now out-of-date screenshots. When the iOS run (iPhone and iPad) and the Android run for that
commit have both finished, it replaces the notice with a comment linking both
platforms' screenshots, so one review covers both. Its last job, **Screenshots reviewed**, waits
in the `screenshot-review` environment until a **release-approvers** member approves.
Each push needs a new approval, and the job fails if the environment doesn't require
one. [Approving the screenshots](admin-runbook.md#approving-the-screenshots) has the
steps and the setup.

**App Store screenshots.** The Simulator's images are 1320 × 2868. The shots listed under
`appStore` in the screen list are also copied, numbered in upload order, to
`screens/app-store/<language>/`, scaled to 1206 × 2622 and without the transparency the
Simulator's PNGs have: App Store Connect's iPhone slot, **iPhone with Dynamic Island
(medium display)**, takes only 1179 × 2556 or 1206 × 2622, and rejects transparency. They're ready to upload; see
[Store assets](../store-assets/README.md). When to refresh the stores' screenshots is in
step 2 of the runbook's [Uploading to the stores](admin-runbook.md#uploading-to-the-stores).

To add a screen, add an entry to `test/screens/screens.json`: a `name`, its `group`
(see **Adding a key screen**, above), the deep link `path` without the scheme, any Bible
`settings`, the `variants` to take, and any `checks`. Leave out screens that show
members' names or faces, unless a key-screens build makes up the names and hides the
faces, as it does for the bulletin, Team, and Fellowships ([Made-up data](#key-screens),
above). `test/screens.test.ts` allows only those, and Sabbath Worship, which has
neither. A new
setting also needs its storage key in the script's `SETTING_KEYS`, and the test checks
the app still reads that key. A screen whose content changes every day, such as Home
with its verse of the day and countdown, is marked `changesDaily`, for when these images
are compared with known-good copies.

#### iPad key screens

The app runs on iPad as an iPad app (#324), so the release PR's run also screenshots it
on a 13-inch iPad Pro Simulator (`ipad.device` in `screens.json`). The maintainers have
no iPad, so these shots, and a check on a member's iPad through TestFlight before each App
Store release, are how iPad layouts get tested.

- **Which shots.** Each screen's `ipadVariants`, 99 shots: every key screen in landscape,
  where a wide screen changes the most, and in the language its checks read (`landscape`,
  `landscape-zh`, `landscape-zh-cn`, `landscape-es`); the screens a wide screen changes
  most in portrait too (`default`: Home, New Member & Visitor, the Bible, Explore, the
  library and a library grid, Sabbath School, a hymn, You, and the Text size dialog); and
  Home, the Bible, the library, Sabbath School, and Text size at 200% in landscape
  (`landscape-xl`), where the column is widest. The iPad's shots save no text size, unlike
  the iPhone's 100%, so they show the 150% a tablet starts at, as members and the App
  Store listing see it; the Text size dialog's checks confirm it. Each runner's portrait
  shots come first, so the iPad turns once. They're named
  `screens/ipad/<screen>-<variant>.png`.
- **Where they're taken.** On the same five runners as the iPhone's, each taking its
  own group's iPad shots after its iPhone shots, so the iPad adds no job: a sixth Mac job
  once got a Mac before the compiling runner did, and the other five waited 45 minutes.
  Each runner gives the iPad its slow first boot alongside the iPhone's while it waits for
  the app, then shuts the iPad down: left running beside the iPhone, it slowed the
  iPhone's shots 1.5 to 2 times and stalled a launch. After the iPhone's shots, the iPhone
  shuts down and the iPad boots again, in about a minute, for its own.
  The compiling runner boots its iPad only after its iPhone shots: with both booted
  during a compile, its iPhone shots slowed to a minute each, and the app was gone from
  one.
- **Turning the Simulator.** `simctl` can't rotate a Simulator, so the capture uses
  [serve-sim](https://github.com/EvanBacon/serve-sim), an Apache-2.0 tool by an Expo
  developer that drives the Simulator through Apple's private interfaces. It's a
  development dependency pinned to one exact version in `package.json`, with its own
  dependencies in the lockfile, and the capture runs it from `node_modules/.bin`
  (`SERVE_SIM` in `scripts/capture-ios-screens.cjs`). The capture job's checkout keeps no
  GitHub token (`persist-credentials: false`). A new Xcode may need a newer version: if
  the landscape shots come out in portrait, check its releases first.
  serve-sim also folds and opens the [iPhone Duo's](#iphone-duo-key-screens).
- **Text checks.** The same rules as the iPhone's, with the iPad's own places for the tab
  labels and chapter controls, by orientation (`REGIONS_BY_PLATFORM` in
  `scripts/check-screens.cjs`), and its own status bar regions for `statusBarClear`
  (`STATUS_BAR_REGIONS_BY_SCREEN`). A rule written for the iPhone's screen can name its
  `platforms`.
- **Layout checks.** Three more, on the iPad only, for what goes wrong on a wide screen:
  - **The column.** Text between the header and the tab bar stays inside the centred
    content column: 864 points wide at the iPad's 150%, 1,152 at 200%, as
    `constants/Layout.ts` makes it, give or take 1% of the width. Text that spreads across
    the screen fails. The header and the tab bar span the screen, so they're left out, and
    so is a screen marked `wideContent`, such as a lesson in Quick Look.
  - **The edges.** No text below the status bar touches the screen's left or right edge,
    as a page cut off in landscape would.
  - **Popups.** A popup's surface, measured from its colour across the middle of the
    screen, is at most 560 points wide. On iOS, a Paper popup given a percentage width
    filled 90% of the iPad with its text still in the middle, so its text alone can't
    show it; #587's narrator popup did, until `test/layout.test.ts` caught it. The
    screens with `popup=` in their path are measured, and setup, marked `popup`, but not
    one marked `fullScreenPopup`, the saved verses, which fill the screen on purpose
    (#750); its text still has to stay in the column. Light theme only: in dark mode the
    dimmed page is too close to the surface's colour.

  `test/screens.test.ts` checks each against the app's own sizes, and on November 3,
  2026, they passed all 52 of the earlier trial's 13-inch shots. A trial run then broke the
  column and a popup's width on purpose in its build, and both checks failed them.
- **App Store copies.** The shots under `appStoreIpad` are copied, without transparency,
  to `screens/app-store-ipad/en-US/`, `zh-Hant/`, and `zh-Hans/`, one set per App Store
  language, at the 13-inch iPad's 2064 × 2752, portrait or landscape, which App Store
  Connect's **iPad 13-inch display** slot takes.
- **Time.** About 20 seconds a shot, against the iPhone's 14 (`shotCost` adds 5), and 5
  to 7 more to read each shot's text. A test flags a group whose iPad shots would take
  more than 8 minutes, against the iPhone's 9: a reminder to prune, then to rebalance
  the groups, and only then to raise the limit. It was 7 until #456, when
  `worship-and-you` took the bulletin's shots: on
  [1.8.0's release run](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/actions/runs/42843605635) that group's iPhone and iPad shots took 12.5
  minutes, against 18.4 to 20.5 on the others. The busiest group's runner takes about 10
  minutes more than it did without the iPad.
- **What it can't show.** A window beside another app, or one resized by hand, which no
  command can set up in the Simulator. The layouts follow the window's width, not the
  device, so the Android key screens take the screens a wide screen changes most at Split
  View and Slide Over widths instead (see [Android key screens](#android-key-screens)),
  and the unit tests in `test/layout.test.ts` cover the widths in between.

#### iPhone Duo key screens

From April 2027, App Store Connect
[requires iPhone Duo screenshots](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)
of an app built with the iOS 27.1 SDK or later, as this one is (#432). So the release PR's
run takes them, the same way as the iPad's: on the same five runners, each taking its
group's after its iPad shots, and booting the Duo for the first time while it waits for
the app. The app has no layouts of its own for the Duo: folded, it's a phone, and open, a
small tablet.

- **Which shots.** Each screen's `duoVariants`, 16 shots, 15 of them the store sets'. In
  each language, those are Home, the Bible, the library, and You open, and Home folded too
  (`folded`), since Apple's page lists a size for each screen without saying whether one
  is enough. The other is Your first visit, folded, for the checks alone: a page whose
  text starts at the top, beside the clock. Open ones come first, so the Duo folds once.
  They're named `screens/duo/<screen>-<variant>.png`.
- **Folding.** `simctl` can't, so the capture uses serve-sim's `fold`, as it does to turn
  the iPad. A screenshot has to name one of the two screens (`--display`), which the
  capture finds by their sizes. Xcode 27.2's image has two iOS 27.2 runtimes, one of them
  for the Duo alone, so `newestRuntime` picks the newest one that runs the device.
- **Text checks.** The tab labels, the verse button, and each screen's
  `mustNotShowLines`. The Duo's screens are shorter than the ones `mustShowLines` are
  written for, so it takes only the rules whose `platforms` name `duo`.
- **The status bar.** It runs down the right side of the Duo's screens and covers what's
  under it. On the first trial it hid the end of Home's verse, so no text may run under it
  (`checkSideStatusBar`). iOS counts it in the safe area, and `getContentSafeInset` in
  `constants/Layout.ts` keeps Home's verse card clear of it. A page with no banner, whose
  text starts right under the floating header, uses `useContentSafePadding`, as the Bible
  and Your first visit do.
- **App Store copies.** The shots under `appStoreDuo` go, without transparency, to
  `screens/app-store-duo/en-US/`, `zh-Hant/`, and `zh-Hans/`, at 1398 × 2034 folded and
  2853 × 2007 open, which the **iPhone Duo** slot takes. A one-off run makes a newer
  language's set too.
- **What it can't show.** Folding or opening it with the app open: each shot starts the
  app again. On the first trial, folding it on Home left the cards one a row, because
  Yoga keeps a percentage `flexBasis` after the window's width changes. Use a percentage
  `width` in a grid instead.

#### Android key screens

The **Android key screens** workflow (`android-key-screens.yml`) takes the same key
screens on an Android emulator, from the same list and groups (#372). Every job in it
runs on standard Linux runners, so the few Mac runners stay for the iPhone. Like the iOS
preview, it runs on each release pull request into `main`, where its job **Android key
screens join** is a required check, and by hand on any branch. It's separate from the Android
PR preview, which builds the APK for phones. This workflow, too, runs pull request code
only with a read-only token and reads no secret.

- **Build the Android key-screens app** builds the debug-signed preview APK, from the
  same source and settings as the APK the Android preview publishes, but for the
  emulator's x86_64 processor (`npm run build:android:apk:debug:intel`) and with
  `EXPO_PUBLIC_KEY_SCREENS=1`, so it reads the saved screen and `popup=`. The published
  APK and the store builds don't.
- **Android key screens batch 1** (`home`) to **batch 5** (`worship-and-you`), one per group, each boots an emulator the size of
  the phone below while the app builds, on Android 16 (API 36). First it frees disk
  space: an emulator needs about 7.4 GB, and one runner had only 6.4 GB free, so
  `scripts/free-runner-disk.sh` removes preinstalled tools these jobs never use, such as
  .NET, Haskell, and Swift, and logs the free space before and after. The Bible audio
  emulator test does the same. It then installs the
  app and runs `scripts/capture-android-screens.cjs --group <group>`, which saves
  `screens/android/<screen>-<variant>.png`, and then checks their text
  (`check-screens.cjs --platform android`).
- **Android key screens batch 6** (`google-play`) takes only the Google Play
  shots, on an emulator of Play's size (below).
- **Android key screens batch 7** (`split-320`) to **batch 10** (`split-981`) take the
  screens a wide screen changes most (those whose `ipadVariants` include `default`) at
  a tablet's 150%, on emulators the size of an iPad's Slide Over and Split View windows,
  in points at 2x (`android.splitWindows`), which no iOS Simulator can be made to show
  (#324). The layouts follow the window's width, not the device, so these show what the
  iPad's window would. `capture-android-screens.cjs --split <width>` saves
  `screens/android/<screen>-w<width>.png`, and `check-screens.cjs --split <width>` checks
  the tab labels and verse button where the window puts them, no word cut short, the
  content column where the window is wider than it, and the Text size popup's width.
  On the Bible's shots it also checks that no control crosses the Bible card's left or
  right edge, from the card's colors just inside them (#681). The screens'
  `mustShowLines` are written for the phone, so they're left out. A screen's
  `variantRules` for a window, such as `w320`, add rules of its own, such as the book's
  name in the Bible card's pill.
- **Android key screens batch 11** (`tablet`) takes the Android tablet's shots, on an
  emulator of a 10-inch tablet's size (below): the screens that list
  `androidTabletVariants`, upright and then turned. `capture-android-screens.cjs
  --tablet` saves `screens/android-tablet/<screen>-<variant>.png` and the Google Play
  tablet copies, and `check-screens.cjs --platform android-tablet` checks them.
- **Android key screens join** joins the batches into
  `android-key-screens-<pr>-<run>-android-1` (and `-android-2` and so on if the shots need
  more than one), the tablet's `-android-tablet-1`, and the Google Play copies,
  `android-key-screens-<pr>-<run>-google-play` for the phone and `-google-play-tablet`
  for the tablet, each under 50 MB ([Downloads under 50 MB](#downloads-under-50-mb)), and
  fails if any group failed.

One review still covers both platforms. The iOS preview's review comment waits for this
workflow's run on the same commit. It then links every download of both, says whether both
passed, and says how long each run took, from its start until its join job finished. Its
**Screenshots reviewed** approval covers both. If a failed Android group is rerun after
the comment is posted, this workflow's **Refresh the screenshot review comment** job
updates it in place, with the rerun's result and screenshots. Both workflows write the
comment through `key-screens-review.yml`. To recheck an earlier
run's Android screenshots with new rules, start **Key screens recheck** with **platform**
`android` and **screens_from_run**, as for iOS; it runs on Linux. It checks every
group's shots, from the run's joined downloads and, while the run keeps them, each
group's own originals.

**The phone.** The emulator is the size of the best-selling Android phone where most
Adventists live, set under `android.phone` in `screens.json`. Of the church's 24.4
million members at the end of 2025, about 6.0 million were in East-Central Africa, 3.7
million in Inter-America, 2.7 million in South America, and 1.2 million in Southern Asia
([Adventist Atlas](https://adventistatlas.org/)). The best-selling Android phone of Q1
2026 was the Samsung Galaxy A07 4G, with strong demand in the Middle East, Africa, and
Latin America
([Counterpoint](https://counterpointresearch.com/en/insights/iphone-17-global-best-selling-smartphone-in-q1-2026-top-10-take-25-percent-share)),
and Samsung ships about a fifth of Africa's phones, led by the A07 and A17, behind
Transsion's Tecno, Infinix, and itel
([Omdia](https://omdia.tech.informa.com/pr/2026/aug/africa-smartphone-market-expected-to-decline-26percent-in-2026-following-first-contraction-in-three-years)).
Its screen is 6.7 inches, 720 × 1600
([GSMArena](https://m.gsmarena.com/samsung_galaxy_a07-14066.php)), which Samsung shows
at about 384 × 853 dp (300 dpi), the most common Android width
([DeviceAtlas](https://deviceatlas.com/blog/viewport-resolution-diagonal-screen-size-and-dpi-most-popular-smartphones)).
The US's best-selling Androids, the Galaxy A16 and A17
([Counterpoint](https://counterpointresearch.com/en/insights/top-5-smartphone-model-share-8-countries)),
are 384 dp wide too, so the same emulator stands in for this church's own members.
That's narrower than a Pixel's 411 dp, so text has less room. Recheck the sales figures
when choosing a new phone; the shots follow `android.phone`, and a test checks its
numbers.

**Google Play's size.** Google Play takes no phone screenshot taller than 2:1, and the
phone's is 2.22:1. So the Play shots listed under `googlePlay` are taken on a second
emulator, 1080 × 1920 at 420 dpi (`android.googlePlay`), by
`capture-android-screens.cjs --store`.

**The tablet (#695).** On Android, as on the iPad, the app's tablet layout switches on
when the screen's shorter side is at least 600 dp (`TABLET_MIN_SCREEN_SIDE`): the
tablet's larger capsule, the content column, text that starts at 150%, and a screen that
turns. The phone, Play's size, and the split windows don't show it as a member's tablet
does, so batch 11 has an emulator of its own, `android.tablet`: a 10-inch tablet held
upright, 800 dp wide as the Pixel Tablet and other 10-inch tablets at 1280 × 800 dp are,
but 9:16 rather than their 16:10, at 1620 × 2880 and 324 dpi (800 × 1422 dp). Google
Play's tablet and Chromebook screenshots take 9:16 upright or 16:9 turned, each side
1,080 to 7,680 pixels, and the app needs at least four at 1080 × 1920 or more to be
recommended ([preview assets](https://support.google.com/googleplay/android-developer/answer/9866151)).
The app's tablet layout follows the screen's width and its shorter side, not its
height, so one emulator does both jobs: it lays out as a real tablet does, with a little
more of each page in view, and its upright shots are the store copies, checked by the
same rules.

It takes the screens the tablet layout changes most, as on the iPad: Home, the Bible
with its card, Explore, the Library, You, and setup. Each is taken upright in the
languages the Google Play sets need (setup in English only), and then turned to
landscape in English (`user_rotation`, since the app turns on a tablet): 22 shots, about
as long as the busiest group takes. The capture
fails a shot that isn't turned the way its variant asks. The checks are each screen's
rules, with the tab labels and chapter controls where the split windows put them,
measured up from the bottom, and the iPad's layout checks: the content column, which
fills the screen upright and is centred when turned, no text at the screen's edge, and
no control crossing the Bible card's edges. You must show Text size at 150%, the size a
tablet starts at, since the tablet's shots save none. A rule written for
`["ios", "android"]` leaves the tablet out; add `"android-tablet"` where it applies.

**Settings before each shot.** Android keeps the app's storage in a SQLite database,
`databases/RKStorage` in the app's private folder, not in a file the runner can write.
So the capture writes a fresh database with the shot's settings and screen to open, and
copies it in as root, owned by the app and with its folder's SELinux label. That needs
an emulator image that allows `adb root`: `google_apis`, not `google_apis_playstore`.
Just after the install, adb sometimes drops the connection to root ("unable to connect
for root: closed"), so the capture waits for the device and tries again, up to five
times. Nothing in the app changes, so a store build has no way in. The theme, font size
(`font_scale`), and display size (`wm density`) are set on the emulator; the status bar
is fixed with System UI's demo mode (9:41, full battery and Wi-Fi, no notifications),
entered again after each font or display size change, which drops it;
and navigation is by gestures, as on current Pixels.

**Variants.** A variant that changes one platform's own settings is taken only there:
`iosTextSize` on the iPhone, and `fontScale` and `displayScale` on Android.
`android-font-max` is Android's largest font (200%); `xl-android-font-max` and
`es-xl-android-font-max` add the app's 200%, where the tab labels once wrapped (#380),
with the same rules as their iPhone counterparts; and `android-display-large` is
Android's largest display size on this screen, 120% (a larger one would leave the
screen under the 320 dp Android keeps it to). A screen with `"platforms": ["ios"]` or
`["android"]` is taken only there.

**Checks.** The same as the iPhone's: the app is running, it opened the saved screen
(read back from its database), no screenshot is blank or still shows the splash,
`statusBarClear` screens show nothing in the status bar's empty middle, and the text
checks (not the status bar icons' colour, which is the iPhone's), with the tab bar and
chapter controls where the phone's screen puts them (`REGIONS_BY_PLATFORM`). On Android
they also fail on the system's "isn't responding" and "keeps stopping" dialogs.

The text is read from the image, as on the iPhone, so a word cut short or a verse number
split across lines fails the same way on both. RapidOCR's PaddleOCR models
read Chinese, English, and Spanish together (`scripts/ocr-screens.py`, at the version
`scripts/ocr-requirements.txt` pins; it checks each model it downloads against a pinned
SHA-256). Tesseract was tried and missed small Chinese tab labels, "Tú", and white text
on buttons. `uiautomator dump`, which reads the text exactly, can't run on Home: its
countdown keeps the screen from ever going idle, which the dump waits for. It also sees
a label's whole text even when the screen cuts it short. The script turns off RapidOCR's
check for upside-down text, which the app never shows: it turned some short words over,
so the EN badge read as N3.

The phone's screen holds less than the iPhone's, so a few lines fall below the fold
there, such as the Sabbath School age groups. A rule written
`{ "line": …, "platforms": ["ios"] }` applies on those platforms only.

**Google Play screenshots.** The shots listed under `googlePlay` (`en-US`, `zh-TW`,
and `zh-CN`, at most 8 each) are saved, numbered in upload order, to
`screens/google-play/<language>/`, at 1080 × 1920 and without transparency. Their
emulator's screen is that size, so a copy is the shot itself; a shot of another size
fails rather than being stretched. The tablet's, listed under `googlePlayTablet` in the
same languages (4 to 8 each, upright, each ending with You), go the same way to
`screens/google-play-tablet/<language>/` at 1620 × 2880; a turned shot fails there.
A later language's tablet set comes from a [one-off run](#one-off-store-sets), as its
other store sets do, not from routine runs.

**On your own emulator.** With a `google_apis` image (Android Studio's "Google APIs",
not "Google Play") and the phone's screen size and density (the capture refuses any
other size), build with `EXPO_PUBLIC_KEY_SCREENS=1 npm run
build:android:apk:debug:intel`, install it, and run `node
scripts/capture-android-screens.cjs --out <folder> [--group <group>]`, or `--store` on a
1080 × 1920 emulator for the Google Play shots, or `--tablet` on a 1620 × 2880 one at
324 dpi for the tablet's. `ADB` names the
adb to use, such as `adb.exe` from WSL. On a reused `android/` folder, delete
`android/app/build/generated/assets/react/release` first: Gradle doesn't notice a
changed `EXPO_PUBLIC_*` value and keeps the old JavaScript.

#### One-off store sets

A language that comes to the app after English and Chinese, Spanish first, gets its
store screenshots once, by hand, and no shots in the routine runs that every release PR
waits for (#692, #241). Each such language is under `oneOff.languages` in
`test/screens/screens.json`:

- `from`: the store sets it follows, English's (`en-US`).
- `variants`: the variant each of English's becomes, such as `default` to `es` and
  `dark` to `es-dark`.
- `screens`: a screen to swap, such as `bible-dual` (the BSB with the CUV) for
  `bible-spanish-dual` (Reina-Valera 1909 with the BSB, as a Spanish reader first sees
  the Bible). A screen that only one-off sets use goes under `oneOff.screens`, with no
  variants of its own, so routine runs never take it.

So each store list's set for the language is English's, with the same screens in the
same order, ending with You, and a store list added later, such as Google Play's tablet
sets (#695), gets one with no change, only another run. Spanish's sets show Spanish and
English only, no Chinese (user, 2026-11-09): where English's third shot shows Chinese,
the Bible with the Traditional Chinese interface on the App Store and the CUV's Mandarin
and Cantonese audio on Google Play, Spanish's shows the Spanish Bible's audio settings
(`bible-spanish-audio-settings`).

To take a language's sets, start both workflows by hand on a branch whose app code is
what's live in the stores, with **one_off** set to the language's key, such as `es`:

```bash
gh workflow run ios-key-screens.yml --ref <branch> -f one_off=es
gh workflow run android-key-screens.yml --ref <branch> -f one_off=es
```

The workflows pass it to every step as `KEY_SCREENS_ONE_OFF`, which every script that
plans the shots reads (`loadConfig` in `scripts/capture-ios-screens.cjs`). The run then
takes only that language's shots, in place of every routine shot, on the same runners and
groups, the Android tablet's batch included; the split-window batches take none. It
checks their text with their screens' rules, and saves the store copies in the usual
downloads, under `screens/app-store/es/`, `screens/app-store-ipad/es/`,
`screens/app-store-duo/es/`,
`screens/google-play/es/`, and `screens/google-play-tablet/es/`. A pull request has no
inputs, so the release PR's runs don't change.

Then look at every shot yourself: the language's text must show, and nothing that
shouldn't, such as members' names, or a hymnal in that language when the app has none.
Copy the sets into `docs/store-assets/` beside English's, strip their metadata, rebuild
the language's App Store header and Play feature graphic, and upload them; see
[Store assets](../store-assets/README.md). The sets stay as taken until someone runs this
again: a release's run doesn't retake them.

### Android audio test on release PRs

**Android audio e2e** (`android-audio-e2e.yml`) checks Bible audio on a real Android
player, which Jest can't reach. It runs on each release PR into `main`, where its job,
**Bible audio on an Android emulator**, is a required check, and it can be started by
hand on any branch. It skips other PRs and forks, and reads no secrets. On an Ubuntu
runner it builds the debug APK with `npm run build:android:apk:debug:intel` and
`EXPO_PUBLIC_AUDIO_E2E=1`, so the reader logs what it decides, boots an Android 16
(API 36) emulator, and runs `scripts/e2e/android-bible-audio.sh`. The
[admin runbook](admin-runbook.md#bible-audio-emulator-test) describes each scenario, what
to do when it fails, and how to run the script on your own emulator.

### Android announcement notice test

**Android announcement notices** (`android-announcement-notifications.yml`) checks the
Friday announcements notice ([#709](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/709)) on an Android emulator, which Jest can't reach
([#929](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/929)). It runs on each release PR into `main`, and it can be started by hand on
any branch. It skips other PRs and forks, and reads no secrets. On an Ubuntu
runner it builds the key-screens debug APK (`EXPO_PUBLIC_KEY_SCREENS=1`, so the bulletin
is the made-up one), boots an Android 16 (API 36) `google_apis` emulator, and runs
`scripts/e2e/android-announcement-notifications.cjs`. The
[admin runbook](admin-runbook.md#announcement-notice-emulator-test) describes each case
and what to do when it fails.

iOS has no such run. The release PR's **iOS key screens** build instead checks that the
app's `Info.plist` still permits the background task the notice's check uses
(`BGTaskSchedulerPermittedIdentifiers` and the `processing` background mode, which the
`expo-background-task` plugin in `app.json` adds), and
`test/announcement-background-task-config.test.ts` keeps the plugin and that step in
place.

## Automatic store uploads

After you approve a release's signed builds, two more jobs upload them to testers
automatically, with no further clicks:

- **Upload to TestFlight**, in **Native iOS build**, uploads the IPA to App Store
  Connect. It appears in TestFlight once Apple finishes processing it, usually within
  half an hour, and an internal group with automatic distribution gets it.
- **Upload to Google Play internal testing**, in **Native Android build**, signs in
  through the church's [Google Cloud project](../architecture.md#google-cloud-free-only)
  without a key, uploads the AAB, and rolls it out to the internal testing track. Its
  "What's new" text is the
  release PR's title without the `Release/x.y.z:` prefix: `Release/0.40.0: Faster
  bulletin (#300)` becomes "Faster bulletin". A title with nothing after the version
  gives no notes.

Nothing reaches the public automatically. After testing on real devices, a maintainer
submits the iOS build for review from App Store Connect's **Distribution** page, and
promotes the Android release to production in Play Console. **Promoting copies the
testers' "What's new" text,** so rewrite it for the public before rolling out.
TestFlight builds have no "What to Test" text; add one in App Store Connect if
testers need it.

### How the credentials are kept apart

- The store credentials live in their own `store-upload` Environment. The build jobs,
  which hold the signing keys, never see them. Google Play needs no stored key at all:
  GitHub vouches for the upload job, and Google returns a token that expires within an
  hour (see [Setting up the Google Play service account](#setting-up-the-google-play-service-account)).
- The upload jobs never see the signing keys. They download the finished file and
  upload it without running any npm packages: iOS uses Apple's `altool`, and Android
  uses `scripts/upload-google-play.cjs`, which needs only Node's built-ins. So a
  compromised dependency in a build job can't reach the store credentials.
- Both run only for `main` in the church's repository, and skip with a notice until
  their secrets are set.

Why a separate environment instead of `production`:

- **`production` is shared.** The signed builds, the Apps Script deploy, the QR code
  upload, and the test APK upload to Drive all use it, and it accepts runs from
  `release-candidate` as well as `main`. Any job that names an environment can read every
  secret in it.
  In `store-upload`, only the two upload jobs can reach the store credentials.
- **One approval instead of two.** `production` requires a reviewer for every job.
  The upload jobs start after the builds finish, so in `production` each release would
  ask for a second approval. `store-upload` has no reviewer, so approving the builds
  is the only click, and the uploads reach only testers.
- **Separate control.** Uploads can be paused, for example by adding a reviewer or
  removing a secret, without touching signing or the other deploys.

### One-time setup

1. **The environment:** Settings → Environments → **New environment** → `store-upload`.
   Under **Deployment branches and tags**, allow only `main`. It doesn't need required
   reviewers: approving the signed builds already gates the uploads, which reach only
   testers.
2. **App Store Connect:**
   1. The Account Holder requests API access under **Users and Access → Integrations
      → App Store Connect API**. Its terms limit the API to a team's own internal
      development and testing, which uploading the church's builds to TestFlight is.
   2. Generate a **Team key** with the **Developer** role, the smallest role that can
      upload builds. Download its `.p8` file right away (Apple allows it only once),
      and keep it with the other signing files.
   3. Add these secrets to `store-upload`:
      - `APP_STORE_CONNECT_API_KEY_ID`: the key's ID.
      - `APP_STORE_CONNECT_API_ISSUER_ID`: the issuer ID shown above the list of keys.
      - `APP_STORE_CONNECT_API_PRIVATE_KEY`: the whole `.p8` file, including its
        `BEGIN` and `END` lines.
   4. Create an internal testing group, so each new build reaches its testers: App
      Store Connect → **Apps** → the app → **TestFlight** → **Internal Testing** in
      the sidebar → **+**. Name it, such as `Church testers`, tick **Enable automatic
      distribution**, and click **Create**. Then add testers under **Testers → +**. Only
      users on the App Store Connect team can be internal testers (up to 100); invite
      anyone else under **Users and Access** first. Each tester gets an email and
      installs the build with Apple's **TestFlight** app on their iPhone.
3. **Google Play:** Play accepts uploads through its API only after the app's first
   upload is made by hand in Play Console. After that, follow
   [Setting up the Google Play service account](#setting-up-the-google-play-service-account).

### Setting up the Google Play service account

Google's upload API accepts only a *service account*: a robot Google account kept in a
Google Cloud project. GitHub signs in as it **without any key**: it vouches that the
job runs in the church's repository, in the `store-upload` environment on `main`, and
Google returns a token that expires within an hour. This is called *Workload Identity
Federation*. There's nothing to store, leak, or renew, and it's a one-time setup;
every release after that signs in on its own. **It costs nothing and needs no billing
account.**

Why not a key file: the church's Google organization blocks service account keys with
Google's *Secure by Default* policy, `iam.managed.disableServiceAccountKeyCreation`. A
super admin could turn it off for this project, but a key file never expires and can
leak, so the church kept the policy on and uses keyless sign-in instead. The
[Google Play upload sign-in diagram](../architecture.md#google-play-upload-sign-in)
shows each step.
[Service limits and costs](service-limits-and-costs.md#google-cloud-play-upload-service-account)
records why, and the rules that keep it free.

**Create the project**

1. Open [console.cloud.google.com](https://console.cloud.google.com) and sign in with
   a church (`nyccsda.org`) admin account. On a first visit, choose the country, accept
   the terms, and continue.
   - If Google offers a **free trial**, or asks you to **activate** an account with a
     card, dismiss it. That creates a billing account, which this project must never
     have.
   - If the console says your account can't use Google Cloud, a Workspace admin turns
     it on under **Admin console → Apps → Additional Google services → Google Cloud**.
2. Click the project picker at the top of the page (it says **Select a project**),
   then **New project**.
3. Name it `sda-church-app-play`. If that ID is taken, Google suggests one with
   numbers added, which is fine. If **Location** offers `nyccsda.org`, choose it; if it
   offers only **No organization**, leave that, since the project works the same
   either way. It shouldn't ask for a billing account. Click **Create**.
4. When it's ready, choose it in the project picker. Every step below happens inside
   it.
5. So the project doesn't depend on one person, open **IAM & Admin → IAM → Grant
   access** and add the other administrators' church accounts with the **Owner**
   role.

**Turn on the APIs**

6. Menu (☰) → **APIs & Services → Library**. Search for each of these, open it, and
   click **Enable**. None of them asks for billing; if one does, stop.
   - **Google Play Android Developer API**
   - **IAM Service Account Credentials API**
   - **Security Token Service API**
   - **Identity and Access Management (IAM) API**
   - **Cloud Resource Manager API**

**Create the service account**

7. Menu → **IAM & Admin → Service Accounts → Create service account**. Name it
   `play-upload` and click **Create and continue**. Skip the two optional steps
   (**Continue**, then **Done**); it needs no Google Cloud roles. Don't create a key
   for it: the upload doesn't need one, and the organization blocks it. Trying shows
   *"An Organization Policy that blocks service accounts key creation has been
   enforced on your organization"*, which is expected.
8. Copy the account's email address, which looks like
   `play-upload@sda-church-app-play.iam.gserviceaccount.com`.

**Let GitHub sign in as it, without a key**

9. Find the repository's numeric ID: open
   `https://api.github.com/repos/New-York-Chinese-Seventh-day-Adventist/sda-church-app`
   in a browser and note the `"id"` near the top. Google recommends the number
   because, unlike a name, no other repository can ever take it over. It only goes
   into Google Cloud; don't commit it.
10. Menu → **IAM & Admin → Workload Identity Federation → Create pool** (or **Get
    started**).
    - **Name:** `GitHub`. **Pool ID:** `github`. Continue.
    - **Add a provider to pool:** choose **OpenID Connect (OIDC)**. **Provider name**
      and **Provider ID:** `sda-church-app`. **Issuer (URL):**
      `https://token.actions.githubusercontent.com`. **Audiences:** leave **Default
      audience**. Continue.
    - **Configure provider attributes:** set `google.subject` to `assertion.sub`, then
      **Add mapping** for `attribute.repository_id` = `assertion.repository_id`. The
      mapping copies the repository ID out of GitHub's token so that step 11 can match
      on it.
    - **Attribute conditions → Add condition**, with the repository ID from step 9 in
      place of `REPO_ID`:

      ```text
      assertion.repository_id == 'REPO_ID' && assertion.environment == 'store-upload' && assertion.ref == 'refs/heads/main'
      ```

      This is the lock: Google accepts only jobs in this repository's `store-upload`
      environment, on `main`.
    - Click **Save**.
11. On the pool's page, click **Grant access → Grant access using service account
    impersonation**. Choose `play-upload`. Under **Select principals**, choose **Only
    identities matching the filter**, attribute `repository_id`, and the repository ID
    as the value. Click **Save**, and close the **Configure your application** window
    that follows; you don't need its file. This gives identities from this repository
    the **Workload Identity User** role (`roles/iam.workloadIdentityUser`) on
    `play-upload`: permission to get tokens as it, and nothing else.
    - To check, open the pool's **Connected service accounts** tab. It should list
      `play-upload`; expand it to see `attribute.repository_id="<the ID>"`. Ignore
      the **Download** buttons there; nothing needs those files.
    - If Google refuses because an organization policy limits who can be granted
      access, a super admin allows this project's workload identity pool in that
      policy.
12. Copy the provider's name. Open the `sda-church-app` provider: its **Default
    audience** looks like
    `https://iam.googleapis.com/projects/123456789/locations/global/workloadIdentityPools/github/providers/sda-church-app`.
    Copy it as it is; the upload drops the `https://iam.googleapis.com/` part.

**Let it upload in Play Console**

13. In Play Console, **Users and permissions** is on the developer account's page,
    not in the app's menu: click **← All apps** at the top left, then **Users and
    permissions → Invite new users**. Paste the email address from step 8. On the
    **App permissions** tab, **Add app**, choose the church app, and tick only
    **Release apps to testing tracks**. That's the permission's name; the app doesn't
    need any testing tracks yet. Click **Invite user**; a service account doesn't
    need to accept.
14. New permissions can take up to a day to reach the API. If the first automatic
    upload fails with a permission error, rerun it later.

**Give GitHub the two settings**

15. Settings → Environments → `store-upload` → **Add environment secret**, twice:
    - `GOOGLE_PLAY_WORKLOAD_IDENTITY_PROVIDER`: the provider name from step 12.
    - `GOOGLE_PLAY_SERVICE_ACCOUNT`: the email address from step 8.

    Neither is a key. They're secrets only so that the logs of this public repository
    don't show the project number.

**Check the setup**

Everything below should be true before the first automatic upload:

- [ ] Google Cloud → **Billing**: the project has no billing account, and no free trial
      was started.
- [ ] **APIs & Services → Enabled APIs & services** lists the five APIs from step 6.
      Google also turns on others, such as BigQuery and Cloud Storage, for every new
      project. Without a billing account they can't cost anything, so leave them.
- [ ] **IAM & Admin → IAM** lists every IT administrator as **Owner**.
- [ ] **Workload Identity Federation → github**: the `sda-church-app` provider shows a
      green status, and **Connected service accounts** lists `play-upload`.
- [ ] Play Console → **Users and permissions** lists `play-upload@…` as **Active**,
      with **Release apps to testing tracks** on the app.
- [ ] GitHub → Settings → Environments → `store-upload`: deployment branches allow only
      `main`, and the secrets are the three `APP_STORE_CONNECT_API_*` values plus
      `GOOGLE_PLAY_WORKLOAD_IDENTITY_PROVIDER` and `GOOGLE_PLAY_SERVICE_ACCOUNT`.
- [ ] The app's first release has been published by hand to internal testing; see
      [Signing and the first upload](app-store-setup.md#signing-and-the-first-upload).

### Reading the result

| The job reports | What it means | What to do |
| --- | --- | --- |
| Uploaded | The build is on its way to testers | Test it |
| A notice that the upload was skipped | The secrets aren't set | Add them to `store-upload` |
| Already on TestFlight, or Google Play already has it | A rerun of the same release; the store has this build number | Nothing |
| Uploaded as a draft | Play accepts only drafts until the app's first release is rolled out | Roll it out in Play Console → **Test and release → Internal testing** |
| Changes need to be sent for review by hand | Play requires that for this app right now | Play Console → **Publishing overview** → send the changes for review |
| Keyless sign-in failed at Google's token exchange | Google refused GitHub's identity token: the provider's condition, the repository ID, or the provider name in `GOOGLE_PLAY_WORKLOAD_IDENTITY_PROVIDER` doesn't match | Check steps 9, 10, 12, and 15 of [the service account setup](#setting-up-the-google-play-service-account) |
| Keyless sign-in failed at the service account token | Google accepted GitHub but won't let it act as `play-upload`: the pool isn't connected to the service account, or the IAM Service Account Credentials API is off | Check steps 6 and 11; the pool's **Connected service accounts** tab should list `play-upload` |
| "The caller does not have permission" from Google Play | The service account isn't in Play Console yet, or the permission hasn't reached the API | Check step 13, and rerun after a day |
| Failed | The log has the store's message, often a revoked key or a missing permission | Fix the cause and rerun the job, or upload by hand |

### When Apple rejects a build after uploading

A successful **Upload to TestFlight** job means Apple received the build, not that it
passed. Apple then processes it, usually within 30 minutes. If processing finds a
problem, the build never appears in TestFlight, and Apple emails the Account Holder,
`technology@nyccsda.org`, with the subject "The uploaded build … has one or more
issues" and an `ITMS-` code for each problem.

- **ITMS-90683, missing purpose string:** some code in the app references a protected
  API, such as the photo library, even if the app never calls it. Usually it's a
  library. Find it by searching the dependencies' native code, for example
  `grep -rlE "PHPhotoLibrary|UIImagePickerController" node_modules/<package>/ios`.
  If the app doesn't use the library, remove it. If it does, add the key the email
  names to `expo.ios.infoPlist` in `app.json`, with a sentence that honestly says why.
  (0.40.0 hit this with `react-native-share`, which the app didn't use.)

A rejected build still uses up its build number, so the fix ships as a new version, such
as a patch release; see [Version numbers](version-numbers.md).

### Uploading by hand

If an upload job can't run, download the `.ipa` from the release's GitHub Release (or
the run's artifacts, kept 90 days) and upload it with Apple's Transporter app, or
download the `.aab` from the GitHub Release and upload it in Play Console → **Test and
release → Internal testing → Create new release**. Upload the AAB, not the APK.

## Versions and maintenance

`package.json` / `app.json` retain the shared user-facing release version managed by
`npm run sync-version`. Change it explicitly for each release, with
`npm run sync-version -- --version x.y.z` in a pull request into `release-candidate`
once the release's contents are settled. CI doesn't change it:
**Release - PR Version Sync** only checks that the version files match the release
PR's title, and fails if they don't. Both stores'
build numbers are computed from it; see [Version numbers](version-numbers.md).

Keep generated `ios/` and `android/` projects out of Git and express native
configuration through Expo config/plugins. SDK upgrades require checking
Node/Java/Xcode/Android tooling and revalidating physical-device behavior. The app
explicitly pins Android compile API 37, target API 36, and build tools 37.0.0 through
`expo-build-properties`. This split is intentional: Expo SDK 58 and React Native 0.88
compile against API 37 by default, while
Google Play has required new apps and updates to target API 36 since August 31, 2026.
Android's compile SDK and target SDK are separate;
compiling against API 37 does not opt the app into API 37 runtime behavior. The
workflows install the versioned `platforms;android-37.0` package, matching the current
runner image, plus build tools and NDK. Revisit these pins with each Expo SDK upgrade
and when Google Play's target API requirement changes.

Android release builds run R8, which Expo's template turns on to shrink and obfuscate
the code. Since #428 it also removes unused resources
(`enableShrinkResourcesInReleaseBuilds` in `expo-build-properties`, which needs
`enableMinifyInReleaseBuilds` set too). The shrinker can't see images and fonts the
JavaScript loads by name, so Expo's bundler lists them in a `keep.xml` file and the
shrinker keeps everything on that list. If an image is missing only from a release
build, check that it's listed in `android/app/build/generated/res/react/release/raw/keep.xml`.

Android's media notification needs a patch to expo-audio 58 (#804). expo-audio wraps
the player it gives the media session in `MetadataInjectingPlayer`, which passes on only
two of the player's events, so the session never heard that the next chapter started,
that a seek moved the position, or that playback resumed. The notification's progress
bar and play button are drawn from what the session last heard.
`scripts/patch-expo-audio.cjs` adds the missing calls to expo-audio's Kotlin source in
`node_modules`. Expo 58 links a prebuilt copy of each module by default, which the patch
can't reach, so `package.json` has Android build expo-audio from source
(`expo.autolinking.android.buildFromSource`).
`scripts/build-android-native.mjs` runs the patch before every Android build,
and stops if it no longer fits the installed expo-audio. `test/expo-audio-patch.test.ts`
fails when an expo-audio or Media3 update needs the patch checked again. Delete the
patch once expo-audio passes every call on itself. A build started another way, such as
`npx expo run:android`, needs `node scripts/patch-expo-audio.cjs` first.

Phones stay in portrait on both platforms. On the iPhone, `"orientation": "portrait"` in
`app.json` does it. The iPad turns every way (#324): its own
`UISupportedInterfaceOrientations~ipad` key in `app.json` lists all four orientations,
which App Store Connect requires of an iPad app that can share the screen with another
app, and iPadOS 26 lets every iPad app's window be resized. On Android, `plugins/withAndroidPhonePortrait.js` removes the
manifest's orientation lock and asks for portrait at run time only when the screen's
smallest width is under 600dp, so tablets and unfolded foldables turn freely. Android 16
ignores orientation locks on screens 600dp or wider for apps that target API 36, and Play
Console flags apps that set one (#426).

The Android home screen widget for the verse of the day (#235) is built with
`expo-widgets`. `plugins/withAndroidVerseWidget.js` runs only the Android half of its
config plugin, because the full plugin also adds an iOS widget extension and app group,
which would need their own signing. `package.json` keeps `expo-widgets` and `@expo/ui` out
of iOS autolinking, so the iPhone app doesn't change. The plugin also has Android redraw
the widget every hour, translates its name in the widget list, and makes the widget's
receiver the one in `modules/verse-widget`, a local Expo module for Android only:

- **Light and dark mode.** The layout takes the app's colors (`constants/ThemeColors.ts`,
  which `constants/Themes.ts` uses too) in the phone's current mode, and Android doesn't
  redraw a widget when the phone switches modes. So the receiver draws the layout in both
  modes and pairs each light-mode color with the dark-mode color in the same place, and
  Android 12 and later switch between them on their own.
- **The verse.** `expo-widgets` has no font family, line spacing, or line fitting, so the
  receiver lays the verse out itself, as YouVersion's widget looks: the phone's serif font,
  lines 1.5 times the type size apart, and only the whole lines that fit the widget's size.
  It measures the text as Android's widget text draws it and makes each line a one-line
  text. The verse is the last thing in the widget, with no translation name under it, so
  it gets all the room below the reference. A verse that runs on stops at the end of a
  whole line, with no "…". On a widget too small for a line, the verse gives way. Running
  `adb shell setprop log.tag.VerseWidget DEBUG` logs each fit.
- **Redraws.** `expo-widgets`' own redraw (`updateSnapshot` or `reload`) wouldn't go through
  the receiver, so the app never calls it. It stores the week of verses as the widget's
  initial props, which doesn't draw, and then asks the module to redraw the widget.
- **Taps.** `expo-widgets` sends a tap on one of the widget's buttons to the receiver,
  which opens the verse in the app or the phone's share sheet, or flips that widget
  between light and dark. Each tap flips the widget's colors. When the new look matches
  the phone's mode, the widget goes back to following the phone. The receiver keeps
  each widget's choice in the `verse_widget_theme` shared preferences, by widget ID.

Gradle runs Metro twice more for the widget (`generateExpoWidgetsBundle` and
`generateExpoWidgetsLayoutRegistry`). The second builds the layout the widget shows
before the app first runs, from `features/verse-of-the-day/VerseOfTheDayWidget.tsx`, with
only relative imports: `@/` paths and packages are empty there. Gradle doesn't watch the
layout's files for it. So after changing them, delete
`node_modules/expo-widgets/android/build/generated/expo-widgets` before building in a
reused `android/` project; CI builds from scratch.
When updating `expo-widgets`, check that its Android plugin files are still in
`plugin/build/android/` (`test/verse-of-the-day-widget.test.ts` runs them on an empty
project), that the app still builds, and then try the widget on an emulator: add it
from the home screen's widget list before and after opening the app, tap it and its share
button, change the app's language, and switch the phone between light and dark mode.

Before release, run `npx expo install --check`, `npm run doctor`, and `npm run check`.
Then build and test signed binaries on physical iPhone and Android devices, with the
[device checks before release](admin-runbook.md#device-checks-before-release) in the
admin runbook. On Android, the [Android audio test](#android-audio-test-on-release-prs)
covers failover, screen-off chapter changes, and connection loss on an emulator, but not
a physical phone. Successful JavaScript exports alone do not prove native compilation,
signing, playback or store acceptance. OTA updates are not configured by this setup;
website deployments do not update installed native apps.

Local builds are manageable for a maintainer comfortable installing SDK tools.
GitHub’s macOS runner lets you build iOS without
owning a Mac; update the runner/Xcode selection when GitHub retires that version. Both paths still need signing/account maintenance and
periodic store-required SDK updates.

### Play Console recommendations

Play Console's recommendations for a release name code by its R8-obfuscated names, such
as `d61.j`. Each app bundle carries its own R8 map, and the names change with every
build, so use the bundle of the release Play is reporting on. Download its `app.aab`
from that version's GitHub release, then:

```sh
unzip -p app.aab BUNDLE-METADATA/com.android.tools.build.obfuscation/proguard.map > proguard.map
grep -n ' -> d61:$' proguard.map
```

R8 merges classes, so the class on that line may not be the code Play means. Read the
indented lines under it that end in `-> j`: each names the original method.

The recommendations for 1.0.0 traced to:

| Recommendation | What it was | Outcome |
| --- | --- | --- |
| Deprecated edge-to-edge APIs | React Native and Google's Material Components, not the app's code | Waits for those libraries to drop the calls (#425) |
| Orientation restrictions on large screens | `"orientation": "portrait"` in `app.json` | Portrait lock moved to run time, phones only (#426) |
| Bitmap image optimization | Fresco (React Native's image loader), Media3 audio streaming, Kotlin, and expo-audio's lock-screen artwork, which the app doesn't use | Nothing to change (#427). Lock-screen artwork, if added, should be a small image: expo-audio decodes it at full size |
| R8 resource shrinking | Not turned on | Turned on (#428) |

## Decision record

Why the builds and their credentials are set up this way.

### Decision rationale and risk register

| Decision | Reason | Remaining risk / control |
| --- | --- | --- |
| Build Android with prebuild + Gradle | Removes Expo authentication and EAS credential custody from Android while using the public repository's free standard Linux runner | Expo template, Gradle, Java, SDK, and NDK updates still need periodic validation |
| Keep native directories ignored | Expo Continuous Native Generation makes `app.json` and config plugins the source of truth and avoids hand-edited generated files | A clean prebuild can overwrite manual native edits; keep native behavior in config/plugins |
| Store Android signing values in the protected GitHub Environment | Google retains the final Play app-signing key; CI needs only the upload key and four narrowly scoped values, while GitHub provides reviewer approval and branch controls | Repository-level copies weaken environment scoping; keep the four values only in `production`, require approval, restrict trusted refs, use least privilege, and review Actions |
| Do not rotate the Android key annually | Upload keys do not expire annually; keeping the same key preserves the Play update path | Maintain encrypted backups; use Play's upload-key reset process after loss or compromise |
| Build iOS with prebuild + Xcode | Removes Expo authentication and EAS credential custody from iOS while using trusted-branch or manual macOS workflows | Apple certificate/profile renewal and Xcode/runner updates still need periodic validation |
| Upload automatically to testing only | Testers get every release without anyone moving files by hand, while the public release stays a manual step in each console | Store credentials are in a separate `store-upload` environment and job that runs no npm packages; the first Play upload was made by hand, as Play requires |
| Do not build signed binaries before `main` | Production signing material is reserved for the post-merge `main` build. | Pull-request previews stay unsigned: an ARM debug APK and iOS Simulator builds. Fork PRs get no native builds |

This is why the migration is not just “put the JKS in a GitHub secret.” The
keystore must be the key Google expects, the version code must be monotonic, the
workflow must restore and delete the secret safely, and the resulting AAB must
be tested as an update. These controls matter more than the build command itself.

#### Why the final credential boundary is a GitHub Environment

The final design is a protected GitHub `production` Environment, not a general
repository-secret group. Environment secrets are limited to jobs that name that
Environment and are made available only after its protection rules—especially
required-reviewer approval—have passed. Repository secrets are available to all
workflows in the repository and are read earlier in the workflow lifecycle. See
GitHub's [secrets reference](https://docs.github.com/en/actions/reference/security/secrets)
and [deployment-environment guidance](https://docs.github.com/en/actions/concepts/workflows-and-actions/deployment-environments).

### Credential-custody decision

The credential boundary for the church-owned project is GitHub Actions. No signing or
submission credential is stored with a build vendor, and neither workflow uses EAS CLI,
Expo authentication, or an EAS Cloud builder:

| Credential | Custodian | CI location |
| --- | --- | --- |
| Android upload keystore | Church / Google Play account | Protected `production` Environment secret |
| Google Play upload sign-in (service account, no key) | Church Google Cloud project / Google Play account | `store-upload` Environment: only the provider and service account names, no key |
| Apple distribution certificate (`.p12`) | Church Apple Developer account | Protected `production` Environment secret |
| Apple App Store provisioning profile | Church Apple Developer account | Protected `production` Environment secret |
| App Store Connect API key (`.p8`) | Church App Store Connect account | `store-upload` Environment secret |

The Android keystore above is the **upload key**, not Google's Play app-signing key.
With Play App Signing, Google protects the final signing key and the CI pipeline only
needs the upload key. The App Store Connect `.p8` key is for uploading builds to
TestFlight; it is separate from the Apple distribution certificate and provisioning
profile. Google Play needs no stored key: the upload job signs in without one (see
[Setting up the Google Play service account](#setting-up-the-google-play-service-account)).
The secret names for each credential are under
[GitHub-hosted signing and submission credentials](#github-hosted-signing-and-submission-credentials).

## Research basis

This plan is based on the following primary documentation and the constraints of
this repository:

- [Expo local builds](https://docs.expo.dev/build-reference/local-builds/):
  `eas build --local` runs the compiler on the invoking machine, but still
  authenticates with Expo and can retrieve EAS-managed credentials. This is why
  it avoids EAS Cloud build capacity but does not meet a zero-token requirement.
- [Expo local credentials](https://docs.expo.dev/app-signing/local-credentials/):
  local credentials can be restored from CI secrets and kept out of source
  control. Android direct-native builds go one step further and let Gradle read
  temporary environment-provided signing values without creating
  `credentials.json` at all.
- [Expo Continuous Native Generation](https://docs.expo.dev/workflow/continuous-native-generation/)
  and [config plugins](https://docs.expo.dev/config-plugins/introduction/):
  generated native directories can be recreated, so the signing behavior is
  implemented in `plugins/withAndroidLocalSigning.js` rather than an ignored
  hand edit to `android/app/build.gradle`.
- [Expo app credentials](https://docs.expo.dev/app-signing/app-credentials/)
  and [Google Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756?hl=en):
  Google protects the Play app-signing key while the developer controls an
  upload key. The upload key must remain stable for updates, can be reset by
  Google after compromise, and does not have an annual expiration requirement.
- [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions)
  and [standard runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners):
  standard GitHub-hosted runners are currently free for public repositories,
  including standard macOS runners. This supports using GitHub-hosted native
  compilation for this public open-source project, but is a current policy, not
  a guaranteed five-year promise; runner availability, concurrency, and fair-use
  limits still apply.
- [GitHub secret security](https://docs.github.com/en/actions/reference/security/secrets)
  and [secure use](https://docs.github.com/en/actions/reference/security/secure-use):
  secrets are encrypted and are not passed to fork pull requests, but workflow
  code that is allowed to read them can exfiltrate them. This justifies the
  protected Environment, reviewer approval, trusted-branch restrictions, fork
  guard, and reviewed third-party Actions in the workflow.
- [GitHub Actions general availability](https://github.blog/changelog/2019-11-11-github-actions-is-generally-available/):
  the public-repository free standard-runner policy has been part of the Actions
  product since its 2019 general availability. Its history supports treating
  the choice as established infrastructure, while the workflow's direct Gradle
  and Xcode commands keep the project portable if pricing or policy changes.
- [Expo SDK upgrade guidance](https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/):
  SDK upgrades remain incremental maintenance. CNG reduces native-file drift,
  but every Expo/React Native, Java, Android SDK/NDK, Xcode, or runner-image
  change still requires a validation build and physical-device checks.

The conclusion is deliberately narrower than “GitHub is safe forever”: GitHub
is currently the lowest-footprint place for this church to hold the Android
upload key, and the direct build is easy to move because it uses standard
Gradle commands. The operational controls and the direct-native design are what
make that choice defensible.

References: [local EAS builds](https://docs.expo.dev/build-reference/local-builds/),
[CI setup](https://docs.expo.dev/build/building-on-ci/),
[version management](https://docs.expo.dev/build-reference/app-versions/),
[store submission](https://docs.expo.dev/deploy/submit-to-app-stores/).
