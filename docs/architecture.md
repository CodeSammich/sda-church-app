# Architecture and external dependencies

This page maps the services the mobile app and the weekly printed bulletin depend on,
who owns each one, and what has to be renewed to keep them running. It covers the
technical stack only, not the church's wider IT system.

Account owners, recovery contacts, and sign-in details are deliberately left out of
this public repository. They live in the church's internal IT document, which the
Super Administrators can share.

## Contents

- [Diagrams](#diagrams)
- [Foundational systems](#foundational-systems)
- [Source code and CI/CD](#source-code-and-cicd)
- [Printed and digital bulletin](#printed-and-digital-bulletin)
- [Files not in this repository](#files-not-in-this-repository)
- [Church media](#church-media)
- [App stores](#app-stores)
- [Google Cloud: free only](#google-cloud-free-only)
- [Website: app.nyccsda.org](#website-appnyccsdaorg)
- [Third-party APIs and websites](#third-party-apis-and-websites)
- [Payment methods](#payment-methods)
- [Upkeep calendar](#upkeep-calendar)
- [Governance principles](#governance-principles)

## Diagrams

Solid arrows are data flow; dotted arrows are deployment, publishing, or account
links.

### Overview

Who does what: the congregation gets and uses the app, staff produce the digital and
printed bulletins, and IT administrators develop, release, and maintain it. What the apps
keep on each phone, and what's backed up, is in
[What the app keeps on the phone](feature_designs/on_device_storage.md).

![Overview diagram: the congregation scans a QR code to reach the download page and installs the app from Google Play or the Apple App Store; staff edit the scheduling roster, which feeds the digital bulletin in the apps and the printed Queens, Queens Communion, and Brooklyn bulletins, each made as a weekly Google Doc and then its Word copy for printing; IT administrators own the GitHub organization, develop on forks, merge feature PRs into the release-candidate branch and release PRs into main; GitHub Actions uploads the signed AAB to Google Play internal testing through a keyless sign-in in the church's Google Cloud project, which the administrators own and which has no billing account and must never get one, and uploads the IPA to TestFlight; an administrator releases each one after testing; the QR code workflow regenerates the bulletin QR codes in Drive when a change to them merges into main, or when an administrator runs it, and an administrator approves each upload; the apps keep the Bible text they ship with, members' settings and saved verses, which the phone's own backup includes, and copies of the bulletin and today's verse, which it leaves out, on each phone; the apps rely on media and third-party services shown in the app dependencies diagram](diagrams/architecture.svg)

### Build, deploy, and accounts

How code reaches the stores, the bulletin backend, and the website, which secrets
each step uses, and how the domain ties the accounts together.

![Build and deploy diagram: GitHub Actions uses the Android, Apple, and Apps Script secrets from the production environment and the store upload settings from the store-upload environment to upload builds to Google Play internal testing and TestFlight, signing in to Google Play without a key through a Google Cloud project that has no billing account, deploy the bulletin Apps Script, upload QR codes to Google Drive, and build the GitHub Pages site with the privacy policy, legal, support, and download pages; Cloudflare, which runs DNS for nyccsda.org, redirects app.nyccsda.org to GitHub Pages and app.nyccsda.org/status to the status page, which runs in its own repository, sda-church-app-status, with its own Actions, outage issues, and Pages, points the domain's email at Google Workspace, and holds the TXT record that verifies the domain in Google Search Console, which Google Play uses to verify the organization's website](diagrams/operations.svg)

### App dependencies

Every outside service the apps talk to: what they load inside the app, and what they
only open in the browser. It also shows the Bible audio's fallbacks and where the
church's copies came from; the [Church media](#church-media) and
[Third-party APIs and websites](#third-party-apis-and-websites) tables give the details.

![App dependencies diagram: inside the app, church photos, hymnal charts, and Bible audio from the Adventist Connect media library, which is stored on Wasabi and can be restored from a Google Drive backup, with Mandarin, Cantonese and Spanish Bible audio played from HelloAO first and the church's copies next, Mandarin then falling back to the Internet Archive and then Audio Power, and an admin having copied the Mandarin recordings from Audio Power and the Cantonese and Spanish recordings from WordProject into the library; the BSB, Reina-Valera 1909, and 1919 Chinese Union Version bundled in the app, with the Hebrew and Greek for the verse popup, and English Bible audio from HelloAO; the church's bulletin API, the Adventech, Chinese Union Mission, and EGW Writings APIs, and CHTV's YouTube feed, which finds the Mandarin mission video; opened in the browser, YouTube, Spotify, Zoom, hymns on zgaxr and Hymns for Worship, Sabbath School readers, library reading, giving on AdventistGiving and three donor-advised fund sponsors, and other links, including the SDA Bible app's App Store page and WordProject from the Bible audio credits](diagrams/app-dependencies.svg)

### Google Play upload sign-in

Each service the automatic Google Play upload passes through, in order. It signs in
without a key: GitHub vouches for the job, Google's Security Token Service checks that
against the church's workload identity pool, and the IAM Service Account Credentials
API returns a short-lived token for the `play-upload` service account. Setup is in
[Setting up the Google Play service account](operations/native-builds.md#setting-up-the-google-play-service-account).

![Google Play upload sign-in diagram: 1, the upload job, which runs only in the store-upload environment on main, asks GitHub for an identity token; 2, GitHub returns a signed token naming the repository ID, environment, and branch; 3, the job sends it to Google's Security Token Service API for the provider named in GOOGLE_PLAY_WORKLOAD_IDENTITY_PROVIDER; 4, the Security Token Service checks it against the provider sda-church-app in the workload identity pool github, which accepts only this repository's ID, the store-upload environment, and main; 5, the pool accepts it; 6, the Security Token Service returns a federated token; 7, the job asks the IAM Service Account Credentials API to act as the play-upload service account, which is allowed because the pool is a Workload Identity User on it; 8, it returns a play-upload token limited to Google Play that expires within an hour; 9, the job uploads the AAB to the Google Play Android Developer API, sets the release name and What's new, and commits, which Play Console allows because play-upload may release to testing tracks; 10, Play rolls the release out to the internal testing track. The Google Cloud services are in the project sda-church-app-play, which is free and has no billing account. No key is stored anywhere, and an admin promotes the release to production after testing](diagrams/play-upload.svg)

### Editing the diagrams

The sources are the `.mmd` files in [`diagrams/`](diagrams/). GitHub's built-in
Mermaid can't load logo images from outside links, so the page shows pre-rendered
SVGs instead. To change a diagram, edit its `.mmd` file, run `npm run docs:diagram`,
and commit both files. The script renders every source with Mermaid CLI and embeds
the logos from pinned jsDelivr URLs for the CC0-licensed
[SVG Logos](https://github.com/gilbarbara/logos) and
[Simple Icons](https://simpleicons.org/) sets, so the SVGs need nothing external.
Each SVG records a fingerprint of its source, and a unit test fails in CI if a
`.mmd` file changes without its SVG being re-rendered.

## Foundational systems

Every other system signs in through these two. If either is lost, recovery is slow
and may not be possible, so protect them above everything else.

### Cloudflare

- **Registrar and DNS** for `nyccsda.org`. The domain costs about $11 a year as of 2026 and
  can be registered up to 10 years at a time. Keep a payment method on file for
  renewal: a credit card with a hard limit ([Payment methods](#payment-methods)). Renewal notices go to the Super Administrators.
- **DNS** points the domain's email at Google Workspace, and a Cloudflare redirect
  rule sends `app.nyccsda.org` to the [app website](#website-appnyccsdaorg) on
  GitHub Pages. A rule before it sends `app.nyccsda.org/status` to the
  [status page](operations/status-page.md#the-short-address). It also holds the DNS TXT record that proves the church owns
  `nyccsda.org` in **Google Search Console**, where the domain is registered as a
  Domain property; Google only verifies those with a DNS record. Search Console is
  a Google tool, not an app store; the administrators have access to it through
  their church accounts.
- Administrators sign in to Cloudflare with Google.

### Google Workspace for Nonprofits

- Granted on the `nyccsda.org` domain. It hosts the administrators' church accounts,
  the shared drives, and the internal IT document.
- `technology@nyccsda.org` is a Google Group containing the administrators. Use it
  for logins that accept an email and password (for example the Apple Developer
  account). Services that only offer **Sign in with Google** need an individual
  `nyccsda.org` user instead, because a group can't sign in.
- The group is set up as a **collaborative inbox** that also **forwards each email
  to every member**. Members get account notices in their own inboxes, and the
  group keeps its own copy of every message. If every member deletes an email, it
  is still in the group, so the group is the source of truth for account mail such
  as Apple, Google Play, and domain renewal notices. We recommend this setup for
  any shared role address: it needs no licensed mailbox, and new administrators
  get the full history as soon as they are added. The free nonprofit edition
  includes 100 TB of storage pooled across the organization, so there is plenty
  of room to keep this history.
- Where a service still signs in with an account outside the Workspace, move access
  to a `nyccsda.org` account or the `technology@nyccsda.org` group wherever the
  service allows it.
- A super administrator regularly exports all of the Workspace's data and keeps
  two copies off Google, on two separate drives, in case the account itself is ever
  lost; see
  [Google Workspace backups](operations/admin-runbook.md#google-workspace-backups).

> [!IMPORTANT]
> **Get Workspace permissions right, with least-privilege access.** Each church
> sets up its own groups and roles, and ours change over time, so this page
> doesn't record them. As a general rule, **grant access to groups, not to
> individuals**, on important Google Drive resources, especially the ones this
> app depends on: the scheduling roster Shared Drive, the Apps Script project, and
> the printed bulletin and QR code folders. When someone joins or leaves a role,
> update the group's membership rather than every file's sharing settings. That
> keeps access auditable and makes it easy to remove.

> [!IMPORTANT]
> **Require 2-Step Verification for every user and turn off SMS and phone codes.**
> In the Google Admin console, go to **Security → Authentication → 2-step
> verification**. Turn on **Enforcement** and set **Methods** to **Any except
> verification codes via text, phone call**. Text and phone codes can be
> intercepted through SIM swapping, so passkeys, security keys, authenticator
> apps, and Google prompts are the accepted methods.

## Source code and CI/CD

- **GitHub organization** `New-York-Chinese-Seventh-day-Adventist` hosts this
  repository.
- **GitHub Actions** runs everything automated:
  - unit tests on pull requests, and checks of their title, version, and linked
    issue;
  - extra checks on each release pull request into `main`: that it comes from
    `release-candidate`, a bulletin API integration test, an
    [Android preview APK](operations/admin-runbook.md#android-preview-apks)
    with a download link on the pull request, and on Google Drive once an
    approver allows its upload,
    [unsigned iOS Simulator builds](operations/admin-runbook.md#ios-key-screens-builds)
    with screenshots of the key screens, on the iPhone and an Android emulator, that an
    approver reviews (**Screenshots reviewed**), and a
    [Bible audio test](operations/admin-runbook.md#bible-audio-emulator-test) on an
    Android emulator;
  - an [iOS compile cache](operations/native-builds.md#ios-key-screens-unsigned-simulator-builds),
    saved on each push to `main` and restored twice a week so GitHub keeps it,
    which the iOS key screens reuse;
  - release upkeep: **Issues - Pending Release Label** labels an issue
    `pending release` when its fix merges into `release-candidate`, and
    **Release - After Merge** creates `release-candidate` again after each release
    and moves the open pull requests back to it
    ([Automated checks](CONTRIBUTING.md#automated-checks));
  - native iOS and Android builds after each merge to `main`, uploaded automatically
    to TestFlight and Google Play internal testing for testers (Google Play through a
    keyless sign-in in the church's [Google Cloud project](#google-cloud-free-only)),
    and attached to that version's GitHub release;
  - the [website](#website-appnyccsdaorg) deploy to GitHub Pages, and the version
    tag, after each merge to `main`;
  - bulletin Apps Script deploys after each merge to `main`, once approved, using
    [`clasp`](https://github.com/google/clasp), Google's command-line tool for
    uploading Apps Script code;
  - bulletin [QR code](operations/admin-runbook.md#bulletin-qr-codes) generation into
    Google Drive, when a change to the QR codes merges into `main` or by hand;
  - a daily [external dependency monitor](operations/admin-runbook.md#external-dependency-monitor-alerts);
  - a [status page](operations/status-page.md) that checks the audio hosts, HelloAO's
    Bible text, the bulletin API and a few other services, from its own
    repository, `sda-church-app-status`, where its outage issues stay. It's set to
    check every hour, but GitHub often starts it hours late
    ([how often it runs](operations/status-page.md#how-often-it-checks));
  - a weekly [store toolchain monitor](operations/admin-runbook.md#store-toolchain-monitor-alerts)
    that warns before Google Play or App Store Connect requirements pass the app by;
  - a weekly [Expo doctor monitor](operations/admin-runbook.md#expo-doctor-monitor-alerts)
    that opens an issue when `expo-doctor` finds problems, usually SDK patch releases
    the app hasn't taken yet;
  - a weekly [Apple signing monitor](operations/admin-runbook.md#apple-signing-reminders)
    that opens an issue 60 days before an Apple certificate, profile, or membership
    expires;
  - the [yearly checkup](operations/admin-runbook.md#yearly-checkup) issue, opened
    on the first Monday of January;
  - the [Google Workspace backup](operations/admin-runbook.md#google-workspace-backups)
    issue, opened every three months;
  - a weekly [maintenance release reminder](operations/admin-runbook.md#maintenance-releases)
    that opens an issue and a version pull request 45 days after `main`'s last
    commit, before GitHub turns the scheduled workflows off after 60 days without
    activity ([GitHub's docs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows));
  - daily [due-date reminders](operations/admin-runbook.md#due-date-reminders) on
    issues with a `Due:` line; and
  - **Needs Triage Label**, which labels an issue without a
    [Priority](operations/admin-runbook.md#issue-priorities) when it's opened or
    reopened, and checks every open issue once a day.
- Releasing to the public stays manual: after testing, an administrator submits
  the iOS build for review in App Store Connect and promotes the Android release in
  Play Console. See
  [Automatic store uploads](operations/native-builds.md#automatic-store-uploads).
- **Credentials live in GitHub Secrets**, in environments of this repository. Each
  organization generates its own; none can be copied from anyone else.
  - **`production`**, where each job waits for a `release-approvers` member to
    [approve it](operations/admin-runbook.md#approving-a-production-deployment): the
    Android upload keystore (keep an encrypted backup), the Apple distribution
    certificate and provisioning profile (both **expire every 12 months**), and
    `CLASPRC_JSON`, a saved `clasp` login that deploys the bulletin Apps Script and
    uploads the QR codes, and test APKs when approved, to Drive.
  - **`store-upload`**, only for the jobs that upload approved builds to testers: the
    App Store Connect API key, and which Google Play service account in the
    [Google Cloud project](#google-cloud-free-only) to sign in as, without a key.
  - **`screenshot-review`** holds no secrets; it holds the **Screenshots reviewed**
    check until an approver has [looked](operations/admin-runbook.md#approving-the-screenshots).

  Secret names are in
  [GitHub-hosted signing and submission credentials](operations/native-builds.md#github-hosted-signing-and-submission-credentials),
  custodians in the
  [Credential-custody decision](operations/native-builds.md#credential-custody-decision),
  and when to renew or replace each one in
  [Credentials that need attention](operations/admin-runbook.md#credentials-that-need-attention).

## Printed and digital bulletin

The bulletin has one source and two separate outputs. Staff maintain the
**scheduling roster**, a Google Sheet in a Shared Drive open to key church staff.
Nothing else is an intake point.

### Digital bulletin (in the app)

- Members open **Weekly Bulletin** on the app's **Home** tab.
- The app loads it from **`BulletinApi.gs`**, a public Apps Script endpoint that
  returns privacy-filtered JSON with names anonymized.
- Roster edits reach the app with nothing generated by hand. The API caches for
  two minutes, and a phone keeps its copy for up to 30 minutes, checking for a newer
  one only when the bulletin opens, the app comes back to the front, or the week is
  switched; **Refresh** gets the new copy sooner
  ([Caching and refresh](operations/bulletin-automation.md#caching-and-refresh)).

### Printed bulletin (on paper)

- Staff open the roster spreadsheet and choose **Printed Bulletin → Create Word
  Doc…**. This is the only regular manual step. It makes a Google Doc, which staff
  can edit and download as a PDF when needed, then the Word copy that's printed
  ([Printed bulletin generation](operations/bulletin-automation.md#printed-bulletin-generation)).
- They pick the Sabbath, the congregation, and the layout. **Three layouts are
  supported today:**
  - **Queens**, regular worship;
  - **Queens**, Holy Communion;
  - **Brooklyn**, regular worship, including a weekly Sabbath Encouragement page.
    Brooklyn Communion is intentionally disabled.
- **`Printed*.gs`** renders a Google Doc with full names, cover art, and QR codes,
  and saves it to that congregation's Drive folder. Staff edit it if needed, then
  make the Word copy from it (step 3 of the dialog), which is printed and handed
  out at church.
- The printed layouts are separate from the app, so a layout can change, or a new
  congregation can be added, without an app release. Each layout lives in its own
  `Printed*.gs` file.

The Apps Script source lives in [`google-apps-script/`](../google-apps-script/) and
is deployed by GitHub Actions, or locally by developers with access to the
scheduling Shared Drive. The code runs in a standalone staff project, which serves
the bulletin API and which the spreadsheet uses as a library; the spreadsheet's own
script, in `google-apps-script/sheet/`, only builds the menus (#784). Details: [Bulletin Automation Operations](operations/bulletin-automation.md).

## Files not in this repository

The code in this repository isn't enough to run the system on its own. The files
below live in the church's Google Drive and are deliberately not committed: they are
private, copyrighted, or restricted branding. Anyone setting up a new copy of this
system, or recovering from lost Drive files, has to supply their own, along with
their own [credentials](#source-code-and-cicd).

### Bulletin inputs in Google Drive

| File | Used for | How the script finds it |
| --- | --- | --- |
| Master scheduling spreadsheet (`Sabbath Calendar`, `Weekly Data`, `Name Dictionary`, and `Leadership` tabs, plus the `Hymn Bank` that each open keeps) | Roster, sermon data, and full names and titles for print | The staff Apps Script project, through the sheet's menu script (#784); layout in [Bulletin Automation Operations](operations/bulletin-automation.md) |
| Church sketch image | Cover of the regular Queens and Brooklyn bulletins | The `CHURCH_SKETCH_IMAGE_FILE_ID` script property (or the older `BROOKLYN_BULLETIN_COVER_IMAGE_FILE_ID`), or else the Drive file ID in `PRINTED_BULLETIN_CONFIG.churchSketchImageFileId` |
| Last Supper image | Communion bulletin cover | `LAST_SUPPER_IMAGE_FILE_ID`, or else `lastSupperImageFileId` |
| SDA logo | Printed bulletin logo | `SDA_LOGO_IMAGE_FILE_ID`, or else `sdaLogoImageFileId`. Restricted branding: see [Branding & Trademark Policy](LEGAL_BRANDING.md) |
| QR placeholder image | Shown for a turned-on Zelle code when neither the file name nor the property finds it. The mobile app code stays blank instead | `qrPlaceholderImageFileId` |
| `mobile_app_qr_code_368x368.jpg` | The **Download Mobile App** QR code on every printed bulletin. Where it prints is in [The Sabbath School and Tithe & Offering footers](operations/bulletin-automation.md#the-sabbath-school-and-tithe--offering-footers). The bulletin prints no online-giving code: that's in the app (#833) | Exact file name in the QR code folder (below) outside the trash, then the `MOBILE_APP_QR_IMAGE_FILE_ID` property. Generated by the QR workflow from `scripts/bulletin-qr-codes.json` ([Admin Runbook](operations/admin-runbook.md#bulletin-qr-codes)) |
| `queens_zelle_qr_code_368x368.jpg` | Zelle QR code for Queens; Brooklyn has no Zelle slot. Whether it prints is in [Footer QR codes](operations/bulletin-automation.md#footer-qr-codes) | Exact file name in the QR code folder outside the trash, then the `ZELLE_QR_IMAGE_FILE_ID` property. Made by hand, not by the QR workflow |
| `sabbath_encouragement.pdf` | Source of the weekly Sabbath Encouragement page in the Brooklyn bulletin | Not read when printing: the script prints from a text snapshot in `SabbathEncouragement.gs`, and `SABBATH_ENCOURAGEMENT_SOURCE_FILE_ID` there records which Drive file it came from. A backup copy is in [`public/library/`](../public/library/sabbath_encouragement.pdf), which the app's library also opens. See [attribution and copyright](operations/sabbath-encouragement-copyright.md) and #248 |
| Output folders (all, Queens, Brooklyn) | Where generated bulletin Docs are saved | The `PHYSICAL_BULLETIN_QUEENS_FOLDER_ID` or `PHYSICAL_BULLETIN_BROOKLYN_FOLDER_ID` property, or else that congregation's folder ID in `PRINTED_BULLETIN_CONFIG`; the `PHYSICAL_BULLETIN_FOLDER_ID` property and the "all" folder are the last resort |

The IDs and property names are in
[`PrintedBulletin.gs`](../google-apps-script/PrintedBulletin.gs). A new
installation should upload its own files and set the script properties rather than
edit the IDs in code.

The QR codes live in one folder of their own shared drive: admins manage it, and
everyone else who makes bulletins is a viewer, so only admins can change a code.
The script searches only that folder (`qrImageFolderId`, or the
`PRINTED_BULLETIN_QR_FOLDER_ID` property), so a file with the same name elsewhere in
Drive is never printed. It searches through the Drive advanced service, enabled in
`appsscript.json`, because DriveApp's search doesn't find a shared drive's files
for its viewers. Keep exactly one file outside the trash with each QR code name in
that folder; [Bulletin QR codes](operations/admin-runbook.md#bulletin-qr-codes)
covers replacing one, including a code that was uploaded by hand.

## Church media

- The church's pictures, hymnal lookup charts, and copies of the Bible audio
  (Mandarin and Cantonese Chinese Union Version, and Spanish Reina-Valera 1909) are
  hosted in the church's media library on the North American Division's Adventist
  Connect platform (`newyorkchineseny.adventistchurch.org`, served from
  `assets.adventistconnect.org`). The files are stored on Wasabi (`us-east-2`,
  Northern Virginia), an S3-compatible object store that is separate from AWS,
  behind NAD's Cloudflare CDN. NAD or its WordPress host runs this, not the church.
- Most of the traffic is Bible audio. Hosting details and a scaling analysis are in
  [Adventist Connect media hosting](operations/adventist-connect-media.md).

Where the license allows it, the church aims to keep at least two copies of media it
depends on, on services it controls. This is best effort rather than a complete
backup of every file. Many sources don't permit separate copies, so the app relies
on them directly; see [Third-party APIs and websites](#third-party-apis-and-websites).

| Media | Primary | Other copies |
| --- | --- | --- |
| Mandarin CUV Bible audio (1,189 MP3s) | Adventist Connect, after HelloAO's copy | Google Drive backup; the app plays HelloAO's copy first, then this one, then the Internet Archive's, then Audio Power's ([#749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749)) |
| Cantonese CUV Bible audio (1,189 MP3s) | Adventist Connect, after HelloAO's copy | Google Drive backup; the app plays HelloAO's copy first, then this one ([#749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749)), and never WordProject's servers, which its terms don't allow without its approval |
| Spanish RV1909 Bible audio (1,189 MP3s) | Adventist Connect, after HelloAO's copy | Google Drive backup; the app plays HelloAO's copy first, then this one ([#770](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/770)), and never WordProject's servers, for the same reason |
| Word-by-word CUV Bible audio (1,189 MP3s) | Adventist Connect ([#935](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/935)) | [Public release](https://github.com/New-York-Chinese-Seventh-day-Adventist/public-media-backups/releases/tag/cuv-english-word-by-word), a private one, and a Google Drive backup; it can also be [made again](../scripts/word-by-word/README.md) |
| Church photos and hymnal lookup charts | Adventist Connect | Google Drive backup |
| Bulletin cover art, logo, QR codes | Google Drive | See [Files not in this repository](#files-not-in-this-repository) |

## App stores

The app is distributed through **Google Play** and the **Apple App Store**. The
church manages its listings through each store's publisher portal: **Google Play
Console** and Apple's **App Store Connect**. App Store Connect isn't a separate
store. It is where builds are uploaded, the listing is edited, and releases are
submitted for review before they appear on the App Store.

> [!IMPORTANT]
> **The app must stay free, and must never take money through the stores.** Both
> store accounts are registered to the church as a nonprofit on the `nyccsda.org`
> domain, and the Apple fee waiver depends on that status. Don't make the app paid,
> and don't add in-app purchases, subscriptions, ads, or anything else that earns
> money through Apple or Google. Giving stays outside the stores: the app only opens
> external donation links (AdventistGiving and donor-advised fund sponsors) in the
> browser, and may show the Zelle address, which is fine. The Zelle section stays
> hidden until the address can receive gifts (`SHOW_ZELLE_GIVING` in
> `constants/ExternalLinks.ts`, #392).

### Apple App Store

- The Apple Developer Program's $99 yearly fee is waived: the church applied for
  Apple's [nonprofit fee waiver](https://developer.apple.com/help/account/membership/fee-waivers/)
  with its own D-U-N-S number from Dun & Bradstreet (not the conference's). A church
  that meets the 501(c)(3) requirements is tax exempt without applying to the IRS
  ([IRS](https://www.irs.gov/charities-non-profits/churches-integrated-auxiliaries-and-conventions-or-associations-of-churches)).
  Apple Business Manager played no part; it's a separate service
  ([Apple Developer versus Apple Business Manager](operations/app-store-setup.md#apple-developer-versus-apple-business-manager)).
- The **Apple Developer** account that publishes the app is registered to
  **`technology@nyccsda.org`**, the shared Google Group address, not to a person.
  The other active administrators are added to the team with their own individual
  `nyccsda.org` church accounts. Builds are uploaded to TestFlight automatically,
  and releases are submitted in App Store Connect.
- Nonprofit status must be **resubmitted every year**. Apple sends a reminder about
  30 days ahead; the earlier answers are remembered, so it is mostly a matter of
  confirming and resubmitting. No payment method is on file, so a lapse means the
  app is removed, not that the church is charged.
- The signing certificates also expire every year. When they are renewed, update
  the matching GitHub secrets or the iOS build workflow will fail. The steps are in
  [Yearly Apple renewals](operations/app-store-setup.md#yearly-apple-renewals).

### Google Play

- The church has **one organization developer account**, created under the
  `nyccsda.org` domain. It paid the one-time $25 fee, so there is no recurring
  cost.
- Each IT administrator signs in to Play Console with their **own individual
  `nyccsda.org` church account**, added as a user of that organization account.
- Google Play requires organization accounts to verify their website. The website
  must first be registered in Google Search Console, where `nyccsda.org` is verified
  by a DNS TXT record (see [Cloudflare](#cloudflare)); verification is then
  requested from Play Console.
- Nothing needs renewing beyond keeping the app updated to meet Play's target API
  level requirements, which the weekly
  [store toolchain monitor](operations/admin-runbook.md#store-toolchain-monitor-alerts)
  warns about 120 days ahead.

## Google Cloud: free only

- To upload each release's AAB to Google Play automatically, the church created a
  Google Cloud project, `sda-church-app-play`, with a church `nyccsda.org` account.
  It exists only to hold the **Google Play service account** that GitHub Actions
  signs in as to upload to internal testing. It signs in **without a key**: GitHub
  vouches for the upload job, and Google returns a token that expires within an hour
  (Workload Identity Federation). The organization blocks key files, and there are
  none to store or leak.
- **Every setup step** (the project, APIs, service account, workload identity pool,
  OIDC provider and condition, IAM grant, Play Console access, GitHub secrets, and a
  final checklist) is in
  [Setting up the Google Play service account](operations/native-builds.md#setting-up-the-google-play-service-account).
- It was created for free and uses only free services. It also has **no billing
  account**, so there is no way for Google to charge the church.
  [Service limits and costs](operations/service-limits-and-costs.md#google-cloud-play-upload-service-account)
  records why, with Google's own statements.
- **Every IT administrator is an Owner** of the project, under **IAM & Admin → IAM**,
  so it doesn't depend on one account. When an administrator joins or leaves, update
  that list too.
- The [Workspace data export](operations/admin-runbook.md#downloading-it) is also
  downloaded with a Google Cloud tool, `gcloud`, from a bucket Google owns, with no
  project or billing account
  ([why](operations/service-limits-and-costs.md#google-workspace-and-drive)).

| What | Name | Notes |
| --- | --- | --- |
| Project | `sda-church-app-play` | No billing account |
| Service account | `play-upload` | In Play Console with only **Release apps to testing tracks**; it has no keys |
| Workload identity pool and provider | `github`, `sda-church-app` | Accept only this repository, by its numeric ID, in the `store-upload` environment on `main` |
| GitHub secrets | `GOOGLE_PLAY_WORKLOAD_IDENTITY_PROVIDER`, `GOOGLE_PLAY_SERVICE_ACCOUNT` | In the `store-upload` environment; neither is a key |

There's nothing to renew. The [Google Play upload sign-in](#google-play-upload-sign-in)
diagram shows each service an upload passes through. If an upload fails, the job
names the step, and
[Reading the result](operations/native-builds.md#reading-the-result) says what to check.

> [!CAUTION]
> **Never add a credit card or billing account to Google Cloud**, and never start its
> free trial, which asks for a card. The church will never need Google Cloud's paid
> services and shouldn't use them: the risk of a surprise bill is too high. If a
> screen asks for billing to continue, stop and ask the other administrators.

## Website: app.nyccsda.org

The app website is served by GitHub Pages from this repository's `gh-pages` branch,
which **Deploy Website and Tag** publishes after each merge to `main`. A Cloudflare
redirect rule sends `app.nyccsda.org` to it, keeping the path. Its real jobs are
four static pages in [`public/`](../public/):

- **Privacy policy** at `app.nyccsda.org/privacy-policy.html`, which both app stores
  require for the listings. It's the only copy: the app's **Privacy Policy** row opens
  it (#403), so a wording fix needs only a website deploy.
- **Legal disclaimer** at `app.nyccsda.org/legal.html`, the only copy too: the app's
  **Legal Disclaimer** row opens it (#412). The open-source notices stay in the app.
- **Support page** at `app.nyccsda.org/support.html`, the App Store's Support URL.
- **App download page** at `app.nyccsda.org/download`. The printed bulletin's mobile
  app QR code points here, and the page sends each phone to the right store link
  ([#237](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/237)).

How it's published, and the rules that keep these pages working, are in
[The app website](operations/admin-runbook.md#the-app-website-appnyccsdaorg).

The same Expo source can also be built as a Progressive Web App (PWA), and that
build is what GitHub Pages serves. It is a **maintained preview, not a release
channel**: it's kept working for testing and previews
([Web & PWA testing and preview](README.md#web--pwa-testing-and-preview)), but some
mobile features conflict with running as a PWA, so members use the native iOS and
Android apps, and it doesn't appear as a client in the diagrams.

## Third-party APIs and websites

The apps use these outside services without an account. "In app" means the app
downloads data from the service; "Link" means the app only opens the site in the
browser; "Build script only" means the app ships files a build script downloaded from it,
and never contacts it. The [external dependency monitor](operations/external-dependency-monitor.md)
checks nearly all of them daily, and the [status page](operations/status-page.md)
checks the audio hosts, HelloAO's Bible text and the bulletin API a few times a day
([how often](operations/status-page.md#how-often-it-checks)).

**HelloAO is a top-level dependency.** Most of the Bible comes from it: the English
text and every book list the app ships with, the English narrators (their only
source), the Mandarin, Cantonese and Spanish recordings, played from HelloAO first
([#749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749), [#770](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/770)), the verses the printed bulletins fetch, Sabbath Encouragement's
included, and the list Today's Verse is chosen from, which ships with the app ([#858](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/858)). Each new language starts from what HelloAO has ([#241](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/241)). The church's
copies on Adventist Connect are the Mandarin, Cantonese and Spanish recordings'
fallback, and the word-by-word recording's only source for now. Hosting a new
recording there instead is only a short-term step, if a launch is an emergency; see
[Adventist Connect media hosting](operations/adventist-connect-media.md).

| Area | Provider | Host | Used for | How |
| --- | --- | --- | --- | --- |
| Bible | HelloAO | `bible.helloao.org`, `audio.bible.helloao.org` | English BSB audio, the Mandarin and Cantonese CUV audio and the Spanish RV1909 audio (each tried first), and Bible verses on the printed bulletin; the source of the English text (the BSB), the book lists and the verse of the day list the app ships with | In app and Apps Script |
| Bible | fetch(bible) | `v1.fetch.bible` | The source of the Reina-Valera 1909 and original-language texts the app ships with | Build script only |
| Bible audio | Adventist Connect | `assets.adventistconnect.org` | The church's copies of the Bible audio: Mandarin and Cantonese CUV and Spanish RV1909, each tried after HelloAO's | In app |
| Bible audio | Internet Archive | `archive.org` | Mandarin CUV audio, third source | In app |
| Bible audio | Audio Power | `theaudiopower.com` | Mandarin CUV audio, fourth source; also where the church's Mandarin copies came from, with its owner's permission | In app |
| Bible audio and text | WordProject | `wordproject.org` | Source of the church's Cantonese and Spanish copies ([how they were uploaded](operations/adventist-connect-media.md#updating-the-audio-manifest)), credited under each chapter; and of the 1919 Chinese Union Version text the app ships with, built from its download by `scripts/build-cuv-1919.mjs` | Link and build script only |
| Bulletin | Church Apps Script | `script.google.com` | Digital bulletin JSON | In app |
| Bulletin | Google Sheets | `docs.google.com` | The [scheduling roster](#printed-and-digital-bulletin) the bulletin is made from, which Google opens only for signed-in `nyccsda.org` accounts. The app doesn't open it (#553) | Apps Script |
| Sabbath School | Adventech | `sabbath-school.adventech.io`, `sabbath-school-pdf.adventech.io`, `sabbath-school-resources-media.adventech.io` | Children's lesson catalogs (API), both Adventech quarterlies and Alive in Jesus books, and their lesson PDFs; adult lessons (reader); the week's adult lesson title for the bulletin, in the app and the printed bulletin (API) | In app and link |
| Sabbath School | Alive in Jesus | `aliveinjesus.info` | Children's age-group websites, opened when this week's lesson isn't found; Babies resources | Link |
| Sabbath School | Adventist Mission | `adventistmission.org` | The Mission Spotlight page with this week's mission video, in Spanish for Spanish readers and in English otherwise | Link |
| Sabbath School | YouTube (CHTV 希望電視台) | `youtube.com` | For Chinese readers, the channel's feed, to find the week's Mandarin mission video (聖工剪影), which opens in YouTube | Feed and link |
| Library | Chinese Union Mission | `read.sdabible.org`, `api.sdabible.org`, `cms.sdabible.site` | For Chinese readers: Ellen G. White's Chinese editions and 14 other Chinese books, opened in the Mission's online reader (link), with their cover thumbnails (in app) | In app and link |
| Library | EGW Writings | `a.egwwritings.org`, `text.egwwritings.org` | Book covers (in app); reading in English and Spanish (link) | In app and link |
| Library | Project Gutenberg | `gutenberg.org` | Public-domain Christian classics | Link |
| Library | Internet Archive | `archive.org` | Scans of public-domain books, such as *The Bruised Reed* and *Pastor Hsi* | Link |
| Library | HathiTrust | `babel.hathitrust.org` | The 1869 Chinese *Pilgrim's Progress* (天路歷程), for Chinese readers | Link |
| Library | Chapel Library | `chapellibrary.org` | The Spanish *Pilgrim's Progress*, for Spanish readers | Link |
| Hymns | zgaxr | `m.zgaxr.com` | Chinese 505, 506, and 707 hymnal sheet music | Link |
| Hymns | Hymns for Worship | `hymnsforworship.org` | English SDA Hymnal (1985) sheet music | Link |
| Hymns | Chinese Union Mission | App Store, Google Play | 506 hymnal app store pages | Link |
| Hymns | YouTube | `youtube.com` | 506 hymnal recordings from Chinese Hope TV's playlist; piano accompaniments for the English hymnal, from the SDA Hymnal channel's playlist, and for the 505 hymnal, credited to the Auckland Chinese Adventist church | Link |
| Printed bulletin | Sunrise-Sunset API | `api.sunrise-sunset.org` | Sunset times on the printed Queens and Brooklyn bulletins (Apps Script only; the app calculates its own) | Apps Script |
| Media | YouTube | `youtube.com` | Livestream and sermon archive | Link |
| Media | Spotify | `open.spotify.com` | Sermon and class audio archive | Link |
| Media | Zoom | `zoom.us` | Online class | Link |
| Giving | AdventistGiving | `adventistgiving.org` | Online giving | Link |
| Giving | Fidelity Charitable, DAFgiving360, Vanguard Charitable | `charitablegift.fidelity.com`, `dafgiving360.org`, `vanguardcharitable.org` | Donor-advised fund grants: Fidelity Charitable's sign-in, then a grant with the church already chosen by EIN; the others' home pages (`DAF_SPONSORS` in `constants/ExternalLinks.ts`, #646) | Link |
| Church | GNYC, Atlantic Union, adventist.org | `gnyc.org`, `atlantic-union.org`, `adventist.org` | Conference, union, and beliefs pages | Link |
| Church | Google Maps | `google.com/maps` | Directions to each church location | Link |

Only the Bible audio has copies the church controls ([Church media](#church-media));
for everything else, the feature stops working if the provider goes away. Licensing is
in [Legal, Licensing & Privacy](LEGAL.md), and costs, limits, and load are in
[Service Limits and Costs](operations/service-limits-and-costs.md).

> [!WARNING]
> **The Chinese hymnals depend on a single site in mainland China, with no copy the
> church controls.** The Chinese 505, 506, and 707 hymn links open sheet-music pages
> on `m.zgaxr.com`, a Chinese Adventist website hosted in Zhejiang Province. Online
> religious content in China is tightly regulated, so the site could be taken down
> or changed without notice. The app stores only hymn numbers, titles, and page IDs,
> not the sheet music, so if the site goes away the Chinese hymnals stop working
> until the church has its own copy. The dependency monitor would show the failure,
> but there is no fallback. Keeping a copy, subject to a copyright review, is
> tracked in [#260](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/260).

## Payment methods

**Cloudflare is the only service with a card on file**, and only to renew the domain.
Nothing else in this architecture has a payment method, so nothing else can charge
the church. Keep it that way where possible: when a new service asks for a card,
choose a free one instead. A subscription the church decides it needs goes on the
same capped card, below. Nothing else in the Cloudflare account costs money, and
anything added there must stay on a free plan that fails at its limits instead of
billing.

**Every card on file is a credit card with a hard limit, about $200–300 for now.**
That covers every service the church pays for, which today is only the domain, and
any subscription the church adds later. The limit is set from what the card pays:

- **Ten years of the domain at its current price,** the longest renewal, so no
  renewal is ever declined and the domain can't lapse. That's about $110 today, at
  about $11 a year as of 2026 ([why](operations/admin-runbook.md#why-only-the-domain-costs-money)).
  Don't set the limit just above one year's renewal: a price rise or a longer
  renewal would be declined.
- **Plus a year of every other subscription on the card, and a buffer** for the ones
  the church may add. Today there are none, so the buffer is why the limit is
  $200–300 for now.
- **Re-set the limit when either changes:** when the domain's price changes, or a
  subscription is added or dropped, work it out again from these two lines and ask
  the bank to change it.
- **The limit caps the damage** if the card number leaks or someone misuses an
  account that holds it, as long as the bank declines any charge over the limit.
  Ask the bank for that: without it, a bank may approve an over-limit charge and
  only waive the fee ([Regulation Z §1026.56](https://www.consumerfinance.gov/rules-policy/regulations/1026/56/)). A credit card's charges can also
  be disputed with the bank before any church money leaves the account.
- **Use a card whose limit is its own,** kept only for the church's paid services,
  not one with a larger limit that is also used for everyday spending.

How to set it up and check it each year:
[The Cloudflare account and domain](operations/admin-runbook.md#the-cloudflare-account-and-domain).

| Service | Payment method | Why |
| --- | --- | --- |
| Cloudflare | **A credit card with a hard limit, about $200–300 for now** | Renews `nyccsda.org`, about $11 a year as of 2026. DNS, the app website redirect, HTTPS, and attack protection are on the Free plan, at no charge ([why](operations/admin-runbook.md#why-only-the-domain-costs-money)). See [keeping the card safe](operations/admin-runbook.md#the-cloudflare-account-and-domain). |
| Apple Developer | None | The $99 yearly fee is waived for the church. |
| Google Play | None | The one-time $25 registration is paid; nothing recurs. |
| Google Cloud | None, and no billing account | See [Google Cloud: free only](#google-cloud-free-only). |
| Google Workspace | None | Workspace for Nonprofits: email, Drive, and Apps Script. |
| GitHub | None | Free for public repositories, Actions included. That covers the [status page](operations/status-page.md)'s repository too. |
| Every API and website in [Third-party APIs and websites](#third-party-apis-and-websites) | None | Free, and used without an account. |

## Upkeep calendar

| When | What | If missed |
| --- | --- | --- |
| Yearly (GitHub opens an issue 60 days ahead) | Renew the Apple Developer membership and resubmit nonprofit status | App removed from the App Store |
| Yearly (GitHub opens an issue 60 days ahead) | Renew the Apple Distribution certificate and provisioning profile, update GitHub secrets, and record the new dates; see the [renewal checklist](operations/app-store-setup.md#renewal-checklist) | iOS builds fail; app can't be updated |
| First Monday of January (GitHub opens the [yearly checkup](operations/admin-runbook.md#yearly-checkup) issue, due February 28) | Work through the checklist: the rows below marked "in the checkup", and a re-read of this page and [Service limits and costs](operations/service-limits-and-costs.md) | A card expires, a bill starts, or an account can't be recovered, unnoticed |
| Yearly (in the checkup) | Check the Cloudflare card hasn't expired, and that its hard limit still covers ten years of the domain at this year's price plus every other subscription on it, with a buffer; check the domain's paid-through date, that billing lists only the domain, and that the Free plan still covers the rest | Domain renewal fails, or a charge appears |
| Whenever the domain's price changes, or a subscription is added to or dropped from the card | Re-set the card's [hard limit](#payment-methods) to match | A renewal is declined, or the card risks more than it needs to |
| Yearly (in the checkup) | Confirm the Google Cloud project for Play uploads (`sda-church-app-play`) still has no billing account, and that no other service has gained a [payment method](#payment-methods) | A billing account added by mistake would let Google charge the church |
| Yearly (in the checkup), and whenever an administrator joins or leaves | Review administrator access and recovery details on every system, including the GitHub alert assignees (`APPLE_SIGNING_ALERT_ASSIGNEES`, `MONITOR_ALERT_ASSIGNEES`) | An account can't be recovered, or reminders go to someone who left |
| Yearly (in the checkup), and when someone leaves a role | Check who can edit the bulletin spreadsheet, and so its Apps Script ([why](operations/admin-runbook.md#apps-script-edited-outside-git)) | Someone who no longer needs it can still change the bulletin's code |
| Yearly (in the checkup) | Check the Faith Comes By Hearing key is still in the IT Admin shared drive, and still needed ([#241](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/241)) | The key is lost before the app needs it |
| Yearly (in the checkup) | Check [Google Play's](operations/app-store-setup.md#yearly-google-play-upkeep) contact email and phone still work, the D-U-N-S record, payments profile and website agree, and no policy or declaration prompt is waiting | Releases can be blocked |
| Yearly (in the checkup) | Check Google Workspace for Nonprofits still includes Apps Script at no charge, and its quotas still fit the bulletin ([why](operations/bulletin-automation.md#why-this-architecture)) | The bulletin starts to cost money, or its requests fail |
| First Monday of January, April, July, and October (GitHub opens the [Google Workspace backup](operations/admin-runbook.md#google-workspace-backups) issue, due at the end of the next month) | Export all of the church's Workspace data and copy it onto two separate drives, off Google | If the account is suspended or taken over, its email and files are gone |
| After each church officer election, and whenever a pastor or elder starts or leaves | [Update the `Leadership` tab](operations/admin-runbook.md#updating-pastors-and-elders) of the bulletin spreadsheet | The printed bulletin titles the wrong people, or the wrong pastor leads Communion |
| Weekly (automated; GitHub opens an issue 120 days ahead) | Store toolchain monitor: raise the Android target API level or the Xcode version when Google Play or App Store Connect requires it | The store rejects uploads, so the app can't be updated |
| Yearly (in the checkup) | Check that [HelloAO](operations/service-limits-and-costs.md#helloao)'s terms still let the app keep what it downloads, that it still serves the recordings the app plays from it, and whether WordProject has answered about its recordings ([#769](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/769)) | A change at the app's main Bible source goes unnoticed |
| Yearly (in the checkup) | Open **This Week's Mission Video** in English and in Spanish, and in Chinese once the phone has found CHTV's video ([why](operations/external-dependency-monitor.md#what-the-monitor-cant-check)) | The button opens a moved or wrong page, and the monitor can't tell |
| Yearly (in the checkup) | Check the [status page](operations/status-page.md#upkeep) still updates, its checks still match the app, and its GitHub App is installed only on its own repository | The status page stops checking, unnoticed |
| Yearly (in the checkup) | Check the scheduled workflows are still enabled under **Actions** ([Maintenance releases](operations/admin-runbook.md#maintenance-releases)) | The monitors and reminders stop, and nothing says so |
| Weekly (automated; GitHub opens an issue and a version pull request 45 days after `main`'s last commit) | Ship a [maintenance release](operations/admin-runbook.md#maintenance-releases) | GitHub turns the scheduled workflows off after 60 days without activity ([GitHub's docs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows)) |
| Daily (automated) | External dependency monitor | Opens an issue; see the runbook |
| A few times a day (automated; [set to hourly](operations/status-page.md#how-often-it-checks)) | [Status page](operations/status-page.md) | Opens an issue in the status repository while a service is down; see [Alerts](operations/status-page.md#alerts) |
| Weekly (automated) | [Expo doctor monitor](operations/admin-runbook.md#expo-doctor-monitor-alerts): take Expo's SDK patch releases | Bug fixes are missed, and a later update has to take many releases at once |
| Daily (automated; GitHub comments 30 and 7 days ahead, and once overdue) | [Due-date reminders](operations/admin-runbook.md#due-date-reminders) on issues with a `Due:` line | A deadline in an issue passes unnoticed |

Each issue these workflows open has the **maintenance** label and starts with a
Priority; see [Maintenance issues](operations/admin-runbook.md#maintenance-issues).

## Governance principles

- **Apply for nonprofit status** wherever a provider offers it, using the church's
  own EIN and D-U-N-S number rather than the conference's.
- **HelloAO first for the Bible's text and audio**, wherever it has them. It's free,
  needs no account, and [its terms](https://bible.helloao.org/docs/) let the app keep
  what it downloads ("Cache, store and download without expiry"). The church hosts its
  own copies as a fallback, or for a short time if a launch is an emergency (see
  [Third-party APIs and websites](#third-party-apis-and-websites)).
- **Free services only**, apart from small necessities such as the domain, which go
  on a [card with a hard limit](#payment-methods), about $200–300 for now. **Never
  add a payment method to a service that bills by usage**, such as
  [Google Cloud](#google-cloud-free-only): a surprise bill is too great a risk.
- **Two-factor authentication for every user, everywhere**, including on the
  personal accounts that sit at the root of account recovery. Don't allow SMS or
  phone-call codes, which SIM swapping and number porting can intercept. Use an
  authenticator app, passkeys, or security keys.
- **Every administrator is a super administrator on every system**, so no single
  person is a point of failure.
- **Hand over access by granting it**, never by sharing passwords.
- **Register accounts to a shared group address** such as `technology@nyccsda.org`,
  not to one person, so the mail history outlasts any one administrator.

Review this page when a service is added or removed, and at least once a year.
