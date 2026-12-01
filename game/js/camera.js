// The chase camera: rides behind and above the player's quarter, eases after the ship rather
// than snapping to the swell, swings with a mouse drag, zooms with the wheel, and shakes on recoil.

import * as THREE from 'three';

export function createCamera() {
  const cam = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.5, 9000);
  const rig = { yaw: 0.0, pitch: 0.3, dist: 52, lockYaw: false, side: 0, shake: 0, focus: new THREE.Vector3(), aim: new THREE.Vector3() };
  return {
    cam,
    rig,
    addShake(s) {
      if (rig.noShake) return;
      rig.shake = Math.min(1.2, rig.shake + s);
    },
    update(ship, input, dt, hold = false) {
      rig.yaw -= input.mouse.dx * 0.005;
      rig.pitch = Math.max(0.12, Math.min(1.2, rig.pitch + input.mouse.dy * 0.004));
      rig.dist = Math.max(30, Math.min(150, rig.dist * (1 + input.mouse.wheel * 0.08)));
      if (!input.mouse.dragging && !hold && !rig.lockYaw) rig.yaw *= 1 - Math.min(1, dt * 0.25); // drift back astern
      const heading = ship.heading + Math.PI + rig.yaw;
      const target = new THREE.Vector3(ship.x, 3, ship.z);
      rig.focus.lerp(target, 1 - Math.exp(-dt * 6));
      const horiz = Math.cos(rig.pitch) * rig.dist;
      const want = new THREE.Vector3(
        rig.focus.x + Math.sin(heading) * horiz,
        3 + Math.sin(rig.pitch) * rig.dist,
        rig.focus.z + Math.cos(heading) * horiz,
      );
      // frame offset: slide the view sideways so a sheet can sit beside the ship
      const off = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading)).multiplyScalar(rig.side);
      want.add(off);
      cam.position.lerp(want, 1 - Math.exp(-dt * 4));
      rig.aim.copy(rig.focus).add(off);
      rig.aim.y += 10;
      if (rig.shake > 0) {
        const s = rig.shake * rig.shake * 0.8;
        cam.position.x += (Math.random() - 0.5) * s;
        cam.position.y += (Math.random() - 0.5) * s;
        rig.shake = Math.max(0, rig.shake - dt * 2.2);
      }
      cam.lookAt(rig.aim);
      // the spyglass: from the quarterdeck, a narrow field on the mark
      const fov = rig.spy ? 11 : 48;
      if (Math.abs(cam.fov - fov) > 0.05) {
        cam.fov += (fov - cam.fov) * (1 - Math.exp(-dt * 7));
        cam.updateProjectionMatrix();
      }
      if (rig.spy) {
        cam.position.set(ship.x - Math.sin(ship.heading) * 8, 9, ship.z - Math.cos(ship.heading) * 8);
        cam.lookAt(rig.spy.x, 5, rig.spy.z);
      }
    },
    resize() {
      cam.aspect = innerWidth / innerHeight;
      cam.updateProjectionMatrix();
    },
  };
}
