// Input.js
// Traduce teclado a un estado simple. Teclas continuas (mantener) y acciones de un solo disparo.
const MAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};
const ACTIONS = {
  Space: 'nitro', KeyP: 'pause', Escape: 'pause', KeyR: 'restart',
  KeyC: 'camera', KeyM: 'mute', Enter: 'confirm',
};

export class Input {
  constructor(target = window) {
    this.state = { up: false, down: false, left: false, right: false };
    this.pressed = new Set();
    target.addEventListener('keydown', (e) => this._onKey(e, true));
    target.addEventListener('keyup', (e) => this._onKey(e, false));
    // v2.0: si la ventana pierde el foco el navegador no envía 'keyup';
    // sin esto la tecla quedaba "pegada" y el kart seguía acelerando (prueba P-05).
    window.addEventListener('blur', () => this.releaseAll());
  }

  releaseAll() {
    for (const k in this.state) this.state[k] = false;
  }

  _onKey(e, down) {
    const k = MAP[e.code];
    if (k) { this.state[k] = down; e.preventDefault(); }
    const a = ACTIONS[e.code];
    if (a) {
      if (down && !e.repeat) this.pressed.add(a);
      e.preventDefault();
    }
  }

  /** Devuelve true una sola vez por pulsación */
  consume(action) {
    if (this.pressed.has(action)) { this.pressed.delete(action); return true; }
    return false;
  }

  clearActions() { this.pressed.clear(); }
}
