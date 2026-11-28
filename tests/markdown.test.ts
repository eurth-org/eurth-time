import { describe, expect, it } from 'vitest';
import { markdownText } from '@eurth/style';
import { exampleById } from '../src/content/examples';
import { describeTimeline } from '../src/tool/describe';
import { timelineLink } from '../src/tool/link';
import { markdownAddress, markdownLink, timelineMarkdown } from '../src/tool/markdown';
import { emptyTimeline } from '../src/tool/model';
import { normalizeTimeline } from '../src/tool/normalize';
import { gregorian, selunnan } from './helpers/engines';

const coast = exampleById('oriental-coast')!.timeline;
const LINK = timelineLink('https://time.eurth.org/', coast, true);

/** A timeline whose every text tries to become markup. */
const NASTY = '# Heading *bold* [link](https://evil.example) <script>alert(1)</script> | pipe `code`\nsecond line';
const hostile = normalizeTimeline({
  title: NASTY,
  eras: [{ label: NASTY, from: '1', to: '50' }],
  tracks: [
    {
      name: NASTY,
      group: NASTY,
      spans: [{ label: NASTY, from: '1', to: '40', text: NASTY }],
      events: [{ title: NASTY, date: '20', text: NASTY, links: [{ label: NASTY, url: 'https://example.org/a(b)c?x=1' }] }],
    },
  ],
}).timeline;

describe('the timeline as Markdown', () => {
  it('has a heading, the summary, a table for the eras and one for each track', () => {
    const text = timelineMarkdown(coast, gregorian, LINK);
    const lines = text.split('\n');
    expect(lines[0]).toBe('# History of the Oriental Coast');
    expect(text).toContain('## Eras\n\n| When | Era | How long |\n| --- | --- | --- |\n');
    for (const track of coast.tracks) expect(text).toContain(`## ${track.name}`);
    expect(text).toContain('| When | What | How long | Notes |\n| --- | --- | --- | --- |\n');
    // Every era, span and event has a row of its own.
    const rows = lines.filter((line) => line.startsWith('| ') && !line.startsWith('| When') && !line.startsWith('| ---'));
    const things = coast.eras.length + coast.tracks.reduce((sum, track) => sum + track.spans.length + track.events.length, 0);
    expect(rows).toHaveLength(things);
    expect(text).toContain('House Delmaris');
    expect(text.endsWith('\n')).toBe(true);
    expect(text).not.toMatch(/undefined|NaN|\[object/);
  });

  it('ends with the link that brings the timeline back', () => {
    const text = timelineMarkdown(coast, gregorian, LINK).trimEnd();
    expect(text.endsWith(`[Open this timeline in Time](${LINK})`)).toBe(true);
  });

  it('says where a timeline without a link lives', () => {
    const text = timelineMarkdown(coast, gregorian, null).trimEnd();
    expect(text.split('\n').at(-1)).not.toContain('](');
    expect(text.endsWith('Made with Time. This timeline is kept in a nation profile file: it is too large for a link.')).toBe(true);
  });

  it('writes dates in the timeline’s own calendar', () => {
    const selunna = exampleById('selunna')!.timeline;
    const text = timelineMarkdown(selunna, selunnan, null);
    const items = describeTimeline(selunna, selunnan).tracks.flatMap((track) => track.items);
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) expect(text).toContain(`| ${markdownText(item.when)} |`);
    expect(text).toContain(' FS');
  });

  it('lists the links from the cards under their track', () => {
    const linked = normalizeTimeline({ tracks: [{ name: 'Teland', events: [{ title: 'The Lantern Revolt', date: '1869', links: [{ label: 'Forum thread', url: 'https://eurth.org/t/1' }, { label: 'Wiki', url: 'https://iiwiki.example/Revolt' }] }] }] }).timeline;
    expect(timelineMarkdown(linked, gregorian, null)).toContain('- The Lantern Revolt: [Forum thread](https://eurth.org/t/1), [Wiki](https://iiwiki.example/Revolt)');
  });

  it('never lets a visitor’s words become markup', () => {
    const text = timelineMarkdown(hostile, gregorian, null);
    // No heading, emphasis, link, tag or code of the visitor's making: every mark is escaped.
    expect(text).not.toMatch(/(^|[^\\])\[link\]\(/);
    expect(text).not.toMatch(/(^|[^\\])<script/);
    expect(text).not.toMatch(/(^|[^\\])\*bold\*/);
    expect(text).not.toMatch(/(^|[^\\])`code`/);
    // One heading for the title, one for Eras, one for the track: the visitor's "#" adds none.
    expect(text.split('\n').filter((line) => /^#{1,6} /.test(line))).toHaveLength(3);
    // A table's rows stay rows: a line break or a pipe in a cell can't end one.
    const rows = text.split('\n').filter((line) => line.startsWith('| '));
    expect(rows.every((row) => row.endsWith(' |'))).toBe(true);
    expect(rows.filter((row) => !row.startsWith('| When') && !row.startsWith('| ---'))).toHaveLength(3);
    // The address of a link can't close the link early.
    expect(text).toContain('](https://example.org/a%28b%29c?x=1)');
  });

  it('has something to say about an empty timeline', () => {
    const text = timelineMarkdown(emptyTimeline(), gregorian, null);
    expect(text.split('\n')[0]).toMatch(/^# /);
    expect(text).not.toContain('|');
  });
});

describe('a Markdown link', () => {
  it('escapes the label and keeps the address whole', () => {
    expect(markdownLink('A [b]', 'https://example.org/x')).toBe('[A \\[b\\]](https://example.org/x)');
    expect(markdownAddress('https://example.org/a b(c)')).toBe('https://example.org/a%20b%28c%29');
  });
});
