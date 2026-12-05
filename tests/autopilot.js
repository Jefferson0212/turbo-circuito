// Piloto automático para pruebas: simula teclas reales (KeyboardEvent) según la pista.
window.__auto = (opts = {}) => {
  const g = window.__game, look = opts.look || 14, lat = opts.lat || 0;
  const held = {};
  const key = (code, down) => { if (!!held[code] === down) return; held[code] = down;
    window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true })); };
  const id = setInterval(() => {
    if (g.state !== 'JUGANDO') { ['KeyW','KeyA','KeyD'].forEach(c => key(c, false)); return; }
    const tr = g.track, n = tr.count, i = (g.trackIndex + look) % n;
    const tgt = tr.points[i].clone().addScaledVector(tr.normals[i], lat);
    const c = g.car, dx = tgt.x - c.position.x, dz = tgt.z - c.position.z;
    let a = Math.atan2(dx, dz) - c.heading;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    key('KeyW', true);
    key('KeyA', a > 0.05); key('KeyD', a < -0.05);
    if (opts.nitro && c.nitro > 0 && Math.abs(a) < 0.05 && c.boostTime <= 0) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
    }
  }, 25);
  return () => { clearInterval(id); ['KeyW','KeyA','KeyD'].forEach(c => key(c, false)); };
};
