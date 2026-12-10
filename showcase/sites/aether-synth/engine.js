// AETHER-8 Modular — 60fps 波形オシロスコープ描画エンジン（Googlize 除外保護対象）
(function runOscilloscope() {
  const canvas = document.getElementById('oscilloscope-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const pads = Array.from(document.querySelectorAll('.step-pad'));
  let phase = 0;
  let stepIdx = 0;
  let lastStep = performance.now();

  function renderFrame(now) {
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#070a09';
    ctx.fillRect(0, 0, w, h);

    // オシロスコープ・グリッド
    ctx.strokeStyle = 'rgba(15, 188, 95, 0.12)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();

    // メイン波形
    ctx.strokeStyle = '#0FBC5F';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let x = 0; x < w; x++) {
      const t = (x / w) * Math.PI * 6 + phase;
      const y = h / 2 + Math.sin(t) * 44 * Math.sin(t * 0.25 + phase * 0.3) + Math.sin(t * 2.5) * 12;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // サブハーモニクス波形
    ctx.strokeStyle = 'rgba(126, 232, 250, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let x = 0; x < w; x++) {
      const t = (x / w) * Math.PI * 4 - phase * 0.8;
      const y = h / 2 + Math.cos(t) * 28;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    if (now - lastStep > 240) {
      lastStep = now;
      pads.forEach((p, i) => p.classList.toggle('playing', i === stepIdx));
      stepIdx = (stepIdx + 1) % pads.length;
    }
    phase += 0.065;
    requestAnimationFrame(renderFrame);
  }
  requestAnimationFrame(renderFrame);
})();
