/**
 * The small timelines that illustrate the guide and the glossary. Each is a timeline like any
 * other, so the page can draw it with the tool's own code and open it in the tool, and the
 * tests can hold it to the same rules as everything else.
 *
 * Dates are written in the compact form (see encodeDate): "1500" a year, "~1210" about 1210,
 * "1340D" the 1340s.
 */
import type { Timeline } from '../tool/model';
import { normalizeTimeline } from '../tool/normalize';

const clean = (id: string, raw: unknown): Timeline => {
  const { timeline, issues } = normalizeTimeline(raw);
  if (issues.length > 0) throw new Error(`Figure "${id}" is not clean: ${issues.map((issue) => `${issue.path}: ${issue.message}`).join(' ')}`);
  return timeline;
};

export interface GuideFigure {
  id: string;
  /** The section of the guide it illustrates: the id of one of GUIDE_SECTIONS. */
  section: string;
  /** What it shows, in a sentence, under the picture. */
  caption: string;
  /** An example of doing it well or badly; left out when it is neither. */
  verdict?: 'good' | 'bad';
  timeline: Timeline;
}

/** A reign from the first day of one year to the last day of another: the next begins the year after. */
const reign = (label: string, from: number, to: number) => ({ label, from: String(from), to: String(to), tone: 0 });

export const GUIDE_FIGURES: readonly GuideFigure[] = [
  {
    id: 'one-eruption',
    section: 'causes',
    caption: 'One eruption, three tracks: a volcano in 1815, a failed harvest half a world away in 1816, and a novel begun indoors that June.',
    timeline: clean('one-eruption', {
      title: 'One eruption, three tracks',
      tracks: [
        { name: 'Sumbawa', kind: 'nation', events: [{ title: 'Tambora erupts', date: '1815-4-10' }] },
        { name: 'Europe', kind: 'world', spans: [{ label: 'No summer', from: '1816-1', to: '1816-12', tone: 4 }], events: [{ title: 'Food riots', date: '1817-3' }] },
        { name: 'Letters', kind: 'other', events: [{ title: 'Frankenstein begun', date: '1816-6' }] },
      ],
    }),
  },
  {
    id: 'one-track',
    section: 'tracks',
    verdict: 'bad',
    caption: 'One nation by itself. The famine is a fact with no neighbours: nobody profits, nobody notices.',
    timeline: clean('one-track', {
      title: 'One nation by itself',
      tracks: [{ name: 'Teland', kind: 'nation', spans: [{ label: 'Great Famine', from: '1846', to: '1849', tone: 4 }], events: [{ title: 'Bread riots', date: '1848' }] }],
    }),
  },
  {
    id: 'two-tracks',
    section: 'tracks',
    verdict: 'good',
    caption: 'Two tracks, read down as well as along: the famine in Teland is a grain boom in Ostaril, and its ports fill with Telanders.',
    timeline: clean('two-tracks', {
      title: 'Two nations side by side',
      tracks: [
        { name: 'Teland', kind: 'nation', spans: [{ label: 'Great Famine', from: '1846', to: '1849', tone: 4 }], events: [{ title: 'Bread riots', date: '1848' }] },
        { name: 'Ostaril', kind: 'nation', spans: [{ label: 'Grain boom', from: '1846', to: '1851', tone: 3 }], events: [{ title: 'Ports fill', date: '1849' }] },
      ],
    }),
  },
  {
    id: 'even-reigns',
    section: 'durations',
    verdict: 'bad',
    caption: 'Five reigns of exactly twenty-five years. No family is that regular, and a reader feels it at once.',
    timeline: clean('even-reigns', {
      title: 'Five reigns of exactly twenty-five years',
      tracks: [{ name: 'House', kind: 'dynasty', spans: [reign('Aldric', 1500, 1524), reign('Maelis', 1525, 1549), reign('Corin', 1550, 1574), reign('Ysolde', 1575, 1599), reign('Osric', 1600, 1624)] }],
    }),
  },
  {
    id: 'uneven-reigns',
    section: 'durations',
    verdict: 'good',
    caption: 'The same house and the same years, with one reign cut short and one that goes on. Now it reads as people.',
    timeline: clean('uneven-reigns', {
      title: 'Five reigns of uneven length',
      tracks: [{ name: 'House', kind: 'dynasty', spans: [reign('Aldric', 1500, 1524), reign('Maelis', 1525, 1527), reign('Corin', 1528, 1551), reign('Ysolde', 1552, 1602), reign('Osric', 1603, 1624)] }],
    }),
  },
  {
    id: 'no-doubt',
    section: 'doubt',
    verdict: 'bad',
    caption: 'Eight centuries back, and every date is certain. Records that old are seldom so obliging.',
    timeline: clean('no-doubt', {
      title: 'An early history with no doubt in it',
      tracks: [{ name: 'Teland', kind: 'nation', spans: [{ label: 'First kingdom', from: '1210', to: '1340', tone: 2 }], events: [{ title: 'Founding', date: '1210' }, { title: 'Great fire', date: '1340' }] }],
    }),
  },
  {
    id: 'some-doubt',
    section: 'doubt',
    verdict: 'good',
    caption: 'The same history, honest about it: about 1210, and some time in the 1340s. A hollow marker and a dashed end say so.',
    timeline: clean('some-doubt', {
      title: 'An early history that says what it does not know',
      tracks: [{ name: 'Teland', kind: 'nation', spans: [{ label: 'First kingdom', from: '~1210', to: '1340D', tone: 2 }], events: [{ title: 'Founding', date: '~1210' }, { title: 'Great fire', date: '1340D' }] }],
    }),
  },
];

/** A small timeline for a term of the glossary, by the term's id. */
export const TERM_FIGURES: Readonly<Record<string, Timeline>> = {
  circa: clean('circa', {
    title: 'A date known only roughly',
    tracks: [{ name: 'Teland', kind: 'nation', events: [{ title: 'Founding', date: '~1622' }, { title: 'Charter', date: '1660' }] }],
  }),
  era: clean('era', {
    title: 'Two eras above a track',
    eras: [
      { label: 'Age of Sail', from: '1600', to: '1760' },
      { label: 'Steam age', from: '1761', to: '1910' },
    ],
    tracks: [{ name: 'Teland', kind: 'nation', spans: [{ label: 'Kingdom', from: '1622', to: '1870', tone: 0 }] }],
  }),
  event: clean('event', {
    title: 'Three events on a track',
    tracks: [{ name: 'Teland', kind: 'nation', events: [{ title: 'Battle', date: '1702' }, { title: 'Treaty', date: '1741' }, { title: 'Coronation', date: '1790' }] }],
  }),
  interregnum: clean('interregnum', {
    title: 'Two reigns with a gap between them',
    tracks: [{ name: 'House', kind: 'dynasty', spans: [reign('Aldric', 1500, 1531), reign('Corin', 1538, 1560)], events: [{ title: 'Nobody rules', date: '1534' }] }],
  }),
  span: clean('span', {
    title: 'A span that has ended and one still going on',
    tracks: [{ name: 'Teland', kind: 'nation', spans: [{ label: 'Kingdom', from: '1622', to: '1790', tone: 0 }, { label: 'Republic', from: '1791', to: null, tone: 1 }] }],
    present: '1960',
  }),
  track: clean('track', {
    title: 'Two tracks side by side',
    tracks: [
      { name: 'Teland', kind: 'nation', spans: [{ label: 'Kingdom', from: '1622', to: '1870', tone: 0 }] },
      { name: 'Ostaril', kind: 'nation', spans: [{ label: 'Free cities', from: '1700', to: '1905', tone: 3 }] },
    ],
  }),
};
