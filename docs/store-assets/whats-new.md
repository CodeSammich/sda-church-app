# What's New in This Version

The text for App Store Connect's **What's New in This Version** and Google Play's
release notes, for the version being released, so it can be copied as it is once the
release merges. Update it in the release's own PRs.

Each store and language has its own block of plain text, with no Markdown inside, so
GitHub's **Copy** button on a block copies exactly what goes into the store. The notes
stay outside the blocks.

## 2.1.1 store submission: 2.1.0 → 2.1.1

**First check which version each store shows the public.** These blocks are for members
on 2.1.0. If a store still shows 2.0.1, because 2.1.0 was never submitted there, submit
2.1.1 with 2.1.0's blocks from the section below instead: they list what members on
2.0.1 will notice, and "Other fixes and improvements" covers these two.

- **Home's six cards (#1011)** could turn into six thin columns that stayed until the app
  was restarted. Don't describe it as a text size problem: it could happen at any size.
- **The word-by-word Bible (#1012)** no longer offers the regular Mandarin and Cantonese
  recordings. They're still in the Chinese Union Version itself. As for 2.1.0, never
  call it a Bible translation or a new Bible version.

### App Store: 2.1.1

Paste each block into App Store Connect's **What's New in This Version** for that
language.

#### 2.1.1 · App Store · English (U.S.)

```text
• Home: the six cards always stay two in a row, at every text size.
• Bible: the Chinese Union Version for learning English now plays only its own word-by-word recording.
• Other fixes and improvements.
```

#### 2.1.1 · App Store · Chinese (Simplified)

```text
• 首页：六张卡片在任何文字大小下，都保持每行两张。
• 圣经：和合本英文学习版现在只播放专属的逐字朗读录音。
• 其他修复与改进。
```

#### 2.1.1 · App Store · Chinese (Traditional)

```text
• 首頁：六張卡片在任何文字大小下，都保持每行兩張。
• 聖經：和合本英文學習版現在只播放專屬的逐字朗讀錄音。
• 其他修正與改進。
```

#### 2.1.1 · App Store · Spanish (Mexico), and the same text for Spanish (Spain)

```text
• Inicio: las seis tarjetas siempre aparecen de dos en dos, con cualquier tamaño de texto.
• Biblia: la Chinese Union Version para aprender inglés ahora reproduce solo su propia grabación, palabra por palabra.
• Otras correcciones y mejoras.
```

### Google Play (production): 2.1.1

Replace the testers' notes with these, as for 2.1.0. Every language is under 500
characters.

#### 2.1.1 · Google Play · all languages (paste as one block)

```text
<en-US>
• Home: the six cards always stay two in a row, at every text size.
• Bible: the Chinese Union Version for learning English now plays only its own word-by-word recording.
• Other fixes and improvements.
</en-US>

<zh-TW>
• 首頁：六張卡片在任何文字大小下，都保持每行兩張。
• 聖經：和合本英文學習版現在只播放專屬的逐字朗讀錄音。
• 其他修正與改進。
</zh-TW>

<zh-HK>
• 首頁：六張卡片在任何文字大小下，都保持每行兩張。
• 聖經：和合本英文學習版現在只播放專屬的逐字朗讀錄音。
• 其他修正與改進。
</zh-HK>

<zh-CN>
• 首页：六张卡片在任何文字大小下，都保持每行两张。
• 圣经：和合本英文学习版现在只播放专属的逐字朗读录音。
• 其他修复与改进。
</zh-CN>

<es-US>
• Inicio: las seis tarjetas siempre aparecen de dos en dos, con cualquier tamaño de texto.
• Biblia: la Chinese Union Version para aprender inglés ahora reproduce solo su propia grabación, palabra por palabra.
• Otras correcciones y mejoras.
</es-US>

<es-419>
• Inicio: las seis tarjetas siempre aparecen de dos en dos, con cualquier tamaño de texto.
• Biblia: la Chinese Union Version para aprender inglés ahora reproduce solo su propia grabación, palabra por palabra.
• Otras correcciones y mejoras.
</es-419>
```

## 2.1.0 store submission: 2.0.1 → 2.1.0

These blocks are for members on 2.0.1. Before pasting, check that each store's public
version is 2.0.1; if one is older, its text needs 2.0.1's changes too, from the
section below.

**Before submitting, check on a real iPhone through TestFlight** that a chapter of the
word-by-word Bible keeps playing with **Read the Chinese verse first** turned off and
the screen locked. Its jumps were tested on Android and the web, not on iOS.

**About the word-by-word Bible (#994, #996):** its English is machine translated and
for learning English. Always say so, and never call it a Bible translation or a new
Bible version; the Chinese is the Chinese Union Version's own text. Its recording
can be downloaded in Offline Bible Audio like the others, but it's big: 14.6 GB for the
whole Bible, and 380 MB for John.

**About the Chinese Union Version's corrections (#979):** the mistakes were in the digital
copy the app's text comes from. Never say the Chinese Union Version itself was corrected.

**Only what members notice is listed.** Not listed:
- The printed bulletin's changes (#993, #995) and the staff wording (#970) are for
  staff, and go live with the Apps Script deploy, not with the app.
- The website's Bible play button (#996) never affected the phone apps.
- In Chinese, Explore's Sabbath Encouragement card takes the place of In-depth Bible
  Study (深入研經), which opened the SDA Bible app (#978).
- The rest is behind the scenes: package updates (#967, #987) and the monitors and
  build checks (#972, #974, #975).

The names are the app's own. Sabbath Encouragement is 安息日勉勵, 安息日勉励 and Ánimo
sabático; Explore's card in Chinese calls it 安息日勉言. The Library is 精選書庫,
精选书库 and Biblioteca. The word-by-word Bible is in Reader languages (閱讀語言,
阅读语言, Idiomas de lectura), as CUV/BSB and CUVS/BSB, under Machine-Translated Words.

The two stores' texts differ in one line: **only the App Store** mentions the
children's lessons (#990), a problem on iPhone and iPad. Google Play's limit is 500
characters: en-US 472, zh-TW 157, zh-CN 155, es-US 480 (zh-HK as zh-TW, es-419 as
es-US).

### App Store: 2.1.0

Paste each block into App Store Connect's **What's New in This Version** for that
language.

#### 2.1.0 · App Store · English (U.S.)

```text
• Sabbath Encouragement: 52 weekly readings in Chinese and English, in the Library. Hide the text to practice reciting it. The Weekly Bulletin shows each week's reading.
• Bible: the Chinese Union Version with English under every word, for learning English (machine translated), read aloud by computer voices.
• Bible: corrected pinyin, and typing mistakes fixed in the app's copy of the Chinese Union Version, each explained in a footnote.
• Sabbath School: a children's lesson with no PDF yet now opens its website every time.
• Other fixes and improvements.
```

#### 2.1.0 · App Store · Chinese (Simplified)

```text
• 安息日勉励：精选书库新增每周一篇、共52篇的读本，中英对照，可隐藏文字练习背诵。每周周报会显示当周的读本。
• 圣经：和合本新增“逐字英文”，每个中文词下方配有英文，供学习英文使用（机器翻译），并有电脑语音朗读。
• 圣经：更正拼音，并更正本应用所用和合本电子文本的错字，附脚注说明。
• 安息日学：儿童课程尚无 PDF 时，现在每次都会打开课程网站。
• 其他修复与改进。
```

#### 2.1.0 · App Store · Chinese (Traditional)

```text
• 安息日勉勵：精選書庫新增每週一篇、共52篇的讀本，中英對照，可隱藏文字練習背誦。每週週報會顯示當週的讀本。
• 聖經：和合本新增「逐字英文」，每個中文詞下方配有英文，供學習英文使用（機器翻譯），並有電腦語音朗讀。
• 聖經：更正拼音，並更正本應用程式所用和合本電子文本的錯字，附腳注說明。
• 安息日學：兒童課程尚無 PDF 時，現在每次都會開啟課程網站。
• 其他修正與改進。
```

#### 2.1.0 · App Store · Spanish (Mexico), and the same text for Spanish (Spain)

```text
• Ánimo sabático: 52 lecturas semanales en chino e inglés, en la Biblioteca. Oculta el texto para practicar de memoria. El Boletín Semanal muestra la de cada semana.
• Biblia: la Chinese Union Version con el inglés debajo de cada palabra, para aprender inglés (traducción automática), leída por voces de computadora.
• Biblia: pinyin corregido, y errores de digitación corregidos en la copia de la Chinese Union Version de la App, con notas al pie.
• Escuela Sabática: una lección infantil que aún no tiene PDF ahora abre siempre su sitio web.
• Otras correcciones y mejoras.
```

### Google Play (production): 2.1.0

Promoting the internal testing build to production copies the testers' notes, the
release PR's title; replace them with these. Keep Play's language tags: `en-US`;
`zh-TW` and `zh-HK` (Traditional, the same text); `zh-CN` (Simplified); `es-US` and
`es-419` (Spanish, the same text).

#### 2.1.0 · Google Play · all languages (paste as one block)

Paste it into the Play Console's release notes as it is, tags included.

```text
<en-US>
• Sabbath Encouragement: 52 weekly readings in Chinese and English, in the Library. Hide the text to practice reciting it. The Weekly Bulletin shows each week's reading.
• Bible: the Chinese Union Version with English under every word, for learning English (machine translated), read aloud by computer voices.
• Bible: corrected pinyin, and typing mistakes fixed in the app's copy of the Chinese Union Version, each explained in a footnote.
• Other fixes and improvements.
</en-US>

<zh-TW>
• 安息日勉勵：精選書庫新增每週一篇、共52篇的讀本，中英對照，可隱藏文字練習背誦。每週週報會顯示當週的讀本。
• 聖經：和合本新增「逐字英文」，每個中文詞下方配有英文，供學習英文使用（機器翻譯），並有電腦語音朗讀。
• 聖經：更正拼音，並更正本應用程式所用和合本電子文本的錯字，附腳注說明。
• 其他修正與改進。
</zh-TW>

<zh-HK>
• 安息日勉勵：精選書庫新增每週一篇、共52篇的讀本，中英對照，可隱藏文字練習背誦。每週週報會顯示當週的讀本。
• 聖經：和合本新增「逐字英文」，每個中文詞下方配有英文，供學習英文使用（機器翻譯），並有電腦語音朗讀。
• 聖經：更正拼音，並更正本應用程式所用和合本電子文本的錯字，附腳注說明。
• 其他修正與改進。
</zh-HK>

<zh-CN>
• 安息日勉励：精选书库新增每周一篇、共52篇的读本，中英对照，可隐藏文字练习背诵。每周周报会显示当周的读本。
• 圣经：和合本新增“逐字英文”，每个中文词下方配有英文，供学习英文使用（机器翻译），并有电脑语音朗读。
• 圣经：更正拼音，并更正本应用所用和合本电子文本的错字，附脚注说明。
• 其他修复与改进。
</zh-CN>

<es-US>
• Ánimo sabático: 52 lecturas semanales en chino e inglés, en la Biblioteca. Oculta el texto para practicar de memoria. El Boletín Semanal muestra la de cada semana.
• Biblia: la Chinese Union Version con el inglés debajo de cada palabra, para aprender inglés (traducción automática), leída por voces de computadora.
• Biblia: pinyin corregido, y errores de digitación corregidos en la copia de la Chinese Union Version de la App, con notas al pie.
• Otras correcciones y mejoras.
</es-US>

<es-419>
• Ánimo sabático: 52 lecturas semanales en chino e inglés, en la Biblioteca. Oculta el texto para practicar de memoria. El Boletín Semanal muestra la de cada semana.
• Biblia: la Chinese Union Version con el inglés debajo de cada palabra, para aprender inglés (traducción automática), leída por voces de computadora.
• Biblia: pinyin corregido, y errores de digitación corregidos en la copia de la Chinese Union Version de la App, con notas al pie.
• Otras correcciones y mejoras.
</es-419>
```

## 2.0.1 store submission: 2.0.0 → 2.0.1

These blocks are for members on 2.0.0. Before pasting, check that each store's public
version is 2.0.0; if one is older, its text needs 2.0.0's changes too, from the
section below.

**Only what members notice is listed.** The rest of 2.0.1 is for staff or behind the
scenes: the printed bulletin and its Apps Script (the automatic weekly Word draft
(#954), Weekly Data rows a year ahead (#953), announcements in regular weight
(#952), and the staff script project (#955, #957)), the app's new bulletin address
(#958), and the build workflows (#931, #959, #939). The Hymn of Praise from a list
of well-known hymns (#951) shows in the app's bulletin too, but it comes from the
bulletin's Apps Script, so every app version gets it once it's deployed, not with
2.0.1.

The names are the app's own. Notify me is 通知我 and Notificarme; the Announcements
box is 報告事項, 报告事项 and Anuncios; Announcement notifications is 報告事項通知,
报告事项通知 and Notificaciones de anuncios.

The two stores get the same text. **Only the English and Spanish texts** mention popup
titles (#961): the fix keeps a long word from breaking at large text sizes, and
Chinese titles have no such words.

### App Store

Paste each block into App Store Connect's **What's New in This Version** for that
language.

#### App Store · English (U.S.)

```text
• Weekly Bulletin: the Notify me switch in the Announcements box turns on Announcement notifications, the church's announcements every Friday at 9 am.
• At large text sizes, sheet and popup titles keep their words whole.
• Other fixes and improvements.
```

#### App Store · Chinese (Simplified)

```text
• 周报：“报告事项”方框中的“通知我”开关可开启“报告事项通知”，每周五上午9点收到教会的报告事项。
• 其他修复与改进。
```

#### App Store · Chinese (Traditional)

```text
• 週報：「報告事項」方框中的「通知我」開關可開啟「報告事項通知」，每週五上午9時收到教會的報告事項。
• 其他修正與改進。
```

#### App Store · Spanish (Mexico), and the same text for Spanish (Spain)

```text
• Boletín Semanal: el interruptor Notificarme del recuadro Anuncios activa Notificaciones de anuncios, con los anuncios de la iglesia cada viernes a las 9 a. m.
• Con texto grande, los títulos de paneles y ventanas emergentes quedan con sus palabras enteras.
• Otras correcciones y mejoras.
```

### Google Play (production), at most 500 characters each

Promoting the internal testing build to production copies the testers' notes, the
release PR's title; replace them with these. Keep Play's language tags: `en-US`;
`zh-TW` and `zh-HK` (Traditional, the same text); `zh-CN` (Simplified); `es-US` and
`es-419` (Spanish, the same text).

#### Google Play · all languages (paste as one block)

Paste it into the Play Console's release notes as it is, tags included.

```text
<en-US>
• Weekly Bulletin: the Notify me switch in the Announcements box turns on Announcement notifications, the church's announcements every Friday at 9 am.
• At large text sizes, sheet and popup titles keep their words whole.
• Other fixes and improvements.
</en-US>

<zh-TW>
• 週報：「報告事項」方框中的「通知我」開關可開啟「報告事項通知」，每週五上午9時收到教會的報告事項。
• 其他修正與改進。
</zh-TW>

<zh-HK>
• 週報：「報告事項」方框中的「通知我」開關可開啟「報告事項通知」，每週五上午9時收到教會的報告事項。
• 其他修正與改進。
</zh-HK>

<zh-CN>
• 周报：“报告事项”方框中的“通知我”开关可开启“报告事项通知”，每周五上午9点收到教会的报告事项。
• 其他修复与改进。
</zh-CN>

<es-US>
• Boletín Semanal: el interruptor Notificarme del recuadro Anuncios activa Notificaciones de anuncios, con los anuncios de la iglesia cada viernes a las 9 a. m.
• Con texto grande, los títulos de paneles y ventanas emergentes quedan con sus palabras enteras.
• Otras correcciones y mejoras.
</es-US>

<es-419>
• Boletín Semanal: el interruptor Notificarme del recuadro Anuncios activa Notificaciones de anuncios, con los anuncios de la iglesia cada viernes a las 9 a. m.
• Con texto grande, los títulos de paneles y ventanas emergentes quedan con sus palabras enteras.
• Otras correcciones y mejoras.
</es-419>
```

## 2.0.0 store submission: everything since 1.9.0

1.9.1, 1.9.2 and 1.10.0 never reached the stores (1.9.1 and 1.9.2 went to testers only),
so the blocks below cover everything from 1.9.0 to 2.0.0. 2.0.0's own change is
Announcement notifications (#709), first in each block. Before pasting, check that each store's
public version is 1.9.0; if one is older, its text needs that version's changes too.

**Fixes for problems only testers had aren't listed,** because members on 1.9.0 never
saw them. One is the Android freeze when opening the new sheets (#888). Letting a paused
audio notice be swiped away (#804) isn't listed either: on Android 16 it made no
difference we could see, and no older version has been tested. The printed bulletin's
changes are for staff. Greek and Hebrew (#859) wait for the Berean Interlinear Bible.

**Before pasting, check on an iPhone or iPad that a long list opens at the current
choice** (#876), such as Psalm 23 in the Bible's chapter list. The iOS key screens on the
release PR check this too. If it doesn't, take that part out of the first line in the
App Store text.

The names are the app's own. Offline Bible Audio is 離線聖經音訊 and 离线圣经音频 in
the app's Chinese, and Audio bíblico sin conexión in its Spanish; About Denomination is
關於教派, 关于教派 and Sobre la Denominación; the Library is 精選書庫, 精选书库 and
Biblioteca; the Bible's player is 聖經有聲書 and 圣经有声书; its translation popup is
Reader languages (閱讀語言, 阅读语言, Idiomas de lectura). New Member & Visitor is
新會友／訪客, 新会友／访客 and Nuevo miembro & Visitante; Today's Verse is 今日經文,
今日经文 and Versículo de hoy. The hymn with no score page
is the English hymnal's SDAH 262 (#779), which opens the 1985 hymnal's directory on
Hymns for Worship (诗歌本目录, 詩歌本目錄, el índice del himnario).

The two stores' texts differ:
- **The App Store** gets the full list.
- **Google Play's** is shorter, to stay under 500 characters: en-US 479, zh-TW 307,
  zh-CN 307, es-US 498 (zh-HK as zh-TW, es-419 as es-US). Its last line covers the
  smaller items, and also two Android-only fixes the App Store leaves out: the Bible
  stays on its chapter while audio retries offline, where it jumped to another book for
  a few seconds (#811), and 1.9.2's audio notification fix. The iPhone plays without a
  native playlist, so it never had the first one. Only its Chinese texts mention the
  audio notification's language and hymn titles in the reader's Chinese script (#810).
- **Only the Chinese texts** say that the Fellowship page calls the Saturday service
  安息日崇拜 (#854). The other languages never showed 主日崇拜.

### App Store

Paste each block into App Store Connect's **What's New in This Version** for that
language.

#### App Store · English (U.S.)

```text
• New: turn on Announcement notifications to get the church's announcements on Friday morning.
• Menus now open as sheets, and long lists open at your current choice, such as the chapter you're reading.
• New Member & Visitor is now a step-by-step guide, with what to expect on your first visit.
• Weekly Bulletin: tap a hymn to open its hymnal page or find its videos on YouTube.
• Weekly Bulletin: see when it was last updated. The church and date stay in view as you scroll, and with no connection it says when you're seeing a saved copy.
• Bible verses: Save and Share are now at the top, with the verse's hymns at the end.
• Today's Verse has a new list of verses, with the church's own picks on most Sabbaths.
• Bible: the book list shows each group of books, such as Law and Gospels, in its own box with its name.
• Language and Theme: your current choice stands out more.
• With no connection, Watch Livestream and the hymn videos say they need the internet.
• Bible audio picks up where you stopped, even after the app is closed.
• With no connection, the audio player says "No connection · not downloaded" for a chapter that isn't on your phone, and links to Offline Bible Audio.
• The audio notification and lock screen show the chapter and narrator in your language.
• With the app in Chinese, hymn titles show in your script, Traditional or Simplified.
• The bulletin opens the right hymn more often, such as for a song title that starts with a number.
• A hymn with no score page now opens the hymnal's index instead of a missing page.
• Tablets: the Library's book cards in a row are now the same height.
• In long menus, the round "more below" arrow now scrolls instead of opening the row under it.
• Bible: in Reader languages, tap anywhere on a setting's row to turn it on or off.
• At large text sizes, words stay whole and text stays in view.
• Offline Bible Audio says what isn't downloaded yet, and its delete buttons say Delete.
• About Denomination: the three pillars show their words whole and no longer look like buttons.
• Home: the card titles grow with your text size, two to a row.
• Other fixes and improvements.
```

#### App Store · Chinese (Simplified)

```text
• 新功能：开启“报告事项通知”，周五早上就能收到教会的报告事项。
• 菜单现在以面板方式打开，长列表会直接显示您当前的选择，例如正在读的章节。
• “新会友／访客”现在是逐步指南，并介绍首次到访的情况。
• 周报：点一下诗歌，即可打开诗歌本中的页面，或在 YouTube 上查找视频。
• 周报：显示最后更新时间；滚动时，教会和日期仍会显示；没有网络时，会说明显示的是已保存的版本。
• 圣经经文：保存和分享移到上方，相关的诗歌列在最后。
• “今日经文”采用新的经文列表，大多数安息日显示教会选的经文。
• 圣经：书卷列表现在把每组书卷（如摩西五经、福音书）放在各自的方框中，并标明名称。
• 语言和主题：当前的选择更明显。
• 没有网络时，“观看直播”和诗歌视频会说明需要网络。
• 圣经有声书会从上次停止的地方继续播放，关闭应用后也一样。
• 没有网络时，播放器会对手机上没有的章节显示“没有网络 · 未下载”，并可前往“离线圣经音频”。
• 有声书的通知和锁屏画面以您的语言显示章节与朗读者。
• 诗歌标题以您选择的简体或繁体显示。
• 周报更能打开正确的诗歌，例如以数字开头的歌名。
• 没有乐谱页面的诗歌，现在会打开诗歌本目录，而不是找不到的页面。
• 平板：精选书库中同一行的书卡现在高度一致。
• 长菜单中的圆形向下箭头现在会向下滚动，而不会打开下方的项目。
• 圣经：在“阅读语言”中，点一下设置行的任何地方即可开启或关闭。
• 大字体时，字词不再被拆开，文字也不会被遮住。
• “离线圣经音频”会显示尚未下载的部分，删除按钮也标明“删除”。
• 关于教派：“以圣经为中心”等三项的文字完整显示，也不再像按钮。
• 主页：卡片标题会随文字大小放大，每行两张。
• 团契页面上星期六的崇拜现在称为“安息日崇拜”，不再是“主日崇拜”。
• 其他修复与改进。
```

#### App Store · Chinese (Traditional)

```text
• 新功能：開啟「報告事項通知」，週五早上就能收到教會的報告事項。
• 選單現在以面板方式開啟，長清單會直接顯示您目前的選擇，例如正在讀的章節。
• 「新會友／訪客」現在是逐步指南，並介紹首次到訪的情況。
• 週報：點一下詩歌，即可開啟詩歌本中的頁面，或在 YouTube 上尋找影片。
• 週報：顯示最後更新時間；捲動時，教會和日期仍會顯示；沒有網路時，會說明顯示的是已儲存的版本。
• 聖經經文：儲存和分享移到上方，相關的詩歌列在最後。
• 「今日經文」採用新的經文清單，大多數安息日顯示教會選的經文。
• 聖經：書卷清單現在把每組書卷（如摩西五經、福音書）放在各自的方框中，並標明名稱。
• 語言和主題：目前的選擇更明顯。
• 沒有網路時，「觀看直播」和詩歌影片會說明需要網路。
• 聖經有聲書會從上次停止的地方繼續播放，關閉應用程式後也一樣。
• 沒有網路時，播放器會對手機上沒有的章節顯示「沒有網路 · 未下載」，並可前往「離線聖經音訊」。
• 有聲書的通知和鎖定畫面以您的語言顯示章節與朗讀者。
• 詩歌標題以您選擇的繁體或簡體顯示。
• 週報更能開啟正確的詩歌，例如以數字開頭的歌名。
• 沒有樂譜頁面的詩歌，現在會開啟詩歌本目錄，而不是找不到的頁面。
• 平板：精選書庫中同一行的書卡現在高度一致。
• 長選單中的圓形向下箭頭現在會向下捲動，而不會開啟下方的項目。
• 聖經：在「閱讀語言」中，點一下設定列的任何地方即可開啟或關閉。
• 大字體時，字詞不再被拆開，文字也不會被遮住。
• 「離線聖經音訊」會顯示尚未下載的部分，刪除按鈕也標明「刪除」。
• 關於教派：「以聖經為中心」等三項的文字完整顯示，也不再像按鈕。
• 主頁：卡片標題會隨文字大小放大，每列兩張。
• 團契頁面上星期六的崇拜現在稱為「安息日崇拜」，不再是「主日崇拜」。
• 其他修正與改進。
```

#### App Store · Spanish (Mexico), and the same text for Spanish (Spain)

```text
• Nuevo: activa Notificaciones de anuncios para recibir los anuncios de la iglesia el viernes por la mañana.
• Los menús ahora se abren como paneles, y las listas largas se abren en tu opción actual, como el capítulo que estás leyendo.
• Nuevo miembro & Visitante ahora es una guía paso a paso, con qué esperar en tu primera visita.
• Boletín Semanal: toca un himno para abrir su página del himnario o buscar sus videos en YouTube.
• Boletín Semanal: muestra cuándo se actualizó. La iglesia y la fecha siguen a la vista al desplazarte y, sin conexión, indica cuándo ves una copia guardada.
• Versículos de la Biblia: Guardar y Compartir ahora están arriba, y los himnos del versículo, al final.
• Versículo de hoy tiene una nueva lista de versículos, con los elegidos por la iglesia casi todos los sábados.
• Biblia: la lista de libros muestra cada grupo, como Pentateuco y Evangelios, en su propio recuadro con su nombre.
• Idioma y Tema: tu opción actual se distingue mejor.
• Sin conexión, la transmisión en vivo y los videos de himnos indican que necesitan internet.
• El audio de la Biblia sigue donde lo dejaste, aunque cierres la App.
• Sin conexión, el reproductor muestra «Sin conexión · no descargado» en un capítulo que no está en tu teléfono, con un enlace a Audio bíblico sin conexión.
• La notificación de audio y la pantalla bloqueada muestran el capítulo y el narrador en tu idioma.
• Con la App en chino, los títulos de los himnos se muestran en tu escritura, tradicional o simplificada.
• El boletín abre el himno correcto más a menudo, por ejemplo si el título de un canto empieza con un número.
• Un himno sin página de partitura ahora abre el índice del himnario en vez de una página inexistente.
• Tabletas: las tarjetas de libros de la Biblioteca en una misma fila ahora tienen la misma altura.
• En los menús largos, la flecha redonda de «más abajo» ahora desplaza la lista en vez de abrir la fila de debajo.
• Biblia: en Idiomas de lectura, toca cualquier parte de la fila de un ajuste para activarlo o desactivarlo.
• Con texto grande, las palabras quedan enteras y el texto se mantiene a la vista.
• Audio bíblico sin conexión indica lo que aún no se ha descargado, y sus botones de borrar dicen Borrar.
• Sobre la Denominación: los tres pilares muestran sus palabras enteras y ya no parecen botones.
• Inicio: los títulos de las tarjetas crecen con el tamaño del texto, de dos en dos por fila.
• Otras correcciones y mejoras.
```

### Google Play (production), at most 500 characters each

Promoting the internal testing build to production copies the testers' notes, the
release PR's title; replace them with these. Keep Play's language tags: `en-US`;
`zh-TW` and `zh-HK` (Traditional, the same text); `zh-CN` (Simplified); `es-US` and
`es-419` (Spanish, the same text).

#### Google Play · all languages (paste as one block)

Paste it into the Play Console's release notes as it is, tags included.

```text
<en-US>
• New: Announcement notifications on Friday mornings.
• Menus open as sheets, at your current choice.
• New Member & Visitor: a step-by-step guide.
• Bulletin: tap a hymn for its choices, and see when it was updated.
• Bible: books in named boxes; Save and Share at the top of a verse.
• Today's Verse: a new list, with church picks on most Sabbaths.
• Bible audio resumes after a restart and says when it can't play offline.
• Clearer large text.
• Other fixes and improvements.
</en-US>

<zh-TW>
• 新功能：「報告事項通知」，週五早上收到教會的報告事項。
• 選單以面板方式開啟，並直接顯示您目前的選擇。
• 「新會友／訪客」現在是逐步指南。
• 週報：點一下詩歌可選擇詩歌本或影片，並顯示最後更新時間。
• 聖經：每組書卷有自己的方框和名稱；經文的儲存和分享移到上方。
• 「今日經文」採用新的經文清單，大多數安息日顯示教會選的經文。
• 聖經有聲書會從上次停止的地方繼續播放；沒有網路時，會顯示章節未下載。
• 有聲書的通知以您的語言顯示章節與朗讀者。
• 詩歌標題以您選擇的繁體或簡體顯示。
• 影片會說明需要網路。
• 大字體更清楚。
• 團契頁面的星期六崇拜改稱「安息日崇拜」。
• 其他修正與改進。
</zh-TW>

<zh-HK>
• 新功能：「報告事項通知」，週五早上收到教會的報告事項。
• 選單以面板方式開啟，並直接顯示您目前的選擇。
• 「新會友／訪客」現在是逐步指南。
• 週報：點一下詩歌可選擇詩歌本或影片，並顯示最後更新時間。
• 聖經：每組書卷有自己的方框和名稱；經文的儲存和分享移到上方。
• 「今日經文」採用新的經文清單，大多數安息日顯示教會選的經文。
• 聖經有聲書會從上次停止的地方繼續播放；沒有網路時，會顯示章節未下載。
• 有聲書的通知以您的語言顯示章節與朗讀者。
• 詩歌標題以您選擇的繁體或簡體顯示。
• 影片會說明需要網路。
• 大字體更清楚。
• 團契頁面的星期六崇拜改稱「安息日崇拜」。
• 其他修正與改進。
</zh-HK>

<zh-CN>
• 新功能：“报告事项通知”，周五早上收到教会的报告事项。
• 菜单以面板方式打开，并直接显示您当前的选择。
• “新会友／访客”现在是逐步指南。
• 周报：点一下诗歌可选择诗歌本或视频，并显示最后更新时间。
• 圣经：每组书卷有自己的方框和名称；经文的保存和分享移到上方。
• “今日经文”采用新的经文列表，大多数安息日显示教会选的经文。
• 圣经有声书会从上次停止的地方继续播放；没有网络时，会显示章节未下载。
• 有声书的通知以您的语言显示章节与朗读者。
• 诗歌标题以您选择的简体或繁体显示。
• 视频会说明需要网络。
• 大字体更清楚。
• 团契页面的星期六崇拜改称“安息日崇拜”。
• 其他修复与改进。
</zh-CN>

<es-US>
• Nuevo: Notificaciones de anuncios, los anuncios de la iglesia el viernes.
• Los menús se abren como paneles, en tu opción actual.
• Nuevo miembro & Visitante: una guía paso a paso.
• Boletín: toca un himno para ver sus opciones.
• Biblia: libros en recuadros con nombre; Guardar y Compartir, arriba del versículo.
• Versículo de hoy: nueva lista, con los de la iglesia casi todos los sábados.
• El audio sigue donde lo dejaste y avisa si falta conexión.
• Texto grande más claro.
• Otras mejoras.
</es-US>

<es-419>
• Nuevo: Notificaciones de anuncios, los anuncios de la iglesia el viernes.
• Los menús se abren como paneles, en tu opción actual.
• Nuevo miembro & Visitante: una guía paso a paso.
• Boletín: toca un himno para ver sus opciones.
• Biblia: libros en recuadros con nombre; Guardar y Compartir, arriba del versículo.
• Versículo de hoy: nueva lista, con los de la iglesia casi todos los sábados.
• El audio sigue donde lo dejaste y avisa si falta conexión.
• Texto grande más claro.
• Otras mejoras.
</es-419>
```
