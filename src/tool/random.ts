/**
 * Random: a small invented history to start from, in the timeline's own calendar. Two nations,
 * a ruling house and the world they share, with reigns, a war, the treaty that ended it, and a
 * few dates nobody is sure of.
 *
 * It follows the guide's own advice, so that a newcomer's first timeline already looks like
 * history: reigns of uneven length, a war that is over in a few years, things on one track
 * that cause things on another, and doubt about the earliest dates. Lengths are meant in
 * Earth's years and turned into the calendar's own, so a reign is a reign whatever a year is.
 */
import { engineFor, type CalendarData } from './engine';
import type { Timeline } from './model';
import { normalizeTimeline } from './normalize';
import { reviewTimeline } from './review';

/** Gives a number from 0 up to, but not including, 1. Math.random, or a seeded one in tests. */
export type Roll = () => number;

const EARTH_YEAR = 365.2425;

const STARTS = ['Val', 'Mor', 'Ther', 'Ash', 'Bel', 'Cor', 'Dun', 'El', 'Fen', 'Hal', 'Ist', 'Kar', 'Lor', 'Mer', 'Nor', 'Pel', 'Rav', 'Sel', 'Tar', 'Ves', 'Wen', 'Yar', 'Zel'];
const ENDS = ['and', 'mark', 'ony', 'eth', 'or', 'enne', 'gard', 'holm', 'ovia', 'ara', 'una', 'esse', 'ia'];
const TOWN_ENDS = ['haven', 'ford', 'mouth', 'bridge', 'stead', 'wick', 'port', 'field'];
const HOUSES = ['Aldermere', 'Brannoc', 'Castellan', 'Delmaris', 'Eskarne', 'Farrow', 'Halloran', 'Isembard', 'Lanthier', 'Marrowby', 'Ostrander', 'Varenko'];
const KINGS = ['Aldric', 'Brannoc', 'Corin', 'Hadrin', 'Lucan', 'Osric', 'Teodor', 'Ulric', 'Wystan', 'Anselm'];
const QUEENS = ['Maelis', 'Ysolde', 'Elowen', 'Isaura', 'Merewen', 'Petra', 'Sabela', 'Tamsin', 'Vesna', 'Rowan'];
const NUMERALS = ['', ' II', ' III', ' IV', ' V', ' VI'];
const WARS = ['the Salt Road', 'the Two Rivers', 'the Empty Throne', 'the Winter Fleet', 'the Three Bridges', 'the Lost Charter', 'the Grain Ships'];
const CAUSES = ['tolls on the river trade', 'a disputed inheritance', 'fishing rights off the shoals', 'the mines in the border hills', 'an insult at a wedding that nobody will now describe'];
const AGES = ['Age of Founders', 'Age of Sail', 'Age of Charters', 'Age of Canals', 'Age of Lanterns'];
const SICKNESSES = ['The grey fever', 'The coughing winter', 'The summer sickness', 'The red harvest'];
const STATES = ['Kingdom', 'Duchy', 'Principality'];
const LEAGUES = ['Free Cities', 'League', 'Commonwealth'];

const pick = <T>(roll: Roll, list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(roll() * list.length))]!;
const between = (roll: Roll, low: number, high: number): number => low + Math.min(high - low, Math.floor(roll() * (high - low + 1)));

/** Two different things from a list. */
function pair<T>(roll: Roll, list: readonly T[]): [T, T] {
  const first = Math.min(list.length - 1, Math.floor(roll() * list.length));
  const second = (first + 1 + Math.min(list.length - 2, Math.floor(roll() * (list.length - 1)))) % list.length;
  return [list[first]!, list[second]!];
}

/**
 * How long the reigns of one house last, in Earth's years, first to last, filling `years`
 * exactly. Uneven on purpose: most between 8 and 34 years, one cut short, one that goes on.
 */
export function reignLengths(roll: Roll, years: number): number[] {
  const lengths: number[] = [];
  let left = years;
  let short = false;
  let long = false;
  while (left > 0) {
    let next: number;
    if (!short && lengths.length >= 1 && roll() < 0.3) {
      next = between(roll, 1, 4);
      short = true;
    } else if (!long && lengths.length >= 1 && roll() < 0.25) {
      next = between(roll, 41, 56);
      long = true;
    } else next = between(roll, 8, 34);
    // What is left over joins the last reign, unless that would make it longer than any on record.
    if (left - next < 6) next = left <= 60 ? left : next;
    lengths.push(Math.min(next, left));
    left -= Math.min(next, left);
  }
  return lengths;
}

/**
 * A random history in the given calendar. Always clean: it has been through normalizeTimeline.
 * And always one the reality check has nothing to say about: a roll that it would question is
 * rolled again, so a newcomer's first timeline never opens with a list of faults.
 */
export function randomTimeline(calendar: CalendarData, roll: Roll = Math.random): Timeline {
  const engine = engineFor(calendar);
  let made = rollTimeline(calendar, roll);
  for (let tries = 0; tries < 20 && reviewTimeline(made, engine).length > 0; tries += 1) made = rollTimeline(calendar, roll);
  return made;
}

function rollTimeline(calendar: CalendarData, roll: Roll): Timeline {
  const engine = engineFor(calendar);
  /** A length in Earth's years as the calendar's own, at least one. */
  const own = (earth: number): number => Math.max(1, Math.round((earth * EARTH_YEAR) / engine.meanYear));

  const [startA, startB] = pair(roll, STARTS);
  const nationA = `${startA}${pick(roll, ENDS)}`;
  const nationB = `${startB}${pick(roll, ENDS)}`;
  const capital = `${pick(roll, STARTS)}${pick(roll, TOWN_ENDS)}`;
  const treatyTown = `${pick(roll, STARTS)}${pick(roll, TOWN_ENDS)}`;
  const house = pick(roll, HOUSES);
  const state = pick(roll, STATES);
  const league = pick(roll, LEAGUES);
  const war = pick(roll, WARS);
  const [firstAge, secondAge] = pair(roll, AGES);

  // Everything is laid out in Earth's years from the founding, then turned into the calendar's.
  const span = between(roll, 190, 310);
  const founded = between(roll, 420, 1650);
  const year = (after: number): number => founded + own(after);
  const present = year(span);

  // The house rules from the founding. In half of these histories it falls before the present.
  const falls = roll() < 0.5 ? between(roll, Math.round(span * 0.55), Math.round(span * 0.85)) : null;
  const reigns: { label: string; from: string; to: string | null; tone: number; text: string }[] = [];
  const used = new Map<string, number>();
  let at = 0;
  const lengths = reignLengths(roll, falls ?? span);
  lengths.forEach((length, index) => {
    const queen = roll() < 0.4;
    const name = pick(roll, queen ? QUEENS : KINGS);
    const count = used.get(name) ?? 0;
    used.set(name, count + 1);
    const last = index === lengths.length - 1;
    // A year belongs to one reign: the next begins the year after the last one ends, so the
    // bars sit end to end on one row.
    const from = year(at) + (index === 0 ? 0 : 1);
    const to = year(at + length);
    reigns.push({
      label: `${queen ? 'Queen' : 'King'} ${name}${NUMERALS[Math.min(count, NUMERALS.length - 1)]}`,
      from: String(from),
      to: last && falls === null ? null : String(Math.max(from, to)),
      tone: 0,
      text: length <= 4 ? 'A short reign, and not a happy one.' : length >= 41 ? 'Crowned young, and outlived three heirs.' : '',
    });
    at += length;
  });

  // One war between the two, over in a few years, and the treaty that ended it.
  const warStart = between(roll, Math.round(span * 0.25), Math.round(span * 0.5));
  const warLength = between(roll, 2, 9);
  const warFrom = year(warStart);
  const warTo = Math.max(warFrom + 1, year(warStart + warLength));
  const sickness = year(between(roll, 20, Math.max(21, warStart - 10)));
  const joined = year(between(roll, 12, 60));
  const harbour = year(between(roll, warStart + warLength + 5, span - 5));
  const decade = Math.floor(year(between(roll, warStart + warLength + 10, span - 10)) / 10) * 10;

  const raw = {
    title: `A history of ${nationA} and ${nationB}`,
    calendar,
    eras: [
      { label: firstAge, from: `~${year(0)}`, to: String(warFrom) },
      { label: secondAge, from: String(warTo), to: null },
    ],
    tracks: [
      {
        name: nationA,
        kind: 'nation',
        spans: [
          { label: `${state} of ${nationA}`, from: `~${year(0)}`, to: falls === null ? null : String(year(falls)), tone: 2, text: `Founded at ${capital}, by people who would later disagree about why.` },
          ...(falls === null ? [] : [{ label: `Republic of ${nationA}`, from: String(year(falls) + 1), to: null, tone: 1, text: `Proclaimed when the last of House ${house} left ${capital}.` }]),
        ],
        events: [
          { title: `${capital} is founded`, date: `~${year(0)}`, text: 'The exact year was lost with the first town ledger.' },
          { title: `The great harbour at ${capital} opens`, date: String(harbour), text: `Paid for with the reparations agreed at ${treatyTown}.` },
          ...(falls === null ? [] : [{ title: `The fall of House ${house}`, date: String(year(falls)), text: 'A bad harvest, an empty treasury and one tax too many.' }]),
        ],
      },
      { name: `House ${house}`, kind: 'dynasty', spans: reigns, events: [] },
      {
        name: nationB,
        kind: 'nation',
        spans: [{ label: `${league} of ${nationB}`, from: String(joined), to: null, tone: 3, text: `Towns that joined for safety against ${nationA} and stayed for the trade.` }],
        events: [
          { title: `The towns of ${nationB} sign their charter`, date: String(joined), text: '' },
          { title: `${nationB} opens its first university`, date: `${decade}D`, text: 'The year is argued over by two faculties, each of which claims to be the older.' },
        ],
      },
      {
        name: 'The wider world',
        kind: 'world',
        spans: [{ label: `War of ${war}`, from: String(warFrom), to: String(warTo), tone: 4, text: `${nationA} and ${nationB} go to war over ${pick(roll, CAUSES)}.` }],
        events: [
          { title: pick(roll, SICKNESSES), date: `~${sickness}`, text: 'It emptied the river towns. Wages rose for a generation afterwards.' },
          { title: `Treaty of ${treatyTown}`, date: String(warTo), text: `Ends the War of ${war}. ${nationA} pays, and remembers it.` },
        ],
      },
    ],
    present: String(present),
  };
  return normalizeTimeline(raw).timeline;
}
