// Hero nanoswarm: particles stream out of the core panel and assemble into the name.
// The real <h1> text stays in the DOM for screen readers and as the fallback when motion is reduced.
(function () {
  var hero = document.querySelector('.hero');
  var canvas = document.querySelector('.hero-canvas');
  var nameEl = document.querySelector('.hero h1 .name');
  if (!hero || !canvas || !nameEl || window.NANO.reduce) return;

  var ctx = canvas.getContext('2d');
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var W = 0, H = 0, parts = [], dust = [], colors = {}, running = true, t0 = performance.now();
  var mouse = { x: -9999, y: -9999 };

  function readColors() {
    colors.ink = NANO.token('--ink');
    colors.gold = NANO.token('--gold');
    colors.muted = NANO.token('--muted');
  }

  function sample() {
    var hr = hero.getBoundingClientRect();
    var nr = nameEl.getBoundingClientRect();
    W = hr.width; H = hr.height;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var cs = getComputedStyle(nameEl);
    var fs = parseFloat(cs.fontSize);
    var off = document.createElement('canvas');
    off.width = Math.ceil(nr.width) + 4; off.height = Math.ceil(nr.height) + 4;
    var o = off.getContext('2d');
    o.font = cs.fontWeight + ' ' + fs + 'px ' + cs.fontFamily;
    try { o.letterSpacing = cs.letterSpacing; } catch (e) {}
    o.textBaseline = 'alphabetic';
    var m = o.measureText(nameEl.textContent);
    var y = (nr.height + m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    o.fillStyle = '#000';
    o.fillText(nameEl.textContent, 0, y);
    var data = o.getImageData(0, 0, off.width, off.height).data;

    var gap = Math.max(3, Math.round(fs / 24));
    var targets = [];
    for (var yy = 0; yy < off.height; yy += gap) {
      for (var xx = 0; xx < off.width; xx += gap) {
        if (data[(yy * off.width + xx) * 4 + 3] > 140) {
          targets.push({ x: nr.left - hr.left + xx, y: nr.top - hr.top + yy });
        }
      }
    }

    // Particles launch from the core panel if it is visible, otherwise from the right edge.
    var core = document.querySelector('.core svg');
    var cr = core ? core.getBoundingClientRect() : null;
    var ox = cr && cr.width ? cr.left - hr.left + cr.width / 2 : W;
    var oy = cr && cr.width ? cr.top - hr.top + cr.height / 2 : H / 2;
    var minX = nr.left - hr.left, spanX = nr.width || 1;

    var old = parts;
    parts = targets.map(function (tg, i) {
      var p = old[i];
      var a = Math.random() * Math.PI * 2, r = Math.random() * 40;
      return {
        x: p ? p.x : ox + Math.cos(a) * r,
        y: p ? p.y : oy + Math.sin(a) * r,
        vx: 0, vy: 0, tx: tg.x, ty: tg.y,
        delay: p ? 0 : ((tg.x - minX) / spanX) * 900 + Math.random() * 500,
        s: gap * (0.55 + Math.random() * 0.25),
        gold: Math.random() < 0.12,
        ph: Math.random() * Math.PI * 2
      };
    });
    gapSize = gap;

    if (!dust.length) {
      for (var d = 0; d < 46; d++) dust.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .15, vy: (Math.random() - .5) * .15, s: Math.random() * 1.6 + .6 });
    }
    hero.classList.add('swarm-on');
  }
  var gapSize = 4;

  function frame(now) {
    if (!running) return;
    var t = now - t0;
    ctx.clearRect(0, 0, W, H);

    // drifting dust
    ctx.fillStyle = colors.muted;
    ctx.globalAlpha = 0.35;
    dust.forEach(function (d) {
      d.x += d.vx; d.y += d.vy;
      if (d.x < 0) d.x = W; if (d.x > W) d.x = 0; if (d.y < 0) d.y = H; if (d.y > H) d.y = 0;
      ctx.fillRect(d.x, d.y, d.s, d.s);
    });

    // sweep band that travels across the assembled name every few seconds
    var sweep = ((t / 4200) % 1.4) * (W * 1.2) - W * 0.1;

    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (t > p.delay) {
        var dx = p.tx - p.x, dy = p.ty - p.y;
        p.vx += dx * 0.045; p.vy += dy * 0.045;
        var mdx = p.x - mouse.x, mdy = p.y - mouse.y, md2 = mdx * mdx + mdy * mdy;
        if (md2 < 6400) {
          var f = (6400 - md2) / 6400 * 2.4, md = Math.sqrt(md2) || 1;
          p.vx += mdx / md * f; p.vy += mdy / md * f;
        }
        p.vx *= 0.8; p.vy *= 0.8;
        p.x += p.vx; p.y += p.vy;
      }
      var near = Math.abs(p.x - sweep) < 60;
      var settle = Math.min(1, Math.abs(p.vx) + Math.abs(p.vy));
      ctx.globalAlpha = 0.72 + 0.28 * Math.sin(t / 600 + p.ph);
      ctx.fillStyle = (p.gold || near || settle > 0.6) ? colors.gold : colors.ink;
      ctx.fillRect(p.x, p.y, p.s, p.s);
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }

  hero.addEventListener('pointermove', function (e) {
    var r = hero.getBoundingClientRect();
    mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
  });
  hero.addEventListener('pointerleave', function () { mouse.x = mouse.y = -9999; });

  var rt;
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(sample, 180); });

  new IntersectionObserver(function (en) {
    var vis = en[0].isIntersecting;
    if (vis && !running) { running = true; requestAnimationFrame(frame); }
    running = vis;
  }).observe(hero);

  NANO.onTheme(readColors);
  readColors();
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () {
    sample();
    requestAnimationFrame(frame);
  });
})();
