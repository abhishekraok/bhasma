import * as THREE from 'three';
import { band, cord, oval, panel, sculptFace, sweepPart } from '../cast-sculpt.js';

export function dressBhasmasuraHead(head, M, eyeMat) {
  const { front, paint } = sculptFace(head, M, eyeMat, {
    jaw: 0.102, cheek: 0.114, temple: 0.107, nose: 0.126, mouth: 0.046, eye: 0.018, scowl: 0.018,
  });
  const powder = new THREE.MeshStandardMaterial({ color: 0xe1d9c7, roughness: 1 });
  for (let i = 0; i < 3; i++) {
    const y = 0.168 + i * 0.017, w = 0.075 - i * 0.006;
    const line = [[-w, y - 0.004], [-w * 0.6, y + 0.002], [-w * 0.2, y],
      [w * 0.29, y + 0.005], [w * 0.7, y + 0.003], [w, y + 0.006]];
    cord(head, powder, line.map(([x, h]) => [x, h, front(x, h) + 0.006]), 0.0045);
  }
  paint(M.cloth2, [[0.005, 0.205], [0.014, 0.181], [0.006, 0.158], [-0.006, 0.167], [-0.005, 0.19]], 0.012);

  // Dust gathers on the edges of fissures. The hands supply the only steady fire.
  const cracks = [
    [[0.076, 0.153], [0.091, 0.124], [0.074, 0.106], [0.075, 0.085], [0.053, 0.076]],
    [[-0.086, 0.133], [-0.072, 0.109], [-0.082, 0.092], [-0.065, 0.071], [-0.057, 0.048]],
    [[0.043, 0.038], [0.023, 0.024], [0.025, 0.007]],
  ];
  for (const line of cracks) {
    cord(head, M.dark, line.map(([x, y]) => [x, y, front(x, y) + 0.003]), 0.0038);
    cord(head, powder, line.map(([x, y]) => [x - 0.004, y, front(x - 0.004, y) + 0.002]), 0.0022);
  }

  // The flattened topknot is pulled toward the nape, leaving the crown of the head reachable.
  oval(head, M.hair, 0, 0.202, -0.037, 0.107, 0.071, 0.079);
  sweepPart(head, M.hair, [[0.003, 0.226, -0.069, 0.083, 0.058], [-0.015, 0.261, -0.098, 0.075, 0.056],
    [-0.022, 0.298, -0.114, 0.052, 0.046], [-0.011, 0.324, -0.128, 0.018, 0.024]]);
  for (let i = 0; i < 11; i++) {
    const a = (i - 5) * 0.237, x = Math.sin(a) * 0.101, z = -0.049 - Math.cos(a) * 0.060;
    sweepPart(head, i % 3 ? M.hair : M.cloth, [[x * 0.67, 0.259, z + 0.017, 0.021],
      [x, 0.161, z - 0.008, 0.021], [x * 1.11, -0.008, z - 0.049, 0.018, 0.015],
      [x * 0.91 + (i % 3 - 1) * 0.029, -0.164 - (i % 4) * 0.041, z - 0.091, 0.004]]);
  }
  band(head, M.cloth2, 0.265, 0.073, 0.054, 0.009, -0.098);
  band(head, M.cloth, 0.278, 0.070, 0.052, 0.006, -0.105);
  oval(head, M.cloth2, -0.068, 0.267, -0.127, 0.024, 0.019, 0.016);
  return [powder];
}

export function dressBhasmasura(rig) {
  const { skin, chest, hips, armR, armL, legR, legL, M } = rig;
  // Mottled soot survives the colour change as the body turns to ash.
  const pos = skin.geometry.attributes.position, colours = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const swirls = Math.sin(y * 22 + x * 11 + Math.sin(z * 32 - x * 15));
    const mottling = swirls * Math.sin(z * 29 + x * 25) + 0.39 * Math.sin(x * 83 - y * 57 + z * 43);
    const shade = 0.88 + 0.15 * mottling;
    colours.set([shade * 1.04, shade * 0.97, shade * 0.91], i * 3);
  }
  skin.geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  const ashSkin = M.skin.clone();
  ashSkin.vertexColors = true;
  // Rigid parts share the burn colours without needing the skinned body's vertex colours.
  ashSkin.color = M.skin.color;
  ashSkin.emissive = M.skin.emissive;
  skin.material[0] = ashSkin;
  rig.mats.push(ashSkin);

  // Rudraksha and red knotted cords over the bare chest and wrists.
  for (let strand = 0; strand < 2; strand++) {
    const count = 11 + strand * 4;
    const curve = Array.from({ length: count }, (_, i) => {
      const a = (i / (count - 1) - 0.5) * 2.6;
      return [Math.sin(a) * (0.126 + strand * 0.019), 0.305 - Math.cos(a) * (0.114 + strand * 0.088),
        0.103 + Math.cos(a) * (0.065 - strand * 0.003)];
    });
    cord(chest, M.cloth2, curve, 0.006);
    for (let i = 0; i < count; i++) {
      const [x, y, z] = curve[i];
      oval(chest, M.bone, x, y, z + 0.006, 0.012, 0.015, 0.013, i * 0.94);
    }
  }
  for (const { fo } of [armR, armL]) {
    for (let i = 0; i < 3; i++) band(fo, i === 1 ? M.cloth : M.cloth2, -0.243 + i * 0.019, 0.053, 0.05, 0.007);
  }
  for (const { sh } of [legR, legL]) {
    for (const y of [-0.384, -0.347]) band(sh, M.cloth2, y, 0.051, 0.051, 0.009);
    for (const x of [-0.026, 0, 0.026]) oval(sh, M.bone, x, -0.365, 0.052, 0.012, 0.014, 0.010);
  }
  for (let i = 0; i < 3; i++) band(hips, i % 2 ? M.cloth : M.cloth2, 0.042 + i * 0.018, 0.202, 0.154, 0.014);
  panel(hips, M.cloth2, M.cloth, 0.119, 0.44, -0.060, 0.071, 0.183, -0.18);
  panel(hips, M.cloth, M.cloth2, 0.168, 0.38, 0.065, 0.064, 0.174, 0.25);
  panel(hips, M.cloth, M.cloth2, 0.237, 0.39, 0.015, 0.058, -0.167, 0.16, true);
  oval(hips, M.cloth2, 0.142, 0.059, 0.12, 0.043, 0.031, 0.026, -0.4);
}
