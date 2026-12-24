// Runs the built dist/index.html, with no test hooks, inside a sandboxed frame with no storage and no downloads, as an embedding site would.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), http = require('http');
(async () => {
  const out = process.argv[2] || 'hosted', html = fs.readFileSync(path.join(__dirname, '../dist/index.html'));
  const srv = http.createServer((q, s) => { s.setHeader('content-type', 'text/html; charset=utf-8'); s.end(q.url.startsWith('/game') ? html : '<!DOCTYPE html><body style="margin:0"><iframe sandbox="allow-scripts" src="/game" style="border:0;width:100vw;height:100vh;display:block"></iframe>'); }).listen(0);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), page = await (await b.newContext({ viewport: { width: 720, height: 450 } })).newPage(), errs = []; let bad = 0;
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text())); page.on('request', (r) => { if (!/^(http:\/\/localhost|data:|blob:)/.test(r.url())) errs.push('outside request ' + r.url()); });
  const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x); };
  const t0 = Date.now(); await page.goto(`http://localhost:${srv.address().port}/`); const f = page.frame({ url: /game/ });
  await f.waitForFunction(() => document.body.classList.contains('title'), null, { timeout: 60000 }); ok('loads to the title', true, ((Date.now() - t0) / 1000).toFixed(1) + 's');
  ok('storage really is blocked here', await f.evaluate(() => { try { localStorage.length; return false; } catch { return true; } }));
  // without a graphics card a frame can take a second or more, so wait for progress, not for a fixed time
  await page.mouse.click(...await f.evaluate(() => { const r = document.querySelector('[data-a=play]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })); await page.keyboard.down('KeyD'); const moved = () => { const i = document.querySelector('#tag .bar i'); return i ? parseFloat(i.style.width) > 0 : false; }; await f.waitForFunction(moved, null, { timeout: 40000, polling: 300 }).then(() => ok('walking counts towards the first errand', true), () => ok('walking counts towards the first errand', false)); await page.keyboard.up('KeyD');
  await page.waitForTimeout(500);
  await page.keyboard.press('KeyP'); await page.waitForTimeout(3000); const b2 = await f.evaluate(() => { const r = document.querySelector('[data-a=snap]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); ok('P opens photo mode', b2[0] > 0); await page.mouse.click(...b2); await f.waitForFunction(() => { const i = document.querySelector('#print img'); return i && i.naturalWidth > 100; }, null, { timeout: 20000 }).then(() => ok('picture is shown when downloads are blocked', true), () => ok('picture is shown when downloads are blocked', false)); await page.waitForTimeout(500); await page.screenshot({ path: out + '-print.png' });
  ok('no errors, no outside requests', !errs.length, errs.slice(0, 4).join(' | ')); await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('ERROR', e.message.slice(0, 600)); process.exit(1); });
