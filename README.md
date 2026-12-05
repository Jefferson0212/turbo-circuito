# Turbo Circuito 3D

Videojuego de carreras en el navegador hecho con **Three.js r170 (WebGL)**.
Completa 3 vueltas pasando por los 3 controles en orden antes de que se acabe el tiempo.

## Ejecutar

Los módulos ES y el modelo `.glb` no cargan desde `file://`; hace falta un servidor HTTP local.

```bash
cd turbo-circuito
python3 -m http.server 8000      # o: npx serve .
```

Abrir <http://localhost:8000> en Chrome, Edge o Firefox. No requiere `npm install`:
Three.js va incluido en `lib/three/`.

## Controles

| Tecla | Acción |
|---|---|
| W / ↑ | Acelerar |
| S / ↓ | Frenar / reversa |
| A / D (← / →) | Girar |
| Espacio | Usar nitro (si tienes cargas) |
| C | Cambiar cámara (persecución / aérea) |
| P / Esc | Pausa |
| R | Reiniciar carrera |
| M | Silenciar |
| Enter | Iniciar / continuar |

## Estructura

```
index.html            HUD y pantallas (DOM) + importmap
css/style.css
src/main.js           arranque y ciclo principal
src/GameManager.js    estados y reglas
src/SceneManager.js   renderer, cámara, luces, cielo (shader)
src/Track.js          circuito (curva Catmull-Rom), consultas espaciales
src/Car.js            kart: carga GLB, física arcade
src/Props.js          conos y nitro
src/Collisions.js     colisiones 2D
src/HUD.js            marcadores y minimapa
src/Input.js          teclado
src/AudioFX.js        sonidos Web Audio
src/KartFactory.js    modelo del kart con primitivas
assets/models/kart.glb  modelo exportado desde KartFactory
tools/export-kart.html  regenera kart.glb (GLTFExporter)
tests/                pruebas automatizadas (Playwright)
lib/three/            Three.js (licencia MIT)
```

## Pruebas automatizadas

Necesitan Python 3 + Playwright (`pip install playwright && playwright install chromium`)
y el servidor en el puerto 8000:

```bash
python3 tests/suite.py v2      # genera tests/results_v2.json y capturas
```

## Publicar (GitHub Pages)

Subir la carpeta a un repositorio, activar *Settings → Pages → Deploy from branch (main / root)*.
La URL queda como `https://<usuario>.github.io/turbo-circuito/`.
