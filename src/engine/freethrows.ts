/**
 * Free throws every day (2026-12-13).
 *
 * Deren: "Eli wants me to add shooting free throws to his daily reminders, like the creatine and the vitamin. I
 * initially suggested 100, then he suggested 50... He went zero out of four at the free throw line last game."
 * Then: "Encourage him. Give him tactics."
 *
 * The number is Eli's own (50). He shoots them, counts the ones that go in, and puts that number in. The app keeps
 * his numbers, compares him only with himself, and gives one thing to think about each day. It does not judge his
 * form: Coach has not taught a set way to shoot, but he says "routine" as the players walk up to the line, so the
 * app uses Coach's word. If Coach ever teaches a way to shoot, Coach's way wins. On the driveway the free throw line
 * is the expansion crack that runs across it (Deren, 2026-12-13); nothing is painted.
 *
 * Stored as one habit log a day (habit 'freethrows') with `made` and `shots`, or `cannot` for a day with no way to
 * shoot. Habit logs sync and back up like everything else.
 */
import type { CheckIn, Day, HabitLog, Settings } from './types';
import { addDays, daysBetween } from './types';

export const FT_DEFAULT = 50;
export const FT_CHOICES = [25, 50, 75, 100] as const;

/** How many free throws a day on this device. 0 means the job is off. Missing means 50. */
export function ftTarget(settings: Pick<Settings, 'freeThrows'>): number {
  return settings.freeThrows === undefined ? FT_DEFAULT : settings.freeThrows;
}

export interface FtEntry { day: Day; made: number; shots: number }

const isEntry = (h: HabitLog) => h.habit === 'freethrows' && h.done && typeof h.made === 'number' && typeof h.shots === 'number' && h.shots > 0;

/** Every day he put a number in, oldest first. */
export function ftEntries(habits: HabitLog[]): FtEntry[] {
  return habits.filter(isEntry).map((h) => ({ day: h.day, made: h.made!, shots: h.shots! })).sort((a, b) => a.day.localeCompare(b.day));
}

/** Did he say he had no way to shoot that day (ice, rain, away from home with no goal)? */
export function ftCannot(habits: HabitLog[], day: Day): boolean {
  return habits.some((h) => h.habit === 'freethrows' && h.day === day && !!h.cannot && !h.done);
}

const pct = (e: { made: number; shots: number }) => e.made / e.shots;

export interface FtStats {
  today?: FtEntry;
  cannotToday: boolean;
  /** The entry before today. */
  last?: FtEntry;
  /** His best day before today (most out of every 100). */
  best?: FtEntry;
  /** Up to his last seven entries, today included. */
  recent: FtEntry[];
  recentMade: number;
  recentShots: number;
  /** Days in a row with free throws shot, ending today (or yesterday when today is not in yet). A "cannot" day or a sick or hurt day does not break it. */
  streak: number;
  totalShots: number;
  totalMade: number;
  count: number;
  first?: Day;
}

export function ftStats(habits: HabitLog[], day: Day, checkIns: Array<Pick<CheckIn, 'day' | 'color'>> = []): FtStats {
  const all = ftEntries(habits).filter((e) => e.day <= day);
  const today = all.find((e) => e.day === day);
  const before = all.filter((e) => e.day < day);
  const last = before[before.length - 1];
  let best: FtEntry | undefined;
  for (const e of before) if (!best || pct(e) > pct(best)) best = e;
  const recent = all.slice(-7);
  const has = new Set(all.map((e) => e.day));
  const excused = (d: Day) => ftCannot(habits, d) || checkIns.some((c) => c.day === d && c.color === 'red');
  let streak = 0;
  let d = has.has(day) ? day : addDays(day, -1);
  for (let i = 0; i < 400; i++) {
    if (has.has(d)) streak++;
    else if (!excused(d)) break;
    d = addDays(d, -1);
    if (all.length && d < all[0].day) break;
  }
  return {
    today, cannotToday: ftCannot(habits, day), last, best, recent,
    recentMade: recent.reduce((n, e) => n + e.made, 0), recentShots: recent.reduce((n, e) => n + e.shots, 0),
    streak, totalShots: all.reduce((n, e) => n + e.shots, 0), totalMade: all.reduce((n, e) => n + e.made, 0), count: all.length, first: all[0]?.day
  };
}

const MILESTONES = [250, 500, 1000, 1500, 2000, 3000, 4000, 5000, 7500, 10000];

/**
 * What the app says back after he puts his number in. Plain and true: compared only with his own earlier days,
 * never with anyone else. A lower day is said plainly and without scolding.
 */
export function ftFeedback(s: FtStats): string[] {
  const t = s.today;
  if (!t) return [];
  const out: string[] = [];
  const same = (e: FtEntry) => e.shots === t.shots;
  if (!s.last) {
    out.push('That is your starting number. Now you have a number to beat.');
  } else if (t.made === t.shots) {
    out.push('You did not miss one.');
  } else if (s.best && pct(t) > pct(s.best)) {
    out.push(`That is your best so far. Your old best was ${s.best.made} of ${s.best.shots}.`);
  } else if (s.best && pct(t) === pct(s.best)) {
    out.push('That ties your best.');
  } else if (pct(t) > pct(s.last)) {
    out.push(same(s.last) ? `That is ${t.made - s.last.made} more than last time.` : `That is better than last time (${s.last.made} of ${s.last.shots}).`);
  } else if (pct(t) === pct(s.last)) {
    out.push('The same as last time. Shooting them every day is what moves the number.');
  } else {
    out.push(`${same(s.last) ? `That is ${s.last.made - t.made} fewer than last time.` : `That is lower than last time (${s.last.made} of ${s.last.shots}).`} Every shooter has days like that, and one day does not mean anything. You shot all ${t.shots}, and that is the part that makes you better.`);
  }
  if (s.streak >= 2) out.push(`${s.streak} days in a row.`);
  const before = s.totalShots - t.shots;
  const hit = MILESTONES.filter((m) => before < m && s.totalShots >= m).pop();
  if (hit) out.push(`You have now shot ${hit.toLocaleString('en-US')} free throws since you started.`);
  return out;
}

/** "Your first three days against your last three", shown only once there are six days and only when it went up. */
export function ftTrend(habits: HabitLog[], day: Day): string | undefined {
  const all = ftEntries(habits).filter((e) => e.day <= day);
  if (all.length < 6) return undefined;
  const sum = (xs: FtEntry[]) => Math.round((100 * xs.reduce((n, e) => n + e.made, 0)) / xs.reduce((n, e) => n + e.shots, 0));
  const first = sum(all.slice(0, 3));
  const lastThree = sum(all.slice(-3));
  if (lastThree <= first) return undefined;
  return `Your first three days: ${first} out of every 100 went in. Your last three days: ${lastThree} out of every 100. That is what practice does.`;
}

/**
 * Days in a row, right before today, with no free throws put in. A "cannot" day and a sick or hurt (red) day do not
 * count as missed and do not break the run. Only counts from his first entry on, so it cannot fire before he starts.
 */
export function ftMissedRun(habits: HabitLog[], day: Day, checkIns: Array<Pick<CheckIn, 'day' | 'color'>> = []): { run: number; days: Day[] } {
  const all = ftEntries(habits);
  const first = all[0]?.day;
  if (!first || first >= day) return { run: 0, days: [] };
  const has = new Set(all.map((e) => e.day));
  const days: Day[] = [];
  for (let i = 1; i <= daysBetween(first, day); i++) {
    const d = addDays(day, -i);
    if (has.has(d)) break;
    if (ftCannot(habits, d) || checkIns.some((c) => c.day === d && c.color === 'red')) continue;
    days.push(d);
  }
  return { run: days.length, days: days.reverse() };
}

/** The line for one day on Dad's page. Undefined before his first entry (nothing was being asked yet). */
export function ftParentLine(habits: HabitLog[], d: Day, today: Day, checkIns: Array<Pick<CheckIn, 'day' | 'color'>> = []): { text: string; missed: boolean } | undefined {
  const e = ftEntries(habits).find((x) => x.day === d);
  if (e) return { text: `free throws: ${e.made} of ${e.shots} went in`, missed: false };
  if (ftCannot(habits, d)) return { text: 'free throws: said he could not shoot (weather, or away with no goal)', missed: false };
  const first = ftEntries(habits)[0]?.day;
  if (!first || d < first || d > today) return undefined;
  if (checkIns.some((c) => c.day === d && c.color === 'red')) return { text: 'free throws: none (he said something hurt or he was sick)', missed: false };
  return d === today ? { text: 'free throws: not shot yet today', missed: false } : { text: 'free throws: NOT shot', missed: true };
}

export const FT_WHY = 'Nobody guards a free throw, and it is the same shot every time. That is why shooting them every day works. You drive to the basket, and players who drive get fouled, so you are going to shoot a lot of these in games.';

/** One thing to think about today. A different one each day; never the same one two days in a row. */
export const FT_FOCUS = [
  'Shoot in twos. Two shots, step back off the line, step up again, two more. That is how they come in a game.',
  'Routine. That is the word Coach says when you walk up to the line. Do the same things before every shot: feet, dribbles, one breath, eyes on the rim, shoot. Do not change it today.',
  'After every shot, keep your shooting hand up until the ball hits the rim or the net.',
  'Legs. Bend your knees on every shot and push up as you shoot. If you miss short two times in a row, bend your knees more. Do not push harder with your arm.',
  'Eyes. Pick one spot on the rim. Look at that spot before you shoot, and keep looking at it until the ball gets there.',
  'After a miss, change nothing. Do your routine and shoot the next one the same way.',
  'Feet. Toes just behind the crack, in the same place on every shot. Check them before you dribble.',
  'Breathe. One slow breath out before every shot.',
  'The last two shots are game shots. Say out loud: "Tie game. Two shots." Then say "routine", do your routine, and shoot them.',
  'If you have a workout today, shoot your free throws right after it, while you are still breathing hard. In a game you shoot them tired.'
];

export function ftFocus(day: Day): string {
  const n = Math.round(new Date(day + 'T12:00:00Z').getTime() / 86400000);
  return FT_FOCUS[((n % FT_FOCUS.length) + FT_FOCUS.length) % FT_FOCUS.length];
}

/** The whole method, for the "How to shoot them" sheet. */
export const FT_HOW: Array<{ title: string; text: string }> = [
  { title: 'Where', text: 'Shoot from the free throw line. On the driveway, the free throw line is the crack that goes straight across the driveway, the one you and Dad talked about. It is not painted. The crack is the line. Put your toes just behind it. Free throws in the gym before practice count too.' },
  { title: 'Shoot them in twos', text: 'Two shots. Step back off the line. Step up again. Two more. In a game you shoot two, not fifty in a row, so practice them two at a time.' },
  { title: 'Routine: do the same things before every shot', text: 'Coach says "routine" when you walk up to the line. This is what that word means: the same things, in the same order, at the same speed, before every shot. Here is one: put your feet in the same place, dribble three times, breathe out slowly once, look at the rim, shoot. Pick your own and then do not change it. When you shoot your 50 at home, say "routine" to yourself before each shot, the way Coach says it.' },
  { title: 'Use your legs', text: 'Bend your knees and push up as you shoot. The push comes from your legs. If you miss short two times in a row, bend your knees more. Do not push harder with your arm.' },
  { title: 'Eyes on one spot', text: 'Pick one spot on the rim, the front or the back. Look at that spot before you shoot, and keep looking at it until the ball gets there. Do not watch the ball fly.' },
  { title: 'Keep your hand up', text: 'After the ball leaves your hand, keep your shooting hand up, with your fingers pointing at the rim, until the ball hits the rim or the net.' },
  { title: 'After a miss', text: 'Change nothing. One miss does not mean your shot is wrong. Do your routine and shoot the next one the same way.' },
  { title: 'Count the ones that go in', text: 'Count out loud or in your head as you shoot. When you are done, put the real number in the app. A real number is the only kind that helps you.' },
  { title: 'Some days, shoot them tired', text: 'In a game you shoot free throws when you are out of breath. So on some days, shoot them right after your workout.' },
  { title: 'The last two are game shots', text: 'Before your last two shots, say out loud: "Tie game. Two shots." Then do your routine and shoot them.' },
  { title: 'If Coach teaches you a way to shoot', text: 'Do it Coach\'s way. This list is about how to practice. It does not change anything Coach tells you.' }
];
