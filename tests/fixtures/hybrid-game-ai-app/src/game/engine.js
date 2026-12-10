// Three.js real-time game loop (MUST BE EXCLUDED)
import * as THREE from 'three';

const scene = new THREE.Scene();
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('game-canvas') });
let lastTime = performance.now();

export function gameLoop(now) {
  const deltaTime = (now - lastTime) / 1000;
  lastTime = now;
  updatePhysics(deltaTime);
  renderer.render(scene);
  requestAnimationFrame(gameLoop);
}

function updatePhysics(dt) {
  return dt * 9.81;
}

requestAnimationFrame(gameLoop);
