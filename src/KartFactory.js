// KartFactory.js
// Construye el kart con primitivas de Three.js. Se usa en dos lugares:
//  1) tools/export-kart.html  -> exporta este modelo a assets/models/kart.glb (GLTFExporter)
//  2) Car.js                  -> respaldo si el .glb no se puede cargar
// Convención: el kart mira hacia +Z. Las ruedas cuelgan de pivotes "steer_*"
// (giran en Y para dirigir) y las mallas "wheel_*" giran en X para rodar.
import * as THREE from 'three';

export function buildKart(color = 0xd62828) {
  const kart = new THREE.Group();
  kart.name = 'kart';

  const paint = new THREE.MeshStandardMaterial({ name: 'pintura', color, metalness: 0.4, roughness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ name: 'chasis', color: 0x22252b, metalness: 0.2, roughness: 0.8 });
  const tire = new THREE.MeshStandardMaterial({ name: 'llanta', color: 0x151515, roughness: 0.95 });
  const rim = new THREE.MeshStandardMaterial({ name: 'aro', color: 0xd9d9d9, metalness: 0.9, roughness: 0.25 });
  const helmet = new THREE.MeshStandardMaterial({ name: 'casco', color: 0xffc300, metalness: 0.1, roughness: 0.3 });
  const visor = new THREE.MeshStandardMaterial({ name: 'visor', color: 0x101820, metalness: 0.8, roughness: 0.1 });
  const lightMat = new THREE.MeshStandardMaterial({ name: 'faro', color: 0xffffff, emissive: 0xfff2b0, emissiveIntensity: 1.5 });

  const add = (geo, mat, x, y, z, name) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (name) m.name = name;
    kart.add(m);
    return m;
  };

  // Chasis bajo y carrocería
  add(new THREE.BoxGeometry(1.9, 0.18, 3.6), dark, 0, 0.32, 0, 'piso');
  add(new THREE.BoxGeometry(1.5, 0.45, 2.4), paint, 0, 0.62, -0.1, 'carroceria');
  const nose = add(new THREE.BoxGeometry(1.2, 0.3, 1.3), paint, 0, 0.52, 1.55, 'nariz');
  nose.rotation.x = 0.18;
  // Pontones laterales
  add(new THREE.BoxGeometry(0.35, 0.35, 1.6), paint, 0.95, 0.5, -0.2, 'ponton_izq');
  add(new THREE.BoxGeometry(0.35, 0.35, 1.6), paint, -0.95, 0.5, -0.2, 'ponton_der');
  // Alerón trasero
  add(new THREE.BoxGeometry(0.12, 0.55, 0.12), dark, 0.55, 0.95, -1.55, 'soporte_izq');
  add(new THREE.BoxGeometry(0.12, 0.55, 0.12), dark, -0.55, 0.95, -1.55, 'soporte_der');
  add(new THREE.BoxGeometry(2.0, 0.08, 0.55), paint, 0, 1.25, -1.6, 'aleron');
  // Piloto
  add(new THREE.BoxGeometry(0.7, 0.5, 0.6), dark, 0, 0.95, -0.55, 'asiento');
  add(new THREE.SphereGeometry(0.36, 20, 14), helmet, 0, 1.35, -0.45, 'casco');
  const v = add(new THREE.BoxGeometry(0.5, 0.16, 0.12), visor, 0, 1.38, -0.12, 'visor');
  v.rotation.x = -0.15;
  // Volante
  const sw = add(new THREE.TorusGeometry(0.18, 0.035, 8, 20), dark, 0, 1.05, 0.15, 'volante');
  sw.rotation.x = -0.9;
  // Faros
  add(new THREE.BoxGeometry(0.25, 0.1, 0.05), lightMat, 0.35, 0.58, 2.2, 'faro_izq');
  add(new THREE.BoxGeometry(0.25, 0.1, 0.05), lightMat, -0.35, 0.58, 2.2, 'faro_der');

  // Ruedas: pivote (dirección) -> rueda (giro) -> llanta + aro
  const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.42, 20);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.44, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.46, 0.08, 0.82);
  const spots = [
    ['FL', 1.12, 1.25], ['FR', -1.12, 1.25],
    ['RL', 1.15, -1.25], ['RR', -1.15, -1.25],
  ];
  for (const [id, x, z] of spots) {
    const pivot = new THREE.Group();
    pivot.name = 'steer_' + id;
    pivot.position.set(x, 0.45, z);
    const wheel = new THREE.Group();
    wheel.name = 'wheel_' + id;
    wheel.add(new THREE.Mesh(wheelGeo, tire));
    wheel.add(new THREE.Mesh(rimGeo, rim));
    // Dos rayos cruzados para que el giro de la rueda sea visible
    const s1 = new THREE.Mesh(spokeGeo, rim);
    const s2 = new THREE.Mesh(spokeGeo, rim);
    s2.rotation.x = Math.PI / 2;
    wheel.add(s1, s2);
    pivot.add(wheel);
    kart.add(pivot);
  }
  return kart;
}
