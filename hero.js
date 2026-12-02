// Hero particle field: dots that settle into shapes from Phong's work
// (an iPhone, WedKit's heart, Paravi's play button, a banking card) with a
// gentle 3D sway. The cursor or a finger pushes dots aside.
// Vanilla canvas 2D, no libraries. Pauses off-screen and in background tabs.
// With prefers-reduced-motion it draws one still frame and stops.
(function () {
  var canvas = document.getElementById('heroCanvas');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  var caption = document.getElementById('heroCaption');
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var S = 400;                 // shape design space (S x S)
  var small = window.innerWidth < 640;
  var N = small ? 800 : 1400;  // particle count
  var HOLD = 3600;             // ms each shape stays before morphing

  // ---- Shapes, drawn into an offscreen canvas and sampled as points ----
  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  var shapes = [
    { label: 'Native iOS', draw: function (c) {
        rr(c, 118, 22, 164, 356, 38); c.lineWidth = 10; c.stroke();
        rr(c, 170, 42, 60, 16, 8); c.fill();                       // dynamic island
        c.fillRect(146, 84, 108, 14);                               // title row
        for (var i = 0; i < 4; i++) { rr(c, 146, 116 + i * 52, 108, 36, 8); c.fill(); }
        rr(c, 168, 348, 64, 6, 3); c.fill();                        // home indicator
      } },
    { label: 'WedKit · wedding planner', draw: function (c) {
        c.beginPath();
        for (var t = 0; t <= Math.PI * 2 + 0.01; t += 0.02) {
          var x = 16 * Math.pow(Math.sin(t), 3);
          var y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
          c.lineTo(200 + x * 10.5, 188 - y * 10.5);
        }
        c.closePath(); c.lineWidth = 10; c.stroke();
        c.globalAlpha = 0.35; c.fill(); c.globalAlpha = 1;
      } },
    { label: 'Paravi · iOS and tvOS streaming', draw: function (c) {
        rr(c, 40, 80, 320, 210, 26); c.lineWidth = 10; c.stroke();
        c.beginPath(); c.moveTo(172, 130); c.lineTo(250, 185); c.lineTo(172, 240); c.closePath(); c.fill();
        rr(c, 70, 320, 260, 8, 4); c.globalAlpha = 0.4; c.fill(); c.globalAlpha = 1;
        rr(c, 70, 320, 150, 8, 4); c.fill();                        // progress bar
      } },
    { label: 'Banking · Westpac and ING', draw: function (c) {
        rr(c, 50, 60, 300, 190, 22); c.lineWidth = 10; c.stroke();
        rr(c, 80, 100, 50, 36, 8); c.fill();                        // chip
        for (var i = 0; i < 4; i++) c.fillRect(80 + i * 66, 190, 52, 12);
        var h = [30, 55, 45, 75, 100];
        for (var j = 0; j < 5; j++) { rr(c, 90 + j * 48, 370 - h[j], 30, h[j], 6); c.fill(); }
      } }
  ];

  function sample(shape) {
    var off = document.createElement('canvas'); off.width = off.height = S;
    var c = off.getContext('2d');
    c.fillStyle = c.strokeStyle = '#000';
    shape.draw(c);
    var d = c.getImageData(0, 0, S, S).data, pts = [];
    for (var y = 0; y < S; y += 3) for (var x = 0; x < S; x += 3) {
      if (d[(y * S + x) * 4 + 3] > 60) pts.push(x, y);
    }
    var out = new Float32Array(N * 3);
    for (var i = 0; i < N; i++) {
      var k = (Math.random() * (pts.length / 2)) | 0;
      out[i * 3] = pts[k * 2] - S / 2 + (Math.random() - 0.5) * 2;
      out[i * 3 + 1] = pts[k * 2 + 1] - S / 2 + (Math.random() - 0.5) * 2;
      out[i * 3 + 2] = (Math.random() - 0.5) * 22;                 // depth
    }
    return out;
  }
  var targets = shapes.map(sample);

  // ---- Particles ----
  var P = new Float32Array(N * 3), V = new Float32Array(N * 3), seed = new Float32Array(N);
  for (var i = 0; i < N; i++) {
    P[i * 3] = (Math.random() - 0.5) * S * 1.6;
    P[i * 3 + 1] = (Math.random() - 0.5) * S * 1.6;
    P[i * 3 + 2] = (Math.random() - 0.5) * 300;
    seed[i] = Math.random();
  }

  var W = 0, H = 0, dpr = 1, scale = 1;
  function resize() {
    var r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    scale = Math.min(W, H) / (S * 1.12);
    if (reduce) draw(0);
  }

  var colA = '#0284c7', colB = '#2563eb';
  function readColors() {
    var cs = getComputedStyle(document.documentElement);
    colA = cs.getPropertyValue('--accent').trim() || colA;
    colB = cs.getPropertyValue('--accent-2').trim() || colB;
  }

  var mouse = { x: -1e4, y: -1e4, tx: 0, ty: 0 };
  function setPointer(e) {
    var r = canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
    mouse.tx = (mouse.x / W - 0.5); mouse.ty = (mouse.y / H - 0.5);
  }
  canvas.addEventListener('pointermove', setPointer, { passive: true });
  canvas.addEventListener('pointerdown', setPointer, { passive: true });
  canvas.addEventListener('pointerleave', function () { mouse.x = mouse.y = -1e4; mouse.tx = mouse.ty = 0; });

  var current = 0, lastSwitch = -1, rotY = 0, rotX = 0;
  function setShape(k) {
    current = k;
    if (caption) caption.textContent = shapes[k].label;
  }

  function step(now) {
    if (lastSwitch < 0) lastSwitch = now;
    if (now - lastSwitch > HOLD) { lastSwitch = now; setShape((current + 1) % shapes.length); }
    var T = targets[current];
    var sway = Math.sin(now / 2600) * 0.38;
    rotY += (sway + mouse.tx * 0.6 - rotY) * 0.05;
    rotX += (mouse.ty * -0.35 - rotX) * 0.05;
    for (var i = 0; i < N; i++) {
      var j = i * 3;
      // springy pull toward the target, staggered per particle so morphs ripple
      var k = 0.02 + seed[i] * 0.03;
      V[j] = (V[j] + (T[j] - P[j]) * k) * 0.86;
      V[j + 1] = (V[j + 1] + (T[j + 1] - P[j + 1]) * k) * 0.86;
      V[j + 2] = (V[j + 2] + (T[j + 2] - P[j + 2]) * k) * 0.86;
      P[j] += V[j]; P[j + 1] += V[j + 1]; P[j + 2] += V[j + 2];
    }
    draw(now);
  }

  function draw(now) {
    var T = reduce ? targets[0] : P;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    var cy = Math.cos(rotY), sy = Math.sin(rotY), cx = Math.cos(rotX), sx = Math.sin(rotX);
    var ox = W / 2, oy = H / 2, f = 700;
    for (var i = 0; i < N; i++) {
      var j = i * 3, x = T[j], y = T[j + 1], z = T[j + 2];
      var x1 = x * cy + z * sy, z1 = -x * sy + z * cy;          // rotate Y
      var y1 = y * cx - z1 * sx, z2 = y * sx + z1 * cx;         // rotate X
      var p = f / (f + z2);
      var px = ox + x1 * p * scale, py = oy + y1 * p * scale;
      if (!reduce) {                                            // cursor repel (screen space)
        var dx = px - mouse.x, dy = py - mouse.y, d2 = dx * dx + dy * dy;
        if (d2 < 6400) {
          var push = (1 - d2 / 6400) * 2.2 / scale;
          V[j] += dx * push * 0.06; V[j + 1] += dy * push * 0.06;
        }
      }
      var s = Math.max(1, 2.3 * p * Math.min(scale * 1.15, 1.25));
      ctx.globalAlpha = Math.min(1, 0.35 + 0.65 * p * p);
      ctx.fillStyle = seed[i] < 0.5 ? colA : colB;
      ctx.fillRect(px - s / 2, py - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }

  // ---- Loop control ----
  var running = false, visible = true, raf = 0;
  function loop(now) { if (!running) return; step(now); raf = requestAnimationFrame(loop); }
  function update() {
    var should = visible && !document.hidden && !reduce;
    if (should && !running) { running = true; raf = requestAnimationFrame(loop); }
    else if (!should && running) { running = false; cancelAnimationFrame(raf); }
  }

  readColors(); resize(); setShape(0);
  window.addEventListener('resize', resize);
  new MutationObserver(function () { readColors(); if (reduce) draw(0); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('visibilitychange', update);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; update(); }).observe(canvas);
  }
  if (reduce) { for (var r = 0; r < N * 3; r++) P[r] = targets[0][r]; draw(0); }
  else update();
})();

// Subtle scroll reveal for cards and a count-up on the hero stats.
(function () {
  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.documentElement.classList.add('js-anim');

  var els = document.querySelectorAll('.stat, .case, .mini, .oss-card, .section h2, .skill-group, .timeline > li, .cred');
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px' });
  els.forEach(function (el, i) {
    el.classList.add('reveal');
    el.style.transitionDelay = (el.classList.contains('stat') ? (i % 4) * 80 : 0) + 'ms';
    io.observe(el);
  });

  document.querySelectorAll('.stat strong').forEach(function (el) {
    var m = el.textContent.match(/^([^\d]*)([\d.]+)(.*)$/);
    if (!m) return;
    var pre = m[1], end = parseFloat(m[2]), suf = m[3], dec = (m[2].split('.')[1] || '').length;
    var done = false;
    var o = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting || done) return;
      done = true; o.disconnect();
      var t0 = performance.now(), dur = 1200;
      (function tick(now) {
        var t = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - t, 3);
        el.textContent = pre + (end * e).toFixed(dec) + suf;
        if (t < 1) requestAnimationFrame(tick);
      })(t0);
    });
    o.observe(el);
  });
})();
