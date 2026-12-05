// Props.js
// Objetos interactivos sobre la pista: conos (obstáculos) y cápsulas de nitro (recogibles).
import * as THREE from 'three';

// Disposición en fracción de vuelta (t) y desplazamiento lateral (lat)
const CONES = {
  facil: [[0.12, 3], [0.33, -3.5], [0.58, 2.5], [0.86, -3]],
  normal: [[0.12, 3], [0.18, -3], [0.33, -3.5], [0.42, 3.5], [0.58, 2.5], [0.66, -2], [0.86, -3], [0.93, 3]],
  dificil: [[0.08, 0], [0.12, 3], [0.18, -3], [0.27, 1.5], [0.33, -3.5], [0.42, 3.5], [0.5, -1],
            [0.58, 2.5], [0.66, -2], [0.72, 4], [0.8, -4], [0.86, -3], [0.93, 3], [0.97, -1]],
};
const ORBS = [[0.06, -2.5], [0.22, 2.5], [0.38, 0], [0.53, -3], [0.7, 3], [0.9, 0]];

export const CONE_RADIUS = 0.7;
export const ORB_RADIUS = 1.2;
const ORB_RESPAWN = 9; // segundos

export class Props {
  constructor(scene, track) {
    this.scene = scene;
    this.track = track;
    this.group = new THREE.Group();
    this.group.name = 'objetos_pista';
    scene.add(this.group);

    // Geometrías/materiales compartidos
    this.coneGeo = new THREE.ConeGeometry(0.55, 1.4, 14);
    this.coneMat = new THREE.MeshStandardMaterial({ color: 0xff6b1a, roughness: 0.6 });
    this.baseGeo = new THREE.BoxGeometry(1.1, 0.12, 1.1);
    this.stripeGeo = new THREE.CylinderGeometry(0.3, 0.38, 0.22, 14);
    this.whiteMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.5 });
    this.orbGeo = new THREE.IcosahedronGeometry(0.85, 0);
    this.orbMat = new THREE.MeshStandardMaterial({
      color: 0x38b6ff, emissive: 0x1d8fff, emissiveIntensity: 1.6, metalness: 0.3, roughness: 0.2, flatShading: true });
    this.ringGeo = new THREE.TorusGeometry(1.15, 0.07, 8, 32);

    this.cones = [];
    this.orbs = [];
  }

  /** Reconstruye conos y nitro según la dificultad */
  setup(difficulty) {
    for (const c of this.cones) this.group.remove(c.mesh);
    for (const o of this.orbs) this.group.remove(o.mesh);
    this.cones = [];
    this.orbs = [];

    for (const [t, lat] of CONES[difficulty]) {
      const mesh = new THREE.Group();
      const cone = new THREE.Mesh(this.coneGeo, this.coneMat); cone.position.y = 0.76;
      const stripe = new THREE.Mesh(this.stripeGeo, this.whiteMat); stripe.position.y = 0.85;
      const base = new THREE.Mesh(this.baseGeo, this.coneMat); base.position.y = 0.06;
      for (const m of [cone, stripe, base]) { m.castShadow = true; mesh.add(m); }
      mesh.position.copy(this.track.pointAt(t, lat));
      mesh.name = 'cono';
      this.group.add(mesh);
      this.cones.push({ mesh, home: mesh.position.clone(), hit: false, vel: new THREE.Vector3(), spin: 0 });
    }
    for (const [t, lat] of ORBS) {
      const mesh = new THREE.Group();
      const gem = new THREE.Mesh(this.orbGeo, this.orbMat); gem.castShadow = true;
      const ring = new THREE.Mesh(this.ringGeo, this.orbMat); ring.rotation.x = Math.PI / 2;
      mesh.add(gem, ring);
      mesh.position.copy(this.track.pointAt(t, lat)).setY(1.4);
      mesh.name = 'nitro';
      this.group.add(mesh);
      this.orbs.push({ mesh, gem, ring, active: true, timer: 0, phase: Math.random() * 6 });
    }
  }

  /** El cono golpeado sale despedido en la dirección del kart */
  knockCone(cone, dir, speed) {
    cone.hit = true;
    cone.vel.copy(dir).multiplyScalar(Math.max(8, Math.abs(speed) * 0.8)).setY(6);
    cone.spin = 8 + Math.random() * 6;
  }

  collectOrb(orb) {
    orb.active = false;
    orb.timer = ORB_RESPAWN;
    orb.mesh.visible = false;
  }

  /** Animaciones: giro y flotación del nitro, física simple del cono golpeado */
  update(dt, time) {
    for (const o of this.orbs) {
      if (!o.active) {
        o.timer -= dt;
        if (o.timer <= 0) { o.active = true; o.mesh.visible = true; }
        continue;
      }
      o.gem.rotation.y += dt * 2.2;
      o.gem.rotation.x += dt * 1.1;
      o.ring.rotation.z += dt * 1.5;
      o.mesh.position.y = 1.4 + Math.sin(time * 3 + o.phase) * 0.3;
    }
    for (const c of this.cones) {
      if (!c.hit || c.vel.lengthSq() === 0) continue;
      c.vel.y -= 25 * dt;                      // gravedad
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += c.spin * dt;
      if (c.mesh.position.y <= 0) {            // toca el suelo: queda tumbado
        c.mesh.position.y = 0.3;
        c.mesh.rotation.set(Math.PI / 2, c.mesh.rotation.y, 0);
        c.vel.set(0, 0, 0);
      }
    }
  }
}
