// Helpers the tests share.
module.exports = ({ page, run, sim }) => {
  /** press through whatever is being said, giving the first reply (or the one named) when asked. Returns what was said */
  const talk = async (pick = 0, max = 60) => {
    const said = []; for (let i = 0; i < max; i++) {
      const s = await run((pick) => {
        const T = UIX.talk, q = (s) => document.querySelector(s).textContent; for (let k = 0; k < 24 && G.story.busy && !T.active; k++) step(1 / 30, false); if (!T.active) return G.story.busy ? '' : null; const m = T.mode, t = m === 'caption' ? q('#scene p') : m === 'panel' ? `[${q('#panel h2')}]` : m === 'found' ? q('#found p') : `${q('#talk h3')}: ${q('#talk p')}`;
        for (let k = 0; k < 20; k++) step(1 / 30, false); if (m === 'ask') { T.key('Space'); if (T.active && T.mode === 'ask') T.key('Digit' + (pick + 1)); } else { T.key('Space'); T.key('Space'); } return t;
      }, pick); if (s === null) break; if (s && said[said.length - 1] !== s) said.push(s);
    } return said;
  };
  /** skip the captions a new game opens with */
  const opening = async () => { for (let i = 0; i < 24 && (i < 3 || (await run(() => G.story.busy))); i++) { if (await run(() => UIX.talk.active)) await page.keyboard.press('Escape'); await sim(0.5); } };
  /** a new game with the first day behind it and the whole world open */
  const wide = async () => { if (await run(() => G.hasSave())) { await run(() => UIX.play()); return; } await run(() => { UIX.play(); }); await opening(); await run(() => { G.story.first.skip(); G.errands.closeFirst(); G.story.open = true; G.story.track = 'threads'; G.magic.lv = [0, 0, 0, 0, 0]; G.realm.seen.delete('spool:home'); G.inv.slots.fill(null); UIX.hud.needle(); G.story.ui.quest(); G.save(); }); await sim(0.2); };
  return { talk, opening, wide };
};
