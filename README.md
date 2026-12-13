# Athletic Lab (built for Eli)

A personal strength, mobility, athleticism and healthy-habits app for one young athlete. Offline-first web app for an iPhone home screen (Android works too), its own app next to Dugout Dad and Dugout Lab, never touching their data.

- **Live app:** https://doc-jpg.github.io/athletic-lab/ (iPhone: Safari, Share, Add to Home Screen; Android: Chrome, menu, Install app). Open it once online so it can store itself for offline use.
- **Code:** https://github.com/Doc-jpg/athletic-lab (every push to `main` redeploys through GitHub Actions).
- **Who sets it up:** the parent, once, on the athlete's phone (two minutes); then the app talks to the kid. A family link connects the parent's phone, and from then on everything syncs on its own (`docs/IPHONE_SETUP.md`).
- **Docs:** `docs/` (architecture, decisions and lessons, research with sources, roadmap, iPhone and parent setup, design principles, the original master prompt).

## What it does

1. **Daily readiness check-in** (sports played; how hard, in pictures: messing around, moving some, really playing, all out, and that one has no default; how long; throwing or pitching with a pitch count, heavy running, tournament; energy, sleep, soreness; pain, sick, dizzy). Thirty seconds. A driveway shoot-around scores nothing and never changes the day.
2. **Readiness engine** makes strength the default (2026-12-01). Any day with a full day off since the last Strength A or B, under the weekly number (3, or 2 if a parent sets it), is a strength day. Only a huge sport day takes its place: a tournament, two games or more, or a game plus a hard practice (day load 12 or more). One hard game, hard days in a row, low energy, short sleep and a little soreness do not change it. "No energy" or "very sore" on a strength day gives the shorter strength workout and tells a parent. Pain, sick or dizzy is red and stops everything. The day between is Quick feet or Shortstop Movement (taking turns), or Core and ankles after a day of hard running and jumping. Body-part blocks still apply: throwing and pitching rest the arm, hard running takes out extra jumps and sprints.
3. **Original exercise library** (72 exercises: warm-up, lower, upper, core, balance, coordination, shortstop movement, mobility, cooldown) with what each builds, why it matters beyond sports, steps, cues, common mistakes, when to skip, easier and harder versions, substitutes, an animated drawing, and for the 35 less-obvious moves a demonstration video that plays in the app (verified YouTube embeds, link-checked every three days) plus a slot for the family's own clips of Eli, uploaded from the parent view into a private bucket.
4. **Starter program:** Strength A, Strength B (since 2026-12-06 both start with a short fast block, quick little hops then soft landings or three-step sprint starts, and end with ankle strength: a calf raise and toe lifts), Shortstop Movement (infield footwork, lateral strength, hip mobility; for the days between strength workouts), Quick feet, Core and ankles, the Five-minute mini workout, the Short gentle workout, the Five-minute stretch, and the Just breathing (two minutes of breathing on a red day, so there is always something). Editable templates, never prescriptions.
   - **My jobs (daily):** creatine and multivitamin, the basketball game video in season, the dog poop schedule, and free throws every day (since 2026-12-13: he shoots 50, counts the ones that go in, and puts the number in; the app answers with his own numbers and one thing to think about).
5. **Progression** by phase (learn, build, refine, four-week blocks with a review week): a few reps, then a set, only after two easy completed sessions, never past the cap, never an automatic weight. Weights appear as a choice only after a parent form-checks and approves them per exercise.
6. **Workout player:** one exercise at a time, one tap per set, hold and rest timers, easier/harder swaps, pause, quick notes, and a Stop that treats pain, dizziness and illness as a parent matter.
7. **Journal, calendar and progress** against his own history only. **Badges** that are never taken away; **weekly missions** that simply expire.
8. **Habits:** water, meals, fruit and vegetables, sleep, play. No calories, no weight, no supplements by default (a parent can record a clinician's instruction).
9. **Parent mode** behind a PIN: alerts, the week, form checks and load approvals, strength days per week, growth-spurt mode, reminders and quiet hours, backups. Everything parent mode shows is listed on a card Eli can read; private journal notes stay private.
10. **Automatic sync** between the athlete's phone and the parent's phone through a family code (private notes and PINs never leave the phone), plus **backup** (ZIP with checksums), **parent pack**, restore with **merge** that never overwrites a newer record, three visual themes, a guided tour and an FAQ, and three weeks of sample data to explore.

## Run the checks

```
npm ci
npm test                      # 91 vitest tests incl. the prompt's acceptance tests
npm run build && node server.cjs
URL=http://localhost:4175/ node scripts/acceptance.cjs          # iPhone 13 walkthrough from an empty phone
DEVICE="Pixel 5" URL=http://localhost:4175/ node scripts/acceptance.cjs
```

Not medical advice. A guide for a healthy kid with a parent nearby; anything that hurts means stop and tell an adult.
