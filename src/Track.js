// Track.js
// Crea el circuito a partir de una curva cerrada (CatmullRomCurve3) y ofrece
// consultas espaciales: punto más cercano de la línea central, distancia lateral
// y tangente. Todo el resto del juego (vueltas, fuera de pista, barreras) usa esto.
import * as THREE from 'three';

export const ROAD_HALF_WIDTH = 7;      // medio ancho del asfalto
export const BARRIER_OFFSET = 15;      // distancia del centro a la barrera
const SAMPLES = 600;                   // puntos muestreados en la curva

// Puntos de control del circuito (x, z)
const CONTROL = [
  [0, -80], [54, -84], [112, -55], [142, -7], [119, 25], [62, 28],
  [44, 47], [43, 84], [14, 117], [-53, 106], [-86, 70], [-113, 0],
  [-87, -53], [-32, -72],
];

// ---------- texturas generadas en canvas (sin archivos externos) ----------
function canvasTexture(w, h, draw, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function asphaltTexture() {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#3d3f44'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2500; i++) {            // grano del asfalto
      const v = 50 + Math.random() * 40;
      g.fillStyle = `rgb(${v},${v},${v + 4})`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    g.fillStyle = '#e8e8e8';                      // línea central discontinua
    g.fillRect(w / 2 - 3, 0, 6, h * 0.5);
    g.fillStyle = '#f2f2f2';                      // bordes continuos
    g.fillRect(6, 0, 5, h); g.fillRect(w - 11, 0, 5, h);
  });
}

function grassTexture() {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#5c8a3a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4000; i++) {
      const gr = 110 + Math.random() * 60;
      g.fillStyle = `rgba(${gr * 0.45},${gr},${gr * 0.3},0.5)`;
      g.fillRect(Math.random() * w, Math.random() * h, 1.5, 3);
    }
  }, 90, 90);
}

function stripeTexture(a, b) {
  return canvasTexture(64, 64, (g, w, h) => {
    g.fillStyle = a; g.fillRect(0, 0, w, h / 2);
    g.fillStyle = b; g.fillRect(0, h / 2, w, h / 2);
  });
}

function bannerTexture(text, bg, fg) {
  return canvasTexture(512, 96, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.font = 'bold 64px sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 4);
  });
}

export class Track {
  constructor(scene) {
    this.scene = scene;
    this.curve = new THREE.CatmullRomCurve3(
      CONTROL.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
    this.length = this.curve.getLength();

    // Muestras equiespaciadas + tangentes y normales (izquierda) por muestra
    this.points = this.curve.getSpacedPoints(SAMPLES).slice(0, SAMPLES);
    this.tangents = [];
    this.normals = [];
    for (let i = 0; i < SAMPLES; i++) {
      const prev = this.points[(i - 1 + SAMPLES) % SAMPLES];
      const next = this.points[(i + 1) % SAMPLES];
      const t = next.clone().sub(prev).normalize();
      this.tangents.push(t);
      this.normals.push(new THREE.Vector3(t.z, 0, -t.x));
    }
    this.count = SAMPLES;

    this.group = new THREE.Group();
    this.group.name = 'circuito';
    scene.add(this.group);

    this._buildGround();
    this._buildRoad();
    this._buildBarriers();
    this._buildTrees();
    this._buildFinishLine();
    this._buildCheckpoints();
  }

  // Índices de los puntos de control de carrera (0 = meta)
  get checkpointIndices() {
    return [0, Math.round(SAMPLES * 0.25), Math.round(SAMPLES * 0.5), Math.round(SAMPLES * 0.75)];
  }

  // Posición en el mundo a partir de una fracción t (0..1) y desplazamiento lateral
  pointAt(t, lateral = 0) {
    const i = ((Math.round(t * SAMPLES) % SAMPLES) + SAMPLES) % SAMPLES;
    return this.points[i].clone().addScaledVector(this.normals[i], lateral);
  }

  headingAt(i) {
    const t = this.tangents[i];
    return Math.atan2(t.x, t.z);
  }

  /**
   * Busca la muestra más cercana a `pos`. `hint` es la última muestra conocida:
   * primero busca en una ventana local (barato) y solo si falla recorre todo.
   * Devuelve { index, lateral (con signo), distance (sin signo) }.
   */
  query(pos, hint = -1) {
    let best = -1, bestD = Infinity;
    const scan = (from, to) => {
      for (let k = from; k <= to; k++) {
        const i = ((k % SAMPLES) + SAMPLES) % SAMPLES;
        const p = this.points[i];
        const d = (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2;
        if (d < bestD) { bestD = d; best = i; }
      }
    };
    if (hint >= 0) scan(hint - 25, hint + 25);
    if (hint < 0 || bestD > 30 * 30) { bestD = Infinity; scan(0, SAMPLES - 1); }
    const p = this.points[best], n = this.normals[best];
    const lateral = (pos.x - p.x) * n.x + (pos.z - p.z) * n.z;
    return { index: best, lateral, distance: Math.abs(lateral) };
  }

  // ---------------- construcción de la escena ----------------
  _buildGround() {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(700, 700),
      new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ground.name = 'cesped';
    this.group.add(ground);
  }

  // Cinta (ribbon) a lo largo de la curva entre dos desplazamientos laterales
  _ribbon(inner, outer, y, material, vScale) {
    const pos = [], uv = [], idx = [];
    let dist = 0;
    for (let i = 0; i <= SAMPLES; i++) {
      const k = i % SAMPLES;
      if (i > 0) dist += this.points[k].distanceTo(this.points[(i - 1) % SAMPLES]);
      const p = this.points[k], n = this.normals[k];
      pos.push(p.x + n.x * inner, y, p.z + n.z * inner, p.x + n.x * outer, y, p.z + n.z * outer);
      uv.push(0, dist / vScale, 1, dist / vScale);
      if (i < SAMPLES) {
        const a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    material.side = THREE.DoubleSide;
    return mesh;
  }

  _buildRoad() {
    const road = this._ribbon(-ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, 0.03,
      new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.9 }), 14);
    road.name = 'asfalto';
    this.group.add(road);
    const kerbMat = new THREE.MeshStandardMaterial({ map: stripeTexture('#d62828', '#f4f4f4'), roughness: 0.8 });
    const kL = this._ribbon(ROAD_HALF_WIDTH, ROAD_HALF_WIDTH + 1.3, 0.05, kerbMat, 3);
    const kR = this._ribbon(-ROAD_HALF_WIDTH - 1.3, -ROAD_HALF_WIDTH, 0.05, kerbMat, 3);
    kL.name = 'piano_izq'; kR.name = 'piano_der';
    this.group.add(kL, kR);
  }

  // Barreras verticales (muro bajo) a ambos lados
  _buildBarriers() {
    const mat = new THREE.MeshStandardMaterial({
      map: stripeTexture('#f4f4f4', '#1d4e89'), roughness: 0.6, side: THREE.DoubleSide });
    for (const side of [1, -1]) {
      const pos = [], uv = [], idx = [];
      let dist = 0;
      for (let i = 0; i <= SAMPLES; i++) {
        const k = i % SAMPLES;
        if (i > 0) dist += this.points[k].distanceTo(this.points[(i - 1) % SAMPLES]);
        const p = this.points[k], n = this.normals[k];
        const x = p.x + n.x * BARRIER_OFFSET * side, z = p.z + n.z * BARRIER_OFFSET * side;
        pos.push(x, 0, z, x, 1.1, z);
        uv.push(dist / 4, 0, dist / 4, 1);
        if (i < SAMPLES) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const wall = new THREE.Mesh(geo, mat);
      wall.castShadow = true; wall.receiveShadow = true;
      wall.name = side > 0 ? 'barrera_izq' : 'barrera_der';
      this.group.add(wall);
    }
  }

  // Árboles low-poly con InstancedMesh (2 draw calls para todos)
  _buildTrees() {
    const COUNT = 170;
    const trunk = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.4, 0.6, 3, 6),
      new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 1 }), COUNT);
    const leaves = new THREE.InstancedMesh(
      new THREE.ConeGeometry(2.6, 6.5, 7),
      new THREE.MeshStandardMaterial({ color: 0x2f6b2f, roughness: 0.9, flatShading: true }), COUNT);
    trunk.castShadow = leaves.castShadow = true;
    trunk.name = 'troncos'; leaves.name = 'copas';
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    let placed = 0, tries = 0;
    while (placed < COUNT && tries < 5000) {
      tries++;
      const x = (Math.random() - 0.5) * 520, z = (Math.random() - 0.5) * 520;
      const { distance } = this.query(new THREE.Vector3(x, 0, z));
      if (distance < BARRIER_OFFSET + 5) continue;  // fuera del circuito
      const sc = 0.7 + Math.random() * 0.8;
      s.set(sc, sc, sc);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI);
      m.compose(new THREE.Vector3(x, 1.5 * sc, z), q, s); trunk.setMatrixAt(placed, m);
      m.compose(new THREE.Vector3(x, 6 * sc, z), q, s); leaves.setMatrixAt(placed, m);
      placed++;
    }
    trunk.count = leaves.count = placed;
    this.group.add(trunk, leaves);
  }

  // Línea de meta con ShaderMaterial (ajedrezado que brilla con uTime)
  _buildFinishLine() {
    this.finishUniforms = { uTime: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.finishUniforms,
      vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vec2 c = floor(vUv * vec2(14.0, 2.0));
          float checker = mod(c.x + c.y, 2.0);
          float glow = 0.5 + 0.5 * sin(uTime * 4.0 - vUv.x * 10.0);
          vec3 col = mix(vec3(0.05), vec3(1.0), checker);
          col = mix(col, vec3(1.0, 0.85, 0.2), glow * 0.18);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const line = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, 2.4), mat);
    line.rotation.x = -Math.PI / 2;
    const holder = new THREE.Group();
    holder.add(line);
    holder.position.copy(this.points[0]).setY(0.06);
    holder.rotation.y = this.headingAt(0);
    holder.name = 'linea_meta';
    this.group.add(holder);
    // Pórtico "META"
    const arch = this._arch(bannerTexture('META', '#111111', '#ffd60a'), 0xffd60a);
    arch.position.copy(this.points[0]);
    arch.rotation.y = this.headingAt(0);
    arch.name = 'portico_meta';
    this.group.add(arch);
  }

  _arch(texture, emissive) {
    const g = new THREE.Group();
    const post = new THREE.MeshStandardMaterial({ color: 0x2b2d42, metalness: 0.5, roughness: 0.4 });
    for (const x of [ROAD_HALF_WIDTH + 2, -ROAD_HALF_WIDTH - 2]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7, 0.6), post);
      p.position.set(x, 3.5, 0); p.castShadow = true;
      g.add(p);
    }
    const bannerMat = new THREE.MeshStandardMaterial({
      map: texture, emissive, emissiveIntensity: 0.0, emissiveMap: texture, side: THREE.DoubleSide });
    const banner = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 4.6, 1.6, 0.3), bannerMat);
    banner.position.set(0, 7, 0); banner.castShadow = true;
    g.add(banner);
    g.userData.banner = banner;
    return g;
  }

  _buildCheckpoints() {
    this.checkpointArches = [];
    this.checkpointIndices.forEach((idx, n) => {
      if (n === 0) return; // la meta ya tiene su pórtico
      const arch = this._arch(bannerTexture('CONTROL ' + n, '#0b3d91', '#ffffff'), 0x3ad1ff);
      arch.position.copy(this.points[idx]);
      arch.rotation.y = this.headingAt(idx);
      arch.name = 'control_' + n;
      this.group.add(arch);
      this.checkpointArches[n] = arch;
    });
  }

  // Resalta el próximo control (parpadeo) y apaga el resto
  highlightCheckpoint(next, time) {
    for (let n = 1; n < 4; n++) {
      const banner = this.checkpointArches[n].userData.banner;
      banner.material.emissiveIntensity = n === next ? 0.6 + 0.4 * Math.sin(time * 6) : 0;
    }
  }

  update(time) {
    this.finishUniforms.uTime.value = time;
  }
}
