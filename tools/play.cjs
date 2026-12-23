// Drives the real game headlessly: node tools/play.cjs scenario.js outPrefix [w] [h] [dpr]
// The scenario exports async ({ page, run, shot, sim }) => {}; `run` evaluates in the page, `sim(s)` advances time without drawing.
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const [file, out = 'shot', w = 1280, h = 800, dpr = 1] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr, hasTouch: process.env.TOUCH === '1' })).newPage(); let bad = 0;
  page.on('console', (m) => { if (m.type() !== 'debug') console.log(m.type(), m.text().slice(0, 700)); }); page.on('pageerror', (e) => { bad++; console.log('PAGEERR', (e.stack || e.message).slice(0, 700)); });
  await page.goto((process.env.URL || 'http://localhost:5199/') + '?dev'); await page.waitForFunction('window.READY', null, { timeout: 200000 });
  const run = (f, a) => page.evaluate(f, a); const sim = (s) => run((s) => { for (let i = 0; i < s * 30; i++) step(1 / 30, false); }, s);
  const shot = async (n) => { await run(() => { G.chunks.flush(0, 0, 100); step(1 / 60); G.r.getContext().finish(); }); await page.screenshot({ path: `${out}-${n}.png` }); };
  try { await require(path.resolve(file))({ page, run, shot, sim }); } catch (e) { bad++; console.log('SCENARIO', e.message.slice(0, 900)); }
  await b.close(); process.exit(bad ? 1 : 0);
})();
