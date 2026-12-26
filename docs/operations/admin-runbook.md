# Admin runbook

Step-by-step instructions for the tasks a maintainer does by hand, mostly in the
GitHub and Google web interfaces. Each section says where to click, who can do it,
and what to check afterwards. Deeper background lives in the linked operations docs;
this page is the checklist.

Add a section here whenever a new manual workflow or admin-only web task appears.
If a task is later automated, keep its section and describe what the automation now
does and what still needs a person.

## Contents

- [Who can do what](#who-can-do-what)
- [Branch rules](#branch-rules)
- [Approving a production deployment](#approving-a-production-deployment)
- [Shipping a release to `main`](#shipping-a-release-to-main)
- [Bulletin QR codes](#bulletin-qr-codes)
- [Deploying the bulletin Apps Script](#deploying-the-bulletin-apps-script)
- [The app website (`app.nyccsda.org`)](#the-app-website-appnyccsdaorg)
- [The Cloudflare account and domain](#the-cloudflare-account-and-domain)
- [Yearly checkup](#yearly-checkup)
- [Google Workspace backups](#google-workspace-backups)
- [Native app binaries](#native-app-binaries)
- [Android preview APKs](#android-preview-apks)
- [iOS key screens builds](#ios-key-screens-builds)
- [Dependabot pull requests](#dependabot-pull-requests)
- [External dependency monitor alerts](#external-dependency-monitor-alerts)
- [Status page alerts](#status-page-alerts)
- [Store toolchain monitor alerts](#store-toolchain-monitor-alerts)
- [Expo doctor monitor alerts](#expo-doctor-monitor-alerts)
- [Apple signing reminders](#apple-signing-reminders)
- [Due-date reminders](#due-date-reminders)
- [Maintenance releases](#maintenance-releases)
- [Issue priorities](#issue-priorities)
- [Updating pastors and elders](#updating-pastors-and-elders)
- [Bible audio emulator test](#bible-audio-emulator-test)
- [Announcement notice emulator test](#announcement-notice-emulator-test)
- [Credentials that need attention](#credentials-that-need-attention)
- [Actions event policy for `pull_request_target`](#actions-event-policy-for-pull_request_target)

## Who can do what

| Role | Who | Can |
| --- | --- | --- |
| Repository admin | Organization and repository admins | Run manual workflows, create the `release-candidate` branch, merge to `main` (the ruleset lets admins merge without a second approval) |
| `release-approvers` team | Members of the GitHub team | Approve jobs that use the `production` Environment |
| Contributor | Anyone with a fork | Open pull requests into `release-candidate` |

The `production` Environment holds the Google login (`CLASPRC_JSON`) and the Apple and
Android signing credentials; the store upload settings are in the separate `store-upload`
environment (see [Approving a production deployment](#approving-a-production-deployment)).
It accepts runs from `main` and `release-candidate`. Each run waits for a
`release-approvers` member to approve it, and only church IT admins approve.
Admins can also bypass that approval. To require approval even from admins, turn off
**Allow administrators to bypass configured protection rules** under **Settings →
Environments → production**.

### Getting notified only when action is needed

Each kind of item that needs a person reaches a maintainer as follows:

| Needs action | How it reaches you |
| --- | --- |
| A pull request to review | Watch the repository with **Watch → Custom → Pull requests** (and **Issues** for new issues). With **No additional events**, that emails each new PR or issue but not its comments or pushes. |
| A production deploy to approve | The `production` Environment waits for a `release-approvers` member. |
| An Apple renewal reminder | The **Apple Signing Monitor** issue is assigned to the usernames in `APPLE_SIGNING_ALERT_ASSIGNEES`, falling back to `MONITOR_ALERT_ASSIGNEES`. |
| A monitor alert (external dependencies, store toolchain, Expo doctor) | The alert issue is assigned to the usernames in the `MONITOR_ALERT_ASSIGNEES` Actions variable (comma-separated) under **Settings → Secrets and variables → Actions → Variables**. If it is empty, the alert @mentions whoever triggered the run. The three monitors share this handling in `scripts/monitor-alert-issue.cjs`, covered by `test/monitor-alert-issue.test.ts`. |
| A status page outage | The issue opens in the `sda-church-app-status` repository, never this one. Watch that repository with **Watch → Custom → Issues**; see [Status page alerts](#status-page-alerts). |
| A yearly checkup, Workspace backup, or bulletin changeover issue | The issue is assigned to the `MONITOR_ALERT_ASSIGNEES` users (or, if that is empty, @mentions whoever triggered the run). A yearly checkup or Workspace backup issue's `Due:` line brings the due-date reminders below; a changeover issue has no `Due:` line, so it gets none. |
| An issue coming due | [Due-date reminders](#due-date-reminders) comment on an issue with a `Due:` line 30 and 7 days before the date and once it's overdue, @mentioning the same `MONITOR_ALERT_ASSIGNEES` users (or, if that is empty, whoever triggered the run). |

The monitors can't read `release-approvers` membership or reliably @mention the
team: they run with the built-in Actions token, which has no organization
permissions. That's why alerts use `MONITOR_ALERT_ASSIGNEES` instead. When the team's
members change, update the variable to match. An assignee must have access to the
repository, directly or through a team.

To also send these emails to `technology@nyccsda.org`, one admin adds that address
to their GitHub account (**Settings → Emails**; the group forwards the verification
email) and, under **Settings → Notifications → Custom routing**, sends this
organization's notifications to it. An address can belong to only one GitHub account.

With that in place, a maintainer can keep email for **Watching** and **Participating,
@mentions and custom**, and choose **No additional events** under **Customize email
updates**. Email then arrives for new PRs and issues in watched repositories, deploy
approvals, assignments, and @mentions, but not for comments, pushes, or reviews.

## Branch rules

The rules are rulesets under **Settings → Rules → Rulesets**. Update this section
whenever you change them.

| Ruleset | Applies to | Enforces | Can bypass |
| --- | --- | --- | --- |
| **Deletion Protection** | `main`, `gh-pages` | No deleting the branch and no force-pushes | Nobody |
| **Main protection** | `main` | No deleting or force-pushing, linear history, and changes only through a pull request that meets the review rules below; the checks marked for `main` must pass | Organization admins, through a pull request |
| **PR approval** | `main`, `release-candidate`, and the retired `release/*` | Changes only through a pull request that meets the review rules below, with every review thread resolved; the checks marked for both must pass | Organization and repository admins, through a pull request |

Review rules for both pull-request rulesets:
- One approval is required.
- A new push dismisses earlier approvals, and the last push must be approved by someone
  other than the person who pushed it.
- Only squash merges are allowed.
- Required checks must pass on a branch that is up to date with its target.

### Required checks

| Check | Comes from | Required on |
| --- | --- | --- |
| `Jest unit tests` | `pr-tests.yml` | `main` and `release-candidate` |
| `verify-bulletin-api` | `bulletin-integration.yml` | `main` |
| `validate-pr` | `release-validation.yml` | `main` and `release-candidate` |
| `require-linked-issue` | `pr-linked-issue.yml` | `main` and `release-candidate` |
| `enforce-version` | `pr-check.yml` | `main` |
| `sync` | `release-validation.yml` | `main` |
| `ensure_pr_to_main_from_release_branch` | `main-release-source-gate.yml` | `main` |
| `CodeQL`, `Analyze (actions)`, `Analyze (javascript-typescript)` | GitHub code scanning default setup (no workflow file) | `main` |
| `Build Android debug APK (ARM)` | `android-preview-apk.yml` | `main` |
| `Bible audio on an Android emulator` | `android-audio-e2e.yml` | `main` |
| `iOS key screens join`, which joins the `iOS key screens batch <n>` jobs and fails if any of them failed, so they need no entries of their own and a new group needs no ruleset change. Before #372 it was named `Build iOS Simulator app (Apple Silicon Mac)` | `ios-key-screens.yml` | `main` |
| `Android key screens join`, which joins the `Android key screens batch <n>` jobs and fails if the build or any of them failed | `android-key-screens.yml` | `main` |
| `Screenshots reviewed` | `ios-key-screens.yml`: waits until someone in **release-approvers** approves the screenshots in the `screenshot-review` environment; see [Approving the screenshots](#approving-the-screenshots) | `main` |

A skipped check counts as passed; for example, `sync` usually shows as skipped.

The slow checks (`verify-bulletin-api`, the Android and iOS builds, and the Bible audio
test) run once per release, on the release pull request into `main`. Feature pull
requests into `release-candidate` run only the quick checks. Any other pull request into
`main`, such as a Dependabot security update, skips the slow checks, because the source
gate stops it from merging there anyway.

### Changing a required check

- **Add a check only after its workflow is on the branch it guards.** Otherwise pull
  requests wait for a check that never runs. For a check required on `main`, the
  workflow must first be in `release-candidate`, because that branch is the head of the
  release PR.
- **A check's name is its job's `name`,** or the job ID when there is no name. A matrix
  job's name includes the matrix values it names, such as `iOS key screens batch 2`.
- **Renaming or removing a job needs a matching ruleset change** in the same release;
  otherwise merges block on the old name.
- **`main-release-source-gate.yml` runs from `main`'s copy of the workflow**, because it
  uses `pull_request_target`. A release PR reports the job name `main` has, so after
  renaming that job, keep the old name required until the release with the rename
  reaches `main`, then swap it. Workflows triggered by `pull_request`, such as
  `ios-key-screens.yml` and `android-preview-apk.yml`, report the names in
  `release-candidate` right away.

## Approving a production deployment

Any job that needs credentials pauses with the status **Waiting**.

1. Open the run from **Actions**, or from the notification email.
2. Select **Review deployments**, tick **production**, and select **Approve and
   deploy**.
3. Check what triggered the run and from which branch before approving. Reject a run
   you didn't expect.

The jobs that upload to TestFlight and Google Play internal testing use the separate
`store-upload` environment, which needs no approval, so they run as soon as the builds
you approved finish. Why it's separate is in
[How the credentials are kept apart](native-builds.md#how-the-credentials-are-kept-apart).

### Approving the screenshots

The release pull request's **Screenshots reviewed** check waits the same way, in the
`screenshot-review` environment. When the iOS preview's comment shows the screenshots:

1. Download them from the comment and look through `screens/ios/` (iPhone),
   `screens/ipad/`, `screens/android/`, and `screens/android-tablet/` for what the
   comment lists.
2. Open the run from the comment, select **Review deployments**, tick
   **screenshot-review**, and approve. Reject it if something looks wrong, and say what
   in a comment.

A new push needs a new approval.

**One-time setup** (done once by an admin, under **Settings → Environments → New
environment**):

- **Name:** `screenshot-review`.
- **Required reviewers:** the **release-approvers** team, the same as `production`.
- **Deployment branches and tags:** no restriction. GitHub checks a pull request's run
  against its merge ref (`refs/pull/…/merge`), not `release-candidate`, and the
  environment holds no secrets; the job itself runs only on release pull requests into
  `main`.

If the environment is missing or has no required reviewers, the check fails and says
so, rather than passing unreviewed.

## Shipping a release to `main`

The full process is in [Contributing](../CONTRIBUTING.md#releasing-code-maintainers-only).
The admin-only steps are:

1. **Check that `release-candidate` exists.** **Release - After Merge** creates it from
   `main` after each release merges. If it's missing, create it: **Code → branch menu →
   View all branches → New branch**, named `release-candidate`, from `main`. Then change
   the base of any open feature pull request into `main` back to it, and reopen any pull
   request from a fork that GitHub closed when it deleted the branch.
2. **Merge feature pull requests** into it.
3. **Set the version** once the contents are settled: pick a patch, minor, or major
   version for what the release contains, higher than `main`'s, and merge a pull request
   into `release-candidate` that runs `npm run sync-version -- --version x.y.z`. The store
   build numbers are computed from it; see [Version numbers](version-numbers.md).
4. **Open the release pull request** from `release-candidate` into `main`, titled
   `Release/x.y.z: …` with that version; CI checks the version files match the
   title. Write the part after the colon for testers: it becomes the "What's new" text in Google Play
   internal testing. Copy the `Closes #…` lines from the included feature pull requests
   into its description.
5. **Merge it** once its checks and review pass. **iOS key screens** takes about 45
   to 50 minutes (46 and 50 on the [1.8.0](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/actions/runs/42843605635) and
   [1.9.0](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/actions/runs/45462956251) release pull requests), and **Screenshots reviewed** waits until a
   `release-approvers` member [approves the screenshots](#approving-the-screenshots).
   GitHub then deletes `release-candidate`, moves any open feature pull requests
   into it to `main`, and closes those from forks. **Release - After Merge** creates it
   again from `main`, moves those pull requests back to it, reopens the ones from forks,
   and comments on the release pull request with links to the runs below that wait for
   approval. The comment names any pull request it couldn't move or reopen; change that
   one's base to `release-candidate`, or reopen it, by hand.

What runs after the merge to `main`:

| Workflow | Automatic? | What you do |
| --- | --- | --- |
| Deploy Website and Tag | Yes | Nothing. It tags `vx.y.z` and publishes [the app website](#the-app-website-appnyccsdaorg). |
| Release - After Merge | Yes | Nothing, unless its comment on the release pull request says `release-candidate` couldn't be created or a pull request couldn't be moved back to it or reopened. It reopens the pull requests from forks that GitHub closed when it deleted `release-candidate`, and tells their authors how to rebase. Its links open the two native builds and the Apps Script deploy below. |
| Native Android build | Waits for `production` approval | Approve it to build the signed AAB and APK, upload the AAB to Google Play internal testing, and publish a GitHub Release. See [Native app binaries](#native-app-binaries). |
| Native iOS build | Waits for `production` approval | Approve it to build the signed IPA and upload it to TestFlight. |
| Deploy Bulletin Apps Script | Waits for `production` approval | Approve it when nobody is making a bulletin, then check the live bulletin. Reject it to skip this deploy. See [Deploying the bulletin Apps Script](#deploying-the-bulletin-apps-script). |
| Generate physical bulletin QR codes | Only when the release changes `scripts/bulletin-qr-codes.json`, `scripts/generate-qr.mjs`, or the workflow; its upload waits for `production` approval | Approve the upload, then check its log. See [Bulletin QR codes](#bulletin-qr-codes). |
| iOS compile cache | Yes | Nothing. It saves the compiled native code that **iOS key screens** reuses; see [Compile cache](native-builds.md#ios-key-screens-unsigned-simulator-builds). |

Workflows that run from `main`'s copy (the release source gate, the pending-release
label, and the upload step of the QR workflow) keep their old behavior until the
release that changes them is merged.
A failure on a release pull request caused by a bug the release itself fixes is
expected.

## Bulletin QR codes

**Workflow:** Actions → **Generate physical bulletin QR codes**
(`.github/workflows/generate-physical-bulletin-qr.yml`).

The QR codes and where they point are listed in
[`scripts/bulletin-qr-codes.json`](../../scripts/bulletin-qr-codes.json):

| File | Destination |
| --- | --- |
| `mobile_app_qr_code_368x368.jpg` | `https://app.nyccsda.org/download`, which sends phones to their app store |

The bulletin prints no code for gifts by bank transfer or card: people make them in
the app's **Tithe & Offering** page (#833). The old
`queens_adventist_giving_qr_code_368x368.jpg` and
`brooklyn_adventist_giving_qr_code_368x368.jpg` in the QR code folder, and an
`ADVENTIST_GIVING_QR_IMAGE_FILE_ID` Script Property if one is set, are no longer read
and can be deleted.

The app code uses the church's own `app.nyccsda.org` address, never the GitHub Pages
address it redirects to, so printed codes keep working if the website moves.

The app shows the same download code itself, under **You → Share the App** (#555). Its
image, `assets/images/app-download-qr.jpg`, ships with the app. If the download address
ever changes, update `APP_DOWNLOAD_URL` in `constants/ExternalLinks.ts` and regenerate
the image with `node scripts/generate-qr.mjs --url <address> --output
assets/images/app-download-qr.jpg`; `test/share-app-qr.test.ts` fails until both match.

**To change a destination,** edit that file in a pull request. The workflow runs by
itself when a change to the file, to `scripts/generate-qr.mjs`, or to the workflow
reaches `main`, so a changed URL can't be forgotten. It also runs from **Run
workflow** at any time. Either way it overwrites the QR images the printed bulletin
uses, and nothing reaches Drive until someone approves:

1. For a manual run, select **Run workflow** and choose **`main`** under *Use
   workflow from*. Only a run from `main` uploads; a run from any other branch,
   such as `release-candidate`, still generates the images to check in its
   artifact and skips the upload.
2. Approve the `production` deployment when the upload job starts. Leaving it
   unapproved is safe: the run expires without changing Drive.
3. Open the **Upload QR codes to Google Drive** log and check:
   - `Google Drive scopes: …`. The login currently has `drive.file` (change only
     files it created) and `drive.metadata.readonly` (see all files). If the upload
     fails with `403 … has not granted the app … write access to the file`, the file
     was uploaded by hand. Rename that file in Drive (for example, add
     `_manual_backup` before `.jpg`) and run the workflow again. The workflow then
     creates the file and can replace it on later runs. Moving the old file to the
     trash works too: the upload workflow and the bulletin script both skip trashed
     files. Don't leave two untrashed files with the same name in the QR code
     folder, because the bulletin script uses the first one it finds. See
     [Credentials](#credentials-that-need-attention).
   - `Replaced …` or `Uploaded …` for each file in the table. **Replaced** keeps the
     existing Drive file, its ID, and its sharing link.
4. The next printed bulletin you generate picks the images up from the QR code
   folder by name.

**Where the QR codes live.** The workflow uploads to one folder in a restricted shared
drive (its ID is `GOOGLE_DRIVE_FOLDER_ID` in the workflow, and the bulletin script
searches the same folder). Admins manage that drive; everyone who only makes bulletins
is a viewer, which is enough to print the codes but not to change them. The Google
login in `CLASPRC_JSON` needs at least Contributor access to that drive to upload. A
Zelle code made by hand goes in the same folder.

The images are also saved as the run's **bulletin-qr-codes** artifact for 90 days.

**What the upload script may write.** `scripts/upload-google-drive.mjs` only uploads
`.apk`, `.aab`, and `.ipa` files and these QR codes:

- `brooklyn_zelle_qr_code_368x368.jpg`
- `queens_zelle_qr_code_368x368.jpg`
- `mobile_app_qr_code_368x368.jpg`

It refuses every other name, so bulletin files such as the logo, artwork, and the
Sabbath Encouragement PDF can't be overwritten. To upload a new file, add its exact
name to the allowlist in a reviewed pull request.

Which slots print, and why the mobile app code waited for launch (#323), is in
[Footer QR codes](bulletin-automation.md#footer-qr-codes). The Zelle codes are made by hand.

## Deploying the bulletin Apps Script

**Workflow:** **Deploy Bulletin Apps Script**
(`.github/workflows/apps-script-deploy.yml`). Every merge into `main` starts it, and
it waits for `production` approval, like the native builds. It can also be run by
hand from `main`.

**Every approved run changes production.** There is one Apps Script project and one
web-app deployment, and there is no test copy. Approving pushes the merged commit's
code to the project and points the live deployment at it. The spreadsheet's **Printed Bulletin**
menu and the app's bulletin use the new code at once. The workflow runs only for
`main`: started from any other branch, it skips, so it is not a way to try a change
out.

After a release merges into `main`:

1. Approve the run's `production` deployment when nobody is making a bulletin, so
   the menu doesn't change under them, and after any sheet change the release
   needs, such as a new tab (see the [Change checklist](bulletin-automation.md#change-checklist)).
   A release that didn't change the bulletin code
   starts a run too; approving it republishes the current code. Rejecting a run
   skips that deploy. Don't leave a run waiting: later deploys queue behind it
   until it's approved or rejected, and GitHub cancels it after 30 days.
2. Follow the checks in
   [Deployment and verification](bulletin-automation.md#deployment-and-verification):
   reload the spreadsheet, generate a test bulletin for each changed layout, and check
   the Doc and the public `/exec` response.

To redeploy between releases, select **Run workflow**, choose **`main`** under *Use
workflow from*, optionally enter a description, and approve it. The description is
shown in the Apps Script version history; a merge's deploy uses the release pull
request's title.

The workflow updates the existing web app deployment, so the URL the mobile app uses
doesn't change. Never create a new deployment just to publish code.

The workflow installs `clasp` from its own lockfile in `tools/apps-script/`, without
install scripts, because the job holds the deploy login. Dependabot proposes its
updates in their own pull requests.

### Apps Script edited outside git

The bulletin's code lives in the staff project, which only the technology group edits.
The bulletin spreadsheet's own script holds only the menus, which call the staff
project ([The staff project and the sheet's own script](bulletin-automation.md#the-staff-project-and-the-sheets-own-script-784)).
Google lets everyone who can edit the spreadsheet open **Extensions → Apps Script**
and change that script, and has no setting that keeps a spreadsheet editor out of it.
That's an accepted trade-off, since the bound script is what gives the sheet its
menu. So:

- **Keep the editor list short.** Give edit access to the spreadsheet only to the
  people trusted with the bulletin itself, who plan the roster and make bulletins;
  everyone else gets view or comment access. Check the list in **Share** at each [yearly checkup](#yearly-checkup) and
  when someone leaves a role.
- **Change code only through a pull request.** A hand edit in the Apps Script editor
  lasts only until the next deploy, which replaces the whole project with `main`.
- **Read the deploy's warning.** Before it pushes, the deploy compares every live file
  in both projects with the last release and with this one. A file that matches neither, or one that
  `main` doesn't have, appears as an **Apps Script edited outside git** warning in the
  run's summary. The deploy still goes ahead, which puts `main`'s code back. A warning
  also appears when an earlier deploy was rejected, since the live code is then
  older than the last release.
- **Redeploy if the menus behave strangely.** Run **Deploy Bulletin Apps Script** by
  hand from `main` and approve it
  ([Deploying the bulletin Apps Script](#deploying-the-bulletin-apps-script)). It
  writes `main`'s code back to both projects.
- **Tell the people who make bulletins:** if a bulletin menu asks for Google
  permissions they didn't expect, stop and tell IT. The **Create Word Doc…** dialog
  says so at its foot too. Google asks each person the first
  time they use the script, and again only after an update starts using a new service
  ([Google's guide](https://developers.google.com/apps-script/guides/services/authorization)).

If you get the warning and nobody on the technology team made the change:

1. In the Apps Script editor, open **Project history** to see which version changed
   and when, and **Triggers** to check that every trigger belongs to a bulletin
   admin and calls a function that's in `main`. Delete any other trigger.
2. Remove edit access from anyone on the spreadsheet who no longer needs it, and ask
   the person whose account made the change whether it was them. If it wasn't, they
   should change their Google password and sign out of other sessions.
3. Approve the deploy if it's still waiting; it restores `main`'s code.

## The app website (`app.nyccsda.org`)

**Treat the website as production.** The App Store and Google Play listings link to its
privacy policy and support pages, and printed QR codes point at its download page. If
one of them breaks, a store can reject an update or delist the app, and printed QR codes
stop working.

| Address | File in the repository | Used by |
| --- | --- | --- |
| `https://app.nyccsda.org/privacy-policy.html` | `public/privacy-policy.html` | Both store listings |
| `https://app.nyccsda.org/legal.html` | `public/legal.html` | The app's **Legal Disclaimer** row |
| `https://app.nyccsda.org/support.html` | `public/support.html` | The App Store's Support URL |
| `https://app.nyccsda.org/download` | `public/download.html` | QR codes and download links (#237) |
| `https://app.nyccsda.org/library/sabbath_encouragement.pdf` | `public/library/sabbath_encouragement.pdf` | The app's Library |
| `https://app.nyccsda.org/library/sabbath_encouragement_english.pdf` | `public/library/sabbath_encouragement_english.pdf` | The app's Sabbath Encouragement reading page |
| `https://app.nyccsda.org/` | The browser build of the app | Testing and demos; not an officially supported product |

**How it's published:** every merge to `main` runs **Deploy Website and Tag**, which
builds the website and pushes it to the `gh-pages` branch. GitHub Pages serves it at
`https://new-york-chinese-seventh-day-adventist.github.io/sda-church-app/`. The
**Deletion Protection** ruleset keeps `gh-pages` from being deleted. Files in `public/`
are copied as they are.

**How the address works:** a Cloudflare redirect rule sends `app.nyccsda.org` to that
GitHub Pages address with a permanent (301) redirect, keeping the path and any query.
So `app.nyccsda.org/download?stay` becomes `…/sda-church-app/download?stay`. Both stores
accept a redirect. One rule comes before it: `app.nyccsda.org/status` goes to the
[status page](status-page.md#the-short-address). Two similar addresses are not the app website:

- `nyccsda.org` is the church's main website, which forwards to adventistchurch.org, so
  `nyccsda.org/sda-church-app/…` and `nyccsda.org/privacy-policy.html` don't work.
- `www.nyccsda.org` forwards there too (checked 2026-11-24).

**Rules:**

- **Keep these pages as static HTML in `public/`,** not as app screens. App screens, such
  as `/you/licenses`, are blank until JavaScript runs, and the stores' checkers may not
  run it.
- **Never rename or remove them.** The store listings and printed QR codes point at
  them. Add new pages beside them instead.
- **Keep them independent of the browser build of the app,** so changing or retiring it
  can't break them.
- **Watch the daily External Dependency Monitor.** It checks the privacy, legal,
  support, and download pages through `app.nyccsda.org` and opens an alert issue if
  one fails; see
  [External dependency monitor alerts](#external-dependency-monitor-alerts).

**Later:** opening the app straight from a link, with Android App Links and iOS Universal
Links, needs `app.nyccsda.org` to serve the site itself instead of redirecting, because
Apple doesn't follow redirects for the file that enables it. That means setting
`app.nyccsda.org` as the GitHub Pages custom domain, pointing a Cloudflare CNAME at
`new-york-chinese-seventh-day-adventist.github.io` in place of the redirect rule, and
changing the web build's base path from `/sda-church-app` to `/`. The
[status page's short address](status-page.md#the-short-address) then needs another home.

## The Cloudflare account and domain

`nyccsda.org` is registered through Cloudflare Registrar, and Cloudflare also runs its
DNS and the `app.nyccsda.org` redirect. The renewal, about $11 a year as of 2026, is the app's only
recurring cost, so the account keeps a card on file. If a renewal fails and the domain
lapses, the privacy policy, support, and download pages above go down with it.

**Make the card safe to leave on file.** It follows the rule for
[every card on file](../architecture.md#payment-methods):

- **Use a credit card, not a debit card,** so a wrong or unauthorized charge can be
  disputed with the bank before any church money leaves the account.
- **Give it a hard limit, about $200–300 for now.** Ask the bank to decline any charge
  over the limit. Not opting in to over-limit charges isn't enough: it only waives
  the fee, and the bank may still approve the charge
  ([Regulation Z §1026.56](https://www.consumerfinance.gov/rules-policy/regulations/1026/56/)). Use a card kept only for
  the church's paid services, such as an employee card or a virtual card number
  with its own limit, so the limit is the card's own. The limit covers ten years of
  the domain at its current price, about $110 today, plus a buffer for subscriptions
  the church may add ([how it's set](../architecture.md#payment-methods)). Don't set
  it just above one year's renewal: a price rise would be declined, and the domain
  could lapse.
- **Turn on the bank's alert for every charge,** so anything other than the yearly
  renewal is noticed right away.
- **Keep the card current and auto-renew on.** Don't remove the card: the domain
  depends on it.
- **Add nothing else that can cost money:** no Workers Paid, R2, or other paid or
  pay-as-you-go product
  ([#261](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/261)).
  Free plans have no overage charges: going over a limit makes requests fail. Nothing
  but the domain and its DNS runs in this account today. A Cloudflare Worker to hold an
  API key was designed and put on hold
  ([#241](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/241));
  if one is ever added, it must stay on Workers Free.

**Keep the account recoverable:**

- **Every administrator is a super administrator,** as on every system, so losing one
  login doesn't lock the church out. The card limit above keeps that safe: even a
  stolen login can't charge more than the limit, since the bank declines anything
  over it.
- **Every administrator uses two-factor login** with an authenticator app, passkey, or
  security key, not text messages, and keeps their own backup codes somewhere they'd
  still have if their phone died.
- **Use a church address for the account's email,** not a personal one, so renewal
  notices and Cloudflare's policy emails reach whoever runs technology next.

**Once a year**, with the [yearly checkup](#yearly-checkup) issue:

- Each administrator logs in, which proves the backups work. Remove anyone who has left.
- The account's billing page lists only the domain registration.
- The card on file hasn't expired, and auto-renew is on.
- The card's hard limit still covers ten years of the domain at this year's price,
  plus a year of every other subscription on the card, with a buffer. If the price
  or the subscriptions changed, re-set it
  ([how it's set](../architecture.md#payment-methods)).
- The Free plan still covers everything in the next section.

### Why only the domain costs money

The card pays for one thing: registering `nyccsda.org`. Cloudflare Registrar charges
only what the registry and ICANN charge it, with no markup
([Cloudflare Registrar](https://www.cloudflare.com/products/registrar/)). That's about
$11 a year for a `.org` as of 2026: the registry raised its price to $11.00 on June 1,
2026 ([Domain Name Wire](https://domainnamewire.com/2026/03/12/org-prices-to-increase-on-june-1/)). Ten years, the longest
Cloudflare renews for ([Renew domains](https://developers.cloudflare.com/registrar/account-options/renew-domains/)), cost
about $110 paid at once. Everything else the church uses runs on Cloudflare's Free plan, which has no usage charges:

- **DNS** for `nyccsda.org`, including the records for the church's Google Workspace
  email and for Google Search Console;
- **the `app.nyccsda.org` redirect** to the app website on GitHub Pages;
- **the HTTPS certificate** for that address, which Cloudflare issues and renews for
  free ([Universal SSL](https://developers.cloudflare.com/ssl/edge-certificates/universal-ssl/));
- **protection from denial-of-service attacks,** unmetered on every plan
  ([DDoS protection](https://developers.cloudflare.com/ddos-protection/)).

**Why Cloudflare gives this away:** free users are worth more to Cloudflare than they
cost. Cloudflare says they:
- expose its network to attacks it learns from;
- try new features first;
- make internet providers more willing to exchange traffic with it for free;
- use capacity that would otherwise sit idle between business peaks.

In 2024 it restated that "our free plan is here to stay"
([Reaffirming our commitment to free](https://blog.cloudflare.com/cloudflares-commitment-to-free/)).

That's a company's promise, not a contract, so the yearly checkup re-reads these pages.
If the Free plan ever stops covering something the church uses, decide before the
change takes effect whether to pay for it or move it elsewhere.

## Yearly checkup

On the first Monday of each January, **Yearly Checkup** (`yearly-checkup.yml`) opens an
issue titled **Yearly checkup, *year***, assigned to the usernames in
`MONITOR_ALERT_ASSIGNEES`. It holds one checklist of everything these docs say to
check once a year, each item linked to the doc that explains it:

- the Cloudflare card, domain renewal, billing, and Free plan;
- the Google Cloud project's lack of a billing account, and that no other service has
  a payment method;
- administrator access and two-factor login on every system, `technology@nyccsda.org`,
  and the alert assignee variables;
- who can edit the bulletin spreadsheet, and so its Apps Script;
- the Faith Comes By Hearing key, kept in the IT Admin shared drive;
- the Apple dates, and Google Play's contact details, D-U-N-S record, and declarations;
- the Workspace nonprofit terms and the Apps Script quotas;
- HelloAO, the app's main Bible source: its terms, and the recordings the app plays
  from it;
- a re-read of the service limits and costs, and of the architecture page;
- the mission video button, which the monitor can't check;
- the status page;
- the scheduled workflows.

Work through it, note anything that changed in a comment, and close it. It's due
February 28: while it's still open, the [due-date reminders](#due-date-reminders)
comment on it around January 29, around February 21, and on March 1. It runs every
Monday in January, but only the first opens an issue; the others find it and stop.
Running it by hand opens this year's issue, due February 28 of this year, only if
there isn't one yet, such as when January's run failed. It can't open next year's
early.

The Apple renewals have their own reminder, 60 days before each date; see
[Apple signing reminders](#apple-signing-reminders). The Workspace backup has its own
issue every three months; see [Google Workspace backups](#google-workspace-backups).
To add a yearly task, add it to
`scripts/yearly-checkup.cjs` and to the
[upkeep calendar](../architecture.md#upkeep-calendar);
`test/yearly-checkup.test.ts` checks that every link in the checklist still works.

## Google Workspace backups

Every three months, a super administrator exports all of the church's Google Workspace
data (every account's email, Drive files, calendars, and the rest) and keeps two copies
off Google, on two separate drives. Google's own copies protect the data from failed
hardware, but not from losing the account itself: suspended by mistake, taken over, or
emptied by someone with access. These copies survive that, and keeping them on two
drives means one failed, lost, or damaged drive doesn't take the backup with it.

On the first Monday of January, April, July, and October, **Workspace Backup Reminder**
(`workspace-backup-reminder.yml`) opens an issue titled **Google Workspace backup,
*month year***, assigned to the usernames in `MONITOR_ALERT_ASSIGNEES`, with the steps
below as a checklist. It's due at the end of the next month, so the
[due-date reminders](#due-date-reminders) follow it up. It runs every Monday in those
months, but only the first opens an issue. To open one for the current month, for
example after a missed quarter, run it by hand from the Actions tab; the next scheduled
one still opens.

**Why every three months:** Google allows a full export at most once every 30 days
([Choose the Workspace data you want to export](https://knowledge.workspace.google.com/admin/migrate/choose-the-workspace-data-you-want-to-export)).
Every three months, losing the account would cost about three months of email and files
(up to five when an export is done near its due date), for four exports a year.

### Starting the export

You need a super administrator account that is at least 30 days old and has 2-Step
Verification on.

1. In the [Google Admin console](https://admin.google.com), go to **Menu → Data → Data
   import & export → Data export**.
2. Click **Set up new export**, name it (the date works), and under **Scope** choose
   **Export all user data for the entire organization**.
3. Click **Start export**. It can't be canceled from the console.

The export is ready no sooner than 48 hours later. It usually takes about 72 hours,
and up to 14 days. Google emails the super administrator who started it when it's done
([Export all your organization's data](https://knowledge.workspace.google.com/admin/migrate/export-all-your-organizations-data)).

### Downloading it

Google deletes the export 60 days after it started, so download it soon after the email
arrives. Downloading it is free and needs no billing account
([why](service-limits-and-costs.md#google-workspace-and-drive)). If a Google Cloud
screen offers a free trial or asks for billing, close it: the download needs neither.

1. **Check that it finished cleanly.** In the **Data export** table, the export must not
   show **Errors**. An export with errors is missing some data. For 20 days after it
   finishes, Google can fetch what's missing into a second archive, which you download
   the same way
   ([Troubleshoot a data export](https://knowledge.workspace.google.com/admin/migrate/troubleshoot-a-data-export)).
2. **Install the [Google Cloud CLI](https://cloud.google.com/sdk/docs/install)**
   (`gcloud`). On Windows, untick **Run 'gcloud init'** on the installer's last screen;
   elsewhere, skip the install page's `gcloud init` step. `gcloud init` and
   `gcloud config set project` give `gcloud` a default project, and it bills downloads
   to that project, so don't run either, and don't add `--billing-project`.
   `gcloud config get project` should print `(unset)`.
3. **Sign in.** In a terminal (on Windows, **Google Cloud SDK Shell** from the Start
   menu), run `gcloud auth login`, and in the browser it opens, choose the super
   administrator's `nyccsda.org` account. Google Cloud must be turned on for that
   account, or the next step can't open the export.
4. **Find the export.** In the **Data export** table, click the export's name, then
   **Actions → View Archive**. Note the bucket's name (the part after `gs://`) and the
   export's folder, named for when it started, such as `20270104T153000Z`.
   `Status Report.html` sits next to the folder.
5. **Make a folder for it** on the first backup drive, named for the export date, such
   as `Backups/Church Google Workspace for Nonprofits/Jan 4 2027 export backup`. Use a
   drive other than the computer's system drive, so the backup outlives it, and not a
   folder that syncs to a cloud account. The October 2026 export was about 19 GB;
   leave room for at least three on each backup drive. The export holds every
   account's email and files, so guard both drives as you would the accounts
   themselves.
6. **Download** the export's folder and its status report into it, with the command
   below on one line. Replace `BUCKET` and `EXPORT_FOLDER`, and replace
   `BACKUP_FOLDER` with the full path of the folder from step 5, written with forward
   slashes, such as `D:/Backups/…/Jan 4 2027 export backup` (from WSL,
   `/mnt/d/Backups/…`).

   ```
   gcloud storage cp --recursive --no-clobber "gs://BUCKET/EXPORT_FOLDER" "gs://BUCKET/Status Report.html" "BACKUP_FOLDER/"
   ```

   `gcloud` checks each file against Google's copy as it saves it. If the download
   stops, run the same command again: `--no-clobber` skips the files already saved.

### Copying it to the second drive

Copy the whole dated folder from step 5 onto the second backup drive, into the same
`Backups/Church Google Workspace for Nonprofits` folder, for example by dragging it
there in File Explorer. Then each export is on two separate drives.

- **The second drive is an external one,** a different physical drive from the first,
  and not the computer's system drive.
- **Keep it unplugged between backups, and stored in another room or building,** so
  one fire, theft, power surge, or ransomware attack can't reach both copies. Plug it in
  only to copy an export and check it.
- **Guard it like the first:** it holds the same email and files.

### Checking the copy

Check both copies, the one on each drive:

- `gcloud storage du --summarize "gs://BUCKET/EXPORT_FOLDER"` prints the export's size
  in bytes. The `EXPORT_FOLDER` inside your backup folder (not the backup folder itself,
  which also holds `Status Report.html`) must be exactly that many bytes. In Windows,
  that's its **Properties → Size**, not **Size on disk**.
- No file in the folder ends in `_.gstmp`. Those are downloads that didn't finish; run
  the download again. Then delete the folder on the second drive and copy it
  again.

Then comment on the issue with the export's date and size, and close it. Keep the older
exports while the drives have room. When one runs low, delete its oldest export, but
keep the two newest on each drive.

## Native app binaries

Background, signing setup, and recovery are in [Native mobile binary builds](native-builds.md).

### Building

- **Automatic:** every merge to `main` starts **Native Android build** and **Native
  iOS build**. Approve both `production` deployments.
- **Manual:** Actions → **Native Android build** → **Run workflow** on `main`. It
  builds the AAB and/or APK selected by the boxes; ticking **AAB** also uploads
  it to Google Play internal testing. Actions → **Native iOS build** → **Run
  workflow** on `main`. Both refuse to sign from any other branch.

There are no build numbers to raise. Both stores' build numbers are computed from the
version (`0.40.0` becomes `40000`); see [Version numbers](version-numbers.md).

### Downloading

| Binary | Where to find it | Kept for |
| --- | --- | --- |
| Android AAB and APK, and iOS IPA, from a merge to `main` | **Releases → vx.y.z**, attached to the GitHub Release | Permanently |
| Android AAB or APK from a manual run | The run's **Artifacts** (`native-android-…`) | 14 days |
| iOS IPA from a manual run | The **Native iOS build** run's **Artifacts** (`native-ios-…`) | 90 days |

Either native workflow can finish first; whichever does creates the release, and the
other adds its files. Neither replaces a file the release already has. The IPA installs
only through TestFlight or the App Store; it's kept there as an archive, for example to
upload by hand with Transporter if **Upload to TestFlight** fails.

### Uploading to the stores

After you approve the signed builds, they upload for testing on their own: the IPA to
TestFlight and the AAB to Google Play internal testing. Nothing reaches the public
until you release it:

1. **Test** the build on an iPhone and an Android phone, installed from TestFlight and
   from the Play Store's internal testing link; see
   [Device checks before release](#device-checks-before-release).
2. **Check the store pages still fit the release:**
   - If it changes what the app does, such as analytics, notifications, a form, or
     location, update the declarations first. Each store's answers doc has a **When to
     revisit** table: [App Store](app-store-connect-answers.md#when-to-revisit) and
     [Google Play](play-console-answers.md#when-to-revisit).
   - If it changes how the app looks, retake the screenshots, and replace the copies in
     [`docs/store-assets/`](../store-assets/README.md). The release PR's run retakes
     English's and Chinese's; Spanish's are one-off, so start a
     [one-off run](native-builds.md#one-off-store-sets) if the change shows in them.
   - If it adds or removes a feature, update the descriptions in
     [Store listings](store-listing.md) first, then paste them into each store.
3. **Apple:** in App Store Connect, select **+** next to **iOS App** and add the new
   version, such as `0.43.0`. It must match the build's version. The previous version's
   description, keywords, screenshots, URLs, and reviewer notes carry over. Paste
   **What's New in This Version** for each language from
   [whats-new.md](../store-assets/whats-new.md), select the build, and **Add for
   Review**. After approval, release it: the version is set to release manually.
4. **Google Play:** Play Console → **Test and release → Internal testing** → promote
   the release to production. Promoting copies the testers' "What's new" text, so
   replace it with the public text in [whats-new.md](../store-assets/whats-new.md)
   first, in each language.
5. **Each January:** update the App Store **Copyright** year on the new version.

The upload jobs, their `store-upload` secrets, what each result means, and how to
upload by hand are in
[Automatic store uploads](native-builds.md#automatic-store-uploads).

### Device checks before release

The automatic checks don't use a real phone. **Android audio e2e** runs on an emulator
(host failover, one chapter change with the screen off, recovery after the connection
drops), **iOS key screens** checks the key screens on a simulated iPhone, iPad, and
iPhone Duo,
and **Android key screens** on Android emulators. So before
releasing a build to the public, check it by hand on one iPhone and one Android phone,
installed from TestFlight and from the Play Store's internal testing link. Copy this
list into a comment on the release pull request, tick it for each phone, and add the
phone's model, its OS version, the app version on the **You** tab, and anything odd.
The locked checks matter most on the iPhone: iOS moves to the next chapter from the
app's own code, while Android uses a native queue.

- [ ] **Locked listening.** Play a chapter in English (BSB), switch to another app,
  lock the phone near the chapter's end, and listen for at least 15 minutes while
  chapters change on their own, with no pauses. The lock screen's title changes with
  each chapter, and play/pause and skipping back and forward work there. Unlock: the reader shows the chapter that's playing. Then let a couple of
  chapters change in Chinese (CUV).
- [ ] **Next and Previous (Android).** In the notification, go back to the first
  chapter you played, and forward from one book into the next. Pressed while paused,
  they leave it paused.
- [ ] **Another audio app.** Start music or a video in another app while Bible audio
  plays, once mid-chapter and once while a chapter is still loading. Bible audio
  pauses and stays paused after you unlock; pressing Play in the Bible stops the other
  app.
- [ ] **Silent mode, battery saver, and headphones.** With silent mode on, and again
  with Low Power Mode (iPhone) or Battery Saver (Android) on, Bible audio still plays
  and changes chapters while locked. Disconnect wired or Bluetooth headphones while it
  plays, and note what happens.
- [ ] **Connection loss.** Turn on airplane mode just before a chapter ends, wait a
  minute, turn it off, and unlock. Audio resumes by itself, and the new chapter's text
  loads without pressing Next or Previous. Try both translations.
- [ ] **Sleep timer.** Try **End of chapter**, **5 minutes**, and **End of book**
  (start at Psalm 149 so it stops after Psalm 150). Each stops at the right point,
  also while locked.
- [ ] **Changes while playing.** Change the chapter, the translation, and
  **Preferred source** under **Audio settings**, and seek within a chapter. Leave the
  Bible tab and come back: it returns to the chapter that's playing.
- [ ] **Downloads while locked, on Wi-Fi only (#611).** On Wi-Fi, start a book in
  You → **Offline Bible Audio** (2 Thessalonians in Mandarin is 1.2 MB; John is
  24.5 MB), lock the phone, and wait a minute. Unlock: it carried on. Start a bigger
  one, such as the Gospels, lock the phone, and turn Wi-Fi off with mobile data on.
  Nothing more may download: on the iPhone, Settings → Cellular shows no new data for
  the app, and the page says "Waiting for Wi-Fi". Turn Wi-Fi back on while it's
  still locked: it goes on. Then try it again after tapping **Use mobile data**: it
  carries on over mobile data. On a phone's hotspot, a download not allowed on mobile
  data waits too.
- [ ] **Chapters an hour, locked (#611).** Start the Mandarin Old Testament (929
  chapters) on Wi-Fi, note the chapters downloaded, lock the phone on battery, and
  check again after an hour; then the same plugged in. On the iPhone, the page shows
  the count when unlocked; on Android 14 and later, the notification does. Note both
  numbers in the release pull request. Android 14 and later should go well past 75 an
  hour on battery, which is where the `DownloadManager` path stopped on the Android 16
  emulator: each of its chapters is one of the app's background jobs. Android 13 and
  lower still use it. iOS paces a
  background session's downloads as it sees fit, so a slow hour there is worth an
  issue, not a failed release.
- [ ] **Announcement notifications (#709).** On a fresh install, open the Weekly
  Bulletin in a week with an announcement: the offer shows below it, and the phone hasn't
  asked about notifications. Tap **Turn on** and allow the phone's question: You →
  **Announcement notifications** is on. With an announcement typed in `Weekly Data`
  for the coming Sabbath by Thursday, a silent "Announcements · Queens" notice comes at
  about 9 am on Friday. With the app swiped away, tap it: the Weekly Bulletin opens. Turn
  the switch off: no notice comes the next week. The iPhone side had no device test when
  it shipped, so note what it does: whether the notice comes with the app closed, and
  after a restart.
- [ ] **Download notifications (#610).** On a fresh install, open You → Offline Bible
  Audio: the app hasn't asked about notifications, and **Download notifications**, below the
  narrator, is off. Start a section of several books, such as the Gospels: the app's own
  popup asks first, saying the download keeps going either way and where to turn this on
  or off; tap **Not now**, and the download goes on with no question from the phone.
  Start another such section: no popup.
  Start a Testament: it asks once more; tap **Allow**, then allow the phone's question.
  - **Android 14 and later:** the notification shows the narrator and "N of M chapters",
    and Stop stops it, as the page's X does. Turn **Download notifications** off on the
    page: the next download's notification is the quiet kind, minimized.
  - **iPhone:** lock the phone until a download finishes: a notification says it's done.
  - **Android 13 and lower:** only the system's download notification shows, and the page
    has no switch.
- [ ] **Offline start.** After using the app online, close it fully, turn on airplane
  mode, and open it. It starts, and the **Home** tab and the bulletin show what they
  last loaded.
- [ ] **Outside links.** Open an outside page, such as a giving page under **Tithe &
  Offering** or a hymn's source page, then return. The app is where you left it.
- [ ] **This release's changes.** Try each change the release pull request lists.

If a check fails, don't release that build. Open an issue with the phone, OS version,
app version, and steps; the fix ships in a new version.

### Store listings and declarations

What each store shows, and every answer given in its consoles, is kept in the
repository. Change the doc first, then the store, so the two never drift apart.

| What | Where |
| --- | --- |
| Name, subtitle, descriptions, keywords, and reviewer notes, in English, Chinese, and Spanish | [Store listings](store-listing.md) |
| Screenshots and the feature graphic | [`docs/store-assets/`](../store-assets/README.md) |
| App Store answers: age rating, privacy, availability, and version page | [App Store Connect answers](app-store-connect-answers.md) |
| Google Play answers: content rating, audience, Data safety, and foreground service | [Google Play Console answers](play-console-answers.md) |
| Why the answers are what they are, and the release blockers | [Store policy audit](store-policy-audit.md) |
| One-time account and app setup | [App Store and Google Play setup](app-store-setup.md) |

### Store toolchain requirements

Google and Apple raise their minimum SDK requirements over time, and a build that
falls behind is rejected at upload. Before each store upload, and whenever either
store announces a change, check that:

- Android's target API level meets the current [Google Play target API
  requirement](https://developer.android.com/google/play/requirements/target-sdk),
  and the compile SDK, build tools, AGP, Gradle, JDK, and NDK still work with the
  pinned Expo/React Native versions. See the [Android platform
  releases](https://developer.android.com/tools/releases/platforms).
- The iOS build uses an Xcode and iOS SDK that App Store Connect currently accepts. See
  the [App Store submission requirements](https://developer.apple.com/app-store/submitting/)
  and [Xcode system requirements](https://developer.apple.com/xcode/system-requirements/).
- Any intentional lag behind the newest versions is written down in
  [native-builds.md](native-builds.md).

## Android preview APKs

**Workflow:** **Android preview APK**, which runs automatically on release pull requests
into `main` (from `release-candidate` in this repository).

It builds a debug APK, signed only with Gradle's local debug key, never the church's
release key, and comments on the release PR with a link that downloads it (while it
builds, the comment says a newer build is on the way),
`sda-church-app-pr-<number>-<run>-arm-debug.apk`, for 14 days. Anyone signed in to
GitHub can download it, with nothing to approve. On a phone, sign in to GitHub in the
browser first. The comment job reads the link from GitHub's API, never from the
build job, which runs the pull request's code, and gives the SHA-256 the upload
recorded with GitHub, so a download can be checked. The newest build is in bold, with
its commit, build time, and commit message, and the PR's earlier builds are listed
under it. It installs beside the Play version as **NYCCSDA Preview**. Fork pull
requests are skipped. See [Android preview APK](native-builds.md#android-preview-apk).

**On Google Drive, optionally:** the release PR's checks also list **Upload APK to
Google Drive**, waiting for `production` approval. Approve it to put the same APK in the
`GOOGLE_DRIVE_FOLDER_ID` folder, where a phone's Drive app installs it without a GitHub
sign-in; the run's summary links the file. Otherwise leave it, or reject it. A new push
replaces a waiting one with one for the new commit.

## iOS key screens builds

**Workflow:** **iOS key screens**, which runs automatically on release pull requests
into `main`, and can be run manually on any branch.

It builds the app once, without signing, for an Apple Silicon Mac, and shares it with
five runners, one per key-screen group, which run at once. Each launches the app on a
simulated iPhone, captures its group of the key screens in `test/screens/screens.json`
(142 screenshots of 63 screens in all, then their 90 iPad shots and 15 iPhone Duo shots),
and checks their text with
`scripts/check-screens.cjs`. Two of them check that Bible audio plays and that a
children's lesson opens in Quick Look (#551). If one fails, the group's step summary
says whether the network was the cause. If it was, run the failed jobs again; if not,
the app is at fault
([Audio and Quick Look](native-builds.md#ios-key-screens-unsigned-simulator-builds)). Another job then joins the groups. The **Android key
screens** workflow takes and checks the same screens on an Android emulator, on Linux
runners ([Android key screens](native-builds.md#android-key-screens)). The review
comment waits for it and links both platforms' screenshots, before
**Screenshots reviewed**, which covers both. On the 1.8.0 release pull request, iOS took
46 minutes up to its review comment, and Android 31
([iOS run](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/actions/runs/42843605635), [Android run](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/actions/runs/42843605383)). On a release pull request, the comment
links the screenshots, and the **Screenshots reviewed** check waits until an approver
has looked at them; see [Approving the screenshots](#approving-the-screenshots).
The build needs no `production` approval, because it reads no secrets. To test the
release on an Apple Silicon Mac before merging, download the app, the artifact ending in
`-arm64`, from the run's Artifacts section (kept 14 days); you don't need an iPhone.
The screenshots are separate downloads, `ios-key-screens-<number>-<run>-iphone-1`,
`-ipad-1`, and so on, each under the 50 MB Chrome looks inside
([Downloads under 50 MB](native-builds.md#downloads-under-50-mb)). See
[iOS key screens](native-builds.md#ios-key-screens-unsigned-simulator-builds).

To check an earlier run's screenshots again, say after changing a text check in
`scripts/check-screens.cjs`, run **Key screens recheck** (**Run workflow**) on the branch
with the change, choose the **platform**, and give the earlier **iOS key screens** or
**Android key screens** run's ID, the number in its address, as **screens_from_run**. It
only downloads and checks, in a few minutes. It runs only by hand, so pull requests
don't list it.

## Dependabot pull requests

Dependabot opens one pull request a week for all minor and patch updates, and a
separate one for each major update (`.github/dependabot.yml`). It opens them against
`release-candidate`, so they merge there like any feature pull request, with only the
quick checks. The linked-issue check skips them. Dependabot reads its settings from
`main`, so a change to them takes effect once the release that carries it merges.

**It leaves Expo's packages alone.** It ignores every package Expo's SDK pins
(`expo/bundledNativeModules.json`), such as `react`, `react-native`, and the `expo-*`
modules, because a newer one breaks the build until the next SDK. It also skips the
updates that would break two packages that follow Expo's versions: the Jest preset
(`@react-native/jest-preset`, which matches `react-native`) and `babel-preset-expo`.
`test/dependabot-config.test.ts` keeps that list to the pinned packages in
`package.json`, plus those two.

A Dependabot update to `expo` itself, in a pull request of its own, is the sign to
update them all. Do that in a pull request of your own with `npx expo install --fix`
(for a new SDK, `npx expo install expo@^<SDK>.0.0 --fix`), as #528 did. Once it merges,
Dependabot closes its `expo` pull request by itself. The weekly
[Expo doctor monitor](#expo-doctor-monitor-alerts) catches patch releases Dependabot
misses, as it did for #528.

**A major update we hold back stays open.** For example, TypeScript 7 waits until Expo
supports it. Leave its pull request open as the reminder, and merge it when it's ready.
Each one held open takes one of the 10 open pull requests `open-pull-requests-limit`
allows; at the limit, Dependabot opens no new version update. Closing a single-package
pull request by hand skips only that exact version: Dependabot opens a new one at the
next release, such as 7.0.3. Closing the weekly group pull request skips nothing.

**Two packages get their own pull request** outside the weekly group: `expo` (above) and
`pinyin-pro`, whose code the deploy copies into the live bulletin Apps Script, so read
its changes before merging.

**It also updates two things besides the app's packages,** each in a weekly pull request
into `release-candidate`: the GitHub Actions the workflows pin by commit SHA (it moves the
SHA and its version comment together), and `clasp`, which the
[Apps Script deploy](#deploying-the-bulletin-apps-script) installs from
`tools/apps-script/package-lock.json`. A `clasp` update changes only that lockfile;
merge it like any other, and the next deploy uses it.

**After each release,** GitHub moves the pull requests open on `release-candidate` to
`main` when it deletes the branch, and **Release - After Merge** moves them all back,
Dependabot's included. If one needs rebuilding on the new `release-candidate`, comment
`@dependabot rebase`.

**Security updates** are the exception. GitHub opens them against `main` whatever
`dependabot.yml` says, and none of its settings apply to them. They get Dependabot's
default labels instead of **maintenance**, and the Expo ignore list doesn't hold, so one
can bump a pinned package; update that one with `npx expo install --fix` instead. Change
its base to `release-candidate` (**Edit** next to the title), or let the next release
move it. Dependabot may rebuild a security update from `main`, so if it falls behind
`release-candidate`, copy its `package.json` and `package-lock.json` changes into a pull
request of your own rather than relying on `@dependabot rebase`. A pull request into
`main` fails the `main` checks by design: **Main Release Source Gate**, **PR Version
Check**, and **Release - PR Version Sync**. Don't merge one into `main`.

When Dependabot reports `security_update_not_possible`, there's no fix Dependabot can
apply yet, usually because another package pins the old version. Recheck after that
package updates.

## External dependency monitor alerts

**Workflow:** **External Dependency Monitor**, which runs daily and can be run
manually.

It opens or updates an issue when an outside service the app depends on fails, and
closes the issue when the service recovers. A new alert is assigned to the users in
`MONITOR_ALERT_ASSIGNEES`; see
[Getting notified only when action is needed](#getting-notified-only-when-action-is-needed). See
[External dependency monitor](external-dependency-monitor.md).

It also opens **[changeover] Retire the bulletin API's … changeover**, once, when
no app older than a changeover's version has asked the bulletin API for 14 days. It isn't an
alert and doesn't close itself: do the cleanup it describes. See
[Changeovers](../feature_designs/bulletin_spreadsheet_tags.md#changeovers).

## Status page alerts

**Repository:** `sda-church-app-status`, where Upptime checks the audio hosts,
the bulletin API and a few other services. It's set to check every hour, but GitHub
often starts it hours late
([how often it checks](status-page.md#how-often-it-checks)).

It opens an issue in that repository when a service is down and closes it when
the service is back. Its issues never appear in this repository. See
[Status page](status-page.md#alerts) for what to do when an outage lasts.

## Store toolchain monitor alerts

**Workflow:** **Store Toolchain Monitor**, which runs every Monday and can be run
manually.

It reads Google Play's [target API
requirement](https://developer.android.com/google/play/requirements/target-sdk) and
Apple's [upcoming requirements](https://developer.apple.com/news/upcoming-requirements/)
and compares them with the app:

- `targetSdkVersion` in `app.json` (the `expo-build-properties` plugin), and
- the Xcode version selected in `.github/workflows/native-ios-build.yml`.

It opens or updates the issue **[monitor] Store toolchain requirements need
attention** in three cases:

- the app is below a requirement already in force;
- a new requirement starts within 120 days; or
- it can no longer read either page, which usually means the wording changed. Then
  check the page by hand and update the patterns in
  `scripts/check-store-toolchain.cjs`.

When the app is below a requirement or one starts within 120 days, the issue's
**Priority** is set to **Urgent**, unless someone already gave it a priority. An
unreadable page alone doesn't set one, because it usually means the page wording
changed, not that uploads will be rejected. If GitHub won't let the workflow set the
field, the issue still opens and the run logs a warning; set the priority by hand.

A new alert is assigned to the users in `MONITOR_ALERT_ASSIGNEES`; see
[Getting notified only when action is needed](#getting-notified-only-when-action-is-needed).
The issue closes itself on the next passing run. The job summary also notes when
Apple recommends a newer Xcode than the build uses; that note alone does not open an
issue. What to update and test is under
[Store toolchain requirements](#store-toolchain-requirements).

## Expo doctor monitor alerts

**Workflow:** **Expo Doctor Monitor**, which runs every Monday and can be run manually.

It runs every check of [`expo-doctor`](https://docs.expo.dev/develop/tools/#expo-doctor),
the same as `npm run doctor`, including the one that every package the installed SDK
pins (Expo's own, React Native, and some native libraries) is the version it expects.
Pull requests run the same tool without that check, as `Expo Doctor (config)`, which
isn't required; see [Automated checks](../CONTRIBUTING.md#automated-checks).

When any check fails, it opens or updates the issue **[monitor] Expo doctor found
problems**, with `expo-doctor`'s output. A new alert is assigned to the users in
`MONITOR_ALERT_ASSIGNEES`; see
[Getting notified only when action is needed](#getting-notified-only-when-action-is-needed).
The issue closes itself on the next passing run. Usually Expo has published SDK patch
releases. On a branch from `release-candidate`:

1. Run `npx expo install --fix`.
2. If `npm view expo-template-bare-minimum dist-tags.sdk-<SDK>` is newer than the pinned
   `expo-template-bare-minimum@…`, update every pin; `test/native-build-safety.test.ts`
   checks that they match.
3. Run `npm run doctor` and `npm run check`, build the Android APK on the emulator, and
   start **iOS key screens** by hand, since patch releases can change native code.

While Expo or React Native is a pre-release, as during the Expo 58 canary, it skips the
run and passes, because the versions can't match a released SDK.
`scripts/expo-doctor-monitor.cjs` runs it and writes the alert text. It runs
`expo-doctor` in a job with a read-only token, and only a second job, which installs
nothing, can write issues.

## Apple signing reminders

**Workflow:** **Apple Signing Monitor**, which runs every Monday and can be run
manually.

It reads the expiry dates of the Apple Distribution certificate, the App Store
provisioning profile, and the Apple Developer membership from
`.github/apple-signing-expiry.json`. It opens or updates the issue **[monitor] Apple
signing needs renewal** when:

- a date is 60 days away or less;
- a date has passed; or
- a date isn't recorded.

The issue includes the renewal steps. It's assigned to the usernames in the
`APPLE_SIGNING_ALERT_ASSIGNEES` Actions variable (comma-separated), or to
`MONITOR_ALERT_ASSIGNEES` if that variable is empty. When the maintainers who handle
Apple renewals change, update the variable under **Settings → Secrets and variables →
Actions → Variables**. The issue
comments weekly until the dates are updated and closes itself on the first run after
every date is more than 60 days away. It reads no Apple credentials, and it shows only
dates, which are safe in a public issue.

The issue shows GitHub usernames, not people's names. GitHub can only notify GitHub
accounts, not an email address such as `technology@nyccsda.org`, and the monitor's
built-in Actions token can't mention the `release-approvers` team. A shared GitHub
account for the group isn't an option either: GitHub's terms allow each login to be
used by one person only. So:

- **When a maintainer joins or leaves,** update `APPLE_SIGNING_ALERT_ASSIGNEES` and
  `MONITOR_ALERT_ASSIGNEES` right away. If any listed user has lost access to the
  repository, GitHub rejects the whole assignment: the issue is still opened, but
  unassigned, and it @mentions the run's actor instead, which for a scheduled run is
  whoever last changed the workflow's schedule.
- **Apple also emails renewal notices** to the Account Holder, the
  `technology@nyccsda.org` group, so the group hears about renewals even if the
  variables are out of date.
- To also send the GitHub emails to the group, see
  [Getting notified only when action is needed](#getting-notified-only-when-action-is-needed).

Each signed iOS build also runs **Check the recorded Apple signing dates**, which
compares the file with the provisioning profile inside the IPA it just built and warns
when they differ, for example after a renewal that didn't update the file.

To renew, follow the
[renewal checklist](app-store-setup.md#renewal-checklist).

## Due-date reminders

**Workflow:** **Due-Date Reminders**, which runs daily and can be run manually.

To give an issue a deadline, start a line of its description with `Due:` and the date
as *YYYY-MM-DD*, for example `**Due: 2027-04-01**`. Only the first such line counts.
The workflow comments on the issue once the date is 30 days away or less, again at 7
days or less, and once the day after it passes. Each comment @mentions the users in
`MONITOR_ALERT_ASSIGNEES`, or, if that is empty, whoever triggered the run. Each
reminder is posted once. Editing the date starts them over, and removing the line or
closing the issue stops them.

Only issues opened by someone who can triage or manage the repository, or by its own
workflows such as the yearly checkup and the Workspace backup reminder, count, so someone else's issue can't make it
notify anyone. The rules are in
`scripts/due-date-reminders.cjs`. When an issue can't be commented on, the others
still get their reminders and the run fails, so check its log.

## Maintenance releases

**Workflow:** **Maintenance Release Reminder** (`maintenance-release-reminder.yml`), which
runs every Monday and can be run manually.

GitHub turns off a public repository's scheduled workflows after 60 days with no
repository activity
([GitHub's docs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows)),
and a commit to the default branch is the activity known to count
([warn-workflow-about-to-be-disabled-action](https://github.com/fem-on-colab/warn-workflow-about-to-be-disabled-action)).
Without one, the Apple Signing Monitor's warnings, the Yearly Checkup, the Workspace
Backup Reminder, the Due-Date Reminders, and this reminder would stop, and nothing would
say so. So a release, even a small one, should reach `main` within 60 days of the last.

**45 days after `main`'s last commit**, the reminder opens two things, once each:

- a **Maintenance release due** tracking issue, at High priority and assigned to
  `MONITOR_ALERT_ASSIGNEES`, with the release's checklist and the date GitHub would
  turn the scheduled workflows off; and
- the maintenance release's version pull request into `release-candidate`: **Set the
  version to X.Y.Z**, the next patch version, on its own branch,
  `maintenance/version-X.Y.Z`. It says `Part of #` the issue, which links it in a
  comment. Its description says how many days are left, and each Monday's run updates
  that count.

To finish the release:

1. **Get it past its checks.** `release-candidate` requires **Jest unit tests**,
   **validate-pr**, and **require-linked-issue**, and a required check that never reports
   blocks the merge. A pull request the workflow token opens holds its runs
   ([GitHub's docs](https://docs.github.com/en/actions/concepts/security/github_token#when-github_token-triggers-workflow-runs)),
   so either select **Approve workflows to run** in its merge box, or close it and reopen
   it once, and they finish in a few minutes; or, as an admin, merge it with **Merge
   without waiting for requirements to be met (bypass rules)**, which the **PR approval**
   ruleset allows admins. It changes only the four version files, and the release pull
   request runs every check again. If `release-candidate` moves on first, **Update
   branch** starts them too.
2. Merge or close the open Dependabot pull requests
   ([Dependabot pull requests](#dependabot-pull-requests)).
3. Run `npm audit`, list Expo's SDK patch updates with `npx expo install --check`, and
   take them with `npx expo install --fix`, each in its own pull request. A change to `package-lock.json` gets an Android and an
   iPhone launch on a device or emulator before it's called ready.
4. Merge the version pull request, then open the release pull request into `main` and
   merge it ([Shipping a release to `main`](#shipping-a-release-to-main)).
5. At the merge, **Native Android build** and **Native iOS build** wait for `production`
   approval. A maintenance release needn't go to the stores, so reject them unless it
   should.

The first run after a new commit on `main` closes the issue; GitHub's `Closes` keyword
only works on `main`, so the reminder does it. If the release moved the version past the
pull request's, it closes that too, and deletes its branch. It never pushes to a branch
it didn't just create, and it skips opening one if `maintenance/version-X.Y.Z` already
exists. If `release-candidate`'s version is already raised, there's no version to set,
so it opens only the issue, with that step ticked.

It runs only `main`'s code: `main`'s `public/sync-version.js` raises the version in copies
of `release-candidate`'s version files, and the commit, branch, and pull request are made
through the API, with only the workflow token (`actions: read`, `contents: write`,
`pull-requests: write`, `issues: write`). Opening the pull request needs **Allow GitHub
Actions to create and approve pull requests**, under **Settings → Actions → General →
Workflow permissions**
([GitHub's docs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository)).
If the organization turns it off for its repositories, it's under the organization's
**Settings → Actions → General** too. Without it, the run fails at that step, and its
log says so.

**A scheduled workflow already turned off:** a separate issue, *Scheduled workflows
turned off for inactivity*, assigned to `MONITOR_ALERT_ASSIGNEES`, names any workflow in
the state `disabled_inactivity` ([the workflows API](https://docs.github.com/en/rest/actions/workflows)).
Open it under **Actions**, where it says "This scheduled workflow is disabled because
there hasn't been activity in this repository for at least 60 days", and select **Enable
workflow**, or run `gh workflow enable <file>`. Then run any reminder it missed (**Run
workflow**). A commit to `main` also starts the 60 days again. A workflow a person turned
off isn't reported, and the reminder never turns one on itself.

If the reminder itself has stopped, it's a scheduled workflow too, so it stops with the
others. The yearly checkup asks to check that every scheduled workflow is enabled.

## Issue priorities

Each issue's importance is the organization's **Priority** issue field: Urgent, High,
Medium, or Low. Urgent means it goes into the next release. The old `critical` label was
retired in October 2026; no label stands for a priority.

GitHub Mobile can't set issue fields yet. So **Needs Triage Label**
(`needs-triage-label.yml`) adds the red **needs triage** label to an issue opened or
reopened without a Priority. Once a day it also labels any other open issue without one,
such as a monitor's alert, because issues the built-in Actions token opens don't trigger
workflows. An issue with a Priority no longer needs triage: give it a Priority on
desktop and remove the label, or the next daily run removes it. If the label has been
deleted, the workflow makes it again before adding it, red and with its description,
"Set a Priority (Urgent, High, Medium, Low) on desktop, then remove this label.", rather
than letting GitHub make a grey one.

### Maintenance issues

Every issue a scheduled workflow opens gets the green **maintenance** label, and so does
every Dependabot version update (`.github/dependabot.yml`), so
`is:open label:maintenance` lists all the upkeep that's waiting. A Dependabot security
update gets Dependabot's default `dependencies` and `javascript` labels instead, because
`dependabot.yml`'s settings don't apply to security updates once it sets
`target-branch`, so relabel it by hand. Each new issue also starts with a Priority:

| Issue | Priority |
| --- | --- |
| Apple signing needs renewal | Urgent |
| Yearly checkup | Urgent |
| Google Workspace backup | Urgent |
| Store toolchain requirements | Urgent; none when only a page couldn't be read (see [Store toolchain monitor alerts](#store-toolchain-monitor-alerts)) |
| Expo doctor found problems | High, as routine dependency updates |
| Maintenance release due | High |
| Scheduled workflows turned off for inactivity | High |
| External dependency health check | Medium, because most failures recover by the next run |
| Retire a bulletin API changeover | Low |

A Priority someone already set is kept. Pull requests can't have a Priority, so
Dependabot's have only the label. Add the label by hand to other upkeep, such as a
store requirement you file yourself. The label and the starting priorities are set in
`scripts/monitor-alert-issue.cjs` and the scripts and workflows that call it. If GitHub
won't let a workflow set the Priority, the issue still opens and the run logs a
warning, and the daily run gives it the **needs triage** label.

To groom, search
`is:issue state:open (label:"needs triage" OR field.priority:urgent,high)`.

If the daily run fails with "can't see the Priority issue field", the Actions token has
lost access to issue fields. It changes no labels then, so it can't mislabel every issue.
The rules are in `scripts/needs-triage-label.cjs`, covered by
`test/needs-triage-label.test.ts`.

## Updating pastors and elders

The printed bulletin adds Pastor and Elder titles from the master spreadsheet's
`Leadership` tab, and the pastor on its `Head` row leads the Communion service.
Keeping the tab current is a maintainer's duty: check it after each church
officer election, and update it whenever a pastor or elder starts or leaves.

1. Open the `Leadership` tab.
2. Add or remove names under `Pastors` or `Elders`, one plain name per cell,
   spelled as in the `Name Dictionary`. Add anyone new to the `Name Dictionary`
   too, with their Chinese name, so both lines of the bulletin get the title.
3. Keep `Head` on the row of the pastor who leads Communion. It is never
   printed.
4. When you next make the coming Sabbath's bulletin (**Printed Bulletin → Create
   Word Doc…**), check the titles of the people scheduled that day. Only
   a Queens Holy Communion bulletin shows the `Head` pastor.

No code change or deploy is needed; the next print reads the tab. The layout
rules are in [The `Leadership` tab](bulletin-automation.md#the-leadership-tab).

## Bible audio emulator test

**Workflow:** **Android audio e2e**. It runs on every release pull request into
`main`, and it can be run manually. **It's a required check on `main`**,
so a release can't merge until it passes. Feature pull requests into `release-candidate`
don't run it; to test an audio change before the release, run it manually on your
branch.

It took 30 and 34 minutes on the 1.8.0 and 1.9.0 release pull requests
([1.8.0's run](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/actions/runs/42843605237), [1.9.0's](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/actions/runs/45462955824)), and runs alongside
**iOS key screens**, which took 46 and 50.

It builds the debug APK, boots an Android emulator on the runner, and plays real
Bible chapters to check what only a real player shows:

- **Tab presses:** each tab is pressed in turn, and the app must keep running with
  no crash in the log. The key screens open every screen by deep link and never
  press a tab, so they missed 1.7.0's first test builds crashing on every tab press.
- **Primary host down:** a local DNS server on the runner makes
  `audio.bible.helloao.org` and `assets.adventistconnect.org` unreachable, and
  Genesis 1 must play from the Internet Archive, its third copy ([#749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749)).
  The hosts stay blocked for the whole run, so every scenario plays Mandarin:
  Cantonese and Spanish have no copy past those two ([#770](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/770)).
- **Next chapter with the screen off:** Psalm 117 moves on to Psalm 118 by itself,
  the screen stays off, and the media foreground service stays up.
- **Dead zone with the screen off:** Play offline, wait 90 seconds, then reconnect.
  The player must say there's no connection ([#801](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/801)), and audio must start without an
  unlock.
- **Mid-chapter loss:** go offline and seek past what has loaded. The same host
  reloads where it stopped, and playback resumes there.
- In both, the reader must stay on its chapter while the audio fails over: a failed
  player's replacement once named a chapter from the old player's queue, and the
  reader moved there for a few seconds ([#802](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/802)). It reads that from the app's log,
  like the four below.
- **Pause and resume** from the same place.
- **After a restart:** the app is closed with John 1 paused and opened again, and Play
  must pick up where it was paused, not at 0:00 ([#803](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/803)).
- **Previous before the start (#543):** started in Leviticus 2, the media key's
  previous restarts the chapter more than 3 seconds in, goes back to Leviticus 1
  at the start, and next returns to Leviticus 2.
- **A book downloaded to listen offline (#556):** 2 Thessalonians is downloaded in
  Offline Bible Audio, opened from Listen offline, then plays with the network off, and the media keys move to chapter 2
  and back.
- **The verse being read (#561):** in John 3 the reader marks and follows each verse
  where the bundled times say, and after a seek it follows the verse at the new place.
- **Scrolling by hand (#561):** in Psalm 119, a listener drags the page back and holds
  it while the narrator moves on. The page must not move until they let go, and a few
  seconds later the reader goes back to the verse being read. A filmstrip of it,
  `scroll-by-hand-filmstrip.png`, is in the run's artifact.
- **Scrolling while paused (#561):** the page stays where the listener put it, and play
  takes it back to the verse being read.
- **Following after the screen was off (#561):** Psalm 117 plays into Psalm 118 with the
  screen off; when it comes back on, the reader follows Psalm 118's verse.

These four read what the reader decided from the app's log, which only the workflow's
build writes (`EXPO_PUBLIC_AUDIO_E2E=1`, `services/AudioE2eLog.ts`), and compare
screenshots to see whether the page moved, with the helpers in
`scripts/e2e/android-frames.sh`.

The failover logic itself is tested on every pull request by
`test/bible-audio-source-controller.test.ts`.

It has no nightly run. The app code it tests only changes through a release pull
request, and the [external dependency monitor](#external-dependency-monitor-alerts)
already checks every audio host daily, which is what could break between releases.

When it fails on a release pull request:

1. Open the run. The log shows which scenario failed and why.
2. Download the `android-audio-e2e-*` artifact. For each failed scenario it has a
   screenshot, the app's log, which names each host that played, such as
   `Bible reader: audio from archive.org`, and the media session, plus the
   emulator and DNS logs. The reader scenarios also leave
   their screenshots, and the scroll-by-hand filmstrip, there.
3. The test plays real recordings, so check the
   [external dependency monitor](#external-dependency-monitor-alerts) first. A host
   outage fails it too, and isn't an app bug. A one-off emulator hiccup clears on a
   rerun.
4. If it blocks a release PR because of a host outage, rerun it once the host is
   back. If the release can't wait, an admin can bypass this one check when merging,
   after confirming that the failure is the outage and not the app.

**To run it on your own emulator,** see
[Bible audio on an Android emulator](../README.md#bible-audio-on-an-android-emulator).
The script turns off the device's animations while it runs and restores them when it
exits.

## Announcement notice emulator test

**Workflow:** **Android announcement notices**. It checks the Friday announcements
notice ([#709](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/709)) on every release pull request into `main`, and it can be run manually.
It isn't a required check. Feature pull requests into `release-candidate` don't run it;
to test a notice change before the release, run it manually on your branch. It took 31 minutes on its first full run ([run](https://github.com/CodeSammich/sda-church-app/actions/runs/50723862353)), most of it the build and the
closed-app case's wait for the phone's alarm: an inexact one, which Android can deliver
minutes late.

It builds the key-screens debug APK, whose bulletin is the made-up one
(`services/KeyScreensFixtures.ts`), so no live sheet or member's name is involved.
It boots an Android emulator and sets its clock to a Friday in New York, so nothing
waits for a real Friday, and the app has no test hook. The cases, in
`scripts/e2e/android-announcement-notifications.cjs`:

- **Allowing notifications:** with notifications not yet allowed, the bulletin's
  **Notify me** switch brings the phone's question. Allowing it posts the week's
  notice at once, since it's after 9 am, and the switch shows on. Turning the switch
  off shows it off, and leaves the notice already posted in the shade: only a notice
  still waiting is taken away.
- **Denying notifications:** nothing is posted, and the switch stays off.
- **App closed:** the app is closed at 8:57 am, and the phone's own alarm posts the
  notice at 9. Tapping it opens the bulletin, and no second notice follows.
- **Each language:** the notice's title and text are in English, Traditional Chinese
  and Simplified Chinese.
- **No notice:** none for a week with no announcements (Brooklyn's made-up week), or
  with the switch off.

`test/announcement-notifications-e2e.test.ts` checks on every pull request that what
the cases expect is the app's own text for the made-up bulletin, and that they save
the member's choices under the keys the app reads. The notice's rules are tested in
`test/announcement-notifications.test.ts`.

The script needs `adb root`, so it runs on a `google_apis` emulator image, not a
Google Play one, which most local emulators are.

When it fails:

1. Open the run. The log names the case that failed and why.
2. Download the `android-announcement-notifications-*` artifact. It has each case's
   screenshots, such as the phone's question and the shade, and on failure the
   emulator log and logcat.
3. A one-off emulator hiccup clears on a rerun.

## Credentials that need attention

| Credential | Where | When to act |
| --- | --- | --- |
| `CLASPRC_JSON` (Google login for Apps Script and Drive uploads) | `production` Environment secret | When clasp authorization fails; see the Workspace session note in [Deployment and verification](bulletin-automation.md#deployment-and-verification). The login has `drive.file` and `drive.metadata.readonly`: it can see every file but can change only files it created. Replacing a hand-made file fails with `403 appNotAuthorizedToFile`; rename the hand-made copy and let the workflow create it. Keep this narrow access rather than granting full `drive` access, because this account can reach every shared drive. |
| Apple distribution certificate and provisioning profile | `production` Environment secrets | Both expire every year, and the Apple fee waiver is reconfirmed at each membership renewal. See [Yearly Apple renewals](app-store-setup.md#yearly-apple-renewals). |
| Android upload keystore | `production` Environment secrets | Only when Google Play requires a rotation. See [Android rotation and recovery policy](native-builds.md#android-rotation-and-recovery-policy). |
| App Store Connect API key (`APP_STORE_CONNECT_API_*`) | `store-upload` Environment secrets | It doesn't expire. If it leaks, revoke it under **Users and Access → Integrations** in App Store Connect, create a new one with the **Developer** role, and replace the three secrets. |
| Status page GitHub App key (`GH_APP_PRIVATE_KEY`) | Actions secret in the `sda-church-app-status` repository | It doesn't expire. If it may have leaked, generate a new key, replace the secret, and delete the old key; see [The GitHub App](status-page.md#the-github-app). |
| Card on the Cloudflare account | Cloudflare account billing | Before it expires, since the domain renews automatically. Its replacement keeps the same hard limit. See [The Cloudflare account and domain](#the-cloudflare-account-and-domain). |
| Faith Comes By Hearing Bible Brain API key | The church's IT Admin shared drive, which only certain administrators can open | Not used yet ([#241](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/241)). Never put it in the app, the repository, an issue, a pull request, or a chat. If it may have leaked, ask FCBH for a new one and replace the stored copy. |
| Google Play sign-in (`GOOGLE_PLAY_*`) | `store-upload` Environment secrets | Never: it has no key to renew. Keep the Google Cloud project free of billing, with every administrator as an Owner. See [Google Cloud: free only](../architecture.md#google-cloud-free-only). |

Never paste credentials into issues, pull requests, or workflow logs.

## Actions event policy for `pull_request_target`

From **November 2, 2026**, GitHub blocks the `pull_request_target` trigger in public
repositories unless an Actions event policy allows it
([announcement](https://github.blog/changelog/2026-09-17-workflow-execution-protections-in-github-actions-generally-available/)).
Three workflows use it, and one of them is a required check on `main`, so **without
the policy, no release can merge into `main`**:

| Workflow | Why it uses `pull_request_target` | Required on `main` |
| --- | --- | --- |
| `.github/workflows/main-release-source-gate.yml` | Runs from `main`'s copy, so a pull request can't edit the gate to pass. It checks out no code. | Yes: `ensure_pr_to_main_from_release_branch` |
| `.github/workflows/pending-release-label.yml` | Most pull requests come from forks, whose `pull_request` token can't label issues. It checks out no pull request code. | No |
| `.github/workflows/android-preview-apk-drive.yml` | The optional Google Drive upload of the release PR's test APK needs the `production` environment, whose branch rule accepts `main`'s context but not a pull request's own ref. It checks out no pull request code: it takes the APK workflow's APK through GitHub's API, checks its SHA-256, and uploads it with `main`'s helper. | No |

None runs code from a fork with secrets or a write token, which is what makes
`pull_request_target` dangerous (a "pwn request"). `android-preview-apk.yml` used it
too until 1.4.0, building the APK and uploading it to Google Drive in one workflow. It's
now a plain `pull_request` workflow with no secrets (#537), and the Drive upload, which
needs them, is `android-preview-apk-drive.yml`, which never builds or runs anything
from the pull request.

**The church's choice: one policy that allows every event for every workflow.** It
works the way GitHub did before November 2, and nobody has to update it when a
workflow changes. The policy only decides which triggers may start a workflow; what
keeps pull request code away from secrets and write access is the workflows
themselves, and tests enforce that:

- `pull_request_target` always runs the workflow as it is on `main`, never the pull
  request's copy, so an outsider can't add or change one. Only a reviewed release PR
  can.
- The gate and the label workflow never check out code. The Drive upload checks out
  only `main`'s upload helper, never the pull request's code.
- Pull request text, such as a title, body, or branch name, reaches a script only
  through an environment variable, never pasted into the script, so it can't inject
  commands.
- Only the label workflow can write, and only to issues. The Drive upload reads
  secrets only after approval in `production`, and only to upload the one APK file.
- `test/native-build-safety.test.ts` fails if any of the above changes, if a workflow
  turns off `actions/checkout`'s protection against fork code
  (`allow-unsafe-pr-checkout`), or if any other workflow starts using
  `pull_request_target`, so a new one gets reviewed before it can merge. Before adding
  one to that list, check that it never runs pull request code while it can read
  secrets or write to the repository.
- CodeQL scans the workflows for these mistakes too (**Security → Code scanning**).

GitHub adds its own limits: a `pull_request_target` run can read `main`'s cache but
not write to it, so it can't poison the cache the signing builds use. The iOS compile
cache follows the same rule: only `ios-compile-cache.yml`, on `main`, saves it; **iOS
key screens** only reads it; and the signed builds never use it (see
[Compile cache](native-builds.md#ios-key-screens-unsigned-simulator-builds)).
Elsewhere:

- `pull_request` workflows for a fork's pull request get no secrets and a read-only
  token, and none runs until a maintainer approves it (**Settings → Actions → General
  → Require approval for all external contributors**). That approval doesn't cover
  `pull_request_target`, which is why these three never run fork code.
- The default workflow token is read-only, and workflows can't approve pull requests.
- The store upload secrets are in the `store-upload` environment, which only `main`
  can use.

Keep those settings and the tests.

To set up the policy:

1. **Settings → Actions → Policies → New policy.**
2. **Name** it `Allow all workflow events`.
3. **Enforcement status:** **Active**. (**Evaluate**, a dry run, is only available on
   GitHub Enterprise Cloud.)
4. **Target** all workflows in the repository.
5. **Event rules:** tick every event in the list. There's no "all events" option, and
   an event rule is an allowlist: an unticked event stops every workflow that uses it.
6. On the next release PR, check that every expected check reports. A blocked event
   shows up as a check that never starts. (**Policy insights**, which lists blocked
   runs, needs a paid GitHub plan.) The 0.42.0 release PR (#329) reported all of
   them.

New workflows need no change to the policy. Only if GitHub adds a new kind of event,
and a workflow uses it, does that event need ticking here.

If `ensure_pr_to_main_from_release_branch` ever stops reporting on a release PR,
**Android preview APK on Drive** stops starting, or merged fixes stop getting the
`pending release` label, check this policy first.

