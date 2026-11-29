// The wall archers carry the stave in the left palm. Both string halves meet at the drawing fingers.
import * as THREE from 'three';
import { visualRandom } from './util.js';

const up = new THREE.Vector3(0, 1, 0), forward = new THREE.Vector3(0, 0, 1);
const rest = new THREE.Vector3(0, 0.05, 0), nock = new THREE.Vector3(), dir = new THREE.Vector3();
const tips = [-1, 1].map(side => new THREE.Vector3(0, side * 0.64, -0.21));
const slack = new THREE.Vector3(0, rest.y, tips[0].z);

export class ArcherBow extends THREE.Group {
  constructor(M) {
    super();
    const points = [-1, -0.77, -0.45, 0, 0.45, 0.77, 1].map(y =>
      new THREE.Vector3(0, 0.64 * y, -0.28 * y * y + 0.07 * y ** 8));
    const stave = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 18, 0.027, 7, false), M.leather);
    stave.castShadow = true;
    this.add(stave);
    const string = new THREE.CylinderGeometry(0.007, 0.007, 1, 4);
    const cord = new THREE.Mesh(string, M.bone);
    // The original rig constructed a stave and a cord before spawning the next enemy.
    // Keep the extra detail out of the random stream that chooses enemy strafing directions.
    visualRandom(() => {
      this.strings = [cord, cord.clone()];
      for (const tip of tips) {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.027, 7, 5), M.bone);
        cap.scale.y = 1.6; cap.position.copy(tip); this.add(cap);
      }
      this.arrow = new THREE.Group();
      const shaft = new THREE.CylinderGeometry(0.012, 0.012, 0.85, 5);
      shaft.rotateX(Math.PI / 2); shaft.translate(0, 0, 0.425);
      this.arrow.add(new THREE.Mesh(shaft, M.leather));
      const feathers = new THREE.OctahedronGeometry(1);
      feathers.scale(0.028, 0.035, 0.077); feathers.translate(0, 0, 0.077);
      this.arrow.add(new THREE.Mesh(feathers, M.bone));
      this.add(...this.strings, this.arrow);
    });
    this.setNock(null);
  }

  setNock(fingers, contact = 0) {
    if (fingers) this.worldToLocal(nock.copy(fingers)).lerp(slack, 1 - contact);
    else nock.copy(slack);
    for (let i = 0; i < tips.length; i++) {
      const line = this.strings[i], tip = tips[i];
      dir.subVectors(tip, nock);
      line.scale.y = dir.length();
      line.position.copy(nock).lerp(tip, 0.5);
      line.quaternion.setFromUnitVectors(up, dir.normalize());
    }
    this.arrow.visible = !!fingers && contact > 0.5;
    if (this.arrow.visible) {
      this.arrow.position.copy(nock);
      this.arrow.quaternion.setFromUnitVectors(forward, dir.subVectors(rest, nock).normalize());
    }
  }
}
