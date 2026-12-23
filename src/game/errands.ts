/** The gentle to-do list that leads from first steps to a relit beacon. */
export interface Errand { id: string; title: string; how: string; touch?: string; goal: number; talk: string }
export const ERRANDS: Errand[] = [
  { id: 'walk', title: 'Stretch your legs', how: 'Wander about with WASD', touch: 'Wander about with the round stick', goal: 25, talk: 'Fresh boots! Have a wander, the green is lovely today.' },
  { id: 'log', title: 'Gather oak logs', how: 'Hold left click on a tree trunk', touch: 'Press and hold on a tree trunk', goal: 4, talk: 'Chop a trunk low down and the whole tree comes along. Mind your toes.' },
  { id: 'plank', title: 'Saw some planks', how: 'Press E and craft planks', touch: 'Open your Pack and make planks', goal: 4, talk: 'One log, four planks. Best bargain on the rock.' },
  { id: 'cobble', title: 'Collect cobbles', how: 'Dig any stone, slow but steady', goal: 6, talk: 'Bare hands will do for stone, if you are stubborn.' },
  { id: 'pick', title: 'Make a stone pick', how: 'Craft it from planks and cobbles', goal: 1, talk: 'A proper pick makes a proper hole.' },
  { id: 'ember', title: 'Find emberstone', how: 'It glows orange in the cliffs and the old mine', goal: 3, talk: 'The old mine is past the bridge, under the waterfall hill. It glows in there.' },
  { id: 'light', title: 'Set out lanterns', how: 'Craft lanterns, then right click to place', touch: 'Craft lanterns, switch Dig to Build, then tap', goal: 3, talk: 'Gloams come out at night. They cannot stand a lantern.' },
  { id: 'copper', title: 'Dig copper', how: 'Look deeper in the mine', goal: 4, talk: 'Copper hides low down. Take a light.' },
  { id: 'pick2', title: 'Forge a copper pick', how: 'Craft beside a workbench', goal: 1, talk: 'There is a workbench on the green, and one in the hall.' },
  { id: 'moonglass', title: 'Fetch moonglass', how: 'Blue crystal, at the bottom of the mine', goal: 3, talk: 'Down where it is darkest, the moon left some of itself behind.' },
  { id: 'beacon', title: 'Relight the beacon', how: 'Craft a brazier and set it atop the tall tower', goal: 1, talk: 'Nobody has lit the tower since my gran was small. There are steps inside.' },
  { id: 'done', title: 'Keeper of the light', how: 'The rock is yours. Build whatever you like', goal: 1, talk: 'Look at it burn! They can see us from the far mountains now.' },
];
export class Errands {
  i = 0; n = 0; onChange: (finished: Errand | null) => void = () => {};
  get cur() { return ERRANDS[this.i]; }
  bump(id: string, by = 1) { const c = this.cur; if (c.id !== id || this.i >= ERRANDS.length - 1) return; this.n = Math.min(c.goal, this.n + by); if (this.n >= c.goal) { this.i++; this.n = 0; this.onChange(c); } else this.onChange(null); }
}
