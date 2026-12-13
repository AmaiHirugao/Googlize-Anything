// Stripe-style animated diagonal gradient ribbon canvas (Googlize excluded protection target)
(function runStripeRibbon() {
  const canvas = document.getElementById('stripe-ribbon-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let t = 0;

  function renderFrame() {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const g1 = ctx.createLinearGradient(0, 0, w, h);
    g1.addColorStop(0, '#a960ee');
    g1.addColorStop(0.32, '#ff333d');
    g1.addColorStop(0.68, '#90e0ff');
    g1.addColorStop(1, '#ffcb57');

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(w * 0.15, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h * 0.85);
    ctx.bezierCurveTo(
      w * 0.72, h * (0.55 + Math.sin(t) * 0.08),
      w * 0.42, h * (0.92 + Math.cos(t * 0.8) * 0.08),
      w * 0.05, h * 0.52,
    );
    ctx.closePath();
    ctx.fillStyle = g1;
    ctx.globalAlpha = 0.86;
    ctx.fill();
    ctx.restore();

    t += 0.014;
    requestAnimationFrame(renderFrame);
  }
  requestAnimationFrame(renderFrame);
})();
