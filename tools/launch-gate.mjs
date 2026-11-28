#!/usr/bin/env node
// @ts-check
/*
 * The launch's doorkeeper: it decides when .github/workflows/launch.yml may hand over to the
 * suite's launch workflow, which builds, waits for the time in LAUNCH_AT and deploys.
 *
 * Why it exists. The suite's launch is scheduled for 22:30 UTC on the evening before the door,
 * and refuses to start more than three hours early. GitHub starts this organisation's scheduled
 * runs hours late (four to eight, on every night measured in November 2026), so a launch left
 * to one line of cron opens its door in the small hours. This script takes the scheduler out of
 * it: launch.yml is scheduled every half hour for a day and a half, and whichever run GitHub
 * starts first inside the last day before the door picks the launch up and holds it.
 *
 *   - Too early (more than a day before the door): nothing to do. Not an error.
 *   - Inside the last day: hold. A job may not run longer than six hours, so a run holds for
 *     five at most and then hands the door to a fresh run of the same workflow, which GitHub
 *     starts at once (a run started by a workflow is not a scheduled one, and doesn't queue).
 *   - Two hours and fifty minutes before the door: go. The suite's workflow takes over.
 *   - After the door: go at once, unless the site is already live.
 *   - While one run holds the door, every other run steps aside. Not an error either.
 *
 * A rehearsal walks the same path in a few minutes with a door that isn't real, and never
 * hands over to the launch:  gh workflow run launch.yml -f rehearsal=+4
 *
 * No dependencies and no install: it runs on the Node a GitHub runner already has.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** The times the doorkeeper keeps, in seconds. */
export const TIMES = Object.freeze({
  /** How long before the door the suite's launch is let go. It refuses above three hours; this leaves ten minutes for a runner to start. */
  release: 170 * 60,
  /** The longest one run holds before handing on. A job is stopped at six hours; this stays well inside. */
  hold: 300 * 60,
  /** How long before the door a run starts holding. Earlier than this, it has nothing to do. */
  horizon: 24 * 60 * 60,
});

/** The same, for a rehearsal: a door a few minutes away, a minute at a time. */
export const REHEARSAL_TIMES = Object.freeze({ release: 60, hold: 60, horizon: 60 * 60 });

/** The workflow this script belongs to. */
export const WORKFLOW = 'launch.yml';

/**
 * @typedef {{ action: 'skip', why: 'open' | 'held' | 'early', say: string }
 *   | { action: 'go', why: 'in-time' | 'late', say: string }
 *   | { action: 'hold', seconds: number, then: 'go' | 'relay', say: string }} Decision
 */

/** A length of time in words: "2 hours 50 minutes", "18 days". @param {number} seconds */
export function span(seconds) {
  const minutes = Math.max(0, Math.round(seconds / 60));
  // From two days up, days say it better, and the minutes no longer matter.
  if (minutes >= 48 * 60) return `${Math.round(minutes / (24 * 60))} days`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const parts = [];
  if (hours > 0) parts.push(`${hours} ${hours === 1 ? 'hour' : 'hours'}`);
  if (rest > 0 || hours === 0) parts.push(`${rest} ${rest === 1 ? 'minute' : 'minutes'}`);
  return parts.join(' ');
}

/**
 * What a run does, from what it knows.
 * @param {object} facts
 * @param {number} facts.now    the time, in milliseconds
 * @param {number} facts.door   the door's time, in milliseconds
 * @param {boolean} facts.live  whether the site already answers at its address
 * @param {boolean} facts.held  whether another run, started before this one, is still going
 * @param {boolean} facts.relay whether this run was started by the run before it, to take the door over
 * @param {{ release: number, hold: number, horizon: number }} [facts.times]
 * @returns {Decision}
 */
export function decide({ now, door, live, held, relay, times = TIMES }) {
  if (live) return { action: 'skip', why: 'open', say: 'The door is open already: the site answers at its address. Nothing to do.' };
  // The run that was handed the door keeps it; anyone else steps aside for whoever came first.
  if (held && !relay) return { action: 'skip', why: 'held', say: 'Another run is already holding the door. Nothing to do.' };
  const wait = (door - now) / 1000;
  if (wait <= 0) return { action: 'go', why: 'late', say: `The door's time passed ${span(-wait)} ago and the site is not live: launching at once.` };
  if (wait <= times.release) return { action: 'go', why: 'in-time', say: `The door opens in ${span(wait)}: handing over to the launch, which builds now and deploys on the minute.` };
  if (wait > times.horizon && !relay) return { action: 'skip', why: 'early', say: `The door opens in ${span(wait)}. A run picks the launch up in the last ${span(times.horizon)} before it. Nothing to do yet.` };
  const until = wait - times.release;
  return until <= times.hold
    ? { action: 'hold', seconds: until, then: 'go', say: `The door opens in ${span(wait)}. Holding for ${span(until)}, then handing over to the launch.` }
    : { action: 'hold', seconds: times.hold, then: 'relay', say: `The door opens in ${span(wait)}. Holding for ${span(times.hold)}, then handing the door to a fresh run.` };
}

/**
 * Whether another run holds the door: one of this workflow's runs that is still going and was
 * started before this one. The run that handed the door over doesn't count: it is on its way out.
 * @param {{ id: number, status: string }[]} runs
 * @param {number} me the id of this run
 * @param {number | null} [before] the id of the run that handed over to this one
 */
export function heldByAnother(runs, me, before = null) {
  return runs.some((run) => run.status !== 'completed' && run.id !== me && run.id !== before && run.id < me);
}

/** The door's time from the text of LAUNCH_AT, in milliseconds. Throws when it is no time. @param {string} text */
export function doorOf(text) {
  const at = text.replace(/\s+/g, '');
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[+-]\d\d:\d\d)$/.test(at) || Number.isNaN(Date.parse(at))) throw new Error(`LAUNCH_AT doesn't hold a time with its offset: "${at}".`);
  return Date.parse(at);
}

/** The site's address from the text of wrangler.jsonc: its custom domain. Throws when there is none. @param {string} text */
export function siteOf(text) {
  const host = /"pattern"\s*:\s*"([a-z0-9.-]+)"/.exec(text)?.[1];
  if (!host) throw new Error('wrangler.jsonc names no custom domain.');
  return `https://${host}`;
}

/**
 * A rehearsal's pretend door, in milliseconds: "+4" is four minutes from now, and a run handed
 * the door is told the same moment as a time. Null when this is no rehearsal. Throws on anything else.
 * @param {string} input @param {number} now
 */
export function rehearsalDoor(input, now) {
  const text = input.trim();
  if (text === '') return null;
  const minutes = /^\+(\d{1,2})$/.exec(text);
  if (minutes) return now + Number(minutes[1]) * 60_000;
  if (/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(text) && !Number.isNaN(Date.parse(text))) return Date.parse(text);
  throw new Error(`A rehearsal is "+4" for a door four minutes away, not "${text}".`);
}

/**
 * Whether the launch is let go. A rehearsal never lets it go, whatever was decided.
 * @param {Decision} decision @param {boolean} rehearsal
 */
export const lets = (decision, rehearsal) => !rehearsal && decision.action === 'go';

/* What follows talks to GitHub and to the clock, and runs only on a runner. */

const sleep = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Says something in the run's log, on its summary page and as a notice on the run. @param {string} words */
function say(words) {
  console.log(`::notice title=Launch::${words}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${words}\n\n`);
}

/**
 * @param {string} path @param {RequestInit} [init]
 * @returns {Promise<Response>}
 */
async function github(path, init = {}) {
  const url = `${process.env.GITHUB_API_URL ?? 'https://api.github.com'}/repos/${process.env.GITHUB_REPOSITORY}${path}`;
  let last = /** @type {unknown} */ (null);
  // The API has its moments: three tries, a little further apart each time.
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...init,
        headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'X-GitHub-Api-Version': '2022-11-28', ...init.headers },
        signal: AbortSignal.timeout(30_000),
      });
      if (response.ok) return response;
      last = new Error(`${init.method ?? 'GET'} ${path}: ${response.status} ${await response.text()}`);
    } catch (error) {
      last = error;
    }
    await sleep(attempt * 5000);
  }
  throw last;
}

/** This workflow's newest runs. @returns {Promise<{ id: number, status: string, event: string }[]>} */
async function runs() {
  const response = await github(`/actions/workflows/${WORKFLOW}/runs?per_page=100`);
  const body = /** @type {{ workflow_runs: { id: number, status: string, event: string }[] }} */ (await response.json());
  return body.workflow_runs.map((run) => ({ id: run.id, status: run.status, event: run.event }));
}

/** Whether the site answers as itself at its address. @param {string} site */
async function isLive(site) {
  try {
    const response = await fetch(`${site}/robots.txt`, { redirect: 'manual', signal: AbortSignal.timeout(20_000) });
    return response.ok && (await response.text()).includes(`Sitemap: ${site}/`);
  } catch {
    // No such address yet: that is what a closed door looks like.
    return false;
  }
}

/** Waits until a moment, saying so now and then, whatever the timers do. @param {number} until milliseconds */
async function holdUntil(until) {
  let told = Date.now();
  while (Date.now() < until) {
    await sleep(Math.min(30_000, until - Date.now()));
    if (Date.now() - told >= 15 * 60_000 && Date.now() < until) {
      told = Date.now();
      console.log(`Still holding the door: ${span((until - Date.now()) / 1000)} to go.`);
    }
  }
}

async function main() {
  const me = Number(process.env.GITHUB_RUN_ID);
  const relayInput = (process.env.RELAY ?? '').trim();
  if (relayInput !== '' && !/^\d+$/.test(relayInput)) throw new Error('"relay" is set by the workflow itself. Leave it empty.');
  const before = relayInput === '' ? null : Number(relayInput);
  const pretend = rehearsalDoor(process.env.REHEARSAL ?? '', Date.now());
  const rehearsal = pretend !== null;
  const door = pretend ?? doorOf(readFileSync('LAUNCH_AT', 'utf8'));
  const times = rehearsal ? REHEARSAL_TIMES : TIMES;
  const site = siteOf(readFileSync('wrangler.jsonc', 'utf8'));
  if (rehearsal) say(`A rehearsal, with a pretend door at ${new Date(door).toISOString()}. Nothing is launched.`);

  /** @param {boolean} go */
  const finish = (go) => {
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `go=${go}\n`);
  };

  const live = await isLive(site);
  const held = heldByAnother(await runs(), me, before);
  let decision = decide({ now: Date.now(), door, live, held, relay: before !== null, times });
  say(decision.say);

  if (decision.action === 'hold') {
    const then = decision.then;
    await holdUntil(Date.now() + decision.seconds * 1000);
    if (then === 'relay') {
      // Hand the door to a fresh run, and stay until it has it: no moment without a holder.
      await github(`/actions/workflows/${WORKFLOW}/dispatches`, {
        method: 'POST',
        body: JSON.stringify({ ref: process.env.GITHUB_REF_NAME ?? 'main', inputs: { relay: String(me), rehearsal: rehearsal ? new Date(door).toISOString() : '' } }),
      });
      for (let tries = 0; tries < 24; tries += 1) {
        await sleep(10_000);
        if ((await runs()).some((run) => run.id > me && run.event === 'workflow_dispatch')) {
          say('The door is handed to a fresh run. This one is done.');
          return finish(false);
        }
      }
      throw new Error("The fresh run that should take the door over hasn't appeared after four minutes.");
    }
    // Held to the moment: decide again, with the clock as it is now.
    decision = decide({ now: Date.now(), door, live: await isLive(site), held: false, relay: true, times });
    say(decision.say);
  }

  if (rehearsal && decision.action === 'go') say('End of the rehearsal: here the real thing hands over to the launch.');
  finish(lets(decision, rehearsal));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.log(`::error title=Launch::${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
