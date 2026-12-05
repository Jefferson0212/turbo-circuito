// HUD.js
// Interfaz en DOM sobre el canvas: marcadores, minimapa y pantallas (menú, pausa, resultado).
const $ = (id) => document.getElementById(id);

export function formatTime(s) {
  s = Math.max(0, s);
  const m = Math.floor(s / 60);
  const sec = (s % 60).toFixed(2).padStart(5, '0');
  return `${m}:${sec}`;
}

export class HUD {
  constructor(track) {
    this.el = {
      hud: $('hud'), lap: $('hud-lap'), cp: $('hud-cp'), timeLeft: $('hud-time'),
      raceTime: $('hud-race'), best: $('hud-best'), speed: $('hud-speed'), nitro: $('hud-nitro'),
      msg: $('hud-msg'), warn: $('hud-warn'), cam: $('hud-cam'),
      menu: $('screen-menu'), pause: $('screen-pause'), result: $('screen-result'),
      count: $('screen-count'), loading: $('screen-loading'),
      resTitle: $('res-title'), resBody: $('res-body'),
    };
    this.msgTimer = 0;
    this._buildMinimap(track);
  }

  // El trazado se dibuja una sola vez en un canvas fuera de pantalla
  _buildMinimap(track) {
    this.map = $('minimap');
    this.mapCtx = this.map.getContext('2d');
    const pts = track.points;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of pts) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
    const W = this.map.width, H = this.map.height, pad = 14;
    const sc = Math.min((W - 2 * pad) / (maxX - minX), (H - 2 * pad) / (maxZ - minZ));
    // x se invierte para que coincida con la vista desde arriba (cámara mirando hacia +Z)
    this.toMap = (x, z) => [W - (pad + (x - minX) * sc), pad + (maxZ - z) * sc];
    this.mapBg = document.createElement('canvas');
    this.mapBg.width = W; this.mapBg.height = H;
    const g = this.mapBg.getContext('2d');
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 7;
    g.beginPath();
    pts.forEach((p, i) => { const [x, y] = this.toMap(p.x, p.z); i ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.closePath(); g.stroke();
    g.strokeStyle = '#3d3f44'; g.lineWidth = 4; g.stroke();
    const [fx, fy] = this.toMap(pts[0].x, pts[0].z);
    g.fillStyle = '#ffd60a'; g.fillRect(fx - 4, fy - 4, 8, 8);
    this.trackRef = track;
  }

  drawMinimap(car, nextCpIndex) {
    const g = this.mapCtx;
    g.clearRect(0, 0, this.map.width, this.map.height);
    g.drawImage(this.mapBg, 0, 0);
    if (nextCpIndex != null) {
      const p = this.trackRef.points[nextCpIndex];
      const [x, y] = this.toMap(p.x, p.z);
      g.strokeStyle = '#3ad1ff'; g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.stroke();
    }
    const [cx, cy] = this.toMap(car.position.x, car.position.z);
    g.fillStyle = '#e63946';
    g.beginPath(); g.arc(cx, cy, 5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke();
  }

  update(d) {
    this.el.lap.textContent = `${Math.min(d.lap, d.laps)}/${d.laps}`;
    this.el.cp.textContent = d.nextCp === 0 ? 'META' : `CONTROL ${d.nextCp}`;
    this.el.timeLeft.textContent = formatTime(d.timeLeft);
    this.el.timeLeft.classList.toggle('danger', d.timeLeft < 10);
    this.el.raceTime.textContent = formatTime(d.raceTime);
    this.el.best.textContent = d.best != null ? formatTime(d.best) : '--:--.--';
    this.el.speed.textContent = d.kmh;
    this.el.nitro.innerHTML = [0, 1, 2].map((i) => `<span class="pip ${i < d.nitro ? 'on' : ''}"></span>`).join('');
    this.el.warn.classList.toggle('show', d.wrongWay);
    if (this.msgTimer > 0) {
      this.msgTimer -= d.dt;
      if (this.msgTimer <= 0) this.el.msg.classList.remove('show');
    }
  }

  message(text, seconds = 1.6, kind = '') {
    this.el.msg.textContent = text;
    this.el.msg.className = 'show ' + kind;
    this.msgTimer = seconds;
  }

  setCamera(mode) { this.el.cam.textContent = mode === 'aerea' ? 'Cámara: aérea' : 'Cámara: persecución'; }

  show(screen) {
    for (const s of ['menu', 'pause', 'result', 'count', 'loading']) this.el[s].classList.toggle('show', s === screen);
    this.el.hud.classList.toggle('show', screen !== 'menu' && screen !== 'loading');
  }

  countdown(text) { this.el.count.textContent = text; }

  result(win, stats) {
    this.el.resTitle.textContent = win ? '¡VICTORIA!' : 'TIEMPO AGOTADO';
    this.el.resTitle.className = win ? 'win' : 'lose';
    this.el.resBody.innerHTML = stats;
  }
}
