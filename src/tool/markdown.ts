/**
 * The timeline as Markdown, for a post on the Eurth forum or any wiki that takes Markdown: a
 * heading, the summary, a table for the eras and one for each track, the links from the cards,
 * and at the end the link that brings the whole timeline back.
 *
 * Markdown is a language, and a timeline's texts are someone else's input: every title and
 * text goes through markdownText (the tables do that themselves), so nothing a visitor typed
 * can turn into markup.
 */
import { markdownTable, markdownText } from '@eurth/style';
import { describeTimeline, type DescribedItem } from './describe';
import type { DateEngine } from './engine';
import type { Timeline } from './model';

/** An address as the target of a Markdown link: nothing in it can close the link early. */
export function markdownAddress(url: string): string {
  return url.replace(/[()<>\s\\]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);
}

/** A link as Markdown: [label](https://example.org). */
export function markdownLink(label: string, url: string): string {
  return `[${markdownText(label)}](${markdownAddress(url)})`;
}

const closed = (words: string): string => `${words}${/[.!?…]$/.test(words) ? '' : '.'}`;

/** What a row's last cell says: the card's text, and its picture in words. */
function notes(item: DescribedItem): string {
  return [item.text, item.picture === '' ? '' : closed(`Picture: ${item.picture}`)].filter((part) => part !== '').join(' ');
}

/**
 * The whole timeline as Markdown.
 * @param link the link that brings the timeline back, or null when it has none (it carries
 *   pictures, or has outgrown a link) and lives in a profile file
 * @param site what the tool is called, for the last line
 */
export function timelineMarkdown(timeline: Timeline, engine: DateEngine, link: string | null, site = 'Time'): string {
  const description = describeTimeline(timeline, engine);
  const parts: string[] = [`# ${markdownText(description.title)}`, markdownText(description.summary)];

  if (description.eras.length > 0) {
    parts.push('## Eras', markdownTable(['When', 'Era', 'How long'], description.eras.map((era) => [era.when, era.title, era.duration])));
  }

  for (const track of description.tracks) {
    parts.push(`## ${markdownText(track.group === '' ? track.name : `${track.name} (${track.group})`)}`);
    if (track.items.length === 0) {
      parts.push('Nothing yet.');
      continue;
    }
    parts.push(markdownTable(['When', 'What', 'How long', 'Notes'], track.items.map((item) => [item.when, item.title, item.duration, notes(item)])));
    const linked = track.items.filter((item) => item.links.length > 0);
    if (linked.length > 0) {
      parts.push(linked.map((item) => `- ${markdownText(item.title)}: ${item.links.map((one) => markdownLink(one.label, one.url)).join(', ')}`).join('\n'));
    }
  }

  parts.push(link === null ? `Made with ${markdownText(site)}. This timeline is kept in a nation profile file: it is too large for a link.` : `[Open this timeline in ${markdownText(site)}](${markdownAddress(link)})`);
  return `${parts.join('\n\n')}\n`;
}
