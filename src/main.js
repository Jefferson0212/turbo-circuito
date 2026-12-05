// main.js
// Punto de entrada: crea los módulos, carga recursos y arranca el ciclo de render.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SceneManager } from './SceneManager.js';
import { Track } from './Track.js';
import { Car } from './Car.js';
import { Props } from './Props.js';
import { HUD } from './HUD.js';
import { Input } from './Input.js';
import { AudioFX } from './AudioFX.js';
import { GameManager } from './GameManager.js';

const sceneMgr = new SceneManager(document.getElementById('app'));
const track = new Track(sceneMgr.scene);
const car = new Car(sceneMgr.scene);
const props = new Props(sceneMgr.scene, track);
const hud = new HUD(track);
const input = new Input(window);
const audio = new AudioFX();
const game = new GameManager({ sceneMgr, track, car, props, hud, input, audio });
window.__game = game; // gancho de depuración usado en las pruebas automatizadas

hud.show('loading');
const modelUrl = window.KART_MODEL_URL || 'assets/models/kart.glb';
await car.load(modelUrl, new GLTFLoader());
if (car.modelSource !== 'glb') hud.message('Aviso: kart.glb no cargó; usando modelo procedural', 4, 'bad');
props.setup('normal');
game.toMenu();

// Botones del menú y pantallas
document.querySelectorAll('[data-diff]').forEach((b) =>
  b.addEventListener('click', () => {
    document.querySelectorAll('[data-diff]').forEach((x) => x.classList.toggle('sel', x === b));
    game.difficulty = b.dataset.diff;
  }));
document.getElementById('btn-start').addEventListener('click', () => game.start());
document.getElementById('btn-resume').addEventListener('click', () => game.resume());
document.getElementById('btn-restart-p').addEventListener('click', () => game.start());
document.getElementById('btn-again').addEventListener('click', () => game.start());
document.getElementById('btn-menu').addEventListener('click', () => game.toMenu());
document.getElementById('btn-menu-p').addEventListener('click', () => game.toMenu());

// v2.0: pausa automática al cambiar de pestaña o minimizar
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { input.releaseAll(); game.pause(); }
});

// Ciclo principal
// v2.0: delta limitado a 0,1 s y dividido en subpasos de máx. 1/60 s.
// En v1.0 un fotograma largo (pestaña oculta, bloqueo del hilo) movía el kart
// más de 100 unidades en un solo paso y lo "teletransportaba" contra la barrera.
const clock = new THREE.Clock();
const MAX_DT = 0.1, STEP = 1 / 60;
sceneMgr.renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), MAX_DT);
  const steps = Math.max(1, Math.ceil(dt / STEP));
  for (let i = 0; i < steps; i++) game.update(dt / steps);
  sceneMgr.render();
});
