// GitHub-style live developer activity pulse canvas (Googlize excluded protection target)
(function runGithubActivityCanvas() {
  const canvas = document.getElementById('github-activity-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const nodes = Array.from({ length: 28 }, (_, i) => ({
    x: ((i * 83) % 100) / 100,
    y: ((i * 47) % 100) / 100,
    phase: i * 0.6,
  }));
  let t = 0;

  function renderFrame() {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle graph links
    ctx.strokeStyle = 'rgba(31, 136, 61, 0.14)';
    ctx.lineWidth = 1;
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = nodes[i];
      const b = nodes[i + 1];
      ctx.beginPath();
      ctx.moveTo(a.x * w, a.y * h);
      ctx.lineTo(b.x * w, b.y * h);
      ctx.stroke();
    }

    for (const n of nodes) {
      const pulse = 0.45 + 0.55 * Math.sin(t * 2 + n.phase);
      ctx.fillStyle = `rgba(31, 136, 61, ${(0.22 + pulse * 0.35).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(n.x * w, n.y * h, 2.5 + pulse * 2, 0, Math.PI * 2);
      ctx.fill();
    }

    t += 0.02;
    requestAnimationFrame(renderFrame);
  }
  requestAnimationFrame(renderFrame);
})();
