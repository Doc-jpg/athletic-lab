import { describe, it, expect } from 'vitest';
import { LIBRARY_EXERCISES, EXERCISE_BY_ID } from '../src/data/exercises';
import { LIBRARY_TEMPLATES, TEMPLATE_BY_ID } from '../src/data/templates';
import { assessReadiness } from '../src/engine/readiness';
import { buildSession, decideDose, nextStrengthTemplate, nextBetweenTemplate, estimateMinutes } from '../src/engine/program';
import type { Athlete, ExerciseStatus, Session, SessionItem, SportsLog, Exercise } from '../src/engine/types';
import { addDays } from '../src/engine/types';

const DAY = '2026-12-01';
const athlete: Athlete = { id: 'athlete', firstName: 'Eli', birthYear: 2014, sports: ['baseball'], theme: 'play', goals: [], programStart: '2026-11-02', createdAt: '', updatedAt: '' };
const exercises = new Map(LIBRARY_EXERCISES.map((e) => [e.id, e]));
const fine = { energy: 4 as const, sleep: 4 as const, soreness: 'none' as const, pain: false, sick: false, dizzy: false };
const settings = { strengthDaysPerWeek: 3 as const };
const SS = ['ss-ready', 'ss-crossover', 'ss-dropstep', 'ss-hipturn', 'ss-latlunge', 'ss-hinge', 'ss-skater', 'ss-quickfeet', 'ss-ninety', 'ss-carioca'];
const log = (p: Partial<SportsLog>): SportsLog => ({ id: 'l', day: DAY, ts: '', sport: 'basketball', duration: 'long', intensity: 'hard', by: 'athlete', ...p });
function doneSession(day: string, templateId: string, kind: Session['kind'], items: SessionItem[] = [], difficulty: 1 | 2 | 3 | 4 | 5 = 2): Session {
  return { id: 's-' + day + templateId, day, templateId, templateName: templateId, kind, status: 'done', why: [], items, overallDifficulty: difficulty, feltGood: true, by: 'athlete', createdAt: day + 'T18:00:00Z', updatedAt: day + 'T18:00:00Z' };
}
function doneItem(ex: Exercise, planned = ex.defaultDose, difficulty?: 1 | 2 | 3 | 4 | 5): SessionItem {
  const n = planned.sets * (planned.perSide ? 2 : 1);
  return { exerciseId: ex.id, exerciseName: ex.name, catalogVersion: ex.version, planned, sets: Array.from({ length: n }, () => ({ reps: planned.reps, seconds: planned.seconds, load: 'body' as const, done: true, ts: '' })), difficulty };
}

describe('Shortstop Movement: library gates', () => {
  it('all ten exercises exist, complete, in the infield area, body weight only, no loaded twisting', () => {
    for (const id of SS) {
      const e = EXERCISE_BY_ID[id];
      expect(e, id).toBeTruthy();
      expect(e.area).toBe('infield');
      expect(e.loads).toEqual(['body']);
      expect(e.needsFormCheck).toBeFalsy();
      expect(e.why.toLowerCase(), id).toMatch(/short|infield|ball|throw|field|glove/);
      expect(e.cues.length).toBeGreaterThanOrEqual(2);
      expect(e.commonErrors.length, id).toBeGreaterThanOrEqual(1);
      expect(e.skipIf.length, id).toBeGreaterThanOrEqual(1);
      expect(e.substitutes.length + (e.easier ? 1 : 0), id).toBeGreaterThanOrEqual(1);
      expect(e.defaultDose.sets).toBeLessThanOrEqual(3);
      if (e.maxDose) expect(e.maxDose.sets).toBeLessThanOrEqual(4);
    }
    expect(JSON.stringify(SS.map((id) => EXERCISE_BY_ID[id])).toLowerCase()).not.toMatch(/to failure|max effort|all-out|dumbbell|weighted/);
  });

  it('bound and hop items carry the jump tag; starts carry sprint; mobility items carry nothing', () => {
    expect(EXERCISE_BY_ID['ss-skater'].loadTags).toEqual(expect.arrayContaining(['legs', 'jump']));
    expect(EXERCISE_BY_ID['ss-ready'].loadTags).toEqual(expect.arrayContaining(['legs', 'jump']));
    for (const id of ['ss-crossover', 'ss-dropstep', 'ss-hipturn']) expect(EXERCISE_BY_ID[id].loadTags, id).toEqual(expect.arrayContaining(['legs', 'sprint']));
    expect(EXERCISE_BY_ID['ss-ninety'].loadTags).toEqual([]);
    expect(EXERCISE_BY_ID['ss-carioca'].loadTags).toEqual([]);
  });

  it('the template is 25 to 30 minutes, warm-up first, cooldown last, every section present', () => {
    const t = TEMPLATE_BY_ID['shortstop'];
    expect(t).toBeTruthy();
    expect(t.kind).toBe('movement');
    expect(t.sequence).toBe('M');
    expect(t.minutes).toBeGreaterThanOrEqual(25);
    expect(t.minutes).toBeLessThanOrEqual(30);
    const ids = t.items.map((i) => i.exerciseId);
    expect(EXERCISE_BY_ID[ids[0]].area).toBe('warmup');
    expect(EXERCISE_BY_ID[ids[ids.length - 1]].area).toBe('cooldown');
    expect(ids).toEqual(expect.arrayContaining(SS));
    for (const i of t.items) expect(EXERCISE_BY_ID[i.exerciseId], i.exerciseId).toBeTruthy();
    expect(LIBRARY_TEMPLATES.filter((x) => x.sequence === 'M').length).toBe(1);
  });
});

describe('Shortstop Movement: readiness, rotation, building and progression', () => {
  const base = { day: DAY, athlete, exercises, sessions: [] as Session[], by: 'athlete' as const, statuses: new Map<string, ExerciseStatus>() };
  const SHORTSTOP = { kind: 'movement' as const, templateId: 'shortstop', name: 'Shortstop Movement' };
  const STRENGTH = { kind: 'strength' as const, templateId: 'strength-b', name: 'Strength B' };
  const strengthYesterday = doneSession(addDays(DAY, -1), 'strength-a', 'strength');
  // 2026-12-01: Shortstop Movement belongs to the day between strength workouts.
  const greenPlanned = assessReadiness({ day: DAY, checkIn: fine, logs: [], sessions: [strengthYesterday], settings, planned: STRENGTH, between: SHORTSTOP });

  it('on the day between strength workouts the full session builds, about 25 to 30 minutes', () => {
    expect(greenPlanned.offer?.templateId).toBe('shortstop');
    expect(greenPlanned.headline).toBe('Shortstop Movement today');
    const { session } = buildSession(TEMPLATE_BY_ID['shortstop'], greenPlanned, base);
    const ids = session.items.map((i) => i.exerciseId);
    expect(ids).toEqual(expect.arrayContaining(SS));
    const min = estimateMinutes(session.items);
    expect(min).toBeGreaterThanOrEqual(20);
    expect(min).toBeLessThanOrEqual(35);
    expect(session.kind).toBe('movement');
  });

  it('it never takes a strength day: with no strength workout in two days, the offer is strength even when Shortstop Movement is next for the day between', () => {
    const r = assessReadiness({ day: DAY, checkIn: fine, logs: [], sessions: [], settings, planned: STRENGTH, between: SHORTSTOP });
    expect(r.offer).toMatchObject({ templateId: 'strength-b', reduced: false });
  });

  it('hard basketball on the day between: Core and ankles instead, and a Shortstop session he picks anyway has no bound, hop or sprint items', () => {
    const r = assessReadiness({ day: DAY, checkIn: fine, logs: [log({ heavyRunning: true })], sessions: [strengthYesterday], settings, planned: STRENGTH, between: SHORTSTOP });
    expect(r.color).toBe('green');
    expect(r.offer).toMatchObject({ templateId: 'core', reduced: false });
    expect(r.reasons.join(' ')).toMatch(/Core and ankles instead of Shortstop Movement/);
    const { session } = buildSession(TEMPLATE_BY_ID['shortstop'], r, base);
    const ids = session.items.map((i) => i.exerciseId);
    expect(ids).not.toContain('ss-skater');
    expect(ids).not.toContain('ss-ready');
    expect(ids).not.toContain('ss-crossover');
    for (const id of ids) expect(exercises.get(id)!.loadTags.some((t) => t === 'jump' || t === 'sprint'), id).toBe(false);
    expect(ids).toContain('ss-ninety');
    expect(ids).toContain('ss-latlunge');
  });

  it('Core and ankles builds as written: ten moves, no jumps, sprints or hard leg moves, about 14 minutes', () => {
    const r = assessReadiness({ day: DAY, checkIn: fine, logs: [log({})], sessions: [strengthYesterday], settings, planned: STRENGTH });
    expect(r.offer.templateId).toBe('core');
    const t = TEMPLATE_BY_ID['core'];
    const { session } = buildSession(t, r, base);
    expect(session.items.map((i) => i.exerciseId)).toEqual(t.items.map((i) => i.exerciseId));
    expect(session.items.length).toBe(10);
    for (const i of session.items) expect(exercises.get(i.exerciseId)!.loadTags.some((x) => x === 'jump' || x === 'sprint' || x === 'legs'), i.exerciseId).toBe(false);
    expect(session.items.filter((i) => exercises.get(i.exerciseId)!.area === 'core').length).toBeGreaterThanOrEqual(5);
    const min = estimateMinutes(session.items);
    expect(min).toBeGreaterThanOrEqual(10);
    expect(min).toBeLessThanOrEqual(18);
  });

  it('a shorter day (a huge sport day, with Shortstop picked anyway): one set each and the bound and hop are out', () => {
    const r = assessReadiness({ day: DAY, checkIn: fine, logs: [], sessions: [strengthYesterday], settings, planned: STRENGTH, between: SHORTSTOP });
    const shorter = { ...r, offer: { ...r.offer, reduced: true } };
    const { session } = buildSession(TEMPLATE_BY_ID['shortstop'], shorter, base);
    expect(session.items.every((i) => i.planned.sets === 1)).toBe(true);
    const ids = session.items.map((i) => i.exerciseId);
    expect(ids).not.toContain('ss-skater');
    expect(ids).not.toContain('ss-ready');
    expect(ids).toContain('ss-hinge');
  });

  it('red day: only the gentle day, never the movement session', () => {
    const r = assessReadiness({ day: DAY, checkIn: { ...fine, pain: true }, logs: [], sessions: [], settings, planned: { kind: 'movement', templateId: 'shortstop', name: 'Shortstop Movement' } });
    expect(r.offer.templateId).toBe('easy');
  });

  it('2026-12-01 rotation: Strength A and B take turns, and Shortstop Movement never takes a strength turn', () => {
    const T = LIBRARY_TEMPLATES;
    expect(nextStrengthTemplate([], T).id).toBe('strength-a');
    const a = doneSession('2026-11-24', 'strength-a', 'strength');
    expect(nextStrengthTemplate([a], T).id).toBe('strength-b');
    const m1 = doneSession('2026-11-25', 'shortstop', 'movement');
    expect(nextStrengthTemplate([a, m1], T).id).toBe('strength-b');
    const b = doneSession('2026-11-26', 'strength-b', 'strength');
    expect(nextStrengthTemplate([a, m1, b], T).id).toBe('strength-a');
  });

  it('the days between: Quick feet and Shortstop Movement take turns', () => {
    const T = LIBRARY_TEMPLATES;
    expect(nextBetweenTemplate([], T)?.id).toBe('coordination');
    const q = doneSession('2026-11-25', 'coordination', 'coordination');
    expect(nextBetweenTemplate([q], T)?.id).toBe('shortstop');
    const m = doneSession('2026-11-27', 'shortstop', 'movement');
    expect(nextBetweenTemplate([q, m], T)?.id).toBe('coordination');
    // Strength and Core and ankles days in the middle do not change whose turn it is.
    expect(nextBetweenTemplate([q, doneSession('2026-11-26', 'strength-a', 'strength'), doneSession('2026-11-27', 'core', 'light')], T)?.id).toBe('shortstop');
  });

  it('it does not count toward the day between or the weekly number', () => {
    const yesterday = doneSession(addDays(DAY, -1), 'shortstop', 'movement');
    const r = assessReadiness({ day: DAY, checkIn: fine, logs: [], sessions: [yesterday], settings, planned: STRENGTH });
    expect(r.offer?.templateId).toBe('strength-b');
    const week = [doneSession(addDays(DAY, -2), 'strength-a', 'strength'), doneSession(addDays(DAY, -3), 'shortstop', 'movement'), doneSession(addDays(DAY, -4), 'strength-b', 'strength'), doneSession(addDays(DAY, -5), 'shortstop', 'movement')];
    const r3 = assessReadiness({ day: DAY, checkIn: fine, logs: [], sessions: week, settings, planned: STRENGTH });
    expect(r3.offer?.templateId).toBe('strength-b');
  });

  it('progression: learn phase holds; two easy sessions add two reps to the crossover, never automatic beyond that; growth spurt holds', () => {
    const ex = EXERCISE_BY_ID['ss-crossover'];
    const hist = [doneSession(addDays(DAY, -2), 'shortstop', 'movement', [doneItem(ex, undefined, 1)], 1), doneSession(addDays(DAY, -4), 'shortstop', 'movement', [doneItem(ex, undefined, 2)], 2)];
    const ctx = { ...base, sessions: hist };
    expect(decideDose(ex, ex.defaultDose, ctx, { phase: 'learn', week: 1, label: '', text: '' }, false).dose).toEqual(ex.defaultDose);
    const d = decideDose(ex, ex.defaultDose, ctx, { phase: 'build', week: 3, label: '', text: '' }, false);
    expect(d.dose.reps).toBe(ex.defaultDose.reps! + 2);
    expect(d.dose.sets).toBe(ex.defaultDose.sets);
    const g = decideDose(ex, ex.defaultDose, { ...ctx, athlete: { ...athlete, growthSpurtMode: true } }, { phase: 'build', week: 3, label: '', text: '' }, false);
    expect(g.dose).toEqual(ex.defaultDose);
    // Holds cap at the exercise max.
    const atMax = { ...ex.defaultDose, reps: 6, sets: 3 };
    const h = [doneSession(addDays(DAY, -2), 'shortstop', 'movement', [doneItem(ex, atMax, 1)], 1), doneSession(addDays(DAY, -4), 'shortstop', 'movement', [doneItem(ex, atMax, 1)], 1)];
    const capped = decideDose(ex, ex.defaultDose, { ...base, sessions: h }, { phase: 'develop', week: 8, label: '', text: '' }, false);
    expect(capped.dose.reps).toBe(6);
    expect(capped.dose.sets).toBe(3);
  });

  it('the hold and the bound progress by seconds and reps, never by load', () => {
    const ready = EXERCISE_BY_ID['ss-ready'];
    const h = [doneSession(addDays(DAY, -2), 'shortstop', 'movement', [doneItem(ready, undefined, 1)], 1), doneSession(addDays(DAY, -4), 'shortstop', 'movement', [doneItem(ready, undefined, 1)], 1)];
    const d = decideDose(ready, ready.defaultDose, { ...base, sessions: h }, { phase: 'build', week: 3, label: '', text: '' }, false);
    expect(d.dose.seconds).toBe(ready.defaultDose.seconds! + 5);
    expect(ready.loads).toEqual(['body']);
  });
});
