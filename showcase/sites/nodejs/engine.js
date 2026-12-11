/**
 * Node.js Async Event Loop & Throughput Visualizer (Excluded Canvas Loop)
 * Googlize パイプラインによって 1 バイトも変更されず保護されるリアルタイム描画ループ
 */
(function initEventLoopCanvas() {
  const canvas = document.getElementById('eventloop-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let phase = 0;
  const stages = ['Timers', 'I/O Poll', 'Check', 'Close'];

  function draw() {
    phase += 0.02;
    const w = canvas.width;
    const h = canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.52;
    const r = Math.min(w, h) * 0.32;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // 淡いグリッド
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 20; x < w; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 20; y < h; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // イベントループリング
    ctx.strokeStyle = 'rgba(51, 153, 51, 0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // アクティブアーク
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, r, phase, phase + 1.15);
    ctx.stroke();

    // 4 フェーズノード
    ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    stages.forEach((label, idx) => {
      const ang = (idx * Math.PI) / 2 - Math.PI / 2;
      const nx = cx + Math.cos(ang) * r;
      const ny = cy + Math.sin(ang) * r;

      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#339933';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(nx, ny, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const lx = cx + Math.cos(ang) * (r + 28);
      const ly = cy + Math.sin(ang) * (r + 22) + 4;
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(label, lx, ly);
    });

    // 中央ラベル
    ctx.fillStyle = '#86efac';
    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('libuv loop', cx, cy + 4);

    requestAnimationFrame(draw);
  }

  requestAnimationFrame(draw);
})();
