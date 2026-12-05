// Collisions.js
// Detección de colisiones en 2D (plano XZ). El mundo es plano, así que basta con
// círculos para kart/conos/nitro y la distancia lateral a la curva para las barreras.
import { ROAD_HALF_WIDTH, BARRIER_OFFSET } from './Track.js';
import { CAR_RADIUS } from './Car.js';

/** ¿Se solapan dos círculos en XZ? */
export function circlesOverlap(a, ra, b, rb) {
  const dx = a.x - b.x, dz = a.z - b.z, r = ra + rb;
  return dx * dx + dz * dz < r * r;
}

/**
 * Evalúa la posición del kart respecto al circuito.
 * - Marca si está fuera del asfalto (césped => menos velocidad).
 * - Si atraviesa la barrera lo devuelve al límite y le quita velocidad.
 * Devuelve { info, barrier } donde info = resultado de track.query().
 */
export function resolveTrack(car, track, hint) {
  const info = track.query(car.position, hint);
  car.offroad = info.distance > ROAD_HALF_WIDTH + 1.3; // el piano (kerb) aún cuenta como pista
  const limit = BARRIER_OFFSET - CAR_RADIUS;
  let barrier = false;
  if (info.distance > limit) {
    const p = track.points[info.index], n = track.normals[info.index];
    const side = Math.sign(info.lateral);
    car.position.x = p.x + n.x * limit * side;
    car.position.z = p.z + n.z * limit * side;
    barrier = Math.abs(car.speed) > 4;
    car.speed *= 0.6;
  }
  return { info, barrier };
}
