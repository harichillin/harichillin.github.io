// Shared behaviour: theme switch, menu, HUD cursor, cursor-lit hex field, assemble-on-scroll, typed role line, copy email.
(function () {
  var root = document.documentElement;
  // Ambient motion stays on everywhere so the site always looks live.
  var reduce = false;
  var themeListeners = [];

  function theme() {
    var t = root.getAttribute('data-theme');
    if (t) return t;
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  function token(name) { return getComputedStyle(root).getPropertyValue(name).trim(); }
  function emitTheme() { themeListeners.forEach(function (cb) { cb(); }); }
  window.NANO = {
    reduce: reduce,
    token: token,
    onTheme: function (cb) { themeListeners.push(cb); }
  };
  window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', emitTheme);

  // Theme toggle
  var btn = document.querySelector('.theme-toggle');
  function label() {
    if (!btn) return;
    var next = theme() === 'dark' ? 'light' : 'dark';
    btn.setAttribute('aria-label', 'Switch to ' + next + ' theme');
    btn.title = 'Switch to ' + next + ' theme';
  }
  if (btn) {
    btn.addEventListener('click', function () {
      var next = theme() === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('theme', next); } catch (e) {}
      label(); emitTheme();
    });
    label();
  }

  // Mobile menu
  var menu = document.querySelector('.menu-toggle');
  var nav = document.querySelector('.nav');
  if (menu && nav) {
    menu.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      menu.setAttribute('aria-expanded', String(open));
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) { nav.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); }
    });
  }

  // Hex field lights up under the pointer
  var glow = document.querySelector('.hexglow');
  if (glow && !reduce && window.matchMedia('(pointer: fine)').matches) {
    var raf = 0, mx = -500, my = -500;
    window.addEventListener('pointermove', function (e) {
      mx = e.clientX; my = e.clientY;
      if (!raf) raf = requestAnimationFrame(function () {
        glow.style.setProperty('--mx', mx + 'px');
        glow.style.setProperty('--my', my + 'px');
        raf = 0;
      });
    }, { passive: true });
  }

  // HUD cursor: dot follows exactly, bracket reticle lags behind and locks onto interactive targets
  if (window.matchMedia('(pointer: fine)').matches) {
    var dot = document.createElement('div'), ring = document.createElement('div'), tag = document.createElement('div');
    dot.className = 'cur-dot'; ring.className = 'cur-ring'; tag.className = 'cur-tag';
    [dot, ring, tag].forEach(function (el) { el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); });
    root.classList.add('nano-cursor', 'cur-off');

    var px = -100, py = -100, rx = -100, ry = -100, rw = 30, rh = 30, target = null, idle = '', pressT = 0;
    var SEL = 'a[href], button, [data-copy], [role="button"], summary, label, .mobius-stage';

    function tagFor(el) {
      if (el.hasAttribute('data-cursor')) return el.getAttribute('data-cursor');
      if (el.matches('.mobius-stage')) return 'drag';
      if (el.hasAttribute('data-copy')) return 'copy';
      if (el.matches('a[href]')) {
        if (/\.pdf($|\?)/i.test(el.getAttribute('href')) || el.hasAttribute('download')) return 'get ↓';
        return el.host && el.host !== location.host ? 'open ↗' : 'go →';
      }
      return 'click';
    }
    function pad(n) { n = Math.max(0, Math.round(n)); return ('000' + n).slice(-4); }

    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      px = e.clientX; py = e.clientY;
      if (root.classList.contains('cur-off')) { rx = px; ry = py; root.classList.remove('cur-off'); }
    }, { passive: true });
    document.addEventListener('pointerover', function (e) {
      var el = e.target.closest && e.target.closest(SEL);
      target = el || null;
      ring.classList.toggle('lock', !!el); tag.classList.toggle('lock', !!el);
      tag.textContent = el ? tagFor(el) : '';
    });
    document.documentElement.addEventListener('pointerleave', function () { root.classList.add('cur-off'); });
    window.addEventListener('blur', function () { root.classList.add('cur-off'); });
    window.addEventListener('pointerdown', function () { pressT = 1; ring.classList.add('press'); });
    window.addEventListener('pointerup', function () { ring.classList.remove('press'); });

    (function frame() {
      var tx = px, ty = py, tw = 30, th = 30, big = false;
      if (target && target.isConnected) {
        var r = target.getBoundingClientRect();
        big = r.width > 380 || r.height > 160;           // huge targets (cards, stage): grow the reticle instead of wrapping
        if (big) { tw = th = 50; }
        else { tx = r.left + r.width / 2; ty = r.top + r.height / 2; tw = r.width + 12; th = r.height + 10; }
      }
      var k = reduce ? 1 : 0.5;
      rx += (tx - rx) * k; ry += (ty - ry) * k; rw += (tw - rw) * k; rh += (th - rh) * k;
      pressT *= 0.75;
      var s = 1 - pressT * 0.25;
      dot.style.transform = 'translate(' + px + 'px,' + py + 'px) scale(' + (target && !big ? 0.6 : 1) + ')';
      ring.style.width = rw + 'px'; ring.style.height = rh + 'px';
      ring.style.transform = 'translate(' + (rx - rw / 2) + 'px,' + (ry - rh / 2) + 'px) scale(' + s + ')';
      if (!target) { var t = 'x' + pad(px) + ' y' + pad(py); if (t !== idle) { tag.textContent = idle = t; } }
      else idle = '';
      tag.style.transform = 'translate(' + (px + 16) + 'px,' + (py + 14) + 'px)';
      requestAnimationFrame(frame);
    })();
  }

  // Assemble sections as they enter the viewport
  var items = document.querySelectorAll('.assemble');
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (el, i) {
      el.style.transitionDelay = (i % 4) * 70 + 'ms';
      io.observe(el);
    });
    // fail-safe: never leave content hidden if the observer is slow or unsupported in some view
    setTimeout(function () {
      items.forEach(function (el) { if (el.getBoundingClientRect().top < window.innerHeight * 1.5) el.classList.add('in'); });
    }, 2500);
  } else {
    items.forEach(function (el) { el.classList.add('in'); });
  }

  // Typed role line
  var typed = document.querySelector('[data-type]');
  if (typed) {
    var words = typed.getAttribute('data-type').split('|');
    var out = typed.querySelector('.txt');
    if (reduce) { out.textContent = words[0]; }
    else {
      var w = 0, c = 0, del = false;
      (function tick() {
        var word = words[w];
        c += del ? -1 : 1;
        out.textContent = word.slice(0, c);
        var wait = del ? 28 : 55;
        if (!del && c === word.length) { del = true; wait = 1800; }
        else if (del && c === 0) { del = false; w = (w + 1) % words.length; wait = 300; }
        setTimeout(tick, wait);
      })();
    }
  }

  // Copy email
  document.querySelectorAll('[data-copy]').forEach(function (el) {
    el.addEventListener('click', function () {
      var text = el.getAttribute('data-copy');
      if (!navigator.clipboard) return;
      navigator.clipboard.writeText(text).then(function () {
        var t = document.createElement('div');
        t.className = 'toast'; t.setAttribute('role', 'status');
        t.textContent = 'Copied ' + text;
        document.body.appendChild(t);
        setTimeout(function () { t.remove(); }, 2200);
      }, function () {});
    });
  });

  // Hex glow roams on its own whenever the pointer is idle (and always on touch screens)
  if (glow) {
    var lastMove = -1e9, t0 = performance.now();
    window.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') lastMove = performance.now(); }, { passive: true });
    (function roam(now) {
      if (now - lastMove > 2500) {
        var t = (now - t0) / 1000, w = window.innerWidth, h = window.innerHeight;
        glow.style.setProperty('--mx', (w * (0.5 + 0.42 * Math.sin(t * 0.23))) + 'px');
        glow.style.setProperty('--my', (h * (0.5 + 0.38 * Math.sin(t * 0.31 + 1.3))) + 'px');
      }
      requestAnimationFrame(roam);
    })(t0);
  }

  // A random on-screen panel runs its scan line every few seconds
  var scans = document.querySelectorAll('.hud.scan');
  if (scans.length) setInterval(function () {
    var vis = Array.prototype.filter.call(scans, function (el) {
      var r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < window.innerHeight;
    });
    if (!vis.length) return;
    var el = vis[Math.floor(Math.random() * vis.length)];
    el.classList.remove('auto-scan'); void el.offsetWidth; el.classList.add('auto-scan');
    setTimeout(function () { el.classList.remove('auto-scan'); }, 1500);
  }, 2600);

  // Live Chennai clock
  var clocks = document.querySelectorAll('.live-clock');
  if (clocks.length) {
    var fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    (function tickClock() {
      var v = fmt.format(new Date()) + ' IST';
      clocks.forEach(function (c) { c.textContent = v; });
      setTimeout(tickClock, 1000 - (Date.now() % 1000));
    })();
  }

  // Rotating activity ticker
  var tk = document.querySelector('.ticker .tk');
  if (tk) {
    var lines = JSON.parse(tk.getAttribute('data-lines')), li = 0;
    setInterval(function () {
      tk.classList.add('out');
      setTimeout(function () { li = (li + 1) % lines.length; tk.innerHTML = lines[li]; tk.classList.remove('out'); }, 380);
    }, 3800);
  }

  // Count-up for stats when they appear
  var counters = document.querySelectorAll('[data-count]');
  if (counters.length && 'IntersectionObserver' in window) {
    var cio = new IntersectionObserver(function (en) {
      en.forEach(function (e) {
        if (!e.isIntersecting) return;
        cio.unobserve(e.target);
        var el = e.target, end = +el.getAttribute('data-count'), suf = el.getAttribute('data-suffix') || '', st = performance.now();
        (function step(now) {
          var p = Math.min(1, (now - st) / 1400), v = Math.round(end * (1 - Math.pow(1 - p, 3)));
          el.textContent = v.toLocaleString('en-US') + suf;
          if (p < 1) requestAnimationFrame(step);
        })(st);
      });
    });
    counters.forEach(function (c) { cio.observe(c); });
  }

  var y = document.getElementById('year');
  if (y) y.textContent = new Date().getFullYear();
})();
