// What this tool is called and where it lives. Read at build time only: astro.config.mjs, the
// frontmatter of .astro pages, tests and tools/. Never import this from a Svelte component or a
// <script>: it pulls in the list of every Eurth tool, and browser code must not carry that
// (HANDBOOK.md, Launch). Hand the component what it needs as props instead.
import { defineSite } from '@eurth/style/build';

export const site = defineSite({
  // The subdomain, and the tool's id in @eurth/style's tools.json.
  id: 'time',
  name: 'Time',
  url: 'https://time.eurth.org',
  // "<Name>: free online <thing> maker for worldbuilders"
  title: 'Time: free online history timeline maker for worldbuilders',
  description:
    'A free online history timeline maker for worldbuilders: nations, dynasties and a shared world side by side, dated in your own calendar, from millennia down to days. No account needed.',
  tagline: 'Your history, on a timeline',
  // What Time does, in its own words, for the About window on every page. What every tool shares
  // (the link, nothing stored, offline, where ideas go) is said there by @eurth/style, not here.
  // No `keys`: every key Time listens for acts only while the chart has focus (src/tool/nav.ts),
  // which makes them the chart's own keyboard operation, not shortcuts.
  about: [
    'Give each nation, ruling house or shared world its own track, then add spans for what lasted (a reign, a war) and events for what happened on a day. Time lays them side by side on an axis that zooms from millennia down to days, so you can see what else was going on.',
    'Start from a random history or an example and change what comes out. Type dates as you would write them, "c. 1650" included, in your own calendar if your nation\'s profile file has one. The reality check points out the reign that outlasts any on record and the cathedral built in a summer.',
  ],
  pages: [
    { href: '/', label: 'Timeline' },
    { href: '/examples/', label: 'Examples' },
    { href: '/guide/', label: 'Guide' },
    { href: '/glossary/', label: 'Glossary' },
  ],
  repo: 'https://github.com/eurth-org/eurth-time',
  ogAlt: 'Time, history timelines for fictional worlds, at time.eurth.org: an hourglass with the Eurth yurt in it, beside a timeline of four tracks with reigns, a war and a treaty.',
});
