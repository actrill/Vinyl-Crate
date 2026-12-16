// Every background (each candidate photo) with a record in the inspector. Usage: node e2e/backgrounds.cjs <outdir> [dsf]
const { open } = require('./login.cjs');
(async () => {
  const [out = '.', dsf = '1'] = process.argv.slice(2);
  const { b, p, logs } = await open({ dsf: Number(dsf) });
  await p.waitForFunction(() => !!window.__crate);
  const scenes = { none: [0], cafe: [0, 1], bookstore: [0, 1], warehouse: [0, 1], livingroom: [0, 1], study: [0, 1], christmas: [0, 1] };
  const open1 = async () => { await p.locator('.grid-cell[aria-label^="Kind of Blue"]').first().click(); await p.waitForTimeout(3500); };
  for (const [scene, variants] of Object.entries(scenes)) {
    for (const v of variants) {
      await p.evaluate(([s, i]) => { window.__crate.setBackgroundVariant(s, i); window.__crate.useApp.getState().patchSettings({ background: s }); }, [scene, v]);
      await open1();
      await p.screenshot({ path: `${out}/bg-${scene}-${v + 1}.png` });
      const fps = await p.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else res(n); }; requestAnimationFrame(f); }));
      console.log(scene, v + 1, 'rAF/s', fps, 'bg', await p.locator('.scene-bg').count());
      await p.click('button[aria-label="Back"]'); await p.waitForTimeout(800);
    }
  }
  console.log(logs.filter((l) => !/403|404|api.github|GL Driver|THREE.Clock/.test(l)).slice(0, 8).join('\n'));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
