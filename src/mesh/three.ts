import * as THREE from 'three';
import { Geo, GeoData } from './geo';
import type { WaterData } from './water';

const ball = (g: THREE.BufferGeometry, b: number[]) => { g.boundingSphere = new THREE.Sphere(new THREE.Vector3(b[0], b[1], b[2]), b[3] + 0.5); return g; };
export function solidGeometry(d: GeoData): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(d.nrm, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(d.col, 4, true)); g.setAttribute('ext', new THREE.BufferAttribute(d.ext, 4, false)); g.setIndex(new THREE.BufferAttribute(d.idx, 1));
  return ball(g, d.ball);
}
export function waterGeometry(d: WaterData): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(d.nrm, 3)); g.setAttribute('wat', new THREE.BufferAttribute(d.wat, 4)); g.setIndex(new THREE.BufferAttribute(d.idx, 1)); return ball(g, d.ball);
}
Geo.make = solidGeometry;
/** world chunks are never edited in place, so the CPU copy can go once the card has it */
export function release(g: THREE.BufferGeometry) { for (const a of [...Object.values(g.attributes), g.index!]) (a as THREE.BufferAttribute).onUpload(function (this: any) { this.array = this.array.constructor.from([]); }); return g; }
