(function (global) {
  'use strict';

  var GROUP_COLORS = ['#22b573', '#0ea5e9', '#ec4899', '#8b5cf6', '#f97316'];

  function getCharacterMeta(value) {
    if (value <= 2) return { id: 'chick', name: 'ひよこ', stroke: '#B87A14', text: '#4E3104' };
    if (value <= 3) return { id: 'strawberry', name: 'いちご', stroke: '#B53856', text: '#4A1020' };
    if (value <= 4) return { id: 'sakura', name: 'さくら', stroke: '#BF628A', text: '#4D1A31' };
    if (value <= 5) return { id: 'mikan', name: 'みかん', stroke: '#C26718', text: '#4A2404' };
    if (value <= 6) return { id: 'frog', name: 'かえる', stroke: '#2C8548', text: '#103D1E' };
    if (value <= 7) return { id: 'bunny', name: 'うさぎ', stroke: '#C26E90', text: '#4A2233' };
    if (value <= 8) return { id: 'apple', name: 'りんご', stroke: '#A83232', text: '#470D0D' };
    if (value <= 9) return { id: 'cat', name: 'ねこ', stroke: '#6E4BB8', text: '#2A1852' };
    if (value <= 18) return { id: 'bear', name: 'くま', stroke: '#8C582E', text: '#3E220C' };
    if (value <= 32) return { id: 'peach', name: 'もも', stroke: '#C25A7B', text: '#4E1728' };
    if (value <= 49) return { id: 'sunflower', name: 'ひまわり', stroke: '#B36F0A', text: '#472604' };
    if (value <= 64) return { id: 'lion', name: 'ライオン', stroke: '#AD5A11', text: '#452002' };
    return { id: 'watermelon', name: 'すいか', stroke: '#1E6E3B', text: '#3E0B16' };
  }

  function drawScallop(ctx, cx, cy, outerR, innerR, points) {
    var total = points * 2;
    var pts = [];
    for (var i = 0; i < total; i++) {
      var angle = (i * Math.PI) / points - Math.PI / 2;
      var r = (i % 2 === 0) ? outerR : innerR;
      pts.push({
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r
      });
    }
    ctx.beginPath();
    for (var j = 0; j < total; j++) {
      var prev = pts[(j - 1 + total) % total];
      var cur = pts[j];
      var next = pts[(j + 1) % total];
      var mx1 = (prev.x + cur.x) * 0.5;
      var my1 = (prev.y + cur.y) * 0.5;
      var mx2 = (cur.x + next.x) * 0.5;
      var my2 = (cur.y + next.y) * 0.5;
      if (j === 0) ctx.moveTo(mx1, my1);
      ctx.quadraticCurveTo(cur.x, cur.y, mx2, my2);
    }
    ctx.closePath();
  }

  function drawStar(ctx, cx, cy, rOuter, rInner, points) {
    var total = points * 2;
    ctx.beginPath();
    for (var i = 0; i < total; i++) {
      var ang = (i * Math.PI) / points - Math.PI / 2;
      var r = (i % 2 === 0) ? rOuter : rInner;
      var x = cx + Math.cos(ang) * r;
      var y = cy + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawLeaf(ctx, x, y, len, width, angle, fill, stroke) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.5, -width, len, 0);
    ctx.quadraticCurveTo(len * 0.5, width, 0, 0);
    ctx.closePath();
    ctx.fillStyle = fill || '#57C96F';
    ctx.fill();
    if (stroke) {
      ctx.lineWidth = Math.max(1.2, width * 0.28);
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCuteEyesAndCheeks(ctx, r, eyeY, eyeSpread, cheekY, cheekSpread, blushColor, isError) {
    var ex = r * eyeSpread;
    var ey = r * eyeY;
    var er = Math.max(1.6, r * 0.088);

    // Eyes
    ctx.save();
    if (isError) {
      ctx.strokeStyle = '#4A1F1F';
      ctx.lineWidth = Math.max(1.5, r * 0.065);
      ctx.lineCap = 'round';
      // > < worried eyes
      ctx.beginPath();
      ctx.moveTo(-ex - er * 0.9, ey - er * 0.7);
      ctx.lineTo(-ex + er * 0.6, ey);
      ctx.lineTo(-ex - er * 0.9, ey + er * 0.7);
      ctx.moveTo(ex + er * 0.9, ey - er * 0.7);
      ctx.lineTo(ex - er * 0.6, ey);
      ctx.lineTo(ex + er * 0.9, ey + er * 0.7);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#3B251B';
      ctx.beginPath();
      ctx.arc(-ex, ey, er, 0, Math.PI * 2);
      ctx.arc(ex, ey, er, 0, Math.PI * 2);
      ctx.fill();
      // Tiny eye sparkle
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(-ex - er * 0.3, ey - er * 0.32, er * 0.38, 0, Math.PI * 2);
      ctx.arc(ex - er * 0.3, ey - er * 0.32, er * 0.38, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rosy cheeks
    ctx.fillStyle = blushColor || 'rgba(255, 118, 148, 0.42)';
    var cx = r * cheekSpread;
    var cy = r * cheekY;
    ctx.beginPath();
    ctx.ellipse(-cx, cy, r * 0.13, r * 0.075, 0, 0, Math.PI * 2);
    ctx.ellipse(cx, cy, r * 0.13, r * 0.075, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * Draw a complete cute Suika-style character centered at (0,0) with visual radius r.
   */
  function drawCharacterBody(ctx, value, r, strokeOverride, isError) {
    var meta = getCharacterMeta(value);
    var st = strokeOverride || meta.stroke;
    var lw = Math.max(1.8, r * 0.075);

    ctx.save();

    if (meta.id === 'chick') {
      // Tiny tuft on top
      ctx.fillStyle = isError ? '#FFA6B3' : '#FFE875';
      ctx.strokeStyle = st;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.ellipse(-r * 0.12, -r * 0.94, r * 0.14, r * 0.22, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(r * 0.10, -r * 0.96, r * 0.13, r * 0.20, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Main body
      var cg = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r);
      cg.addColorStop(0, isError ? '#FFD4DA' : '#FFF7B8');
      cg.addColorStop(1, isError ? '#FF8092' : '#FFD64F');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = st;
      ctx.lineWidth = lw;
      ctx.stroke();

      // Cute beak above number
      ctx.fillStyle = '#FF9029';
      ctx.strokeStyle = '#B8540A';
      ctx.lineWidth = Math.max(1, r * 0.045);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.26);
      ctx.lineTo(-r * 0.14, -r * 0.38);
      ctx.lineTo(r * 0.14, -r * 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      drawCuteEyesAndCheeks(ctx, r, -0.44, 0.32, -0.28, 0.50, 'rgba(255,130,100,0.45)', isError);
    } else if (meta.id === 'strawberry') {
      // Plump berry body
      var sg = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r);
      sg.addColorStop(0, isError ? '#FFD4DA' : '#FFB8C8');
      sg.addColorStop(1, isError ? '#FF758C' : '#FF6B8B');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, r * 0.02, r * 0.98, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = st;
      ctx.lineWidth = lw;
      ctx.stroke();

      // Seeds on edges
      ctx.fillStyle = 'rgba(255, 240, 175, 0.85)';
      var seeds = [[-0.62, 0.06], [0.62, 0.06], [-0.54, 0.42], [0.54, 0.42]];
      for (var si = 0; si < seeds.length; si++) {
        ctx.beginPath();
        ctx.ellipse(seeds[si][0] * r, seeds[si][1] * r, r * 0.05, r * 0.085, si % 2 === 0 ? 0.2 : -0.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Green calyx leaves
      drawLeaf(ctx, 0, -r * 0.82, r * 0.46, r * 0.18, -2.6, '#56C868', '#257D39');
      drawLeaf(ctx, 0, -r * 0.82, r * 0.46, r * 0.18, -0.54, '#56C868', '#257D39');
      drawLeaf(ctx, 0, -r * 0.84, r * 0.32, r * 0.14, -Math.PI * 0.5, '#72DE7E', '#257D39');

      drawCuteEyesAndCheeks(ctx, r, -0.36, 0.30, -0.22, 0.48, 'rgba(255,220,230,0.52)', isError);
    } else if (meta.id === 'sakura') {
      // 5 soft sakura petals
      var pg = ctx.createRadialGradient(0, -r * 0.15, r * 0.1, 0, 0, r * 1.05);
      pg.addColorStop(0, isError ? '#FFD4DA' : '#FFF0F6');
      pg.addColorStop(1, isError ? '#FF8095' : '#FFB5D0');
      ctx.fillStyle = pg;
      ctx.strokeStyle = st;
      ctx.lineWidth = lw;
      drawScallop(ctx, 0, 0, r * 1.06, r * 0.78, 5);
      ctx.fill();
      ctx.stroke();

      // Inner blossom core
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(0, r * 0.08, r * 0.68, 0, Math.PI * 2);
      ctx.fill();

      drawCuteEyesAndCheeks(ctx, r, -0.36, 0.28, -0.24, 0.46, 'rgba(255,105,155,0.36)', isError);
    } else if (meta.id === 'mikan') {
      // Citrus body
      var mg = ctx.createRadialGradient(-r * 0.28, -r * 0.32, r * 0.1, 0, 0, r);
      mg.addColorStop(0, isError ? '#FFD4DA' : '#FFE09E');
      mg.addColorStop(1, isError ? '#FF8295' : '#FF9E3D');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.03, r * 1.02, r * 0.94, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = st;
      ctx.lineWidth = lw;
      ctx.stroke();

      // Tiny stem & leaf
      ctx.fillStyle = '#6D4423';
      ctx.fillRect(-r * 0.06, -r * 1.02, r * 0.12, r * 0.20);
      drawLeaf(ctx, r * 0.04, -r * 0.88, r * 0.44, r * 0.16, -0.45, '#59C968', '#277C3A');

      drawCuteEyesAndCheeks(ctx, r, -0.34, 0.30, -0.20, 0.50, 'rgba(255,100,90,0.40)', isError);
    } else if (meta.id === 'frog') {
      // Protruding frog eyes on top
      var frEyeColor = isError ? '#FF9EAC' : '#8CE39E';
      ctx.fillStyle = frEyeColor;
      ctx.strokeStyle = st;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(-r * 0.42, -r * 0.72, r * 0.30, 0, Math.PI * 2);
      ctx.arc(r * 0.42, -r * 0.72, r * 0.30, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Main frog body
      var frg = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
      frg.addColorStop(0, isError ? '#FFD4DA' : '#C6F8CD');
      frg.addColorStop(1, isError ? '#FF8092' : '#65D185');
      ctx.fillStyle = frg;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.04, r * 1.01, r * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = st;
      ctx.lineWidth = lw;
      ctx.stroke();

      // White eye domes & pupils on top bumps
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(-r * 0.42, -r * 0.72, r * 0.19, 0, Math.PI * 2);
      ctx.arc(r * 0.42, -r * 0.72, r * 0.19, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1E3A24';
      ctx.beginPath();
      ctx.arc(-r * 0.42, -r * 0.70, r * 0.095, 0, Math.PI * 2);
      ctx.arc(r * 0.42, -r * 0.70, r * 0.095, 0, Math.PI * 2);
      ctx.fill();

      // Rosy cheeks
      ctx.fillStyle = 'rgba(255, 130, 155, 0.45)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.56, -r * 0.24, r * 0.14, r * 0.08, 0, 0, Math.PI * 2);
      ctx.ellipse(r * 0.56, -r * 0.24, r * 0.14, r * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();

      // Cozy cream tummy
      ctx.fillStyle = 'rgba(255, 255, 240, 0.65)';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.22, r * 0.68, r * 0.54, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (meta.id === 'bunny') {
      // Cute long bunny ears
      ctx.fillStyle = isError ? '#FFD4DA' : '#FFF4F8';
      ctx.strokeStyle = st;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.ellipse(-r * 0.36, -r * 0.90, r * 0.20, r * 0.42, -0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(r * 0.36, -r * 0.90, r * 0.20, r * 0.42, 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner pink ears
      ctx.fillStyle = '#FFB5CC';
      ctx.beginPath();
      ctx.ellipse(-r * 0.35, -r * 0.88, r * 0.10, r * 0.26, -0.22, 0, Math.PI * 2);
      ctx.ellipse(r * 0.35, -r * 0.88, r * 0.10, r * 0.26, 0.22, 0, Math.PI * 2);
      ctx.fill();

      // Body
      var bg = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r);
      bg.addColorStop(0, isError ? '#FFD4DA' : '#FFFFFF');
      bg.addColorStop(1, isError ? '#FF889C' : '#FBE4EE');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, r * 0.02, r * 0.96, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = st;
      ctx.lineWidth = lw;
      ctx.stroke();

      drawCuteEyesAndCheeks(ctx, r, -0.40, 0.30, -0.26, 0.50, 'rgba(255,140,175,0.48)', isError);
    } else if (meta.id === 'apple') {
      // Apple body
      var ag = ctx.createRadialGradient(-r * 0.28, -r * 0.32, r * 0.12, 0, 0, r);
      ag.addColorStop(0, isError ? '#FFD4DA' : '#FFB0B0');
      ag.addColorStop(0.55, isError ? '#FF758C' : '#FF5C5C');
      ag.addColorStop(1, isError ? '#E04D66' : '#E03B3B');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(0, r * 0.02, r * 0.98, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = st;
      ctx.lineWidth = lw;
      ctx.stroke();

      // Stem & leaf
      ctx.strokeStyle = '#6D3E1C';
      ctx.lineWidth = Math.max(2, r * 0.11);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.80);
      ctx.quadraticCurveTo(r * 0.08, -r * 1.05, r * 0.14, -r * 1.12);
      ctx.stroke();
      drawLeaf(ctx, r * 0.06, -r * 0.90, r * 0.44, r * 0.17, -0.38, '#62D16F', '#237835');

      // Cream belly pill for super crisp white/dark number contrast
      ctx.fillStyle = 'rgba(255, 245, 238, 0.72)';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.18, r * 0.62, r * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();

      drawCuteEyesAndCheeks(ctx, r, -0.40, 0.30, -0.26, 0.48, 'rgba(255,215,215,0.45)', isError);
    } else if (meta.id === 'cat') {
      // Triangular cat ears
      ctx.fillStyle = isError ? '#FFD4DA' : '#D9C8FF';
      ctx.strokeStyle = st;
      ctx.lineWidth = lw;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.78, -r * 0.38);
      ctx.lineTo(-r * 0.62, -r * 1.02);
      ctx.lineTo(-r * 0.14, -r * 0.78);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(r * 0.78, -r * 0.38);
      ctx.lineTo(r * 0.62, -r * 1.02);
      ctx.lineTo(r * 0.14, -r * 0.78);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner pink ears
      ctx.fillStyle = '#FFB8D6';
      ctx.beginPath();
      ctx.moveTo(-r * 0.64, -r * 0.50);
      ctx.lineTo(-r * 0.56, -r * 0.86);
      ctx.lineTo(-r * 0.28, -r * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r * 0.64, -r * 0.50);
      ctx.lineTo(r * 0.56, -r * 0.86);
      ctx.lineTo(r * 0.28, -r * 0.72);
      ctx.closePath();
      ctx.fill();

      // Main cat body
      var catg = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r);
      catg.addColorStop(0, isError ? '#FFD4DA' : '#EFE8FF');
      catg.addColorStop(1, isError ? '#FF889C' : '#BFA3FA');
      ctx.fillStyle = catg;
      ctx.beginPath();
      ctx.arc(0, r * 0.02, r * 0.96, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = st;
      ctx.lineWidth = lw;
      ctx.stroke();

      // Cute tiny side whiskers
      ctx.strokeStyle = st;
      ctx.lineWidth = Math.max(1.2, r * 0.045);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.66, -r * 0.06); ctx.lineTo(-r * 0.92, -r * 0.12);
      ctx.moveTo(-r * 0.66, r * 0.08); ctx.lineTo(-r * 0.90, r * 0.12);
      ctx.moveTo(r * 0.66, -r * 0.06); ctx.lineTo(r * 0.92, -r * 0.12);
      ctx.moveTo(r * 0.66, r * 0.08); ctx.lineTo(r * 0.90, r * 0.12);
      ctx.stroke();

      drawCuteEyesAndCheeks(ctx, r, -0.38, 0.30, -0.24, 0.48, 'rgba(255,140,185,0.42)', isError);
    } else if (meta.id === 'bear') {
      // Round bear ears
      ctx.fillStyle = isError ? '#FFBAC5' : '#D99F6C';
      ctx.strokeStyle = st;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(-r * 0.66, -r * 0.68, r * 0.30, 0, Math.PI * 2);
      ctx.arc(r * 0.66, -r * 0.68, r * 0.30, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#F7DFC3';
      ctx.beginPath();
      ctx.arc(-r * 0.66, -r * 0.68, r * 0.16, 0, Math.PI * 2);
      ctx.arc(r * 0.66, -r * 0.68, r * 0.16, 0, Math.PI * 2);
      ctx.fill();

      // Main bear body
      var brg = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r);
      brg.addColorStop(0, isError ? '#FFD4DA' : '#F6D7B2');
      brg.addColorStop(1, isError ? '#FF889C' : '#CE915E');
      ctx.fillStyle = brg;
      ctx.beginPath();
      ctx.arc(0, r * 0.02, r * 0.96, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = st;
      ctx.lineWidth = lw;
      ctx.stroke();

      // Cream tummy patch
      ctx.fillStyle = 'rgba(255, 248, 232, 0.78)';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.20, r * 0.68, r * 0.50, 0, 0, Math.PI * 2);
      ctx.fill();

      drawCuteEyesAndCheeks(ctx, r, -0.40, 0.30, -0.26, 0.48, 'rgba(255,130,130,0.40)', isError);
    } else if (meta.id === 'peach') {
      // Plush peach body
      var phg = ctx.createRadialGradient(-r * 0.25, -r * 0.35, r * 0.1, 0, 0, r);
      phg.addColorStop(0, isError ? '#FFD4DA' : '#FFF0F3');
      phg.addColorStop(0.5, isError ? '#FF9EB0' : '#FFC0D2');
      phg.addColorStop(1, isError ? '#FF6B85' : '#FF8FB0');
      ctx.fillStyle = phg;
      ctx.beginPath();
      ctx.arc(0, r * 0.02, r * 0.98, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = st;
      ctx.lineWidth = lw;
      ctx.stroke();

      // Peach top cleft + leaf
      ctx.strokeStyle = 'rgba(194, 90, 123, 0.45)';
      ctx.lineWidth = Math.max(1.5, r * 0.06);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.94);
      ctx.quadraticCurveTo(0, -r * 0.72, -r * 0.12, -r * 0.66);
      ctx.stroke();
      drawLeaf(ctx, r * 0.04, -r * 0.88, r * 0.44, r * 0.17, -0.35, '#5ECE78', '#257D3B');

      // Soft cream center
      ctx.fillStyle = 'rgba(255, 250, 252, 0.58)';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.16, r * 0.68, r * 0.50, 0, 0, Math.PI * 2);
      ctx.fill();

      drawCuteEyesAndCheeks(ctx, r, -0.40, 0.30, -0.26, 0.50, 'rgba(255,115,150,0.38)', isError);
    } else if (meta.id === 'sunflower') {
      // Radiant golden petals around outer ring
      drawScallop(ctx, 0, 0, r * 1.07, r * 0.82, 12);
      ctx.fillStyle = isError ? '#FFA6B3' : '#FFD93B';
      ctx.fill();
      ctx.strokeStyle = '#C97E0A';
      ctx.lineWidth = lw;
      ctx.stroke();

      // Inner warm cream face
      var sfg = ctx.createRadialGradient(-r * 0.18, -r * 0.22, r * 0.08, 0, 0, r * 0.76);
      sfg.addColorStop(0, isError ? '#FFE4E8' : '#FFF7D4');
      sfg.addColorStop(1, isError ? '#FF9EB0' : '#E2A656');
      ctx.fillStyle = sfg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = st;
      ctx.lineWidth = Math.max(1.5, lw * 0.85);
      ctx.stroke();

      drawCuteEyesAndCheeks(ctx, r, -0.34, 0.26, -0.20, 0.42, 'rgba(255,110,120,0.40)', isError);
    } else if (meta.id === 'lion') {
      // Fluffy scalloped mane
      drawScallop(ctx, 0, 0, r * 1.07, r * 0.86, 11);
      ctx.fillStyle = isError ? '#FF9AA8' : '#F29230';
      ctx.fill();
      ctx.strokeStyle = st;
      ctx.lineWidth = lw;
      ctx.stroke();

      // Inner sunny lion face
      var lg = ctx.createRadialGradient(-r * 0.18, -r * 0.22, r * 0.08, 0, 0, r * 0.78);
      lg.addColorStop(0, isError ? '#FFE4E8' : '#FFF4BD');
      lg.addColorStop(1, isError ? '#FF9EB0' : '#FFD45E');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(0, r * 0.02, r * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = st;
      ctx.lineWidth = Math.max(1.5, lw * 0.85);
      ctx.stroke();

      drawCuteEyesAndCheeks(ctx, r, -0.36, 0.26, -0.22, 0.44, 'rgba(255,110,115,0.42)', isError);
    } else {
      // Watermelon King (72–81) — Suika-style boss!
      // Outer striped green rind
      ctx.fillStyle = isError ? '#FF9AA8' : '#3AB563';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Dark green stripes around rim
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = isError ? '#D94D65' : '#1E7A3E';
      ctx.lineWidth = r * 0.14;
      for (var wi = 0; wi < 8; wi++) {
        var wa = (wi * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(wa) * r * 0.72, Math.sin(wa) * r * 0.72);
        ctx.lineTo(Math.cos(wa) * r * 1.12, Math.sin(wa) * r * 1.12);
        ctx.stroke();
      }
      ctx.restore();

      // Rind outline
      ctx.strokeStyle = st;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      // Thin cream inner ring
      ctx.fillStyle = '#F6FFE8';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
      ctx.fill();

      // Juicy watermelon-pink center
      var wg = ctx.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.08, 0, 0, r * 0.78);
      wg.addColorStop(0, isError ? '#FFD4DA' : '#FFA6B4');
      wg.addColorStop(1, isError ? '#FF6B85' : '#FF5A72');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.79, 0, Math.PI * 2);
      ctx.fill();

      // Watermelon black seeds on edges
      ctx.fillStyle = '#331A1F';
      var wSeeds = [[-0.58, 0.08], [0.58, 0.08], [-0.46, 0.42], [0.46, 0.42]];
      for (var wj = 0; wj < wSeeds.length; wj++) {
        ctx.beginPath();
        ctx.ellipse(wSeeds[wj][0] * r, wSeeds[wj][1] * r, r * 0.048, r * 0.08, wj % 2 === 0 ? 0.35 : -0.35, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cute tiny golden crown on the king watermelon!
      ctx.save();
      ctx.fillStyle = '#FFD93B';
      ctx.strokeStyle = '#9E6208';
      ctx.lineWidth = Math.max(1.4, r * 0.05);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.30, -r * 0.88);
      ctx.lineTo(-r * 0.36, -r * 1.16);
      ctx.lineTo(-r * 0.12, -r * 1.00);
      ctx.lineTo(0, -r * 1.22);
      ctx.lineTo(r * 0.12, -r * 1.00);
      ctx.lineTo(r * 0.36, -r * 1.16);
      ctx.lineTo(r * 0.30, -r * 0.88);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Soft translucent center pill so number pops crisply
      ctx.fillStyle = 'rgba(255, 245, 248, 0.72)';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.18, r * 0.56, r * 0.40, 0, 0, Math.PI * 2);
      ctx.fill();

      drawCuteEyesAndCheeks(ctx, r, -0.36, 0.28, -0.22, 0.44, 'rgba(255,215,220,0.45)', isError);
    }

    // Gentle specular gloss crescent at top-left
    ctx.fillStyle = 'rgba(255, 255, 255, 0.44)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.26, -r * 0.56, r * 0.26, r * 0.11, -0.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawNumberLabel(ctx, value, r) {
    var meta = getCharacterMeta(value);
    var label = String(value);
    var fontSize = label.length >= 2 ? r * 0.74 : r * 0.90;
    var ly = r * 0.19;

    ctx.save();
    ctx.font = '900 ' + Math.round(fontSize) + 'px "Hiragino Maru Gothic ProN", "Yu Gothic UI", "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2.6, fontSize * 0.24);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.strokeText(label, 0, ly);
    ctx.fillStyle = meta.text;
    ctx.fillText(label, 0, ly);
    ctx.restore();
  }

  function drawCharacterIcon(ctx, value, cx, cy, r) {
    ctx.save();
    ctx.translate(cx, cy);
    drawCharacterBody(ctx, value, r, null, false);
    drawNumberLabel(ctx, value, r);
    ctx.restore();
  }

  function KukuRenderer(canvas, engine) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.engine = engine;
    this.cssWidth = 400;
    this.cssHeight = 400;
    this.dpr = 1;
    this.resize();
  }

  KukuRenderer.prototype.resize = function () {
    var parent = this.canvas.parentElement;
    if (!parent) return;
    var rect = parent.getBoundingClientRect();
    var w = Math.max(200, Math.floor(rect.width));
    var h = Math.max(200, Math.floor(rect.height));
    var dpr = Math.min(2.5, global.devicePixelRatio || 1);

    this.cssWidth = w;
    this.cssHeight = h;
    this.dpr = dpr;

    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';

    // Extra breathing room so giant watermelon/lion/bunny characters never clip edges
    var cols = this.engine.cols;
    var rows = this.engine.rows;
    var padRatioX = cols <= 4 ? 0.06 : 0.04;
    var padRatioY = rows <= 5 ? 0.06 : 0.045;
    var padX = Math.max(cols <= 4 ? 18 : 14, Math.min(34, w * padRatioX));
    var padY = Math.max(rows <= 5 ? 20 : 16, Math.min(36, h * padRatioY));
    var availW = w - padX * 2;
    var availH = h - padY * 2;

    var sqrt3_2 = 0.8660254;
    var ratioR = 0.44;
    var dxByW = availW / (cols - 0.5 + ratioR * 2.25);
    var dxByH = availH / ((rows - 1) * sqrt3_2 + ratioR * 2.25);
    var dx = Math.min(dxByW, dxByH);
    var dy = dx * sqrt3_2;
    var radius = dx * ratioR;

    var gridW = (cols - 0.5) * dx + radius * 2;
    var gridH = (rows - 1) * dy + radius * 2;
    var originX = (w - gridW) * 0.5 + radius;
    var originY = (h - gridH) * 0.5 + radius;

    this.engine.updateLayout({
      width: w,
      height: h,
      dx: dx,
      dy: dy,
      radius: radius,
      originX: originX,
      originY: originY
    });
  };

  KukuRenderer.prototype.render = function () {
    var ctx = this.ctx;
    var eng = this.engine;
    var w = this.cssWidth;
    var h = this.cssHeight;
    var rBase = eng.layout.radius;
    var scaleFn = global.KukuTsumu.getBallScale || function () { return 1; };

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Fever subtle shimmering backdrop
    if (eng.feverTimer > 0) {
      var pulse = 0.09 + 0.06 * Math.sin(eng.elapsed * 8);
      var fGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, rBase, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
      fGrad.addColorStop(0, 'rgba(255, 224, 102, ' + (pulse + 0.08) + ')');
      fGrad.addColorStop(1, 'rgba(255, 130, 175, ' + pulse + ')');
      ctx.fillStyle = fGrad;
      ctx.fillRect(0, 0, w, h);
    }

    // Screen shake
    if (eng.shakeTimer > 0) {
      var mag = eng.shakeMag * Math.min(1, eng.shakeTimer * 4);
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    // Warm cozy slot dimples behind characters
    ctx.fillStyle = 'rgba(196, 152, 92, 0.13)';
    for (var sr = 0; sr < eng.rows; sr++) {
      for (var sc = 0; sc < eng.cols; sc++) {
        var sp = eng.slotToXY(sr, sc);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, rBase * 0.66, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Selection lookup sets
    var selectedIds = {};
    var selectedOrder = {};
    for (var s = 0; s < eng.selected.length; s++) {
      selectedIds[eng.selected[s].id] = true;
      selectedOrder[eng.selected[s].id] = s + 1;
    }

    var hintIds = {};
    var hintEqIds = {};
    var hintWrappedIds = {};
    var hintEval = (eng.hintInfo && eng.hintInfo.eval) ? eng.hintInfo.eval : null;
    if (eng.hintTriple && eng.phase === 'playing') {
      for (var hi = 0; hi < eng.hintTriple.length; hi++) {
        hintIds[eng.hintTriple[hi].id] = true;
      }
      if (hintEval && hintEval.eqIds) hintEqIds = hintEval.eqIds;
      if (hintEval && hintEval.wrappedIds) hintWrappedIds = hintEval.wrappedIds;
    }

    // Active 0.52s learning showcase lookup sets
    var showcaseEqIds = {};
    var showcaseWrappedIds = {};
    var showcaseColors = {};
    var showcaseBallsMap = {};
    if (eng.clearShowcases && eng.clearShowcases.length > 0) {
      for (var scI = 0; scI < eng.clearShowcases.length; scI++) {
        var scObj = eng.clearShowcases[scI];
        var scEv = scObj.eval || {};
        for (var scB = 0; scB < scObj.balls.length; scB++) {
          var sBall = scObj.balls[scB];
          showcaseBallsMap[sBall.id] = true;
          showcaseColors[sBall.id] = scObj.color;
          if (scEv.wrappedIds && scEv.wrappedIds[sBall.id]) {
            showcaseWrappedIds[sBall.id] = true;
          } else if (scEv.eqIds && scEv.eqIds[sBall.id]) {
            showcaseEqIds[sBall.id] = scEv.eqIds[sBall.id];
          } else {
            showcaseEqIds[sBall.id] = 'eq';
          }
        }
      }
    }

    var preview = eng.getSelectionPreview();
    var lineColor = '#38a3f1';
    if (preview.state === 'valid') lineColor = '#22b573';
    else if (preview.state === 'hard') lineColor = '#f5a623';
    else if (preview.state === 'invalid') lineColor = '#e85568';

    // Draw hint connecting line subtly behind characters
    if (eng.hintTriple && eng.selected.length === 0 && eng.phase === 'playing') {
      var hPulse = 0.52 + 0.28 * Math.sin(eng.elapsed * 6);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Thin gray dashed line showing the full drag path when a bystander is sandwiched
      if (eng.mode === 'trace' && eng.hintTriple.length === 4) {
        ctx.strokeStyle = 'rgba(130, 140, 155, 0.48)';
        ctx.lineWidth = rBase * 0.16;
        ctx.setLineDash([rBase * 0.18, rBase * 0.18]);
        ctx.beginPath();
        for (var hq = 0; hq < eng.hintTriple.length; hq++) {
          var hqb = eng.hintTriple[hq];
          if (hq === 0) ctx.moveTo(hqb.x, hqb.y);
          else ctx.lineTo(hqb.x, hqb.y);
        }
        ctx.stroke();
      }
      // Bright golden dashed line directly linking the 3 equation balls!
      ctx.strokeStyle = 'rgba(255, 174, 24, ' + hPulse + ')';
      ctx.lineWidth = rBase * 0.24;
      ctx.setLineDash([rBase * 0.28, rBase * 0.20]);
      ctx.beginPath();
      var eqStarted = false;
      for (var hj = 0; hj < eng.hintTriple.length; hj++) {
        var hb = eng.hintTriple[hj];
        if (hintWrappedIds[hb.id]) continue;
        if (!eqStarted) { ctx.moveTo(hb.x, hb.y); eqStarted = true; }
        else ctx.lineTo(hb.x, hb.y);
      }
      if (eng.mode === 'tap') {
        ctx.closePath();
      }
      ctx.stroke();
      ctx.restore();
    }

    // Draw glowing spotlight ribbon for active 0.52s clear showcases
    if (eng.clearShowcases && eng.clearShowcases.length > 0) {
      for (var srI = 0; srI < eng.clearShowcases.length; srI++) {
        var scr = eng.clearShowcases[srI];
        var scEvR = scr.eval || {};
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        // Soft gray connector through full path if wrapped
        if (scr.balls.length === 4) {
          ctx.strokeStyle = 'rgba(148, 156, 168, 0.45)';
          ctx.lineWidth = rBase * 0.20;
          ctx.setLineDash([rBase * 0.16, rBase * 0.16]);
          ctx.beginPath();
          for (var sp0 = 0; sp0 < scr.balls.length; sp0++) {
            if (sp0 === 0) ctx.moveTo(scr.balls[sp0].x, scr.balls[sp0].y);
            else ctx.lineTo(scr.balls[sp0].x, scr.balls[sp0].y);
          }
          ctx.stroke();
          ctx.setLineDash([]);
        }
        // Vivid ribbon through the 3 equation balls
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.lineWidth = rBase * 0.56;
        ctx.beginPath();
        var sStarted = false;
        for (var sp1 = 0; sp1 < scr.balls.length; sp1++) {
          var sbl = scr.balls[sp1];
          if (scEvR.wrappedIds && scEvR.wrappedIds[sbl.id]) continue;
          if (!sStarted) { ctx.moveTo(sbl.x, sbl.y); sStarted = true; }
          else ctx.lineTo(sbl.x, sbl.y);
        }
        if (eng.mode === 'tap') ctx.closePath();
        ctx.stroke();

        ctx.strokeStyle = scr.color;
        ctx.lineWidth = rBase * 0.30;
        ctx.stroke();
        ctx.restore();
      }
    }

    // Draw active link / chain trace line behind characters
    if (eng.selected.length > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (eng.mode === 'tap' && eng.selected.length >= 2) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = rBase * 0.34;
        ctx.beginPath();
        for (var ti = 0; ti < eng.selected.length; ti++) {
          var tb = eng.selected[ti];
          if (ti === 0) ctx.moveTo(tb.x, tb.y);
          else ctx.lineTo(tb.x, tb.y);
        }
        if (eng.selected.length === 3) ctx.closePath();
        ctx.stroke();

        ctx.strokeStyle = lineColor;
        ctx.lineWidth = rBase * 0.18;
        ctx.setLineDash([rBase * 0.34, rBase * 0.18]);
        ctx.lineDashOffset = -eng.elapsed * rBase * 1.4;
        ctx.stroke();
      } else if (eng.mode === 'trace') {
        // Base trace ribbon connecting full dragged path
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.86)';
        ctx.lineWidth = rBase * 0.50;
        ctx.beginPath();
        for (var i = 0; i < eng.selected.length; i++) {
          var sb = eng.selected[i];
          if (i === 0) ctx.moveTo(sb.x, sb.y);
          else ctx.lineTo(sb.x, sb.y);
        }
        if (eng.pointerActive) {
          ctx.lineTo(eng.pointerPos.x, eng.pointerPos.y);
        }
        ctx.stroke();

        ctx.strokeStyle = preview.state === 'valid'
          ? '#22b573'
          : (preview.state === 'hard' ? '#f5a623' : (preview.state === 'invalid' ? '#e85568' : '#38a3f1'));
        ctx.lineWidth = preview.matches && preview.matches.length > 0 ? rBase * 0.34 : rBase * 0.28;
        ctx.stroke();

        // Extra bright outer halo when a 3- or 4-cell sandwich is locked in!
        if (preview.matches && preview.matches.length > 0) {
          var match0 = preview.matches[0];
          var mc = match0.eval.isHard ? '#f5a623' : '#22b573';
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
          ctx.lineWidth = rBase * 0.60;
          ctx.beginPath();
          for (var mp = 0; mp < match0.balls.length; mp++) {
            if (mp === 0) ctx.moveTo(match0.balls[mp].x, match0.balls[mp].y);
            else ctx.lineTo(match0.balls[mp].x, match0.balls[mp].y);
          }
          ctx.stroke();

          ctx.strokeStyle = mc;
          ctx.lineWidth = rBase * 0.34;
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Draw larger non-selected/non-showcase characters first so tiny neighbors are never swallowed!
    var nonSelected = [];
    var showcaseDraw = [];
    for (var r = 0; r < eng.rows; r++) {
      if (!eng.grid[r]) continue;
      for (var c = 0; c < eng.cols; c++) {
        var b = eng.grid[r][c];
        if (!b || selectedIds[b.id]) continue;
        if (showcaseBallsMap[b.id]) showcaseDraw.push(b);
        else nonSelected.push(b);
      }
    }
    nonSelected.sort(function (a, b) {
      if (b.value !== a.value) return b.value - a.value;
      return a.y - b.y;
    });

    // Subtle soft veil behind active showcase so matched 3 balls pop unmistakably
    var hasShowcase = showcaseDraw.length > 0;
    var drawList = nonSelected.concat(showcaseDraw).concat(eng.selected);

    for (var idx = 0; idx < drawList.length; idx++) {
      var ball = drawList[idx];
      var isSel = !!selectedIds[ball.id];
      var isShowcaseEq = !!showcaseEqIds[ball.id];
      var isShowcaseWrap = !!showcaseWrappedIds[ball.id];
      var isHintFull = !!hintIds[ball.id] && !isSel && !isShowcaseEq && !isShowcaseWrap;
      var isHintWrap = isHintFull && !!hintWrappedIds[ball.id];
      var isHintEq = isHintFull && !isHintWrap;
      var ballLineColor = lineColor;
      var grayDim = false;
      var badgeText = '';

      if (isShowcaseWrap) {
        ballLineColor = '#94a3b8';
        grayDim = true;
      } else if (isShowcaseEq) {
        ballLineColor = showcaseColors[ball.id] || '#22b573';
        var sRole = showcaseEqIds[ball.id];
        if (sRole === 'first') badgeText = '◯';
        else if (sRole === 'factor') badgeText = '×';
        else if (sRole === 'last') badgeText = '=';
      } else if (isSel) {
        if (eng.mode === 'trace' && preview.wrappedIds && preview.wrappedIds[ball.id]) {
          ballLineColor = '#94a3b8';
          grayDim = true;
        } else if (eng.mode === 'trace' && preview.eqIds && preview.eqIds[ball.id]) {
          ballLineColor = preview.state === 'hard' ? '#f5a623' : '#22b573';
          var pRole = preview.eqIds[ball.id];
          if (pRole === 'first') badgeText = '◯';
          else if (pRole === 'factor') badgeText = '×';
          else if (pRole === 'last') badgeText = '=';
        } else {
          badgeText = selectedOrder[ball.id] ? String(selectedOrder[ball.id]) : '';
        }
      } else if (isHintWrap) {
        ballLineColor = '#94a3b8';
        grayDim = true;
      } else if (isHintEq && eng.mode === 'trace') {
        var hRole = hintEqIds[ball.id];
        if (hRole === 'first') badgeText = '◯';
        else if (hRole === 'factor') badgeText = '×';
        else if (hRole === 'last') badgeText = '=';
      }

      var isHeroStart = eng.phase === 'playing' && eng.selected.length === 0 && eng.isTargetDan && eng.isTargetDan(ball.value) && !isSel && !isShowcaseEq && !isShowcaseWrap && !isHintEq && !isHintWrap;

      this.drawBall(
        ctx,
        ball,
        rBase * scaleFn(ball.value),
        isSel || isShowcaseEq,
        badgeText,
        isHintEq,
        ballLineColor,
        eng.elapsed,
        grayDim,
        hasShowcase && !isShowcaseEq && !isShowcaseWrap && !isSel,
        isHeroStart
      );
    }

    // Crisp formula pill banner above each active 0.52s showcase!
    if (eng.clearShowcases && eng.clearShowcases.length > 0) {
      for (var sbI = 0; sbI < eng.clearShowcases.length; sbI++) {
        var sh = eng.clearShowcases[sbI];
        var shEv = sh.eval || {};
        var scx = 0, scy = 0, sCount = 0;
        for (var q = 0; q < sh.balls.length; q++) {
          if (shEv.wrappedIds && shEv.wrappedIds[sh.balls[q].id]) continue;
          scx += sh.balls[q].x;
          scy += sh.balls[q].y;
          sCount++;
        }
        if (sCount > 0) {
          scx /= sCount;
          scy /= sCount;
        }
        var pillY = Math.max(rBase * 1.1, scy - rBase * 1.25);
        var txt = shEv.text
          + (shEv.isHeroPair ? ' ★Wしゅやく!' : '')
          + (!shEv.isHeroPair && shEv.wrappedCount > 0 ? ' ★サンド!' : '');
        ctx.save();
        var fs = Math.max(15, Math.round(rBase * 0.66));
        ctx.font = '900 ' + fs + 'px "Hiragino Maru Gothic ProN", "Yu Gothic UI", system-ui, sans-serif';
        var tw = ctx.measureText(txt).width;
        var pw = tw + 24;
        var ph = fs + 14;
        var px = Math.max(8, Math.min(w - pw - 8, scx - pw * 0.5));
        var py = pillY - ph * 0.5;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
        ctx.strokeStyle = sh.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        var rr = ph * 0.5;
        ctx.moveTo(px + rr, py);
        ctx.arcTo(px + pw, py, px + pw, py + ph, rr);
        ctx.arcTo(px + pw, py + ph, px, py + ph, rr);
        ctx.arcTo(px, py + ph, px, py, rr);
        ctx.arcTo(px, py, px + pw, py, rr);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = (shEv.isHard || shEv.isHeroPair) ? '#a35600' : '#0f7348';
        ctx.fillText(txt, px + pw * 0.5, py + ph * 0.5 + 1);
        ctx.restore();
      }
    }

    // Tap ripples
    for (var rpIdx = 0; rpIdx < eng.tapRipples.length; rpIdx++) {
      var rp = eng.tapRipples[rpIdx];
      var rpA = Math.max(0, rp.life / rp.maxLife);
      ctx.save();
      ctx.globalAlpha = rpA * 0.72;
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = Math.max(2, rBase * 0.14 * rpA);
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Clear beams (energy snap flash linking cleared balls)
    for (var bmIdx = 0; bmIdx < eng.clearBeams.length; bmIdx++) {
      var bm = eng.clearBeams[bmIdx];
      var bmA = Math.max(0, bm.life / bm.maxLife);
      ctx.save();
      ctx.globalAlpha = bmA;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (var bmP = 0; bmP < bm.pts.length; bmP++) {
        if (bmP === 0) ctx.moveTo(bm.pts[bmP].x, bm.pts[bmP].y);
        else ctx.lineTo(bm.pts[bmP].x, bm.pts[bmP].y);
      }
      ctx.closePath();
      ctx.fillStyle = bm.isHard ? 'rgba(255, 224, 90, 0.24)' : 'rgba(56, 214, 145, 0.18)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = Math.max(4, rBase * 0.36 * bmA);
      ctx.stroke();
      ctx.strokeStyle = bm.color;
      ctx.lineWidth = Math.max(2.5, rBase * 0.20 * bmA);
      ctx.stroke();
      for (var bp = 0; bp < bm.pts.length; bp++) {
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = bm.color;
        ctx.lineWidth = Math.max(2, rBase * 0.1);
        ctx.beginPath();
        ctx.arc(bm.pts[bp].x, bm.pts[bp].y, rBase * (0.45 + 0.45 * bmA), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // Shockwaves
    for (var j = 0; j < eng.shockwaves.length; j++) {
      var sw = eng.shockwaves[j];
      var alpha = Math.max(0, sw.life / sw.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = Math.max(2, rBase * 0.22 * alpha);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (var p = 0; p < eng.particles.length; p++) {
      var pt = eng.particles[p];
      var pa = Math.max(0, pt.life / pt.maxLife);
      ctx.save();
      ctx.globalAlpha = pa;
      ctx.fillStyle = pt.color;
      if (pt.star) {
        drawStar(ctx, pt.x, pt.y, pt.size * 1.35, pt.size * 0.58, 5);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * pa + 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Floating score / formula callouts
    for (var k = 0; k < eng.floaters.length; k++) {
      var fl = eng.floaters[k];
      var fa = Math.max(0, Math.min(1, fl.life / (fl.maxLife * 0.6)));
      ctx.save();
      ctx.globalAlpha = fa;
      ctx.font = '900 ' + Math.round(fl.size) + 'px "Hiragino Maru Gothic ProN", "Yu Gothic UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(4, fl.size * 0.26);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.strokeText(fl.text, fl.x, fl.y);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, fl.x, fl.y);
      ctx.restore();
    }

    ctx.restore();
  };

  KukuRenderer.prototype.drawBall = function (ctx, ball, r, isSel, badgeText, isHint, lineColor, elapsed, grayDim, bgDim, isHeroStart) {
    // Gentle idle breathe
    var idleBob = Math.sin(elapsed * 2.4 + ball.phase) * r * 0.025;
    var sx = ball.scaleX * ball.spawnScale * (isSel ? (grayDim ? 0.94 : 1.09) : 1);
    var sy = ball.scaleY * ball.spawnScale * (isSel ? (grayDim ? 0.94 : 1.09) : 1);

    if (isHint) {
      var hp = 1 + 0.07 * Math.sin(elapsed * 7.5);
      sx *= hp;
      sy *= hp;
    }

    ctx.save();
    ctx.translate(ball.x, ball.y + idleBob);
    ctx.rotate(ball.rot);
    ctx.scale(sx, sy);

    // Subtle golden sparkle halo on hero target dans when ready to start!
    if (isHeroStart && !bgDim) {
      var spAlpha = 0.42 + 0.25 * Math.sin(elapsed * 4.5 + ball.phase);
      ctx.save();
      ctx.globalAlpha = spAlpha;
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = Math.max(2.4, r * 0.11);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Selection / Showcase glow ring
    if (isSel && !grayDim) {
      ctx.save();
      ctx.globalAlpha = 0.46;
      ctx.fillStyle = lineColor;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.19, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (isHint) {
      ctx.save();
      ctx.globalAlpha = 0.55 + 0.25 * Math.sin(elapsed * 8);
      ctx.strokeStyle = '#ffaa00';
      ctx.lineWidth = Math.max(3.5, r * 0.16);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (grayDim) {
      ctx.save();
      ctx.strokeStyle = 'rgba(130, 140, 155, 0.72)';
      ctx.lineWidth = Math.max(2, r * 0.09);
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.06, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Soft cozy drop shadow
    ctx.save();
    ctx.fillStyle = 'rgba(110, 72, 36, 0.18)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.88, r * 0.72, r * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (grayDim) {
      ctx.globalAlpha = 0.45;
    } else if (bgDim) {
      ctx.globalAlpha = 0.58;
    }

    // Unified adorable character body (animals, fruits/food, flowers)
    drawCharacterBody(ctx, ball.value, r, (isSel || isHint) ? lineColor : null, ball.errorFlash > 0);
    // Soft gray desaturated veil over sandwiched bystander balls so equation balls stand out!
    if (grayDim) {
      ctx.save();
      ctx.fillStyle = 'rgba(155, 163, 175, 0.62)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.02, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    drawNumberLabel(ctx, ball.value, r);

    ctx.globalAlpha = 1;

    // Small cute sparkle dot on top-left of hero start balls (when selecting 1st ball)
    if (isHeroStart && !bgDim) {
      ctx.save();
      ctx.fillStyle = '#FFD23F';
      ctx.strokeStyle = '#B86E08';
      ctx.lineWidth = 1.2;
      drawStar(ctx, -r * 0.68, -r * 0.68, Math.max(5, r * 0.22), Math.max(2.5, r * 0.10), 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Small crisp role/step badge (◯, ×, = or 1, 2, 3) when emphasized
    if (badgeText && !grayDim) {
      var bx = r * 0.62;
      var by = -r * 0.62;
      var br = Math.max(9, Math.min(14, r * 0.30));
      ctx.fillStyle = isHint ? '#f59e0b' : lineColor;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '900 ' + Math.round(br * 1.15) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText(badgeText, bx, by + br * 0.04);
    }

    ctx.restore();
  };

  global.KukuTsumu = global.KukuTsumu || {};
  global.KukuTsumu.KukuRenderer = KukuRenderer;
  global.KukuTsumu.drawCharacterIcon = drawCharacterIcon;
  global.KukuTsumu.getCharacterMeta = getCharacterMeta;
})(window);
