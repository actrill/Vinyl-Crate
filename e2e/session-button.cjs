// Screenshots of the Library header row (folder tabs + Session button) at phone widths.
// Usage: node e2e/session-button.cjs <outdir> <tag>
const { open } = require('./login.cjs');
(async () => {
  const [out = '.', tag = 'shot'] = process.argv.slice(2);
  for (const width of [412, 360]) {
    const { b, p, logs } = await open({ width, dsf: 2.625 });
    // Select the longest folder name so the selected tab scrolls towards the button.
    const tabs = p.locator('.folder-tab');
    const n = await tabs.count();
    let longest = 0, len = 0;
    for (let i = 0; i < n; i++) { const t = (await tabs.nth(i).innerText()).length; if (t > len) { len = t; longest = i; } }
    await tabs.nth(longest).click();
    await p.waitForTimeout(700);
    await p.screenshot({ path: `${out}/${tag}-grid-${width}.png`, clip: { x: 0, y: 0, width, height: 420 } });
    // Overlap check: the tab strip's visible box must end before the button starts.
    const geo = await p.evaluate(() => {
      const t = document.querySelector('.folder-tabs').getBoundingClientRect();
      const s = document.querySelector('.session-btn').getBoundingClientRect();
      return { tabsRight: t.right, btnLeft: s.left, btnH: s.height, btnW: s.width, tabsMid: t.top + t.height / 2, btnMid: s.top + s.height / 2 };
    });
    console.log(width, JSON.stringify(geo));
    await p.click('[aria-label="Show shelf view"]');
    await p.waitForTimeout(1200);
    await p.screenshot({ path: `${out}/${tag}-shelf-${width}.png`, clip: { x: 0, y: 0, width, height: 420 } });
    if (logs.length) console.log(logs.slice(0, 5).join('\n'));
    await b.close();
  }
})();
