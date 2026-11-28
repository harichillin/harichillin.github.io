// Skills on a Möbius strip. The strip is a one-sided surface: a skill that rides along it
// comes back on the "other" face after one lap and returns home after two. Width breathes slowly,
// so the band keeps evolving. Drag to rotate, hover a node to read it, filter by category.
(function () {
  var stage = document.querySelector('.mobius-stage');
  if (!stage) return;
  var canvas = stage.querySelector('canvas');
  var tip = stage.querySelector('.mobius-tip');
  var ctx = canvas.getContext('2d');
  var reduce = window.NANO.reduce;

  var CATS = [
    { id: 'lang', name: 'Languages', tok: '--s1', items: ['C++', 'C', 'Python', 'Go', 'TypeScript', 'JavaScript', 'SQL'] },
    { id: 'web', name: 'Web & backend', tok: '--s2', items: ['React', 'Next.js', 'Node.js', 'Express', 'Fastify', 'FastAPI', 'REST APIs', 'Tailwind CSS'] },
    { id: 'ai', name: 'Data & AI', tok: '--s3', items: ['PostgreSQL', 'Redis', 'scikit-learn', 'pandas', 'NumPy', 'ML fundamentals', 'LLM agents', 'Prompt engineering', 'Context engineering'] },
    { id: 'sys', name: 'Systems & cloud', tok: '--s4', items: ['Linux', 'Zephyr RTOS', 'Kconfig', 'Devicetree', 'Docker', 'AWS', 'Oracle Cloud'] },
    { id: 'tools', name: 'Tools', tok: '--s5', items: ['Git', 'GitHub', 'VS Code', 'Cursor', 'Claude Code', 'Codex', 'Antigravity', 'Figma'] },
    { id: 'core', name: 'CS core', tok: '--s6', items: ['DSA', 'OOP', 'Operating systems', 'DBMS', 'Unit testing', 'Code review'] }
  ];
  var skills = [];
  CATS.forEach(function (c) { c.items.forEach(function (n) { skills.push({ name: n, cat: c }); }); });
  // interleave categories so colours spread around the band
  skills.sort(function (a, b) { return a.cat.items.indexOf(a.name) - b.cat.items.indexOf(b.name) || CATS.indexOf(a.cat) - CATS.indexOf(b.cat); });
  var N = skills.length;

  var col = {};
  function readColors() {
    col.gold = NANO.token('--gold'); col.ink = NANO.token('--ink'); col.muted = NANO.token('--muted');
    col.grid = NANO.token('--grid'); col.bg = NANO.token('--surface');
    CATS.forEach(function (c) { c.color = NANO.token(c.tok); });
  }
  NANO.onTheme(readColors); readColors();

  var W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
  function resize() {
    var r = stage.getBoundingClientRect();
    W = r.width; H = r.height;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', function () { resize(); if (reduce) draw(); });

  var rotX = 0.82, rotY = 0, velY = 0.0022, dragging = false, lastX = 0, lastY = 0;
  var flow = 0, active = null, hover = null, t = 0, running = true;

  function point(u, v, R) {
    var c = Math.cos(u / 2);
    var x = (R + v * c) * Math.cos(u);
    var y = (R + v * c) * Math.sin(u);
    var z = v * Math.sin(u / 2);
    // rotate around Y then X
    var cy = Math.cos(rotY), sy = Math.sin(rotY);
    var x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
    var cx = Math.cos(rotX), sx = Math.sin(rotX);
    var y2 = y * cx - z1 * sx, z2 = y * sx + z1 * cx;
    var f = 900 / (900 + z2);
    return { x: W / 2 + x1 * f, y: H / 2 + y2 * f, z: z2, f: f };
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    var R = Math.min(W * 0.34, H * 0.4);
    var hw = R * 0.42 * (1 + 0.14 * Math.sin(t * 0.0009));
    var US = 180, VS = 8;

    // nano-cell mesh
    for (var i = 0; i < US; i++) {
      var u = (i / US) * Math.PI * 2;
      for (var j = 0; j <= VS; j++) {
        var v = -hw + (2 * hw * j) / VS;
        var p = point(u, v, R);
        var depth = (p.z + R) / (2 * R);           // 0 near, 1 far
        ctx.globalAlpha = 0.85 - depth * 0.6;
        ctx.fillStyle = (j === 0 || j === VS) ? col.gold : col.muted;
        var s = (j === 0 || j === VS) ? 2.1 * p.f : 1.3 * p.f;
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      }
    }
    // ribs across the band every few steps
    ctx.lineWidth = 1;
    for (var k = 0; k < 36; k++) {
      var uu = (k / 36) * Math.PI * 2;
      var a = point(uu, -hw, R), b = point(uu, hw, R);
      ctx.globalAlpha = 0.18;
      ctx.strokeStyle = col.muted;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }

    // skill nodes ride the band over two laps (4π) so they visit both "faces"
    var nodes = skills.map(function (sk, idx) {
      var u = ((idx / N) * Math.PI * 4 + flow) % (Math.PI * 4);
      var p = point(u, hw * 0.5, R);
      return { sk: sk, p: p };
    }).sort(function (a, b) { return b.p.z - a.p.z; });

    ctx.textBaseline = 'middle';
    var family = getComputedStyle(document.documentElement).getPropertyValue('--font-mono');

    // decide which labels get text: nearest first, skip any that would collide with one already placed
    var placed = [];
    for (var q = nodes.length - 1; q >= 0; q--) {
      var n = nodes[q];
      n.depth = Math.min(1, Math.max(0, (n.p.z + R) / (2 * R)));
      n.dim = active && n.sk.cat.id !== active;
      n.size = (10.5 + (1 - n.depth) * 5.5) * (hover === n ? 1.15 : 1);
      ctx.font = '500 ' + n.size.toFixed(1) + 'px ' + family;
      var tw = ctx.measureText(n.sk.name).width;
      n.left = n.p.x + 9 + tw > W - 10;
      var x0 = n.left ? n.p.x - 9 - tw : n.p.x + 9;
      n.box = { x: x0 - 3, y: n.p.y - n.size / 2 - 2, w: tw + 6, h: n.size + 4 };
      var want = hover === n || (!n.dim && (active ? true : n.depth < 0.62));
      if (want) {
        for (var r = 0; r < placed.length; r++) {
          var b = placed[r];
          if (n.box.x < b.x + b.w && n.box.x + n.box.w > b.x && n.box.y < b.y + b.h && n.box.y + n.box.h > b.y) { want = hover === n; break; }
        }
      }
      n.text = want;
      if (want) placed.push(n.box);
    }

    nodes.forEach(function (n) {
      var isHover = hover === n;
      var alpha = (1 - n.depth * 0.7) * (n.dim ? 0.15 : 1);
      ctx.globalAlpha = Math.max(alpha, n.dim ? 0.08 : 0.25);
      ctx.fillStyle = n.sk.cat.color;
      ctx.save();
      ctx.translate(n.p.x, n.p.y); ctx.rotate(Math.PI / 4);
      var d = isHover ? 9 : (5 + (1 - n.depth) * 3);
      ctx.fillRect(-d / 2, -d / 2, d, d);
      ctx.restore();
      if (n.text) {
        ctx.font = (isHover ? '600 ' : '500 ') + n.size.toFixed(1) + 'px ' + family;
        ctx.textAlign = n.left ? 'right' : 'left';
        ctx.fillStyle = isHover ? col.gold : (n.depth < 0.45 ? col.ink : n.sk.cat.color);
        ctx.fillText(n.sk.name, n.left ? n.p.x - 9 : n.p.x + 9, n.p.y);
      }
      n.hit = n.box;
    });
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
    lastNodes = nodes;
  }
  var lastNodes = [];

  function loop() {
    if (!running) return;
    t += 16;
    if (!dragging) { rotY += velY; velY += (0.0022 - velY) * 0.02; }
    if (!hover) flow += 0.0032;
    draw();
    requestAnimationFrame(loop);
  }

  // interaction
  stage.addEventListener('pointerdown', function (e) { dragging = true; lastX = e.clientX; lastY = e.clientY; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointerup', function () { dragging = false; });
  stage.addEventListener('pointercancel', function () { dragging = false; });
  stage.addEventListener('pointermove', function (e) {
    var r = stage.getBoundingClientRect();
    var mx = e.clientX - r.left, my = e.clientY - r.top;
    if (dragging) {
      var dx = e.clientX - lastX, dy = e.clientY - lastY;
      rotY += dx * 0.008; velY = dx * 0.0008;
      rotX = Math.max(0.15, Math.min(1.45, rotX + dy * 0.006));
      lastX = e.clientX; lastY = e.clientY;
      if (reduce) draw();
    }
    // nearest node in front
    var best = null;
    for (var i = lastNodes.length - 1; i >= 0; i--) {
      var n = lastNodes[i]; if (!n.hit) continue;
      var onNode = Math.abs(mx - n.p.x) < 9 && Math.abs(my - n.p.y) < 9;
      var onText = n.text && mx > n.hit.x && mx < n.hit.x + n.hit.w && my > n.hit.y && my < n.hit.y + n.hit.h;
      if (onNode || onText) { best = n; break; }
    }
    hover = best;
    if (best) {
      tip.hidden = false;
      tip.textContent = best.sk.name + '  ·  ' + best.sk.cat.name;
      tip.style.left = Math.min(Math.max(best.p.x, 90), W - 90) + 'px';
      tip.style.top = best.p.y + 'px';
    } else tip.hidden = true;
    if (reduce) draw();
  });
  stage.addEventListener('pointerleave', function () { hover = null; tip.hidden = true; });

  // category filters
  var list = document.querySelector('.skill-list');
  var buttons = document.querySelectorAll('.filter');
  function showList() {
    if (!list) return;
    if (!active) { list.innerHTML = '<b>All ' + N + ' skills</b>Pick a category to light up its skills on the band.'; return; }
    var c = CATS.filter(function (x) { return x.id === active; })[0];
    list.innerHTML = '<b>' + c.name + '</b>' + c.items.join(', ');
  }
  buttons.forEach(function (btn) {
    var c = CATS.filter(function (x) { return x.id === btn.dataset.cat; })[0];
    if (c) { btn.querySelector('i').style.background = 'var(' + c.tok + ')'; btn.querySelector('.n').textContent = c.items.length; }
    else btn.querySelector('.n').textContent = N;
    btn.addEventListener('click', function () {
      active = btn.dataset.cat === 'all' ? null : btn.dataset.cat;
      buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
      showList();
      if (reduce) draw();
    });
  });
  showList();
  var count = document.querySelector('[data-skill-count]');
  if (count) count.textContent = N;

  NANO.onTheme(function () { if (reduce) draw(); });

  if (reduce) { draw(); return; }
  new IntersectionObserver(function (en) {
    var vis = en[0].isIntersecting;
    if (vis && !running) { running = true; requestAnimationFrame(loop); }
    running = vis;
  }).observe(stage);
  requestAnimationFrame(loop);
})();
