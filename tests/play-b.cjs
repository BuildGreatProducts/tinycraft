// Caves, night, danger, water and the finale, set up directly in the running game.
const assert = require('assert');
module.exports = async ({ page, run, shot, sim }) => {
  const ok = (n, c, x = '') => { console.log(`${c ? 'ok  ' : 'FAIL'} ${n} ${x}`); if (!c) global.bad = 1; };
  const ids = await run(() => import('/src/world/blocks.ts').then((m) => ({ ...m.B }))); await run(async () => { window.HOME = (await import('/src/world/atlas.ts')).HOME; G.ERR = (await import('/src/game/errands.ts')).ERRANDS.map((e) => e.id); }); await require('./lib.cjs')({ page, run, sim }).wide(); await sim(0.5);
  // the crystal cavern
  await run(() => { const c = HOME.crystal; for (let d = 0; d < 6; d++) for (const [i, k] of [[d, 0], [0, d], [-d, 0], [0, -d]]) for (let y = c[1] - 3; y < c[1] + 4; y++) if (!G.w.get(c[0] + i, y, c[2] + k) && !G.w.get(c[0] + i, y + 1, c[2] + k) && G.w.solid(c[0] + i, y - 1, c[2] + k)) { Object.assign(G.pb, { x: c[0] + i + 0.5, y, z: c[2] + k + 0.5 }); return; } }); await sim(2.5); ok('cave is dark', await run(() => G.cave > 0.6), await run(() => G.cave.toFixed(2))); ok('cutaway opens', await run(() => G.cut > 0.9)); await shot('cave');
  // the way into the mine
  await run(() => { const c = HOME.mine; Object.assign(G.pb, { x: c[0] + 0.5, y: c[1] + 0.2, z: c[2] + 0.5 }); }); await sim(2); await shot('mine');
  // inside the great hall
  await run(() => { G.time = 0.9; Object.assign(G.pb, { x: 41.5, y: 33.2, z: 23.5 }); }); await sim(2); await shot('hall'); console.log(await run(() => JSON.stringify([G.pb.x, G.pb.y, G.pb.z, G.cut])));
  // night gloams far from lamps
  await run(() => { G.time = 0.95; Object.assign(G.pb, { x: 62.5, y: G.w.colH ? 24 : 24, z: 50.5 }); G.pb.y = G.w.top(62, 50) + 1; }); let n = 0, waited = 0; await run(() => { G.freeze = true; }); while (!n && waited < 90) { await sim(3); waited += 3; n = await run(() => G.life.gloams.length); } await run(() => { G.freeze = false; }); ok('gloams come at night', n > 0, `${n} after ${waited}s`); // spawning is random, a try every 2.4s
  await run(() => { const g = G.life.gloams[0], p = G.pb; g.b.x = p.x + 1; g.b.z = p.z + 0.6; g.b.y = p.y + 0.2; g.hop = 3; }); await sim(0.2); await shot('gloam'); await run(() => { window.bopped = G.life.gloams[0]; G.hit(window.bopped); }); await sim(0.4); await run(() => { const g = window.bopped; g.b.x = G.pb.x + 1; g.b.z = G.pb.z; G.hit(g); }); await sim(0.1); ok('two bops pop a gloam', await run(() => !G.life.gloams.includes(window.bopped))); // follow the one we hit: another may spawn meanwhile
  await run(() => { for (const g of G.life.gloams) g.hp = 0; G.hp = 6; G.hurtT = 0; G.damage(1); }); ok('damage costs a candle', (await run(() => G.hp)) === 5); ok('candle goes out', (await page.locator('#candles .out').count()) === 1);
  // water runs into a dug channel and dries when cut
  const w = await run((B) => { for (let z = 30; z < 60; z++) for (let x = 48; x < 64; x++) for (let y = 16; y < 21; y++) if (G.w.get(x, y, z) === B.WATER && G.w.getMeta(x, y, z) === 0) for (const [i, k] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (G.w.solid(x + i, y, z + k) && G.w.solid(x + i, y - 1, z + k)) { G.w.set(x + i, y, z + k, 0); return [x + i, y, z + k]; } }, ids); await sim(1.5); ok('water flows into a hole', (await run(([x, y, z]) => G.w.get(x, y, z), w)) === ids.WATER);
  // falling off the world comes back
  await run(() => { G.hurtT = 0; Object.assign(G.pb, { x: 2, y: 30, z: 2, vx: 0, vz: 0 }); }); await sim(5); ok('falling off returns you', await run(() => G.pb.y > 15), await run(() => G.pb.y.toFixed(1)));
  // relight the beacon
  await run(() => { const b = HOME.beacon; G.time = 0.83; Object.assign(G.pb, { x: b[0] + 1.5, y: b[1] + 0.1, z: b[2] + 1.5, vx: 0, vz: 0 }); for (const id of G.ERR.slice(0, G.ERR.indexOf('beacon'))) G.errands.done.add(id); G.errands.n = 0; }); await sim(1); await run((B) => { const [x, y, z] = HOME.beacon; G.w.set(x, y, z, B.BEACON, 0); G.tryBeacon(x, y, z); }, ids); await sim(3.2); await shot('finale'); ok('beacon lit', await run(() => G.lit)); ok('and the next errand looks further afield', await run(() => G.errands.cur.id === 'dragon'), await run(() => G.errands.cur.id));
  assert(!global.bad, 'some checks failed');
};
