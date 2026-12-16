// Browser checks against the dev server (npm run dev) with the demo account.
// Run: node e2e/shelf-popin.cjs   (expects 0 for every line)
// Records, every animation frame, the highest opacity of the shelf hand-off copy
// while swiping slowly, flicking fast, and tapping a side record to snap.
const { open } = require('./login.cjs');
(async () => {
  const { b, p } = await open();
  await p.click('button[aria-label="Show shelf view"]'); await p.waitForTimeout(2000);
  const box = await p.locator('.shelf-row').boundingBox();
  // Open a record and come back, the usual state.
  await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(2000);
  await p.click('button[aria-label="Back"]'); await p.waitForTimeout(1500);
  await p.evaluate(() => {
    window.__max = 0; window.__frames = 0;
    const tick = () => { for (const e of document.querySelectorAll('.shelf-handoff')) window.__max = Math.max(window.__max, Number(getComputedStyle(e).opacity)); window.__frames++; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  const y = box.y + box.height / 2;
  const swipe = async (from, to, steps, wait) => {
    await p.mouse.move(box.x + box.width * from, y); await p.mouse.down();
    for (let i = 1; i <= steps; i++) { await p.mouse.move(box.x + box.width * (from + (to - from) * i / steps), y); await p.waitForTimeout(wait); }
    await p.mouse.up(); await p.waitForTimeout(1600);
  };
  const report = async (tag) => { const r = await p.evaluate(() => { const m = window.__max; window.__max = 0; return m; }); console.log(tag.padEnd(12), 'max hand-off opacity', r); };
  await swipe(0.8, 0.3, 14, 40); await report('slow swipe');
  await swipe(0.9, 0.1, 4, 8); await report('fast flick');
  await swipe(0.2, 0.9, 3, 5); await report('flick back');
  await p.mouse.click(box.x + box.width * 0.85, y); await p.waitForTimeout(1600); await report('tap-snap');
  console.log('frames sampled', await p.evaluate(() => window.__frames));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
