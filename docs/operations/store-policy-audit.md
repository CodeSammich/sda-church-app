# Google Play and App Store policy audit

> **Status, October 2026.** This is a record of the September 12, 2026 review, kept for
> its reasoning. Since its September 29 status update below, 0.43.0 and 1.0.0 have
> followed; 1.0.0 is the first public release, and it is being submitted to both
> stores. The live topics now have their own docs:
>
> - **What each console asked, and the answers given:**
>   [App Store Connect answers](app-store-connect-answers.md) and
>   [Google Play Console answers](play-console-answers.md).
> - **Listing text, reviewer notes, and screenshots:** [Store listings](store-listing.md).
> - **Store accounts, app records, signing, and yearly upkeep:**
>   [App Store and Google Play setup](app-store-setup.md).
> - **Checks on real phones before each release:** the runbook's
>   [Device checks before release](admin-runbook.md#device-checks-before-release).
> - **The privacy policy:** [LEGAL.md](../LEGAL.md#privacy-policy).

Audited September 12, 2026 against the repository at version `0.36.0` and the
current official store guidance. This is a release-readiness review, not legal
advice or a guarantee of approval. Store reviewers evaluate the submitted binary,
metadata, declared data practices, and the legal entity behind the submission.

## Result

The app has no obvious prohibited religious content, malware behavior, advertising,
user accounts, chat, or user-generated posting. Its native Bible reader, local
preferences, bulletin, sharing, audio playback, and church features provide a
substantial app experience rather than a simple web wrapper.

It should not be submitted until the release owner completes the confirmation items
below, especially the donation recipient, public privacy URL, and content-rights
records.

## Status, September 29, 2026

Both store listings are set up for the first submission, 0.42.0. Of the confirmations
below, only the donation recipient is still open.

| Item | Status |
| --- | --- |
| [1. Nonprofit identity and donation flow](#1-nonprofit-identity-and-donation-flow--release-blocker) | **Open.** Someone who handles the church's finances confirms the recipient and the AdventistGiving page. |
| [2. Privacy URL and declarations](#2-privacy-url-and-declarations--release-blocker) | Done. The privacy policy is live, and every answer is recorded in [App Store Connect answers](app-store-connect-answers.md) and [Google Play Console answers](play-console-answers.md). |
| [3. Rights](#3-content-image-audio-and-trademark-rights--release-blocker) | Done for this release: photo consents and the Bible audio approval are on file. Follow-up: written confirmation for the Adventist name and logo. |
| [4. Children and age](#4-children-and-age-declarations) | Done. A general church app for 13 and over, not a kids app; rated Everyone and 4+. |
| [5. Permissions](#5-permissions-and-native-behavior) | Declared: no advertising ID; media playback for Bible audio; user-initiated jobs and notifications for its downloads (#611, #610); the same notification permission for the announcements' notice, with a background check that needs no declaration (#709). After the first production upload, check Play Console's permission list for the bundle shows no storage, overlay, or Wi-Fi state permissions. |

The final gate's last step, testing the signed builds on physical devices, is under way.

## Google Play create-app declarations

The Play Console create-app flow asks the organization to acknowledge the [Developer
Program Policies](https://play.google.com/about/developer-content-policy.html), accept
the [Play App Signing Terms of Service](https://support.google.com/googleplay/android-developer/answer/9842756),
and acknowledge [US export-law compliance](https://support.google.com/googleplay/android-developer/answer/113770?hl=en).
These are account-owner acknowledgements and legal/contractual certifications; this
technical audit cannot accept them on the church's behalf.

### Developer Program Policies

The code review found no obvious policy violation: the app is a free church/community
utility with substantial native functionality, no ads, no accounts, no public user
posting, no deceptive device features, and no in-app digital purchases. The final
account owner may acknowledge this declaration after confirming that the submitted
binary, store listing, privacy disclosures, external links, permissions, and rights
records remain accurate. Google requires the listing and declarations to describe the
actual submitted app, not merely the source repository.

### Play App Signing

For this new Android App Bundle, accept the terms and use Google-managed Play App
Signing unless the church has a documented reason to manage or reuse an existing app
signing key. Google then signs the APKs delivered to users; the direct native build keeps
an upload key used to submit bundles. Store the upload keystore and credentials in the
church's secret-management system and never commit them to the repository. The Play
Console administrator must accept the terms and confirm the selected key arrangement.

### US export laws

The app source contains no custom cryptography, VPN, proxy, security, or encryption
feature. It makes ordinary HTTPS requests; the only direct `node:crypto` uses are in
build and maintenance scripts (SHA-256 hashes in `scripts/download-cuv-audio.mjs` and
`scripts/render-docs-diagrams.mjs`, and certificate dates in
`scripts/check-apple-signing-expiry.cjs`) and tests, not in the app. The
iOS configuration also declares `usesNonExemptEncryption: false`. This evidence is
consistent with a normal mass-market app using platform/network encryption, but it is
not a legal export classification. The authorized organization representative should
confirm that the final binary is authorized for export and that no additional
restricted encryption or destinations have been introduced. Recheck this declaration
if the app later adds custom cryptography, VPN/security functionality, or another
encryption-dependent SDK.

The optional advance-notice contact is not indicated for this ordinary church app; it
is not a substitute for completing the required declarations. Google states that its
export page is general information rather than legal advice.

## Changes made in this audit

- Added a public privacy policy at `https://app.nyccsda.org/privacy-policy.html` for
  the Apple App Store metadata field and Google Play listing.
- Expanded the in-app and repository privacy disclosures to cover local storage,
  network metadata, external services, donation processing, device sensors,
  retention, and the absence of accounts.
- Marked the donation link as an external donation portal and removed the unconditional
  “all donations are tax-deductible” claim. Restore a more specific statement only
  after the church verifies the legal recipient and tax language.
- Blocked legacy Android storage and overlay permissions that are not needed by the
  app. Verify the merged permissions in the final release AAB after prebuild.

## Required confirmations before submission

### 1. Nonprofit identity and donation flow — release blocker

The organization must confirm all of the following:

- The developer account and the organization receiving donations are the same legal
  entity, or the relationship is clearly disclosed.
- The recipient is actually tax-exempt and authorized to issue any receipt promised
  to donors. The app must not claim that every contribution is deductible unless the
  church’s tax adviser confirms that wording.
- The AdventistGiving destination is current, secure, and controlled or authorized by
  the receiving organization.

Current code opens `https://adventistgiving.org/donate/AN48CO` in the in-app browser
(Safari View Controller on iOS, a Custom Tab on Android), like every website link since
1.3.2. That still counts as giving outside the app: App Review's guideline 3.2.2 rejections
tell developers to "provide a link to your website that launches the default browser or
SFSafariViewController" for donations ([forum report](https://developer.apple.com/forums/thread/799549)).
The app doesn't collect card or bank information, or ask for an amount, and doesn't
unlock content or features in exchange for a contribution. Don't add an amount or email
form before the link, because that collection is what gets apps rejected.

Google’s [Payments policy](https://support.google.com/googleplay/android-developer/answer/9858738)
says Google Play Billing must not be used for tax-exempt donations. Apple permits
fundraising by an approved nonprofit directly in an app only when the campaign meets
the guidelines, explains how funds are used, provides appropriate tax receipts, and
offers Apple Pay. Apple’s [Apple Pay for Donations guidance](https://developer.apple.com/apple-pay/nonprofits/)
also requires nonprofit approval before enabling a “Donate with Apple Pay” button.

Therefore, keep the current flow external unless Apple approves the nonprofit and the
team intentionally implements Apple Pay. Do not add a native payment form, Stripe
checkout, PayPal checkout, or donation-linked digital benefit without a fresh payments
review. The app must remain free if it is asking users to donate outside the app.

### 2. Privacy URL and declarations — release blocker

Set the following in both consoles:

- Privacy policy URL: `https://app.nyccsda.org/privacy-policy.html`
- Ads: No, while the binary contains no ad SDK or ad network.
- Account creation/sign-in: No.
- App review access: No credentials required; all ordinary features are available
  without login.

Google requires an active privacy policy in the listing and in the app when sensitive
data or permissions are involved, and requires accurate [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469)
answers. Apple requires the privacy URL in App Store Connect and an easily accessible
privacy link in the app; its [App Privacy guidance](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy)
also requires disclosure of third-party partners’ practices.

Before publishing Data safety/App Privacy answers, confirm the actual retention and
logging practices of the bulletin endpoint, hosting/CDN, Bible services, cover
services, audio hosts, and donation provider. The app sends no GPS
coordinates from the device, but external services can still receive ordinary request
metadata such as IP address, user agent, request path, and time.

The app currently stores preferences, saved verse references, Bible selections, and
privacy-filtered bulletin data locally. It does not create an account or sync a
personal profile. If a future release adds analytics, crash reporting, push
notifications, login, personalized recommendations, or payment history, update the
policy and both stores’ declarations before release.

### 3. Content, image, audio, and trademark rights — release blocker

Keep a private rights file outside the repository or in the church’s document system
covering:

- authorization to use the Seventh-day Adventist name, logo, colors, and any official
  church marks in the app icon, screenshots, and listing;
- permission or a defensible license for the church building, staff, ministry, and
  event photos, including consent for identifiable people where appropriate;
- permission for the Chinese Union Version audio and the exact right to stream it
  from each current host; the repository records an Audio Power approval in issue
  #134, but that approval should be retained with the release records, along with
  the WordProject terms the Cantonese audio relies on;
- licenses and attribution for every Bible edition, font, cover image, hymn metadata,
  and source-site link; and
- any permission required from HymnsForWorship.org, zgaxr.com, EGW Writings, or the
  relevant publishers for the app’s current metadata, thumbnails, and navigation.

**Photos of people, confirmed September 2026:** everyone who can be recognized in the
app's photos gave written consent by message: the two people on Meet Our Team, and the
leader at the front of each fellowship photo on the Fellowship page. Screenshots of
the messages are in the church's **IT Admin** shared drive in Google Drive, open only
to IT administrators, not in this repository. Other people in the fellowship
photos appear mostly from behind or in profile. Get written consent before adding a
photo of anyone else, and keep people out of store screenshots.

**The other rights, reviewed September 2026.** None of these blocks the first release;
the logo confirmation is a follow-up.

- **Chinese Union Version audio:** Audio Power's written approval (issue #134) is on
  file. Keep a copy with the photo consents in the IT Admin shared drive.
- **Cantonese and Spanish audio:** the app relies on WordProject's published terms,
  quoted in [WordProject Cantonese audio](../LEGAL.md#wordproject-cantonese-audio) and
  [WordProject Spanish audio](../LEGAL.md#wordproject-spanish-audio-reina-valera-1909),
  with dated copies of the pages in [`docs/rights-records/`](../rights-records/). A PDF
  of the terms pages and the notice sent to WordProject are in the IT Admin shared
  drive.
- **Adventist name and logo:** used as an organized member congregation, which the
  church's identity guidelines provide for (see [Branding & Trademark Policy](../LEGAL_BRANDING.md)),
  but there's no written confirmation yet.
  Ask the conference's communication department to confirm the church may use them in
  its app, and file the reply. App Review can ask for proof that an app is authorized
  to use a well-known organization's name and logo.
- **Hymn and book sites:** links to public pages need no permission, and hymn titles and
  numbers are facts. Two things go further. The app bundles six hymnal cover images
  (`assets/images/hymnals/`) to identify the books, and the Library shows cover
  thumbnails loaded from EGW Writings, which the Ellen G. White Estate runs. Both are
  low risk; if a publisher objects, replace its covers with text tiles or the app's own
  art.

Apple’s [Intellectual Property guideline](https://developer.apple.com/app-store/review/guidelines/)
requires that app content be created by the developer or licensed for use. Google’s
content policies similarly apply to content displayed by the app and content reached
through app links. Public availability of an image, audio file, score, or webpage is
not itself a redistribution license.

The app’s external-service controls use unmodified official YouTube and Spotify icon
assets for clickable controls that open fixed HTTPS destinations. Zoom remains a generic
video icon because the current Zoom terms grant logo rights in narrower partner and SDK
contexts. The service names and fixed HTTPS links identify the destinations truthfully,
while the app does not embed, proxy, download, or reproduce those services’ content.
Provider assets are not used in the app icon or as the app’s own branding. Re-review any
future logo, screenshot, metadata, or embedded service surface under the provider’s
current brand terms.

### 4. Children and age declarations

The app includes children’s ministry and child-friendly religious library content,
but the code does not show a child account or child-directed data collection. Unless
the church intends the primary audience to be children, describe the app as a general
church/community app and do not use “For Kids” or “For Children” in the store name,
subtitle, screenshots, or description.

Complete Google’s [target-audience and content-rating](https://support.google.com/googleplay/android-developer/answer/9859655)
questionnaire and Apple’s age-rating questionnaire from the actual final content.
If the product is submitted as a children’s/Kids Category app, the external links,
giving flow, third-party services, and parental-gate requirements need a separate
review. Apple’s Kids Category rules restrict links and purchases unless placed behind
a parental gate.

### 5. Permissions and native behavior

The intended release permissions are audio playback and the Android media foreground
service needed for background playback, and `RUN_USER_INITIATED_JOBS` and
`POST_NOTIFICATIONS` for offline Bible audio's downloads (below). Since #611, offline Bible audio downloads go on
with the phone locked, with no foreground service of the app's:

- **Android 14 and later:** the app's own user-initiated data transfer jobs, which need
  `RUN_USER_INITIATED_JOBS`, a normal permission Android grants at install, with no Play
  Console declaration (it's not a foreground service type). Android doesn't hold them to
  the hour's quota it puts on an app's background jobs.
- **Android 13 and lower:** Android's `DownloadManager`, a system service, which adds no
  permission.
- **Notifications (#610):** `POST_NOTIFICATIONS`, asked for only when a long download
  starts, with the app's own explanation first, or when the member turns on Offline Bible Audio →
  Download notifications; never at launch. They're made on the
  phone, about that download only; no push service, token, or server is involved, so
  Data safety and App Privacy don't change. The iPhone asks iOS the same way, for a word
  when a download is done. See [Notifications](../UI_UX.md) in the UI rules.
- **Announcement notifications (#709):** the same `POST_NOTIFICATIONS`, asked for only when
  the member turns on Announcement notifications, never at launch. The notice is made on
  the phone, with the week's announcements on Friday morning, once a week at most. Its
  background check is WorkManager work on Android, with an inexact alarm, and the
  `processing` background mode on iOS, from `expo-background-task`; none adds a
  permission or a declaration
  ([Play Console answers](play-console-answers.md#when-to-revisit)).

None of this collects anything. The app does not request camera, microphone, location,
contacts, or photos. The Android generated project previously
contained legacy storage and `SYSTEM_ALERT_WINDOW` entries inherited from dependencies;
`app.json` now blocks them. It also blocks `ACCESS_WIFI_STATE`, which `expo-network`
declares only for reading Wi-Fi details; the app uses it just to learn when the
connection comes back, through the network-state permission the app already had. After generating the release project, inspect the merged
manifest and Play Console permission report to confirm they are gone.

Background audio is tied to the app’s Bible-audio feature and is an appropriate use of
background execution. The checks to run on signed builds on physical devices are in
the runbook's [Device checks before release](admin-runbook.md#device-checks-before-release).

## Final gate

Before uploading either store binary:

1. Verify the legal recipient and all tax/donation copy.
2. Publish and test the public privacy URL over HTTPS.
3. Complete Google Data safety, target audience, content ratings, and ads declarations.
4. Complete Apple App Privacy, age rating, category, copyright, and export-compliance
   declarations.
5. Verify content/brand/photo/audio permissions and remove anything not cleared.
6. Generate the native projects and inspect the release manifest/entitlements.
7. Run `npm run check`.
8. Test signed iOS and Android builds on physical devices before submission; see
   [Device checks before release](admin-runbook.md#device-checks-before-release).
