// STARFORGE: ODYSSEY IX — リアルタイム宇宙・軌道シミュレーションエンジン（Googlize 除外保護対象）
(function runStarfieldGame() {
  const canvas = document.getElementById('starfield-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const particles = Array.from({ length: 120 }, (_, i) => ({
    x: ((i * 97) % 1000) / 1000,
    y: ((i * 53) % 1000) / 1000,
    z: 0.4 + (i % 5) * 0.25,
    r: 0.8 + (i % 3) * 0.7,
  }));
  let t = 0;

  function gameLoop() {
    const w = canvas.width;
    const h = canvas.height;
    const bg = ctx.createRadialGradient(w * 0.62, h * 0.42, 30, w * 0.5, h * 0.5, w * 0.7);
    bg.addColorStop(0, '#1c1830');
    bg.addColorStop(0.55, '#0c0e1a');
    bg.addColorStop(1, '#06070c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 惑星と軌道リング
    const px = w * 0.54;
    const py = h * 0.46;
    ctx.strokeStyle = 'rgba(255, 202, 10, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(px, py, 140, 44, -0.22, 0, Math.PI * 2);
    ctx.stroke();

    const planet = ctx.createRadialGradient(px - 22, py - 20, 8, px, py, 64);
    planet.addColorStop(0, '#ffdf73');
    planet.addColorStop(0.55, '#c97824');
    planet.addColorStop(1, '#261522');
    ctx.fillStyle = planet;
    ctx.beginPath();
    ctx.arc(px, py, 64, 0, Math.PI * 2);
    ctx.fill();

    // 軌道上の衛星ユニット
    const sx = px + Math.cos(t * 0.9) * 140;
    const sy = py + Math.sin(t * 0.9) * 44;
    ctx.fillStyle = '#fff4c2';
    ctx.beginPath();
    ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // 星屑パーティクル
    ctx.fillStyle = 'rgba(255, 248, 224, 0.78)';
    for (const s of particles) {
      const x = ((s.x * w - t * 18 * s.z) % w + w) % w;
      const y = s.y * h;
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    t += 0.016;
    requestAnimationFrame(gameLoop);
  }
  requestAnimationFrame(gameLoop);
})();
