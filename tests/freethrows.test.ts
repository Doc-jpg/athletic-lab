import { describe, it, expect } from 'vitest';
import 'fake-indexeddb/auto';
import { ftStats, ftFeedback, ftTrend, ftMissedRun, ftParentLine, ftFocus, ftTarget, ftEntries, ftCannot, FT_FOCUS, FT_HOW, FT_WHY } from '../src/engine/freethrows';
import { BADGES } from '../src/engine/achievements';
import { addDays, type HabitLog, type Day } from '../src/engine/types';
import { AthleticLabDB, saveFreeThrows, seedLibrary, createAthlete } from '../src/db/db';
import { buildBackup, readBackup, restoreBackup } from '../src/io/backup';

const DAY: Day = '2026-12-13';
const ft = (ago: number, made: number, shots = 50): HabitLog => ({ id: 'f' + ago, day: addDays(DAY, -ago), habit: 'freethrows', done: true, made, shots, ts: '' });
const cannot = (ago: number): HabitLog => ({ id: 'c' + ago, day: addDays(DAY, -ago), habit: 'freethrows', done: false, cannot: true, ts: '' });
const say = (h: HabitLog[]) => ftFeedback(ftStats(h, DAY)).join(' ');

describe('free throws every day (v0.16.0, 2026-12-13)', () => {
  it('the number is 50 unless a parent changes it, and 0 turns the job off', () => {
    expect(ftTarget({})).toBe(50);
    expect(ftTarget({ freeThrows: 100 })).toBe(100);
    expect(ftTarget({ freeThrows: 0 })).toBe(0);
  });

  it('only a real entry counts: a "cannot" day, a cleared day and the old "shots" habit are not entries', () => {
    const h: HabitLog[] = [ft(0, 30), cannot(1), { id: 'x', day: addDays(DAY, -2), habit: 'freethrows', done: false, ts: '' }, { id: 's', day: addDays(DAY, -3), habit: 'shots', done: true, ts: '' }];
    expect(ftEntries(h)).toEqual([{ day: DAY, made: 30, shots: 50 }]);
    expect(ftCannot(h, addDays(DAY, -1))).toBe(true);
    expect(ftCannot(h, addDays(DAY, -2))).toBe(false);
  });

  it('the first day: a starting number and a number to beat', () => {
    expect(say([ft(0, 24)])).toBe('That is your starting number. Now you have a number to beat.');
  });

  it('a best day names the old best; a tie says so', () => {
    expect(say([ft(2, 30), ft(1, 28), ft(0, 33)])).toMatch(/^That is your best so far\. Your old best was 30 of 50\./);
    expect(say([ft(2, 30), ft(1, 28), ft(0, 30)])).toMatch(/^That ties your best\./);
  });

  it('more than last time, the same as last time', () => {
    expect(say([ft(2, 36), ft(1, 28), ft(0, 31)])).toMatch(/^That is 3 more than last time\./);
    expect(say([ft(2, 36), ft(1, 28), ft(0, 28)])).toMatch(/^The same as last time\. Shooting them every day is what moves the number\./);
  });

  it('a lower day is said plainly and without scolding', () => {
    const t = say([ft(1, 32), ft(0, 27)]);
    expect(t).toMatch(/^That is 5 fewer than last time\. Every shooter has days like that, and one day does not mean anything\. You shot all 50, and that is the part that makes you better\./);
    for (const bad of ['bad', 'worse', 'lazy', 'should', 'disappoint', 'only']) expect(t.toLowerCase()).not.toContain(bad);
  });

  it('every one in: "You did not miss one."', () => {
    expect(say([ft(1, 40), ft(0, 50)])).toMatch(/^You did not miss one\./);
  });

  it('days in a row: counted, and a "cannot" day or a sick or hurt day does not break it', () => {
    expect(say([ft(2, 20), ft(1, 20), ft(0, 20)])).toMatch(/3 days in a row\./);
    expect(ftStats([ft(3, 20), cannot(2), ft(1, 20), ft(0, 20)], DAY).streak).toBe(3);
    expect(ftStats([ft(3, 20), ft(1, 20), ft(0, 20)], DAY).streak).toBe(2);
    expect(ftStats([ft(3, 20), ft(1, 20), ft(0, 20)], DAY, [{ day: addDays(DAY, -2), color: 'red' }]).streak).toBe(3);
    // Before today's number is in, the run still shows through yesterday.
    expect(ftStats([ft(2, 20), ft(1, 20)], DAY).streak).toBe(2);
  });

  it('a milestone is said on the day he crosses it, and only that day', () => {
    const nine = Array.from({ length: 9 }, (_, i) => ft(i + 1, 25));
    expect(say([...nine, ft(0, 25)])).toMatch(/You have now shot 500 free throws since you started\./);
    expect(say([...nine, ft(10, 25), ft(0, 25)])).not.toMatch(/You have now shot/);
  });

  it('a different number of shots is compared by how many out of every 100, not by the raw count', () => {
    // 20 of 25 (80 out of 100) is better than 30 of 50 (60 out of 100).
    expect(say([ft(1, 30, 50), ft(0, 20, 25)])).toMatch(/^That is your best so far\./);
    expect(say([ft(2, 45, 50), ft(1, 30, 50), ft(0, 52, 100)])).toMatch(/^That is lower than last time \(30 of 50\)\./);
  });

  it('first three days against last three: shown only with six days, and only when it went up', () => {
    const up = [ft(5, 20), ft(4, 22), ft(3, 24), ft(2, 28), ft(1, 30), ft(0, 32)];
    expect(ftTrend(up, DAY)).toBe('Your first three days: 44 out of every 100 went in. Your last three days: 60 out of every 100. That is what practice does.');
    expect(ftTrend(up.slice(1), DAY)).toBeUndefined();
    expect(ftTrend([...up].map((h, i) => ({ ...h, made: 30 - i })), DAY)).toBeUndefined();
  });

  it('two days in a row with nothing put in is a run of 2; nothing counts before his first entry; excused days are skipped', () => {
    expect(ftMissedRun([], DAY).run).toBe(0);
    expect(ftMissedRun([ft(0, 20)], DAY).run).toBe(0);
    expect(ftMissedRun([ft(3, 20)], DAY)).toEqual({ run: 2, days: [addDays(DAY, -2), addDays(DAY, -1)] });
    expect(ftMissedRun([ft(3, 20), ft(1, 20)], DAY).run).toBe(0);
    expect(ftMissedRun([ft(3, 20), cannot(2)], DAY).run).toBe(1);
    expect(ftMissedRun([ft(3, 20)], DAY, [{ day: addDays(DAY, -1), color: 'red' }, { day: addDays(DAY, -2), color: 'red' }]).run).toBe(0);
  });

  it("Dad's page says each day in plain words", () => {
    const h = [ft(4, 31), cannot(3), ft(1, 35)];
    const line = (ago: number, red = false) => ftParentLine(h, addDays(DAY, -ago), DAY, red ? [{ day: addDays(DAY, -ago), color: 'red' }] : []);
    expect(line(5)).toBeUndefined();
    expect(line(4)).toEqual({ text: 'free throws: 31 of 50 went in', missed: false });
    expect(line(3)!.text).toMatch(/said he could not shoot/);
    expect(line(2)).toEqual({ text: 'free throws: NOT shot', missed: true });
    expect(line(2, true)!.missed).toBe(false);
    expect(line(0)).toEqual({ text: 'free throws: not shot yet today', missed: false });
    expect(ftParentLine([], DAY, DAY)).toBeUndefined();
  });

  it('one thing to think about each day: a different one from yesterday, and every one comes up', () => {
    const seen = new Set<string>();
    for (let i = 0; i < FT_FOCUS.length; i++) {
      const today = ftFocus(addDays(DAY, i));
      expect(today).not.toBe(ftFocus(addDays(DAY, i + 1)));
      seen.add(today);
    }
    expect(seen.size).toBe(FT_FOCUS.length);
  });

  it('written for a literal reader: no "to do", no idioms from the list, Coach wins, and nothing about anyone else', () => {
    const all = [FT_WHY, ...FT_FOCUS, ...FT_HOW.map((h) => h.title + ' ' + h.text)].join(' ');
    for (const bad of ['nail it', 'lock in', 'muscle memory', 'money', 'clutch', 'like a pro', 'grind', 'session', '—']) expect(all).not.toContain(bad);
    expect(all).toMatch(/Do it Coach's way/);
    // 2026-12-13, from Deren: the driveway line is the crack, nothing is painted; Coach's word at the line is "routine".
    expect(all).toMatch(/the free throw line is the crack that goes straight across the driveway/);
    expect(all).not.toMatch(/marked|ask Dad to mark/);
    expect(all).toMatch(/Coach says "routine" when you walk up to the line/);
    expect(all).toMatch(/Shoot in twos|two at a time|Two shots/);
  });

  it('badges: first day, seven days, 500 shots, and 7 or 8 out of every 10 only on a day of 25 shots or more', () => {
    const state = (habits: HabitLog[]) => ({ sessions: [], checkIns: [], journal: [], habits, day: DAY });
    const has = (key: string, habits: HabitLog[]) => BADGES.find((b) => b.key === key)!.test(state(habits));
    expect(has('ft-first', [ft(0, 10)])).toBe(true);
    expect(has('ft-first', [cannot(0)])).toBe(false);
    expect(has('ft-7days', Array.from({ length: 7 }, (_, i) => ft(i, 20)))).toBe(true);
    expect(has('ft-500', Array.from({ length: 10 }, (_, i) => ft(i, 20)))).toBe(true);
    expect(has('ft-500', Array.from({ length: 9 }, (_, i) => ft(i, 20)))).toBe(false);
    expect(has('ft-70', [ft(0, 35)])).toBe(true);
    expect(has('ft-80', [ft(0, 39)])).toBe(false);
    expect(has('ft-80', [ft(0, 40)])).toBe(true);
    expect(has('ft-80', [ft(0, 5, 5)])).toBe(false);
    // Free throws do not count as a "healthy habit" for the Habit builder badge.
    expect(has('habits-10', Array.from({ length: 12 }, (_, i) => ft(i, 20)))).toBe(false);
  });
});

describe('free throws: storage', () => {
  let n = 0;
  const fresh = () => new AthleticLabDB('ft-' + Date.now() + '-' + n++);

  it('one record a day: a number, a changed number, "cannot", and cleared', async () => {
    const db = fresh();
    await saveFreeThrows(DAY, { made: 31, shots: 50 }, db);
    await saveFreeThrows(DAY, { made: 33, shots: 50 }, db);
    let rows = await db.habits.toArray();
    expect(rows.length).toBe(1);
    expect(rows[0]).toMatchObject({ habit: 'freethrows', day: DAY, done: true, made: 33, shots: 50 });
    await saveFreeThrows(DAY, 'cannot', db);
    rows = await db.habits.toArray();
    expect(rows.length).toBe(1);
    expect(rows[0]).toMatchObject({ done: false, cannot: true });
    expect(rows[0].made).toBeUndefined();
    expect(ftCannot(rows, DAY)).toBe(true);
    await saveFreeThrows(DAY, null, db);
    rows = await db.habits.toArray();
    expect(rows.length).toBe(1);
    expect(ftCannot(rows, DAY)).toBe(false);
    expect(ftEntries(rows)).toEqual([]);
  });

  it('a number above the shots or below zero is held inside 0 to the shots', async () => {
    const db = fresh();
    await saveFreeThrows(DAY, { made: 77, shots: 50 }, db);
    expect((await db.habits.toArray())[0]).toMatchObject({ made: 50, shots: 50 });
    await saveFreeThrows(DAY, { made: -3, shots: 50 }, db);
    expect((await db.habits.toArray())[0]).toMatchObject({ made: 0, shots: 50 });
  });

  it('the numbers come back from a backup', async () => {
    const a = fresh();
    await seedLibrary(a);
    await createAthlete({ firstName: 'Eli', birthYear: 2014, sports: ['basketball'] }, a);
    await saveFreeThrows(DAY, { made: 34, shots: 50 }, a);
    await saveFreeThrows(addDays(DAY, -1), 'cannot', a);
    const file = await buildBackup('0.16.0', 'full', a);
    const b = fresh();
    await restoreBackup(await readBackup(file.bytes), 'replace', b);
    const rows = await b.habits.toArray();
    expect(ftEntries(rows)).toEqual([{ day: DAY, made: 34, shots: 50 }]);
    expect(ftCannot(rows, addDays(DAY, -1))).toBe(true);
  });
});
