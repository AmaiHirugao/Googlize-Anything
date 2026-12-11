/**
 * NASA Mission Orbital Telemetry Visualizer (Excluded Canvas Loop)
 * Googlize パイプラインによって 1 バイトも変更されず保護されるリアルタイム描画ループ
 */
(function initOrbitalCanvas() {
  const canvas = document.getElementById('orbital-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let t = 0;
  const stars = Array.from({ length: 48 }, (_, i) => ({
    x: ((i * 97) % 420),
    y: ((i * 53) % 220),
    r: (i % 3 === 0 ? 1.5 : 0.9),
    phase: i * 0.4,
  }));

  function render() {
    t += 0.012;
    const w = canvas.width;
    const h = canvas.height;
    const cx = w * 0.52;
    const cy = h * 0.54;

    ctx.clearRect(0, 0, w, h);
    const bg = ctx.createRadialGradient(cx, cy, 12, cx, cy, w * 0.65);
    bg.addColorStop(0, '#14233d');
    bg.addColorStop(0.6, '#09111f');
    bg.addColorStop(1, '#04070e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 星空
    for (const s of stars) {
      const alpha = 0.35 + 0.45 * Math.sin(t * 2 + s.phase);
      ctx.fillStyle = `rgba(220, 234, 255, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 地球と大気圏リング
    const planet = ctx.createRadialGradient(cx - 10, cy - 10, 4, cx, cy, 34);
    planet.addColorStop(0, '#5ba4ff');
    planet.addColorStop(0.55, '#1d56a8');
    planet.addColorStop(1, '#0a2045');
    ctx.fillStyle = planet;
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.fill();

    // 2 本の楕円軌道
    const orbits = [
      { rx: 105, ry: 34, tilt: -0.24, speed: 1.0, color: '#E63946', label: 'ARTEMIS' },
      { rx: 158, ry: 54, tilt: 0.18, speed: -0.62, color: '#60A5FA', label: 'GATEWAY' },
    ];

    for (const orb of orbits) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(orb.tilt);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.ellipse(0, 0, orb.rx, orb.ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const angle = t * orb.speed;
      const sx = Math.cos(angle) * orb.rx;
      const sy = Math.sin(angle) * orb.ry;

      ctx.fillStyle = orb.color;
      ctx.beginPath();
      ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
})();
