// GameManager.js
// Máquina de estados y reglas: vueltas, controles de paso, tiempo, nitro, conos y fin de partida.
import { resolveTrack, circlesOverlap } from './Collisions.js';
import { CAR_RADIUS } from './Car.js';
import { CONE_RADIUS, ORB_RADIUS } from './Props.js';
import { formatTime } from './HUD.js';

export const STATE = {
  LOADING: 'CARGANDO', MENU: 'MENU', COUNTDOWN: 'CUENTA_ATRAS', PLAYING: 'JUGANDO',
  PAUSED: 'PAUSA', VICTORY: 'VICTORIA', DEFEAT: 'DERROTA',
};

export const DIFFICULTY = {
  facil: { label: 'Fácil', timeLimit: 150 },
  normal: { label: 'Normal', timeLimit: 110 },
  dificil: { label: 'Difícil', timeLimit: 85 },
};
export const LAPS = 3;
const CP_WINDOW = 6; // muestras de tolerancia para considerar que se cruzó un control

export class GameManager {
  constructor({ sceneMgr, track, car, props, hud, input, audio }) {
    Object.assign(this, { sceneMgr, track, car, props, hud, input, audio });
    this.state = STATE.LOADING;
    this.difficulty = 'normal';
    this.time = 0;
    this.trackIndex = -1;
    this.stats = { conesHit: 0, nitroCollected: 0, barrierHits: 0 };
  }

  // ---------- transiciones ----------
  toMenu() {
    this.state = STATE.MENU;
    this.hud.show('menu');
    this._placeCarAtStart();
  }

  start(difficulty = this.difficulty) {
    this.difficulty = difficulty;
    this.audio.init();
    this.props.setup(difficulty);
    this._placeCarAtStart();
    this.lap = 1;
    this.nextCp = 1;                 // el kart arranca pasada la meta
    this.timeLeft = DIFFICULTY[difficulty].timeLimit;
    this.raceTime = 0;
    this.lapStart = 0;
    this.lapTimes = [];
    this.stats = { conesHit: 0, nitroCollected: 0, barrierHits: 0 };
    this.wrongWay = false;
    this.countdownT = 3.5;
    this._lastCount = null;
    this.state = STATE.COUNTDOWN;
    this.hud.show('count');
    this.input.clearActions();
  }

  pause() {
    if (this.state !== STATE.PLAYING) return;
    this.state = STATE.PAUSED;
    this.hud.show('pause');
    this.audio.engine(0, false);
  }

  resume() {
    if (this.state !== STATE.PAUSED) return;
    this.state = STATE.PLAYING;
    this.hud.show(null);
  }

  _finish(win) {
    this.state = win ? STATE.VICTORY : STATE.DEFEAT;
    this.audio.engine(0, false);
    let best = this._getBest();
    let record = false;
    if (win && (best == null || this.raceTime < best)) { this._setBest(this.raceTime); best = this.raceTime; record = true; }
    win ? this.audio.chord([523, 659, 784, 1046], 0.35) : this.audio.chord([392, 311, 233], 0.4);
    const laps = this.lapTimes.map((t, i) => `Vuelta ${i + 1}: <b>${formatTime(t)}</b>`).join('<br>');
    const stats = win
      ? `Tiempo total: <b>${formatTime(this.raceTime)}</b>${record ? ' <span class="rec">¡NUEVO RÉCORD!</span>' : ''}<br>${laps}<br>`
      : `Completaste ${this.lap - 1} de ${LAPS} vueltas.<br>${laps}${laps ? '<br>' : ''}`;
    this.hud.result(win, stats +
      `Conos derribados: ${this.stats.conesHit} · Nitro recogido: ${this.stats.nitroCollected}<br>` +
      `Dificultad: ${DIFFICULTY[this.difficulty].label}`);
    this.hud.show('result');
  }

  _placeCarAtStart() {
    const i = 4; // unas muestras después de la línea de meta
    const p = this.track.points[i].clone().addScaledVector(this.track.normals[i], -2.5);
    this.car.reset(p, this.track.headingAt(i));
    this.trackIndex = i;
    this.sceneMgr.updateCamera(this.car, 0, true);
  }

  // ---------- récord en localStorage ----------
  _getBest() {
    try { const v = localStorage.getItem('turbo-best-' + this.difficulty); return v ? parseFloat(v) : null; }
    catch { return null; }
  }
  _setBest(v) { try { localStorage.setItem('turbo-best-' + this.difficulty, String(v)); } catch { /* sin almacenamiento */ } }

  // ---------- ciclo por fotograma ----------
  update(dt) {
    this.time += dt;
    const inp = this.input;

    // Acciones globales
    if (inp.consume('mute')) this.hud.message(this.audio.toggleMute() ? 'Sonido: apagado' : 'Sonido: encendido', 1);
    if (inp.consume('camera')) this.hud.setCamera(this.sceneMgr.toggleCamera());

    switch (this.state) {
      case STATE.MENU:
        if (inp.consume('confirm')) this.start();
        this._idleCamera(dt);
        break;
      case STATE.COUNTDOWN:
        this._updateCountdown(dt);
        break;
      case STATE.PLAYING:
        if (inp.consume('pause')) { this.pause(); break; }
        if (inp.consume('restart')) { this.start(); break; }
        this._updatePlaying(dt);
        break;
      case STATE.PAUSED:
        if (inp.consume('pause') || inp.consume('confirm')) this.resume();
        else if (inp.consume('restart')) this.start();
        break;
      case STATE.VICTORY:
      case STATE.DEFEAT:
        if (inp.consume('restart') || inp.consume('confirm')) this.start();
        this.sceneMgr.updateCamera(this.car, dt);
        break;
    }
    inp.clearActions();

    this.track.update(this.time);
    this.track.highlightCheckpoint(this.nextCp, this.time);
    this.props.update(dt, this.time);
    this.sceneMgr.followSun(this.car.position);
    if (this.state !== STATE.MENU && this.state !== STATE.LOADING) {
      this.hud.update({
        dt, lap: this.lap, laps: LAPS, nextCp: this.nextCp, timeLeft: this.timeLeft,
        raceTime: this.raceTime, best: this._getBest(), kmh: this.car.kmh, nitro: this.car.nitro,
        wrongWay: this.wrongWay && this.state === STATE.PLAYING,
      });
      this.hud.drawMinimap(this.car, this.track.checkpointIndices[this.nextCp]);
    }
  }

  _idleCamera(dt) {
    // Cámara orbitando el kart en el menú
    const c = this.sceneMgr.camera, p = this.car.position;
    const a = this.time * 0.25;
    c.position.set(p.x + Math.sin(a) * 14, 5, p.z + Math.cos(a) * 14);
    c.lookAt(p.x, 1, p.z);
  }

  _updateCountdown(dt) {
    this.countdownT -= dt;
    const n = Math.ceil(this.countdownT - 0.5);
    const label = n > 0 ? String(n) : '¡YA!';
    if (label !== this._lastCount) {
      this._lastCount = label;
      this.hud.countdown(label);
      this.audio.beep(n > 0 ? 440 : 880, n > 0 ? 0.15 : 0.35);
    }
    this.sceneMgr.updateCamera(this.car, dt);
    if (this.countdownT <= 0) {
      this.state = STATE.PLAYING;
      this.hud.show(null);
    }
  }

  _updatePlaying(dt) {
    const car = this.car;
    if (this.input.consume('nitro')) {
      if (car.useNitro()) { this.hud.message('¡NITRO!', 1, 'boost'); this.audio.beep(220, 0.4, 'sawtooth', 0.12); }
      else if (car.nitro === 0) this.hud.message('Sin nitro: recoge cápsulas azules', 1.2);
    }

    car.update(dt, this.input.state);

    // Barreras y superficie
    const { info, barrier } = resolveTrack(car, this.track, this.trackIndex);
    if (barrier) { this.stats.barrierHits++; this.audio.crash(); }
    const prevIndex = this.trackIndex;
    this.trackIndex = info.index;

    // Sentido contrario: rumbo opuesto a la tangente de la pista
    const t = this.track.tangents[info.index];
    const dot = car.forward.x * t.x + car.forward.z * t.z;
    this.wrongWay = dot < -0.3 && car.speed > 3;

    // Conos
    for (const cone of this.props.cones) {
      if (cone.hit) continue;
      if (circlesOverlap(car.position, CAR_RADIUS, cone.mesh.position, CONE_RADIUS)) {
        this.props.knockCone(cone, car.forward, car.speed);
        car.hit(0.55);
        this.stats.conesHit++;
        this.timeLeft -= 1;
        this.audio.crash();
        this.hud.message('¡Cono! −1 s', 1, 'bad');
      }
    }
    // Nitro
    for (const orb of this.props.orbs) {
      if (!orb.active) continue;
      if (circlesOverlap(car.position, CAR_RADIUS, orb.mesh.position, ORB_RADIUS)) {
        this.props.collectOrb(orb);
        this.stats.nitroCollected++;
        if (car.nitro < 3) car.nitro++;
        this.audio.beep(988, 0.12, 'triangle', 0.15);
        this.hud.message('+1 NITRO (Espacio)', 1, 'good');
      }
    }

    this._checkProgress(prevIndex, info.index);

    // Tiempo
    this.raceTime += dt;
    this.timeLeft -= dt;
    if (this.state === STATE.PLAYING && this.timeLeft <= 0) { this.timeLeft = 0; this._finish(false); }

    this.sceneMgr.updateCamera(car, dt);
    this.audio.engine(car.speed, this.state === STATE.PLAYING);
  }

  /** Controles de paso en orden; la vuelta cuenta al cruzar la meta tras el control 3 */
  _checkProgress(prev, cur) {
    const target = this.track.checkpointIndices[this.nextCp];
    const N = this.track.count;
    const d = Math.min(Math.abs(cur - target), N - Math.abs(cur - target));
    if (d > CP_WINDOW) return;

    if (this.nextCp === 0) {
      const lapTime = this.raceTime - this.lapStart;
      this.lapTimes.push(lapTime);
      this.lapStart = this.raceTime;
      if (this.lap >= LAPS) { this._finish(true); return; }
      this.lap++;
      this.nextCp = 1;
      this.audio.chord([660, 880], 0.2);
      this.hud.message(this.lap === LAPS ? '¡ÚLTIMA VUELTA!' : `Vuelta ${this.lap}  ·  ${formatTime(lapTime)}`, 1.8, 'good');
    } else {
      this.nextCp = (this.nextCp + 1) % 4;
      this.audio.beep(1320, 0.1, 'triangle', 0.12);
      this.hud.message('Control ✓', 0.8, 'good');
    }
  }
}
