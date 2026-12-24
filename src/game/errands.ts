/** The gentle to-do list: first steps on the rock, out over the viaduct, round the realm, and home again. */
export interface Errand { id: string; title: string; how: string; touch?: string; goal: number; talk: string; /** a place the compass should point to */ to?: string }
export const ERRANDS: Errand[] = [
  { id: 'walk', title: 'Stretch your legs', how: 'Wander about with WASD', touch: 'Wander about with the round stick', goal: 25, talk: 'Fresh boots! Have a wander, the green is lovely today.' },
  { id: 'log', title: 'Gather oak logs', how: 'Hold left click on a tree trunk', touch: 'Press and hold on a tree trunk', goal: 4, talk: 'Chop a trunk low down and the whole tree comes along. Mind your toes.' },
  { id: 'plank', title: 'Saw some planks', how: 'Press E and craft planks', touch: 'Open your Pack and make planks', goal: 4, talk: 'One log, four planks. Best bargain on the rock.' },
  { id: 'thread', title: 'Pull a thread', how: 'Click the great spool in the stone ring, past the bridge', touch: 'Tap the great spool in the stone ring, past the bridge', goal: 1, talk: 'That thimble of yours hums near the stone ring. Go and pull at the old spool.' },
  { id: 'gust', title: 'Weave a Gust', how: 'Press C twice for Gale and Gale, then G to cast', touch: 'Tap Gale twice, then tap the needle', goal: 1, talk: 'Two threads on the needle make a stitch. Any two will do something.' },
  { id: 'road', title: 'Cross the viaduct', how: 'Follow the road off the south edge to Brindlewick', goal: 1, to: 'brindlewick', talk: 'The road south goes to Brindlewick. Good bread there. Better horses.' },
  { id: 'horse', title: 'Borrow a horse', how: 'Click a saddled horse at the stables, then ride', touch: 'Tap a saddled horse at the stables, then ride', goal: 1, to: 'brindlewick', talk: 'Take any with a saddle on. They all know the way back.' },
  { id: 'capital', title: 'Ride to Candlemarch', how: 'The city road runs south. Press M for the map', touch: 'The city road runs south. Tap Map to see it', goal: 1, to: 'candlemarch', talk: 'Candlemarch! You will smell the wax before you see the towers.' },
  { id: 'gate', title: "Thread the needle's eye", how: 'Step into the violet arch and choose Thimblekeep', goal: 1, to: 'candlemarch', talk: "Every town has a needle's eye. Step through one and out of another. Do not think about it too hard." },
  { id: 'cobble', title: 'Collect cobbles', how: 'Dig any stone, slow but steady', goal: 6, talk: 'Bare hands will do for stone, if you are stubborn.' },
  { id: 'pick', title: 'Make a stone pick', how: 'Craft it from planks and cobbles', goal: 1, talk: 'A proper pick makes a proper hole.' },
  { id: 'ember', title: 'Find emberstone', how: 'It glows orange in the cliffs and the old mine', goal: 3, talk: 'The old mine is past the bridge, under the waterfall hill. It glows in there.' },
  { id: 'light', title: 'Set out lanterns', how: 'Craft lanterns, then right click to place', touch: 'Craft lanterns, switch Dig to Build, then tap', goal: 3, talk: 'Gloams come out at night. They cannot stand a lantern.' },
  { id: 'copper', title: 'Dig copper', how: 'Look deeper in the mine', goal: 4, talk: 'Copper hides low down. Take a light.' },
  { id: 'pick2', title: 'Forge a copper pick', how: 'Craft beside a workbench', goal: 1, talk: 'There is a workbench on the green, and one in the hall.' },
  { id: 'moonglass', title: 'Fetch moonglass', how: 'Blue crystal, at the bottom of the mine', goal: 3, talk: 'Down where it is darkest, the moon left some of itself behind.' },
  { id: 'beacon', title: 'Relight the beacon', how: 'Craft a brazier and set it atop the tall tower', goal: 1, talk: 'Nobody has lit the tower since my gran was small. There are steps inside.' },
  { id: 'embers', title: 'Learn Ember', how: 'Pull the thread at Sunspindle, far to the north east', goal: 1, to: 'sunspindle', talk: 'They keep the Ember spool in Sunspindle, under the biggest dome. Warm hands, those people.' },
  { id: 'dragon', title: 'Befriend a dragon', how: "Bring 3 emberstone to Dragon's Cradle", goal: 1, to: 'cradle', talk: 'Dragons are only large cats who like emberstone. Three pieces, held out flat.' },
  { id: 'dews', title: 'Learn Dew', how: 'Fly south to Petalmere, where it is always spring', goal: 1, to: 'petalmere', talk: 'Petalmere is all water and blossom. The Dew spool stands in the middle of the lake garden.' },
  { id: 'moons', title: 'Learn Moon', how: 'Find Moonwick, out in the glowing fen', goal: 1, to: 'moonwick', talk: 'Moonwick is best seen at night. So is everybody in it.' },
  { id: 'loom', title: 'Wind the Great Loom', how: 'Bring all five threads to the cathedral in Candlemarch', goal: 1, to: 'candlemarch', talk: 'The Loom has been slack for a hundred years. All five threads, that is what it wants.' },
  { id: 'done', title: 'Weaver of the realm', how: 'The seams are bright again. Go anywhere, build anything', goal: 1, talk: 'Look at the seams! You could read by them.' },
];
/** order of the to-do list in the first version of the game, for old saves */
const OLD = ['walk', 'log', 'plank', 'cobble', 'pick', 'ember', 'light', 'copper', 'pick2', 'moonglass', 'beacon', 'done'];
export class Errands {
  done = new Set<string>(); n = 0; onChange: (finished: Errand | null) => void = () => {}; already: (id: string) => boolean = () => false;
  get i() { const k = ERRANDS.findIndex((e) => !this.done.has(e.id)); return k < 0 ? ERRANDS.length - 1 : k; }
  get cur() { return ERRANDS[this.i]; }
  /** jobs done out of order still count */
  bump(id: string, by = 1) {
    const c = this.cur; if (c.id !== id) { if (id !== 'done' && ERRANDS.some((e) => e.id === id && e.goal === 1)) this.done.add(id); return; } if (this.i >= ERRANDS.length - 1) return;
    this.n = Math.min(c.goal, this.n + by); if (this.n >= c.goal) { this.done.add(c.id); this.n = 0; while (this.i < ERRANDS.length - 1 && this.already(this.cur.id)) this.done.add(this.cur.id); this.onChange(c); } else this.onChange(null);
  }
  fromV1(i: number, n: number) { for (const id of OLD.slice(0, Math.min(i, OLD.length - 1))) this.done.add(id); this.n = OLD[i] === this.cur.id ? n : 0; }
}
