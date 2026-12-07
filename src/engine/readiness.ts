/**
 * The Daily Readiness Engine.
 *
 * Pure function: today's sports logs and check-in, plus the last several days of logs and
 * sessions, in; a color, the reasons, the body parts to leave alone, and a recommendation out.
 * The colors are training guidance for a healthy kid, never medical clearance.
 *
 * STRENGTH IS THE DEFAULT (2026-12-01). Deren, after Eli kept getting the short workout: "It's not adjusting to I need
 * him to do strength training two or three days a week. It's way too lenient and babying him. I need it to be pushing
 * him. I need you to loosen the reins on what qualifies for a strength training day. More often than not, he needs to
 * be doing that. It has to have been a really, really active day, like a doubleheader or something, for him to not
 * need to do strength training."
 *
 * A strength day is any day with a full day off since the last strength workout, up to the weekly number (3 unless a
 * parent set 2). Strength A and B take turns. Shortstop Movement no longer takes a strength day's turn or counts
 * against the number. On a strength day, only these change the workout:
 *   RED    pain, sick or dizzy: no training, tell a parent. Just breathing is still offered. This rule never relaxes.
 *   HUGE   a tournament, two games, or a game plus a hard practice (day load 12 or more): the Short gentle workout,
 *          and the strength workout waits for the next day.
 *   WORN   he says he has no energy or is very sore: still strength, each move once, and a parent is told.
 * Low energy, a bad night's sleep, a little sore, one hard game, or hard days in a row do NOT change it any more
 * (the 2026-11-12 hard-days-in-a-row rule is retired; six in a row still tells a parent).
 * The day between strength workouts is Quick feet or Shortstop Movement, taking turns. After a day of hard running
 * and jumping those are swapped for Core and ankles (real belly and back work, no jumping), not a gentle day.
 *
 * Sport load (2026-11-08): the effort question asks what it looked like, not how it felt. "Messing around" scores 0.
 * Body-part blocks: heavy throwing blocks arm and shoulder loading for today and tomorrow (and Pitch Smart rest days);
 * hard basketball or running, or "lots of running or jumping", takes out extra sprints and jumps but leg strength
 * stays; a tournament takes hard leg work out today and tomorrow.
 */
import type { CheckIn, SportsLog, Session, LoadTag, ReadinessColor, Day, SessionKind, Settings } from './types';
import { addDays, daysBetween } from './types';

export interface ReadinessInput {
  day: Day;
  checkIn?: Pick<CheckIn, 'energy' | 'sleep' | 'soreness' | 'pain' | 'sick' | 'dizzy'> | null;
  /** Logs for today and the previous days (any range; the engine filters by day). */
  logs: SportsLog[];
  /** Sessions in any state; the engine looks at done ones. */
  sessions: Session[];
  settings: Pick<Settings, 'strengthDaysPerWeek' | 'holdJumps'>;
  /** The next strength workout (A and B take turns). */
  planned?: { kind: SessionKind; templateId: string; name: string };
  /** The workout for the day between strength days (Quick feet and Shortstop Movement take turns). */
  between?: { kind: SessionKind; templateId: string; name: string };
}

export interface Readiness {
  color: ReadinessColor;
  headline: string;
  reasons: string[];
  /** Load tags to avoid in any session offered today. */
  blocked: LoadTag[];
  blockedWhy: string[];
  /** The session the app offers (templateId). Never none: a red day still gets Just breathing. Reduced means one set per exercise and no loading. */
  offer: { templateId: string; name: string; kind: SessionKind; reduced: boolean };
  /** The Five-minute mini workout: fine today, fine but optional, or not today. */
  foundations: 'yes' | 'optional' | 'no';
  loadToday: number;
  loadYesterday: number;
  /** Hard sport days in a row ending today (0 when today was not a hard day). Told to a parent at six; it no longer changes the workout. */
  hardStreak: number;
  /** Is today a strength day (a full day off since the last one, and under the weekly number)? */
  strengthDue: boolean;
  /** True when hops, jumps and sprints are out only because a parent turned them off, not because of sport today. */
  jumpsHeld?: boolean;
  /** Was today a huge sport day (a tournament, two games, or a game plus a hard practice)? */
  hugeDay: boolean;
  /** Things the parent should see (a flag is created for these). */
  alerts: string[];
}

const DUR = { short: 1, medium: 2, long: 3 } as const;
const INT = { messing: 0, easy: 1, medium: 2, hard: 3 } as const;

/** A hard sport day: an hour or more of all-out playing or a long real game. It takes out extra sprints and jumps; it does not change the workout. */
export const BIG_DAY = 6;
/**
 * A huge sport day: two real games, or a game plus a hard practice, in one day (Deren: "like a doubleheader").
 * A tournament counts too. This is the only kind of sport day that takes the place of a strength workout.
 * One long all-out game is 9 and is not enough.
 */
export const HUGE_DAY = 12;

export function isHugeDay(logs: SportsLog[], day: Day): boolean {
  return logs.some((l) => l.day === day && l.tournament) || dayLoad(logs, day) >= HUGE_DAY;
}

/**
 * One log's load score, 0 to 9. Tournaments count as the top of the range. Messing around is 0 for anything under
 * an hour and a half and 1 after that: a long time in the driveway is still not exertion. Logs saved before the
 * four-level effort question only have easy, medium and hard, and score the same as they always did.
 */
export function logLoad(l: SportsLog): number {
  if (l.tournament) return 9;
  if (l.intensity === 'messing') return l.duration === 'long' ? 1 : 0;
  return DUR[l.duration] * (INT[l.intensity] ?? 2);
}

export function dayLoad(logs: SportsLog[], day: Day): number {
  return logs.filter((l) => l.day === day).reduce((s, l) => s + logLoad(l), 0);
}

/** Legs get no extra hard work: only a tournament or a day of two games or more (the same chip) does that now. */
function isHeavyLegs(l: SportsLog): boolean {
  return !!l.tournament;
}

/** He has sprinted and jumped plenty (a hard running sport, or he ticked "lots of running or jumping"), so those come out. Leg strength work stays. */
function isHardRunningSport(l: SportsLog): boolean {
  return !!l.heavyRunning || ((l.sport === 'basketball' || l.sport === 'running' || l.sport === 'soccer' || l.sport === 'football') && logLoad(l) >= BIG_DAY);
}

/**
 * Hard sport days in a row ending on this day. 0 when this day itself was not hard.
 * An all-day tournament counts as two, so the first tournament day is already a shorter workout.
 */
export function hardStreak(logs: SportsLog[], day: Day): number {
  let n = 0;
  let d = day;
  for (let i = 0; i < 14 && dayLoad(logs, d) >= BIG_DAY; i++) {
    n += logs.some((l) => l.day === d && l.tournament) ? 2 : 1;
    d = addDays(d, -1);
  }
  return n;
}

function isHeavyArm(l: SportsLog): boolean {
  return !!l.heavyThrowing || !!l.pitched || (l.pitchCount ?? 0) > 0;
}

export function assessReadiness(input: ReadinessInput): Readiness {
  const { day, checkIn, logs, sessions, settings } = input;
  const yesterday = addDays(day, -1);
  const todayLogs = logs.filter((l) => l.day === day);
  const yLogs = logs.filter((l) => l.day === yesterday);
  const loadToday = dayLoad(logs, day);
  const loadYesterday = dayLoad(logs, yesterday);
  const reasons: string[] = [];
  const alerts: string[] = [];
  const blocked = new Set<LoadTag>();
  const blockedWhy: string[] = [];

  // Body-part blocks carry one day: a heavy-throwing day blocks arm loading today and tomorrow.
  for (const l of todayLogs) {
    if (isHeavyArm(l)) {
      blocked.add('arm');
      blocked.add('shoulder');
      blockedWhy.push(l.pitched ? 'You pitched today, so no extra arm or shoulder work.' : 'You threw a lot today, so no extra arm or shoulder work.');
    }
    if (isHeavyLegs(l) && !blocked.has('legs')) {
      blocked.add('legs');
      blocked.add('jump');
      blocked.add('sprint');
      blockedWhy.push('A tournament or two games today: no extra leg work, sprints or jumps.');
    } else if (isHardRunningSport(l) && !blocked.has('jump')) {
      blocked.add('jump');
      blocked.add('sprint');
      blockedWhy.push(logLoad(l) >= BIG_DAY ? `Hard ${l.sport === 'basketball' ? 'basketball' : l.sport === 'running' ? 'running' : l.sport} today, so no extra sprints or jumps. Strength moves are still in.` : 'Lots of running or jumping today, so no extra sprints or jumps. Strength moves are still in.');
    }
  }
  for (const l of yLogs) {
    if (isHeavyArm(l) && !blocked.has('arm')) {
      blocked.add('arm');
      blocked.add('shoulder');
      blockedWhy.push('You threw a lot yesterday, so your arm still gets a day off.');
    }
    if (l.tournament && !blocked.has('legs')) {
      blocked.add('legs');
      blocked.add('jump');
      blocked.add('sprint');
      blockedWhy.push('A tournament or two games yesterday, so the hard leg moves stay out today.');
    }
  }
  // Pitch Smart rest days: a pitch count logged in the last few days keeps the arm unloaded for the
  // table's rest days (11 to 14 years: 21 to 35 pitches 1 day, 36 to 50 two, 51 to 65 three, 66+ four).
  for (const l of logs) {
    const n = l.pitchCount ?? 0;
    if (n <= 0 || l.day > day) continue;
    const rest = pitchRestDays(n);
    const ago = daysBetween(l.day, day);
    if (ago >= 1 && ago <= rest && !blocked.has('arm')) {
      blocked.add('arm');
      blocked.add('shoulder');
      blockedWhy.push(`${n} pitches ${ago === 1 ? 'yesterday' : ago + ' days ago'} means ${rest} rest day${rest === 1 ? '' : 's'} for the arm (Pitch Smart).`);
    }
  }
  // A parent's hold on hops, jumps and sprints (2026-12-06). Strength moves, calf raises and toe lifts stay in.
  const sportBlockedJumps = blocked.has('jump');
  const jumpsHeld = !!settings.holdJumps && !sportBlockedJumps;
  if (settings.holdJumps) {
    blocked.add('jump');
    blocked.add('sprint');
    blockedWhy.push('A parent turned off hops, jumps and sprints for now. The strength moves are still in.');
  }
  // This week's sport load against the four-week average. It only tells the parent; it never changes the day
  // (hard days in a row do that). It needs three weeks of history first: in a new app the week IS the month,
  // and the ratio read 4.0 for a kid who had simply started logging.
  const week = sumLoad(logs, addDays(day, -6), day);
  const month = sumLoad(logs, addDays(day, -27), day);
  const weeklyAvg = month / 4;
  const hasHistory = logs.some((l) => l.day <= addDays(day, -21));
  const ratio = hasHistory && weeklyAvg > 0 && month >= 12 ? week / weeklyAvg : 0;
  const streak = hardStreak(logs, day);

  // RED: symptoms. Nothing else matters.
  if (checkIn && (checkIn.pain || checkIn.sick || checkIn.dizzy)) {
    if (checkIn.pain) { reasons.push('You said something hurts. Pain means stop. You never keep going when something hurts.'); alerts.push('Reported pain at check-in.'); }
    if (checkIn.sick) { reasons.push('You feel sick. Rest, drink water, and tell a parent.'); alerts.push('Reported feeling sick at check-in.'); }
    if (checkIn.dizzy) { reasons.push('You feel dizzy. Sit down, drink some water, and tell a parent right now.'); alerts.push('Reported dizziness at check-in.'); }
    return {
      color: 'red',
      headline: 'No workout today: just breathing, and tell a parent',
      reasons: [...reasons, 'Tell a parent or another grown-up how you feel. If it is more than tired muscles, a parent decides about the doctor, not the app.', 'Two minutes of slow breathing still counts as your day. Nothing else today.'],
      blocked: [...blocked],
      blockedWhy,
      offer: { templateId: 'easy', name: 'Just breathing', kind: 'recovery', reduced: true },
      foundations: 'no',
      loadToday,
      loadYesterday,
      hardStreak: streak,
      strengthDue: false,
      hugeDay: isHugeDay(logs, day),
      alerts
    };
  }

  // Is today a strength day? A full day off since the last strength workout, and under the weekly number.
  const done = sessions.filter((x) => x.status === 'done');
  const strengthDone = done.filter((x) => x.kind === 'strength' && x.day <= day).sort((a, b) => b.day.localeCompare(a.day));
  const lastStrength = strengthDone[0];
  const daysSinceStrength = lastStrength ? daysBetween(lastStrength.day, day) : Infinity;
  const weekStart = addDays(day, -6);
  const inWindow = strengthDone.filter((x) => x.day >= weekStart && x.day < day);
  const strengthThisWeek = inWindow.length;
  const cap = settings.strengthDaysPerWeek;
  const strengthDue = daysSinceStrength >= 2 && strengthThisWeek < cap;

  const huge = isHugeDay(logs, day);
  const noEnergy = checkIn?.energy === 1;
  const verySore = checkIn?.soreness === 'alot';
  const wornOut = noEnergy || verySore;
  if (todayLogs.some((l) => l.tournament)) alerts.push('Tournament or two-game day logged.');
  if (ratio >= 1.5) alerts.push('Sports load this week is more than 1.5 times the four-week average.');
  if (streak >= 6) alerts.push(`${streak} hard sport days in a row with no easier day.`);

  // The strength workout to use: A and B take turns.
  const otherStrength = lastStrength?.templateId === 'strength-a' ? { kind: 'strength' as SessionKind, templateId: 'strength-b', name: 'Strength B' } : { kind: 'strength' as SessionKind, templateId: 'strength-a', name: 'Strength A' };
  const strength = input.planned && input.planned.kind === 'strength' ? input.planned : otherStrength;
  const between = input.between ?? { kind: 'coordination' as SessionKind, templateId: 'coordination', name: 'Quick feet' };
  const LIGHT = { templateId: 'light', name: 'Short gentle workout', kind: 'light' as SessionKind, reduced: true };
  const CORE = { templateId: 'core', name: 'Core and ankles', kind: 'light' as SessionKind, reduced: false };
  const HUGE_WHY = 'Today was a huge sport day (a tournament, two games or more, or a game and a hard practice).';

  let color: ReadinessColor = 'green';
  let offer: Readiness['offer'];
  let foundations: Readiness['foundations'] = 'yes';

  if (strengthDue) {
    if (huge) {
      // The one kind of sport day that takes the place of a strength workout.
      color = 'yellow';
      reasons.push(`${HUGE_WHY} That is the only kind of sport day that takes the place of a strength workout. So today is the Short gentle workout, and the strength workout waits for tomorrow.`);
      offer = LIGHT;
    } else if (wornOut) {
      // How he feels does not cancel a strength day; it makes it the shorter one, and a parent is told.
      color = 'yellow';
      reasons.push(`You said you ${noEnergy ? 'have no energy' : 'are very sore'}. It is still a strength day. So you do the shorter one: each move just once. A parent can see this answer.`);
      alerts.push(`Answered "${noEnergy ? 'no energy' : 'very sore'}" on a strength day. Got the shorter strength workout (each move once).`);
      offer = { templateId: strength.templateId, name: strength.name, kind: strength.kind, reduced: true };
    } else {
      reasons.push('Today is a strength day.');
      if (loadToday >= BIG_DAY) reasons.push('Today was a hard sport day. One hard day does not change your workout. You still do the real one.');
      else if (todayLogs.length > 0 && loadToday < 2) reasons.push('Messing around (shooting around, playing catch) is not a workout, so today is still a normal day.');
      else if (todayLogs.length > 0) reasons.push('What you did today was not a hard sport day (that takes an hour or more of hard playing). Today is a normal day.');
      if (checkIn?.energy === 2) reasons.push('Low energy does not change your workout. Start the warm-up and go from there.');
      if (checkIn && checkIn.sleep <= 2) reasons.push('You did not sleep well. You still do the workout. Tonight, get a good sleep.');
      if (checkIn?.soreness === 'some') reasons.push('A little sore is normal when you play a sport. It does not change your workout.');
      if (reasons.length === 1 && todayLogs.length === 0) reasons.push('You feel fresh, slept okay, and you added no sport today.');
      offer = { templateId: strength.templateId, name: strength.name, kind: strength.kind, reduced: false };
    }
  } else {
    // The day between strength workouts. Say why it is not a strength day, and when the next one is.
    const n = nextStrengthIn(strengthDone.map((x) => x.day), day, cap);
    const when = n === 1 ? 'tomorrow' : n === 2 ? 'the day after tomorrow' : `in ${n} days`;
    const lastSeven = strengthDone.filter((x) => x.day >= weekStart).length;
    if (daysSinceStrength === 0) reasons.push(`You already did your strength workout today. The next one is ${when}.`);
    else if (daysSinceStrength === 1 && n === 1) reasons.push('Strength was yesterday. Strength workouts get one day between them, so the next strength day is tomorrow.');
    else reasons.push(`You did ${lastSeven} strength workouts in the last seven days. The plan is ${cap} a week, so the next strength day is ${when}.`);
    const noJumps = blocked.has('legs') || blocked.has('jump');
    if (wornOut) {
      color = 'orange';
      reasons.push(noEnergy ? 'You have no energy today, and it is not a strength day. Five easy minutes and then rest.' : 'You are very sore, and it is not a strength day. A stretch and a good sleep tonight.');
      offer = { templateId: 'recovery', name: 'Five-minute stretch', kind: 'recovery', reduced: false };
      foundations = 'optional';
    } else if (huge) {
      color = 'yellow';
      reasons.push(`${HUGE_WHY} So today is the Short gentle workout.`);
      offer = LIGHT;
    } else if (noJumps) {
      // Quick feet and Shortstop Movement are all sprints and jumps. After a day full of those he does belly and back work instead.
      reasons.push(jumpsHeld ? `Hops, jumps and sprints are turned off for now, so it is Core and ankles instead of ${between.name}. It is real work for your belly and back, with no jumping.` : `You already ran and jumped a lot today, so it is Core and ankles instead of ${between.name}. It is real work for your belly and back, with no jumping.`);
      offer = CORE;
    } else {
      offer = { templateId: between.templateId, name: between.name, kind: between.kind, reduced: false };
    }
  }

  const headline = color === 'orange' ? 'Worn out today: just the five-minute stretch'
    : offer.templateId === 'light' ? 'A short gentle workout today'
    : offer.reduced ? 'A shorter strength workout today'
    : strengthDue && loadToday >= BIG_DAY ? 'Hard day, and still a real workout'
    : strengthDue ? 'Today is a strength day'
    : `${offer.name} today`;
  return { color, headline, reasons, blocked: [...blocked], blockedWhy, offer, foundations, loadToday, loadYesterday, hardStreak: streak, strengthDue, hugeDay: huge, jumpsHeld, alerts };
}

/**
 * How many days from this day until the next strength day, if he does none before then: the first day with a full
 * day off since the last strength workout and fewer than the weekly number in the six days before it.
 */
export function nextStrengthIn(strengthDays: Day[], day: Day, cap: number): number {
  const past = strengthDays.filter((d) => d <= day).sort();
  const last = past[past.length - 1];
  for (let n = 1; n <= 8; n++) {
    const d = addDays(day, n);
    const from = addDays(d, -6);
    if ((!last || daysBetween(last, d) >= 2) && past.filter((x) => x >= from && x < d).length < cap) return n;
  }
  return 8;
}

/** Pitch Smart rest days for ages 11 to 14. */
export function pitchRestDays(pitches: number): number {
  if (pitches <= 20) return 0;
  if (pitches <= 35) return 1;
  if (pitches <= 50) return 2;
  if (pitches <= 65) return 3;
  return 4;
}

function sumLoad(logs: SportsLog[], from: Day, to: Day): number {
  return logs.filter((l) => l.day >= from && l.day <= to).reduce((s, l) => s + logLoad(l), 0);
}

/** Days in a row with something done (any session, the Five-minute mini workout and Just breathing included) or a sport logged. */
export function chain(sessions: Session[], logs: SportsLog[], day: Day): { length: number; aliveToday: boolean } {
  const days = new Set([...sessions.filter((s) => s.status === 'done').map((s) => s.day), ...logs.map((l) => l.day)]);
  const aliveToday = days.has(day);
  let d = aliveToday ? day : addDays(day, -1);
  let n = 0;
  while (days.has(d)) { n += 1; d = addDays(d, -1); }
  return { length: n, aliveToday };
}

export const COLOR_WORDS: Record<ReadinessColor, string> = { green: 'Green', yellow: 'Yellow', orange: 'Orange', red: 'Red' };
