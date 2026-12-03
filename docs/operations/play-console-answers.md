# Google Play Console answers

The answers the church gave in Play Console's **App content** and **Store settings**
pages for the first submission, on September 29, 2026, with version 0.42.0. Each
answer says why it's right for the app and what would change it. The listing text
itself is in [Store listings](store-listing.md), and the policy reasoning behind
these answers is in the [store policy audit](store-policy-audit.md).

When a release changes what the app does, check [When to revisit](#when-to-revisit)
and update both Play Console and this page.

## Contents

- [Content rating](#content-rating)
- [Target audience](#target-audience)
- [Ads and app access](#ads-and-app-access)
- [Data safety](#data-safety)
- [Advertising ID](#advertising-id)
- [Foreground service](#foreground-service)
- [Category and tags](#category-and-tags)
- [Store listing assets](#store-listing-assets)
- [When to revisit](#when-to-revisit)

## Content rating

The IARC questionnaire, category **All Other App Types**. These answers should give
the lowest rating (ESRB Everyone, PEGI 3).

| Question | Answer | Why |
| --- | --- | --- |
| Downloaded App: ratings-relevant content in the app package | No | The package holds the app's interface, images, fonts, and Bible text. Scripture is plain religious text (see Violence). Bible audio, the bulletin, and library content load over the network. |
| User Content Sharing | No | There's no chat, posting, or accounts. Sharing a verse uses the phone's share sheet and hands off to another app, so it isn't native interaction. |
| Online Content | Yes | The bulletin, Bible audio, Sabbath School lessons, and library covers load after install. |
| Violence | No | Scripture describes violent events, but only as plain religious text, with no graphic images or video. Bible apps answer this way. |
| Sexuality | No | Same reasoning as Violence. |
| Language | No | |
| Controlled Substance | No | |
| Promotion or Sale of Age-Restricted Products or Activities | No | |
| Shares the user's precise location with other users | No | The app has no location permission. |
| Purchase of digital goods | No | The giving button opens AdventistGiving in the in-app browser and unlocks nothing. |
| Cash rewards, gift cards, crypto, or NFTs | No | |
| Web browser or search engine | No | Each website link opens its own page in the in-app browser, a Custom Tab: the phone's browser, shown over the app. The app opens no WebView, and has no address bar or web search of its own. |
| Primarily news or educational | No | It's a church community app. |

Since 1.4.0 the Bible text ships inside the app package, which moves it under
**Downloaded App**; the same reasoning as Violence keeps that answer No, so no answer
changed.

## Target audience

- **Target age groups:** 13–15, 16–17, and 18 and over. Nothing under 13.
- **Could the store listing unintentionally appeal to children?** No.

The target age is who the app is designed for: the church's members. Choosing any
group under 13 puts the whole app under Google's
[Families policy](https://support.google.com/googleplay/android-developer/answer/9893335),
with its extra review of every SDK, service, and external link, including the giving
button. The audit's [item 4](store-policy-audit.md#4-children-and-age-declarations)
recommends the same.

The Sabbath School page's children's section doesn't change this. It lists lessons by
age with Students and Teachers tabs, for parents and teachers. Tapping a lesson
downloads its publisher's PDF and opens it in the phone's own PDF viewer, not in the
app's screens (#529); an age group with no PDF this week opens its Alive in Jesus
website. If the app ever shows lesson content in its own screens, revisit this answer.

Play shows a notice that 13–15-year-olds count as children in some countries, and
offers a neutral age screen. The app needs no screen because it complies as a whole:
its content is rated Everyone, and it has no ads, analytics, accounts, or personal data.

Keep the listing consistent with this: no "for kids" wording, and no screenshots of the
children's shelves. The current screenshots show Home, the Bible, Explore, the
Library's main page, and You; see [`docs/store-assets/`](../store-assets/README.md).

## Ads and app access

- **Ads:** No. The app has no ad SDK.
- **App access:** All functionality is available without special access. The reviewer
  notes are in [Store listings](store-listing.md#reviewer-notes).

## Data safety

**Does your app collect or share any of the required user data types?** No. The
listing then shows "No data collected" and "No data shared with third parties."

- The app has no analytics, ads, crash reporting, push notifications, or over-the-air
  update SDK. These are the usual reasons an Expo app has to answer Yes.
- Every network request fetches content: a Bible audio file (the Bible text ships with
  the app), the bulletin for a date (only the date and the app's version are sent; the
  bulletin script keeps only the last day an older version asked, nothing about who), a
  library or lesson catalog, a children's lesson PDF, a YouTube channel's list of new
  videos (to find the week's mission video in Chinese), or an image such as a cover. No
  search terms, form input, identifiers, or location leave the phone; Bible, hymnal, and
  Library searches run on the phone.
- Settings and saved verses stay on the phone.
- Sharing a verse is user-initiated, which Google exempts from "shared".
- The giving button and other website links open in a Custom Tab, the phone's browser
  shown over the app, not a WebView, so the app doesn't control or see those pages.
  Google counts data collected through a WebView only when the app controls what it
  delivers, not where users navigate the open web
  ([Data safety](https://support.google.com/googleplay/android-developer/answer/10787469)).
- Content hosts see the phone's IP address in their ordinary server logs, like any
  web request. Google doesn't treat that as collection unless the app uses it, for
  example to estimate location, and this app doesn't.

The [privacy policy](../../public/privacy-policy.html) says the same, and reviewers
compare the two. The **Independent security review** and **UPI Payments** badges were
skipped; the first is a paid audit and the second is for payment apps in India.

## Advertising ID

**Does your app use advertising ID?** No. The merged release manifest has no
`com.google.android.gms.permission.AD_ID`, and no dependency uses the advertising ID.
An ads, analytics, or attribution SDK would add the permission through its own
manifest, so recheck the merged manifest after adding any SDK.

## Foreground service

The app declares `FOREGROUND_SERVICE_MEDIA_PLAYBACK` for Bible audio, through
`expo-audio`'s background playback.

- **Task:** Media playback only. There's no video or picture-in-picture.
- **Description:**

  ```text
  The app plays Bible chapter audio that the user starts from the Bible tab. Playback continues while the app is in the background or the screen is locked, and moves on to the following chapters, like an audiobook. The user controls it with play/pause and skip back or forward in the media notification and on the lock screen, and can set a sleep timer to stop at the end of a chapter. The service is used only while the user is listening to audio they started.
  ```

- **Video:** <https://youtube.com/shorts/B20UirUx1VI> (unlisted, no sound).

Google asks only that the video show the steps that start the feature. It was recorded
on the Android emulator with `adb shell screenrecord`, which captures no sound; the
moving progress bar and the media controls show the playback. To record it again:

1. Open a chapter in the Bible tab (Psalm 23, BSB, was used) and tap play.
2. Press Home and pull down the notification shade to show the media controls.
3. Lock the screen, wake it, and pause and resume from the lock screen. The emulator
   needs a swipe lock screen for this: `adb shell locksettings set-disabled false`,
   and `true` afterwards.
4. Unlock and return to the app; the audio is still playing.

The original file is [`docs/store-assets/google-play/foreground-service-demo.mp4`](../store-assets/google-play/foreground-service-demo.mp4).
If the YouTube video is deleted or made private, Google can't verify the declaration,
so upload that file again as unlisted, and replace the link here and in Play Console.
After recording a new one, replace the file too.

## Category and tags

- **App type:** App. **Category:** Lifestyle, the usual home for church apps.
- **Tags:** Religious text, Lifestyle, and Books & reference.

Google Play has no religion category. Books & Reference was the alternative, since
the Bible is the app's largest feature; the **Religious text** tag connects the app
to Bible searches either way. Avoid tags that contradict the answers above:
Children's literature, Early childhood education, Education, Study guide, Social,
News & magazines, Events (which means ticket sales), and Music & audio.

## Store listing assets

- **Name, short description, and full description:** the English text in
  [Store listings](store-listing.md#english).
- **App icon:** `public/icon-512x512.png`, the same logo as the app's launcher icon.
- **Feature graphic:** 1024 × 500. It shows the logo, the church's name in English and
  Chinese, "Multilingual Bible · Audio · Weekly bulletin · Hymns", and two of the phone
  screenshots in phone frames on the brand blue (`#00405C`): the Bible in the dark theme
  behind the Bible in English and Chinese. The Spanish listings' (`es-US`, `es-419`) has
  no Chinese: the church's name in English and Spanish, the line in Spanish, "Biblia
  multilingüe · Audio · Boletín semanal · Himnos", and Spanish's own screenshots (#692). `scripts/make-play-feature-graphic.cjs` builds both
  from the phone screenshots, so run it again when they change.
- **Phone screenshots:** each listing language has its own set, in its own interface,
  in `docs/store-assets/google-play/phone/`: seven in English, Simplified Chinese, and
  Spanish, and eight in Traditional Chinese, captured as
  [Store listings](store-listing.md#screenshots) describes. The first submission had
  eight in English and four in Traditional Chinese; one set of six for every language
  replaced them on September 30, 2026, and each language got its own from 1.7.1 (#681).
- **Tablet screenshots:** a set of five per language, in
  `docs/store-assets/google-play/tablet/`, uploaded to both the 7-inch and 10-inch
  tablet slots.
- **AI-generated declaration:** Play Console asks, for each image, whether AI generated
  or edited it. The feature graphic: yes, because an AI assistant designed its layout and
  wrote the script that builds it, though no image generator made any of its pixels. The icon and screenshots: no; they're the
  official logo and real captures of the app.

Copies of the feature graphic and screenshots are in
[`docs/store-assets/`](../store-assets/README.md).

## When to revisit

| If a release adds | Revisit |
| --- | --- |
| Analytics, crash reporting, or ads | Data safety, Advertising ID, Ads, and Target audience |
| Push notifications | Data safety (device tokens) |
| EAS over-the-air updates | Data safety (the update client sends an install ID) |
| A prayer-request, contact, or sign-up form | Data safety, and User Content Sharing if others see it |
| Chat, posting, or comments | User Content Sharing |
| Location permission or a nearby-church feature | Data safety and the location question |
| In-app payments or donations | Digital purchases and Data safety; see the audit's [item 1](store-policy-audit.md#1-nonprofit-identity-and-donation-flow--release-blocker) |
| Children's content shown in the app | Target audience |
| A Bible bundled in the app package | Content rating's Downloaded App question |
| A new foreground service type, such as downloads | Foreground service, with a new video |
| Downloads through Android's `DownloadManager`, as offline Bible audio since #611 on Android 13 and lower | Nothing: it's the system's service, not the app's foreground service, and it adds no permission |
| User-initiated data transfer jobs (`RUN_USER_INITIATED_JOBS`), as offline Bible audio on Android 14 and later | Nothing: a normal permission with no declaration, and not a foreground service |
| Local notifications (`POST_NOTIFICATIONS`), as a download's progress since #610 and the announcements' notice since #709 | Nothing, while they're made on the phone and only about what the member started or turned on. Push notifications are the second row. The announcements' background check is WorkManager work, not a foreground service, so it needs no [foreground service declaration](https://support.google.com/googleplay/android-developer/answer/13392821), and its alarm is inexact, so it needs no [exact-alarm permission](https://developer.android.com/develop/background-work/services/alarms/schedule) |
