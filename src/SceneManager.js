// SceneManager.js
// Renderer WebGL, escena, cielo (shader), luces con sombras y cámara de seguimiento.
import * as THREE from 'three';

export class SceneManager {
  constructor(container) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xcfe3f5, 140, 430);

    this.camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 1200);
    this.cameraMode = 'persecucion';   // 'persecucion' | 'aerea'
    this.baseFov = 65;
    this._camPos = new THREE.Vector3(0, 30, -60);
    this._camLook = new THREE.Vector3();

    this._buildSky();
    this._buildLights();
    window.addEventListener('resize', () => this.resize());
  }

  // Cúpula de cielo con ShaderMaterial: degradado + halo del sol
  _buildSky() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x2f7fd8) },
        uBottom: { value: new THREE.Color(0xdcecf9) },
        uSunDir: { value: new THREE.Vector3(0.45, 0.6, 0.25).normalize() },
      },
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uTop; uniform vec3 uBottom; uniform vec3 uSunDir;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y * 1.4, 0.0, 1.0);
          vec3 col = mix(uBottom, uTop, pow(h, 0.7));
          float sun = pow(max(dot(normalize(vDir), uSunDir), 0.0), 220.0);
          float halo = pow(max(dot(normalize(vDir), uSunDir), 0.0), 8.0) * 0.25;
          col += vec3(1.0, 0.92, 0.7) * (sun * 1.5 + halo);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat);
    this.sky.name = 'cielo';
    this.scene.add(this.sky);
  }

  _buildLights() {
    this.hemi = new THREE.HemisphereLight(0xd6ecff, 0x4f6b2f, 1.1);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff3dd, 2.4);
    this.sunOffset = new THREE.Vector3(45, 60, 25);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const c = this.sun.shadow.camera;
    c.left = -55; c.right = 55; c.top = 55; c.bottom = -55; c.near = 1; c.far = 200;
    this.sun.shadow.bias = -0.0004;
    this.scene.add(this.sun, this.sun.target);
  }

  // La luz direccional sigue al kart para que la sombra siempre tenga resolución útil
  followSun(target) {
    this.sun.position.copy(target).add(this.sunOffset);
    this.sun.target.position.copy(target);
    this.sky.position.copy(target).setY(0);
  }

  toggleCamera() {
    this.cameraMode = this.cameraMode === 'persecucion' ? 'aerea' : 'persecucion';
    return this.cameraMode;
  }

  /** Cámara de seguimiento suavizada (interpolación exponencial independiente de los FPS) */
  updateCamera(car, dt, snap = false) {
    const fwd = car.forward;
    let desired, look;
    if (this.cameraMode === 'persecucion') {
      desired = car.position.clone().addScaledVector(fwd, -9.5).setY(4.6);
      look = car.position.clone().addScaledVector(fwd, 6).setY(1.2);
    } else {
      desired = car.position.clone().addScaledVector(fwd, -14).setY(42);
      look = car.position.clone().addScaledVector(fwd, 8);
    }
    const k = snap ? 1 : 1 - Math.exp(-6 * dt);
    this._camPos.lerp(desired, k);
    this._camLook.lerp(look, snap ? 1 : 1 - Math.exp(-10 * dt));
    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camLook);

    // Campo de visión dinámico: sensación de velocidad / nitro
    const targetFov = this.baseFov + Math.min(Math.abs(car.speed), 52) * 0.25 + (car.boostTime > 0 ? 8 : 0);
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, 4 * dt);
    this.camera.updateProjectionMatrix();
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
