/**
 * NASA Full-Bleed Orbital Horizon Canvas (Excluded Real-Time Loop)
 * Googlize パイプラインによって 1 バイトも改変されず保護される宇宙背景キャンバス
 */
(function initNasaHeroCanvas() {
  const canvas = document.getElementById('nasa-hero-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let t = 0;
  const stars = Array.from({ length: 110 }, (_, i) => ({
    x: (i * 193.7) % 1280,
    y: (i * 89.3) % 420,
    r: i % 5 === 0 ? 1.5 : 0.85,
    p: i * 0.37,
  }));

  function render() {
    t += 0.008;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // 深宇宙のグラデーション
    const sky = ctx.createLinearGradient(0, 0, w, h);
    sky.addColorStop(0, '#04070f');
    sky.addColorStop(0.45, '#0a1428');
    sky.addColorStop(1, '#12223d');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // 星空
    for (const s of stars) {
      const a = 0.25 + 0.55 * Math.sin(t * 2.2 + s.p);
      ctx.fillStyle = `rgba(226, 238, 255, ${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 太陽光コロナ（右上寄り）
    const sunX = w * 0.78 + Math.cos(t * 0.4) * 10;
    const sunY = h * 0.34 + Math.sin(t * 0.3) * 6;
    const flare = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 340);
    flare.addColorStop(0, 'rgba(255, 240, 215, 0.85)');
    flare.addColorStop(0.18, 'rgba(246, 65, 55, 0.38)');
    flare.addColorStop(0.5, 'rgba(28, 103, 227, 0.22)');
    flare.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = flare;
    ctx.fillRect(0, 0, w, h);

    // 地球の曲線と青い大気圏リム
    const earthX = w * 0.68;
    const earthY = h * 2.02;
    const earthR = h * 1.48;

    ctx.save();
    const atmo = ctx.createRadialGradient(earthX, earthY, earthR - 12, earthX, earthY, earthR + 48);
    atmo.addColorStop(0, 'rgba(40, 139, 255, 0.0)');
    atmo.addColorStop(0.35, 'rgba(96, 175, 255, 0.78)');
    atmo.addColorStop(0.65, 'rgba(28, 103, 227, 0.32)');
    atmo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = atmo;
    ctx.beginPath();
    ctx.arc(earthX, earthY, earthR + 48, 0, Math.PI * 2);
    ctx.fill();

    const body = ctx.createRadialGradient(earthX + 160, earthY - earthR + 60, 40, earthX, earthY, earthR);
    body.addColorStop(0, '#1d4d8f');
    body.addColorStop(0.35, '#0c2347');
    body.addColorStop(1, '#040914');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(earthX, earthY, earthR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 軌道衛星の微細な航跡
    const satAngle = -Math.PI * 0.62 + Math.sin(t * 0.5) * 0.08;
    const satX = earthX + Math.cos(satAngle) * (earthR + 70);
    const satY = earthY + Math.sin(satAngle) * (earthR + 70);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(satX, satY, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(246, 65, 55, 0.75)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(satX, satY, 8 + Math.sin(t * 4) * 2, 0, Math.PI * 2);
    ctx.stroke();

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
})();
