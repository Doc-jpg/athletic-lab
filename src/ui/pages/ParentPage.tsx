import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAthlete, useCheckIns, useExercises, useFlags, useMeta, useSessions, useSettings, useSportsLogs, useStatuses, useSupplements, useToday, useHabits, useClips, fmtDate, timeAgo } from '../hooks';
import { useMode } from '../mode';
import { GAME_VIDEO, videoChoices, videoWriteUps } from '../../engine/gamevideo';
import { ftEntries, ftStats, ftParentLine, ftTarget, FT_CHOICES } from '../../engine/freethrows';
import { FreeThrowBars } from '../components/FreeThrows';
import { db, saveSettings, setExerciseStatus, setParentPin, updateAthlete, clearAll } from '../../db/db';
import { loadDemo, removeDemo } from '../../data/demo';
import { addDays, newId, nowIso, DURATION_WORDS, INTENSITY_WORDS, type Load, type SupplementRecord } from '../../engine/types';
import { LOAD_WORDS, AREA_WORDS } from '../../data/exercises';
import { videosFor } from '../../data/videos';
import { Sheet, Confirm, useToast } from '../components/Sheet';
import { BackupPanel } from '../components/BackupPanel';
import { SyncCard } from '../components/SyncCard';
import { COLOR_WORDS, dayLoad } from '../../engine/readiness';
import { SportRow } from './TodayPage';

/**
 * Parent dashboard. Everything here is on the "What a parent can see" card Eli can read. Private
 * journal entries are not loaded on this screen at all.
 */
export function ParentPage() {
  const { mode } = useMode();
  const day = useToday();
  const athlete = useAthlete();
  const settings = useSettings();
  const sessions = useSessions();
  const logs = useSportsLogs();
  const checkIns = useCheckIns();
  const flags = useFlags();
  const exercises = useExercises();
  const statuses = useStatuses();
  const clips = useClips();
  const supplements = useSupplements();
  const toast = useToast();
  const [tab, setTab] = useState<'week' | 'exercises' | 'settings'>('week');
  const [pinNew, setPinNew] = useState('');
  const [supp, setSupp] = useState<Partial<SupplementRecord> | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const demoLoaded = useMeta('demoLoaded') === true;
  const deviceRole = useMeta('deviceRole');
  const habits = useHabits();
  if (mode !== 'parent') return <Navigate to="/settings" replace />;
  const name = athlete?.firstName ?? 'the athlete';
  if (!athlete) return <div className="col"><div className="row between"><h1>Parent view</h1><Link className="btn sm" to="/settings">Back</Link></div><div className="card"><p className="small">Waiting for the athlete's phone to sync its first records.</p></div><SyncCard full /></div>;

  const weekStart = addDays(day, -6);
  const weekSessions = sessions.filter((s) => s.day >= weekStart && s.status !== 'planned');
  const weekLogs = logs.filter((l) => l.day >= weekStart);
  const weekCheckIns = checkIns.filter((c) => c.day >= weekStart);
  const writeUps = videoWriteUps(checkIns);
  const ftAll = ftEntries(habits);
  const ftS = ftStats(habits, day, checkIns);
  const ftBestDay = ftAll.reduce((b, e) => (e.made / e.shots > b.made / b.shots ? e : b), ftAll[0] ?? { day, made: 0, shots: 1 });
  const open = flags.filter((f) => !f.acknowledgedAt);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const ack = async (id: string) => { await db.flags.update(id, { acknowledgedAt: nowIso(), acknowledgedBy: settings.parentName ?? 'parent' }); };
  const toggleLoad = async (exerciseId: string, load: Load) => {
    const cur = statuses.get(exerciseId);
    const has = cur?.approvedLoads.includes(load);
    const next = has ? (cur?.approvedLoads ?? []).filter((l) => l !== load) : [...(cur?.approvedLoads ?? []), load];
    await setExerciseStatus(exerciseId, { approvedLoads: next });
    toast.show(has ? `${LOAD_WORDS[load]} removed` : `${LOAD_WORDS[load]} approved`);
  };
  const formCheck = async (exerciseId: string, done: boolean) => {
    await setExerciseStatus(exerciseId, done ? { formCheckedAt: nowIso(), formCheckedBy: settings.parentName ?? 'parent' } : { formCheckedAt: undefined, formCheckedBy: undefined, approvedLoads: [] });
  };
  const saveSupp = async () => {
    if (!supp?.name || !supp.dose || !supp.schedule || !supp.recommendedBy) { toast.show('Name, dose, schedule and who recommended it are all needed.'); return; }
    const ts = nowIso();
    const rec: SupplementRecord = { id: supp.id ?? newId(), name: supp.name, dose: supp.dose, schedule: supp.schedule, recommendedBy: supp.recommendedBy, startedAt: supp.startedAt ?? day, active: supp.active ?? true, reminder: supp.reminder ?? true, createdBy: 'parent', createdAt: supp.createdAt ?? ts, updatedAt: ts };
    await db.supplements.put(rec);
    setSupp(null);
  };

  return (
    <div className="col">
      <div className="row between"><h1>Parent view</h1><Link className="btn sm" to="/settings">Back</Link></div>
      {deviceRole === 'parent' && <div className="banner info small">This is the parent copy. {name} checks in and trains on his own phone; {settings.sync?.enabled ? 'his records arrive here on their own.' : 'his records arrive here as a parent pack (Settings tab, Backup, Restore or merge).'}</div>}
      <div className="btn-grid cols-3">
        <button className={`btn ${tab === 'week' ? 'primary' : ''}`} onClick={() => setTab('week')}>This week</button>
        <button className={`btn ${tab === 'exercises' ? 'primary' : ''}`} onClick={() => setTab('exercises')}>Exercises</button>
        <button className={`btn ${tab === 'settings' ? 'primary' : ''}`} onClick={() => setTab('settings')}>Settings</button>
      </div>

      {tab === 'week' && (
        <>
          {open.length > 0 ? (
            <div className="card" style={{ borderLeft: '4px solid var(--red)' }}>
              <h3>Alerts</h3>
              <div className="list mt">{open.map((f) => <div key={f.id} className="item"><div className="grow"><div className="title">{f.text}</div><div className="sub">{fmtDate(f.day)} · {f.kind}</div></div><button className="btn sm" onClick={() => ack(f.id)}>Seen</button></div>)}</div>
              <p className="small muted mt">Pain, illness or dizziness: the app stopped the workout and told {name} to tell you. What happens next is your call and, if needed, a doctor's.</p>
            </div>
          ) : <div className="banner green small">No open alerts.</div>}
          <div className="card">
            <h3>Last 7 days</h3>
            <div className="list mt">
              {days.map((d) => {
                const ss = weekSessions.filter((s) => s.day === d);
                const ls = weekLogs.filter((l) => l.day === d);
                const c = weekCheckIns.find((x) => x.day === d);
                const load = dayLoad(logs, d);
                return (
                  <div key={d} className="item" style={{ alignItems: 'flex-start' }}>
                    <div style={{ minWidth: 64 }}><strong>{fmtDate(d).replace(/,.*/, '')}</strong><div className="tiny muted">{d.slice(5)}</div></div>
                    <div className="grow small">
                      {c ? <div><span className={`pill ${c.color}`}>{COLOR_WORDS[c.color]}</span> energy {c.energy}/5, sleep {c.sleep}/5{c.pain ? `, pain${c.painWhere ? ` (${c.painWhere})` : ''}` : ''}{c.sick ? ', sick' : ''}{c.dizzy ? ', dizzy' : ''}{c.creatine !== undefined ? <> · creatine <strong>{c.creatine ? 'yes' : 'no'}</strong>, vitamin <strong>{c.multivitamin ? 'yes' : 'no'}</strong></> : ''}{c.gameVideo ? <span data-video={d}> · game video <strong>{GAME_VIDEO.parent[c.gameVideo]}</strong>{c.gameVideo === 'watched' && c.gameVideoNotes?.game ? ` (${c.gameVideoNotes.game}; takeaways below)` : ''}</span> : ''}</div> : <div className="muted">No check-in</div>}
                      {ls.map((l) => <div key={l.id}>{l.sport}{l.tournament ? ' (tournament or two games)' : ''}{l.pitched ? ` pitched${l.pitchCount ? ` ${l.pitchCount}` : ''}` : l.heavyThrowing ? ', lots of throwing' : ''}{l.heavyRunning ? ', lots of running' : ''} · {DURATION_WORDS[l.duration]}, {INTENSITY_WORDS[l.intensity] ?? l.intensity}</div>)}
                      {ss.map((s) => <div key={s.id}><Link to={`/sessions/${s.id}`}>{s.templateName}</Link> · {s.status}{s.overallDifficulty ? `, felt ${['', 'easy', 'pretty easy', 'okay', 'hard', 'very hard'][s.overallDifficulty]}` : ''}{s.note ? ` · "${s.note}"` : ''}</div>)}
                      {c?.strengthDay && !ss.some((s) => s.kind === 'strength' && s.status === 'done') && <div data-owed={d} style={{ color: 'var(--red)' }}><strong>{d === day ? 'Strength day. The strength workout is not done yet.' : 'Strength day. No strength workout was done.'}</strong></div>}
                      {load > 0 && <div className="tiny muted">sport load {load}</div>}
                      {habits.some((h) => h.day === d && h.habit === 'scoop' && h.done) && <div className="tiny" style={{ color: 'var(--green)' }}>scooped the poop</div>}
                      {habits.some((h) => h.day === d && h.habit === 'shots' && h.done) && <div className="tiny muted">shots on the goal</div>}
                      {(() => { const ft = ftParentLine(habits, d, day, checkIns); return ft ? <div data-ft-day={d} className={ft.missed ? '' : 'tiny'} style={{ color: ft.missed ? 'var(--red)' : undefined }}>{ft.missed ? <strong>{ft.text}</strong> : ft.text}</div> : null; })()}
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="small muted mt">Strength workouts this week (Strength A or B, finished): {weekSessions.filter((s) => s.kind === 'strength' && s.status === 'done').length} of {settings.strengthDaysPerWeek} planned. Recovery or red days: {weekCheckIns.filter((c) => c.color === 'orange' || c.color === 'red').length}. Creatine taken {weekCheckIns.filter((c) => c.creatine).length} of {weekCheckIns.length} check-in days, multivitamin {weekCheckIns.filter((c) => c.multivitamin).length} of {weekCheckIns.length}. Poop scooped on {habits.filter((h) => h.habit === 'scoop' && h.done && h.day >= weekStart && h.day <= day).map((h) => fmtDate(h.day).replace(/,.*/, '')).join(', ') || 'no day'} this week (due Monday and Thursday evenings).</p>
          </div>
          {ftAll.length > 0 && (
            <div className="card" data-testid="free-throws">
              <h3>Free throws</h3>
              <p className="small muted">{name} shoots them, counts the ones that go in, and puts the number in. The app cannot see the shots, so the number is his word. Each day is in the week above.</p>
              <p className="small"><strong>Last {ftS.recent.length} {ftS.recent.length === 1 ? 'day' : 'days'} he shot: {ftS.recentMade} of {ftS.recentShots} went in ({Math.round((100 * ftS.recentMade) / Math.max(1, ftS.recentShots))} out of every 100).</strong> Best day: {ftBestDay.made} of {ftBestDay.shots} ({fmtDate(ftBestDay.day)}). Days shot: {ftS.count}. All free throws so far: {ftS.totalShots.toLocaleString('en-US')}.</p>
              <FreeThrowBars habits={habits} day={day} whose="His" />
            </div>
          )}
          {writeUps.length > 0 && (
            <div className="card" data-testid="video-writeups">
              <h3>Game video takeaways</h3>
              <p className="small muted">What {name} wrote after watching. The three questions change from one video to the next. The app does not grade these; they are for you to read and talk about.</p>
              <div className="list mt">
                {writeUps.slice(0, 12).map((w) => (
                  <div key={w.day} className="item" style={{ display: 'block' }}>
                    <div className="title">{w.notes.game} <span className="small muted">· written {fmtDate(w.day)}</span></div>
                    {w.notes.answers.map((a) => <div key={a.q} className="small mt"><div className="muted">{a.q}</div><div>{a.a}</div></div>)}
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="card">
            <h3>Progress</h3>
            <p className="small">{sessions.filter((s) => s.status === 'done' && s.kind !== 'foundations').length} sessions total, {sessions.filter((s) => s.status === 'done' && s.kind === 'foundations').length} Five-minute mini workouts. <Link to="/progress">Full progress page</Link> (same one {name} sees).</p>
          </div>
        </>
      )}

      {tab === 'exercises' && (
        <>
          <div className="banner info small">Videos: most moves have a demonstration that plays inside the app. The best demo is a ten-second clip of {name} doing it right: open any exercise (tap its name, or find it under Workouts) and use "Add a clip of him". {clips.length ? `${clips.length} clip${clips.length === 1 ? '' : 's'} so far.` : 'No clips yet.'}{settings.sync?.enabled ? '' : ' Clips need the phones linked first.'}</div>
          <div className="banner info small">Form check: you watched the first reps and the movement looked right. A weighted exercise stays out of workouts until it is checked. Approving 5 lb or 10 lb only lets {name} pick that weight; the app never raises it on its own.</div>
          {(Object.keys(AREA_WORDS) as Array<keyof typeof AREA_WORDS>).map((area) => {
            const list = exercises.filter((e) => e.area === area && !e.archived && (e.needsFormCheck || e.loads.length > 1 || e.level !== 'beginner'));
            if (!list.length) return null;
            return (
              <div key={area} className="card">
                <h3>{AREA_WORDS[area]}</h3>
                <div className="list mt">
                  {list.map((e) => {
                    const st = statuses.get(e.id);
                    return (
                      <div key={e.id} className="item" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
                        <div className="row between"><Link to={`/exercises/${e.id}`}><strong>{e.name}</strong></Link><span className="row" style={{ gap: 6 }}>{clips.some((c) => c.exerciseId === e.id) && <span className="pill green">clip</span>}{videosFor(e.id).length > 0 && <span className="pill">▶ demo</span>}<span className="pill">{e.level}</span></span></div>
                        <div className="chips">
                          {(e.needsFormCheck || e.loads.length > 1) && <button className={`chip sm ${st?.formCheckedAt ? 'on' : ''}`} onClick={() => formCheck(e.id, !st?.formCheckedAt)}>{st?.formCheckedAt ? `Form checked ${timeAgo(st.formCheckedAt)}` : 'Mark form checked'}</button>}
                          {e.loads.filter((l) => l !== 'body').map((l) => <button key={l} className={`chip sm ${st?.approvedLoads.includes(l) ? 'on' : ''}`} disabled={!st?.formCheckedAt} onClick={() => toggleLoad(e.id, l)}>{LOAD_WORDS[l]}</button>)}
                          <button className={`chip sm ${st?.disabled ? 'red on' : ''}`} onClick={() => setExerciseStatus(e.id, { disabled: !st?.disabled })}>{st?.disabled ? 'Turned off' : 'Turn off'}</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
          <p className="small muted">Beginner bodyweight exercises are always on and are not listed here.</p>
        </>
      )}

      {tab === 'settings' && (
        <>
          <SyncCard full />
          <div className="card">
            <h3>Training</h3>
            <div className="switch"><div><strong>Strength days per week</strong><div className="small muted">Two or three. Only Strength A and Strength B count. Any day he opens the app with a day off since the last one is a strength day until this number is reached. The only sport day that takes its place is a huge one (a tournament, two games, or a game and a hard practice). A little sore, low energy or short sleep does not change it. "No energy" or "very sore" makes it the shorter strength workout and shows up here as a warning. Pain, sick or dizzy still stops everything. The days between are Quick feet, Shortstop Movement or Core and ankles. This setting is per device, so set it on his.</div></div><div className="row"><button className={`btn sm ${settings.strengthDaysPerWeek === 2 ? 'primary' : ''}`} onClick={() => saveSettings({ strengthDaysPerWeek: 2 })}>2</button><button className={`btn sm ${settings.strengthDaysPerWeek === 3 ? 'primary' : ''}`} onClick={() => saveSettings({ strengthDaysPerWeek: 3 })}>3</button></div></div>
            <div className="switch"><div><strong>Hold hops, jumps and sprints</strong><div className="small muted">Off is normal. Turn this on if an ankle, knee or shin is bothering him, or a doctor or trainer has told him to stay off jumping. Every hop, jump and sprint comes out of every workout until you turn it off again: the quick little hops, soft landings and sprint starts at the start of strength days, and Quick feet and Shortstop Movement (he gets Core and ankles on those days). Squats, calf raises, toe lifts and the rest of the strength moves stay in. The app does not decide when he is ready to jump again. This setting is per device, so set it on his.</div></div><input type="checkbox" aria-label="Hold hops, jumps and sprints" checked={!!settings.holdJumps} onChange={(e) => saveSettings({ holdJumps: e.target.checked })} /></div>
            <div className="switch" style={{ display: 'block' }}><div><strong>Free throws each day</strong><div className="small muted">How many he shoots each day on the My jobs card. He picked 50. He counts the ones that go in and puts the number in; you see it next to each day, and "NOT shot" on a day with nothing. Two days in a row with nothing sends you one alert. A day he says he cannot shoot (ice, rain, away with no goal) and a sick or hurt day do not count against him. Raise the number when 50 has become easy to get done, not as a punishment. This setting is per device, so set it on his.</div><div className="row mt" style={{ gap: 8, flexWrap: 'wrap' }} data-testid="ft-target">{[0, ...FT_CHOICES].map((n) => <button key={n} className={`btn sm ${ftTarget(settings) === n ? 'primary' : ''}`} aria-label={n === 0 ? 'Free throws off' : `${n} free throws a day`} onClick={() => saveSettings({ freeThrows: n })}>{n === 0 ? 'Off' : n}</button>)}</div></div></div>
            <div className="switch"><div><strong>Ask about the basketball game video</strong><div className="small muted">Every day from November 1 through February 15, his daily questions ask: "{videoChoices()[0].label}" / "{videoChoices()[1].label}" / "{videoChoices()[2].label}" When he picks "watched" he has to name the game and answer three written questions before he can save: one about his takeaways and two that rotate (what he did great, what he could have done better, which teammate stood out and why, and so on). After he has written about a game, the sentences ask about a newer video. His answer shows next to each day on the Week tab and what he wrote shows under "Game video takeaways"; two "not watched" days in a row raise an alert. The app does not know when games are; it shows what he said. Coach has had the video up by the next morning, so "no new video" two days after a game is worth a look. This switch only changes the device you are holding, so set it on {name}'s device.</div></div><input type="checkbox" aria-label="Ask about the basketball game video" checked={settings.askGameVideo !== false} onChange={(e) => saveSettings({ askGameVideo: e.target.checked })} /></div>
            <div className="switch"><div><strong>Growth-spurt mode</strong><div className="small muted">Holds every progression and leans on balance and mobility while coordination catches up. Turn on when he shoots up; off a few weeks later.</div></div><input type="checkbox" checked={!!athlete.growthSpurtMode} onChange={(e) => updateAthlete({ growthSpurtMode: e.target.checked })} /></div>
            <div className="switch"><div><strong>Program start</strong><div className="small muted">{fmtDate(athlete.programStart)}. Phases count from here.</div></div><button className="btn sm" onClick={() => updateAthlete({ programStart: day })}>Restart today</button></div>
          </div>

          <div className="card">
            <h3>Reminders</h3>
            <div className="switch"><div><strong>Daily message</strong><div className="small muted">One fresh message a day on Today.</div></div><input type="checkbox" checked={settings.reminders.enabled} onChange={(e) => saveSettings({ reminders: { ...settings.reminders, enabled: e.target.checked } })} /></div>
            <div className="inline-fields">
              <div className="field"><label>Quiet from</label><input className="input" type="time" defaultValue={settings.reminders.quietStart} onBlur={(e) => saveSettings({ reminders: { ...settings.reminders, quietStart: e.target.value || '21:00' } })} /></div>
              <div className="field"><label>Quiet until</label><input className="input" type="time" defaultValue={settings.reminders.quietEnd} onBlur={(e) => saveSettings({ reminders: { ...settings.reminders, quietEnd: e.target.value || '07:00' } })} /></div>
            </div>
            <div className="field"><label>Do not repeat a message within (days)</label><input className="input" inputMode="numeric" defaultValue={settings.reminders.rotationDays} onBlur={(e) => saveSettings({ reminders: { ...settings.reminders, rotationDays: Math.max(1, parseInt(e.target.value, 10) || 7) } })} /></div>
            <div className="switch"><div><strong>Device notification while the app is open</strong><div className="small muted">Optional. iPhone only allows this for an installed app and only with permission. Nothing fires in the background.</div></div><input type="checkbox" checked={settings.reminders.deviceNotifications} onChange={async (e) => { const on = e.target.checked; if (on && typeof Notification !== 'undefined' && Notification.permission !== 'granted') { const p = await Notification.requestPermission().catch(() => 'denied'); if (p !== 'granted') { toast.show('Permission was not given.'); return; } } saveSettings({ reminders: { ...settings.reminders, deviceNotifications: on } }); }} /></div>
          </div>

          <div className="card">
            <h3>From a doctor (off by default)</h3>
            <p className="small muted">The app never suggests creatine, protein powder or any supplement. If a clinician recommended a specific product, dose and schedule, record it here; {name} sees it on Habits and cannot change it.</p>
            <div className="list mt">{supplements.map((s) => <div key={s.id} className="item"><div className="grow"><div className="title">{s.name}{s.active ? '' : ' (off)'}</div><div className="sub">{s.dose} · {s.schedule} · {s.recommendedBy}</div></div><button className="btn sm" onClick={() => setSupp(s)}>Edit</button></div>)}</div>
            <button className="btn block mt" onClick={() => setSupp({})}>Add a clinician-recommended record</button>
          </div>

          <div className="card">
            <h3>Parent PIN and name</h3>
            <div className="field"><label>Parent name</label><input className="input" defaultValue={settings.parentName ?? ''} onBlur={(e) => saveSettings({ parentName: e.target.value.trim() || undefined })} /></div>
            <div className="row"><input className="input grow" type="password" inputMode="numeric" placeholder="New 4 to 8 digit PIN" value={pinNew} onChange={(e) => setPinNew(e.target.value.replace(/\D/g, '').slice(0, 8))} /><button className="btn primary" disabled={pinNew.length < 4} onClick={async () => { await setParentPin(pinNew); setPinNew(''); toast.show('PIN changed'); }}>Change PIN</button></div>
            <p className="small muted mt">Forgot it later? There is no reset without erasing the app; keep a backup.</p>
          </div>

          <BackupPanel />

          <div className="card">
            <h3>Sample data and starting over</h3>
            <p className="small muted">Three weeks of made-up history, marked as sample, to see what Progress and the parent view look like before {name} has any. Remove it before his first real workout.</p>
            <div className="col mt">
              {demoLoaded ? <button className="btn block" onClick={async () => { const n = await removeDemo(db); toast.show(`Removed ${n} sample records`); }}>Remove the sample data</button> : <button className="btn block" onClick={async () => { await loadDemo(db); toast.show('Three weeks of sample data added'); }}>Add three weeks of sample data</button>}
              <button className="btn ghost sm" style={{ color: 'var(--danger)' }} onClick={() => setResetOpen(true)}>Erase everything on this phone</button>
            </div>
          </div>
          {resetOpen && <Confirm title="Erase everything?" text="Every workout, note and setting on this phone will be deleted, including the PIN. Make a backup first. This cannot be undone." yesLabel="Erase" danger onNo={() => setResetOpen(false)} onYes={async () => { await clearAll(); window.location.hash = '#/setup'; window.location.reload(); }} />}
        </>
      )}

      {supp && (
        <Sheet title={supp.id ? 'Edit record' : 'Clinician-recommended record'} onClose={() => setSupp(null)} footer={<><button className="btn" onClick={() => setSupp(null)}>Cancel</button><button className="btn primary" onClick={saveSupp}>Save</button></>}>
          <div className="field"><label>Product (as the clinician named it)</label><input className="input" value={supp.name ?? ''} onChange={(e) => setSupp({ ...supp, name: e.target.value })} /></div>
          <div className="field"><label>Dose</label><input className="input" value={supp.dose ?? ''} onChange={(e) => setSupp({ ...supp, dose: e.target.value })} /></div>
          <div className="field"><label>Schedule</label><input className="input" value={supp.schedule ?? ''} onChange={(e) => setSupp({ ...supp, schedule: e.target.value })} placeholder="with breakfast" /></div>
          <div className="field"><label>Recommended by</label><input className="input" value={supp.recommendedBy ?? ''} onChange={(e) => setSupp({ ...supp, recommendedBy: e.target.value })} placeholder="Dr. …" /></div>
          <div className="switch"><strong>Active</strong><input type="checkbox" checked={supp.active ?? true} onChange={(e) => setSupp({ ...supp, active: e.target.checked })} /></div>
          <div className="switch"><strong>Show on {name}'s Habits page</strong><input type="checkbox" checked={supp.reminder ?? true} onChange={(e) => setSupp({ ...supp, reminder: e.target.checked })} /></div>
        </Sheet>
      )}
      {toast.el}
    </div>
  );
}
