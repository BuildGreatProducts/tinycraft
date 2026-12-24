// Plays with fingers only: run with TOUCH=1 at a phone size, e.g. `TOUCH=1 node tools/play.cjs tests/play-touch.cjs out 390 844`, or 844 390 for a phone on its side.
module.exports = async ({ page, run, shot, sim }) => {
  let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x); };
  const box = (q) => page.locator(q).boundingBox(), inside = (b, W, H) => b && b.width > 0 && b.x >= -1 && b.y >= -1 && b.x + b.width <= W + 1 && b.y + b.height <= H + 1, hit = (a, b) => a && b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  const { width: W, height: H } = page.viewportSize();
  await page.tap('[data-a=play]'); await sim(0.5); ok('tapping Begin starts play', (await run(() => G.mode)) === 'play');
  for (let i = 0; i < 24 && (i < 3 || (await run(() => G.story.busy))); i++) { await page.touchscreen.tap(W / 2, H * 0.4); await sim(0.6); } ok('tapping carries the opening along', await run(() => !G.story.busy && !G.paused)); await sim(5);
  await run(() => { document.getElementById('toasts').style.display = 'none'; ['plank', 'cobble', 'lantern'].forEach((k, i) => G.inv.add(k, 5 + i)); });
  const cdp = await page.context().newCDPSession(page), t = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const mid = { x: W / 2, y: H * 0.4 }; await t('touchStart', [mid]); await t('touchEnd', []); await sim(0.2);
  const cv = await box('#world'); ok('world still visible after the first touch', cv && cv.width === W && cv.height === H, JSON.stringify(cv));
  const st = await box('#stick'), pads = await box('#pads'), bar = await box('#belt'), tag = await box('#tag'), corner = await box('#corner');
  ok('stick and pads on screen', inside(st, W, H) && inside(pads, W, H)); ok('stick and pads do not overlap', !hit(st, pads));
  ok('hotbar fits the screen', inside(bar, W, H), JSON.stringify(bar)); ok('hotbar clear of stick and pads', !hit(bar, st) && !hit(bar, pads)); ok('errand tag clear of the buttons', inside(corner, W, H) && !hit(tag, corner), JSON.stringify([tag, corner]));
  const p0 = await run(() => ({ x: G.pb.x, z: G.pb.z })); const c = { x: st.x + st.width / 2, y: st.y + st.height / 2 };
  await t('touchStart', [c]); await t('touchMove', [{ x: c.x + 45, y: c.y }]); await sim(0.8); const p1 = await run(() => ({ x: G.pb.x, z: G.pb.z })); await t('touchEnd', []);
  ok('stick walks the player', Math.hypot(p1.x - p0.x, p1.z - p0.z) > 0.8, Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(2));
  await sim(0.6); const p2 = await run(() => ({ x: G.pb.x, z: G.pb.z })); await sim(0.5); const p3 = await run(() => ({ x: G.pb.x, z: G.pb.z })); ok('letting go stops', Math.hypot(p3.x - p2.x, p3.z - p2.z) < 0.05);
  const v0 = await run(() => G.viewT); await t('touchStart', [{ x: W / 2 - 30, y: H * 0.35 }, { x: W / 2 + 30, y: H * 0.35 }]); for (let i = 1; i < 6; i++) await t('touchMove', [{ x: W / 2 - 30 - i * 14, y: H * 0.35 }, { x: W / 2 + 30 + i * 14, y: H * 0.35 }]); await t('touchEnd', []);
  const v1 = await run(() => G.viewT); ok('pinching out zooms in', v1 < v0 - 1, `${v0} -> ${v1}`);
  ok('hints speak of fingers, not keys', !/WASD|click|Press E/.test(await page.textContent('#tag')), await page.textContent('#tag .how'));
  const fits = async (w, q) => { await run((w) => UIX.show(w), w); await run(() => document.getAnimations().forEach((a) => { if (isFinite(a.effect.getComputedTiming().endTime)) a.finish(); })); const b = await box(q); ok(`${w} panel is no wider than the screen`, b.x >= 0 && b.x + b.width <= W, JSON.stringify(b)); await shot(w); };
  await sim(1); await shot('play'); await fits('pack', '#tome'); for (const w of ['chart', 'book', 'journal', 'menu', 'help']) await fits(w, '#tome');
  // knowing magic and riding a dragon is when the most is on screen at once
  await run(() => { UIX.close(); G.story.first.skip(); G.errands.closeFirst(); G.story.open = true; G.magic.lv = [1, 1, 1, 1, 1]; UIX.hud.needle(); const p = G.pb, b = G.life.add('dragon', p.x, p.y, p.z, 0, -1); b.tame = true; G.travel.own.dragon = 0; G.travel.mount(b); G.travel.flying = true; document.getElementById('toasts').style.display = ''; document.getElementById('toasts').textContent = ''; UIX.toast('Your thread has run out. It winds back by itself, faster beside a seam'); step(0.4, false); });
  const need = await box('#hoop'), stick2 = await box('#stick'), toast = await box('#toasts'), belt2 = await box('#candles'), vis = []; for (const e of await page.locator('#pads button:visible').all()) vis.push([await e.textContent(), await e.boundingBox()]);
  ok('a dragon offers Rise, Sink and Off', ['Rise', 'Sink', 'Off'].every((n) => vis.some((v) => v[0] === n)), vis.map((v) => v[0]).join(' ')); ok('needle fits the screen', inside(need, W, H), JSON.stringify(need)); ok('needle clear of stick, pads and candles', !hit(need, stick2) && !hit(need, belt2) && !vis.some((v) => hit(need, v[1])), JSON.stringify([need, stick2, belt2])); ok('buttons stay on screen', vis.every((v) => inside(v[1], W, H))); ok('messages clear of needle, buttons and errand', !hit(toast, need) && !hit(toast, tag) && !hit(toast, corner) && !vis.some((v) => hit(toast, v[1])), JSON.stringify(toast)); ok('stick clear of the buttons', !vis.some((v) => hit(stick2, v[1])));
  await page.tap('#spools [data-th="2"]'); await page.tap('#spools [data-th="2"]'); await sim(0.1); ok('tapping two spools readies a stitch', (await page.textContent('#stitch')).includes('Gust'), await page.textContent('#stitch')); await shot('dragon');
  if (bad) throw new Error(bad + ' touch checks failed');
};
