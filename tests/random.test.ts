import { describe, expect, it } from 'vitest';
import { KHARAN, SELUNNAN } from '../src/content/calendars';
import { describeTimeline } from '../src/tool/describe';
import { engineFor, type CalendarData } from '../src/tool/engine';
import { dateRange, isUncertain } from '../src/tool/fuzzy';
import { linkProblem, timelineFromLink, timelineLink } from '../src/tool/link';
import { normalizeTimeline } from '../src/tool/normalize';
import { randomTimeline, reignLengths } from '../src/tool/random';
import { reviewTimeline } from '../src/tool/review';
import { random } from './helpers/engines';

const CALENDARS: [string, CalendarData][] = [
  ['the Gregorian calendar', null],
  ['a thirteen-month calendar', SELUNNAN],
  ["another world's calendar", KHARAN],
];
const SEEDS = Array.from({ length: 150 }, (_, index) => index + 1);

describe('a random history', () => {
  it('is the same for the same roll, and different for another', () => {
    expect(randomTimeline(null, random(7))).toEqual(randomTimeline(null, random(7)));
    expect(randomTimeline(null, random(7))).not.toEqual(randomTimeline(null, random(8)));
  });

  for (const [name, calendar] of CALENDARS) {
    it(`is clean, whole and believable in ${name}`, () => {
      const engine = engineFor(calendar);
      for (const seed of SEEDS) {
        const timeline = randomTimeline(calendar, random(seed));
        // Clean: putting it through the door again changes nothing and finds nothing.
        const again = normalizeTimeline(timeline);
        expect(again.issues, `seed ${seed}`).toEqual([]);
        expect(again.timeline, `seed ${seed}`).toEqual(timeline);
        expect(timeline.calendar).toEqual(calendar);
        // Whole: two nations, a house and the world; a war and its treaty; eras over them.
        expect(timeline.title).toMatch(/^A history of \S+ and \S+$/);
        expect(timeline.tracks.map((track) => track.kind)).toEqual(['nation', 'dynasty', 'nation', 'world']);
        expect(new Set(timeline.tracks.map((track) => track.name)).size).toBe(4);
        expect(timeline.eras).toHaveLength(2);
        expect(timeline.tracks[1]!.spans.length).toBeGreaterThanOrEqual(3);
        expect(timeline.tracks[3]!.spans[0]!.label).toMatch(/^War of /);
        expect(timeline.tracks[3]!.events.some((event) => /^Treaty of /.test(event.title))).toBe(true);
        expect(timeline.present).not.toBeNull();
        // Nothing ends before it starts, and nothing is later than the present.
        const today = dateRange(engine, timeline.present!).last;
        for (const track of timeline.tracks) {
          for (const span of track.spans) {
            expect(dateRange(engine, span.from).first, `seed ${seed}: ${span.label}`).toBeLessThanOrEqual(today);
            if (span.to !== null) expect(dateRange(engine, span.to).last, `seed ${seed}: ${span.label}`).toBeGreaterThanOrEqual(dateRange(engine, span.from).first);
          }
          for (const event of track.events) expect(dateRange(engine, event.date).first, `seed ${seed}: ${event.title}`).toBeLessThanOrEqual(today);
        }
        // Believable: the reality check has nothing to say, and some dates are in doubt.
        expect(reviewTimeline(timeline, engine), `seed ${seed}`).toEqual([]);
        expect(timeline.tracks.some((track) => track.events.some((event) => isUncertain(event.date)))).toBe(true);
        // It has words, and it fits in its link and comes back from it whole.
        expect(describeTimeline(timeline, engine).summary).not.toBe('');
        const link = timelineLink('https://time.eurth.org/', timeline, true);
        expect(linkProblem(timeline, link), `seed ${seed}`).toBeNull();
        expect(timelineFromLink(link)?.timeline, `seed ${seed}`).toEqual(timeline);
      }
    });
  }

  it('uses every roll it is given safely, also the highest and the lowest', () => {
    for (const fixed of [0, 0.5, 0.999999]) {
      const timeline = randomTimeline(null, () => fixed);
      expect(normalizeTimeline(timeline).issues).toEqual([]);
      expect(timeline.tracks).toHaveLength(4);
    }
  });
});

describe('the reigns of a random house', () => {
  it('fill the years exactly, each of them possible', () => {
    for (const seed of SEEDS) {
      const years = 100 + (seed % 220);
      const lengths = reignLengths(random(seed), years);
      expect(lengths.reduce((sum, length) => sum + length, 0), `seed ${seed}`).toBe(years);
      expect(Math.min(...lengths), `seed ${seed}`).toBeGreaterThanOrEqual(1);
      // The longest reign on record is 72 years.
      expect(Math.max(...lengths), `seed ${seed}`).toBeLessThanOrEqual(60);
    }
  });

  it('are uneven: at most one cut short and one that goes on', () => {
    for (const seed of SEEDS) {
      const lengths = reignLengths(random(seed), 260);
      expect(lengths.filter((length) => length >= 41).length, `seed ${seed}`).toBeLessThanOrEqual(2);
    }
  });
});
