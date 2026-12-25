/**
 * 花吹雪・紙吹雪パーティクル演出（純Vanilla JS / Canvas）
 */
(function (global) {
  'use strict';

  const COLORS = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#ff8fab', '#f4a261', '#2a9d8f'];
  let canvas = null;
  let ctx = null;
  let particles = [];
  let rafId = null;

  function ensureCanvas() {
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = 'confettiCanvas';
      canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:200;';
      document.body.appendChild(canvas);
      ctx = canvas.getContext('2d');
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function burst(count) {
    ensureCanvas();
    const w = window.innerWidth;
    const h = window.innerHeight;
    const n = count || 75;
    for (let i = 0; i < n; i++) {
      const fromLeft = i % 2 === 0;
      particles.push({
        x: fromLeft ? w * (0.1 + Math.random() * 0.25) : w * (0.65 + Math.random() * 0.25),
        y: h * (0.25 + Math.random() * 0.2),
        vx: (Math.random() - 0.5) * 9 + (fromLeft ? 2.5 : -2.5),
        vy: -Math.random() * 11 - 5,
        size: 7 + Math.random() * 7,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.25,
        color: COLORS[i % COLORS.length],
        shape: i % 3 === 0 ? 'petal' : 'rect',
        alpha: 1,
        life: 0,
        maxLife: 85 + Math.random() * 45
      });
    }
    if (!rafId) loop();
  }

  function loop() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);
    particles = particles.filter((p) => {
      p.life++;
      p.vy += 0.24;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vrot;
      if (p.life > p.maxLife * 0.65) {
        p.alpha = Math.max(0, 1 - (p.life - p.maxLife * 0.65) / (p.maxLife * 0.35));
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      if (p.shape === 'petal') {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 0.65, p.size * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64);
      }
      ctx.restore();
      return p.life < p.maxLife && p.y < h + 40;
    });

    if (particles.length > 0) {
      rafId = requestAnimationFrame(loop);
    } else {
      ctx.clearRect(0, 0, w, h);
      rafId = null;
    }
  }

  global.GameConfetti = { burst };
})(window);
