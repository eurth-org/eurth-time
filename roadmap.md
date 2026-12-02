# Roadmap

Time is a history timeline maker for fictional worlds, at time.eurth.org: tracks for nations, dynasties and the shared world, with reigns, wars and single events laid out on an axis that zooms from millennia down to days, all dated in the world's own calendar. It is one of Eurth's free worldbuilding tools.

Three parts: what comes next, what each release added (newest first), and what's not planned.

## Where to pick up

**The tool is built, at 0.4.2, on `@eurth/style` 1.11.0, and every rule of that handbook has been gone through against it (28 November 2026). It waits for its door: 17 December 2026, 00:00 in Brussels.** Nothing is left to build. The launch starts itself, on time, whatever GitHub's scheduler does (0.4.2). What stands between Time and its door is under "Before the door": one thing only Stijn can do, and three that can't be checked from a desk.

Before any change: `npm install`, then `npm run check`, `npm run build`, `npm test`, `npm run axe` and `npm run smoke`. All five must pass before and after. Astro wants Node 22.12 or newer: put Homebrew's `node@24` first on `PATH` if the default is older (`export PATH="/opt/homebrew/opt/node@24/bin:$PATH"`; `node@26` was broken on this machine on 22 November). `HANDBOOK.md` in `node_modules/@eurth/style/` wins over anything here, and it changes: the nightly run takes every new 1.x release, so read its roadmap again before a change of any size.

Where things are:

- `src/tool/`: the timeline's logic as plain TypeScript (no DOM), and the two Svelte components that draw it, `Timeline.svelte` and `Chart.svelte`. `engine.ts` is the only file that imports `@eurth/calendar`.
- `src/content/`: the guide, the glossary, the three examples and the small timelines that illustrate the written pages, as data.
- `src/assets/mark.svg`: Time's own mark. `npm run images` makes the favicon, the icons and the sharing image from it.
- `src/pages/`: Timeline, Examples, Guide, Glossary, the embed page and the 404 page.
- `tests/`: the logic, the words, the exports, the built pages, the handbook's rules in Time's own source (`handbook.test.ts`), and the suite's shared checks (`shell.test.js`).

## Next

### Before the door

For Stijn to do:

- **Give the hub Time's mark.** tools.eurth.org shows each tool's own mark behind its open door, from `src/data/marks/` in eurth-org/eurth-tools, which has none for Time. Copy `src/assets/mark.svg` from this repository to `src/data/marks/time.svg` there (that repository is not this session's to change).
- **Nothing for the launch itself.** It no longer needs a hand at the button (see 0.4.2). On the evening of 16 December the Actions tab should show one "Launch" run that says it is holding the door, and from 21:10 in Brussels its second job, building; a look is a comfort, not a duty. Should no run be holding by then: Actions, "Launch", "Run workflow" on `main`, with both boxes left empty. Afterwards: delete `launch.yml`, submit the sitemap, and tell the forum.

Can't be checked from here:

- **That the deploy itself works.** The organisation's `CLOUDFLARE_API_TOKEN` is there and this repository may use it (checked), the hub deploys with the same secret to the same account (checked, 28 November), `time.eurth.org` has no DNS record in the way (checked), and `wrangler deploy --dry-run` accepts the configuration. What is not known until the night: that the token may create a new Worker named `eurth-time` and its custom domain.
- **The real calendar maker.** Its "Use in a timeline" link should open `time.eurth.org/?cal=…`, and Time should show an empty timeline in that calendar. The reading side is tested against the package's own packed form; the other site doesn't exist yet. Its door is the day before Time's.
- **Hands and ears.** Pinch to zoom and dragging a thing along the axis on a real phone, a pass with a screen reader over the chart's listbox, a real sheet of paper from the print dialogue, and Safari (pictures on cards and the WebP button were tried in Chromium only). All are built to the standards and checked by axe and the smoke test; none has been tried on a device.

Asked of `@eurth/style`, not blocking the door:

- **The launch that starts itself belongs in the suite.** `launch.yml` here no longer matches the starter, on Stijn's word: it asks `tools/launch-gate.mjs` first. Every tool's launch has the same trouble with GitHub's scheduler, and so has the hub's nightly run, which builds for the coming midnight and gives up when midnight is more than two hours away: started at five in the morning, as it has been every night, it fails on any night a door should open. The doorkeeper is written to be lifted into `tool-launch.yml` and the starter as it is.
- **A bare page for embeds.** The handbook's checks ask every page for the shared shell, so the embed page (`/embed/?t=…`) carries the header and footer inside its frame. It works and it is honest, but a timeline in a forum post wants less. The handbook is silent on embeds, so this is a request to `@eurth/style` (a `Page` without the shell, still under the same headers), not something to work around here.
- **Two of its adoption checks pass on any page.** `adoptionSuite` looks for `eu-pagehead` and `eu-…-art` in the whole built file, where the stylesheet inside each page names every class: Time's written pages passed that check before they had a head or a picture. Time's own tests look at the markup with the stylesheet left out (`tests/site.test.ts`); the shared check would do well to do the same.

### Decided

Stijn settled these on 16 November 2026. They are how Time works, not open questions.

1. **Dynasty reigns.** The profile's `dynasty` section holds no dates, so Time reads a `reigns` list from it when Dynasty writes one (a name, `from`, and `to` unless still reigning; years, compact dates or dates in words) and offers "Add the reigns of…" when it finds one. Until then nothing shows. The shape asked for is in the shared notes of the sessions that built the tools.
2. **The whole timeline in the profile.** The handbook says a section is small; the brief says any timeline can be saved in the profile, since a long one can't fit a link. Time follows the brief the way Calendar does: the schema's own small fields as a digest, and the whole timeline under `timeline.definition`. The schema keeps unknown keys, so nothing had to change in `@eurth/profile`.
3. **"Collaborators can add their nation as a track"** (on the mock-up, not in the brief) came after the first version, in 0.2.0: paste a friend's link or pick their profile, and their tracks join yours.
4. **The page is called "Timeline",** as the brief has it, not "Maker" as on the mock-up.
5. **Pictures on cards are carried in the profile file,** not linked, and a timeline with pictures has no link (0.3.0). Stijn first chose to wait for `@eurth/style`, then chose this.
6. **No Worker for now,** so no link preview picture per timeline: it stays under "Later".

### Later

- **A link preview picture per timeline.** *Not now: Stijn decided on 16 November 2026 not to add a Worker for the time being.* A preview picture has to be at an address a forum or a chat app can fetch, drawn from the timeline in the link: that is code running on the server for every such request. Time stays static files only, as the handbook asks of every tool whose brief does not say otherwise, and the free plan's limits (100,000 Worker requests a day and 10 ms of processor time each, for the whole account) are shared by all the tools. The drawing code stays ready for the day it is wanted: `timelineSvg` runs anywhere and needs no browser. What would be missing then is a Worker script in `wrangler.jsonc` and a way to turn the SVG into the PNG that link previews want.

## 2 December 2026: About, in Time's own words (no release)

Stijn asked for each tool to write its own description, for the About window that `@eurth/style` 1.15.0 puts on every page (the About pill, the "?" on the name's line, and the ? key).

- **What Time does, said by Time.** `about` in `eurth.config.mjs` is two short paragraphs: tracks, spans and events on an axis that zooms from millennia down to days; then how to begin (Random or an example), dates as you would write them, your own calendar from a profile file, and the reality check. Until now the window showed the description written for search engines.
- **No shortcuts to list, and none to switch off.** Every key Time listens for (the arrows, Enter, plus, minus, nought and the rest in `src/tool/nav.ts`) acts only while the chart has focus, so they are the chart's own keyboard operation and not page-wide shortcuts: `keys` is left out, and nothing needed the `shortcutsOn()` check. The "Keys" list under "The timeline in words" stays where it was.
- `@eurth/style` 1.15.1 (from 1.13.0) and `@eurth/profile` 1.1.1 (from 1.0.1) with it, as the nightly run would have brought them.

## 28 November 2026: 0.4.2, a launch that starts itself

Stijn asked for the launch to run smoothly and on time, with no error, and without a hand at the button.

- **What was wrong.** The launch was one line of cron, 22:30 UTC on the evening before the door. GitHub starts this organisation's scheduled runs hours late: on each of the twelve nights from 17 to 28 November the nightly run, due at 23:10 UTC, began between 03:02 and 06:55, in every repository at the same moment. Left to that, the door would have opened in the small hours.
- **A doorkeeper** (`tools/launch-gate.mjs`, asked first by `launch.yml`). The workflow is scheduled every half hour from noon on 15 December to noon on the 17th. Whichever run GitHub starts first inside the last day before the door picks the launch up and holds it; a job may not run longer than six hours, so it holds for five and hands the door to a fresh run, which GitHub starts at once, since a run started by a workflow doesn't wait in the scheduler's queue. Two hours and fifty minutes before the door it lets the suite's launch go, which builds, checks, tests, waits for 00:00 and deploys, as before. That part is untouched, and so are `LAUNCH_AT` and the door.
- **No errors on the way.** A run that comes too early, finds the door held, or finds the site live says so and ends green. If everything comes after the door, the first run opens it at once. If a run dies, the next half hour's takes over. Left in place after the launch, the file finds the door open and stops.
- **The button still works,** any time in the last day, and it can be rehearsed: `gh workflow run launch.yml -f rehearsal=+4` walks the whole path in five minutes with a pretend door, and launches nothing.
- **Checked:** the night is played out in the tests (`tests/launch.test.ts`) under every lateness: on time, late by the same amount up to a day, nothing started until the small hours as in November, every run late by a different amount with four in ten never starting (200 rolls), one press of the button at any minute of the last day, and thirty runs at once. In each the door opens at 00:00 and exactly one run launches. Rehearsed on GitHub itself as well, on the day it was written.

## 28 November 2026: 0.4.1, an hourglass

- **The mark is an hourglass,** on Stijn's suggestion: an hourglass says "time" at a glance, where a bar on an axis had to be explained. The sand runs down in gold, and where it lands stands the Eurth yurt, as it is. It is in front of the name on every page, and the favicon, the home-screen icons and the sharing image are made from it. The hub's copy (see "Before the door") is this file.

## 28 November 2026: 0.4.0, onto the suite's new parts

Still not live: the door is 17 December. Stijn asked for Time to be read against the handbook again and made ready for launch. It had been built against `@eurth/style` 1.0.1 and had taken ten releases since without reading them; four of the suite's shared checks were failing on every push (eurth-org/eurth-time#1).

- **A mark of its own, with the yurt in it** (first a span on an axis; an hourglass since 0.4.1): the yurt sits in it as it is, placed and scaled and not redrawn. It stands in front of the name on every page, the 404 page too, and is the favicon, the home-screen icons and the mark on the sharing image.
- **Random, first in the toolbar.** It rolls a small invented history in the calendar in use: two nations, a ruling house and the world they share, with reigns of uneven length, one war and the treaty that ended it, and a few dates nobody is sure of. It follows the guide's own advice, and a roll the reality check would question is rolled again. With nothing to lose it rolls at once; otherwise it asks, once. Start again, Delete and Delete track turn red when pointed at and say what goes.
- **Sections.** Everything on the page is a card under a heading with an icon: the timeline, the card of what is selected, "This timeline", "Calendar", "From elsewhere", "Save & share", "Export", "Reality check" and "The timeline in words".
- **"Save & share" and "Export".** One card with the share row (Copy link, Share, Copy picture, Copy description, and now Copy Markdown) and the profile's Load and Save, with a line saying where the timeline lives. A second card with the timeline as text: Markdown first, then the wiki table, CSV and the embed's frame, each to read, copy or download. The picture's own downloads sit with the picture, in a row that begins "Download as".
- **Markdown** (`src/tool/markdown.ts`): a heading, the summary, a table for the eras and one for each track, the links from the cards, and the link that brings the timeline back. Nothing a visitor typed can turn into markup.
- **Written pages that show what they explain.** The guide, the glossary and the examples open with the suite's page head. The guide has seven small timelines of its own, three of them as pairs of a thing done badly and the same thing done well (one track or two, even reigns or uneven, no doubt or some), a contents list, and a closing panel; six glossary terms have a picture; the examples are a gallery of tiles. Every picture is drawn when the site is built, by the code that draws the tool, says what it shows, and (in the guide) opens in the tool.
- **Smaller things the handbook asks for now.** Animated line icons on Add, Save, Delete, the downloads and the imports. The chosen track is eurth-blue with a tick, as everything chosen is. Pictures are named by the suite's `pictureFilename`. Time's line in the footer's "With thanks". `npm run smoke`, and `npm run check` now checks the Svelte components' types too.
- **Three faults found by the audit and fixed.** A link on a card, and the link to Eurth in the guide, went to another site without saying where the visitor came from (`?ref=`). So did the button to the calendar maker, which no build before the calendar's door can show: it turned up only in a build made for Time's own door. And one colour was written by hand in the source, the white under a JPEG; it comes from the tokens now.
- **Checked:** 383 tests (Random in three calendars over 150 rolls each, Markdown against hostile text, every figure drawn whole and read back from its link, the handbook's rules in the source and in the markup), the suite's shared checks with nothing skipped, axe with no findings, and the smoke test in real Chrome. The same again on a build made for the door's time, as the launch workflow makes it. The launch files are as they were: `launch.yml`, `LAUNCH_AT` and `wrangler.jsonc` match the starter of 1.11.0 but for Time's own name, date and address.

## 16 November 2026: 0.3.0, pictures on cards

Still not live: the door is 17 December.

- **Pictures on cards, carried in the profile file.** An event or a span can have a picture, which shows on its card. It is picked from the device, made small in the browser and kept inside the timeline's own data; nothing is uploaded, nothing is loaded from anywhere else, and nothing changed in the content security policy or in `@eurth/style`. Stijn first chose to wait for `@eurth/style` to allow pictures by link, then on the same day (16 November 2026) chose this instead, and accepted what it costs: **a timeline with pictures does not fit in a link, and is saved as a profile file only.**
  - *The link says so.* With a picture on any card, Time offers no link to the timeline: the address bar goes back to the plain address, Copy link says it is only the link to Time and why, the embed refuses for the same reason, and the note under the buttons points to the profile file, as it does for a timeline that is too long. A link is never made without its pictures in silence: should one be made anyway, it carries the number it left behind and says so when it is opened.
  - *The caps* (`src/tool/picture.ts`): 640 pixels on the longest side; 120,000 characters per picture as stored, about 90 KB; 12 pictures on a timeline; 1,200,000 characters for all of them, which leaves the rest of a 2 MB profile file to everything else. JPEG, PNG or WebP; no SVG, which can carry script, and no GIF.
  - *Made small, and stripped.* A picture is drawn to a canvas no larger than the cap and stored as WebP (or JPEG where the browser makes no WebP), with less quality and then fewer pixels until it fits. Drawing it afresh leaves behind everything the file said about where and when it was taken.
  - *Words for it.* A picture needs a description, or to be marked as decorative; the form won't save one with neither. A decorative picture is passed over by screen readers and left out of the words.
  - *From a file, nothing is trusted.* `normalize.ts` keeps a picture only if it is a `data:` image of an allowed type, under the cap, whose first bytes are what its type says, with a description or the decorative mark; anything else is left out and said to be. The pixel cap is kept where pictures are added; a file edited by hand is held to the byte cap, and a card shows every picture at card size.
  - *What each export does with a picture.* The text version, Copy description and the description inside an exported picture say what it shows ("Picture: …"). The SVG, PNG and WebP of the chart and the printed sheets leave it out: they draw the chart, and cards are not on it. The wiki table has its description in the notes, since a picture would have to be uploaded to the wiki first. The CSV has a `picture` column with the description; reading a sheet back brings no pictures in. The embed is refused, as above. The profile file carries the picture itself.
- **Checked:** 332 tests (what counts as a picture and what does not, the caps, a profile file with every picture it may carry read back by the real `@eurth/profile`, each export), the suite's shared checks, and axe with no findings; tried in a desktop browser with a 3000 by 2000 pixel PNG, which came out as a 640 by 427 WebP of 77,000 characters.

## 16 November 2026: 0.2.0, the "Later" list

Eight of the ten things that were under "Later", built one at a time. Still not live: the door is 17 December.

- **Things still going on end at the present.** A span or an era marked "still going on" used to be drawn to the edge of whatever was on screen, so that zooming out made a republic of ninety years last a million. Stijn spotted it in the examples. It now runs to the timeline's present and stops: the latest date on the timeline, or a present you give it ("The present", under "This timeline"), which travels in the link and the profile. The view that shows everything reaches as far as that present.
- **Two faults fixed that the checks on one machine had missed.** A label cut short on a bar or an era ("Modern…") was seen but not said: the name read out for it had the whole label. It only showed with the fonts CI uses, where it failed the accessibility check. Labels are now cut by the stylesheet, with the whole label in the page. And the page built its text version twice on every load: an event with no duration and no text left an empty piece of text that the page could not pick up from the server's HTML, so it threw the server's work away and started again. Both have tests now.
- **Carry things along the axis.** The thing whose card is open can be dragged to another date, and a span or an era by either end; the chart shows it as it goes and records it once, when it is let go, so one undo puts it back. With the keyboard, Alt with Left or Right moves the thing by a day, a month or a year as the zoom has it, and Alt and Shift moves only a span's end. A date stays as fine as it was given: a day moves by days, a year by years, a decade by decades (and correctly across year 1, where round numbers count the other way). An end can never pass its start.
- **Groups of tracks.** Give a track a group (a continent, an alliance): neighbouring tracks of one group are headed by its name, and pressing the name folds them away into a single hollow bar that covers the stretch of time they span and says how much is under it. Folded tracks are left out of the keyboard's round, the pictures and the printed sheets; choosing one of their things in the words below brings the group back. The group travels in the link, the profile and the CSV; what is folded is for the visit only.
- **A second calendar on the axis,** so that two nations can each read the timeline in their own reckoning. Choose the Gregorian calendar or the one in a loaded profile, and the axis gains a second row of labels with round numbers of its own, each row named; a card gives its date in both; the pictures and the printed sheets carry both rows; and the link remembers (`&also=`). Both calendars must be tied to Earth, or there is no reading one in the other.
- **A reality check,** as Flagwright checks a flag. Under the timeline, a list of where the history differs from how things have gone on Earth, each with a button that shows the thing in question: a reign longer than any on record, reigns all of a length or too long on average, a war that runs for generations, a cathedral built in a few years, spans that all last a round number, old dates known to the day, a long past with no doubt in it, and a history made only of events. Lengths are measured in Earth's years, whatever the calendar, and written in the calendar's own. It can't say a history is good; it says what is worth a second look.
- **Print.** What is on screen, on one sheet or spread across up to twelve, each a page of its own with the title, the dates it covers and its place in the run. Spread wider, labels the screen had no room for find room. It goes through the browser's own print dialogue, which is also how it becomes a PDF; paper is light, so the sheets are drawn in the light theme.
- **Tracks from someone else's timeline.** Paste a link or pick a profile, and its tracks and eras join yours; theirs stays as it was. That is how a shared world's history is built without accounts. When the two timelines are in different calendars and both are tied to Earth, the newcomer's dates are turned into yours: a day stays the same day, a month or a year becomes the one its middle falls in, and a decade or century becomes "about" a year. When either calendar has no link to Earth, Time says so and adds nothing.
- **Import from CSV.** The columns the export writes, in any order, or a sheet typed by hand with a title and a date in each row; dates are read from the compact code when it is there, otherwise from the words, in the timeline's calendar. Rows join the track of their name or start a new one, and nothing already there is added twice. What can't be dated is left out, and undo takes the whole import out again.
- **WebP beside PNG** for the picture, in the same sizes. A browser that can't make a WebP hands back a PNG, and Time says so and names the file for what it is.
- **Checked:** 317 tests now (CSV there and back, calendars converted day for day, decades stepped across year 1, groups in the layout, the sheets, the reality check on every example), the suite's shared checks, and axe with no findings; each feature tried by hand in a desktop browser. The launch is untouched: `launch.yml`, `LAUNCH_AT` and the no-spoilers check are as they were.

## 16 November 2026: 0.1.0, built and waiting for its door

The first version, not yet live.

- **The timeline.** Tracks for a nation, a dynasty, the shared world or anything else, each with spans (a reign, a war, the life of a state; "still going on" is allowed) and events (a single date). Eras across the top. A year axis that zooms from thousands of millions of years down to single days.
- **Dates in the world's own calendar,** through `@eurth/calendar` 1.0.0: its months, its days outside the months, its eras on both sides of year 1. A calendar arrives in a profile or in a `?cal=` link; without one, the Gregorian calendar. Dates are typed as they are written ("17 Harvestmoon 1022 FS", "44 BCE", "1022-09-17"), and a date that doesn't exist gets a plain explanation with examples that do.
- **Uncertain dates, shown as such:** "c. 1650", "1650s", "17th century". A loose event has a hollow marker and a bracket as wide as its date; a loose end of a span is hollow and dashed; and every place a date is written says "c.".
- **Deep time.** Past the ten million years the calendar engine counts day by day, Time counts in whole years, as far as a hundred thousand million either way.
- **The card.** Choose an event or a span to see its title, date, text and links, and to change them: label, dates, track, text, tone and up to four https links. Undo and redo, for the visit.
- **Keyboard.** The chart is a list to choose from: left and right along a track, up and down to the nearest thing in time on the next, Page Up and Down through everything, Enter to open the card, Escape to close it, plus and minus to zoom, nought to show all, Shift with the arrows to slide.
- **The timeline in words,** on the page: a summary, then every era, span and event in the order things happened, each with a full-size button that selects it on the chart. It is what a screen reader reads, what a search engine reads, and what "Copy description" copies.
- **Never colour alone.** Every span carries its label on the bar or beside it; tones are a help to the eye, named in words in the picker, and drawn from the suite's text colours so that a label on a bar meets the same 7:1 as text on the page, in both themes.
- **Saving.** A short timeline lives in its link (`?t=1.…`, with its calendar in `?cal=`). Any timeline saves in the nation's profile file, in the `timeline` section: a digest any tool can quote, and the whole timeline. Time reads `calendar` and `dynasty` and writes neither.
- **Exports.** SVG and PNG of the visible range in the theme on screen (PNG also in the suite's six sharing sizes), a sortable wiki table for a history section, CSV, an iframe to embed on eurth.org, Copy description, Copy picture and the suite's share dialog.
- **The signature touch:** axis labels fade in as they find room and out as they lose it, like place names on a map; at rest a label is wholly there or wholly gone, so it always reads. The steps between labelled years nest (1, 5, 10, 50…), so zooming in only ever adds labels.
- **The easter egg:** date something before the Big Bang.
- **Pages:** Timeline, Examples (three invented histories in three calendars: Gregorian, the Selunnan Reckoning and the Kharan Long Year), Guide (how to build a believable history: causes and consequences, parallel tracks, three speeds of time, how long things really take, with a source for every figure) and Glossary (31 terms).
- **The suite's kit,** from `@eurth/style` 1.0.1 and its starter: Astro pages with the tool as a Svelte island, the shared header and footer, security headers, service worker, manifest, sitemap, and the workflows for CI, the nightly rebuild and the launch.
- **Checked:** 249 tests (dates round-trip in five calendars, hostile links and files, the layout at any zoom, every export, the built pages, the profile against the real `@eurth/profile`), the suite's shared checks (contrast, headers, privacy, no spoilers, pages, launch date), axe on every page in both themes with no findings, and Lighthouse within the suite's limits in CI.

## 14 November 2026: groundwork (no release)

- The brief saved as `CLAUDE.md`; the public repository eurth-org/eurth-time created.
- Read the sibling projects as they stood that evening (eurth-style, eurth-profile, eurth-calendar, eurth-flag and the mock-up board) and wrote the plan, which Stijn agreed to.
- The core, as plain TypeScript with tests and no site: dates behind a small interface, with a stand-in engine until `@eurth/calendar` was released later that night; the model; the axis and the layout; the words; saving; the exports; the guide, glossary and examples.

## Not planned

- **Accounts, a server or live editing together.** A timeline lives in its link or in the profile file. Sharing it means sharing one of those.
- **Browser storage.** No local storage, cookies or IndexedDB. "Save" is a link or a download.
- **Times of day.** The smallest step is a day. A battle that turns at noon says so in its text.
- **Real-world history as ready-made data.** The examples are invented. Plenty of sites chart Earth's history; this one is for worlds that don't exist.
- **AI-written histories.** The guide teaches how to write one; the tool doesn't write it for you.
- **Converting between two invented calendars that share no link to Earth.** There is nothing to convert through.
- **Pictures by link.** A picture fetched from a wiki or a forum would be a request to another address, which the handbook's first privacy rule and the suite's content security policy both forbid. Pictures are carried in the profile file instead (0.3.0).
- **A compressed link.** Packing a longer timeline into a link would need the browser's stream compression, which makes reading a link a wait; a long timeline belongs in the profile file.
- **Trackers and analytics.**
