/**
 * The things there are to do, in a few separate lines. Each line can be followed, left, or finished in passing.
 * The first day comes first and leads the player by the hand; everything after it opens at once.
 */
export interface Errand { id: string; title: string; how: string; touch?: string; goal: number; talk: string; /** a place to point at */ to?: string }
export interface Arc { id: string; title: string; sum: string; steps: Errand[] }
const E = (id: string, title: string, how: string, goal: number, talk: string, o: Partial<Errand> = {}): Errand => ({ id, title, how, goal, talk, ...o });
export const ARCS: Arc[] = [
  { id: 'first', title: 'The first day', sum: 'A thimble has turned up in the kitchen floor, and it fits you. Nan Bodkin thinks you had better learn to use it.', steps: [
    E('walk', 'Find your feet', 'Walk with W A S D', 5, 'Fresh boots! Have a wander, the green is lovely today.', { touch: 'Drag the round stick to walk' }),
    E('nan', 'Speak to Nan Bodkin', 'Nan is out on the green, by the path', 1, 'Nan is looking for you.'),
    E('log', 'Gather oak logs', 'Hold the left button on a tree trunk', 3, 'Chop a trunk low down and the whole tree comes along. Mind your toes.', { touch: 'Press and hold on a tree trunk' }),
    E('plank', 'Saw some planks', 'Open your pack with Tab, and make planks', 4, 'One log, four planks. Best bargain on the rock.', { touch: 'Open your pack, and make planks' }),
    E('mend', 'Mend the bridge', 'Hold planks, then right click each gap', 3, 'The bridge wants its middle back.', { touch: 'Hold planks, switch Dig to Build, and tap each gap' }),
    E('thread', 'Pull the old thread', 'Go up to the great spool in the stone ring', 1, 'That thimble of yours hums near the stone ring. Go and pull at the old spool.'),
    E('gust', 'Weave a Gust', 'Press C twice for Gale and Gale, then G to weave', 1, 'Two threads on the needle make a stitch. Any two will do something.', { touch: 'Tap Gale twice, then tap the hoop' }),
    E('lamp', 'Set out a lantern', 'Hold the lantern, and right click where it is marked', 1, 'They cannot stand a lantern. Or so everyone says.', { touch: 'Hold the lantern, switch Dig to Build, and tap the mark' }),
    E('echo', 'Follow the loose thread', 'It is out on the green, where the knocking was', 1, 'Give it a pull. You have the finger for it.'),
    E('leave', 'Say goodbye to Nan', 'Nan has something to show you', 1, 'Ready, are you?')] },
  { id: 'threads', title: 'Five threads', sum: 'Ember, Dew, Gale, Root and Moon. Old spools keep them, all over the realm, and the Great Loom in Candlemarch wants all five.', steps: [
    E('road', 'Cross the viaduct', 'Follow the road south to Brindlewick', 1, 'The road south goes to Brindlewick. Good bread there. Better horses.', { to: 'brindlewick' }),
    E('horse', 'Borrow a horse', 'Take any with a saddle on, at the Brindlewick stables', 1, 'Take any with a saddle on. They all know the way back.', { to: 'brindlewick' }),
    E('capital', 'Ride to Candlemarch', 'The city road runs on south', 1, 'Candlemarch! You will smell the wax before you see the towers.', { to: 'candlemarch' }),
    E('gate', "Thread the needle's eye", 'Step into a violet arch, and choose where to step out', 1, "Every town has a needle's eye. Step through one and out of another. Do not think about it too hard.", { to: 'candlemarch' }),
    E('embers', 'Learn Ember', 'Pull the thread at Sunspindle, far to the north east', 1, 'They keep the Ember spool in Sunspindle, under the biggest dome. Warm hands, those people.', { to: 'sunspindle' }),
    E('dews', 'Learn Dew', 'Go south to Petalmere, where it is always spring', 1, 'Petalmere is all water and blossom. The Dew spool stands in the middle of the lake garden.', { to: 'petalmere' }),
    E('moons', 'Learn Moon', 'Find Moonwick, out in the glowing fen', 1, 'Moonwick is best seen at night. So is everybody in it.', { to: 'moonwick' }),
    E('loom', 'Wind the Great Loom', 'Take all five threads to the Loom in Candlemarch', 1, 'The Loom has been slack for a hundred years. All five threads, that is what it wants.', { to: 'candlemarch' })] },
  { id: 'keep', title: 'The cold beacon', sum: 'The tall tower at Thimblekeep has been dark since before Nan was born. It would take copper, moonglass, and someone stubborn.', steps: [
    E('cobble', 'Collect cobbles', 'Dig any stone, slow but steady', 6, 'Bare hands will do for stone, if you are stubborn.'),
    E('pick', 'Make a stone pick', 'Two planks and three cobbles', 1, 'A proper pick makes a proper hole.'),
    E('ember', 'Find emberstone', 'It glows orange in the cliffs, and in the old mine', 3, 'The old mine is past the bridge, under the waterfall hill. It glows in there.'),
    E('light', 'Set out lanterns', 'Make lanterns, and put them where it is dark', 3, 'You cannot have too many lanterns.'),
    E('copper', 'Dig copper', 'Look deeper in the mine', 4, 'Copper hides low down. Take a light.'),
    E('pick2', 'Forge a copper pick', 'Make it beside a workbench', 1, 'There is a workbench on the green, and one in the hall.'),
    E('moonglass', 'Fetch moonglass', 'Blue crystal, at the bottom of the mine', 3, 'Down where it is darkest, the moon left some of itself behind.'),
    E('beacon', 'Relight the beacon', 'Make a brazier, and set it on top of the tall tower', 1, 'Nobody has lit the tower since my gran was small. There are steps inside.')] },
  { id: 'wings', title: 'Something with wings', sum: 'Dragons used to carry thread for the First Weaver. They still like to be asked nicely, and they still like emberstone.', steps: [
    E('dragon', 'Befriend a dragon', "Take 3 emberstone to Dragon's Cradle", 1, 'Dragons are only large cats who like emberstone. Three pieces, held out flat.', { to: 'cradle' })] },
];
export const ERRANDS: Errand[] = ARCS.flatMap((a) => a.steps);
const REST = E('done', 'Weaver of the realm', 'Go anywhere, build anything', 1, 'Look at the seams! You could read by them.');
/** order of the to-do list in the first version of the game, for old saves */
const OLD = ['walk', 'log', 'plank', 'cobble', 'pick', 'ember', 'light', 'copper', 'pick2', 'moonglass', 'beacon', 'done'];
export class Errands {
  done = new Set<string>(); num: Record<string, number> = {}; onChange: (finished: Errand | null, arc: Arc | null) => void = () => {}; already: (id: string) => boolean = () => false;
  step(a: Arc): Errand | null { return a.steps.find((e) => !this.done.has(e.id)) ?? null; }
  /** the first thing left on the first line that has anything left */
  get cur(): Errand { for (const a of ARCS) { const e = this.step(a); if (e) return e; } return REST; }
  count(id: string) { return this.num[id] ?? 0; }
  /** jobs done out of order still count */
  bump(id: string, by = 1) {
    if (this.done.has(id)) return; const a = ARCS.find((q) => q.steps.some((e) => e.id === id)); if (!a) return; const c = this.step(a)!, e = a.steps.find((q) => q.id === id)!;
    if (c !== e) { if (e.goal === 1 && a.id !== 'first') { this.done.add(id); this.onChange(null, a); } return; }
    this.num[id] = Math.min(e.goal, this.count(id) + by); if (this.num[id] < e.goal) { this.onChange(null, a); return; }
    this.done.add(id); for (let n = this.step(a); n && this.already(n.id); n = this.step(a)) this.done.add(n.id); this.onChange(e, a);
  }
  /** the first day is over, whether or not every step of it was taken */
  closeFirst() { for (const e of ARCS[0].steps) this.done.add(e.id); }
  fromV1(i: number, n: number) { for (const id of OLD.slice(0, Math.min(i, OLD.length - 1))) this.done.add(id); if (OLD[i]) this.num[OLD[i]] = n; }
}
