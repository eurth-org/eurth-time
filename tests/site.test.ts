// The built pages, as a visitor and a search engine get them before any script has run. They
// read dist/, so run "npm run build" first (CI does); without a build they are skipped.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createProfile, getSection, parseProfile, serialiseProfile, setSection, validateProfile } from '@eurth/profile';
import { describe, expect, it } from 'vitest';
import { EXAMPLES } from '../src/content/examples';
import { GUIDE_FIGURES, TERM_FIGURES } from '../src/content/figures';
import { TERMS } from '../src/content/glossary';
import { DURATIONS, GUIDE_SECTIONS, SOURCES } from '../src/content/guide';
import { describeTimeline } from '../src/tool/describe';
import { engineFor } from '../src/tool/engine';
import { timelineFromLink, timelineLink } from '../src/tool/link';
import { countItems, titleOf } from '../src/tool/model';
import { readProfile, toProfileSection } from '../src/tool/profile';

const dist = join(import.meta.dirname, '..', 'dist');
const built = existsSync(join(dist, 'index.html'));
const page = (path: string): string => readFileSync(join(dist, path, 'index.html'), 'utf8');
const text = (html: string): string =>
  html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ');

describe.skipIf(!built)('the timeline page, before any script runs', () => {
  const start = EXAMPLES[0]!.timeline;

  it('draws the starting timeline as a list to choose from', () => {
    const html = page('');
    const count = countItems(start);
    expect(html).toMatch(/role="listbox"[^>]*aria-label="Timeline: History of the Oriental Coast"/);
    expect(html.match(/role="option"/g)!.length).toBe(count.eras + count.spans + count.events);
    expect(html.match(/role="group"/g)!.length).toBe(1 + count.tracks);
    // Every option says what it is and when.
    expect(html).toContain('aria-label="Treaty of Selunna, 1789 CE"');
    expect(html).toContain('aria-label="House Delmaris, 1622 to 1870 CE, 248 years"');
    expect(html).toContain('aria-label="Kingdom of Ostaril · House Varenko, since c. 1640 CE"');
  });

  it('shows nothing on a bar or an era that is not part of the name read out for it', () => {
    // A label cut short in the page itself ("Modern…") is seen but not said. Labels are cut by the stylesheet instead.
    const html = page('');
    const options = [...html.matchAll(/<div role="option"[^>]*aria-label="([^"]*)"[^>]*>([\s\S]*?)<\/div>/g)];
    expect(options.length).toBeGreaterThan(20);
    for (const [, name, inside] of options) {
      const seen = text(inside!).trim();
      expect(seen).not.toContain('…');
      if (seen !== '') expect(text(name!), seen).toContain(seen);
    }
  });

  it('leaves no empty piece of text for the page to trip over when it wakes up', () => {
    // An event with no duration and no text has only its date after its name.
    const html = page('');
    expect(html).toMatch(/>Every adult gets the vote<\/button>\s*<span[^>]*><span[^>]*>1923 CE<\/span><!--/);
  });

  it('has the whole timeline as words, with a button for every thing', () => {
    const words = text(page(''));
    expect(words).toContain(describeTimeline(start, engineFor(start.calendar)).summary);
    for (const track of start.tracks) {
      for (const item of [...track.spans, ...track.events]) {
        expect(words).toContain(titleOf(item));
        if (item.text !== '') expect(words).toContain(item.text);
      }
    }
    for (const era of start.eras) expect(page('')).toContain(`>${era.label}</button>`);
  });

  it('has one h1, the tools, and no editing on the embed page', () => {
    const index = page('');
    const embed = page('embed');
    expect(index).toContain('<h1');
    for (const label of ['Add event', 'Add span', 'Add era', 'Add track', 'Undo', 'Redo', 'WebP', 'Print', 'Import CSV', 'Add its tracks', 'From a profile', 'Random', 'Start again', 'Download as', 'Save & share', 'Copy Markdown', 'Wiki table', 'Copy text', 'Load profile', 'Save profile', 'Copy link', 'Copy description']) {
      expect(text(index), label).toContain(label);
      expect(text(embed), label).not.toContain(label);
    }
    expect(text(embed)).toContain('There is no timeline in this link.');
    expect(embed).not.toContain('role="listbox"');
    // Nothing to carry about where nothing can be changed.
    expect(embed).not.toContain('data-part');
  });
});

// What the handbook asks of every tool since @eurth/style 1.4 to 1.11, looked for in the markup
// itself. The suite's own checks look at the whole file, in which the stylesheet names every
// class; these leave the stylesheet out, so a class only counts where a page really uses it.
describe.skipIf(!built)("the suite's parts, in the markup", () => {
  const markup = (path: string): string => page(path).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '');
  const mark = readFileSync(join(import.meta.dirname, '..', 'src', 'assets', 'mark.svg'), 'utf8').trim();
  const yurt = readFileSync(join(import.meta.dirname, '..', 'node_modules', '@eurth', 'style', 'src', 'assets', 'eurth-yurt.svg'), 'utf8');

  it("wears Time's own mark, with the yurt in it as it is, on every page and as its icon", () => {
    // The yurt's two shapes, point for point: placed and scaled, never redrawn.
    const paths = [...yurt.matchAll(/<path d="([^"]+)"/g)].map((found) => found[1]!);
    expect(paths).toHaveLength(2);
    for (const path of paths) expect(mark).toContain(`d="${path}"`);
    // Scaled the same both ways, so it is not stretched.
    expect(mark).toMatch(/scale\(0\.\d+\)/);
    // Square, as an icon must be, in the brand's blue, and with no colour of the page's to lean on.
    expect(mark).toContain('viewBox="0 0 64 64"');
    expect(mark).toContain('fill="#2698d4"');
    expect(mark).not.toMatch(/currentColor|var\(|<style|<script|href=/);
    for (const path of ['', 'examples', 'guide', 'glossary', 'embed']) {
      const html = markup(path);
      expect(html.match(/class="eu-yurt eu-mark"/g) ?? [], path).toHaveLength(1);
      expect(html, path).toContain(`d="${paths[0]}"`);
    }
    expect(readFileSync(join(dist, '404.html'), 'utf8')).toContain('class="eu-yurt eu-mark"');
    expect(readFileSync(join(dist, 'favicon.svg'), 'utf8').trim()).toBe(mark);
  });

  it('lays the tool out in sections, each under a heading with an icon', () => {
    const html = markup('');
    const titles = [...html.matchAll(/<h[23] [^>]*class="eu-card-title[^"]*"[^>]*>([\s\S]*?)<\/h[23]>/g)].map((found) => found[1]!);
    expect(titles.length).toBeGreaterThanOrEqual(8);
    for (const title of titles) expect(title, text(title)).toMatch(/<svg/);
    const names = titles.map((title) => text(title).trim());
    for (const name of ['History of the Oriental Coast', 'Nothing selected', 'This timeline', 'Calendar', 'From elsewhere', 'Save & share', 'Export', 'Reality check', 'The timeline in words']) expect(names).toContain(name);
    // The embed page has the same headings for what it shows, and none for what it leaves out.
    const embed = [...markup('embed').matchAll(/<h[23] [^>]*class="eu-card-title[^"]*"[^>]*>([\s\S]*?)<\/h[23]>/g)].map((found) => text(found[1]!).trim());
    expect(embed).toEqual(['A timeline', 'Nothing selected', 'This timeline', 'The timeline in words']);
  });

  it('opens its toolbar with Random, which asks before it replaces work', () => {
    const html = markup('');
    expect(html).toMatch(/id="eu-random-title-\d+"/);
    expect(html.indexOf('Random')).toBeLessThan(html.indexOf('Start again'));
    expect(text(html)).toContain('Roll a random timeline?');
    expect(markup('embed')).not.toMatch(/eu-random-title/);
  });

  it('lets a timeline leave through "Save & share" and "Export", Markdown first', () => {
    const html = markup('');
    const share = html.slice(html.indexOf('id="time-share"'), html.indexOf('id="time-export"'));
    const order = ['Copy link', 'Share', 'Copy picture', 'Copy description', 'Copy Markdown', 'Load profile', 'Save profile'].map((label) => share.indexOf(`${label}</`) >= 0 ? share.indexOf(`${label}</`) : share.indexOf(label));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(text(share)).toContain('Nothing is kept in this browser.');
    const exported = html.slice(html.indexOf('id="time-export"'), html.indexOf('id="time-check"'));
    const formats = ['Markdown', 'Wiki table', 'CSV', 'Embed'].map((label) => exported.indexOf(label));
    expect(formats.every((at) => at >= 0)).toBe(true);
    expect([...formats].sort((a, b) => a - b)).toEqual(formats);
    // The text itself is there to read: the starting example as Markdown, ending with its link.
    expect(text(exported)).toContain('# History of the Oriental Coast');
    expect(text(exported)).toContain('[Open this timeline in Time](https://time.eurth.org/)');
    // The picture's own downloads sit with the picture.
    const chart = html.slice(html.indexOf('id="time-name"'), html.indexOf('id="time-card"'));
    expect(text(chart)).toMatch(/Download as\s+SVG\s+PNG\s+WebP/);
  });

  it('marks what throws work away', () => {
    const html = markup('');
    // Nothing has been made yet when the page opens, so Start again is not yet a risk.
    expect(html).not.toMatch(/eu-btn--risky[^>]*>[^<]*(?:<[^>]+>)*\s*Start again/);
    const source = readFileSync(join(import.meta.dirname, '..', 'src', 'tool', 'Timeline.svelte'), 'utf8');
    expect(source.match(/eu-btn--risky/g)!.length).toBeGreaterThanOrEqual(4);
    for (const tip of ['Clears the whole timeline', 'Takes it off the timeline', 'Takes the track away, with everything on it']) expect(source).toContain(tip);
  });

  it('opens each written page with the shared head, and shows what it explains', () => {
    for (const path of ['guide', 'glossary', 'examples']) {
      const html = markup(path);
      expect(html.match(/<header class="eu-pagehead/g) ?? [], path).toHaveLength(1);
      expect(html, path).toContain('class="eu-crumbs"');
      expect(html.match(/<h1/g) ?? [], path).toHaveLength(1);
    }
    const guide = markup('guide');
    expect(guide).toContain('class="eu-pagehead-art"');
    expect(guide.match(/<figure class="eu-figure/g) ?? []).toHaveLength(GUIDE_FIGURES.length);
    expect(guide.match(/class="eu-verdict eu-verdict--good"/g) ?? []).toHaveLength(GUIDE_FIGURES.filter((figure) => figure.verdict === 'good').length);
    expect(guide.match(/class="eu-verdict eu-verdict--bad"/g) ?? []).toHaveLength(GUIDE_FIGURES.filter((figure) => figure.verdict === 'bad').length);
    for (const part of ['class="eu-article"', 'class="eu-toc"', 'class="eu-note"', 'class="eu-next"']) expect(guide, part).toContain(part);
    for (const figure of GUIDE_FIGURES) expect(text(guide), figure.id).toContain(figure.caption);
    // Every figure opens in the tool, as the timeline it shows.
    const opened = [...guide.matchAll(/<div class="eu-figure-art">\s*<a href="([^"]+)"/g)].map((found) => timelineFromLink(found[1]!.replace(/&amp;|&#38;/g, '&'))?.timeline);
    expect(opened).toEqual(GUIDE_FIGURES.map((figure) => figure.timeline));
    expect(markup('glossary').match(/class="eu-term-art"/g) ?? []).toHaveLength(Object.keys(TERM_FIGURES).length);
    expect(markup('examples').match(/class="eu-tile-art"/g) ?? []).toHaveLength(EXAMPLES.length);
    // Every picture says what it shows.
    for (const path of ['guide', 'glossary', 'examples']) {
      for (const found of markup(path).matchAll(/<img [^>]*>/g)) expect(found[0], path).toMatch(/ alt="[^"]{20,}"/);
    }
  });

  it('names the calendar maker only once its door has opened, and then says where the visitor came from', () => {
    // What the page says is decided when it is built, so this holds on any day: before the door
    // there is no such link, and after it the link carries ?ref= and stays in the same tab.
    const source = readFileSync(join(import.meta.dirname, '..', 'src', 'pages', 'index.astro'), 'utf8');
    expect(source).toContain("launchedTools().find((tool) => tool.id === 'cal')");
    expect(source).toContain('ref(calendarTool.url, site.host)');
    const links = [...markup('').matchAll(/<a\s[^>]*href="(https:\/\/cal\.eurth\.org[^"]*)"[^>]*>\s*Make a calendar of your own/g)].map((found) => found[1]!);
    for (const link of links) expect(link).toBe('https://cal.eurth.org/?ref=time.eurth.org');
    expect(links.length).toBeLessThanOrEqual(1);
  });

  it('thanks whose work it stands on, in the footer', () => {
    expect(markup('')).toMatch(/class="eu-thanks-icon"[\s\S]*?Joseph Priestley/);
  });
});

describe.skipIf(!built)('the other pages', () => {
  it('link each example into the tool, in its own calendar', () => {
    const html = page('examples');
    const links = [...html.matchAll(/<a class="eu-tile" href="([^"]+)"/g)].map((found) => found[1]!.replace(/&amp;|&#38;/g, '&'));
    expect(links.length).toBe(EXAMPLES.length);
    expect(links[0]).toBe('/');
    EXAMPLES.slice(1).forEach((example, i) => {
      const read = timelineFromLink(links[i + 1]!)!;
      expect(read.issues).toEqual([]);
      expect(read.timeline).toEqual(example.timeline);
      expect(links[i + 1]).toBe(`/${new URL(timelineLink('https://time.eurth.org/', example.timeline, true)).search}`);
    });
    // Each has its picture, and the picture says what it shows.
    expect(html.match(/<img src="data:image\/svg\+xml/g)!.length).toBe(EXAMPLES.length);
    for (const example of EXAMPLES) expect(text(html)).toContain(example.pitch);
  });

  it('carry the guide, its table and its sources', () => {
    const html = page('guide');
    const words = text(html);
    for (const section of GUIDE_SECTIONS) {
      expect(html).toContain(`<h2 id="${section.id}"`);
      expect(words).toContain(section.paragraphs[0]!);
    }
    expect(html.match(/<tr/g)!.length).toBe(1 + new Set(DURATIONS.map((row) => row.kind)).size + DURATIONS.length);
    for (const source of SOURCES) expect(html).toContain(`id="source-${source.id}"`);
    expect(html).toMatch(/<time datetime="\d{4}-\d\d-\d\d"[^>]*>\d{1,2} [A-Z][a-z]+ \d{4}<\/time>/);
    // Links to other sites say where the visitor came from.
    for (const found of html.matchAll(/href="(https:\/\/(?:en\.wikipedia\.org|orbis\.stanford\.edu)[^"]*)"/g)) expect(found[1]).toContain('ref=time.eurth.org');
    expect(html).toContain('"@type":"Article"');
  });

  it('carry the glossary, with an anchor for every term', () => {
    const html = page('glossary');
    for (const term of TERMS) expect(html).toMatch(new RegExp(`<div class="eu-term" id="${term.id}"[^>]*>\\s*<dt`));
    expect(html).toContain('"@type":"DefinedTermSet"');
    expect(html).toContain('lang="fr"');
  });

  it('keep the space between a word and the link after it', () => {
    // A link at the start of a line in the source loses the space before it when the page is built, unless the source says to keep it.
    for (const path of ['', 'examples', 'guide', 'glossary', 'embed']) {
      const prose = page(path).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '');
      expect(prose.match(/[a-z,;:.]<a href="\/[a-z]*\/?(?:#[a-z-]*)?"/g) ?? [], path).toEqual([]);
      expect(prose.match(/<\/a>[a-z]/g) ?? [], path).toEqual([]);
    }
  });

  it('are the six pages and nothing more', () => {
    const pages: string[] = [];
    const walk = (dir: string, under = '') => {
      for (const name of readdirSync(dir)) {
        if (statSync(join(dir, name)).isDirectory()) walk(join(dir, name), `${under}${name}/`);
        else if (name.endsWith('.html')) pages.push(`${under}${name}`);
      }
    };
    walk(dist);
    expect(pages.sort()).toEqual(['404.html', 'embed/index.html', 'examples/index.html', 'glossary/index.html', 'guide/index.html', 'index.html']);
  });
});

describe('the profile file, with the real @eurth/profile', () => {
  it.each(EXAMPLES.map((example) => [example.id, example] as const))('%s: saves as a valid profile and loads back', (_id, example) => {
    const link = timelineLink('https://time.eurth.org/', example.timeline, true);
    const profile = setSection(createProfile('Example'), 'timeline', toProfileSection(example.timeline, { link }));
    const checked = validateProfile(profile);
    expect(checked.ok ? [] : checked.errors).toEqual([]);
    // Through the file and back.
    const parsed = parseProfile(serialiseProfile(profile));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const read = readProfile(parsed.profile);
    expect(read.found).toBe(true);
    expect(read.issues).toEqual([]);
    expect(read.timeline).toEqual(example.timeline);
  });

  it('leaves every other section exactly as it was', () => {
    const before = setSection(setSection(createProfile('Selunna'), 'flag', { summary: 'A flag.', colours: ['#ffffff'] }), 'someNewTool', { anything: [1, 2, 3] });
    const after = setSection(before, 'timeline', { ...getSection(before, 'timeline'), ...toProfileSection(EXAMPLES[1]!.timeline) });
    expect(validateProfile(after).ok).toBe(true);
    expect(getSection(after, 'flag')).toEqual(getSection(before, 'flag'));
    expect(getSection(after, 'someNewTool')).toEqual(getSection(before, 'someNewTool'));
    expect(Object.keys(after)).toEqual(['meta', 'flag', 'someNewTool', 'timeline']);
  });
});
