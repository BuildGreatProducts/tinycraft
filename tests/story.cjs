// The long story: every loose thread, everybody with something to say, every lost page, and the end of it. PART=east,west,pages,end picks some of it. The small stories are in tales.cjs.
const assert = require('assert');
module.exports = async ({ page, run, shot, sim, settle, go }) => {
  let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, typeof x === 'string' ? x : JSON.stringify(x)); }, { talk, wide } = require('./lib.cjs')({ page, run, sim }), label = () => run(() => G.prompts.cur?.label ?? '');
  await settle(60); await wide(); await run(async () => { window.E = (await import('/src/story/echoes.ts')).ECHOES; window.PP = (await import('/src/story/people.ts')).PEOPLE; window.SC = (await import('/src/story/scraps.ts')).SCRAPS; window.B = (await import('/src/world/blocks.ts')).B; });
  const stand = (x, y, z) => run(([x, y, z]) => { const p = G.pb; p.x = x; p.z = z; p.y = p.vis = y ?? G.life.groundY(x, z, p.y + 1); p.vx = p.vy = p.vz = 0; G.focus.set(p.x, p.y + 1, p.z); }, [x, y, z]);
  const places = async (half) => {
    const all = await run(() => [...new Set([...E.map((e) => e.site), ...PP.filter((p) => p.id !== 'wil').map((p) => p.site)])]);
    for (const s of all.filter((_, i) => i % 2 === half)) {
      const at = await run((s) => { const e = E.find((q) => q.site === s), p = PP.find((q) => q.site === s); return G.story.place(e ? 'echo:' + e.id : 'who:' + p.id, s, (e ?? p).off); }, s); await go(at[0], at[2]); await sim(1.2);
      const r = await run((s) => { const S = G.story, e = E.find((q) => q.site === s); return { e: e ? S.place('echo:' + e.id, s, e.off) : null, id: e?.id, gone: PP.filter((q) => q.site === s && q.id !== 'wil' && !S.folk.has(q.id)).map((q) => q.id) }; }, s); ok(`${s}: everyone is at home`, !r.gone.length, r.gone);
      if (r.e) { await stand(r.e[0] + 0.8, r.e[1], r.e[2] + 0.8); await sim(0.3); const l = await label(); await page.keyboard.press('KeyE'); await sim(0.2); const said = await talk(0, 40); ok(`${s}: a loose thread, pulled`, l === 'Pull the loose thread' && said.length > 3 && (await run((id) => G.story.echoes.includes(id) && !G.story.busy, r.id)), [l, said.length]); }
    }
  };
  const parts = {
    east: () => places(0), west: () => places(1),
    async pages() {
      // a lost box, set down on the green and opened, as often as it takes
      const read = []; let boxes = 0; await run(() => { const p = G.pb; G.life.gloams.length = 0; G.time = 0.4; window.box = [Math.floor(p.x) + 1, Math.floor(p.y + 0.2), Math.floor(p.z) + 1]; });
      for (; boxes < 70 && (await run(() => G.story.scraps.length)) < 24; boxes++) { const t = await run((n) => { const [x, y, z] = box; for (let i = 0; i < 3; i++) { G.w.set(x + (n % 7) - 3, y, z - (n % 5), 0); } const X = x + (n % 7) - 3, Z = z - (n % 5); G.w.set(X, y, Z, B.CHEST, 0); G.realm.use(X, y, Z, B.CHEST); for (let i = 0; i < 48; i++) step(1 / 30, false); return UIX.talk.mode === 'found' ? document.querySelector('#found p').textContent : null; }, boxes); if (t) { read.push(t); await page.keyboard.press('Space'); await sim(0.4); await page.waitForTimeout(5); } }
      ok('twenty-four pages, none of them twice', new Set(read).size === 24, `${new Set(read).size} pages from ${boxes} boxes`); ok('each story in its own order', await run((read) => SC.every((s) => s.p.map((q) => read.indexOf(q)).every((v, i, a) => v >= 0 && (!i || v > a[i - 1]))), read)); await run(() => UIX.show('journal', 'pages')); ok('and the journal keeps them', /24 of 24/.test(await page.textContent('#journal')), (await page.textContent('#journal')).slice(0, 80)); await shot('pages'); await run(() => UIX.close());
    },
    async end() {
      const v = await run(() => { const S = G.story; G.magic.lv = [2, 2, 2, 2, 2]; S.echoes.push(...E.slice(0, 5).map((e) => e.id)); return S.home(PP.find((q) => q.id === 'maud')); }); await go(v[0], v[2]); await sim(1);
      const maud = async () => { await run(() => { const b = G.story.folk.get('maud').b, p = G.pb; p.x = b.x + 0.9; p.z = b.z + 0.6; p.y = p.vis = b.y; }); await sim(0.5); const l = await label(); await page.keyboard.press('KeyE'); await sim(0.3); return l; };
      ok('Maud can be asked', /Maud/.test(await maud())); ok('and knows something', (await talk()).length > 5); await run(() => { const S = G.story; S.echoes.length = 0; S.echoes.push(...E.slice(0, 9).map((e) => e.id)); G.magic.loomed = true; for (const f of ['maud-first', 'maud-few', 'maud-many']) S.flags.add(f); for (const t of ['bees', 'candle', 'letter', 'admiral', 'tree']) S.tales[t] = 9; S.ui.quest(); });
      await maud(); const seen = []; for (let i = 0; i < 80; i++) { const m = await run(() => { for (let k = 0; k < 14; k++) step(1 / 30, false); const T = UIX.talk; return [T.mode, T.mode ? (document.querySelector(T.mode === 'caption' ? '#scene p' : '#talk p').textContent) : '', G.story.busy, G.story.ended]; }); if (!m[0] && !m[2] && (m[3] || i > 20)) break; if (m[0]) { if (seen[seen.length - 1] !== m[1]) seen.push(m[1]); await page.keyboard.press('Space'); await page.keyboard.press(m[0] === 'ask' ? 'Digit1' : 'Space'); } } await sim(3);
      ok('everybody pulls, and it is told to the end', await run(() => G.story.ended), seen.length + ' lines'); ok('and the player has the realm back', await run(() => !G.story.busy && !G.paused && !UIX.talk.active)); const h = await run(() => G.story.home(PP.find((q) => q.id === 'wil'))); await go(h[0], h[2]); await sim(1); ok('with one more person in it, at home on the rock', await run(() => G.story.folk.has('wil')));
    },
  };
  for (const p of (process.env.PART || 'east,west,pages,end').split(',')) { console.log('--', p); await parts[p](); } assert(!bad, bad + ' checks failed');
};
