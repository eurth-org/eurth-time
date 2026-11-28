<script lang="ts">
  /*
   * Time, the tool: one Svelte component, hydrated on the start page and, read-only, on the
   * embed page. It holds the state and the wiring; the logic is in the plain modules beside it
   * (model, axis, layout, describe, link, profile and the exports), which is where the tests are.
   *
   *   - the timeline lives in the link (?t=… and ?cal=…), read safely on arrival and kept in
   *     step after; a timeline too long for a link is saved in the nation's profile file;
   *   - nothing is stored: undo is a list of timelines in memory, for this visit only;
   *   - everything on the chart is also there as words, with a full-size button for each thing;
   *   - only tokens and eu- classes: no colour, font or spacing of its own.
   */
  import { faMarkdown, faWikipediaW } from '@fortawesome/free-brands-svg-icons';
  import {
    faAlignLeft,
    faArrowDown,
    faArrowUp,
    faCheck,
    faCircleInfo,
    faCode,
    faExpand,
    faFileCsv,
    faFileExport,
    faGripLines,
    faImage,
    faMagnifyingGlassMinus,
    faMagnifyingGlassPlus,
    faPen,
    faPeopleArrows,
    faPrint,
    faRotateLeft,
    faRotateRight,
    faScaleBalanced,
    faShareNodes,
    faTimeline,
    faXmark,
  } from '@fortawesome/free-solid-svg-icons';
  import { createProfile, getSection, pickProfile, setSection, type EurthProfile } from '@eurth/profile';
  import ProfileButtons from '@eurth/profile/ProfileButtons.svelte';
  import { PICTURE_SIZES, calm, download, fileSlug, getPrefs, pictureFilename, ref, resolveColors, svgToPicture, toast } from '@eurth/style';
  import ExportPanel, { type ExportFormat } from '@eurth/style/components/ExportPanel.svelte';
  import Icon from '@eurth/style/components/Icon.svelte';
  import Line from '@eurth/style/components/Line.svelte';
  import RandomButton from '@eurth/style/components/RandomButton.svelte';
  import ShareButtons from '@eurth/style/components/ShareButtons.svelte';
  import { lineCalendar, lineConfirm, lineDownloadOutline, lineEdit, lineFileImport, linePlus, lineTrash } from '@eurth/style/line';
  import tokens from '@eurth/style/tokens.json';
  import { onMount, untrack } from 'svelte';
  import { EXAMPLES } from '../content/examples';
  import { clampView, defaultView, fitView, panView, resizeView, viewLabel, viewPrecision, xOf, zoomView, type View } from './axis';
  import Chart from './Chart.svelte';
  import { canConvert, convertDate, convertTimeline, sameCalendar } from './convert';
  import { timelineCsv, timelineFromCsv } from './csv';
  import { calendarName, countLine, describeItem, describeTimeline, descriptionText, formatStretch } from './describe';
  import { embedCode, embedHeight, embedLink } from './embed';
  import { GREGORIAN_CALENDAR, engineFor, type CalendarData } from './engine';
  import { dateOfDay, dateRange, formatDate, isBeforeBigBang, parseDate, type FuzzyDate } from './fuzzy';
  import { canRedo, canUndo, record, redo, startHistory, undo } from './history';
  import { extentOf, groupNames, guessWidth, hiddenTracks, presentDay, type LayoutOptions } from './layout';
  import { encodeTimeline, linkProblem, timelineFromLink, timelineLink } from './link';
  import { timelineMarkdown } from './markdown';
  import { LIMITS, TRACK_KINDS, emptyTimeline, getItem, picturesOf, sameRef, titleOf, type Ref, type Timeline, type Track, type TrackKind } from './model';
  import { PICTURE_LIMITS, PICTURE_TYPES, SHRINK_STEPS, fitWithin, pictureType, type Picture } from './picture';
  import { KEY_HELP, move, navOrder, revealView, type KeyAction } from './nav';
  import { cleanUrl } from './normalize';
  import { SHEET_CHOICES, printSheets } from './print';
  import { addEra, addEvent, addSpan, addTrack, addedLine, appendTracks, mergeTimeline, moveItem, moveTrack, removeItem, removeTrack, setAlso, setCalendar, setPresent, setTitle, updateItem, updateTrack } from './ops';
  import { readProfile, toProfileSection } from './profile';
  import { randomTimeline } from './random';
  import { reviewTimeline } from './review';
  import { moveInTime, shiftDate, stepDate, type Part } from './shift';
  import { timelineSvg } from './svg';
  import { TONES, svgTheme } from './theme';
  import { timelineWikitext } from './wikitext';

  // Passed in by the page: browser code never imports eurth.config.mjs (see the note there).
  let {
    siteName,
    siteUrl,
    embed = false,
    calendarMaker = null,
  }: {
    siteName: string;
    /** The site's own address, without a slash at the end. */
    siteUrl: string;
    /** The read-only timeline of the embed page. */
    embed?: boolean;
    /** The calendar maker's address, once it has launched; the page knows, the browser must not guess. */
    calendarMaker?: string | null;
  } = $props();

  /** What the plain address opens: the first example, so that a newcomer sees a timeline and not an empty box. */
  const START = EXAMPLES[0]!.timeline;
  const START_PACKED = encodeTimeline(START);

  /** The chart on a screen: rows tall enough to press, labels in the suite's 14-pixel type. */
  const SCREEN: Partial<LayoutOptions> = { eraHeight: 44, spanHeight: 44, eventHeight: 44, rowGap: 6, trackPad: 10, axisHeight: 40, marker: 16, labelGap: 8, barPad: 12 };

  // What the page opens with, before the link has been read. A page is an embed or it isn't, for
  // as long as it is open, so this is read once and never again.
  const opening = untrack(() => (embed ? emptyTimeline() : START));
  let story = $state.raw(startHistory<Timeline>(opening));
  let width = $state(1000);
  let view = $state.raw<View>(wholeView(opening, 1000));
  let measure = $state.raw<(text: string, bold: boolean) => number>((text, bold) => guessWidth(text, bold) * 1.1);
  let active = $state.raw<Ref | null>(null);
  let selected = $state.raw<Ref | null>(null);
  let selectedTrack = $state<number | null>(null);
  let editing = $state(false);
  let profile = $state.raw<EurthProfile | null>(null);
  let offered = $state.raw<{ calendar: CalendarData; reigns: Track | null }>({ calendar: null, reigns: null });
  let ready = $state(false);
  let fitted = false;
  /**
   * The timeline as it arrived: the starting example, one from a link or a profile, or the last
   * roll of Random. While that is still what is on screen, nobody has made anything here, and
   * Random has nothing to ask about.
   */
  let pristine = $state.raw<Timeline | null>(opening);

  /** The timeline as it would be if the thing being dragged were let go now: shown while the drag lasts, never recorded. */
  let preview = $state.raw<Timeline | null>(null);
  const timeline = $derived(preview ?? story.present);
  const engine = $derived(engineFor(timeline.calendar));
  /** The second calendar the axis and the cards are read in, when there is one. */
  const also = $derived(timeline.also === null ? null : engineFor(timeline.also));
  /** The groups folded away, by name. For the visit only: a link always opens with every track showing. */
  let folded = $state.raw<string[]>([]);
  const collapsed = $derived(folded.filter((name) => timeline.tracks.some((one) => one.group === name)));
  const hidden = $derived(hiddenTracks(timeline, collapsed));
  const options = $derived<Partial<LayoutOptions>>({ ...SCREEN, measure, collapsed });
  const description = $derived(describeTimeline(timeline, engine));
  const order = $derived(navOrder(timeline, engine, hidden));
  const card = $derived(selected === null ? null : describeItem(timeline, engine, selected));
  /** The picture on the card that is open, when it has one. */
  const cardPicture = $derived.by(() => {
    const item = selected === null || selected.kind === 'era' ? null : getItem(timeline, selected);
    return item !== null && 'picture' in item ? item.picture : null;
  });
  const track = $derived(selectedTrack === null ? null : (timeline.tracks[selectedTrack] ?? null));
  const empty = $derived(timeline.tracks.length === 0 && timeline.eras.length === 0);
  /** Whether there is work here that Random or Start again would replace. */
  const touched = $derived(!(empty && timeline.title === '') && story.present !== pristine);
  /** This site's own host, for the ?ref= that links to other sites carry. */
  const host = $derived(ready ? location.host : new URL(siteUrl).host);
  const findings = $derived(embed ? [] : reviewTimeline(timeline, engine));

  // The link. The plain address is the starting example; anything else, an emptied timeline
  // included, carries itself.
  // Before the page has loaded there is no address to read: the site's own, then. After, the
  // address the page is really at, which is the same thing once the site is live.
  const base = $derived(ready ? `${location.origin}/` : `${siteUrl}/`);
  // The link, like the profile file, follows what has been let go, not a drag still in the hand.
  const isStart = $derived(story.present.calendar === null && story.present.also === null && encodeTimeline(story.present) === START_PACKED);
  const link = $derived(isStart ? base : timelineLink(base, story.present, true));
  // Why there is no link to hand out, when there is none: the timeline has pictures on its cards, or it is too long.
  const problem = $derived(linkProblem(story.present, link));
  const fits = $derived(problem === null);
  const name = $derived(timeline.title === '' ? 'A timeline' : timeline.title);

  function wholeView(of: Timeline, across: number): View {
    const dated = engineFor(of.calendar);
    const extent = extentOf(of, dated);
    return extent === null ? defaultView(dated, across) : fitView(dated, extent, across);
  }

  onMount(() => {
    // A link is someone else's input: timelineFromLink never throws and cleans every value.
    const arrived = timelineFromLink(location.search);
    if (arrived !== null) {
      story = startHistory(arrived.timeline);
      pristine = arrived.timeline;
      if (arrived.issues.length > 0) toast("Some of this link couldn't be read. What could be is here.");
    }
    // Measure labels with the page's own type, so they fit as drawn and not as guessed.
    const context = document.createElement('canvas').getContext('2d');
    if (context) {
      const family = getComputedStyle(document.body).fontFamily;
      const known = new Map<string, number>();
      measure = (text, bold) => {
        const key = `${bold ? 'b' : 'n'}${text}`;
        let size = known.get(key);
        if (size === undefined) {
          context.font = `${bold ? 700 : 400} 14px ${family}`;
          size = context.measureText(text).width;
          if (known.size < 5000) known.set(key, size);
        }
        return size;
      };
    }
    ready = true;
  });

  // The chart reports its width; the view follows. The first time, and whenever a whole new
  // timeline arrives, the view shows all of it.
  $effect(() => {
    if (!ready || width <= 0) return;
    if (!fitted) {
      fitted = true;
      view = wholeView(timeline, width);
    } else if (view.width !== width) view = resizeView(view, width);
  });

  // The address bar follows the timeline, so the link can be copied from there too.
  $effect(() => {
    if (!ready || embed) return;
    history.replaceState(history.state, '', fits ? link : location.pathname);
  });

  let frame = 0;
  /** Where a glide in progress is heading. A second press of + zooms from there, not from half-way. */
  let goal: View | null = null;
  const heading = (): View => goal ?? view;

  function settle() {
    cancelAnimationFrame(frame);
    goal = null;
  }

  /** Moves the view there in a fifth of a second, or at once when motion is switched off. */
  function glide(to: View) {
    cancelAnimationFrame(frame);
    const target = clampView(engine, to);
    if (calm()) {
      goal = null;
      view = target;
      return;
    }
    goal = target;
    const from = view;
    const began = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - began) / 180);
      const eased = 1 - (1 - t) ** 3;
      view = { start: from.start + (target.start - from.start) * eased, end: from.end + (target.end - from.end) * eased, width: target.width };
      if (t < 1) frame = requestAnimationFrame(step);
      else goal = null;
    };
    frame = requestAnimationFrame(step);
  }

  function commit(next: Timeline) {
    story = record(story, next);
  }

  /** A whole new timeline: from a profile, or a clean slate. */
  function replace(next: Timeline) {
    commit(next);
    clear();
    settle();
    view = wholeView(next, width);
  }

  function clear() {
    selected = null;
    active = null;
    selectedTrack = null;
    editing = false;
  }

  function stretchOf(ref: Ref) {
    return order.find((item) => sameRef(item.ref, ref));
  }

  function reveal(ref: Ref) {
    const item = stretchOf(ref);
    if (!item) return;
    const from = heading();
    const next = revealView(from, { first: item.first, last: item.last });
    if (next !== from) glide(next);
  }

  function pick(ref: Ref) {
    active = ref;
    selected = ref;
    selectedTrack = null;
    editing = false;
  }

  function show(ref: Ref) {
    // A thing on a track that is folded away: bring its group back first.
    const group = ref.kind === 'era' ? '' : (timeline.tracks[ref.track]?.group ?? '');
    if (group !== '') folded = folded.filter((name) => name !== group);
    pick(ref);
    reveal(ref);
  }

  function toggleGroup(name: string) {
    const folding = !folded.includes(name);
    folded = folding ? [...folded, name] : folded.filter((one) => one !== name);
    if (!folding) return;
    // What is folded away can't stay selected.
    const gone = (ref: Ref | null) => ref !== null && ref.kind !== 'era' && timeline.tracks[ref.track]?.group === name;
    if (gone(selected)) selected = null;
    if (gone(active)) active = null;
    if (selectedTrack !== null && timeline.tracks[selectedTrack]?.group === name) selectedTrack = null;
    editing = false;
  }

  function zoom(factor: number) {
    // About the thing the keyboard is on when it is in view; otherwise about the middle.
    const item = active === null ? undefined : stretchOf(active);
    const from = heading();
    const at = item === undefined ? -1 : xOf(from, item.first);
    glide(zoomView(engine, from, factor, at >= 0 && at <= from.width ? at : from.width / 2));
  }

  function key(action: KeyAction) {
    if (action.type === 'move') {
      const next = move(order, active, action.how);
      if (next !== null) {
        active = next;
        reveal(next);
      }
    } else if (action.type === 'zoom') zoom(action.factor);
    else if (action.type === 'pan') glide(panView(engine, heading(), action.fraction * view.width));
    else if (action.type === 'nudge') nudge(action.by, action.end);
    else if (action.type === 'fit') glide(wholeView(timeline, width));
    else if (action.type === 'open') {
      if (active !== null) pick(active);
    } else clear();
  }

  /** Alt with an arrow: the thing the keyboard is on moves by a day, a month or a year, as the zoom has it. */
  function nudge(by: -1 | 1, end: boolean) {
    if (embed || active === null) return;
    const unit = viewPrecision(engine, heading());
    const ref = active;
    const next = moveInTime(timeline, engine, ref, end ? 'to' : 'all', (date) => stepDate(engine, date, unit, by));
    if (next === timeline) return;
    commit(next);
    // Its card opens, so that the new date is said as well as shown.
    pick(ref);
    reveal(ref);
  }

  /** A drag of the selected thing: shown as it goes, recorded once when it is let go. */
  function shift(ref: Ref, part: Part, days: number, done: boolean) {
    const from = story.present;
    const next = days === 0 ? from : moveInTime(from, engine, ref, part, (date) => shiftDate(engine, date, days));
    if (!done) {
      preview = next === from ? null : next;
      return;
    }
    preview = null;
    if (next !== from) commit(next);
  }

  function step(to: typeof story) {
    story = to;
    if (selected !== null && getItem(story.present, selected) === null) selected = null;
    if (active !== null && getItem(story.present, active) === null) active = null;
    if (selectedTrack !== null && story.present.tracks[selectedTrack] === undefined) selectedTrack = null;
    editing = false;
  }

  // Adding. A new thing lands in the middle of what is on screen, on the track last touched,
  // and opens for editing at once.
  const at = (fraction: number): FuzzyDate => dateOfDay(engine, view.start + (view.end - view.start) * fraction, viewPrecision(engine, view));

  function trackToAddTo(): { timeline: Timeline; index: number } {
    if (timeline.tracks.length === 0) return { timeline: addTrack(timeline, ''), index: 0 };
    const index = selectedTrack ?? (selected !== null && selected.kind !== 'era' ? selected.track : active !== null && active.kind !== 'era' ? active.track : 0);
    return { timeline, index: Math.min(index, timeline.tracks.length - 1) };
  }

  function added(result: { timeline: Timeline; ref: Ref | null }, full: string) {
    if (result.ref === null) {
      toast(full);
      return;
    }
    commit(result.timeline);
    pick(result.ref);
    edit();
  }

  function newEvent() {
    const where = trackToAddTo();
    added(addEvent(where.timeline, where.index, { title: 'New event', date: at(0.5) }), `A track holds at most ${LIMITS.events} events, and this one is full.`);
  }

  function newSpan() {
    const where = trackToAddTo();
    added(addSpan(where.timeline, where.index, { label: 'New span', from: at(0.4), to: at(0.6) }), `A track holds at most ${LIMITS.spans} spans, and this one is full.`);
  }

  function newEra() {
    added(addEra(timeline, { label: 'New era', from: at(0.3), to: at(0.7) }), `A timeline holds at most ${LIMITS.eras} eras.`);
  }

  function newTrack() {
    if (timeline.tracks.length >= LIMITS.tracks) {
      toast(`A timeline holds at most ${LIMITS.tracks} tracks.`);
      return;
    }
    commit(addTrack(timeline, ''));
    clear();
    selectedTrack = timeline.tracks.length - 1;
  }

  /** Random: a small invented history in the calendar that is in use. Undo brings the old one back. */
  function roll() {
    const next = randomTimeline(timeline.calendar);
    replace(next);
    pristine = story.present;
    toast('A history nobody has lived through yet. Undo brings the old one back.');
  }

  function startAgain() {
    replace({ ...emptyTimeline(), calendar: timeline.calendar });
    toast('A clean slate. Undo brings it all back.');
  }

  // Editing: the card turns into a form. Dates are typed as they are written.
  interface Draft {
    title: string;
    from: string;
    to: string;
    ongoing: boolean;
    text: string;
    tone: number;
    track: number;
    links: { label: string; url: string }[];
    picture: Picture | null;
  }
  let draft = $state<Draft>({ title: '', from: '', to: '', ongoing: false, text: '', tone: 0, track: 0, links: [], picture: null });
  let problems = $state<{ from?: string; to?: string; links?: string; picture?: string }>({});

  function edit() {
    if (selected === null) return;
    const item = getItem(timeline, selected);
    if (item === null) return;
    const from = 'date' in item ? item.date : item.from;
    const to = 'date' in item ? null : item.to;
    const links = 'links' in item ? item.links.map((one) => ({ ...one })) : [];
    while (links.length < LIMITS.links) links.push({ label: '', url: '' });
    draft = {
      title: titleOf(item),
      from: formatDate(engine, from),
      to: to === null ? '' : formatDate(engine, to),
      ongoing: !('date' in item) && to === null,
      text: 'text' in item ? item.text : '',
      tone: 'tone' in item ? item.tone : 0,
      track: selected.kind === 'era' ? 0 : selected.track,
      links,
      picture: 'picture' in item && item.picture !== null ? { ...item.picture } : null,
    };
    problems = {};
    editing = true;
  }

  /** What to say when a date can't be read: the calendar's name, and four dates it would take. */
  function dateHelp(): string {
    const first = selected === null ? 0 : (stretchOf(selected)?.first ?? 0);
    const sample = dateOfDay(engine, first, 'year').year;
    const day = formatDate(engine, { year: sample, month: 1, day: 12 });
    return `That isn't a date in ${calendarName(engine)}. Try "${day}", "${formatDate(engine, { year: sample })}", "c. ${sample}" or "${Math.floor(Math.abs(sample) / 10) * 10}s".`;
  }

  function save(event: SubmitEvent) {
    event.preventDefault();
    if (selected === null) return;
    const found: typeof problems = {};
    const from = parseDate(engine, draft.from);
    if (from === null) found.from = dateHelp();
    let to: FuzzyDate | null = null;
    if (selected.kind !== 'event' && !draft.ongoing) {
      to = parseDate(engine, draft.to);
      if (to === null) found.to = draft.to.trim() === '' ? 'Give an end date, or tick "Still going on".' : dateHelp();
      else if (from !== null && dateRange(engine, to).last < dateRange(engine, from).first) found.to = 'The end comes before the start. Swap them, or change one.';
    }
    const links: { label: string; url: string }[] = [];
    for (const row of draft.links) {
      const url = row.url.trim();
      if (url === '') continue;
      if (cleanUrl(url) === null) found.links = 'A link must be a whole address that starts with https://.';
      else links.push({ label: row.label, url });
    }
    // A picture needs words for whoever can't see it, unless it is only there to please the eye.
    const picture = draft.picture === null ? null : { data: draft.picture.data, alt: draft.picture.decorative ? '' : draft.picture.alt.trim(), decorative: draft.picture.decorative };
    if (picture !== null && !picture.decorative && picture.alt === '') found.picture = 'Say what the picture shows, or mark it as decorative.';
    problems = found;
    if (from === null || Object.keys(found).length > 0) return;

    let ref = selected;
    let next: Timeline;
    if (ref.kind === 'era') next = updateItem(timeline, ref, { label: draft.title, from, to });
    else if (ref.kind === 'span') next = updateItem(timeline, ref, { label: draft.title, from, to, text: draft.text, links, picture, tone: draft.tone });
    else next = updateItem(timeline, ref, { title: draft.title, date: from, text: draft.text, links, picture });
    if (ref.kind !== 'era' && draft.track !== ref.track) {
      const moved = moveItem(next, ref, draft.track);
      next = moved.timeline;
      ref = moved.ref;
    }
    commit(next);
    pick(ref);
    reveal(ref);
    // Time's own easter egg.
    toast(isBeforeBigBang(engine, from) ? 'Ambitious.' : 'Saved.');
  }

  function remove() {
    if (selected === null) return;
    commit(removeItem(timeline, selected));
    clear();
    toast('Gone. Undo brings it back.');
  }

  // Tracks.
  function renameTrack(index: number, value: string) {
    commit(updateTrack(timeline, index, { name: value }));
  }

  function shiftTrack(index: number, by: number) {
    const next = moveTrack(timeline, index, index + by);
    if (next === timeline) return;
    commit(next);
    selectedTrack = index + by;
  }

  function dropTrack(index: number) {
    commit(removeTrack(timeline, index));
    clear();
    toast('The track is gone, with everything on it. Undo brings it back.');
  }

  // The calendar.
  function useCalendar(calendar: CalendarData) {
    const changed = setCalendar(timeline, calendar);
    replace(changed.timeline);
    const moved = changed.issues.length;
    toast(moved === 0 ? `Now dated in ${calendarName(engineFor(calendar))}.` : `Now dated in ${calendarName(engineFor(calendar))}. ${moved} ${moved === 1 ? 'date' : 'dates'} had to move to fit.`);
  }

  // A second calendar on the axis: the Gregorian one, or the profile's, when both it and the
  // timeline's own are tied to Earth. The one in use stays in the list wherever it came from.
  const alsoChoices = $derived.by(() => {
    const choices: { name: string; calendar: CalendarData }[] = [];
    const offer = (calendar: CalendarData) => {
      if (calendar === null || sameCalendar(calendar, timeline.calendar) || choices.some((one) => sameCalendar(one.calendar, calendar))) return;
      const other = engineFor(calendar);
      if (canConvert(engine, other)) choices.push({ name: other.name === '' ? 'Another calendar' : other.name, calendar });
    };
    offer(timeline.also);
    offer(GREGORIAN_CALENDAR);
    offer(offered.calendar);
    return choices;
  });
  const alsoIndex = $derived(timeline.also === null ? -1 : alsoChoices.findIndex((one) => sameCalendar(one.calendar, timeline.also)));

  /** A date or a stretch as the second calendar has it, for the card. */
  const alsoWhen = $derived.by(() => {
    if (also === null || selected === null) return '';
    const item = getItem(timeline, selected);
    if (item === null) return '';
    const turn = (date: FuzzyDate) => convertDate(engine, also, date);
    return 'date' in item ? formatDate(also, turn(item.date)) : formatStretch(also, turn(item.from), item.to === null ? null : turn(item.to));
  });

  // The world's today: where things still going on are drawn to. Unset, it is the latest date here.
  const latest = $derived.by(() => {
    const day = presentDay({ ...timeline, present: null }, engine);
    return day === null ? '' : formatDate(engine, dateOfDay(engine, day, 'year'));
  });

  function changePresent(event: Event & { currentTarget: HTMLInputElement }) {
    const text = event.currentTarget.value.trim();
    if (text === '') {
      commit(setPresent(timeline, null));
      return;
    }
    const date = parseDate(engine, text);
    if (date === null) {
      toast(dateHelp());
      event.currentTarget.value = timeline.present === null ? '' : formatDate(engine, timeline.present);
      return;
    }
    commit(setPresent(timeline, date));
  }

  const profileCalendarDiffers = $derived(offered.calendar !== null && JSON.stringify(offered.calendar) !== JSON.stringify(timeline.calendar));

  function addReigns() {
    if (offered.reigns === null) return;
    const before = timeline.tracks.length;
    const next = appendTracks(timeline, [offered.reigns]);
    if (next.tracks.length === before) {
      toast(`A timeline holds at most ${LIMITS.tracks} tracks.`);
      return;
    }
    commit(next);
    offered = { ...offered, reigns: null };
    view = wholeView(next, width);
    toast('The reigns are on a track of their own.');
  }

  // The nation's profile file.
  function loaded(next: EurthProfile) {
    profile = next;
    const read = readProfile(next);
    offered = { calendar: read.profileCalendar, reigns: read.reigns };
    const nation = next.meta.nation || 'Your nation';
    if (read.found) {
      replace(read.timeline);
      pristine = story.present;
      toast(`${nation} is loaded, timeline and all.`);
    } else if (empty && read.profileCalendar !== null) {
      replace(read.timeline);
      pristine = story.present;
      toast(`${nation} is loaded, with its calendar. It has no timeline yet.`);
    } else toast(`${nation} is loaded. It has no timeline yet, so this one stays.`);
  }

  // What "Save profile" writes: Time's own section and nothing else. Every other section stays
  // exactly as it was, the ones Time has never heard of included.
  const saved = $derived.by(() => {
    const from = profile ?? createProfile('');
    const { link: _old, ...kept } = (getSection(from, 'timeline') ?? {}) as Record<string, unknown>;
    return setSection(from, 'timeline', { ...kept, ...toProfileSection(story.present, fits ? { link } : {}) });
  });

  // Exports: the picture is of what is on screen, in the theme that is on screen.
  function picture() {
    const chosen = getPrefs().theme;
    const dark = chosen === 'dark' || (chosen === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    const theme = svgTheme(resolveColors(tokens, dark ? 'dark' : 'light'), tokens.type.families);
    return { ...timelineSvg(timeline, engine, resizeView(view, 1200), { theme, also, layout: { collapsed } }), background: theme.background };
  }

  const slug = $derived(fileSlug(timeline.title, 'timeline'));

  function saveSvg() {
    download(picture().svg, `${slug}.svg`, 'image/svg+xml');
  }

  /** The size of a PNG or WebP: the timeline's own shape, or one of the suite's sizes for sharing, with the timeline fitted inside. */
  let pictureSize = $state('own');

  async function savePicture(type: 'image/png' | 'image/webp') {
    const made = picture();
    const size = PICTURE_SIZES.find((one) => one.id === pictureSize);
    const box = size ?? { width: made.width * 2, height: made.height * 2 };
    const blob = await svgToPicture(made.svg, { width: box.width, height: box.height, background: made.background, type, quality: 0.92 });
    // A browser that can't make a WebP hands back a PNG: the file is named for what it is, and the visitor is told.
    const file = pictureFilename(size === undefined ? slug : `${slug}-${size.id}`, blob, type);
    download(blob, file.filename);
    if (file.note) toast(file.note);
  }

  /** Asks for a file from the device, or null when none is chosen. Nothing is sent anywhere: the file is read here. */
  function pickFile(accept: string): Promise<File | null> {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.onchange = () => resolve(input.files?.[0] ?? null);
      input.oncancel = () => resolve(null);
      input.click();
    });
  }

  /** Asks for a file and gives its text, or null when none is chosen or it is too big to be a timeline. */
  async function pickText(accept: string): Promise<string | null> {
    const file = await pickFile(accept);
    return file === null || file.size > 2_000_000 ? null : await file.text().catch(() => null);
  }

  /**
   * A picture from the device, made small enough to carry: drawn to a canvas no larger than a
   * card needs, which also leaves behind everything the file said about where and when it was
   * taken, then stored as WebP or JPEG, with less quality and then fewer pixels until it is
   * under the cap. Null when the file is no picture, or can't be made small enough.
   */
  async function shrinkPicture(file: File): Promise<string | null> {
    if (!(PICTURE_TYPES as readonly string[]).includes(file.type)) return null;
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      return null;
    }
    try {
      for (const step of SHRINK_STEPS) {
        const size = fitWithin(bitmap.width, bitmap.height, step.side);
        for (const type of ['image/webp', 'image/jpeg']) {
          const canvas = document.createElement('canvas');
          canvas.width = size.width;
          canvas.height = size.height;
          const context = canvas.getContext('2d');
          if (!context) return null;
          // A JPEG has no see-through: give it paper to sit on, in the suite's own white.
          if (type === 'image/jpeg') {
            context.fillStyle = resolveColors(tokens, 'light').surface ?? '';
            context.fillRect(0, 0, size.width, size.height);
          }
          context.drawImage(bitmap, 0, 0, size.width, size.height);
          const data = canvas.toDataURL(type, step.quality);
          // The right kind, the right first bytes, and under the cap: pictureType asks all three.
          if (pictureType(data) !== null) return data;
        }
      }
      return null;
    } finally {
      bitmap.close();
    }
  }

  async function choosePicture() {
    const mine = selected !== null && selected.kind !== 'era' && (getItem(timeline, selected) as { picture: Picture | null } | null)?.picture ? 1 : 0;
    if (draft.picture === null && picturesOf(timeline).length - mine >= PICTURE_LIMITS.count) {
      toast(`A timeline carries at most ${PICTURE_LIMITS.count} pictures. Take one off another card first.`);
      return;
    }
    const file = await pickFile(PICTURE_TYPES.join(','));
    if (file === null) return;
    const data = await shrinkPicture(file);
    if (data === null) {
      toast("That file couldn't be used as a picture. Try a JPEG, a PNG or a WebP.");
      return;
    }
    draft.picture = { data, alt: draft.picture?.alt ?? '', decorative: draft.picture?.decorative ?? false };
    problems = { ...problems, picture: undefined };
  }

  /** Brings another timeline's tracks and eras into this one, and says what came in. */
  function bringIn(other: Timeline, from: string) {
    const merged = mergeTimeline(timeline, other);
    if (merged.timeline === timeline || addedLine(merged.added) === 'nothing new') {
      toast(`Nothing new in ${from}: everything in it is here already.`);
      return;
    }
    commit(merged.timeline);
    clear();
    settle();
    view = wholeView(merged.timeline, width);
    toast(`Added ${addedLine(merged.added)} from ${from}. Undo takes them out again.`);
  }

  // Tracks from someone else's timeline: this is how a shared history is built without accounts.
  // Their dates are turned into this timeline's calendar when the two calendars can be compared.
  let otherLink = $state('');

  function addOther(other: Timeline | null, from: string) {
    if (other === null || (other.tracks.length === 0 && other.eras.length === 0)) {
      toast(`There is no timeline in ${from}.`);
      return false;
    }
    const turned = convertTimeline(other, timeline.calendar);
    if (turned === null) {
      toast(`Its dates are in ${calendarName(engineFor(other.calendar))}, and can't be turned into ${calendarName(engine)}: both calendars need a link to Earth's for that.`);
      return false;
    }
    bringIn(turned.timeline, turned.converted ? `${from}, with its dates turned into ${calendarName(engine)}` : from);
    return true;
  }

  function addFromLink(event: SubmitEvent) {
    event.preventDefault();
    // Only read, never opened: the timeline is in the link's own text.
    if (addOther(timelineFromLink(otherLink.trim())?.timeline ?? null, 'that link')) otherLink = '';
  }

  async function addFromProfile() {
    const picked = await pickProfile();
    if (picked === null) return;
    if (!picked.ok) {
      toast(picked.errors[0]?.message ?? "That file isn't a nation profile. Pick one that ends in .eurth.json.");
      return;
    }
    const read = readProfile(picked.profile);
    addOther(read.found ? read.timeline : null, `${picked.profile.meta.nation || 'that nation'}'s profile`);
  }

  async function importCsv() {
    const text = await pickText('.csv,text/csv');
    if (text === null) return;
    // The sheet's dates are read in this timeline's calendar: it is being added to this timeline.
    const read = timelineFromCsv(text, timeline.calendar);
    if (read === null || (read.timeline.tracks.length === 0 && read.timeline.eras.length === 0)) {
      toast("That file isn't a timeline sheet. It needs a title column and a from or date column, with a date in each row.");
      return;
    }
    bringIn(read.timeline, 'the sheet');
  }

  // Print: what is on screen, spread across a number of sheets, one to a page. The browser's
  // own print dialogue does the rest, saving as a PDF included.
  let sheetCount = $state(2);

  async function print() {
    const light = svgTheme(resolveColors(tokens, 'light'), tokens.type.families);
    const sheets = printSheets(timeline, engine, { first: view.start, last: view.end }, sheetCount, light, { also, layout: { collapsed } });
    const holder = document.createElement('div');
    holder.className = 'time-sheets';
    for (const sheet of sheets) {
      const image = new Image(sheet.width, sheet.height);
      image.alt = sheet.label;
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sheet.svg)}`;
      holder.append(image);
    }
    document.body.append(holder);
    document.documentElement.classList.add('time-printing');
    await Promise.all([...holder.querySelectorAll('img')].map((image) => image.decode().catch(() => undefined)));
    const tidy = () => {
      holder.remove();
      document.documentElement.classList.remove('time-printing');
      removeEventListener('afterprint', tidy);
    };
    addEventListener('afterprint', tidy);
    window.print();
  }

  // Why this timeline can't be embedded, when it can't: an embed carries the timeline in its link.
  const embedProblem = $derived(linkProblem(story.present, embedLink(base, story.present)));

  // The timeline as text, for the Export panel: Markdown first (the forum takes it), then the
  // wiki's own table, a sheet, and the frame for a page on eurth.org.
  const formats = $derived.by((): ExportFormat[] => {
    const list: ExportFormat[] = [
      {
        id: 'markdown',
        label: 'Markdown',
        icon: faMarkdown,
        extension: 'md',
        type: 'text/markdown',
        help: 'For a post on the Eurth forum, or a wiki that takes Markdown: the summary, and a table for the eras and for each track.',
        make: () => timelineMarkdown(story.present, engine, fits ? link : null, siteName),
      },
      {
        id: 'wikitext',
        label: 'Wiki table',
        icon: faWikipediaW,
        extension: 'txt',
        type: 'text/plain',
        help: "For the history section of your nation's article on IIWiki, or any MediaWiki site: one sortable table, earliest first.",
        make: () => timelineWikitext(story.present, engine),
      },
      {
        id: 'csv',
        label: 'CSV',
        icon: faFileCsv,
        extension: 'csv',
        type: 'text/csv',
        help: 'For a spreadsheet: a row for every era, span and event. Change it there and bring it back with Import CSV.',
        make: () => timelineCsv(story.present, engine),
      },
    ];
    if (embedProblem === null) {
      list.push({
        id: 'embed',
        label: 'Embed',
        icon: faCode,
        extension: 'html',
        type: 'text/html',
        help: 'For a page on eurth.org: a frame that shows this timeline to read, slide through and zoom. Paste it where the timeline should show.',
        make: () => embedCode(embedLink(base, story.present), story.present.title, embedHeight(story.present, engine, SCREEN)),
      });
    }
    return list;
  });

  const kindName: Record<TrackKind, string> = { nation: 'A nation', dynasty: 'A dynasty', world: 'The shared world', other: 'Something else' };
  const titleAt = (ref: Ref): string => {
    const item = getItem(timeline, ref);
    return item === null ? 'it' : titleOf(item);
  };
  const where = (ref: Ref): string => (ref.kind === 'era' ? 'Era' : (timeline.tracks[ref.track]?.name ?? ''));
</script>

<div class="eu-stack time" class:embed>
  {#if !embed}
    <!-- The tool's own toolbar: Random first, the quickest way in for a newcomer. -->
    <div class="eu-row">
      <RandomButton onrandom={roll} guard={touched} what="timeline" tip="A random history to start from" />
      <button
        type="button"
        class={['eu-btn', touched && 'eu-btn--risky']}
        data-click="spin"
        data-tip={touched ? 'Clears the whole timeline' : undefined}
        disabled={empty && timeline.title === ''}
        onclick={startAgain}
      >
        <Icon icon={faXmark} /> Start again
      </button>
      <button type="button" class="eu-btn" disabled={!canUndo(story)} onclick={() => step(undo(story))}><Icon icon={faRotateLeft} /> Undo</button>
      <button type="button" class="eu-btn" disabled={!canRedo(story)} onclick={() => step(redo(story))}><Icon icon={faRotateRight} /> Redo</button>
    </div>
  {/if}

  <section class="eu-card sheet" aria-labelledby="time-name">
    <div class="bar">
      <div class="eu-stack heading">
        <h2 class="eu-card-title title" id="time-name"><Icon icon={faTimeline} /> {name}</h2>
        <p class="eu-data eu-muted">{viewLabel(engine, view)} · dates in {calendarName(engine)}</p>
      </div>
      <div class="eu-row">
        <button type="button" class="eu-btn eu-btn--icon" data-tip="Zoom out" aria-label="Zoom out" onclick={() => zoom(1 / 1.5)}><Icon icon={faMagnifyingGlassMinus} /></button>
        <button type="button" class="eu-btn eu-btn--icon" data-tip="Zoom in" aria-label="Zoom in" onclick={() => zoom(1.5)}><Icon icon={faMagnifyingGlassPlus} /></button>
        <button type="button" class="eu-btn" onclick={() => glide(wholeView(timeline, width))}><Icon icon={faExpand} /> Show all</button>
      </div>
    </div>

    {#if !embed}
      <div class="eu-row">
        <button type="button" class="eu-btn eu-btn--primary" onclick={newEvent}><Line icon={linePlus} /> Add event</button>
        <button type="button" class="eu-btn" onclick={newSpan}><Line icon={linePlus} /> Add span</button>
        <button type="button" class="eu-btn" onclick={newEra}><Line icon={linePlus} /> Add era</button>
        <button type="button" class="eu-btn" onclick={newTrack}><Line icon={linePlus} /> Add track</button>
      </div>
    {/if}

    <Chart {timeline} {engine} {also} bind:view bind:width {options} {active} {selected} {selectedTrack} readonly={embed} onpick={pick} onkey={key} ongrab={settle} onshift={shift} ongroup={toggleGroup} ontrack={(index) => { clear(); selectedTrack = index; }} />
    {#if empty}
      <p class="eu-muted">{embed ? 'There is no timeline in this link.' : 'Nothing here yet. Add a track for a nation, then give it an event or a span. Or press Random, and change what comes out.'}</p>
    {/if}
    <p id="time-keys" class="eu-visually-hidden">
      Arrow keys move from one thing to the next, Enter opens its card, plus and minus zoom, and nought shows the whole timeline.
    </p>

    {#if !embed}
      <!-- The picture itself, to keep: beside the picture. It shows what is on screen now. -->
      <div class="eu-row">
        <span class="eu-help">Download as</span>
        <button type="button" class="eu-btn" data-click="bounce" onclick={saveSvg}><Line icon={lineDownloadOutline} /> SVG</button>
        <button type="button" class="eu-btn" data-click="bounce" onclick={() => savePicture('image/png')}><Line icon={lineDownloadOutline} /> PNG</button>
        <button type="button" class="eu-btn" data-click="bounce" onclick={() => savePicture('image/webp')}><Line icon={lineDownloadOutline} /> WebP</button>
        <label class="size">
          <span class="eu-visually-hidden">Size of the PNG or WebP</span>
          <select class="eu-select" bind:value={pictureSize}>
            <option value="own">Picture as on screen</option>
            {#each PICTURE_SIZES as size (size.id)}
              <option value={size.id}>{size.name}, {size.width} × {size.height}</option>
            {/each}
          </select>
        </label>
        <button type="button" class="eu-btn" onclick={print}><Icon icon={faPrint} /> Print</button>
        <label class="size">
          <span class="eu-visually-hidden">How many sheets to print across</span>
          <select class="eu-select" bind:value={sheetCount}>
            {#each SHEET_CHOICES as count (count)}
              <option value={count}>{count === 1 ? 'On 1 sheet' : `Across ${count} sheets`}</option>
            {/each}
          </select>
        </label>
      </div>
    {/if}
  </section>

  <div class="below">
    <section class="eu-card" class:eu-card--outline={card !== null || track !== null} aria-live="polite" aria-labelledby="time-card">
      {#if selected !== null && card !== null && editing && !embed}
        <h3 id="time-card" class="eu-card-title"><Line icon={lineEdit} /> Editing · {where(selected)}</h3>
        <form class="eu-stack" onsubmit={save} novalidate>
          <label class="eu-field">
            <span class="eu-label">{selected.kind === 'event' ? 'Title' : 'Label'}</span>
            <input class="eu-input" bind:value={draft.title} maxlength={LIMITS.label} autocomplete="off" />
          </label>
          <div class="pair">
            <label class="eu-field">
              <span class="eu-label">{selected.kind === 'event' ? 'Date' : 'From'}</span>
              <input class="eu-input eu-input--data" bind:value={draft.from} autocomplete="off" aria-invalid={problems.from !== undefined} aria-describedby="time-date-help" />
              {#if problems.from}<span class="eu-error">{problems.from}</span>{/if}
            </label>
            {#if selected.kind !== 'event'}
              <label class="eu-field">
                <span class="eu-label">To</span>
                <input class="eu-input eu-input--data" bind:value={draft.to} disabled={draft.ongoing} autocomplete="off" aria-invalid={problems.to !== undefined} aria-describedby="time-date-help" />
                {#if problems.to}<span class="eu-error">{problems.to}</span>{/if}
              </label>
            {/if}
          </div>
          <p class="eu-help" id="time-date-help">A day, a month or a year, as you would write it. "c." in front for about; "1650s" or "17th century" when that is all anyone knows.</p>
          {#if selected.kind !== 'event'}
            <label class="eu-pill">
              <input type="checkbox" bind:checked={draft.ongoing} />
              <span class="eu-check"><Icon icon={faCheck} /></span>
              Still going on
            </label>
          {/if}
          {#if selected.kind !== 'era'}
            <label class="eu-field">
              <span class="eu-label">Track</span>
              <select class="eu-select" bind:value={draft.track}>
                {#each timeline.tracks as one, index (index)}
                  <option value={index}>{one.name}</option>
                {/each}
              </select>
            </label>
            <label class="eu-field">
              <span class="eu-label">What happened</span>
              <textarea class="eu-textarea" bind:value={draft.text} maxlength={LIMITS.text} rows="3"></textarea>
            </label>
          {/if}
          {#if selected.kind === 'span'}
            <fieldset class="plain">
              <legend class="eu-label">Tone</legend>
              <div class="eu-row">
                {#each TONES as tone, index (tone.token)}
                  <label class="eu-pill">
                    <input type="radio" name="tone" value={index} bind:group={draft.tone} />
                    <span class="eu-check"><Icon icon={faCheck} /></span>
                    <span class="eu-swatch tone-{index}" aria-hidden="true"></span>
                    {tone.name}
                  </label>
                {/each}
              </div>
              <p class="eu-help">A tone is only a help to the eye. The label on the bar is what tells spans apart.</p>
            </fieldset>
          {/if}
          {#if selected.kind !== 'era'}
            <fieldset class="plain">
              <legend class="eu-label">Links</legend>
              {#each draft.links as row, index (index)}
                <div class="pair">
                  <label class="eu-field">
                    <span class="eu-visually-hidden">Name of link {index + 1}</span>
                    <input class="eu-input" bind:value={row.label} maxlength={LIMITS.linkLabel} placeholder="Forum thread" autocomplete="off" />
                  </label>
                  <label class="eu-field">
                    <span class="eu-visually-hidden">Address of link {index + 1}</span>
                    <input class="eu-input eu-input--data" bind:value={row.url} maxlength={LIMITS.url} placeholder="https://" autocomplete="off" inputmode="url" />
                  </label>
                </div>
              {/each}
              {#if problems.links}<span class="eu-error">{problems.links}</span>{/if}
            </fieldset>
            <fieldset class="plain">
              <legend class="eu-label">Picture</legend>
              {#if draft.picture !== null}
                <img class="picture" src={draft.picture.data} alt={draft.picture.decorative || draft.picture.alt.trim() === '' ? 'The picture you chose' : draft.picture.alt} />
                <label class="eu-field">
                  <span class="eu-label">What it shows</span>
                  <input class="eu-input" bind:value={draft.picture.alt} maxlength={PICTURE_LIMITS.alt} disabled={draft.picture.decorative} autocomplete="off" aria-invalid={problems.picture !== undefined} aria-describedby="time-picture-help" />
                  {#if problems.picture}<span class="eu-error">{problems.picture}</span>{/if}
                </label>
                <label class="eu-pill">
                  <input type="checkbox" bind:checked={draft.picture.decorative} />
                  <span class="eu-check"><Icon icon={faCheck} /></span>
                  Decorative: it adds nothing the text doesn't say
                </label>
              {/if}
              <div class="eu-row">
                <button type="button" class="eu-btn" onclick={choosePicture}><Icon icon={faImage} /> {draft.picture === null ? 'Choose a picture' : 'Choose another'}</button>
                {#if draft.picture !== null}
                  <button type="button" class="eu-btn" onclick={() => (draft.picture = null)}><Line icon={lineTrash} /> Take the picture off</button>
                {/if}
              </div>
              <p class="eu-help" id="time-picture-help">
                From your device. It is made small here in your browser, and loses where and when it was taken; nothing is uploaded. A timeline with pictures is saved as a profile file: pictures
                can't ride in a link.
              </p>
            </fieldset>
          {/if}
          <div class="eu-row">
            <button type="submit" class="eu-btn eu-btn--primary"><Line icon={lineConfirm} /> Save</button>
            <button type="button" class="eu-btn" onclick={() => (editing = false)}>Cancel</button>
            <button type="button" class="eu-btn eu-btn--risky" data-tip="Takes it off the timeline" onclick={remove}><Line icon={lineTrash} /> Delete</button>
          </div>
        </form>
      {:else if selected !== null && card !== null}
        <h3 id="time-card" class="eu-card-title"><Icon icon={faCircleInfo} /> Selected · {where(selected)}</h3>
        <p class="what">{card.title} <span class="eu-data eu-muted">{card.when}{card.duration === '' ? '' : ` · ${card.duration}`}</span></p>
        {#if alsoWhen !== ''}<p class="eu-data eu-muted">In {calendarName(also ?? engine)}: {alsoWhen}</p>{/if}
        {#if card.text !== ''}<p>{card.text}</p>{/if}
        {#if cardPicture !== null}<img class="picture" src={cardPicture.data} alt={cardPicture.decorative ? '' : cardPicture.alt} />{/if}
        {#if card.links.length > 0}
          <p class="eu-row">
            {#each card.links as one (one.url)}
              <a href={ref(one.url, host)} rel="noopener">{one.label}</a>
            {/each}
          </p>
        {/if}
        <div class="eu-row">
          {#if !embed}
            <button type="button" class="eu-btn" onclick={edit}><Icon icon={faPen} /> Edit</button>
            <button type="button" class="eu-btn eu-btn--risky" data-tip="Takes it off the timeline" onclick={remove}><Line icon={lineTrash} /> Delete</button>
          {/if}
          <button type="button" class="eu-btn" onclick={clear}>Close</button>
        </div>
      {:else if track !== null && selectedTrack !== null && !embed}
        {@const index = selectedTrack}
        <h3 id="time-card" class="eu-card-title"><Icon icon={faGripLines} /> Track {index + 1} of {timeline.tracks.length}</h3>
        {#key `${index}:${track.name}`}
          <label class="eu-field">
            <span class="eu-label">Name</span>
            <input class="eu-input" value={track.name} maxlength={LIMITS.name} autocomplete="off" onchange={(event) => renameTrack(index, event.currentTarget.value)} />
          </label>
        {/key}
        <label class="eu-field">
          <span class="eu-label">It follows</span>
          <select class="eu-select" value={track.kind} onchange={(event) => commit(updateTrack(timeline, index, { kind: event.currentTarget.value as TrackKind }))}>
            {#each TRACK_KINDS as kind (kind)}
              <option value={kind}>{kindName[kind]}</option>
            {/each}
          </select>
        </label>
        {#key `${index}:${track.group}`}
          <label class="eu-field">
            <span class="eu-label">Group</span>
            <input class="eu-input" value={track.group} maxlength={LIMITS.name} autocomplete="off" list="time-groups" placeholder="None" aria-describedby="time-group-help" onchange={(event) => commit(updateTrack(timeline, index, { group: event.currentTarget.value }))} />
            <datalist id="time-groups">
              {#each groupNames(timeline) as group (group)}
                <option value={group}></option>
              {/each}
            </datalist>
            <span class="eu-help" id="time-group-help">A continent, an alliance. Tracks next to one another in the same group are headed by its name, and fold away together.</span>
          </label>
        {/key}
        <div class="eu-row">
          <button type="button" class="eu-btn" disabled={index === 0} onclick={() => shiftTrack(index, -1)}><Icon icon={faArrowUp} /> Move up</button>
          <button type="button" class="eu-btn" disabled={index === timeline.tracks.length - 1} onclick={() => shiftTrack(index, 1)}><Icon icon={faArrowDown} /> Move down</button>
          <button type="button" class="eu-btn eu-btn--risky" data-tip="Takes the track away, with everything on it" onclick={() => dropTrack(index)}><Line icon={lineTrash} /> Delete track</button>
          <button type="button" class="eu-btn" onclick={clear}>Close</button>
        </div>
      {:else}
        <h3 id="time-card" class="eu-card-title"><Icon icon={faCircleInfo} /> Nothing selected</h3>
        <p class="eu-muted">
          {embed ? 'Choose an event or a span to read about it.' : 'Choose an event or a span to read about it and change it, or a track’s name to rename, move or delete the track.'}
        </p>
      {/if}
    </section>

    <section class="eu-card" aria-labelledby="time-about">
      <h3 id="time-about" class="eu-card-title"><Icon icon={faTimeline} /> This timeline</h3>
      {#if !embed}
        {#key timeline.title}
          <label class="eu-field">
            <span class="eu-label">Title</span>
            <input class="eu-input" value={timeline.title} maxlength={LIMITS.title} autocomplete="off" placeholder="History of…" onchange={(event) => commit(setTitle(timeline, event.currentTarget.value))} />
          </label>
        {/key}
      {/if}
      <p>{empty ? 'Empty so far.' : `${countLine(timeline)}.`} Dated in {calendarName(engine)}.</p>
      {#if !embed}
        {#key timeline.present === null ? '' : formatDate(engine, timeline.present)}
          <label class="eu-field">
            <span class="eu-label">The present</span>
            <input
              class="eu-input eu-input--data"
              value={timeline.present === null ? '' : formatDate(engine, timeline.present)}
              placeholder={latest === '' ? 'The latest date here' : `${latest}, the latest date here`}
              autocomplete="off"
              aria-describedby="time-present-help"
              onchange={changePresent}
            />
            <span class="eu-help" id="time-present-help">Things still going on are drawn as far as this date. Leave it empty to use the latest date on the timeline.</span>
          </label>
        {/key}
      {:else}
        <p><a class="eu-btn" href={timelineLink(base, timeline, true)} target="_top">Open in {siteName}</a></p>
      {/if}
    </section>
  </div>

  {#if !embed}
    <div class="pairs">
      <section class="eu-card" aria-labelledby="time-calendar">
        <h3 id="time-calendar" class="eu-card-title"><Line icon={lineCalendar} /> Calendar</h3>
        <p class="eu-help">Dates are read and written in {calendarName(engine)}. Load a nation profile that has a calendar in it to date this timeline in your own.</p>
        {#if timeline.calendar !== null || profileCalendarDiffers || calendarMaker !== null}
          <div class="eu-row">
            {#if timeline.calendar !== null}
              <button type="button" class="eu-btn" onclick={() => useCalendar(null)}>Use the Gregorian calendar</button>
            {/if}
            {#if profileCalendarDiffers}
              <button type="button" class="eu-btn" onclick={() => useCalendar(offered.calendar)}>Use {calendarName(engineFor(offered.calendar))}</button>
            {/if}
            {#if calendarMaker !== null}
              <a class="eu-btn" href={calendarMaker} data-same-tab>Make a calendar of your own</a>
            {/if}
          </div>
        {/if}
        {#if alsoChoices.length > 0}
          <label class="eu-field">
            <span class="eu-label">Second calendar on the axis</span>
            <select class="eu-select" value={alsoIndex} onchange={(event) => commit(setAlso(timeline, alsoChoices[Number(event.currentTarget.value)]?.calendar ?? null))}>
              <option value={-1}>None</option>
              {#each alsoChoices as choice, index (choice.name)}
                <option value={index}>{choice.name}</option>
              {/each}
            </select>
          </label>
        {/if}
      </section>

      <section class="eu-card" aria-labelledby="time-other">
        <h3 id="time-other" class="eu-card-title"><Icon icon={faPeopleArrows} /> From elsewhere</h3>
        <form class="eu-stack other" onsubmit={addFromLink}>
          <label class="eu-field">
            <span class="eu-label">Add tracks from another timeline</span>
            <input class="eu-input eu-input--data" bind:value={otherLink} placeholder="Paste its link" autocomplete="off" inputmode="url" aria-describedby="time-other-help" />
          </label>
          <div class="eu-row">
            <button type="submit" class="eu-btn" disabled={otherLink.trim() === ''}><Line icon={linePlus} /> Add its tracks</button>
            <button type="button" class="eu-btn" onclick={addFromProfile}><Line icon={lineFileImport} /> From a profile</button>
            <button type="button" class="eu-btn" onclick={importCsv}><Line icon={lineFileImport} /> Import CSV</button>
            {#if offered.reigns !== null}
              <button type="button" class="eu-btn" onclick={addReigns}><Line icon={linePlus} /> Add the reigns of {offered.reigns.name}</button>
            {/if}
          </div>
          <p class="eu-help" id="time-other-help">A friend's nation beside yours: their tracks join this timeline, and theirs stays as it was. A sheet made with the CSV export comes back the same way.</p>
        </form>
      </section>
    </div>

    <!-- Two cards, as in Governmint: "Save & share" keeps the timeline or passes it on;
         "Export" hands it over as text, in the formats other places take. -->
    <section class="eu-card" aria-labelledby="time-share">
      <h3 id="time-share" class="eu-card-title"><Icon icon={faShareNodes} /> Save &amp; share</h3>
      <ShareButtons
        url={fits ? link : base}
        title={name}
        text={`${description.summary} Made with ${siteName}.`}
        description={() => descriptionText(description)}
        markdown={() => timelineMarkdown(story.present, engine, fits ? link : null, siteName)}
        picture={() => {
          const made = picture();
          return svgToPicture(made.svg, { width: 1200, height: 630, background: made.background });
        }}
        heading={`Share ${name}`}
        said={{
          link:
            problem === null
              ? 'Link copied: the whole timeline is in it.'
              : problem === 'pictures'
                ? "That is only the link to Time. This timeline has pictures, and pictures can't ride in a link: save the profile file and share that."
                : 'That is only the link to Time. This timeline is too long to ride in a link: save the profile file and share that.',
        }}
      >
        <ProfileButtons profile={saved} onload={loaded} onerror={(errors) => toast(errors[0]?.message ?? "That file isn't a nation profile. Pick one that ends in .eurth.json.")} />
      </ShareButtons>
      <p class="eu-help">
        {#if problem === null}
          The link holds the whole timeline, so it brings this timeline back exactly. The profile file carries your nation from one Eurth tool to the next. Nothing is kept in this browser.
        {:else if problem === 'pictures'}
          This timeline has pictures on its cards, and pictures can't ride in a link. Save it as a profile file: that holds all of it, pictures included, and opens here again. Nothing is kept in
          this browser.
        {:else}
          This timeline has outgrown its link. Save it as a profile file: that holds all of it, and opens here again. Nothing is kept in this browser.
        {/if}
      </p>
    </section>

    <section class="eu-card" aria-labelledby="time-export">
      <h3 id="time-export" class="eu-card-title"><Icon icon={faFileExport} /> Export</h3>
      <ExportPanel name={slug} {formats} />
      {#if embedProblem !== null}
        <p class="eu-help">
          {embedProblem === 'pictures'
            ? "A timeline with pictures can't be embedded: an embed carries the timeline in its link, and pictures can't ride in a link."
            : 'This timeline is too long to embed: an embed carries the timeline in its link.'}
        </p>
      {/if}
    </section>
  {/if}

  {#if !embed && !empty}
    <section class="eu-card" aria-labelledby="time-check">
      <h3 id="time-check" class="eu-card-title"><Icon icon={faScaleBalanced} /> Reality check</h3>
      {#if findings.length === 0}
        <p>Nothing stands out against how long things have really taken. That is not the same as believable: the <a href="/guide/">guide</a> has the rest.</p>
      {:else}
        <p class="eu-muted">Where this history differs from how things have gone on Earth. It may be the point; it is worth knowing.</p>
        <ul class="findings">
          {#each findings as finding, index (`${finding.id}${index}`)}
            <li>
              <p>{finding.message}</p>
              {#if finding.refs.length > 0}
                <div class="eu-row">
                  {#each finding.refs.slice(0, 4) as one (`${one.kind}${one.kind === 'era' ? '' : one.track}-${one.index}`)}
                    <button type="button" class="eu-btn eu-btn--quiet" onclick={() => show(one)}>Show {titleAt(one)}</button>
                  {/each}
                </div>
              {/if}
            </li>
          {/each}
        </ul>
        <p class="eu-help">The figures behind these are in the <a href="/guide/#durations">guide</a>, with their sources.</p>
      {/if}
    </section>
  {/if}

  <section class="eu-card words" aria-labelledby="time-words">
    <h3 id="time-words" class="eu-card-title"><Icon icon={faAlignLeft} /> The timeline in words</h3>
    <p>{description.summary}</p>
    {#if description.eras.length > 0}
      <h4>Eras</h4>
      <ul>
        {#each description.eras as era (era.ref.index)}
          <li>
            <button type="button" class="eu-btn eu-btn--quiet" aria-pressed={sameRef(selected, era.ref)} onclick={() => show(era.ref)}>{era.title}</button>
            <!-- Each part is there or it is not: a piece of text that may be empty is something the page can't pick up again from the server's HTML. -->
            <span><span class="eu-data">{era.when}</span>{#if era.duration !== ''}<span>{` (${era.duration})`}</span>{/if}</span>
          </li>
        {/each}
      </ul>
    {/if}
    {#each description.tracks as one (one.index)}
      <h4>{one.name}</h4>
      {#if one.items.length === 0}
        <p class="eu-muted">Nothing yet.</p>
      {:else}
        <ul>
          {#each one.items as item (`${item.kind}${item.ref.index}`)}
            <li>
              <button type="button" class="eu-btn eu-btn--quiet" aria-pressed={sameRef(selected, item.ref)} onclick={() => show(item.ref)}>{item.title}</button>
              <span><span class="eu-data">{item.when}</span>{#if item.duration !== ''}<span>{` (${item.duration})`}</span>{/if}{#if item.text !== ''}<span>{`. ${item.text}`}</span>{/if}{#if item.picture !== ''}<span>{`${item.text === '' ? '.' : ''} Picture: ${item.picture}${/[.!?…]$/.test(item.picture) ? '' : '.'}`}</span>{/if}</span>
            </li>
          {/each}
        </ul>
      {/if}
    {/each}
    <details>
      <summary>Keys</summary>
      <dl class="keys">
        {#each KEY_HELP as row (row.keys)}
          <dt>{row.keys}</dt>
          <dd>{row.does}</dd>
        {/each}
      </dl>
    </details>
  </section>
</div>

<style>
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .heading {
    gap: var(--space-1);
    min-width: 0;
  }

  .title {
    margin: 0;
    font: var(--type-title);
    overflow-wrap: anywhere;
  }

  /* Two cards side by side: the calendar, and what comes in from elsewhere. */
  .pairs {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: var(--space-4);
    align-items: start;
  }

  .heading p,
  .what {
    margin: 0;
  }

  .sheet {
    padding: var(--space-4);
  }

  .below {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
    gap: var(--space-4);
    align-items: start;
  }

  /* A picture on a card: never wider than the card, never taller than it is useful. */
  .picture {
    display: block;
    max-width: min(100%, 20rem);
    max-height: 20rem;
    height: auto;
    border-radius: var(--radius-md);
  }

  .what {
    font: var(--type-subtitle);
  }

  .pair {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: var(--space-3);
  }

  .plain {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    border: 0;
  }

  h3 {
    margin: 0;
  }

  .words h4 {
    margin: var(--space-3) 0 0;
    font: var(--type-heading);
  }

  .words ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .words li {
    display: grid;
    grid-template-columns: minmax(0, 16rem) minmax(0, 1fr);
    align-items: baseline;
    gap: var(--space-1) var(--space-3);
  }

  .words li .eu-btn {
    justify-self: start;
    max-width: 100%;
    text-align: left;
  }

  summary {
    display: flex;
    align-items: center;
    min-height: var(--size-target);
    font: var(--type-label);
    cursor: pointer;
  }

  .findings {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .findings p {
    margin: 0 0 var(--space-1);
  }

  .keys {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: var(--space-1) var(--space-4);
    margin: var(--space-3) 0 0;
  }

  .keys dt {
    font: var(--type-label);
  }

  .keys dd {
    margin: 0;
  }

  /* The tone picker's swatches use the same tokens as the bars. */
  .tone-0 {
    background: var(--accent-text);
  }
  .tone-1 {
    background: var(--caution-text);
  }
  .tone-2 {
    background: var(--ink-muted);
  }
  .tone-3 {
    background: var(--success-text);
  }
  .tone-4 {
    background: var(--danger-text);
  }
  .tone-5 {
    background: var(--ink);
  }

  /* Printing: the sheets and nothing else, one to a page, on paper turned on its side. */
  :global(.time-sheets) {
    display: none;
  }

  @media print {
    :global(html.time-printing body > *:not(.time-sheets)) {
      display: none !important;
    }

    :global(html.time-printing .time-sheets) {
      display: block;
    }

    :global(html.time-printing .time-sheets img) {
      display: block;
      width: 100%;
      height: auto;
      max-height: 100vh;
      object-fit: contain;
      break-after: page;
    }

    :global(html.time-printing .time-sheets img:last-child) {
      break-after: auto;
    }
  }

  @page {
    size: A4 landscape;
    margin: 10mm;
  }

  @media (max-width: 800px) {
    .below,
    .pairs,
    .pair,
    .words li {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
