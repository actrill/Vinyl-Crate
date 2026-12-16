// Images sheet: Cover Art Archive (demo), a photo with crop/straighten, the gatefold mark, then inserts.
// Usage: node e2e/images.cjs <outdir> [dsf]
const path = require('path');
const { open } = require('./login.cjs');
(async () => {
  const [out = '.', dsf = '1'] = process.argv.slice(2);
  const { b, p, logs } = await open({ dsf: Number(dsf) });
  p.setDefaultTimeout(45000);
  const settle = (cond) => p.waitForFunction(cond, null, { timeout: 60000, polling: 250 });
  const openRecord = async (title, badge) => {
    await p.locator(`.grid-cell[aria-label^="${title}"][aria-label*="${badge}."]`).first().click();
    await p.waitForTimeout(2500);
  };
  await openRecord('Kind of Blue', 'LP');
  await p.click('button[aria-label^="Images"]');
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${out}/img-sheet-0.png` });
  await p.click('button:has-text("Find on Cover Art Archive")');
  await p.waitForSelector('text=/Added \\d+ images? from the Cover Art Archive/');
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${out}/img-sheet-caa.png` });
  // Mark as gatefold (no inside image yet).
  await p.locator('.gate-toggle input').click();
  await p.waitForSelector('text=marked by you');
  await p.waitForTimeout(500);
  await p.locator('.gate-toggle').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${out}/img-sheet-gatefold.png` });
  // A photo: pick a file, straighten, crop, use.
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Choose photo")')]);
  await chooser.setFiles(path.join(out, 'img-sheet-0.png'));
  await p.waitForSelector('.photo-editor canvas');
  await p.waitForTimeout(800);
  await p.locator('input[aria-label="Straighten angle"]').fill('6');
  const g = await p.locator('.pe-handle.br').boundingBox();
  await p.mouse.move(g.x + 10, g.y + 10); await p.mouse.down(); await p.mouse.move(g.x - 60, g.y - 120, { steps: 6 }); await p.mouse.up();
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${out}/img-editor.png` });
  await p.click('button:has-text("Use photo")');
  await p.waitForSelector('text=Photo added');
  await p.waitForTimeout(1200);
  await p.locator('.assign-item').last().scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${out}/img-sheet-photo.png` });
  await p.click('button[aria-label="Close"]');
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `${out}/img-record-prompt.png` });
  // Inserts.
  await p.click('button:has-text("Inserts")');
  await settle(() => { const i = window.__inspector; return i && i.ins > 1.98 && Math.abs(i.insVel) < 0.01; });
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${out}/ins-out.png` });
  await p.click('button:has-text("Turn over")');
  await settle(() => { const i = window.__inspector; return i && Math.abs(i.insFlip - Math.PI) < 0.01; });
  await p.screenshot({ path: `${out}/ins-back.png` });
  await p.click('button:has-text("Put back")');
  await settle(() => { const i = window.__inspector; return i && i.ins < 0.01; });
  await p.click('button[aria-label="Back"]'); await p.waitForTimeout(800);
  // CD booklet.
  await openRecord('Kind of Blue', 'CD');
  await p.click('button[aria-label^="Images"]');
  await p.click('button:has-text("Find on Cover Art Archive")');
  await p.waitForSelector('text=/Added \\d+ images?/');
  await p.click('button[aria-label="Close"]');
  await p.waitForTimeout(2500);
  await p.click('button:has-text("Inserts")');
  await settle(() => { const i = window.__inspector; return i && i.ins > 1.98 && Math.abs(i.insVel) < 0.01; });
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${out}/ins-cd-booklet.png` });
  console.log(logs.filter((l) => !/403|404|api.github|GL Driver|THREE.Clock/.test(l)).slice(0, 10).join('\n'));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
