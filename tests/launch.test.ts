// The launch: that the door opens at its time whatever GitHub's scheduler does. The doorkeeper's
// rules are plain functions (tools/launch-gate.mjs), so the whole night can be played out here,
// under every kind of lateness, without a clock and without GitHub.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REHEARSAL_TIMES, TIMES, WORKFLOW, decide, doorOf, heldByAnother, lets, rehearsalDoor, siteOf, span } from '../tools/launch-gate.mjs';
import { random } from './helpers/engines';

const root = join(import.meta.dirname, '..');
const workflow = readFileSync(join(root, '.github', 'workflows', WORKFLOW), 'utf8');
const door = doorOf(readFileSync(join(root, 'LAUNCH_AT'), 'utf8'));

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const at = (hoursBefore: number) => door - hoursBefore * HOUR;
const facts = { door, live: false, held: false, relay: false };

/** Every moment the workflow is scheduled for, in December 2026, in milliseconds. */
function scheduled(): number[] {
  const list = (field: string, low: number, high: number): number[] =>
    field.split(',').flatMap((part) => {
      if (part === '*') return Array.from({ length: high - low + 1 }, (_, index) => low + index);
      const [from, to] = part.split('-').map(Number);
      return Array.from({ length: (to ?? from!) - from! + 1 }, (_, index) => from! + index);
    });
  const times: number[] = [];
  for (const found of workflow.matchAll(/^\s*- cron: '([^']+)'$/gm)) {
    const [minute, hour, day, month, weekday] = found[1]!.split(' ');
    expect(month).toBe('12');
    expect(weekday).toBe('*');
    for (const d of list(day!, 1, 31)) for (const h of list(hour!, 0, 23)) for (const m of list(minute!, 0, 59)) times.push(Date.UTC(2026, 11, d, h, m));
  }
  return times.sort((a, b) => a - b);
}

describe('the doorkeeper', () => {
  it('has nothing to do more than a day before the door, and says so without an error', () => {
    const decision = decide({ ...facts, now: at(18 * 24) });
    expect(decision).toMatchObject({ action: 'skip', why: 'early' });
    expect(decision.say).toMatch(/^The door opens in 18 days\./);
    expect(decide({ ...facts, now: at(24.01) }).action).toBe('skip');
  });

  it('holds inside the last day, five hours at a time, then hands on', () => {
    expect(decide({ ...facts, now: at(24) })).toMatchObject({ action: 'hold', seconds: TIMES.hold, then: 'relay' });
    expect(decide({ ...facts, now: at(8) })).toMatchObject({ action: 'hold', seconds: TIMES.hold, then: 'relay' });
    // Close enough to hold until the launch is let go.
    const last = decide({ ...facts, now: at(7) });
    expect(last).toMatchObject({ action: 'hold', then: 'go' });
    expect(last.action === 'hold' && last.seconds).toBe(7 * 3600 - TIMES.release);
  });

  it('lets the launch go two hours and fifty minutes before the door, and never above the three hours at which the launch refuses', () => {
    expect(TIMES.release).toBe(170 * 60);
    expect(TIMES.release).toBeLessThan(3 * 3600 - 5 * 60);
    expect(decide({ ...facts, now: door - TIMES.release * 1000 })).toMatchObject({ action: 'go', why: 'in-time' });
    expect(decide({ ...facts, now: door - TIMES.release * 1000 - 1000 }).action).toBe('hold');
    expect(decide({ ...facts, now: at(0.5) })).toMatchObject({ action: 'go', why: 'in-time' });
  });

  it('launches at once after the door, unless the site is live', () => {
    expect(decide({ ...facts, now: door })).toMatchObject({ action: 'go', why: 'late' });
    expect(decide({ ...facts, now: at(-6) })).toMatchObject({ action: 'go', why: 'late' });
    expect(decide({ ...facts, now: at(-6), live: true })).toMatchObject({ action: 'skip', why: 'open' });
    // A year on, should the file still be there.
    expect(decide({ ...facts, now: at(-365 * 24), live: true })).toMatchObject({ action: 'skip', why: 'open' });
  });

  it('steps aside for the run that holds the door, and keeps the door when it was handed it', () => {
    for (const hours of [20, 5, 1, -1]) expect(decide({ ...facts, now: at(hours), held: true }), `${hours}`).toMatchObject({ action: 'skip', why: 'held' });
    expect(decide({ ...facts, now: at(20), held: true, relay: true }).action).toBe('hold');
    expect(decide({ ...facts, now: at(1), held: true, relay: true }).action).toBe('go');
    // An open door comes before everything.
    expect(decide({ ...facts, now: at(1), live: true, relay: true }).action).toBe('skip');
  });

  it('stays inside what a job is allowed', () => {
    const job = Number(/timeout-minutes: (\d+)/.exec(workflow)![1]);
    // GitHub stops a job at six hours.
    expect(job).toBeLessThan(360);
    expect(TIMES.hold / 60).toBeLessThanOrEqual(job - 20);
    expect(TIMES.horizon).toBeGreaterThan(TIMES.hold);
  });

  it('knows which other run holds the door', () => {
    const runs = [
      { id: 10, status: 'completed' },
      { id: 20, status: 'in_progress' },
      { id: 30, status: 'queued' },
      { id: 40, status: 'in_progress' },
    ];
    expect(heldByAnother(runs, 40)).toBe(true);
    // The first of several that start together goes on; the others step aside.
    expect(heldByAnother(runs, 20)).toBe(false);
    expect(heldByAnother(runs, 30)).toBe(true);
    // The run that handed over is on its way out.
    expect(heldByAnother([{ id: 20, status: 'in_progress' }], 40, 20)).toBe(false);
    expect(heldByAnother([], 40)).toBe(false);
  });

  it('reads the door and the address from the files the launch itself uses', () => {
    expect(new Date(door).toISOString()).toBe('2026-12-16T23:00:00.000Z');
    expect(siteOf(readFileSync(join(root, 'wrangler.jsonc'), 'utf8'))).toBe('https://time.eurth.org');
    for (const bad of ['', 'tomorrow', '2026-12-17', '2026-12-17T00:00:00']) expect(() => doorOf(bad), bad).toThrow();
    expect(() => siteOf('{}')).toThrow();
  });

  it('says how long in words', () => {
    expect(span(170 * 60)).toBe('2 hours 50 minutes');
    expect(span(3600)).toBe('1 hour');
    expect(span(61)).toBe('1 minute');
    expect(span(0)).toBe('0 minutes');
    expect(span(47 * 3600)).toBe('47 hours');
    expect(span(18 * 24 * 3600 + 700)).toBe('18 days');
  });
});

describe('a rehearsal', () => {
  it('walks the same path in minutes, and never lets the launch go', () => {
    const now = Date.UTC(2026, 10, 28, 12);
    const pretend = rehearsalDoor('+4', now)!;
    expect(pretend).toBe(now + 4 * MINUTE);
    expect(rehearsalDoor(new Date(pretend).toISOString(), now + MINUTE)).toBe(pretend);
    expect(rehearsalDoor('', now)).toBeNull();
    for (const bad of ['4', '+400', 'yes', '2026-12-17T00:00:00+01:00', '+4; rm']) expect(() => rehearsalDoor(bad, now), bad).toThrow();
    const first = decide({ now, door: pretend, live: false, held: false, relay: false, times: REHEARSAL_TIMES });
    expect(first).toMatchObject({ action: 'hold', seconds: 60, then: 'relay' });
    const go = decide({ now: pretend - 30_000, door: pretend, live: false, held: false, relay: true, times: REHEARSAL_TIMES });
    expect(go.action).toBe('go');
    expect(lets(go, true)).toBe(false);
    expect(lets(go, false)).toBe(true);
    expect(lets(first, false)).toBe(false);
  });
});

describe('the workflow', () => {
  it('asks the doorkeeper first, and hands over to the suite’s launch only on its word', () => {
    expect(workflow).toContain('run: node tools/launch-gate.mjs');
    expect(workflow).toMatch(/launch:\n\s+needs: door\n\s+if: needs\.door\.outputs\.go == 'true'\n\s+uses: eurth-org\/eurth-style\/\.github\/workflows\/tool-launch\.yml@v1\n\s+secrets: inherit/);
    expect(workflow).toContain('workflow_dispatch:');
    // What a visitor types never reaches a command line: it arrives as a value, and is checked.
    expect(workflow).not.toMatch(/run:.*\$\{\{/);
    // It may start the run that takes the door over, and nothing more.
    expect(workflow).toMatch(/permissions:\n\s+contents: read\n\njobs:/);
    expect(workflow.match(/actions: write/g)).toHaveLength(1);
  });

  it('is scheduled every half hour, from a day and a half before the door to half a day after', () => {
    const times = scheduled();
    expect(new Date(times[0]!).toISOString()).toBe('2026-12-15T12:07:00.000Z');
    expect(new Date(times.at(-1)!).toISOString()).toBe('2026-12-17T11:37:00.000Z');
    for (let i = 1; i < times.length; i += 1) expect(times[i]! - times[i - 1]!).toBe(30 * MINUTE);
    // Never on the hour, when GitHub is busiest.
    for (const time of times) expect(new Date(time).getUTCMinutes() % 30).toBe(7);
  });
});

/**
 * The night, played out: every run GitHub starts, in the order it starts them, each deciding by
 * the doorkeeper's rules. Gives when the site went live and what every run did.
 */
function night(starts: number[]) {
  interface Run {
    id: number;
    start: number;
    end: number;
    before: number | null;
  }
  const queue: Run[] = starts.map((start, index) => ({ id: start + index / 1000, start, end: Infinity, before: null })).sort((a, b) => a.id - b.id);
  const done: Run[] = [];
  const did: string[] = [];
  let opened: number | null = null;
  let refused = false;
  let links = 0;

  /** The suite's launch: a runner starts, it builds and tests, waits for the door and deploys. */
  const launch = (run: Run, from: number) => {
    const begins = from + MINUTE;
    // The suite's own rule: started more than three hours before the door, it refuses.
    if (door - begins > 3 * HOUR) refused = true;
    const deployed = Math.max(door, begins + 5 * MINUTE);
    if (opened === null || deployed < opened) opened = deployed;
    run.end = deployed + MINUTE;
  };

  while (queue.length > 0) {
    const run = queue.shift()!;
    const now = run.start;
    const held = done.some((other) => other.id < run.id && other.id !== run.before && other.end > now);
    const decision = decide({ now, door, live: opened !== null && now >= opened, held, relay: run.before !== null });
    did.push(decision.action === 'hold' ? `hold-${decision.then}` : `${decision.action}-${decision.why}`);
    if (decision.action === 'skip') run.end = now + 20_000;
    else if (decision.action === 'go') launch(run, now);
    else if (decision.then === 'go') launch(run, now + decision.seconds * 1000);
    else {
      const handed = now + decision.seconds * 1000 + 20_000;
      run.end = handed + 20_000;
      links += 1;
      queue.push({ id: handed, start: handed, end: Infinity, before: run.id });
      queue.sort((a, b) => a.id - b.id);
    }
    done.push(run);
  }
  return { opened, refused, links, did, launches: did.filter((what) => what.startsWith('go-') || what === 'hold-go').length };
}

describe('the night of the launch, played out', () => {
  const crons = scheduled();

  it('opens the door on the minute when every run starts when it is scheduled', () => {
    const result = night(crons);
    expect(result.opened).toBe(door);
    expect(result.refused).toBe(false);
    expect(result.launches).toBe(1);
    // Before the last day: nothing to do. After the door: it is open.
    expect(result.did[0]).toBe('skip-early');
    expect(result.did.at(-1)).toBe('skip-open');
    expect(result.did).not.toContain('go-late');
  });

  it('opens it on the minute when every run starts late by the same amount, up to a day', () => {
    for (let late = 0; late <= 24 * 60; late += 10) {
      const result = night(crons.map((time) => time + late * MINUTE));
      expect(result.opened, `${late} minutes late`).toBe(door);
      expect(result.refused, `${late} minutes late`).toBe(false);
      expect(result.launches, `${late} minutes late`).toBe(1);
    }
  });

  it('opens it on the minute when GitHub starts nothing until the small hours, as it did every night in November', () => {
    // Runs scheduled during a day all start together, at some moment between 03:00 and 07:00 UTC the next morning.
    for (const hour of [3, 4.7, 5.4, 6.9]) {
      const starts = crons.map((time) => {
        const midnight = Math.floor(time / (24 * HOUR)) * 24 * HOUR;
        const release = midnight + hour * HOUR;
        return time <= release ? release : release + 24 * HOUR;
      });
      const result = night(starts);
      expect(result.opened, `released at ${hour}`).toBe(door);
      expect(result.refused).toBe(false);
      expect(result.launches).toBe(1);
      // Held through the day by a chain of runs, each handing on to the next.
      expect(result.links).toBeGreaterThanOrEqual(2);
      expect(result.links).toBeLessThanOrEqual(5);
    }
  });

  it('opens it on the minute when every run is late by a different amount, and some never start', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const roll = random(seed);
      const starts = crons.filter(() => roll() > 0.4).map((time) => time + Math.floor(roll() * 8 * 60) * MINUTE);
      const result = night(starts);
      expect(result.opened, `seed ${seed}`).toBe(door);
      expect(result.refused, `seed ${seed}`).toBe(false);
      expect(result.launches, `seed ${seed}`).toBe(1);
    }
  });

  it('opens it on the minute from one press of the button, any time in the last day', () => {
    for (let before = 24 * 60; before >= 10; before -= 7) {
      const result = night([door - before * MINUTE]);
      expect(result.opened, `${before} minutes before`).toBe(door);
      expect(result.refused, `${before} minutes before`).toBe(false);
      expect(result.launches).toBe(1);
    }
    // Pressed too early, it does nothing, and nothing is spoiled.
    expect(night([at(30)]).opened).toBeNull();
  });

  it('still opens the door, at once, when everything comes after it', () => {
    const result = night(crons.map((time) => time + 40 * HOUR).filter((time) => time < door + 20 * HOUR));
    expect(result.opened).toBeGreaterThan(door);
    expect(result.opened! - door).toBeLessThan(6 * HOUR);
    expect(result.launches).toBe(1);
    expect(result.did.filter((what) => what === 'go-late')).toHaveLength(1);
  });

  it('never lets a second run launch beside the first, however many start at once', () => {
    const result = night([...Array.from({ length: 12 }, () => at(10)), ...Array.from({ length: 12 }, () => at(2)), ...Array.from({ length: 6 }, () => at(0.2))]);
    expect(result.opened).toBe(door);
    expect(result.launches).toBe(1);
    expect(result.did.filter((what) => what === 'skip-held')).toHaveLength(29);
  });
});
