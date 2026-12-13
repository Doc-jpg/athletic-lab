import React, { useEffect, useState } from 'react';
import { useHabits, useToday, useCheckIns, fmtDate } from '../hooks';
import { saveFreeThrows, addFlag } from '../../db/db';
import { refreshRewards } from '../../engine/today';
import { ftStats, ftFeedback, ftTrend, ftFocus, ftMissedRun, ftEntries, FT_HOW, FT_WHY } from '../../engine/freethrows';
import type { HabitLog, Day } from '../../engine/types';
import { Sheet } from './Sheet';
import { Bars } from './Charts';

/** His last ten days as bars. The number under each bar is how many went in that day. */
export function FreeThrowBars({ habits, day, whose = 'Your' }: { habits: HabitLog[]; day: Day; whose?: string }) {
  const last = ftEntries(habits).filter((e) => e.day <= day).slice(-10);
  if (last.length < 2) return null;
  const top = Math.max(...last.map((e) => e.shots));
  return (
    <div className="mt">
      <div className="tiny muted">{whose} last {last.length} days. The number under each bar is how many went in.</div>
      <Bars values={last.map((e) => e.made)} labels={last.map((e) => String(e.made))} max={top} height={96} />
    </div>
  );
}

/**
 * The free throw job on the My jobs card (2026-12-13). He shoots them, counts the ones that go in, and puts the
 * number in. The app answers with his own numbers and one thing to think about. Nothing here scolds; two days in a
 * row with nothing put in tells a parent once.
 */
export function FreeThrowJob({ target, redDay }: { target: number; redDay: boolean }) {
  const day = useToday();
  const habits = useHabits();
  const checkIns = useCheckIns();
  const s = ftStats(habits, day, checkIns);
  const [entering, setEntering] = useState(false);
  const [text, setText] = useState('');
  const [how, setHow] = useState(false);
  const missed = ftMissedRun(habits, day, checkIns);
  useEffect(() => {
    if (missed.run === 2) addFlag({ day, kind: 'job-missed', text: `No free throws put in for two days in a row (${fmtDate(missed.days[0])} and ${fmtDate(missed.days[1])}).` }).catch(() => undefined);
  }, [missed.run, day]);
  useEffect(() => { setEntering(false); setText(''); }, [day]);

  const n = /^\d{1,3}$/.test(text.trim()) ? Number(text.trim()) : NaN;
  const shots = s.today?.shots ?? target;
  const valid = Number.isFinite(n) && n >= 0 && n <= shots;
  const save = async () => { if (!valid) return; await saveFreeThrows(day, { made: n, shots }); setEntering(false); setText(''); refreshRewards(day).catch(() => undefined); };
  const done = !!s.today;
  const howLink = <button className="link" onClick={() => setHow(true)}>How to shoot them</button>;

  return (
    <div className={`item ${done ? 'on' : ''}`} style={{ display: 'block' }} data-job="free-throws">
      <div className="title">{done ? '✓ ' : ''}Shoot {target} free throws</div>
      {entering ? (
        <div className="mt">
          <label className="small" htmlFor="ft-made"><strong>How many of your {shots} went in?</strong> Put in the real number. A real number is the only kind that helps you.</label>
          <input id="ft-made" className="input mt" style={{ fontSize: 28, textAlign: 'center' }} inputMode="numeric" pattern="[0-9]*" autoFocus aria-label="How many went in" placeholder={`0 to ${shots}`} value={text} onChange={(e) => setText(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
          {text !== '' && !valid && <div className="small" style={{ color: 'var(--red)' }}>Put in a number from 0 to {shots}.</div>}
          <div className="row mt" style={{ gap: 8 }}>
            <button className="btn" onClick={() => { setEntering(false); setText(''); }}>Cancel</button>
            <button className="btn primary grow" disabled={!valid} onClick={save}>{valid ? `Save: ${n} of ${shots} went in` : 'Save'}</button>
          </div>
        </div>
      ) : done ? (
        <>
          <div className="small"><strong>Today: {s.today!.made} of {s.today!.shots} went in.</strong> {ftFeedback(s).join(' ')}</div>
          {ftTrend(habits, day) && <div className="small mt">{ftTrend(habits, day)}</div>}
          {s.count >= 2 && <div className="tiny muted mt">Your best day: {(() => { const b = !s.best || s.today!.made / s.today!.shots >= s.best.made / s.best.shots ? s.today! : s.best; return `${b.made} of ${b.shots} (${fmtDate(b.day)})`; })()}. Your last {s.recent.length} days together: {s.recentMade} of {s.recentShots}. All your free throws so far: {s.totalShots.toLocaleString('en-US')}.</div>}
          <FreeThrowBars habits={habits} day={day} />
          <div className="small muted mt"><button className="link" onClick={() => { setText(String(s.today!.made)); setEntering(true); }}>Change my number</button> · {howLink}</div>
        </>
      ) : s.cannotToday ? (
        <div className="small muted">Your answer: <strong>I cannot shoot today</strong>. That is okay. Shoot them tomorrow. <button className="link" onClick={() => saveFreeThrows(day, null)}>Change my answer</button></div>
      ) : redDay ? (
        <div className="small muted">You said something hurts or you feel sick today. No free throws today. Rest, and tell a parent.</div>
      ) : (
        <>
          <div className="small"><strong>Not shot yet today.</strong> Shoot {target}, count the ones that go in, then put the number in here.{s.last ? ` Last time: ${s.last.made} of ${s.last.shots}.` : ''}{s.best && s.last && s.best.day !== s.last.day ? ` Your best: ${s.best.made} of ${s.best.shots}.` : ''}</div>
          <div className="banner info small mt" data-ft="focus"><strong>One thing to think about today:</strong> {ftFocus(day)}</div>
          <button className="btn primary block mt" onClick={() => setEntering(true)}>I shot my {target}. Put in how many went in</button>
          <button className="btn block mt" onClick={() => saveFreeThrows(day, 'cannot')}>I cannot shoot today (ice or rain, or I am away from home and there is no goal)</button>
          <div className="small muted mt">{howLink}</div>
        </>
      )}
      {how && (
        <Sheet title="How to shoot your free throws" onClose={() => setHow(false)} footer={<button className="btn primary block" onClick={() => setHow(false)}>Close</button>}>
          <p>{FT_WHY}</p>
          <div className="list mt">
            {FT_HOW.map((h) => (
              <div key={h.title} className="item" style={{ display: 'block' }}>
                <div className="title">{h.title}</div>
                <div className="small">{h.text}</div>
              </div>
            ))}
          </div>
          <p className="small muted mt">To compare: NBA players, all of them together, make about 39 of every 50 free throws in games. The app only compares you with your own earlier days.</p>
        </Sheet>
      )}
    </div>
  );
}
