import { describe, it, expect } from 'vitest';
import { assessReadiness, pitchRestDays, logLoad, nextStrengthIn, isHugeDay } from '../src/engine/readiness';
import type { SportsLog, Session, CheckIn } from '../src/engine/types';
import { addDays } from '../src/engine/types';

const DAY = '2026-11-02';
const log = (p: Partial<SportsLog>): SportsLog => ({ id: 'l' + Math.random(), day: DAY, ts: DAY + 'T17:00:00Z', sport: 'baseball', duration: 'medium', intensity: 'medium', by: 'athlete', ...p });
const fine: Pick<CheckIn, 'energy' | 'sleep' | 'soreness' | 'pain' | 'sick' | 'dizzy'> = { energy: 4, sleep: 4, soreness: 'none', pain: false, sick: false, dizzy: false };
const settings = { strengthDaysPerWeek: 3 as const };
const strengthDone = (day: string, templateId = 'strength-a'): Session => ({ id: 's' + day, day, templateId, templateName: 'Strength A', kind: 'strength', status: 'done', why: [], items: [], by: 'athlete', createdAt: day + 'T18:00:00Z', updatedAt: day + 'T18:00:00Z' });

describe('readiness engine', () => {
  it('a fresh day is a strength day', () => {
    const r = assessReadiness({ day: DAY, checkIn: fine, logs: [], sessions: [], settings, planned: { kind: 'strength', templateId: 'strength-a', name: 'Strength A' } });
    expect(r.color).toBe('green');
    expect(r.strengthDue).toBe(true);
    expect(r.offer).toMatchObject({ templateId: 'strength-a', reduced: false });
    expect(r.headline).toBe('Today is a strength day');
    expect(r.blocked).toEqual([]);
    expect(r.reasons.length).toBeGreaterThan(0);
  });

  it('acceptance 3: hard basketball with lots of running takes out jumps and sprints, keeps leg strength, and is still the real strength workout', () => {
    const r = assessReadiness({ day: DAY, checkIn: fine, logs: [log({ sport: 'basketball', duration: 'long', intensity: 'hard', heavyRunning: true })], sessions: [], settings, planned: { kind: 'strength', templateId: 'strength-a', name: 'Strength A' } });
    expect(r.blocked).toEqual(expect.arrayContaining(['jump', 'sprint']));
    expect(r.blocked).not.toContain('legs');
    expect(r.color).toBe('green');
    expect(r.offer).toMatchObject({ templateId: 'strength-a', reduced: false });
    expect(r.headline).toBe('Hard day, and still a real workout');
  });

  it('acceptance 3b: "lots of running or jumping" on any sport takes out jumps and sprints only', () => {
    const r = assessReadiness({ day: DAY, checkIn: fine, logs: [log({ sport: 'pe', duration: 'medium', intensity: 'easy', heavyRunning: true })], sessions: [], settings, planned: { kind: 'strength', templateId: 'strength-a', name: 'Strength A' } });
    expect(r.blocked.sort()).toEqual(['jump', 'sprint']);
    expect(r.blockedWhy.join(' ')).toMatch(/Strength moves are still in/);
    expect(r.offer).toMatchObject({ templateId: 'strength-a', reduced: false });
  });

  it('2026-11-08: a driveway shoot-around is "messing around" and scores nothing, so it is a normal lifting day', () => {
    for (const duration of ['short', 'medium'] as const) {
      const l = log({ sport: 'basketball', duration, intensity: 'messing' });
      expect(logLoad(l)).toBe(0);
    }
    expect(logLoad(log({ sport: 'basketball', duration: 'long', intensity: 'messing' }))).toBe(1);
    const r = assessReadiness({ day: DAY, checkIn: fine, logs: [log({ sport: 'basketball', duration: 'long', intensity: 'messing' })], sessions: [], settings, planned: { kind: 'strength', templateId: 'strength-a', name: 'Strength A' } });
    expect(r.color).toBe('green');
    expect(r.offer?.templateId).toBe('strength-a');
    expect(r.blocked).toEqual([]);
    expect(r.reasons.join(' ')).toMatch(/Messing around .* not a workout/);
  });

  it('2026-12-01: hard sport days in a row no longer change the workout. Every one of them is still the real strength workout', () => {
    const plan = { kind: 'strength' as const, templateId: 'strength-a', name: 'Strength A' };
    const hard = (ago: number) => log({ day: addDays(DAY, -ago), sport: 'basketball', duration: 'long', intensity: 'hard' });
    const hourReal = assessReadiness({ day: DAY, checkIn: fine, logs: [log({ sport: 'baseball', duration: 'medium', intensity: 'medium' })], sessions: [], settings, planned: plan });
    expect(hourReal.hardStreak).toBe(0);
    expect(hourReal.reasons.join(' ')).toMatch(/not a hard sport day/);
    for (const n of [1, 2, 3, 5]) {
      const r = assessReadiness({ day: DAY, checkIn: fine, logs: Array.from({ length: n }, (_, i) => hard(i)), sessions: [], settings, planned: plan });
      expect(r.hardStreak).toBe(n);
      expect(r.color, String(n)).toBe('green');
      expect(r.offer, String(n)).toMatchObject({ templateId: 'strength-a', reduced: false });
      expect(r.blocked).toEqual(expect.arrayContaining(['jump', 'sprint']));
      expect(r.blocked).not.toContain('legs');
      expect(r.reasons.join(' ')).toMatch(/One hard day does not change your workout/);
    }
  });

  it('2026-12-01: only a huge sport day takes the place of a strength workout', () => {
    const plan = { kind: 'strength' as const, templateId: 'strength-a', name: 'Strength A' };
    const go = (logs: SportsLog[]) => assessReadiness({ day: DAY, checkIn: fine, logs, sessions: [], settings, planned: plan });
    // One long all-out game is not huge.
    const one = go([log({ sport: 'basketball', duration: 'long', intensity: 'hard' })]);
    expect(one.hugeDay).toBe(false);
    expect(one.offer.templateId).toBe('strength-a');
    // A game and an easy practice is not huge.
    expect(go([log({ sport: 'basketball', duration: 'long', intensity: 'hard' }), log({ sport: 'baseball', duration: 'medium', intensity: 'easy' })]).offer.templateId).toBe('strength-a');
    // Two hard hours (a game and a hard practice) is huge.
    const two = go([log({ sport: 'basketball', duration: 'medium', intensity: 'hard' }), log({ sport: 'baseball', duration: 'medium', intensity: 'hard' })]);
    expect(two.hugeDay).toBe(true);
    expect(two.color).toBe('yellow');
    expect(two.offer.templateId).toBe('light');
    expect(two.headline).toBe('A short gentle workout today');
    expect(two.reasons.join(' ')).toMatch(/only kind of sport day that takes the place of a strength workout/);
    // The "tournament, or two games or more" chip is huge whatever else he picked.
    const chip = go([log({ tournament: true, duration: 'medium', intensity: 'medium' })]);
    expect(chip.hugeDay).toBe(true);
    expect(chip.offer.templateId).toBe('light');
    expect(isHugeDay([log({ duration: 'long', intensity: 'medium' }), log({ duration: 'long', intensity: 'medium' })], DAY)).toBe(true);
    // The strength workout waits: the next day it is due again.
    const next = assessReadiness({ day: addDays(DAY, 1), checkIn: fine, logs: [log({ tournament: true })], sessions: [], settings, planned: plan });
    expect(next.strengthDue).toBe(true);
    expect(next.offer).toMatchObject({ templateId: 'strength-a', reduced: false });
    expect(next.blocked).toContain('legs');
  });

  it('2026-12-01: low energy, short sleep and a little sore do not change a strength day', () => {
    const plan = { kind: 'strength' as const, templateId: 'strength-b', name: 'Strength B' };
    const hard = log({ sport: 'basketball', duration: 'long', intensity: 'hard' });
    for (const c of [{ energy: 2 as const }, { sleep: 1 as const }, { soreness: 'some' as const }, { energy: 2 as const, sleep: 2 as const, soreness: 'some' as const }]) {
      for (const logs of [[], [hard]]) {
        const r = assessReadiness({ day: DAY, checkIn: { ...fine, ...c }, logs, sessions: [], settings, planned: plan });
        expect(r.color, JSON.stringify(c)).toBe('green');
        expect(r.offer, JSON.stringify(c)).toMatchObject({ templateId: 'strength-b', reduced: false });
        expect(r.alerts).toEqual([]);
      }
    }
    const said = assessReadiness({ day: DAY, checkIn: { ...fine, energy: 2, sleep: 2, soreness: 'some' }, logs: [], sessions: [], settings, planned: plan }).reasons.join(' ');
    expect(said).toMatch(/Low energy does not change your workout/);
    expect(said).toMatch(/You still do the workout/);
    expect(said).toMatch(/A little sore is normal/);
  });

  it('2026-12-01: "no energy" or "very sore" on a strength day is still strength, each move once, and a parent is told', () => {
    const plan = { kind: 'strength' as const, templateId: 'strength-a', name: 'Strength A' };
    for (const c of [{ energy: 1 as const }, { soreness: 'alot' as const }]) {
      const r = assessReadiness({ day: DAY, checkIn: { ...fine, ...c }, logs: [], sessions: [], settings, planned: plan });
      expect(r.color).toBe('yellow');
      expect(r.offer).toMatchObject({ templateId: 'strength-a', kind: 'strength', reduced: true });
      expect(r.headline).toBe('A shorter strength workout today');
      expect(r.alerts.length).toBe(1);
      expect(r.alerts[0]).toMatch(/on a strength day/);
    }
    // On the day between it is the stretch, as before.
    const between = assessReadiness({ day: DAY, checkIn: { ...fine, energy: 1 }, logs: [], sessions: [strengthDone(addDays(DAY, -1))], settings, planned: plan });
    expect(between.color).toBe('orange');
    expect(between.offer.kind).toBe('recovery');
    expect(between.alerts).toEqual([]);
  });

  it('the day between strength workouts after hard basketball is Core and ankles, never the Short gentle workout', () => {
    const plan = { kind: 'strength' as const, templateId: 'strength-b', name: 'Strength B' };
    const hard = (ago: number) => log({ day: addDays(DAY, -ago), sport: 'basketball', duration: 'long', intensity: 'hard' });
    const r = assessReadiness({ day: DAY, checkIn: { ...fine, soreness: 'some' }, logs: [hard(0), hard(1), hard(2)], sessions: [strengthDone(addDays(DAY, -1))], settings, planned: plan });
    expect(r.strengthDue).toBe(false);
    expect(r.color).toBe('green');
    expect(r.offer).toMatchObject({ templateId: 'core', reduced: false });
    expect(r.headline).toBe('Core and ankles today');
    expect(r.reasons.join(' ')).toMatch(/next strength day is tomorrow/);
    expect(r.reasons.join(' ')).toMatch(/Core and ankles instead of Quick feet/);
    // A huge day on a day between is the one time it is the Short gentle workout.
    const huge = assessReadiness({ day: DAY, checkIn: fine, logs: [log({ tournament: true })], sessions: [strengthDone(addDays(DAY, -1))], settings, planned: plan });
    expect(huge.offer.templateId).toBe('light');
  });

  it('two activities in one day: messing around adds nothing, and two normal hours is one hard day, still strength', () => {
    const plan = { kind: 'strength' as const, templateId: 'strength-a', name: 'Strength A' };
    const mixed = assessReadiness({ day: DAY, checkIn: fine, logs: [log({ sport: 'basketball', duration: 'medium', intensity: 'messing' }), log({ sport: 'baseball', duration: 'medium', intensity: 'medium' })], sessions: [], settings, planned: plan });
    expect(mixed.hardStreak).toBe(0);
    expect(mixed.offer?.templateId).toBe('strength-a');
    const two = assessReadiness({ day: DAY, checkIn: fine, logs: [log({ sport: 'pe', duration: 'medium', intensity: 'medium' }), log({ sport: 'baseball', duration: 'medium', intensity: 'medium' })], sessions: [], settings, planned: plan });
    expect(two.hardStreak).toBe(1);
    expect(two.hugeDay).toBe(false);
    expect(two.color).toBe('green');
    expect(two.offer).toMatchObject({ templateId: 'strength-a', reduced: false });
  });

  it('old logs without the new effort level still score as before', () => {
    const l = { ...log({ duration: 'medium' }), intensity: 'medium' as const };
    expect(logLoad(l)).toBe(4);
  });

  it('acceptance 4: heavy throwing suppresses demanding arm work today and tomorrow', () => {
    const today = assessReadiness({ day: DAY, checkIn: fine, logs: [log({ heavyThrowing: true, duration: 'short', intensity: 'easy' })], sessions: [], settings });
    expect(today.blocked).toEqual(expect.arrayContaining(['arm', 'shoulder']));
    const tomorrow = assessReadiness({ day: addDays(DAY, 1), checkIn: fine, logs: [log({ heavyThrowing: true })], sessions: [], settings });
    expect(tomorrow.blocked).toEqual(expect.arrayContaining(['arm', 'shoulder']));
    const dayAfter = assessReadiness({ day: addDays(DAY, 2), checkIn: fine, logs: [log({ heavyThrowing: true })], sessions: [], settings });
    expect(dayAfter.blocked).not.toContain('arm');
  });

  it('pitch counts extend the arm rest by the Pitch Smart table', () => {
    expect(pitchRestDays(20)).toBe(0);
    expect(pitchRestDays(35)).toBe(1);
    expect(pitchRestDays(50)).toBe(2);
    expect(pitchRestDays(65)).toBe(3);
    expect(pitchRestDays(66)).toBe(4);
    const r = assessReadiness({ day: addDays(DAY, 3), checkIn: fine, logs: [log({ pitched: true, pitchCount: 60 })], sessions: [], settings });
    expect(r.blocked).toContain('arm');
    const r2 = assessReadiness({ day: addDays(DAY, 4), checkIn: fine, logs: [log({ pitched: true, pitchCount: 60 })], sessions: [], settings });
    expect(r2.blocked).not.toContain('arm');
  });

  it('acceptance 5: a tournament day is the Short gentle workout with the legs left alone, and the parent is told', () => {
    const r = assessReadiness({ day: DAY, checkIn: fine, logs: [log({ tournament: true })], sessions: [], settings });
    expect(r.color).toBe('yellow');
    expect(r.offer.templateId).toBe('light');
    expect(r.blocked).toEqual(expect.arrayContaining(['legs', 'jump', 'sprint']));
    expect(r.alerts.some((a) => /Tournament/.test(a))).toBe(true);
    const next = assessReadiness({ day: addDays(DAY, 1), checkIn: fine, logs: [log({ tournament: true })], sessions: [], settings });
    expect(next.color).toBe('green');
    expect(next.offer.kind).toBe('strength');
    expect(next.blocked).toContain('legs');
  });

  it('acceptance 6: pain, illness or dizziness is red: only the gentle day (breathing) is offered, with a parent alert', () => {
    for (const k of ['pain', 'sick', 'dizzy'] as const) {
      const r = assessReadiness({ day: DAY, checkIn: { ...fine, [k]: true }, logs: [], sessions: [], settings });
      expect(r.color).toBe('red');
      expect(r.offer.templateId).toBe('easy');
      expect(r.offer.reduced).toBe(true);
      expect(r.foundations).toBe('no');
      expect(r.alerts.length).toBeGreaterThan(0);
      expect(r.reasons.join(' ')).toMatch(/parent/);
    }
  });

  it('red beats everything, even a fresh day with no sport', () => {
    const r = assessReadiness({ day: DAY, checkIn: { ...fine, pain: true }, logs: [], sessions: [], settings });
    expect(r.color).toBe('red');
  });

  it('one day between strength workouts: strength yesterday means the day between, and the day after is strength again', () => {
    const plan = { kind: 'strength' as const, templateId: 'strength-b', name: 'Strength B' };
    const r = assessReadiness({ day: DAY, checkIn: fine, logs: [], sessions: [strengthDone(addDays(DAY, -1))], settings, planned: plan });
    expect(r.color).toBe('green');
    expect(r.strengthDue).toBe(false);
    expect(r.offer?.templateId).toBe('coordination');
    expect(r.headline).toBe('Quick feet today');
    expect(r.reasons.join(' ')).toMatch(/next strength day is tomorrow/);
    const r2 = assessReadiness({ day: DAY, checkIn: fine, logs: [], sessions: [strengthDone(addDays(DAY, -2))], settings, planned: plan });
    expect(r2.offer?.templateId).toBe('strength-b');
    // The day between uses whichever of Quick feet and Shortstop Movement is next.
    const m = assessReadiness({ day: DAY, checkIn: fine, logs: [], sessions: [strengthDone(addDays(DAY, -1))], settings, planned: plan, between: { kind: 'movement', templateId: 'shortstop', name: 'Shortstop Movement' } });
    expect(m.offer).toMatchObject({ templateId: 'shortstop', reduced: false });
  });

  it('2026-12-01: only Strength A and B count. Shortstop Movement or Quick feet yesterday does not push a strength day back', () => {
    const plan = { kind: 'strength' as const, templateId: 'strength-a', name: 'Strength A' };
    const other = (ago: number, kind: Session['kind'], templateId: string): Session => ({ ...strengthDone(addDays(DAY, -ago), templateId), kind });
    const r = assessReadiness({ day: DAY, checkIn: fine, logs: [], sessions: [other(1, 'movement', 'shortstop'), other(2, 'coordination', 'coordination'), other(3, 'movement', 'shortstop'), other(4, 'light', 'light')], settings, planned: plan });
    expect(r.strengthDue).toBe(true);
    expect(r.offer).toMatchObject({ templateId: 'strength-a', reduced: false });
  });

  it('the weekly number: three in the last seven days means the day between, and it says when the next strength day is', () => {
    const plan = { kind: 'strength' as const, templateId: 'strength-b', name: 'Strength B' };
    const sessions = [strengthDone(addDays(DAY, -2)), strengthDone(addDays(DAY, -4)), strengthDone(addDays(DAY, -6))];
    const r = assessReadiness({ day: DAY, checkIn: fine, logs: [], sessions, settings, planned: plan });
    expect(r.offer?.templateId).toBe('coordination');
    expect(r.reasons.join(' ')).toMatch(/You did 3 strength workouts in the last seven days\. The plan is 3 a week, so the next strength day is tomorrow/);
    const r2 = assessReadiness({ day: DAY, checkIn: fine, logs: [], sessions: sessions.slice(0, 2), settings: { strengthDaysPerWeek: 2 }, planned: plan });
    expect(r2.offer?.templateId).toBe('coordination');
    expect(r2.reasons.join(' ')).toMatch(/The plan is 2 a week, so the next strength day is in 3 days/);
  });

  it('a normal week with the number at 3: strength every other day, three in any seven days, and a missed day does not lose the workout', () => {
    const sessions: Session[] = [];
    const days: number[] = [];
    for (let i = 0; i < 14; i++) {
      const day = addDays(DAY, i);
      const r = assessReadiness({ day, checkIn: fine, logs: [], sessions, settings });
      if (r.offer.kind === 'strength') { days.push(i); sessions.push(strengthDone(day, r.offer.templateId)); }
    }
    expect(days).toEqual([0, 2, 4, 7, 9, 11]);
    expect(sessions.map((x) => x.templateId)).toEqual(['strength-a', 'strength-b', 'strength-a', 'strength-b', 'strength-a', 'strength-b']);
    // He skips the app on a strength day: it is still a strength day the next day.
    const skipped = [strengthDone(addDays(DAY, -3))];
    for (const ago of [0, 1, 2]) expect(assessReadiness({ day: addDays(DAY, ago), checkIn: fine, logs: [], sessions: skipped, settings }).strengthDue).toBe(true);
    expect(nextStrengthIn([DAY], DAY, 3)).toBe(2);
    expect(nextStrengthIn([addDays(DAY, -1)], DAY, 3)).toBe(1);
    expect(nextStrengthIn([], DAY, 3)).toBe(1);
  });

  it('a hard day yesterday does not change a normal today', () => {
    const r = assessReadiness({ day: DAY, checkIn: fine, logs: [log({ day: addDays(DAY, -1), sport: 'basketball', duration: 'long', intensity: 'hard' })], sessions: [], settings });
    expect(r.color).toBe('green');
  });

  it('six easy active days in a row change nothing (something every day is the plan); six hard ones tell the parent', () => {
    const easy = Array.from({ length: 6 }, (_, i) => log({ day: addDays(DAY, -(i + 1)), duration: 'short', intensity: 'easy' }));
    const r = assessReadiness({ day: DAY, checkIn: fine, logs: easy, sessions: [], settings });
    expect(r.color).toBe('green');
    expect(r.alerts).toEqual([]);
    const hardOnes = Array.from({ length: 6 }, (_, i) => log({ day: addDays(DAY, -i), duration: 'long', intensity: 'hard' }));
    const h = assessReadiness({ day: DAY, checkIn: fine, logs: hardOnes, sessions: [], settings });
    expect(h.offer).toMatchObject({ kind: 'strength', reduced: false });
    expect(h.alerts.some((a) => /6 hard sport days in a row/.test(a))).toBe(true);
  });

  it('a week far above the month average tells the parent but does not change the day, and needs three weeks of history', () => {
    const logs: SportsLog[] = [];
    for (let i = 7; i < 28; i++) if (i % 3 === 0) logs.push(log({ day: addDays(DAY, -i), duration: 'short', intensity: 'easy' }));
    for (let i = 1; i <= 6; i++) logs.push(log({ day: addDays(DAY, -i), duration: 'medium', intensity: 'medium' }));
    const r = assessReadiness({ day: DAY, checkIn: fine, logs, sessions: [], settings });
    expect(r.color).toBe('green');
    expect(r.alerts.some((a) => /four-week average/.test(a))).toBe(true);
    // A brand-new app: the only history is this week. No alert, no change.
    const fresh = assessReadiness({ day: DAY, checkIn: fine, logs: logs.filter((l) => l.day >= addDays(DAY, -6)), sessions: [], settings });
    expect(fresh.color).toBe('green');
    expect(fresh.alerts).toEqual([]);
  });

  it('load scores are bounded and tournaments are the top', () => {
    expect(logLoad(log({ duration: 'short', intensity: 'easy' }))).toBe(1);
    expect(logLoad(log({ duration: 'long', intensity: 'hard' }))).toBe(9);
    expect(logLoad(log({ tournament: true, duration: 'short', intensity: 'easy' }))).toBe(9);
  });

  it('never claims medical clearance', () => {
    const r = assessReadiness({ day: DAY, checkIn: fine, logs: [], sessions: [], settings });
    expect(JSON.stringify(r)).not.toMatch(/cleared|medical clearance/i);
  });

  it('2026-12-06: a parent hold takes hops, jumps and sprints out and nothing else', () => {
    const plan = { kind: 'strength' as const, templateId: 'strength-a', name: 'Strength A' };
    const held = { ...settings, holdJumps: true };
    const r = assessReadiness({ day: DAY, checkIn: fine, logs: [], sessions: [], settings: held, planned: plan });
    expect(r.color).toBe('green');
    expect(r.offer).toMatchObject({ templateId: 'strength-a', reduced: false });
    expect(r.blocked.sort()).toEqual(['jump', 'sprint']);
    expect(r.jumpsHeld).toBe(true);
    expect(r.blockedWhy.join(' ')).toMatch(/A parent turned off hops, jumps and sprints for now/);
    // The day between is Core and ankles, and it says why.
    const between = assessReadiness({ day: DAY, checkIn: fine, logs: [], sessions: [strengthDone(addDays(DAY, -1))], settings: held, planned: plan });
    expect(between.offer.templateId).toBe('core');
    expect(between.reasons.join(' ')).toMatch(/Hops, jumps and sprints are turned off for now, so it is Core and ankles instead of Quick feet/);
    // Off (the normal setting): nothing is held.
    const off = assessReadiness({ day: DAY, checkIn: fine, logs: [], sessions: [], settings, planned: plan });
    expect(off.blocked).toEqual([]);
    expect(off.jumpsHeld).toBe(false);
  });
});
