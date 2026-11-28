/**
 * Pictures made when the site is built: the examples as they look in Time, for the Examples
 * page and the sharing image. Their colours are the suite's Night theme, as plain values.
 */
import { resolveColors } from '@eurth/style';
import tokens from '@eurth/style/tokens.json';
import { clampView, fitView, type TickOptions } from '../tool/axis';
import { describeTimeline } from '../tool/describe';
import { engineFor } from '../tool/engine';
import { dateRange } from '../tool/fuzzy';
import { extentOf, type LayoutOptions } from '../tool/layout';
import { timelineLink } from '../tool/link';
import type { Timeline } from '../tool/model';
import { timelineSvg } from '../tool/svg';
import { svgTheme } from '../tool/theme';
import type { Example } from './examples';

export const NIGHT = svgTheme(resolveColors(tokens, 'dark'), tokens.type.families);

/** A picture made when the site is built, with what it shows in words. */
export interface Drawn {
  svg: string;
  width: number;
  height: number;
  alt: string;
}

export interface DrawOptions {
  /** The width kept for the track names, and the space around everything. */
  gutter: number;
  padding?: number;
  heading?: boolean;
  layout?: Partial<LayoutOptions>;
  ticks?: TickOptions;
  /**
   * How much further the axis runs when an event falls near the last date, as a share of the
   * whole: an event writes its name to the right of its marker, and needs somewhere to.
   */
  room?: number;
}

/**
 * A timeline drawn whole, with what it shows in words.
 * @param across the width of the axis; the track names and the padding come on top
 */
export function drawTimeline(timeline: Timeline, across: number, { gutter, padding = 12, heading = false, layout = {}, ticks, room = 0 }: DrawOptions): Drawn {
  const engine = engineFor(timeline.calendar);
  const extent = extentOf(timeline, engine);
  const fitted = fitView(engine, extent ?? { first: 0, last: 365 }, across);
  const late = extent !== null && timeline.tracks.some((track) => track.events.some((event) => dateRange(engine, event.date).first > extent.first + (extent.last - extent.first) * 0.6));
  const view = room === 0 || !late ? fitted : clampView(engine, { ...fitted, end: fitted.end + (fitted.end - fitted.start) * room });
  const picture = timelineSvg(timeline, engine, view, { theme: NIGHT, heading, gutter, padding, layout, ticks });
  const description = describeTimeline(timeline, engine);
  return { ...picture, alt: `${description.title}. ${description.summary}` };
}

/** An example drawn whole. `width` is the width of its axis. */
export function examplePicture(example: Example, width = 900, heading = false): Drawn {
  return drawTimeline(example.timeline, width, { gutter: 130, padding: 16, heading });
}

/** A small picture has short bars and a short axis: labels sit closer to the ends, and years closer together. */
const SMALL = { layout: { barPad: 6 }, ticks: { yearFrom: 36, yearFull: 48 } } satisfies Partial<DrawOptions>;

/**
 * A figure for the guide: small enough to sit beside another, with its words still readable.
 * `wide` for one that has the column to itself.
 */
export const figurePicture = (timeline: Timeline, wide = false): Drawn => drawTimeline(timeline, wide ? 560 : 320, { ...SMALL, gutter: wide ? 100 : 76, room: wide ? 0.3 : 0.5 });

/** A picture for a card of the glossary. */
export const termPicture = (timeline: Timeline): Drawn => drawTimeline(timeline, 230, { ...SMALL, gutter: 76, padding: 10, room: 0.5 });

/** A picture as the address of an <img>. */
export const pictureSrc = (picture: Drawn): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(picture.svg)}`;

/** Where a timeline opens in the tool: its link, without the site's address. */
export const openHref = (timeline: Timeline): string => `/${new URL(timelineLink('https://time.eurth.org/', timeline, true)).search}`;

/** Where an example opens in the tool: the plain address for the first, which is what the tool starts with. */
export function exampleHref(example: Example, first: boolean): string {
  return first ? '/' : openHref(example.timeline);
}
