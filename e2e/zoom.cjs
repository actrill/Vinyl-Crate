// Pinch toward a point, pan with one finger when zoomed, double-tap the label, reset.
// Usage: node e2e/zoom.cjs <outdir>
const { open } = require('./login.cjs');
(async () => {
  const [out = '.'] = process.argv.slice(2);
  const { b, p, logs } = await open({ dsf: 1 });
  const cdp = await p.context().newCDPSession(p);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })) });
  const pinch = async (cx, cy, from, to, steps = 12, dx = 0, dy = 0) => {
    await touch('touchStart', [[cx - from, cy], [cx + from, cy]]);
    for (let i = 1; i <= steps; i++) {
      const r = from + ((to - from) * i) / steps, ox = (dx * i) / steps, oy = (dy * i) / steps;
      await touch('touchMove', [[cx - r + ox, cy + oy], [cx + r + ox, cy + oy]]);
      await p.waitForTimeout(16);
    }
    await touch('touchEnd', []);
  };
  const drag = async (x, y, dx, dy) => {
    await touch('touchStart', [[x, y]]);
    for (let i = 1; i <= 10; i++) { await touch('touchMove', [[x + (dx * i) / 10, y + (dy * i) / 10]]); await p.waitForTimeout(16); }
    await touch('touchEnd', []);
  };

  await p.locator('.grid-cell').first().click(); await p.waitForTimeout(2500);
  const box = await p.locator('.inspector-canvas').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  // Pinch on the cover's top-left corner: the corner should stay under the fingers.
  const j = 0.74 * Math.min(box.width, box.height);
  const fx = cx - j * 0.4, fy = cy - j * 0.4;
  await p.screenshot({ path: `${out}/zoom-0.png` });
  await pinch(fx, fy, 30, 90); await p.waitForTimeout(600);
  console.log('after pinch:', JSON.stringify(await p.evaluate(() => ({ pinching: window.__inspector.pinching, zoom: window.__inspector.zoom }))));
  await p.screenshot({ path: `${out}/zoom-1-pinch-corner.png` });
  await drag(cx, cy, 80, 60); await p.waitForTimeout(600);
  await p.screenshot({ path: `${out}/zoom-2-pan.png` });
  console.log('after pan:', JSON.stringify(await p.evaluate(() => ({ dragging: window.__inspector.dragging, s: window.__inspector.sTarget }))));
  console.log('reset visible:', await p.locator('button[aria-label="Reset the view"]').count());
  await p.click('button[aria-label="Reset the view"]'); await p.waitForTimeout(900);
  await p.click('button:has-text("Take out")');
  const settled = () => p.waitForFunction(() => { const q = window.__inspector; return Math.abs(q.s - q.sTarget) < 0.01 && Math.abs(q.zoom - q.zoomTarget) < 0.01 && q.spinTarget === null; }, null, { timeout: 20000 });
  await settled(); await p.waitForTimeout(300);
  // Double-tap the label (where the inspector says the disc is).
  const sc = await p.evaluate(() => window.__inspector.screen);
  console.log('stage', JSON.stringify(await p.evaluate(() => { const q = window.__inspector; return { s: q.s, sT: q.sTarget, zoom: q.zoom, zT: q.zoomTarget, panX: q.panX, panY: q.panY, panTY: q.panTY, rotX: q.rotX }; })), JSON.stringify(sc));
  const lx = box.x + sc.discX, ly = box.y + sc.discY;
  // (Pointer clicks: CDP touch round trips here are slower than the double-tap window.)
  await p.mouse.click(lx, ly); await p.mouse.click(lx, ly); await p.waitForTimeout(300); await settled();
  console.log('reading:', await p.evaluate(() => window.__inspector.reading), 'zoom:', (await p.evaluate(() => window.__inspector.zoom)).toFixed(2));
  await p.screenshot({ path: `${out}/zoom-3-label.png` });
  const sc2 = await p.evaluate(() => window.__inspector.screen);
  await p.mouse.click(box.x + sc2.discX, box.y + sc2.discY); await p.mouse.click(box.x + sc2.discX, box.y + sc2.discY); await p.waitForTimeout(300); await settled();
  console.log('after second double-tap, reading:', await p.evaluate(() => window.__inspector.reading));
  await p.screenshot({ path: `${out}/zoom-4-back.png` });
  // Spin still works when not zoomed.
  await drag(cx + 100, cy - 60, 0, 120); await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}/zoom-5-spin.png` });
  console.log(logs.filter((l) => !/403|404|api.github|GL Driver|THREE.Clock/.test(l)).slice(0, 8).join('\n'));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
