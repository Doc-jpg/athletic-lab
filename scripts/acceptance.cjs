/* Eli's Athletic Lab acceptance walkthrough on an iPhone-sized browser, from an empty phone.
   Run: node server.cjs  (in another terminal)  then  URL=http://localhost:4175/ node scripts/acceptance.cjs
   DEVICE="Pixel 5" runs the same walk as an Android phone. */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const URL = process.env.URL || 'http://localhost:4175/';
const fails = [];
function expect(label, got, want) { if (JSON.stringify(got) !== JSON.stringify(want)) { fails.push(`${label}: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); console.log('  !! MISMATCH', label, JSON.stringify(got), 'want', JSON.stringify(want)); } else console.log('  ok', label); }
const shotsDir = path.join(__dirname, 'shots');
fs.mkdirSync(shotsDir, { recursive: true });
const shot = (page, name) => page.screenshot({ path: path.join(shotsDir, `${name}.png`), fullPage: false });

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices[process.env.DEVICE || 'iPhone 13'], acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { console.log('PAGEERROR', e.message); fails.push('pageerror ' + e.message); });
  const settle = (ms = 350) => page.waitForTimeout(ms);
  const body = () => page.locator('body').innerText();

  // --- Setup (three steps) ---
  console.log('Setup');
  await page.goto(URL);
  await page.waitForSelector('text=whose device is this?');
  expect('setup speaks to the parent first', /for the parent/i.test(await body()), true);
  await page.click('text=My athlete\'s device');
  await page.waitForSelector('text=the athlete and you');
  await page.fill('input[placeholder="First name"]', 'Eli');
  await page.fill('input[placeholder="2014"]', '2014');
  await page.fill('input[placeholder="Dad"]', 'Dad');
  await page.fill('input[aria-label="Parent PIN"]', '7101');
  await page.fill('input[aria-label="Parent PIN again"]', '7101');
  await page.click('role=button[name="Done. Hand it over"]');
  await page.waitForSelector('text=your own phone');
  const codeText = await page.locator('strong.mono').innerText();
  expect('family code shown to the parent', /^[A-Z2-9]{5}-[A-Z2-9]{5}-[A-Z2-9]{5}-[A-Z2-9]{5}$/.test(codeText), true);
  const FAMILY_CODE = codeText;
  await page.click('role=button[name="Done. Hand it over"]');
  await page.waitForSelector('text=Hey Eli, this is yours');
  expect('PIN is never shown on screen', /7101/.test(await body()), false);
  await page.click('text=Dark with lime');
  await page.click('role=button[name="Skip the tour"]');
  await page.waitForSelector('text=Hey Eli');
  await page.waitForSelector('text=Take the tour');
  expect('tour offered once', /Take the tour/.test(await body()), true);
  await page.click('role=button[name="Not now"]');
  await shot(page, '01_today_fresh');
  expect('theme applied', await page.evaluate(() => document.documentElement.getAttribute('data-theme')), 'pro');
  expect('start needs the questions first', /Answer the questions, then start/.test(await body()), true);
  // --- My jobs: the poop schedule ---
  console.log('My jobs');
  let t = await body();
  expect('jobs card is on Today', /My jobs/i.test(t) && /Scoop the dog poop/.test(t), true);
  expect('jobs card knows the schedule', /(Scoop day|Tomorrow is a scoop day|Next scoop day|missed)/.test(t), true);
  await page.click('role=button[name="✓ Scooped it"]');
  await settle();
  expect('scooped it is recorded', /Scooped today\. Done\./.test(await body()), true);
  expect('the free throw job is on the card', /Shoot 50 free throws/.test(await body()), true);

  // --- 2026-11-08: a driveway shoot-around must not change the day ---
  console.log('Check-in with a shoot-around');
  await page.click('role=button[name="Answer the questions"]');
  await page.waitForSelector('text=How are you today, Eli?');
  await page.click('text=+ Basketball');
  expect('effort question comes first and in pictures', /How hard were you going\?/.test(await body()) && /Shooting around in the driveway/.test(await body()), true);
  expect('save waits for the effort answer', await page.locator('role=button[name="Save my answers"]').isDisabled(), true);
  await page.click('[data-testid="effort"] >> text=Messing around');
  expect('messing around explains itself', /does not change your workout/.test(await body()), true);
  await shot(page, '01b_checkin_effort');
  // 2026-11-18: in basketball season the daily questions ask about the game video, three sentences, no default.
  const md = (() => { const d = new Date(); return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  const inSeason = md >= '11-01' || md <= '02-15';
  const video = page.locator('[data-ask="game-video"]');
  expect('game video is asked only in basketball season', (await video.count()) === 1, inSeason);
  if (inSeason) {
    expect('game video has three sentences to pick from', await video.locator('button').count(), 3);
    expect('save waits for the game video answer', await page.locator('role=button[name="Save my answers"]').isDisabled(), true);
    expect('game video says it is up by the next morning', /by the morning after a game/.test(await video.innerText()), true);
    await video.getByRole('button', { name: 'There is a game video and I have not watched all of it.' }).click();
    expect('not watched says to watch it today', /Watch all of it today/.test(await video.innerText()), true);
    await video.scrollIntoViewIfNeeded();
    await shot(page, '01c_checkin_game_video');
  }
  await page.click('role=button[name="Save my answers"]');
  await page.waitForSelector('text=You answered today');
  await settle();
  t = await body();
  if (inSeason) {
    const job = page.locator('[data-job="game-video"]');
    expect('My jobs shows the game video is not watched yet', /Your answer: not watched yet/.test(await job.innerText()), true);
    expect('and gives him the way to change it', await job.getByRole('button', { name: 'I watched all of it. Write my takeaways' }).count(), 1);
  }
  expect('shoot-around: it is a strength day', /Today is a strength day/.test(t), true);
  expect('shoot-around: the planned strength workout is offered', /Strength A/.test(t), true);

  // --- Acceptance 4: heavy throwing day check-in ---
  console.log('Check-in with pitching');
  await page.click('role=button[name="Change my answers"]');
  await page.waitForSelector('text=How are you today, Eli?');
  await page.click('text=+ Baseball');
  await page.click('[data-testid="effort"] >> text=All out');
  await page.click('text=Pitched');
  await page.fill('input[placeholder="for example 42"]', '40');
  await page.click('role=button[name="Creatine"]');
  await page.click('role=button[name="Multivitamin"]');
  if (inSeason) {
    expect('his earlier game video answer is still picked', /✓ There is a game video and I have not watched all of it\./.test(await video.innerText()), true);
    // 2026-11-18 (later): "watched" is more than a checkbox. He names the game and answers three written questions.
    await video.getByRole('button', { name: 'I watched all of the game video.' }).click();
    const write = page.locator('[data-ask="game-video-write"]');
    expect('watched opens three written questions', await write.locator('textarea').count(), 3);
    expect('the first one asks for his takeaways', /1\. What were your takeaways from this game\?/.test(await write.innerText()), true);
    expect('save waits until he has written', await page.locator('role=button[name="Save my answers"]').isDisabled(), true);
    await write.getByLabel('Which game was it').fill('Heartland');
    const boxes = write.locator('textarea');
    await boxes.nth(0).fill('We got beat on the boards and I was slow getting back.');
    await boxes.nth(1).fill('idk');
    await boxes.nth(2).fill('I should have boxed out on free throws.');
    expect('one word is not an answer', await page.locator('role=button[name="Save my answers"]').isDisabled(), true);
    await boxes.nth(1).fill('My passes to the post in the second quarter.');
    expect('written answers unlock save', await page.locator('role=button[name="Save my answers"]').isDisabled(), false);
    await write.scrollIntoViewIfNeeded();
    await shot(page, '01d_game_video_takeaways');
  }
  await page.click('role=button[name="Save my answers"]');
  await page.waitForSelector('text=You answered today');
  await settle();
  t = await body();
  if (inSeason) expect('My jobs shows the game video watched and written about', /✓ Watch your basketball game video and write your takeaways[\s\S]*You watched Heartland and wrote your takeaways/.test(await page.locator('[data-job="game-video"]').innerText()), true);
  expect('2026-11-12: one hard sport day is still a real workout', /Hard day, and still a real workout/.test(t) && /One hard day does not change your workout/.test(t), true);
  expect('one hard day still offers the strength workout', /Today: Strength A/.test(t), true);
  await shot(page, '02a_hard_day_real_workout');
  // 2026-12-01: a little sore no longer changes a strength day.
  await page.click('role=button[name="Change my answers"]');
  await page.waitForSelector('text=How are you today, Eli?');
  await page.click('role=button[name="A little"]');
  await page.click('role=button[name="Save my answers"]');
  await page.waitForSelector('text=You answered today');
  await settle();
  t = await body();
  expect('2026-12-01: a little sore is still the real strength workout', /Hard day, and still a real workout/.test(t) && /Today: Strength A/.test(t), true);
  await page.click('text=Why this day');
  await settle();
  t = await body();
  expect('and the app says so in plain words', /A little sore is normal when you play a sport\. It does not change your workout\./.test(t), true);
  expect('the rule is written out for him', /Only a huge sport day takes the place of a strength workout/.test(t), true);
  await shot(page, '02b_a_little_sore_still_strength');
  await page.keyboard.press('Escape');
  await settle();
  expect('the sheet closes', await page.locator('text=Only a huge sport day takes the place').count(), 0);
  // Only a huge sport day takes the place of it: a tournament, or two games or more.
  await page.click('role=button[name="Change my answers"]');
  await page.waitForSelector('text=How are you today, Eli?');
  await page.click('text=+ Basketball');
  await page.click('[data-testid="effort"] >> text=Really playing');
  await page.click('role=button[name="Tournament, or two games or more today"]');
  await page.click('role=button[name="Save my answers"]');
  await page.waitForSelector('text=You answered today');
  await settle();
  t = await body();
  expect('2026-12-01: two games or more is the one day with the short gentle workout', /A short gentle workout today/.test(t), true);
  expect('arm blocked after pitching', /no extra arm or shoulder work/.test(t), true);
  expect('creatine and multivitamin attested on the check-in', /Creatine yes · Multivitamin yes/.test(t), true);
  expect('daily message shown', /Recovery|Hydration|Food|Sleep|Consistency|Confidence|Mobility|Challenge/.test(t), true);
  await shot(page, '02_today_checked_in');

  // --- Acceptance 1: complete a full workout ---
  console.log('Workout player');
  await page.click('role=button[name="Start"]');
  await page.waitForURL(/\/workout\//);
  await settle();
  t = await body();
  expect('light day session opened', /Short gentle workout · 1 of/.test(t), true);
  await shot(page, '03_player');
  const total = await page.locator('.progress-dots i').count();
  for (let i = 0; i < total; i++) {
    const sets = page.locator('.set-btn');
    const n = await sets.count();
    for (let k = 0; k < n; k++) {
      const label = await sets.nth(k).innerText();
      await sets.nth(k).click();
      if (/s$/.test(label.split('\n')[1] || '')) await page.click('role=button[name="Done early"]');
      await settle(120);
      const restSkip = page.locator('role=button[name="I am ready"]');
      if (await restSkip.count()) await restSkip.click();
    }
    if (i < total - 1) {
      // After the last set the player flashes Done and moves on by itself; wait for that, else skip.
      const moved = await page.waitForFunction((n) => /·\s*(\d+) of /.test(document.body.innerText) && Number(document.body.innerText.match(/·\s*(\d+) of /)[1]) === n, i + 2, { timeout: 3000 }).then(() => true).catch(() => false);
      if (!moved) await page.click('text=/Next ›|Skip this one ›/');
      await settle(150);
    }
    await settle(150);
  }
  expect('all exercises visited', await page.locator('.progress-dots i.on').count(), total);
  await page.click('role=button[name="Finish workout"]');
  await page.waitForSelector('text=How was it?');
  await page.click('role=button[name="Easy"]');
  await page.click('role=button[name="Yes"]');
  await page.fill('input[placeholder="Push-ups were easier today."]', 'Felt good, gentle day.');
  await page.click('role=button[name="Save my workout"]');
  await page.waitForURL(/\/sessions\//);
  await settle();
  t = await body();
  expect('session finished', /Finished/.test(t), true);
  expect('badges earned on the first workout', /Badge.*earned/.test(t), true);
  expect('note saved on the session', /Felt good, gentle day/.test(t), true);
  await shot(page, '04_session_summary');

  // --- Acceptance 1 (offline) and 2 (reopen, see yesterday / today) ---
  console.log('Offline');
  await page.goto(URL + '#/today');
  await page.waitForSelector('text=Hey Eli');
  await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller !== null, null, { timeout: 15000 }).catch(() => fails.push('service worker never took control'));
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('text=Hey Eli', { timeout: 15000 });
  t = await body();
  expect('offline: app opens and shows the finished session', /Short gentle workout done/.test(t), true);
  await page.click('a[href="#/journal"]');
  await page.waitForSelector('text=Journal');
  await page.fill('textarea', 'My legs were really tired after basketball.');
  await page.click('role=button[name="Save"]');
  await settle();
  expect('offline: journal note saved', /legs were really tired/.test(await body()), true);
  await page.click('a[href="#/workouts"]');
  await page.waitForSelector('text=Every exercise');
  await page.click('text=Chair squat');
  await page.waitForSelector('text=How to do it');
  expect('offline: exercise page with illustration', await page.locator('.figure svg').count(), 1);
  await shot(page, '05_exercise_offline');
  await ctx.setOffline(false);

  // --- Shortstop Movement on a huge sport day (yellow): offered the gate, one set each, no bound or hop ---
  console.log('Shortstop Movement');
  await page.goto(URL + '#/workouts');
  await page.waitForSelector('text=Every exercise');
  expect('Shortstop Movement is listed with the other sessions', /Shortstop Movement/.test(await body()), true);
  await page.click('text=Shortstop Movement');
  await page.waitForSelector('text=The app picked something else today');
  await page.click('role=button[name="Do it anyway"]');
  await page.waitForURL(/\/workout\//);
  await settle();
  t = await body();
  expect('shortstop session opened on a yellow day', /Shortstop Movement · 1 of/.test(t), true);
  const ssCount = await page.locator('.progress-dots i').count();
  expect('a two-game day drops the bound, the hop, the sprint starts and the hard leg move (15 items become 8)', ssCount, 8);
  expect('one set each on a yellow day', /Shorter today: each move just once/.test(t), true);
  // The workout player offers a Watch button on moves that have a demo (warm-ups do not); the sheet loads the embed only on tap.
  for (let k = 0; k < 6 && (await page.locator('role=button[name="▶ Watch it"]').count()) === 0; k++) { await page.click('text=/Next ›|Skip this one ›/'); await settle(); }
  expect('player has a Watch it button on a move with a demo', await page.locator('role=button[name="▶ Watch it"]').count(), 1);
  await page.click('role=button[name="▶ Watch it"]');
  await page.waitForSelector('text=Demonstrations play right here');
  expect('no YouTube iframe until a demo is tapped', await page.locator('iframe').count(), 0);
  await page.locator('.sheet button.btn.block').first().click();
  await page.waitForSelector('iframe');
  expect('tapping a demo loads the official embed', /youtube-nocookie\.com\/embed\//.test(await page.locator('iframe').first().getAttribute('src')), true);
  await shot(page, '05a_watch_sheet');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.sheet', { state: 'detached' });
  await page.click('role=button[name="Stop"]');
  await page.click('role=button[name="Out of time"]');
  await page.waitForURL(/\/sessions\//);
  await page.goto(URL + '#/exercises/ss-crossover');
  await page.waitForSelector('text=How to do it');
  expect('crossover page says why, for a shortstop', /ball in the hole/.test(await body()), true);
  expect('crossover page has its drawing', await page.locator('.figure svg').count(), 1);
  expect('crossover page has a Watch it card with the Ripken demo', /Watch it/i.test(await body()) && /Pivot Crossover/.test(await body()), true);
  expect('athlete view has no clip upload button', await page.locator('text=Add a clip of him').count(), 0);
  await shot(page, '05b_shortstop_crossover');
  await page.goto(URL + '#/progress');
  await page.waitForSelector('text=Progress');
  t = await body();
  expect('progress counts the workout', /workouts each week/i.test(t) && /\b1\s+WORKOUTS/i.test(t.replace(/\s+/g, ' ')), true);
  await shot(page, '06_progress');

  // --- Acceptance 6: pain stops recommendations ---
  console.log('Pain');
  await page.goto(URL + '#/today');
  await page.waitForSelector('text=You answered today');
  await page.click('role=button[name="Change my answers"]');
  await page.click('role=button[name="Something hurts"]');
  await page.fill('input[placeholder="for example right elbow"]', 'right elbow');
  await page.click('role=button[name="Save my answers"]');
  await settle();
  t = await body();
  expect('red day: the headline says just breathing, not nothing', /No workout today: just breathing, and tell a parent/.test(t), true);
  expect('red day: tell a parent', /Tell a parent/.test(t), true);
  await shot(page, '07_red_day');
  await page.click('a[href="#/workouts"]');
  await page.waitForSelector('text=Every exercise');
  await page.click('text=Just breathing');
  await page.waitForURL(/\/workout\//);
  await settle();
  t = await body();
  expect('gentle day is breathing plus an optional walk', /Just breathing · 1 of 2/.test(t) && /Slow belly breathing/.test(t), true);
  await page.click('role=button[name="Stop"]');
  await page.click('role=button[name="Out of time"]');
  await page.waitForURL(/\/sessions\//);
  await page.goto(URL + '#/today');
  await page.waitForSelector('text=You answered today');
  await page.click('a[href="#/workouts"]');
  await page.waitForSelector('text=Every exercise');
  await page.click('text=Strength A');
  await page.waitForSelector('text=Not today');
  expect('workouts list refuses a workout on a red day', /So no workout today/.test(await body()), true);
  await page.keyboard.press('Escape');

  // --- Acceptance 9: parent access, disclosed and authenticated ---
  console.log('Parent mode');
  await page.goto(URL + '#/settings');
  await page.waitForSelector('text=What Dad can see');
  t = await body();
  expect('visibility card lists what is shown and what is not', /Not shown:.*private/.test(t), true);
  await page.click('role=button[name="Open Dad\'s page"]');
  await page.fill('input[aria-label="PIN"]', '0000');
  await page.click('role=button[name="Unlock"]');
  await settle();
  expect('wrong PIN refused', /That is not it/.test(await body()), true);
  await page.fill('input[aria-label="PIN"]', '7101');
  await page.click('role=button[name="Unlock"]');
  await page.waitForURL(/\/parent/);
  await settle();
  t = await body();
  expect('parent sees the pain alert', /Reported pain/.test(t), true);
  expect('parent sees the week', /last 7 days/i.test(t), true);
  if (inSeason) {
    expect('parent sees the game video answer on the day', /game video watched \(Heartland; takeaways below\)/.test(await page.locator('[data-video]').last().innerText()), true);
    const ups = await page.locator('[data-testid="video-writeups"]').innerText();
    expect('parent reads what he wrote, with the questions', /Heartland/.test(ups) && /What were your takeaways from this game\?/.test(ups) && /We got beat on the boards/.test(ups) && /My passes to the post/.test(ups), true);
    await page.locator('[data-testid="video-writeups"]').scrollIntoViewIfNeeded();
    await shot(page, '06b_parent_video_takeaways');
  }
  expect('parent sees the creatine and vitamin answer', /creatine yes, vitamin yes/.test(t), true);
  await shot(page, '08_parent');
  await page.click('role=button[name="Exercises"]');
  await page.waitForSelector('text=One-arm row, hand on a chair');
  const rowCard = page.locator('.item', { hasText: 'One-arm row, hand on a chair' });
  expect('5 lb cannot be approved before a form check', await rowCard.getByRole('button', { name: '5 lb dumbbells' }).isDisabled(), true);
  await rowCard.getByRole('button', { name: 'Mark form checked' }).click();
  await settle();
  await rowCard.getByRole('button', { name: '5 lb dumbbells' }).click();
  await settle();
  expect('5 lb approved after the form check', /5 lb dumbbells approved/.test(await body()), true);
  await page.click('role=button[name="Settings"]');
  await page.waitForSelector('text=From a doctor (off by default)');
  expect('acceptance 11: no supplement records by default', await page.locator('.item', { hasText: 'Edit' }).count(), 0);

  // --- Acceptance 14: backup and restore ---
  console.log('Backup');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    (async () => { await page.click('role=button[name="Back up everything"]'); await page.waitForSelector('text=Backup ready'); await page.click('role=button[name="Share or save"]'); })()
  ]);
  const file = path.join(os.tmpdir(), `athletic-lab-acceptance-${Date.now()}.zip`);
  await download.saveAs(file);
  expect('backup file written', fs.statSync(file).size > 500, true);
  await page.locator('input[type="file"]').last().setInputFiles(file);
  await page.waitForSelector('text=Restore a backup');
  expect('restore preview reads the manifest', /Full backup for Eli/.test(await body()), true);
  await page.click('role=button[name="Merge (safe)"]');
  await page.waitForSelector('text=Merged.');
  t = await body();
  expect('merging the same file changes nothing', /Added 0, updated 0/.test(t), true);
  await page.keyboard.press('Escape');
  await page.click('role=button[name="Back to Eli mode"]');
  await settle();
  expect('left parent mode', await page.locator('role=button[name="Back to Eli mode"]').count(), 0);

  // --- Acceptance 12: its own app ---
  console.log('Identity');
  const manifest = await page.evaluate(async () => { const r = await fetch('manifest.webmanifest'); return r.json(); });
  expect('manifest name', manifest.name, 'Athletic Lab');
  expect('manifest id is its own scope', typeof manifest.id === 'string' && manifest.id === manifest.scope, true);
  const dbs = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
  expect('own IndexedDB database', dbs.includes('athletic-lab'), true);
  expect('no Dugout databases touched', dbs.some((n) => /dugout/.test(n)), false);

  // --- Skip costs nothing; tour and FAQ ---
  console.log('Skip, tour, FAQ');
  await page.goto(URL + '#/today');
  await page.waitForSelector('text=You answered today');
  await page.click('role=button[name="Change my answers"]');
  await page.click('role=button[name="Something hurts"]'); // toggles it off
  await page.click('role=button[name="Save my answers"]');
  await settle();
  expect('pain cleared: the finished session is back on Today', /Short gentle workout done/.test(await body()), true);
  await page.goto(URL + '#/help');
  await page.waitForSelector('input[placeholder="Search the questions"]');
  await page.fill('input[placeholder="Search the questions"]', 'creatine');
  expect('FAQ search', /What about food, protein powder, creatine\?/.test(await body()) && (await page.locator('details.faq').count()) === 1, true);
  await page.click('role=button[name="Take the one-minute tour"]');
  await page.waitForSelector('text=Tour · 1 of 10');
  for (let i = 0; i < 9; i++) { await page.click('role=button[name="Next ›"]'); await settle(250); }
  expect('tour reaches the last stop', /Tour · 10 of 10/.test(await body()), true);
  await shot(page, '09_tour_last');
  await page.click("role=button[name=\"Done, let's go\"]");
  await settle();

  // --- Parent copy on the parent's own phone (fresh context = another phone) ---
  console.log('Parent copy');
  const ctx2 = await browser.newContext({ ...devices[process.env.DEVICE || 'iPhone 13'] });
  const p2 = await ctx2.newPage();
  p2.on('pageerror', (e) => { fails.push('pageerror ' + e.message); });
  await p2.goto(URL);
  await p2.waitForSelector('text=whose device is this?');
  await p2.click('text=My own phone (a parent copy)');
  await p2.waitForSelector('text=Family code');
  await p2.fill('input[placeholder="XXXXX-XXXXX-XXXXX-XXXXX"]', FAMILY_CODE);
  await p2.fill('input[placeholder="Dad"]', 'Dad');
  await p2.fill('input[aria-label="Parent PIN"]', '7101');
  await p2.fill('input[aria-label="Parent PIN again"]', '7101');
  await p2.click('role=button[name="Connect"]');
  await p2.waitForURL(/\/settings/, { timeout: 30000 });
  await p2.waitForSelector('text=For Dad', { timeout: 30000 });
  await p2.waitForTimeout(1500);
  let t2 = await p2.locator('body').innerText();
  expect('parent copy received the athlete through sync', /Set up for Eli/.test(t2), true);
  const firstCard = await p2.locator('.app-main .card').first().innerText();
  expect('parent door sits at the top on the parent copy', /For Dad/i.test(firstCard), true);
  await shot(p2, '10_parent_copy_synced');
  // Eli's phone also pushed the finished session; the parent view on dad's phone shows it.
  await p2.click('role=button[name="Open Dad\'s page"]');
  await p2.fill('input[aria-label="PIN"]', '7101');
  await p2.click('role=button[name="Unlock"]');
  await p2.waitForURL(/\/parent/);
  await p2.waitForTimeout(800);
  t2 = await p2.locator('body').innerText();
  expect('dad sees the light day session synced from eli', /Short gentle workout/.test(t2), true);
  // Dad approves 10 lb on the row; Eli's phone picks it up on its next sync.
  await p2.click('role=button[name="Exercises"]');
  const rowCard2 = p2.locator('.item', { hasText: 'One-arm row, hand on a chair' });
  await rowCard2.getByRole('button', { name: '10 lb dumbbells' }).click();
  await p2.waitForTimeout(3500);
  await page.goto(URL + '#/workouts');
  await page.reload(); // a hash change alone is not "opening the app"; a reload is, and it syncs on open
  await page.waitForSelector('text=Every exercise');
  await page.waitForTimeout(3500);
  await page.click('text=One-arm row, hand on a chair');
  await page.waitForSelector('text=Times you have done it');
  expect('eli sees the approval made on dad\'s phone', /Your parent said these are okay: 5 lb dumbbells, 10 lb dumbbells/.test(await body()), true);
  await ctx2.close();

  // --- 2026-12-01: a strength day stays a strength day. A different workout does not take its place. ---
  console.log('Strength day');
  const ctx3 = await browser.newContext({ ...devices[process.env.DEVICE || 'iPhone 13'] });
  const p3 = await ctx3.newPage();
  p3.on('pageerror', (e) => { console.log('PAGEERROR', e.message); fails.push('pageerror ' + e.message); });
  const body3 = () => p3.locator('body').innerText();
  await p3.goto(URL);
  await p3.waitForSelector('text=whose device is this?');
  await p3.click('text=My athlete\'s device');
  await p3.waitForSelector('text=the athlete and you');
  await p3.fill('input[placeholder="First name"]', 'Eli');
  await p3.fill('input[placeholder="2014"]', '2014');
  await p3.fill('input[placeholder="Dad"]', 'Dad');
  await p3.fill('input[aria-label="Parent PIN"]', '7101');
  await p3.fill('input[aria-label="Parent PIN again"]', '7101');
  await p3.click('role=button[name="Done. Hand it over"]');
  await p3.waitForSelector('text=your own phone');
  await p3.click('role=button[name="Done. Hand it over"]');
  await p3.waitForSelector('text=Hey Eli, this is yours');
  await p3.click('role=button[name="Skip the tour"]');
  await p3.waitForSelector('text=Take the tour');
  await p3.click('role=button[name="Not now"]');
  // A tired, short-sleep, a-little-sore day after an hour of real basketball: still the full strength workout.
  await p3.click('role=button[name="Answer the questions"]');
  await p3.waitForSelector('text=How are you today, Eli?');
  await p3.click('text=+ Basketball');
  await p3.click('[data-testid="effort"] >> text=Really playing');
  await p3.click('role=button[name="Lots of running or jumping"]');
  await p3.click('role=button[name="A little"]');
  await p3.click('role=button[name="Creatine"]');
  await p3.click('role=button[name="Multivitamin"]');
  const video3 = p3.locator('[data-ask="game-video"]');
  if (await video3.count()) await video3.getByRole('button', { name: /^There is no game video/ }).click();
  await p3.click('role=button[name="Save my answers"]');
  await p3.waitForSelector('text=You answered today');
  await p3.waitForTimeout(400);
  let t3 = await body3();
  expect('a real game and a little sore: still a strength day', /Today is a strength day/.test(t3) && /Today: Strength A/.test(t3), true);
  expect('basketball takes out jumps and sprints only', /Lots of running or jumping today, so no extra sprints or jumps\. Strength moves are still in\./.test(t3), true);
  expect('green, not yellow', await p3.locator('.ready.green').count(), 1);
  await p3.locator('[data-tour="ready"]').scrollIntoViewIfNeeded();
  await p3.waitForTimeout(2600);
  await shot(p3, '11_strength_day_after_basketball');
  // He tries the Short gentle workout instead: the app says why not, lets him, and keeps strength on Today.
  await p3.goto(URL + '#/workouts');
  await p3.waitForSelector('text=Every exercise');
  expect('Core and ankles is in the list of workouts', /Core and ankles/.test(await body3()), true);
  await p3.click('text=Short gentle workout');
  await p3.waitForSelector('text=The app picked something else today');
  expect('the sheet says a different workout does not take its place', /Today is a strength day\. A different workout does not take its place\./.test(await body3()), true);
  await p3.waitForTimeout(500);
  await shot(p3, '12_picked_something_else_on_a_strength_day');
  await p3.click('role=button[name="Do it anyway"]');
  await p3.waitForURL(/\/workout\//);
  await p3.waitForTimeout(400);
  const total3 = await p3.locator('.progress-dots i').count();
  for (let i = 0; i < total3; i++) {
    const sets = p3.locator('.set-btn');
    const n = await sets.count();
    for (let k = 0; k < n; k++) {
      const label = await sets.nth(k).innerText();
      await sets.nth(k).click();
      if (/s$/.test(label.split('\n')[1] || '')) await p3.click('role=button[name="Done early"]');
      await p3.waitForTimeout(120);
      const restSkip = p3.locator('role=button[name="I am ready"]');
      if (await restSkip.count()) await restSkip.click();
    }
    if (i < total3 - 1) {
      const moved = await p3.waitForFunction((n) => /·\s*(\d+) of /.test(document.body.innerText) && Number(document.body.innerText.match(/·\s*(\d+) of /)[1]) === n, i + 2, { timeout: 3000 }).then(() => true).catch(() => false);
      if (!moved) await p3.click('text=/Next ›|Skip this one ›/');
    }
    await p3.waitForTimeout(250);
  }
  await p3.click('role=button[name="Finish workout"]');
  await p3.waitForSelector('text=How was it?');
  await p3.click('role=button[name="Easy"]');
  await p3.click('role=button[name="Yes"]');
  await p3.click('role=button[name="Save my workout"]');
  await p3.waitForURL(/\/sessions\//);
  await p3.goto(URL + '#/today');
  await p3.waitForSelector('text=Hey Eli');
  await p3.waitForTimeout(500);
  t3 = await body3();
  expect('the short one is marked done', /Short gentle workout done/.test(t3), true);
  expect('and the strength workout is still there to do', /Today is a strength day, and the strength workout is not done yet\./.test(t3) && /Still to do today: Strength A/.test(t3), true);
  expect('with a Start button', await p3.locator('role=button[name="Start"]').count(), 1);
  await p3.locator('[data-tour="start"]').scrollIntoViewIfNeeded();
  await shot(p3, '13_strength_still_to_do');
  // Dad's page shows the strength day with no strength workout.
  await p3.goto(URL + '#/settings');
  await p3.click('role=button[name="Open Dad\'s page"]');
  await p3.fill('input[aria-label="PIN"]', '7101');
  await p3.click('role=button[name="Unlock"]');
  await p3.waitForURL(/\/parent/);
  await p3.waitForTimeout(600);
  t3 = await body3();
  expect('dad sees the strength day that is not done', await p3.locator('[data-owed]').count(), 1);
  expect('in plain words', /Strength day\. The strength workout is not done yet\./.test(t3), true);
  expect('and the count of strength workouts this week', /Strength workouts this week \(Strength A or B, finished\): 0 of 3 planned/.test(t3), true);
  await p3.locator('[data-owed]').scrollIntoViewIfNeeded();
  await shot(p3, '14_dad_sees_strength_not_done');
  await ctx3.close();

  // --- 2026-12-06: strength days start fast and end with ankle strength; a parent can hold hops, jumps and sprints. ---
  console.log('Fast first');
  const ctx4 = await browser.newContext({ ...devices[process.env.DEVICE || 'iPhone 13'] });
  const p4 = await ctx4.newPage();
  p4.on('pageerror', (e) => { console.log('PAGEERROR', e.message); fails.push('pageerror ' + e.message); });
  const body4 = () => p4.locator('body').innerText();
  await p4.goto(URL);
  await p4.waitForSelector('text=whose device is this?');
  await p4.click('text=My athlete\'s device');
  await p4.waitForSelector('text=the athlete and you');
  await p4.fill('input[placeholder="First name"]', 'Eli');
  await p4.fill('input[placeholder="2014"]', '2014');
  await p4.fill('input[placeholder="Dad"]', 'Dad');
  await p4.fill('input[aria-label="Parent PIN"]', '7101');
  await p4.fill('input[aria-label="Parent PIN again"]', '7101');
  await p4.click('role=button[name="Done. Hand it over"]');
  await p4.waitForSelector('text=your own phone');
  await p4.click('role=button[name="Done. Hand it over"]');
  await p4.waitForSelector('text=Hey Eli, this is yours');
  await p4.click('role=button[name="Skip the tour"]');
  await p4.waitForSelector('text=Take the tour');
  await p4.click('role=button[name="Not now"]');
  await p4.click('role=button[name="Answer the questions"]');
  await p4.waitForSelector('text=How are you today, Eli?');
  await p4.click('role=button[name="Creatine"]');
  await p4.click('role=button[name="Multivitamin"]');
  const video4 = p4.locator('[data-ask="game-video"]');
  if (await video4.count()) await video4.getByRole('button', { name: /^There is no game video/ }).click();
  await p4.click('role=button[name="Save my answers"]');
  await p4.waitForSelector('text=You answered today');
  await p4.waitForTimeout(400);
  let t4 = await body4();
  expect('a fresh day: Strength A, about 25 minutes', /Today: Strength A/.test(t4) && /About 25 minutes/.test(t4), true);
  expect('nothing is held on a normal day', /turned off hops, jumps and sprints/.test(t4), false);
  // Dad turns the hold on: Today says so in plain words. Then he turns it off again.
  const dadSettings = async () => {
    await p4.goto(URL + '#/settings');
    await p4.click('text=Open Dad\'s page');
    await p4.waitForTimeout(400);
    const pin = p4.locator('input[aria-label="PIN"]');
    if (await pin.count()) { await pin.fill('7101'); await p4.click('role=button[name="Unlock"]'); }
    await p4.waitForURL(/\/parent/);
    await p4.click('role=button[name="Settings"]');
    await p4.waitForSelector('text=Hold hops, jumps and sprints');
  };
  await dadSettings();
  const hold = p4.locator('input[aria-label="Hold hops, jumps and sprints"]');
  expect('the hold is off to begin with', await hold.isChecked(), false);
  expect('the switch says what stays in and that the app does not decide', /Squats, calf raises, toe lifts and the rest of the strength moves stay in\. The app does not decide when he is ready to jump again\./.test(await body4()), true);
  await hold.click();
  await p4.waitForTimeout(500);
  expect('the hold is on', await hold.isChecked(), true);
  await p4.locator('text=Hold hops, jumps and sprints').scrollIntoViewIfNeeded();
  await shot(p4, '15_dad_hold_hops_jumps_sprints');
  await p4.goto(URL + '#/today');
  await p4.waitForSelector('text=Hey Eli');
  await p4.waitForTimeout(500);
  t4 = await body4();
  expect('Today says hops, jumps and sprints are off, and it is still Strength A', /A parent turned off hops, jumps and sprints for now\. The strength moves are still in\./.test(t4) && /Today: Strength A/.test(t4), true);
  await dadSettings();
  await p4.locator('input[aria-label="Hold hops, jumps and sprints"]').click();
  await p4.waitForTimeout(500);
  await p4.goto(URL + '#/today');
  await p4.waitForSelector('text=Hey Eli');
  await p4.waitForTimeout(500);
  expect('hold off again: nothing is held', /turned off hops, jumps and sprints/.test(await body4()), false);
  // Start Strength A: 13 moves, and the fast ones come right after the warm-up.
  await p4.click('role=button[name="Start"]');
  await p4.waitForURL(/\/workout\//);
  await p4.waitForTimeout(500);
  expect('Strength A has 13 moves now', await p4.locator('.progress-dots i').count(), 13);
  const names4 = [];
  for (let i = 0; i < 13; i++) {
    const txt = await body4();
    for (const n of ['Quick little hops (bounce on the balls of your feet)', 'Soft landings', 'Chair squat', 'Calf raise', 'Toe lifts with your back on the wall', 'Stand on one foot']) if (new RegExp(`·\\s*${i + 1} of 13`).test(txt) && txt.includes(n) && !names4.includes(n)) names4.push(n);
    if (i === 3) { expect('move 4 is the quick little hops: 6 times, 2 rounds', /Quick little hops/.test(txt) && /6 times, 2 rounds/.test(txt), true); await shot(p4, '16_quick_little_hops'); }
    if (i === 10) { expect('move 11 is toe lifts: 10 times, 2 rounds', /Toe lifts with your back on the wall/.test(txt) && /10 times, 2 rounds/.test(txt), true); await shot(p4, '17_toe_lifts'); }
    if (i < 12) { await p4.click('text=/Next ›|Skip this one ›/'); await p4.waitForTimeout(200); }
  }
  expect('the order: hops, landings, then strength, then calf raises and toe lifts, then balance', names4.join(' > '), 'Quick little hops (bounce on the balls of your feet) > Soft landings > Chair squat > Calf raise > Toe lifts with your back on the wall > Stand on one foot');
  await ctx4.close();

  // --- 2026-12-13: free throws every day on the My jobs card, with his own numbers, tactics, and Dad's page. ---
  console.log('Free throws');
  const ctx5 = await browser.newContext({ ...devices[process.env.DEVICE || 'iPhone 13'] });
  const p5 = await ctx5.newPage();
  p5.on('pageerror', (e) => { console.log('PAGEERROR', e.message); fails.push('pageerror ' + e.message); });
  const body5 = () => p5.locator('body').innerText();
  await p5.goto(URL);
  await p5.waitForSelector('text=whose device is this?');
  await p5.click('text=My athlete\'s device');
  await p5.waitForSelector('text=the athlete and you');
  await p5.fill('input[placeholder="First name"]', 'Eli');
  await p5.fill('input[placeholder="2014"]', '2014');
  await p5.fill('input[placeholder="Dad"]', 'Dad');
  await p5.fill('input[aria-label="Parent PIN"]', '7101');
  await p5.fill('input[aria-label="Parent PIN again"]', '7101');
  await p5.click('role=button[name="Done. Hand it over"]');
  await p5.waitForSelector('text=your own phone');
  await p5.click('role=button[name="Done. Hand it over"]');
  await p5.waitForSelector('text=Hey Eli, this is yours');
  await p5.click('role=button[name="Skip the tour"]');
  await p5.waitForSelector('text=Take the tour');
  await p5.click('role=button[name="Not now"]');
  const job = p5.locator('[data-job="free-throws"]');
  await job.scrollIntoViewIfNeeded();
  let j = await job.innerText();
  expect('My jobs has the free throw job, at 50', /Shoot 50 free throws/.test(j), true);
  expect('it says it is not shot yet and what to do', /Not shot yet today\. Shoot 50, count the ones that go in, then put the number in here\./.test(j), true);
  expect('one thing to think about today', /One thing to think about today:/.test(j), true);
  expect('the old "Shots on the goal" item is gone', /Shots on the goal/.test(await body5()), false);
  await shot(p5, '18_free_throws_not_shot_yet');
  // How to shoot them.
  await job.getByRole('button', { name: 'How to shoot them' }).click();
  await p5.waitForSelector('text=How to shoot your free throws');
  const how = await body5();
  expect('the method: twos, routine, legs, eyes, hand up, after a miss, Coach wins', ['Shoot them in twos', 'Routine: do the same things before every shot', 'Use your legs', 'Eyes on one spot', 'Keep your hand up', 'After a miss', 'If Coach teaches you a way to shoot'].every((x) => how.includes(x)), true);
  expect('it says why in his terms', /players who drive get fouled/.test(how), true);
  expect('the line is the crack in the driveway, and routine is Coach\'s word', /the free throw line is the crack that goes straight across the driveway/.test(how) && /Coach says "routine" when you walk up to the line/.test(how), true);
  await p5.waitForTimeout(400);
  await shot(p5, '19_how_to_shoot_them');
  await p5.click('role=button[name="Close"]');
  await p5.waitForTimeout(300);
  // "I cannot shoot today" is a real answer, and it can be changed.
  await job.getByRole('button', { name: /^I cannot shoot today/ }).click();
  await p5.waitForTimeout(400);
  expect('cannot shoot today is shown back to him', /Your answer: I cannot shoot today\. That is okay\. Shoot them tomorrow\./.test(await job.innerText()), true);
  await job.getByRole('button', { name: 'Change my answer' }).click();
  await p5.waitForTimeout(400);
  expect('changed back: not shot yet', /Not shot yet today/.test(await job.innerText()), true);
  // Put a number in: a wrong one is refused in plain words, a real one is saved.
  await job.getByRole('button', { name: 'I shot my 50. Put in how many went in' }).click();
  const made = p5.locator('input[aria-label="How many went in"]');
  await made.fill('60');
  expect('60 of 50 is refused', /Put in a number from 0 to 50\./.test(await job.innerText()), true);
  expect('and Save is off', await job.getByRole('button', { name: 'Save' }).isDisabled(), true);
  await made.fill('31');
  await job.getByRole('button', { name: 'Save: 31 of 50 went in' }).click();
  await p5.waitForTimeout(500);
  j = await job.innerText();
  expect('the first day: a starting number', /Today: 31 of 50 went in\. That is your starting number\. Now you have a number to beat\./.test(j), true);
  expect('the job is ticked', /✓ Shoot 50 free throws/.test(j), true);
  // Two earlier days go in (as if he had shot them), then he corrects today's number.
  await p5.evaluate(async () => {
    const local = (ago) => { const d = new Date(); d.setDate(d.getDate() - ago); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const db = await new Promise((res, rej) => { const r = indexedDB.open('athletic-lab'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    await new Promise((res, rej) => { const tx = db.transaction('habits', 'readwrite'); tx.objectStore('habits').put({ id: 'walk-ft-1', day: local(1), habit: 'freethrows', done: true, made: 28, shots: 50, ts: new Date().toISOString() }); tx.objectStore('habits').put({ id: 'walk-ft-2', day: local(2), habit: 'freethrows', done: true, made: 30, shots: 50, ts: new Date().toISOString() }); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
    db.close();
  });
  await p5.reload();
  await p5.waitForSelector('text=Hey Eli');
  await p5.waitForTimeout(600);
  await job.scrollIntoViewIfNeeded();
  await job.getByRole('button', { name: 'Change my number' }).click();
  await p5.locator('input[aria-label="How many went in"]').fill('33');
  await job.getByRole('button', { name: 'Save: 33 of 50 went in' }).click();
  await p5.waitForTimeout(500);
  j = await job.innerText();
  expect('a best day names the old best and the days in a row', /Today: 33 of 50 went in\. That is your best so far\. Your old best was 30 of 50\. 3 days in a row\./.test(j), true);
  expect('his own numbers: best day, last three together, all so far', /Your best day: 33 of 50/.test(j) && /Your last 3 days together: 91 of 150\./.test(j) && /All your free throws so far: 150\./.test(j), true);
  expect('bars for his last days', await job.locator('svg.chart').count(), 1);
  await job.scrollIntoViewIfNeeded();
  await shot(p5, '20_free_throws_best_day');
  expect('the first free throw badge is earned', await p5.evaluate(async () => { const db = await new Promise((res) => { const r = indexedDB.open('athletic-lab'); r.onsuccess = () => res(r.result); }); const rows = await new Promise((res) => { const q = db.transaction('achievements').objectStore('achievements').getAll(); q.onsuccess = () => res(q.result); }); db.close(); return rows.some((a) => a.key === 'ft-first'); }), true);
  // Dad's page: each day, the card, and the number picker.
  await p5.goto(URL + '#/settings');
  await p5.click('text=Open Dad\'s page');
  await p5.waitForTimeout(400);
  await p5.fill('input[aria-label="PIN"]', '7101');
  await p5.click('role=button[name="Unlock"]');
  await p5.waitForURL(/\/parent/);
  await p5.waitForTimeout(600);
  let d5 = await body5();
  expect('dad sees each day in plain words', /free throws: 33 of 50 went in/.test(d5) && /free throws: 28 of 50 went in/.test(d5) && /free throws: 30 of 50 went in/.test(d5), true);
  expect('and the free throw card', /Last 3 days he shot: 91 of 150 went in \(61 out of every 100\)\./.test(d5) && /Best day: 33 of 50/.test(d5), true);
  await p5.locator('[data-testid="free-throws"]').scrollIntoViewIfNeeded();
  await shot(p5, '21_dad_free_throws');
  await p5.click('role=button[name="Settings"]');
  await p5.waitForSelector('text=Free throws each day');
  await p5.locator('[data-testid="ft-target"]').scrollIntoViewIfNeeded();
  await p5.click('role=button[name="100 free throws a day"]');
  await p5.waitForTimeout(400);
  await p5.goto(URL + '#/today');
  await p5.waitForSelector('text=Hey Eli');
  await p5.waitForTimeout(500);
  expect('dad can raise the number; today\'s entry keeps what he shot', /Shoot 100 free throws/.test(await job.innerText()) && /Today: 33 of 50 went in/.test(await job.innerText()), true);
  await p5.goto(URL + '#/parent');
  await p5.waitForTimeout(500);
  await p5.click('role=button[name="Settings"]');
  await p5.click('role=button[name="Free throws off"]');
  await p5.waitForTimeout(400);
  await p5.goto(URL + '#/today');
  await p5.waitForSelector('text=Hey Eli');
  await p5.waitForTimeout(500);
  expect('off takes the job away', await p5.locator('[data-job="free-throws"]').count(), 0);
  await ctx5.close();

  await browser.close();
  console.log(fails.length ? `\n${fails.length} FAILED\n` + fails.join('\n') : '\nALL PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
