// The handbook's rules that a tool can break in its own source, and that the suite's shared
// checks can't see from the built site alone: colours and fonts written by hand, anything kept
// in the browser, a link to another site that doesn't say where the visitor came from, and
// browser code that reaches for the build's list of tools.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
const dist = join(root, 'dist');
const built = existsSync(join(dist, 'index.html'));

function files(dir: string, found: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files(path, found);
    else found.push(path);
  }
  return found;
}

/** Everything Time writes itself, but for its mark: a drawing, which carries its own colours as any picture does. */
const sources = files(join(root, 'src')).filter((path) => /\.(svelte|astro|ts)$/.test(path));
const read = (path: string) => readFileSync(path, 'utf8');
const name = (path: string) => relative(root, path);

describe("the handbook's rules, in Time's own source", () => {
  it('writes no colour of its own: every colour is a token', () => {
    for (const path of sources) {
      // Comments may name a colour; code may not. An address (#causes) is not a colour.
      const code = read(path)
        .replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, '')
        .replace(/(^|\s)\/\/.*$/gm, '$1');
      expect(code.match(/['"`\s:(]#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b(?![\w-])/g) ?? [], name(path)).toEqual([]);
      expect(code.match(/\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/g) ?? [], name(path)).toEqual([]);
    }
  });

  it('brings no font, shadow or gradient of its own', () => {
    for (const path of sources) {
      const code = read(path);
      expect(code.match(/font-family\s*:|@font-face|box-shadow|text-shadow|drop-shadow|-gradient\(/g) ?? [], name(path)).toEqual([]);
      // Type is set with the suite's own type tokens, never by size.
      expect(code.match(/font-size\s*:/g) ?? [], name(path)).toEqual([]);
    }
  });

  it('keeps nothing in the browser', () => {
    for (const path of sources) {
      const code = read(path).replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
      expect(code.match(/localStorage|sessionStorage|indexedDB|document\.cookie|caches\./g) ?? [], name(path)).toEqual([]);
    }
  });

  it('never lets browser code import the build’s list of tools', () => {
    for (const path of sources.filter((one) => one.endsWith('.svelte') || one.includes(`${join('src', 'tool')}`))) {
      expect(read(path), name(path)).not.toMatch(/(?:from|import)\s*\(?\s*['"][^'"]*(?:eurth\.config|@eurth\/style\/build)/);
    }
  });

  it('shows the chosen track in the suite’s colour for what is chosen, with a tick', () => {
    const chart = read(join(root, 'src', 'tool', 'Chart.svelte'));
    expect(chart).toMatch(/\.name\.chosen[\s\S]{0,120}background: var\(--selected\);\s*color: var\(--on-selected\);/);
    expect(chart).toMatch(/\{#if selectedTrack === track\.index\}<Icon icon=\{faCheck\} \/>\{\/if\}/);
  });

  it('names a picture for what the browser made, with the suite’s own helper', () => {
    const tool = read(join(root, 'src', 'tool', 'Timeline.svelte'));
    expect(tool).toContain('pictureFilename(');
    expect(tool).toContain('if (file.note) toast(file.note);');
  });

  it('has every command the handbook lists', () => {
    const scripts = JSON.parse(read(join(root, 'package.json'))).scripts as Record<string, string>;
    for (const command of ['dev', 'build', 'preview', 'check', 'test', 'axe', 'smoke', 'images', 'deploy']) expect(scripts, command).toHaveProperty(command);
    expect(scripts.check).toBe('astro check && svelte-check');
    expect(scripts.smoke).toBe('eurth-smoke');
  });
});

describe.skipIf(!built)("the handbook's rules, in the built pages", () => {
  const pages = files(dist).filter((path) => path.endsWith('.html'));
  /**
   * What Time itself puts on a page: everything inside <main>. The header and the footer are the
   * suite's, checked by the suite; a change there must never be what stops Time's own tests.
   */
  const own = (path: string): string => /<main\b[\s\S]*<\/main>/.exec(read(path))?.[0] ?? '';

  it('says where the visitor came from on every link to another site', () => {
    // Left out: the share window's links, which hand the page's own link to another site and are
    // the suite's to write.
    const suites = /^https:\/\/(?:eurth\.org\/new-topic\?|www\.reddit\.com\/submit\?|bsky\.app\/intent\/|x\.com\/intent\/|www\.facebook\.com\/sharer\/|www\.linkedin\.com\/sharing\/|www\.tumblr\.com\/widgets\/|wa\.me\/|t\.me\/share\/|time\.eurth\.org\/)/;
    let seen = 0;
    for (const path of pages) {
      const html = own(path).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '');
      for (const found of html.matchAll(/<a\s[^>]*href="(https:\/\/[^"]+)"/g)) {
        const href = found[1]!.replace(/&amp;|&#38;/g, '&');
        if (suites.test(href)) continue;
        seen += 1;
        expect(new URL(href).searchParams.get('ref'), `${name(path)}: ${href}`).toBe('time.eurth.org');
      }
    }
    // The guide's sources, at the least.
    expect(seen).toBeGreaterThan(10);
  });

  it('loads nothing from another address', () => {
    for (const path of pages) {
      const html = own(path);
      expect(html.match(/<(?:script|img|link|iframe|source|audio|video)\b[^>]*\s(?:src|href)="https?:\/\/(?!time\.eurth\.org)[^"]*"/g)?.filter((tag) => !/rel="(?:canonical|alternate)"/.test(tag)) ?? [], name(path)).toEqual([]);
    }
  });

  it('gives every picture its size and its words', () => {
    for (const path of pages) {
      for (const found of own(path).matchAll(/<img\s[^>]*>/g)) {
        expect(found[0], name(path)).toMatch(/\salt="/);
        expect(found[0], name(path)).toMatch(/\swidth="\d+"/);
        expect(found[0], name(path)).toMatch(/\sheight="\d+"/);
      }
    }
  });
});
