# Adventist Connect media hosting

The app loads the church's own pictures, and its own copies of the Mandarin and
Cantonese Chinese Union Version (CUV) and Spanish Reina-Valera 1909 (RV1909) Bible
audio, which it plays when HelloAO's copies fail, from the church's media library on
Adventist Connect, the
North American Division's managed WordPress platform. This page records what is
hosted there, how the request path works, and how much load the setup can be relied
on to carry.

**Bible audio here is a fallback, not the plan.** HelloAO is the app's main source
for Bible text and audio (see
[Third-party APIs and websites](../architecture.md#third-party-apis-and-websites)).
The Mandarin, Cantonese and Spanish copies here back up HelloAO's ([#749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749),
[#770](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/770)). For a new language or
recording, ask HelloAO to host it first ([#241](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/241)). Uploading one here instead is only
a short-term step, if a launch is an emergency, until HelloAO has it.

**The word-by-word recording ([#935](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/935)) plays from here for now.** It's the church's own, so no one
else has it yet. Its files are also a public release in
[public-media-backups](https://github.com/New-York-Chinese-Seventh-day-Adventist/public-media-backups/releases/tag/cuv-english-word-by-word),
for HelloAO or anyone else to use. Once HelloAO hosts it, its copy goes first.

Every `https://assets.adventistconnect.org/newyork2/...` URL in the code points to
this library. The church's site is `newyorkchineseny.adventistchurch.org`, and files
are uploaded through its WordPress media library.

## Contents

- [What is hosted](#what-is-hosted)
- [Request path](#request-path)
- [How the app fetches audio](#how-the-app-fetches-audio)
- [Updating the audio manifest](#updating-the-audio-manifest)
- [Scaling limits](#scaling-limits)
- [Warning signs and fallback plan](#warning-signs-and-fallback-plan)

## What is hosted

| Content | Referenced from | Files | Size |
| --- | --- | --- | --- |
| Mandarin CUV Bible audio, one MP3 per chapter | [`constants/CuvAdventistAudioManifest.ts`](../../constants/CuvAdventistAudioManifest.ts) | 1,189 | 939 MB total; median 0.73 MB, largest 3.7 MB |
| Cantonese CUV Bible audio, one MP3 per chapter | [`constants/CantoneseAdventistAudioManifest.ts`](../../constants/CantoneseAdventistAudioManifest.ts) | 1,189 | 792 MB total; median 0.58 MB, largest 3.4 MB |
| Spanish RV1909 Bible audio, one MP3 per chapter | [`constants/Rv1909AdventistAudioManifest.ts`](../../constants/Rv1909AdventistAudioManifest.ts) | 1,189 | 861 MB total; median 0.65 MB, largest 3.9 MB |
| Word-by-word CUV audio, one MP3 per chapter | [`constants/WordByWordAudioManifest.ts`](../../constants/WordByWordAudioManifest.ts) | 1,189 | 14.6 GB total; median 11.6 MB, largest 53.2 MB (Psalm 119) |
| Church, staff, and fellowship photos | [`constants/ExternalLinks.ts`](../../constants/ExternalLinks.ts) | 5 | 3.0 MB total, 2.3 MB of it one PNG |
| Hymnal number lookup charts | [`features/hymnal/HymnalNumberMappings.json`](../../features/hymnal/HymnalNumberMappings.json) | 2 | 1.1 MB total |

The audio files are 24 kbps mono MP3 (MPEG-2 Layer III, 22.05 kHz), about
**10.8 MB per hour of listening** (3 KB/s per stream). The whole Bible is about 87
hours. Audio is where almost all the bytes go; the images are small and fetched far
less often.

The Cantonese files are mostly 16 kbps mono MP3 (11 kHz), about **7.2 MB per hour**;
1 and 2 Samuel and 1 Kings are 32 to 40 kbps. The whole Bible is about 100 hours. The
Spanish files are mostly 24 kbps mono MP3 (22.05 kHz), like the Mandarin ones; a few
chapters are 32 to 128 kbps. The whole Bible is about 77 hours.

The word-by-word files are 48 kbps mono MP3 (24 kHz), about **21.6 MB per hour**. A
chapter lasts far longer than in the other recordings, since every word is said in both
languages: the whole Bible is about 677 hours.

The Mandarin recordings come from Audio Power, with its owner's permission, and the
Cantonese and Spanish ones from WordProject, uploaded unchanged apart from the file
name; the terms are in [Bible Sources and Licensing](../LEGAL.md#bible-sources-and-licensing).
The church also keeps a copy of all three in Google Drive, as part of its
[best-effort two-copy aim](../architecture.md#church-media).

## Request path

```mermaid
flowchart LR
  app[App<br/>iOS · Android · web] -- HTTPS, byte ranges --> helloao["1. HelloAO<br/>audio.bible.helloao.org<br/>Mandarin, Cantonese, Spanish"]
  helloao -. "if it fails" .-> cdn
  subgraph church["2. Church's copy on Adventist Connect (NAD)"]
    cdn[assets.adventistconnect.org<br/>NAD's Cloudflare CDN] -- cache miss only --> wasabi[(Wasabi object storage<br/>us-east-2, N. Virginia)]
  end
  church -. "Mandarin: if it also fails" .-> ia["3. Internet Archive"]
  ia -. "if it also fails" .-> ap["4. Audio Power"]
```

The app tries the sources in order and uses only one at a time; the fallbacks
are not a separate path. Mandarin has all four copies. Cantonese and Spanish play
from HelloAO, then the church's copy ([#749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749), [#770](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/770)). See [How the app fetches audio](#how-the-app-fetches-audio)
for when it moves on.

Headers observed on 2026-09-25:

- `server: cloudflare` and `cf-cache-status: HIT` on repeat requests: Adventist
  Connect serves the files through **its own** Cloudflare account, not the
  church's.
- `x-wasabi-cm-reference-id`: the origin is **Wasabi**, an S3-compatible storage
  company that is separate from AWS. The `x-amz-*` headers come from the S3 API
  format, not from Amazon. Wasabi's `us-east-2` is in Northern Virginia; AWS's
  region of the same name is in Ohio.
- `cache-control: max-age=31536000`: files may be cached for a year, so after the
  first request in a Cloudflare data center, later listeners there are served from
  cache without touching Wasabi.
- `accept-ranges: bytes` and `206 Partial Content`: seeking works.

The church has no account with Wasabi or with Adventist Connect's Cloudflare
account, and no service agreement for this hosting. It is part of the conference's
church-website platform.

## How the app fetches audio

- [`BibleAudioSources.ts`](../../services/BibleAudioSources.ts) returns
  HelloAO's copy of each Mandarin, Cantonese and Spanish chapter first, then the
  chapter's Adventist Connect URL from the checked-in manifest, and for
  Mandarin the Internet Archive and Audio Power copies of the same recording
  ([#749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749), [#770](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/770)). The Internet Archive comes before Audio Power so that an
  outage of both earlier copies doesn't move every listener onto Audio Power's
  single small server.
- If a source fails, the app moves on to the next one without asking the
  listener ([`BibleAudioFailover.ts`](../../services/BibleAudioFailover.ts)):
  - **A source that fails outright** (an HTTP error such as `404` or `403`, a web
    page instead of audio, or a DNS failure) is skipped as soon as the player
    reports the error. Android's player retries a failed request a few times
    before reporting it, so there a missing file costs about 5 to 10 seconds and
    an unreachable host about 3. On Android this also covers a chapter the
    playlist moves on to by itself.
  - **A source that is only slow** gets 15 seconds to start. After the last
    source, the app tries them all again from the first, with 30 and then 45
    seconds each, after pauses of 5 and 20 seconds. Slow connections, such as a
    subway dead zone, still get a fair chance, and an offline phone doesn't loop
    through the hosts as fast as they fail.
  - **The app never gives up while the listener is listening**, since a dead
    zone between stations can last minutes. After the third pass it tries every
    source again once a minute, and at once when the phone's connection comes
    back or the app is reopened. On the third pass and after, a source that is
    slow but hasn't failed keeps loading rather than being restarted. Pausing
    stops the retries.
  - **Once audio has started**, the app never switches that chapter to another
    source because it is slow. If the connection drops mid-chapter and the player
    gives up, the app reloads the same source where it stopped. If that reload
    fails too, the other sources are tried from the same place, with the same
    retry passes as a first load.
  - **On Android with the screen off**, JavaScript timers pause, so the 15-second
    timeout and the pauses between passes wait until the phone is unlocked or the
    connection comes back, whichever is first. Errors are still handled right
    away, so a host that fails outright is skipped even with the screen off.
  - **On iOS**, the system may suspend the app in the background while nothing
    is playing. Retries then continue when the app is opened again.
  - On the web, the player switches a queued chapter's source as soon as the
    browser reports a load error. A chapter you start playing uses the timeouts
    above.

  Listeners can also choose a source themselves in the audio settings.
- Mandarin, Cantonese and Spanish play from HelloAO, so an Adventist Connect
  outage affects them only if HelloAO is down too. Then Mandarin moves to the
  Internet Archive rather than stopping, and Audio Power is reached only if that
  fails too; Cantonese stops until one of its two copies recovers, and its
  listeners can switch to the Mandarin narrator meanwhile. Spanish stops until
  one of its two copies recovers.
- The player streams with byte-range requests. On a phone, a member can also
  download a book, a section, a Testament, or the whole Bible to listen offline (#556),
  only when they tap it: one file a chapter, from the same sources in the same
  order as streaming, so Mandarin, Cantonese and Spanish come from HelloAO first. The phone's own
  downloader runs a few chapters at a time, so a download goes on while the phone is
  locked (#611).
  See [What the app keeps on the phone](../feature_designs/on_device_storage.md#bible-audio-downloaded-to-listen-offline).
- The web player preloads only the next chapter. On native, the app queues up to 24
  upcoming chapter descriptors but does not fetch their audio itself.
- The [external dependency monitor](external-dependency-monitor.md) checks that
  each manifest has all 1,189 entries and requests three sampled files from each a
  day.

The design reasons for the order of the copies are in
[Bible integration design](../feature_designs/bible_integration_design.md).

## Updating the audio manifest

For the Mandarin recording:

1. Download the source recordings with `npm run download:cuv-audio`. Files land in
   the git-ignored `downloads/cuv-audio/` with stable names such as
   `CUV_B01C001.mp3`.
2. Upload them through the church site's WordPress media library, recording the
   browser session as a HAR file.
3. Run `npm run extract:cuv-adventist-manifest` on the HAR to regenerate
   `constants/CuvAdventistAudioManifest.ts`. The script copies only public asset
   URLs; never commit the HAR, which contains session cookies.

For WordProject's recordings, Cantonese and Spanish:

1. Download each book's zip from WordProject's
   [Cantonese](https://www.wordproject.org/bibles/audio/13_cantonese/index.htm) or
   [Spanish](https://www.wordproject.org/bibles/audio/06_spanish/index.htm) page (the
   zip link at the end of each book page). Rename each chapter to
   `CANTONESE_B<book>C<chapter>.mp3` or `RV1909_B<book>C<chapter>.mp3`, such as
   `CANTONESE_B43C003.mp3` for John 3, without changing the file. Leave out
   Cantonese Revelation's `22_bad.mp3`, an old copy that WordProject replaced.
2. Upload them through the media library as usual. The site copies each upload to
   its storage bucket by itself, so its "Copy to Bucket" and copy-to-server actions
   aren't needed. Check that a file's URL starts with
   `https://assets.adventistconnect.org/newyork2/`. Upload one folder at a time:
   overlapping uploads made WordPress save duplicates named `…-1.mp3`.
3. Run `npm run extract:cantonese-adventist-manifest` or
   `npm run extract:rv1909-adventist-manifest` to regenerate the manifest. It reads
   the site's public media list, so no HAR is needed, and it refuses to write an
   incomplete manifest.

For the word-by-word recording:

1. Unzip the numbered zips from its [release](https://github.com/New-York-Chinese-Seventh-day-Adventist/public-media-backups/releases/tag/cuv-english-word-by-word).
   Keep the file names, such as `jhn-03.mp3`. The largest file, Psalm 119, is 53 MB; the
   media library takes up to 150 MB.
2. Upload whole books, as above. A book that isn't there plays the CUV's other recordings.
3. Run `npm run extract:word-by-word-manifest`. It refuses a book with a chapter missing.

Each file's `etag` header is its MD5, so an upload can be checked against the original
without downloading it.

WordPress puts an upload timestamp in each URL, so re-uploading a file changes its
URL and the manifest must be regenerated. Re-uploading John 3 also changes the
[status page](status-page.md#changing-the-checks)'s check for that recording:
`test/status-page.test.ts` fails until that page's table is updated, and then
the same change goes into the status repository's `.upptimerc.yml`.

The reader's verse times were made from these exact files. A recording replaced with
a different one, or a new narrator, needs its times made again: see
[Bible audio verse times](bible-audio-verse-times.md).

## Scaling limits

Limits and costs for every other service the app uses are in
[Service Limits and Costs](service-limits-and-costs.md).

### Demand

These are the listening scenarios from the
[load model](service-limits-and-costs.md#load-model), as audio bytes delivered to
listeners through Cloudflare. Since
[#749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749)
the Chinese recordings play from HelloAO first, and since
[#770](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/770) the Spanish one does too, so Adventist Connect delivers these bytes only while
HelloAO fails, or to a listener who chose the church's copy in the audio settings. The
table is that worst case.

| Scenario | Listening | Per day | Per month | Peak bandwidth |
| --- | --- | --- | --- | --- |
| Congregation | 200 people × 20 min/day | 0.7 GB | ~22 GB | 100 streams ≈ 2.4 Mbps |
| Heavy use | 1,000 people × 30 min/day | 5.4 GB | ~160 GB | 500 streams ≈ 12 Mbps |
| Wide adoption | 10,000 people × 60 min/day | 108 GB | ~3.2 TB | 5,000 streams ≈ 120 Mbps |

Even the last row is modest bandwidth for a CDN. What matters is who pays for it and
under which terms.

The word-by-word recording isn't in that table: every listener streams it from here until
HelloAO has a copy, at twice the Mandarin's bytes an hour. If the whole congregation row
listened to it, that would be about 1.4 GB a day, or 43 GB a month. It can't be downloaded
to listen offline yet.

Downloads to listen offline (#556) add to this once per member and narrator: about
0.9 GB for a whole Bible in Mandarin, Cantonese, or Spanish (0.79 to 0.94 GB), and
18 to 25 MB for a book like John. If 200 members each downloaded a whole Bible, that's
about 180 GB, spread over however long they take to do it: about a month of the
heavy-use row, or eight of the congregation row. Each member downloads a file once, and replaying it uses no network.

### Wasabi (origin storage)

Wasabi doesn't charge for egress or API requests, but its
[pricing FAQ](https://wasabi.com/pricing/faq) expects monthly egress to be no more
than the account's stored volume, and it reserves the right to limit or suspend
accounts that regularly exceed that. It publishes no per-bucket request-rate limit.

Because Cloudflare caches for a year, Wasabi sees roughly one fetch per file per
Cloudflare data center, plus refetches after files are evicted. Congregants are
mostly served from a few New York-area data centers, so a full cache fill costs about
17.2 GB per data center (0.94 GB Mandarin, 0.79 GB Cantonese, 0.86 GB Spanish, 14.6 GB
word by word), but most chapters are rarely played. Origin egress should
stay in the **low tens of gigabytes per month at most, no matter how many people listen**.

The ratio applies to Adventist Connect's whole account, which holds media for many
church sites. The church's roughly 17.2 GB is a small part of it. **Wasabi is not
the constraint.**

### Cloudflare (Adventist Connect's CDN)

Cloudflare's
[CDN terms](https://www.cloudflare.com/service-specific-terms-application-services/)
let it limit accounts that serve "a disproportionate percentage of pictures, audio
files, or other large files" through the CDN without its paid media products.
Enterprise contracts can differ. Whether this applies depends on Adventist Connect's
plan, which the church can't see. This is the limit most likely to matter.

- **Congregation and heavy use** (tens to low hundreds of GB a month) are ordinary
  traffic for a platform that serves many church websites. It's reasonable to rely
  on this.
- **Wide adoption** (terabytes a month of a single church's audio) could stand out
  to Adventist Connect or Cloudflare. At that point, talk to them or move the
  church's copies (see below).

### Conclusion

For the expected audience, a Chinese-speaking congregation and its extended
community, the current setup has plenty of headroom. The real risks are governance,
not capacity:

- No service agreement: Adventist Connect can change its CDN, move storage, block
  hotlinking, or add bot protection. A browser challenge page would break audio,
  because the app can't solve it.
- Files are tied to the church's WordPress site. If media is purged or the site is
  migrated, every URL changes at once.
- The church can't see traffic figures, so a problem would first show up as failed
  requests, not as a warning.

Mandarin, Cantonese and Spanish listeners play HelloAO's copies first, so these
matter to them only if HelloAO fails too; Mandarin then has the Internet Archive and
Audio Power behind the library. Cantonese and Spanish have no other copy, so an outage
of both hosts stops them until one recovers, and the Google Drive copies are how the
library would be restored.

## Warning signs and fallback plan

Watch for:

- The dependency monitor reporting `Adventist Connect` failures, especially `403`,
  `429`, or an HTML response where an MP3 was expected.
- An outage issue from the [status page](status-page.md), which checks John 3 in
  each recording a few times a day
  ([how often](status-page.md#how-often-it-checks)).
- Reports that audio takes several seconds to start. Nothing on the phone says
  which source is playing: the lock screen and the notification name only the
  chapter and the narrator, in the app's language (#804), and the audio settings
  show the source the listener chose. The
  [Bible audio emulator test](admin-runbook.md#bible-audio-emulator-test) logs
  each host it plays from.
- Listening growing towards the "wide adoption" row, for example from app store
  install counts.

If Adventist Connect stops being suitable, the design doc allows any public HTTPS
host that serves MP3 with byte-range support. Any replacement must make a bill
impossible, not just unlikely. This is a hard constraint under the "Sustainable"
tenet in [Project Tenets](../project-tenets.md). For that reason, Cloudflare R2 was
considered and rejected: its free tier bills automatically once exceeded, Cloudflare
has no hard spending cap, and the church's Cloudflare account already has a card on
file for the domain. The reasoning is recorded in
[#261](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/261).
Whatever the host, moving means uploading `downloads/cuv-audio/` and the WordProject
files, regenerating the manifests for the new URLs, and keeping Adventist Connect as a
fallback.
