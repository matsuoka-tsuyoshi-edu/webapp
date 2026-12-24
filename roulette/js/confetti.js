/**
 * KirariPick Confetti Overlay (Pure Canvas 2D)
 */
(function (global) {
  'use strict';

  const KP = (global.KirariPick = global.KirariPick || {});
  let canvas = null;
  let ctx = null;
  let particles = [];
  let rafId = null;

  const COLORS = [
    '#FF6B6B', '#FFB830', '#FFE47A', '#20C997',
    '#4D96FF', '#845EF7', '#FF78B4', '#38BDF8'
  ];

  function ensureCanvas() {
    if (canvas && document.body.contains(canvas)) return;
    canvas = document.createElement('canvas');
    canvas.id = 'kp-confetti-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, {
      position: 'fixed',
      inset: '0',
      width: '100vw',
      height: '100dvh',
      pointerEvents: 'none',
      zIndex: '1200'
    });
    document.body.appendChild(canvas);
    ctx = canvas.getContext('2d');
    resize();
    global.addEventListener('resize', resize, { passive: true });
  }

  function resize() {
    if (!canvas) return;
    const dpr = Math.min(global.devicePixelRatio || 1, 2);
    const w = global.innerWidth;
    const h = global.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawn(count) {
    const w = global.innerWidth;
    const h = global.innerHeight;
    const origins = [
      { x: w * 0.22, y: h * 0.35, dir: -0.35 },
      { x: w * 0.50, y: h * 0.30, dir: 0 },
      { x: w * 0.78, y: h * 0.35, dir: 0.35 }
    ];
    for (let i = 0; i < count; i++) {
      const origin = origins[i % origins.length];
      const angle = -Math.PI / 2 + origin.dir + (Math.random() - 0.5) * 1.15;
      const speed = 6 + Math.random() * 12;
      const shapeRoll = Math.random();
      particles.push({
        x: origin.x + (Math.random() - 0.5) * 60,
        y: origin.y + (Math.random() - 0.5) * 30,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - Math.random() * 3,
        size: 6 + Math.random() * 8,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.24,
        tilt: Math.random() * Math.PI,
        tiltSpeed: 0.06 + Math.random() * 0.09,
        alpha: 1,
        life: 0,
        maxLife: 110 + Math.random() * 70,
        shape: shapeRoll < 0.16 ? 'star' : (shapeRoll < 0.36 ? 'circle' : 'rect')
      });
    }
  }

  function drawStar(c, r) {
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const rad = i % 2 === 0 ? r : r * 0.35;
      const a = (i * Math.PI) / 4;
      if (i === 0) c.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    c.closePath();
    c.fill();
  }

  function loop() {
    const w = global.innerWidth;
    const h = global.innerHeight;
    ctx.clearRect(0, 0, w, h);

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += 1;
      p.vy += 0.26;
      p.vx *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.rotSpeed;
      p.tilt += p.tiltSpeed;

      const fadeStart = p.maxLife * 0.68;
      if (p.life > fadeStart) {
        p.alpha = Math.max(0, 1 - (p.life - fadeStart) / (p.maxLife - fadeStart));
      }

      if (p.life >= p.maxLife || p.y > h + 40) {
        particles.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;

      if (p.shape === 'star') {
        drawStar(ctx, p.size * 0.85);
      } else if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const scaleY = Math.cos(p.tilt);
        ctx.scale(1, Math.abs(scaleY) * 0.85 + 0.15);
        ctx.fillRect(-p.size * 0.5, -p.size * 0.3, p.size, p.size * 0.6);
      }
      ctx.restore();
    }

    if (particles.length > 0) {
      rafId = global.requestAnimationFrame(loop);
    } else {
      ctx.clearRect(0, 0, w, h);
      rafId = null;
    }
  }

  KP.confetti = {
    burst(count) {
      ensureCanvas();
      resize();
      spawn(count || 90);
      if (!rafId) {
        rafId = global.requestAnimationFrame(loop);
      }
    },
    clear() {
      particles = [];
      if (rafId) {
        global.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (ctx) {
        ctx.clearRect(0, 0, global.innerWidth, global.innerHeight);
      }
    }
  };
})(window);
