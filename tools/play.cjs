// Drives the real game headlessly: node tools/play.cjs scenario.js outPrefix [w] [h] [dpr]
// The scenario exports async ({ page, run, shot, sim, settle, go }) => {}; `run` evaluates in the page, `sim(s)` advances time without drawing.
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const [file, out = 'shot', w = 1280, h = 800, dpr = 1] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr, hasTouch: process.env.TOUCH === '1' })).newPage(); let bad = 0;
  page.on('console', (m) => { if (m.type() !== 'debug') console.log(m.type(), m.text().slice(0, 700)); }); page.on('pageerror', (e) => { bad++; console.log('PAGEERR', (e.stack || e.message).slice(0, 700)); });
  await page.goto((process.env.URL || 'http://localhost:5199/') + '?dev'); for (let i = 0; !(await page.evaluate('!!window.READY')); i++) { if (bad || i > 600) { console.log('never got going'); await b.close(); process.exit(1); } await page.waitForTimeout(150); }
  const run = (f, a) => page.evaluate(f, a); const sim = (s) => run((s) => { for (let i = 0; i < s * 30; i++) step(1 / 30, false); }, s);
  // let the workers finish whatever is around the player
  const settle = async (r = 150) => { for (let i = 0; i < 400; i++) { const ok = await run((r) => { G.stream.update(G.pb.x, G.pb.z, 0.4, 200); return !G.stream.busyJobs && G.stream.ready(G.pb.x, G.pb.z, Math.min(r, G.stream.near - 9)) >= 1; }, r); if (ok) return; await page.waitForTimeout(40); } console.log('settle timed out'); };
  const shot = async (n) => { if (process.env.PICS === '0') return; await settle(); await run(() => { step(1 / 60); G.r.getContext().finish(); }); await page.screenshot({ path: `${out}-${n}.png` }); };
  // stand somewhere, wherever it is, without the fade
  const go = async (x, z, y) => { await run(([x, z]) => { const p = G.pb; if (G.travel.ride) G.travel.hopOff(true); p.x = x; p.z = z; p.y = p.vis = 60; p.vx = p.vy = p.vz = 0; G.stream.px = x; G.stream.pz = z; }, [x, z]); await settle(); await run(([y]) => { const p = G.pb; p.y = p.vis = y ?? G.life.groundY(p.x, p.z, 21); p.vy = 0; G.focus.set(p.x, p.y + 1, p.z); }, [y]); };
  try { await require(path.resolve(file))({ page, run, shot, sim, settle, go }); } catch (e) { bad++; console.log('SCENARIO', e.message.slice(0, 900)); }
  await b.close(); process.exit(bad ? 1 : 0);
})();
