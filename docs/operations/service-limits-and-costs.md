# Service limits and costs

What every service the app depends on costs, what limits it publishes, what happens
when a limit is hit, and how much load the app actually puts on it. Free operation is
a hard constraint: the "Sustainable" tenet in [Project Tenets](../project-tenets.md)
rules out anything that could produce a surprise bill (see
[#261](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/261)
for how that ruled out Cloudflare R2).

Numbers marked *measured* were taken on 2026-09-25/26 with single requests; published
limits link to the provider's page as checked on those dates. Review this page once a
year with the [upkeep calendar](../architecture.md#upkeep-calendar), and whenever a
provider changes its terms.

## Contents

- [Summary](#summary)
- [Load model](#load-model)
- [Deliberate architecture choices](#deliberate-architecture-choices)
- [Runtime services](#runtime-services)
- [Build, hosting, and admin services](#build-hosting-and-admin-services)
- [Link-only websites](#link-only-websites)
- [Known gaps](#known-gaps)

## Summary

"At the limit" says what happens if the app exceeds the provider's limit. **No
service in this table can bill the church for usage.** The only recurring cost in the
whole system is the domain, and Cloudflare, which renews it, is the only service with
a card on file. Like any card on file, it's a credit card with a hard limit, about
$200–300 for now. The limit covers ten years of the domain at its current price (about
$110 today), so no renewal fails, plus a buffer for subscriptions the church may add.
It's re-set when the price or the subscriptions change, and stays low enough to cap
the damage if the card or account is misused (see
[Payment methods](../architecture.md#payment-methods)).

| Service | Used for | Cost | Published limit | At the limit | Load concern |
| --- | --- | --- | --- | --- | --- |
| [Adventist Connect](#adventist-connect-media-library) | Photos, Bible audio (Mandarin, Cantonese and Spanish 2nd source) | Free (NAD platform) | None published; Cloudflare CDN terms apply to NAD's account | Unknown; no agreement | Low: photos; the Chinese and Spanish audio only when HelloAO fails |
| [Internet Archive](#internet-archive) | Mandarin CUV audio, 3rd source | Free | None published | Throttling possible | Low: built for bulk downloads |
| [Audio Power](#audio-power) | Mandarin CUV audio, 4th source | Free (permission) | None published | Unknown | Low: reached only if three sources fail |
| [HelloAO](#helloao) | English BSB audio, Mandarin and Cantonese CUV and Spanish RV1909 audio first, printed bulletin verses | Free | "No usage limits" | n/a | Low: CDN, though most of the app's bytes |
| [fetch(bible)](#fetchbible) | The build script's source for RV1909 and the original-language texts; the app makes no request | Free | "No limits from us" | n/a | None at run time |
| [Bulletin API (Apps Script)](#bulletin-api-apps-script) | Digital bulletin | Free (Workspace for Nonprofits) | 30 simultaneous executions per user | Requests fail with an error | **Medium at scale**: one account's ceiling |
| [Adventech](#adventech-sabbath-school) | Children's Sabbath School lessons, the bulletin's lesson title | Free | None published | Unknown | Low: CDN |
| [Chinese Union Mission library](#chinese-union-mission-library) | Chinese book cover thumbnails; Chinese books open in its reader | Free | None published | Unknown | Low: cached on the device for a day |
| [EGW Writings covers](#egw-writings-covers) | Library thumbnails | Free | None published | Unknown | Low: Cloudflare |
| [YouTube (CHTV's feed)](#youtube-chtvs-feed) | For Chinese readers, finding the week's Mandarin mission video | Free, no key | None published for the feed | The phone offers the last video it found | Low: one small request per visit to Sabbath School, until the week's video is found |
| [Sunrise-Sunset](#sunrise-sunset) | Sunset times on the printed bulletins | Free, **attribution required** | "Reasonable" volume; `429` + `Retry-After` | Throttled | None: two requests per printed bulletin; the app no longer calls it |
| [GitHub Actions](#github-actions) | Tests, builds, deploys | Free (public repo) | Fair use, concurrency | Queued jobs | None |
| [GitHub Pages](#github-pages) | `app.nyccsda.org` | Free | 1 GB site, 100 GB/month soft | `429` or a GitHub email | None |
| [Google Workspace](#google-workspace-and-drive) | Roster, Drive, Apps Script | Free (nonprofit) | 100 TB pooled storage | Quota errors | None |
| [Google Cloud](#google-cloud-play-upload-service-account) | Service account for automatic Google Play uploads | Free; **never link a billing account** | Play Developer API: 3,000 queries per minute | Uploads fail with an error | None: under ten requests per release |
| [Cloudflare](#cloudflare) | Domain, DNS, and the `app.nyccsda.org` redirect | **~$11/year** as of 2026 (domain only) | n/a | n/a | None |
| [App stores](#app-stores) | Distribution | Free (Apple nonprofit waiver; Play $25 paid once) | n/a | n/a | None |

## Load model

The church has no usage analytics, so these are scenarios, not measurements. The
congregation is about 250 people (from the original design discussion in
[#5](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/5)).

| Scenario | Who | Bible listening | Sabbath-morning bulletin opens |
| --- | --- | --- | --- |
| Congregation | ~250 members | 200 people × 20 min/day | ~250 within an hour |
| Heavy use | ~1,000 users | 1,000 × 30 min/day | ~1,000 within 30 minutes |
| Wide adoption | ~10,000 users | 10,000 × 60 min/day | ~5,000 within 10 minutes |

Per-use costs, *measured*:

| Request | Size | Notes |
| --- | --- | --- |
| CUV audio, one hour | ~10.8 MB | 24 kbps mono; whole Bible 939 MB / ~87 hours |
| Cantonese CUV audio, one hour | ~7.2 MB | Mostly 16 kbps mono; whole Bible 792 MB / ~100 hours |
| Spanish RV1909 audio, one hour | ~11 MB | Mostly 24 kbps mono; whole Bible 861 MB / ~77 hours |
| Word-by-word CUV audio, one hour | ~21.6 MB | 48 kbps mono; whole Bible 14.6 GB / ~677 hours |
| BSB English audio, one chapter | ~4.4 MB (John 3, Souer) | Much larger than the Chinese recordings |
| Bible text in the app | ~26 MB, about 6.8 MB compressed: the four translations and the Hebrew and Greek | No request: it ships with the app |
| Bulletin API | < 1 KB to a few KB | About 2 s cached, 3.5 to 4.7 s when it reads the sheet ([measured 2026-11-08](#bulletin-api-apps-script)) |
| Chinese library catalog | ~40 KB | 1.1 s; at most once a day per device |
| Adventech quarterly index | ~1 MB, about 235 KB compressed (English) | CDN-cached; on a phone, about once a week per quarterly lesson, when it's tapped: twice when the catalog's dates are off, and at each tap while a new quarter's lessons are late |

The conclusion: **text APIs are negligible at every scenario, and audio is the only
real load.** HelloAO carries the English, Chinese and Spanish audio, and the fallback
chain decides who carries the Chinese and Spanish audio when HelloAO can't
([#749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749), [#770](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/770)). See [Internet Archive](#internet-archive).

## Deliberate architecture choices

These choices exist to keep the app free and within every provider's limits:

- **Bible text from static files, not metered APIs.** HelloAO and fetch(bible) serve
  pre-built files from AWS CloudFront with no API key and no quota. The reader's
  translations and the verse popup's Hebrew and Greek are built from them and ship with
  the app, so reading costs no request. Metered options
  were rejected: api.bible's free tier allows 5,000 calls a month, and
  bible-api.com throttles at 15 requests per 30 seconds
  ([Bible integration design](../feature_designs/bible_integration_design.md)).
  Choosing public-domain and openly licensed translations is also what lets the text
  ship with the app, with no login or licence limits.
- **No API keys in the app.** A shipped key can be extracted and abused, which could
  exhaust a quota or bill an account. Every runtime service the app calls works
  without a key, and the bulletin data goes through the church's own Apps Script
  instead of the Google Sheets API.
- **The church hosts its own copies of the Bible audio**, so no outside host is a
  recording's only copy except the English narrators', and chapters stream on demand.
  The Chinese and Spanish recordings play from HelloAO first, with the church's copy
  behind it ([#749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749), [#770](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/770)), and Audio Power's server is the last resort
  ([Audio Power](#audio-power)). Whole books
  download only when a member asks, to listen offline, one file a chapter, a few at once
  as the phone's downloader runs them (#556, #611)
  ([how the app fetches audio](adventist-connect-media.md#how-the-app-fetches-audio)).
- **Caching at every layer of the bulletin.** The Apps Script caches each response
  for 2 minutes, the app keeps each Sabbath's bulletin on the device and asks again
  only once its copy is more than 30 minutes old (#702), and manual refresh has a
  2-minute cooldown, so a phone asks at most about twice an hour for each week it
  shows, plus any refreshes
  ([Caching and refresh](bulletin-automation.md#caching-and-refresh),
  [Bulletin API](#bulletin-api-apps-script)).
- **Nothing billable.** Cloudflare R2 and paid object storage were rejected because
  usage-based billing can't be ruled out
  ([#261](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/261)).
- **The dependency monitor samples instead of crawling.** Three sampled items per
  large collection per day, reading only the first kilobyte of each audio file, so
  monitoring adds almost no load
  ([External dependency monitor](external-dependency-monitor.md)).

## Runtime services

### Adventist Connect media library

Hosts the church's photos, hymnal lookup charts, and the church's copies of the
Mandarin and Cantonese CUV and Spanish RV1909 Bible audio, which the app plays when
HelloAO's fail ([#749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749), [#770](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/770)), behind NAD's Cloudflare CDN with Wasabi
storage. Free to the church as
part of NAD's church-website platform, with no agreement or published limits. The
full hosting chain and scaling analysis are in
[Adventist Connect media hosting](adventist-connect-media.md): at congregation scale
it would carry about 22 GB of audio a month if all listening went through it, which is
ordinary traffic for that platform; at wide adoption, terabytes a month could draw
attention under Cloudflare's CDN terms. Since the Chinese and Spanish recordings play
from HelloAO first, it carries their listening only while HelloAO fails, or for a
listener who chose the church's copy in the audio settings. The word-by-word recording
([#935](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/935)) plays from it until HelloAO has a copy,
and downloads from it too: 380 MB for John, and 14.6 GB for a whole Bible, so a few whole-Bible downloads in a month
would outweigh all the other listening above.

### Internet Archive

`archive.org`, the third source for Mandarin CUV audio, redirecting to its storage
servers (*measured*). Free, nonprofit, and built for large public downloads, though it
publishes no guaranteed rate and can slow heavy users. It comes before Audio Power so
that a failure of HelloAO and Adventist Connect moves listeners here rather than onto
Audio Power's server;
the daily [dependency monitor](external-dependency-monitor.md) checks that its
collection still holds every chapter.

### Audio Power

`theaudiopower.com`, the fourth and last source for Mandarin CUV audio. A single nginx server
with no CDN (*measured*), run by a small ministry that gave the church permission to
use and self-host its Chinese recordings (see
[Audio Power permission scope](../LEGAL.md#audio-power-permission-scope); its Spanish
and English recordings are not covered). It publishes no limits and nothing is cached
in front of it.

**Load:** until 0.39 it was the second source, so an Adventist Connect failure would
have moved every listener onto it at once. It is now tried only when HelloAO,
Adventist Connect and the Internet Archive all fail for a chapter, which keeps that
load off the ministry's server. The app moves past a source that fails outright as soon as the
player reports it, and past a slow one after 15 seconds
([#262](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/262)),
so reaching Audio Power takes seconds rather than minutes.

### HelloAO

`bible.helloao.org` (text) and `audio.bible.helloao.org` (English BSB audio, the
Mandarin and Cantonese CUV audio, played first since [#749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749), and the Spanish RV1909
audio, played first since [#770](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/770)). Static
files on AWS S3 behind CloudFront with a one-day cache (*measured*). Its
[documentation](https://bible.helloao.org/docs/) says "No account, key or approval",
"No published usage limit", and "Cache, store and download without expiry" (read on
2026-11-23). The English text and every book list ship with the app, built
from HelloAO's complete translations, so the app requests no text here.
The printed bulletins' Apps Script also fetches their Bible verses here, Sabbath
Encouragement's included, caching each chapter.

HelloAO is a top-level dependency: the main source for the Bible's text and audio,
and the first place to look for each new language ([#241](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/241)). The church's copies on
Adventist Connect are the Chinese and Spanish recordings' fallback; they're not the
plan for new languages.

Audio is the heavy HelloAO load. English is about 4.4 MB per chapter, streamed
directly from HelloAO, with no church copy. That is fine at every scenario because it
is served from CloudFront, but it is the largest dependency with no fallback other
than choosing another narrator. The Chinese and Spanish recordings are much smaller,
and the church's copies on Adventist Connect take over if HelloAO fails.

### Bulletin API (Apps Script)

The church's own Apps Script web app. Free under Google Workspace for Nonprofits.
It's deployed to execute as the account that deploys it (`executeAs: USER_DEPLOYING`
in [`appsscript.json`](../../google-apps-script/appsscript.json)).

What Google's documentation says, page by page:

- **Who a web app runs as.** Google's
  [web app guide](https://developers.google.com/apps-script/guides/web#permissions)
  says that with "Execute the app as me", "the script always executes as you, the
  owner of the script, no matter who accesses the web app". In a shared drive, it
  executes "under the authority of the user that deployed it (since there is no
  script owner)". The
  [manifest reference](https://developers.google.com/apps-script/manifest/web-app-api-executable#webapp)
  says of `USER_DEPLOYING`: "The web app runs as the user who deployed it."
- **30 simultaneous executions per user.** The limitations table on Google's
  [quotas page](https://developers.google.com/apps-script/guides/services/quotas#current_limitations) lists "Simultaneous executions per user" as
  "30 / user", and "Simultaneous executions per script" as "1,000", the same for
  consumer (Gmail) and Google Workspace accounts. The
  [same page](https://developers.google.com/apps-script/guides/services/quotas) says at the top that past a quota or limitation "your script
  throws an exception and execution stops". Its
  [exception messages](https://developers.google.com/apps-script/guides/services/quotas#exception_messages) include "There are too many scripts
  running simultaneously for this Google user account", which "indicates that you
  have too many scripts executing at once, although not necessarily the same
  script".
- **Runtime.** The [limitations table](https://developers.google.com/apps-script/guides/services/quotas#current_limitations) lists "Script
  runtime" as "6 min / execution", and the [quotas table](https://developers.google.com/apps-script/guides/services/quotas#current_quotas) lists
  "Triggers total runtime" as "6 hr / day" for Google Workspace accounts. The API's
  requests take seconds (below) and don't run on triggers.

**Our conclusion from those two pages, not a sentence from Google:** Google doesn't
say in one place which account an anonymous web app's executions count against.
The [web app guide](https://developers.google.com/apps-script/guides/web#permissions)
says the web app runs as the deploying account whoever visits it, and the
[quotas page](https://developers.google.com/apps-script/guides/services/quotas#current_limitations) counts simultaneous executions per user
account ("Simultaneous executions per user", and the error "for this Google user
account"). Together, they mean **every anonymous request from every phone counts
against that one deploying account's 30**. So the ceiling is per deploying account,
not per script, and the account's 30 fill up long before the script's 1,000.

How long each request holds one of those 30 depends on how long the script runs.
In twelve timed requests to the public API from a home connection on 8 November
2026, a cached answer took about 2 s (1.6 to 3.5 s), and one that read the sheet
3.5 to 4.7 s. Nearly all of that is the leg on `script.google.com`, where the
script runs; fetching its answer from `googleusercontent.com` after it took 0.2 to
0.4 s. At 2 s a request, the account can serve roughly 15 requests a second before
hitting the ceiling. (The September 2026 review,
[#259](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/pull/259),
gave 1.5 s warm and 5.7 s cold, or about 20 a second, without recording how it
measured them.) The 2-minute server cache (`cacheSeconds: 120` in
[`BulletinApi.gs`](../../google-apps-script/BulletinApi.gs)) saves the sheet read,
but a cached answer still runs the script, so it still counts.

On the phone, a stored copy stays current for 30 minutes (#702; `isBulletinCacheFresh`
in [`services/BulletinService.ts`](../../services/BulletinService.ts), and
[Caching and refresh](bulletin-automation.md#caching-and-refresh)). So a phone asks
at most about twice an hour for each week it shows, plus any refreshes, which wait
2 minutes between them. Phones with the bulletin open when the Sabbath begins, or
when the page moves on to the next week at the midnight after it, ask again at
random moments over the next 5 minutes, not all in the same second.
Sabbath morning is the peak. This table is arithmetic, not a measurement: one
request per phone, spread evenly, against the 15 a second above.

| Phones using the app | Opening the bulletin within | Requests a second | Share of the limit |
| --- | --- | --- | --- |
| 200 (one congregation) | 10 minutes | 0.3 | 2% |
| 600 (three congregations) | 10 minutes | 1 | 7% |
| 600 | the same minute | 10 | 67% |

If real opens spread over an hour or so, as the [load model](#load-model) assumes,
one church family stays far below the limit. What decides capacity as the app spreads is which account deploys each copy
of the script, not how many spreadsheets there are. A church family that deploys
its own copy from its own Google account gets its own limit of 30. Every church
whose copy one account deploys shares that account's 30: ours plus five more church
families of 600 phones each is 3,600 phones, and if they all opened the bulletin
within the same 4 minutes, that would be the whole limit. So each church family
deploys from its own account
([#596](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/596)).

When a request fails, the app shows the last copy it stored for that Sabbath, even
an outdated one, with the error and a retry button; only phones that never loaded
that Sabbath see a failed load until traffic drops. The daily
[dependency monitor](external-dependency-monitor.md) checks the public bulletin
response.

Translation (`LanguageApp`) only runs on a cache miss, so its quota isn't a concern.
The `Weekly Data` announcements' translations are also cached, apart from the
response, for up to six hours
([Cache](https://developers.google.com/apps-script/reference/cache/cache)), so a
line is translated a few times a day, not every two minutes (#562). Apps Script
allows 20,000 translate calls a day on a Google Workspace account
([quotas](https://developers.google.com/apps-script/guides/services/quotas)), and
one call, or two when some lines are in Chinese, carries a location's announcement
into one language.

### Adventech Sabbath School

`sabbath-school.adventech.io`. Opening the Sabbath School screen downloads nothing.
When someone taps a children's age group, the app finds this week's lesson and opens
its PDF: for Junior, Teen, and Youth, and for the Chinese Beginner, Kindergarten, and
Primary lessons, a quarterly index (about 1 MB in English, 235 KB compressed) and two small lesson
files; for the English Beginner, Kindergarten, and Primary lessons, two Alive in Jesus
files (about 15 KB each). When the app is in Chinese it tries the Chinese lesson
first, then English; otherwise it uses English. It opens the age group's Alive in
Jesus website if it finds no lesson within 12 seconds. All of it comes
from S3 and CloudFront with a warm cache (*measured*). Free, no key, no published
limits.

On a phone, the app then downloads the PDF itself (5–14 MB for the English student
lessons, 33 MB for one Chinese lesson) and keeps it, and the lookup, for the lesson's
week. Nothing downloads without a tap. So each phone downloads each lesson it opens at most once in its week, or twice when the catalog's dates are off (#529; see
[Children's Sabbath School Lessons](../feature_designs/sabbath_school_lessons.md#opening-a-lesson-on-a-phone)).

The bulletin shows the week's adult lesson title (#558). Opening a week's bulletin
downloads that quarter's adult lesson list in the app's language (about 12 KB,
3 KB compressed), once per Sabbath and language while the app runs. Each printed
bulletin makes the same two requests from Apps Script, for the English and
Traditional Chinese titles.

### Chinese Union Mission library

`api.sdabible.org` (catalog) and `cms.sdabible.site` (cover images), used for the
cover thumbnails of the Chinese EGW editions. The catalog is about 40 KB and took 1.1 s
from a plain Apache server with no CDN or cache headers (*measured*). Free, no key, no
published limits.

`read.sdabible.org` is the Mission's online reader, where Chinese readers open her
books and the 14 other Chinese books in the Library (#554), and which serves those 14
books' cover thumbnails (about 20 KB each), loaded like any other remote image when a
Chinese reader opens the Library. The daily [dependency
monitor](../../test/integration/external-dependencies.mjs) checks all 25 links in three
batched requests to the reader's own API, ten books at a time, because the reader's
firewall refuses a batch of 25.

**Load:** this is the smallest server the app talks to regularly, so the app keeps
the cover list from the catalog on the device and refreshes it at most once a day.
If a refresh fails, the cached covers stay in place.

### EGW Writings covers

`a.egwwritings.org`, small thumbnails loaded in the library, behind Cloudflare. Free,
no published limits. The platform image cache keeps repeat loads down. Reading
itself opens in the browser.

### YouTube (CHTV's feed)

`www.youtube.com/feeds/videos.xml`, the public feed of CHTV 希望電視台's channel,
which needs no API key (`CHTV_FEED_URL` in
`features/sabbath-school/ChineseMissionSpotlight.ts`, #508). With the app in Chinese,
the Sabbath School screen reads it to find the week's Mandarin mission video
(聖工剪影), which then opens in YouTube. A phone reads it each time that screen opens
until it finds that Sabbath's video, and then not again that week. The web app never
reads it. When YouTube answers with an error, the phone offers the last video it
found. The daily [dependency monitor](external-dependency-monitor.md) reads it once.

### Sunrise-Sunset

The app no longer uses `api.sunrise-sunset.org`. It calculates sunrise and sunset on
the device with the [`suncalc`](https://github.com/mourner/suncalc) library
(BSD-2-Clause), which matches the U.S. Naval Observatory's published times to the
minute (*measured*; the API ran 1 to 1.5 minutes later). That removed a network
dependency and the API's attribution requirement from the app.

The printed bulletin's Apps Script still calls the API for the sunset times the
Queens and Brooklyn layouts print: two requests each time staff generate a bulletin,
one for its Sabbath and one for the next. Its
[terms](https://sunrise-sunset.org/api) ask for "a visible link to sunrise-sunset.org
in the app or page where you show the data", so that script should either credit it
or calculate the times itself.

## Build, hosting, and admin services

### fetch(bible)

`v1.fetch.bible`, static files on S3 and CloudFront (*measured*). The RV1909 text and the
verse popup's Hebrew and Greek ship with the app, so the app never requests anything here;
`scripts/build-bundled-bibles.mjs` downloads them when it runs. Its
[access policy](https://fetch.bible/access/#no-limits-from-us), under "No limits from
us", says "you can use our service however you like", but "you must still abide by
the terms of each individual Bible translation", and "Feel free to cache responses
for as long as you like".

### GitHub Actions

Free for public repositories on standard GitHub-hosted runners, including macOS, per
[GitHub's billing policy](https://docs.github.com/en/billing/concepts/product-billing/github-actions).
Concurrency and fair-use limits apply; hitting them queues jobs, it doesn't bill. What changes if
the repository ever becomes private is noted in
[Native Builds](native-builds.md#github-actions-minutes-and-maintenance).

### GitHub Pages

Serves the app website that `app.nyccsda.org` redirects to: the privacy policy,
support, and download pages, the Sabbath Encouragement PDF, and the PWA (a maintained
preview, not a release channel). [Limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits):
1 GB per site, a soft 100 GB of bandwidth a month, and `429` responses when rate
limited. Going over the soft limit gets an email from GitHub, not a bill. The pages
that matter are tiny.

### Google Workspace and Drive

Free under Google Workspace for Nonprofits, with 100 TB of storage pooled across the
organization. It holds the roster, the bulletin files, and the media backup copy. A
release pull request's Android preview APK goes there too, when someone approves its
upload ([Android preview APKs](admin-runbook.md#android-preview-apks)). Until 1.4.0
every preview APK went there, and those stay until someone clears them out; this is
housekeeping, not a cost risk. Exceeding an API quota
returns an error.

The [Workspace data export](admin-runbook.md#google-workspace-backups) is free to
download, too. Google keeps it in a Cloud Storage bucket that Google owns, and Cloud
Storage bills a download to the bucket's owner, unless the request names a billing
project: then that project pays, and a **Requester Pays** bucket refuses a download
that names none
([Requester Pays](https://docs.cloud.google.com/storage/docs/requester-pays)). `gcloud`
names its default project on every request once one is set, so the runbook keeps it
unset. With no project named, nothing is billed to the church, and the download needs
no billing account. None should be added for it.

### Google Cloud (Play upload service account)

The [automatic Google Play upload](native-builds.md#automatic-store-uploads) signs in as
a service account in a Google Cloud project the church owns (`sda-church-app-play`).
**It costs nothing, and it can't start costing anything while the project has no
billing account.** That protection doesn't depend on Google's prices.

- **Nothing can be billed without a billing account.** In Google Cloud, a Cloud
  Billing account "defines who pays for a given set of Google Cloud resources"
  ([Cloud Billing concepts](https://docs.cloud.google.com/billing/docs/concepts)); it's
  where a payment method lives. The church's project isn't linked to one, so there's
  no one to charge.
- **Everything the project uses is free today.** The service account and the keyless
  sign-in (Workload Identity Federation, with Google's token exchange) are part of
  Identity and Access Management: "All use of Identity and Access Management API is
  free of charge" ([IAM pricing](https://cloud.google.com/iam/pricing)). The Google
  Play Developer API isn't a paid Google Cloud product: Google's
  [setup guide](https://developers.google.com/android-publisher/getting_started) and
  [quota page](https://developers.google.com/android-publisher/quotas) name no charge,
  only a limit of 3,000 queries per minute. One upload makes five to seven Play
  Developer API requests, plus three for the sign-in.
- **If Google ever changed that,** the upload would fail with an error rather than
  bill anyone, because there's no billing account to bill. Uploads would go back to
  being made by hand in Play Console until the church decides what to do.

The rules that keep it free:

- **Never link a billing account to this project**, and never start a Google Cloud
  free trial: the trial asks for a card and creates a billing account. This is also a
  [governance rule](../architecture.md#google-cloud-free-only).
- **If any screen asks for billing to continue, stop.** Nothing in this setup needs
  it, so being asked means something changed.
- **Once a year**, with the [upkeep calendar](../architecture.md#upkeep-calendar), open
  the project's **Billing** page and confirm it has no billing account.

Checked 2026-09-28.

### Cloudflare

The domain, about $11 a year as of 2026, is the **only recurring cost**. The `.org`
registry raised its price to $11.00 a year on June 1, 2026
([Domain Name Wire](https://domainnamewire.com/2026/03/12/org-prices-to-increase-on-june-1/)), and Cloudflare Registrar adds no markup
([Cloudflare Registrar](https://www.cloudflare.com/products/registrar/)). DNS and the redirect are
free, and no usage-billed product may be added to the account, which keeps a card on file
with a hard limit, about $200–300 for now
([The Cloudflare account and domain](admin-runbook.md#the-cloudflare-account-and-domain)).

### App stores

Free: Apple waives its $99 yearly fee for the nonprofit and Google Play's one-time $25
is paid. Both are nonprofit accounts, so the app must never earn money through the stores
([App stores](../architecture.md#app-stores)).

## Link-only websites

These only open in the browser, so the app puts no load on them and they have no
cost: YouTube (apart from [CHTV's feed](#youtube-chtvs-feed)), Spotify, Zoom, AdventistGiving, zgaxr (Chinese hymnals), Hymns for
Worship, the Adventech and Alive in Jesus lesson readers, EGW Writings reading,
Project Gutenberg, the Internet Archive and HathiTrust book scans, Chapel Library,
WordProject (the Bible audio credits), the Chinese Union Mission 506 hymnal store
pages, Google Maps, and the conference, union, and adventist.org sites. Their
availability risks, such as zgaxr's, are covered in
[Architecture](../architecture.md#third-party-apis-and-websites).

## Known gaps

Found while writing this page and resolved in
[#264](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/264):

- **Sunrise-Sunset attribution and caching.** Fixed by no longer calling the API from
  the app: sunrise and sunset are calculated on the device. The printed
  bulletin's Apps Script still uses the API; see [Sunrise-Sunset](#sunrise-sunset).
- **Chinese library catalog caching.** Fixed: the cover list is cached on the device
  and refreshed at most daily, keeping the cached copy if a refresh fails.
- **Audio Power absorbing every listener if Adventist Connect fails.** Fixed: the
  Internet Archive comes before Audio Power, which is the last source, and HelloAO
  now comes before both ([#749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749)). The slow
  native fallback is fixed too
  ([#262](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/262)).
- **The bulletin API's execution ceiling.** Accepted: caching keeps real traffic well
  under 1 request a second, against a ceiling of about 15. The dependency monitor
  checks the API daily, and a failed request now falls back to the last stored copy.
  Revisit if the app reaches thousands of simultaneous Sabbath-morning users.
