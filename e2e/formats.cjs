// Opens records of each format, takes them out and reads the label. Usage: node e2e/formats.cjs <outdir> [title…]
const { open } = require('./login.cjs');
(async () => {
  const [out = '.', ...want] = process.argv.slice(2);
  const titles = want.length ? want : ['Kind of Blue|CD', 'A Love Supreme|CD', 'Little Girl Blue', 'The Complete Village', 'Take Five', 'Chet Baker Sings|Cassette', 'Waltz for Debby'];
  const { b, p, logs } = await open({ dsf: 1 });
  for (const t of titles) {
    const [tt, badge] = t.split("|");
    const cell = p.locator(badge ? `.grid-cell[aria-label^="${tt}"][aria-label*="${badge}."]` : `.grid-cell[aria-label^="${tt}"]`).first();
    if (!(await cell.count())) { console.log('missing', t); continue; }
    await cell.scrollIntoViewIfNeeded(); await cell.click(); await p.waitForTimeout(2500);
    const slug = t.replace(/\W+/g, '-').toLowerCase();
    await p.screenshot({ path: `${out}/fmt-${slug}-0.png` });
    const take = p.locator('button:has-text("Take out")');
    if (await take.count()) {
      await take.click(); await p.waitForTimeout(500);
      await p.screenshot({ path: `${out}/fmt-${slug}-mid.png` });
      await p.waitForTimeout(1700);
      await p.screenshot({ path: `${out}/fmt-${slug}-1.png` });
      const read = p.locator('button[aria-label^="Read the"]');
      if (await read.count()) { await read.click(); await p.waitForTimeout(2200); await p.screenshot({ path: `${out}/fmt-${slug}-label.png` }); }
    } else console.log('no take-out for', t);
    await p.click('button[aria-label="Back"]'); await p.waitForTimeout(900);
  }
  console.log(logs.filter((l) => !/403|404|api.github|GL Driver|THREE.Clock/.test(l)).slice(0, 10).join('\n'));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
