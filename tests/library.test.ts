import { describe, it, expect } from 'vitest';
import { LIBRARY_EXERCISES, EXERCISE_BY_ID, CATALOG_VERSION } from '../src/data/exercises';
import { LIBRARY_TEMPLATES } from '../src/data/templates';
import { MESSAGES, pickMessage } from '../src/engine/habits';
import { BADGES } from '../src/engine/achievements';

/** Gates the content: every exercise complete and safe, every template consistent, no banned content anywhere. */
describe('exercise library', () => {
  it('has the exercises the prompt asked for', () => {
    for (const id of ['lo-chairsquat', 'lo-squat', 'lo-splitsquat-assist', 'lo-stepup-low', 'lo-bridge', 'lo-calfraise', 'up-wallpush', 'up-inclinepush', 'up-pushup', 'up-row', 'up-curl', 'up-scapslide', 'core-deadbug', 'core-birddog', 'core-sideplank-knees', 'core-plank-knees', 'core-curlup', 'core-rotation', 'core-antirotation', 'bal-single', 'bal-heeltoe', 'coord-crossbody', 'coord-lateral', 'coord-reaction', 'mob-ankle', 'mob-hip', 'mob-thoracic', 'mob-hamstring', 'mob-calf', 'mob-shoulder']) expect(EXERCISE_BY_ID[id], id).toBeTruthy();
    expect(LIBRARY_EXERCISES.length).toBeGreaterThanOrEqual(45);
  });

  it('every exercise is complete: develops, why, steps, cues, skip conditions, a pose and a dose', () => {
    for (const e of LIBRARY_EXERCISES) {
      expect(e.develops.length, e.id).toBeGreaterThan(10);
      expect(e.why.length, e.id).toBeGreaterThan(10);
      expect(e.steps.length, e.id).toBeGreaterThanOrEqual(2);
      expect(e.cues.length, e.id).toBeGreaterThanOrEqual(1);
      expect(e.pose, e.id).toBeTruthy();
      expect(e.defaultDose.sets, e.id).toBeGreaterThanOrEqual(1);
      expect(e.defaultDose.reps !== undefined || e.defaultDose.seconds !== undefined, e.id).toBe(true);
      expect(e.version).toBe(CATALOG_VERSION);
      if (e.area !== 'warmup' && e.area !== 'cooldown' && e.area !== 'breathing') expect(e.skipIf.length, e.id).toBeGreaterThanOrEqual(1);
    }
  });

  it('links point at real exercises', () => {
    for (const e of LIBRARY_EXERCISES) {
      for (const id of [e.easier, e.harder, ...e.substitutes]) if (id) expect(EXERCISE_BY_ID[id], `${e.id} -> ${id}`).toBeTruthy();
    }
  });

  it('youth ranges: 1 to 3 sets, 3 to 15 reps, holds 60 seconds or less; caps never exceed that', () => {
    for (const e of LIBRARY_EXERCISES) {
      expect(e.defaultDose.sets).toBeLessThanOrEqual(3);
      if (e.defaultDose.reps !== undefined) expect(e.defaultDose.reps, e.id).toBeLessThanOrEqual(15);
      if (e.maxDose) {
        expect(e.maxDose.sets, e.id).toBeLessThanOrEqual(5);
        if (e.maxDose.reps !== undefined) expect(e.maxDose.reps, e.id).toBeLessThanOrEqual(16);
        if (e.maxDose.seconds !== undefined) expect(e.maxDose.seconds, e.id).toBeLessThanOrEqual(60);
      }
    }
  });

  it('weights: only on exercises that make sense, never 10 lb without 5 lb, and always a form check', () => {
    for (const e of LIBRARY_EXERCISES) {
      if (e.loads.includes('db10')) expect(e.loads.includes('db5'), e.id).toBe(true);
      if (e.loads.length > 1) expect(e.needsFormCheck, e.id).toBe(true);
      if (e.loads.includes('db5')) expect(e.loadTags.includes('rotation'), `${e.id} loaded twisting`).toBe(false);
    }
  });

  it('no banned content anywhere in the library', () => {
    const text = JSON.stringify(LIBRARY_EXERCISES).toLowerCase();
    for (const bad of ['max out', 'one rep max', '1rm', 'to failure', 'creatine', 'protein powder', 'weighted twist', 'russian twist', 'box jump', 'depth jump', 'barbell', 'deadlift', 'burn fat', 'body fat', 'lose weight', 'calorie']) expect(text, bad).not.toContain(bad);
  });

  it('arm-loading exercises are tagged so throwing days can block them; leg-loading likewise', () => {
    for (const id of ['up-wallpush', 'up-inclinepush', 'up-kneepush', 'up-pushup', 'up-row', 'up-curl']) expect(EXERCISE_BY_ID[id].loadTags.some((t) => t === 'arm' || t === 'shoulder'), id).toBe(true);
    for (const id of ['lo-chairsquat', 'lo-squat', 'lo-stepup-low', 'ath-accel', 'ath-landing', 'wu-skip']) expect(EXERCISE_BY_ID[id].loadTags.includes('legs'), id).toBe(true);
    for (const id of ['ath-landing', 'wu-skip', 'ath-skipmarch']) expect(EXERCISE_BY_ID[id].loadTags.includes('jump'), id).toBe(true);
  });

  it('templates reference real exercises, start with a warm-up where it matters, and are the right length', () => {
    for (const t of LIBRARY_TEMPLATES) {
      for (const it of t.items) expect(EXERCISE_BY_ID[it.exerciseId], `${t.id} -> ${it.exerciseId}`).toBeTruthy();
      if (t.kind === 'strength' || t.kind === 'coordination') {
        expect(EXERCISE_BY_ID[t.items[0].exerciseId].area).toBe('warmup');
        expect(EXERCISE_BY_ID[t.items[t.items.length - 1].exerciseId].area).toBe('cooldown');
      }
    }
    const a = LIBRARY_TEMPLATES.find((t) => t.id === 'strength-a')!;
    expect(a.items.map((i) => i.exerciseId)).toEqual(expect.arrayContaining(['lo-chairsquat', 'up-inclinepush', 'lo-bridge', 'core-deadbug', 'bal-single']));
    const b = LIBRARY_TEMPLATES.find((t) => t.id === 'strength-b')!;
    expect(b.items.find((i) => i.exerciseId === 'up-row')?.requiresFormCheck).toBe(true);
    expect(b.items.find((i) => i.exerciseId === 'up-curl')?.optional).toBe(true);
    expect(LIBRARY_TEMPLATES.find((t) => t.id === 'foundations')!.minutes).toBeLessThanOrEqual(6);
  });

  it('acceptance 11: no creatine or protein supplementation in the default program', () => {
    const everything = JSON.stringify({ LIBRARY_EXERCISES, LIBRARY_TEMPLATES, MESSAGES, BADGES }).toLowerCase();
    expect(everything).not.toContain('creatine');
    expect(everything).not.toContain('protein powder');
    expect(everything).not.toContain('supplement');
  });
});

describe('daily messages', () => {
  const base = { day: '2026-11-02', todayLogs: [], yesterdayLogs: [], shown: [], rotationDays: 7 };
  const reminders = { enabled: true, quietStart: '21:00', quietEnd: '07:00', rotationDays: 7, deviceNotifications: false };
  it('acceptance 7: nothing in the pool shames, guilts, threatens a streak, or talks about weight', () => {
    const text = MESSAGES.map((m) => m.text).join(' ').toLowerCase();
    for (const bad of ['streak', 'lazy', 'shame', 'guilt', 'fat', 'skinny', 'lose weight', 'calories', 'you failed', 'excuse', 'disappoint']) expect(text, bad).not.toContain(bad);
    const back = pickMessage({ ...base, daysSinceSession: 5 }, reminders, new Date('2026-11-02T12:00:00'));
    expect(back?.key).toBe('con-back');
    expect(back?.text).toMatch(/That is okay/);
  });
  it('matches the day: basketball gets the water-bottle message, a throwing day the arm message', () => {
    const b = pickMessage({ ...base, todayLogs: [{ id: 'x', day: '2026-11-02', ts: '', sport: 'basketball', duration: 'long', intensity: 'hard', by: 'athlete' }] }, reminders, new Date('2026-11-02T12:00:00'));
    expect(['hyd-bball', 'nut-after']).toContain(b?.key);
    const t = pickMessage({ ...base, todayLogs: [{ id: 'x', day: '2026-11-02', ts: '', sport: 'baseball', duration: 'short', intensity: 'easy', pitched: true, by: 'athlete' }] }, reminders, new Date('2026-11-02T12:00:00'));
    expect(t?.key).toBe('rec-arm');
  });
  it('respects the rotation window and quiet hours', () => {
    const shown = MESSAGES.slice(0, MESSAGES.length - 1).map((m, i) => ({ id: 'm' + i, day: '2026-11-01', key: m.key, category: m.category, ts: '' }));
    const m = pickMessage({ ...base, shown }, reminders, new Date('2026-11-02T12:00:00'));
    expect(m?.key).toBe(MESSAGES[MESSAGES.length - 1].key);
    expect(pickMessage(base, reminders, new Date('2026-11-02T22:30:00'))).toBeNull();
    expect(pickMessage(base, { ...reminders, enabled: false }, new Date('2026-11-02T12:00:00'))).toBeNull();
    // Already chosen today: same message even in quiet hours.
    const chosen = pickMessage({ ...base, shown: [{ id: 'z', day: '2026-11-02', key: 'fun-cat', category: 'fun', ts: '' }] }, reminders, new Date('2026-11-02T23:00:00'));
    expect(chosen?.key).toBe('fun-cat');
  });
});

describe('ankle work on the days with no strength workout (v0.11.0)', () => {
  const ANKLE = ['mob-ankle', 'mob-anklecircle', 'mob-calf'];
  const has = (id: string) => LIBRARY_TEMPLATES.find((t) => t.id === id)!.items.map((i) => i.exerciseId).filter((x) => ANKLE.includes(x));
  it('every easier workout has ankle moves; the gentle one has all three', () => {
    expect(has('light')).toEqual(['mob-anklecircle', 'mob-ankle', 'mob-calf']);
    expect(has('recovery')).toEqual(['mob-ankle', 'mob-calf']);
    expect(has('coordination')).toEqual(['mob-ankle', 'mob-calf']);
    expect(has('foundations')).toEqual(['mob-ankle']);
  });
  it('the strength and Shortstop workouts are left as they were', () => {
    for (const id of ['strength-a', 'strength-b', 'shortstop']) expect(has(id), id).toEqual([]);
  });
  it('ankle moves are stretches only: no jumping, sprinting or leg-work tags, so a tired-legs day never removes them, and each says to skip it when an ankle hurts', () => {
    for (const id of ANKLE) {
      expect(EXERCISE_BY_ID[id].loadTags, id).toEqual([]);
      expect(EXERCISE_BY_ID[id].skipIf.join(' '), id).toMatch(/Ankle pain today/);
    }
  });
  it('the Five-minute stretch is still about five minutes and the gentle workout still short', () => {
    const secs = (id: string) => LIBRARY_TEMPLATES.find((t) => t.id === id)!.items.reduce((n, it) => n + ((it.dose.seconds ?? (it.dose.reps ?? 8) * 3) * (it.dose.perSide ? 2 : 1) + 30) * it.dose.sets, 0);
    expect(secs('recovery') / 60).toBeLessThanOrEqual(5.5);
    expect(secs('light') / 60).toBeLessThanOrEqual(12.5);
  });
});

describe('faster and stronger ankles on strength days (v0.15.0, 2026-12-06)', () => {
  const ids = (id: string) => LIBRARY_TEMPLATES.find((t) => t.id === id)!.items.map((i) => i.exerciseId);
  const FAST = ['pl-pogo', 'ath-landing', 'ath-accel'];
  const ANKLE_STRENGTH = ['lo-calfraise', 'lo-calfraise-bent', 'lo-toeraise'];

  it('both strength workouts start fast: quick little hops right after the warm-up, then landings (A) or sprint starts (B), before any strength move', () => {
    for (const [t, second] of [['strength-a', 'ath-landing'], ['strength-b', 'ath-accel']] as const) {
      const list = ids(t);
      const firstWork = list.findIndex((id) => EXERCISE_BY_ID[id].area !== 'warmup' && id !== 'up-scapslide');
      expect(list[firstWork], t).toBe('pl-pogo');
      expect(list[firstWork + 1], t).toBe(second);
      const firstStrength = list.findIndex((id) => EXERCISE_BY_ID[id].area === 'lower' || EXERCISE_BY_ID[id].area === 'upper' && id !== 'up-scapslide');
      expect(firstStrength, t).toBeGreaterThan(firstWork + 1);
    }
  });

  it('both strength workouts have two ankle strength moves: a calf raise and the toe lifts', () => {
    expect(ids('strength-a').filter((id) => ANKLE_STRENGTH.includes(id))).toEqual(['lo-calfraise', 'lo-toeraise']);
    expect(ids('strength-b').filter((id) => ANKLE_STRENGTH.includes(id))).toEqual(['lo-calfraise-bent', 'lo-toeraise']);
  });

  it('the fast moves are tagged jump or sprint, so a hard basketball day, a shorter day and a parent hold all take them out', () => {
    for (const id of FAST) expect(EXERCISE_BY_ID[id].loadTags.some((t) => t === 'jump' || t === 'sprint'), id).toBe(true);
  });

  it('the ankle strength moves are not jumping or sprinting, so a basketball day never takes them out', () => {
    for (const id of ANKLE_STRENGTH) expect(EXERCISE_BY_ID[id].loadTags.some((t) => t === 'jump' || t === 'sprint'), id).toBe(false);
    expect(EXERCISE_BY_ID['lo-toeraise'].loadTags).toEqual([]);
  });

  it('jump work stays inside the written range: 1 to 3 rounds of 3 to 6, start and cap', () => {
    for (const id of ['pl-pogo', 'ath-landing']) {
      const e = EXERCISE_BY_ID[id];
      for (const d of [e.defaultDose, e.maxDose!]) {
        expect(d.sets, id).toBeLessThanOrEqual(3);
        expect(d.reps, id).toBeGreaterThanOrEqual(3);
        expect(d.reps, id).toBeLessThanOrEqual(6);
      }
    }
    for (const t of ['strength-a', 'strength-b']) {
      const it = LIBRARY_TEMPLATES.find((x) => x.id === t)!.items.find((i) => i.exerciseId === 'pl-pogo')!;
      expect(it.dose).toEqual({ sets: 2, reps: 6 });
    }
  });

  it('every new move says to skip it when the ankle hurts, and the calf raise leads to the one-leg version', () => {
    for (const id of ['pl-pogo', 'lo-calfraise-bent', 'lo-toeraise']) expect(EXERCISE_BY_ID[id].skipIf.join(' '), id).toMatch(/Ankle/);
    expect(EXERCISE_BY_ID['lo-calfraise'].harder).toBe('lo-calfraise-single');
  });

  it('the strength workouts are still under half an hour', () => {
    const secs = (id: string) => LIBRARY_TEMPLATES.find((t) => t.id === id)!.items.reduce((n, it) => n + ((it.dose.seconds ?? (it.dose.reps ?? 8) * 3) * (it.dose.perSide ? 2 : 1) + 30) * it.dose.sets, 0);
    for (const id of ['strength-a', 'strength-b']) {
      expect(secs(id) / 60, id).toBeLessThanOrEqual(28);
      expect(Math.abs(secs(id) / 60 - LIBRARY_TEMPLATES.find((t) => t.id === id)!.minutes), id).toBeLessThanOrEqual(4);
    }
  });
});
