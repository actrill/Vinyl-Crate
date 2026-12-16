// Shared helper: open the app, sign in as demo, wait for sync.
const { chromium } = require('playwright');
exports.open = async function open(opts = {}) {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: opts.width ?? 412, height: opts.height ?? 915 }, deviceScaleFactor: opts.dsf ?? 1, hasTouch: true, isMobile: true, reducedMotion: opts.reduced ? 'reduce' : 'no-preference' });
  const p = await ctx.newPage();
  const logs = [];
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`${m.type()}: ${m.text()}`); });
  p.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
  await p.goto(process.env.CRATE_URL ?? 'http://localhost:5173/');
  await p.waitForTimeout(800);
  await p.fill('#username', 'demo');
  await p.fill('#token', 'anything');
  await p.click('button[type=submit]');
  await p.waitForFunction(() => document.body.innerText.includes('Last synced') && !document.body.innerText.includes('Last synced never') && !/Syncing|Updating prices|Finding original|Looking up/.test(document.body.innerText), null, { timeout: 180000 });
  await p.waitForTimeout(1000);
  return { b, p, logs };
};
