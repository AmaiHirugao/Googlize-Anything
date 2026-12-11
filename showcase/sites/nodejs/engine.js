/**
 * Node.js Hero Hexagonal Grid & Soft Green Glow Canvas (Excluded Real-Time Loop)
 * Googlize パイプラインによって 1 バイトも改変されず保護される背景キャンバス
 */
(function initNodeHexCanvas() {
  const canvas = document.getElementById('node-hex-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let t = 0;

  function drawHex(cx, cy, r) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const x = cx + r * Math.cos(a);
      const y = cy + r * Math.sin(a);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }

  function render() {
    t += 0.01;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // 中央の柔らかなブランドグリーン光彩（nodejs.org 実サイト準拠）
    const gx = w * 0.48 + Math.sin(t * 0.7) * 14;
    const gy = h * 0.48 + Math.cos(t * 0.5) * 10;
    const glow = ctx.createRadialGradient(gx, gy, 10, gx, gy, 280);
    glow.addColorStop(0, 'rgba(132, 186, 100, 0.22)');
    glow.addColorStop(0.55, 'rgba(65, 126, 56, 0.09)');
    glow.addColorStop(1, 'rgba(13, 18, 28, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // 淡い六角形ハニカムグリッド
    const r = 34;
    const dx = Math.sqrt(3) * r;
    const dy = 1.5 * r;
    ctx.lineWidth = 1;
    for (let row = -1; row < h / dy + 2; row++) {
      for (let col = -1; col < w / dx + 2; col++) {
        const cx = col * dx + (row % 2 === 0 ? 0 : dx / 2);
        const cy = row * dy;
        const dist = Math.hypot(cx - gx, cy - gy);
        if (dist > 360) continue;
        const alpha = Math.max(0, (1 - dist / 360) * 0.14);
        ctx.strokeStyle = `rgba(153, 204, 125, ${alpha.toFixed(3)})`;
        drawHex(cx, cy, r - 2);
      }
    }

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
})();
