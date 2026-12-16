// Places records on each turntable and discs in each CD player, on each desk.
// Usage: node e2e/desk.cjs <outdir> [dsf] [one|playing|models|desks|match|all]
const { open } = require('./login.cjs');
(async () => {
  const [out = '.', dsf = '1', what = 'all'] = process.argv.slice(2);
  const { b, p, logs } = await open({ dsf: Number(dsf) });
  p.setDefaultTimeout(45000);
  await p.waitForFunction(() => !!window.__crate);
  const set = (patch) => p.evaluate((x) => window.__crate.useApp.getState().patchSettings(x), patch);
  const settle = (cond) => p.waitForFunction(cond, null, { timeout: 60000, polling: 250 });
  const place = async (title, badge, file, after) => {
    const cell = p.locator(badge ? `.grid-cell[aria-label^="${title}"][aria-label*="${badge}."]` : `.grid-cell[aria-label^="${title}"]`).first();
    await cell.scrollIntoViewIfNeeded(); await cell.click();
    await p.waitForTimeout(2500);
    await p.locator('button:has-text("Place ")').click();
    await settle(() => { const i = window.__inspector; return i && i.deckP > 0.999 && i.seatP === 1 && i.trayP === 0; });
    await p.waitForTimeout(400);
    if (after) await after();
    await p.screenshot({ path: `${out}/${file}.png` });
    console.log(file, JSON.stringify(await p.evaluate(() => { const i = window.__inspector; return { camBase: +i.camBase.toFixed(2), arm: +i.armAngle.toFixed(2) }; })));
    await p.locator('button:has-text("Lift off")').click();
    await settle(() => { const i = window.__inspector; return i && i.deckP === 0 && i.seatP === 0; });
    await p.click('button[aria-label="Back"]'); await p.waitForTimeout(800);
  };
  const playing = async (title, badge, releaseId, track, file, done) => {
    const cell = p.locator(`.grid-cell[aria-label^="${title}"][aria-label*="${badge}."]`).first();
    await cell.scrollIntoViewIfNeeded(); await cell.click();
    await p.waitForTimeout(2500);
    await p.evaluate(([releaseId, track]) => window.__crate.usePlayer.getState().set({ now: { releaseId, track, result: null, state: 'playing', elapsed: track.at, snippet: null, offset: 0 } }), [releaseId, track]);
    await settle(done);
    await p.waitForTimeout(600);
    await p.screenshot({ path: `${out}/${file}.png` });
    console.log(file, JSON.stringify(await p.evaluate(() => { const i = window.__inspector; return { arm: +i.armAngle.toFixed(3), lift: +i.armLift.toFixed(2) }; })));
    await p.evaluate(() => window.__crate.usePlayer.getState().set({ now: null }));
    await p.locator('button:has-text("Lift off")').click();
    await settle(() => { const i = window.__inspector; return i && i.deckP === 0 && i.seatP === 0; });
    await p.click('button[aria-label="Back"]'); await p.waitForTimeout(800);
  };
  if (what === 'playing') {
    await set({ turntable: { query: 'x', id: 'at-lp120x-usb' }, cdPlayer: { query: 'x', id: 'marantz-cd6007' }, background: 'none', desk: 'match' });
    await playing('Kind of Blue', 'LP', 900030, { index: 1, position: 'A2', title: 'Freddie Freeloader', duration: '9:46', seconds: 586, side: 'A', face: 'A', disc: 1, trackNo: 2, at: 200 }, 'play-tt-at-lp120x-usb',
      () => { const i = window.__inspector; return i && i.seatP === 1 && i.armLift < 0.01 && i.platterOmega > 3; });
    await playing('Kind of Blue', 'CD', 900070, { index: 2, position: '3', title: 'Blue in Green', duration: '5:37', seconds: 337, side: 'CD1', face: 'A', disc: 1, trackNo: 3, at: 67 }, 'play-cd-marantz-cd6007',
      () => { const i = window.__inspector; return i && i.seatP === 1 && i.trayP === 0; });
  }
  else if (what === 'one') { await set({ turntable: { query: 'x', id: 'at-lp120x-usb' } }); await place('Kind of Blue', 'LP', 'tt-one'); await set({ cdPlayer: { query: 'x', id: 'marantz-cd6007' } }); await place('Kind of Blue', 'CD', 'cd-one'); }
  else if (what === 'models' || what === 'all') {
    for (const id of ['at-lp120x-usb', 'technics-sl-1200', 'pro-ject-debut-carbon', 'rega-planar-1', 'fluance-rt85', 'u-turn-orbit', 'at-lp60x']) {
      await set({ turntable: { query: id, id }, desk: 'match', background: 'none' });
      await place('Kind of Blue', 'LP', `tt-${id}`);
    }
    await set({ turntable: { query: 'Crosley Cruiser suitcase', id: null } });
    await place('Kind of Blue', 'LP', 'tt-standin-suitcase');
    await set({ turntable: { query: 'at-lp120x-usb', id: 'at-lp120x-usb' } });
    await place('Take Five', null, 'tt-at-lp120x-7inch');
    for (const id of ['marantz-cd6007', 'yamaha-cd-s303', 'teac-pd-301', 'sony-d-ne20']) {
      await set({ cdPlayer: { query: id, id } });
      await place('Kind of Blue', 'CD', `cd-${id}`);
    }
    await set({ cdPlayer: { query: 'Sony top loading CD player', id: null } });
    await place('A Love Supreme', 'CD', 'cd-standin-toploader');
  }
  if (what === 'match' || what === 'all') {
    // Desk set to Match background: each scene with its own desk.
    await set({ turntable: { query: 'at-lp120x-usb', id: 'at-lp120x-usb' }, desk: 'match' });
    for (const background of ['cafe', 'bookstore', 'warehouse', 'livingroom', 'study', 'christmas']) {
      await set({ background });
      await place('Kind of Blue', 'LP', `match-${background}`, () => p.waitForTimeout(1500));
    }
  }
  if (what === 'desks' || what === 'all') {
    await set({ turntable: { query: 'at-lp120x-usb', id: 'at-lp120x-usb' }, background: 'none' });
    for (const desk of ['oak', 'walnut', 'darkwood', 'reclaimed', 'laminate', 'lacquer', 'marble']) {
      await set({ desk });
      await place('Kind of Blue', 'LP', `desk-${desk}`, () => p.waitForTimeout(1500));
    }
  }
  console.log(logs.filter((l) => !/403|404|api.github|GL Driver|THREE.Clock/.test(l)).slice(0, 10).join('\n'));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
