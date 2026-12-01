// Gulls: a few white birds wheeling over the harbours and riding the Blacktide's quarter,
// each two flapping wings on a body, flown on lazy circles. Cheap enough to keep always on.

import * as THREE from 'three';

export function createGulls(scene, homes) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.8, side: THREE.DoubleSide });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.8, side: THREE.DoubleSide });
  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.25, 1.1, 0.05, 0, 0, 0, -0.25, 1.1, 0.05, 0, 1.3, 0.0, -0.18, 0, 0, -0.25], 3));
  wingGeo.computeVertexNormals();
  const bodyGeo = new THREE.CapsuleGeometry(0.11, 0.5, 2, 6).rotateX(Math.PI / 2);
  const birds = [];
  const count = homes.length * 5 + 6;
  for (let i = 0; i < count; i++) {
    const b = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, mat);
    const l = new THREE.Mesh(wingGeo, i % 4 ? mat : dark);
    const r = new THREE.Mesh(wingGeo, i % 4 ? mat : dark);
    r.scale.x = -1;
    b.add(body, l, r);
    b.scale.setScalar(1.6);
    scene.add(b);
    const follow = i < 6;
    const home = homes[i % homes.length];
    birds.push({ b, l, r, follow, home, rad: follow ? 14 + (i % 3) * 6 : 30 + (i * 13) % 50, h: follow ? 18 + (i % 4) * 3 : 22 + (i * 7) % 26, w: (0.25 + (i % 5) * 0.05) * (i % 2 ? 1 : -1), ph: i * 1.7 });
  }
  return {
    update(t, ship, near) {
      let cry = null;
      for (const g of birds) {
        const c = g.follow ? { x: ship.x - Math.sin(ship.heading) * 20, z: ship.z - Math.cos(ship.heading) * 20 } : g.home;
        const a = t * g.w + g.ph;
        const x = c.x + Math.cos(a) * g.rad;
        const z = c.z + Math.sin(a) * g.rad;
        const y = g.h + Math.sin(t * 0.7 + g.ph) * 2;
        g.b.position.set(x, y, z);
        g.b.rotation.set(0, -a + (g.w > 0 ? 0 : Math.PI), Math.sin(t * 0.5 + g.ph) * 0.3 * Math.sign(g.w));
        const flap = Math.sin(t * 9 + g.ph) * 0.6 * (0.5 + 0.5 * Math.sin(t * 0.8 + g.ph));
        g.l.rotation.z = flap;
        g.r.rotation.z = -flap;
        g.b.visible = Math.hypot(x - near.x, z - near.z) < 900;
        if (!cry && Math.random() < 0.0004) cry = Math.hypot(x - near.x, z - near.z);
      }
      return cry;
    },
  };
}
