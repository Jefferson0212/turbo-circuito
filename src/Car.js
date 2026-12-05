// Car.js
// Kart del jugador: carga el modelo .glb, aplica física arcade y anima ruedas/carrocería.
import * as THREE from 'three';
import { buildKart } from './KartFactory.js';

export const CAR_RADIUS = 1.6;   // radio de colisión (círculo en el plano XZ)

const P = {
  accel: 17,          // aceleración (u/s²)
  brake: 32,          // frenado
  reverseAccel: 9,
  maxSpeed: 36,       // velocidad máxima normal (u/s)
  maxBoost: 52,       // velocidad máxima con nitro
  maxReverse: 10,
  rollingDrag: 5,     // desaceleración sin acelerar
  offroadFactor: 0.45,// fracción de velocidad máxima sobre el césped
  turnRate: 2.1,      // rad/s a velocidad media
};

export class Car {
  constructor(scene) {
    this.root = new THREE.Group();
    this.root.name = 'jugador';
    this.body = new THREE.Group();     // permite inclinar el modelo sin tocar la física
    this.root.add(this.body);
    scene.add(this.root);

    this.position = new THREE.Vector3();
    this.heading = 0;        // ángulo en Y; adelante = (sin, 0, cos)
    this.speed = 0;
    this.steer = 0;          // -1..1 suavizado
    this.boostTime = 0;
    this.nitro = 0;          // cargas acumuladas (máx. 3)
    this.offroad = false;
    this.modelSource = 'ninguno';
    this.wheels = [];
    this.frontPivots = [];
  }

  async load(url, loader) {
    try {
      const gltf = await loader.loadAsync(url);
      this._setModel(gltf.scene);
      this.modelSource = 'glb';
    } catch (err) {
      console.warn('[Car] No se pudo cargar ' + url + '; se usa el kart procedural.', err);
      this._setModel(buildKart());
      this.modelSource = 'procedural';
      this.loadError = err;
    }
  }

  _setModel(model) {
    model.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
      if (o.name.startsWith('wheel_')) this.wheels.push(o);
      if (o.name === 'steer_FL' || o.name === 'steer_FR') this.frontPivots.push(o);
    });
    this.body.add(model);
  }

  get forward() {
    return new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
  }

  reset(position, heading) {
    this.position.copy(position);
    this.heading = heading;
    this.speed = 0;
    this.steer = 0;
    this.boostTime = 0;
    this.nitro = 0;
    this.offroad = false;
    this._sync();
  }

  useNitro() {
    if (this.nitro <= 0 || this.boostTime > 0) return false;
    this.nitro--;
    this.boostTime = 2.2;
    this.speed = Math.max(this.speed, P.maxSpeed * 0.9);
    return true;
  }

  // Golpe contra cono u otro obstáculo: pierde velocidad
  hit(factor = 0.55) {
    this.speed *= factor;
  }

  /** input: { up, down, left, right } booleanos */
  update(dt, input) {
    const boosting = this.boostTime > 0;
    if (boosting) this.boostTime -= dt;

    let max = boosting ? P.maxBoost : P.maxSpeed;
    if (this.offroad) max *= P.offroadFactor;

    // v2.0: si ya va por encima del máximo (terminó el nitro o entró al césped)
    // NO se suma aceleración; solo se desacelera de forma suave hasta el límite.
    // En v1.0 la aceleración se sumaba antes del límite suave y la velocidad
    // se estabilizaba ~24 % por encima del máximo (prueba P-02).
    if (this.speed > max) {
      this.speed = max + (this.speed - max) * Math.exp(-(this.offroad ? 3.5 : 1.8) * dt);
      if (input.down) this.speed -= P.brake * dt;
    } else if (input.up || (boosting && !input.down)) {
      const a = boosting ? P.accel * 2.6 : P.accel;   // el nitro empuja aunque no se acelere
      this.speed = Math.min(max, this.speed + a * dt);
    } else if (input.down) {
      this.speed -= (this.speed > 0.5 ? P.brake : P.reverseAccel) * dt;
    } else {
      const drag = Math.min(Math.abs(this.speed), P.rollingDrag * dt);
      this.speed -= Math.sign(this.speed) * drag;
    }
    if (this.speed < -P.maxReverse) this.speed = -P.maxReverse;

    // Dirección: suavizado y menor giro a alta velocidad
    const target = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    this.steer += (target - this.steer) * Math.min(1, 9 * dt);
    const speedFactor = THREE.MathUtils.clamp(this.speed / 10, -1, 1);
    const highSpeedDamp = 1 - 0.35 * Math.min(1, Math.abs(this.speed) / P.maxBoost);
    this.heading += P.turnRate * this.steer * speedFactor * highSpeedDamp * dt;

    // Integración de posición
    this.position.addScaledVector(this.forward, this.speed * dt);

    // Animación de ruedas y carrocería
    for (const w of this.wheels) w.rotation.x += (this.speed * dt) / 0.45;
    for (const p of this.frontPivots) p.rotation.y = this.steer * 0.45;
    this.body.rotation.z = -this.steer * Math.min(1, Math.abs(this.speed) / 30) * 0.08; // balanceo
    this.body.rotation.x = input.up ? -0.025 : input.down ? 0.03 : 0;                  // cabeceo
    this._sync();
  }

  _sync() {
    this.root.position.copy(this.position);
    this.root.rotation.y = this.heading;
  }

  get kmh() {
    return Math.round(Math.abs(this.speed) * 3.6 * 1.6); // escala visual del velocímetro
  }
}
