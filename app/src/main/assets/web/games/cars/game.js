/* IBRA CARS — سيارات جماعي (نسخة التلفزيون)
 * كاميرا من فوك، كل السيارات بنفس الشاشة، لحد 4 لاعبين + بوتات.
 * مودين: سباق بشوارع بغداد، وتصادم بساحة بيها أسلحة.
 * الأزرار من IBRA ARCADE: {ibraPad:{p,code,down}} و {ibraAxis:{p,x,y}} للسكان.
 * بالحاسبة: الأسهم للسياقة، W بانزين، S بريك، Shift نيترو، F سلاح/المود، Enter.
 * برمجة وتطوير ابراهيم الخزرجي — ibraprogram.netlify.app */
(function () {
  'use strict';

  var VW = 1920, VH = 1080;
  var cv = document.getElementById('c'), ctx = cv.getContext('2d');
  var scale = 1;
  var PCOL = { 1: '#f5c542', 2: '#3ad1f0', 3: '#ff5fa2', 4: '#5be37d' };
  var BOTCOL = ['#e8e4dc', '#9a3434', '#5a6a8a', '#7a6a4a'];
  var GOLD = '#f2c35b';
  var FONT = '"Noto Sans Arabic","Segoe UI",Tahoma,sans-serif';

  function fit() {
    var s = Math.min(innerWidth / VW, innerHeight / VH);
    var cw = Math.round(VW * s), ch = Math.round(VH * s);
    var rw = Math.min(cw, 1280), rh = Math.round(rw * VH / VW);
    cv.width = rw; cv.height = rh; cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
    scale = rw / VW;
  }
  addEventListener('resize', fit);

  // ------------------------------------------------------------ أدوات
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function angDiff(a, b) { var d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
  function rrect(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  function text(t, x, y, size, color, align, weight) {
    ctx.font = (weight || 700) + ' ' + size + 'px ' + FONT; ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = color || '#fff'; ctx.fillText(t, x, y);
  }
  function outlined(t, x, y, size, color, align) {
    ctx.font = '800 ' + size + 'px ' + FONT; ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = size / 6; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.lineJoin = 'round'; ctx.strokeText(t, x, y);
    ctx.fillStyle = color || '#fff'; ctx.fillText(t, x, y);
  }

  // ------------------------------------------------------------ الصوت
  var AC = null, noiseBuf = null;
  function ac() {
    if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } }
    if (AC && AC.state === 'suspended') AC.resume();
    return AC;
  }
  function tone(f1, f2, dur, type, vol) {
    var a = ac(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
    o.type = type || 'square'; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    g.gain.setValueAtTime(vol || 0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, freq) {
    var a = ac(); if (!a) return;
    if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate * 0.6, a.sampleRate); var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    var s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime;
    s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.value = freq || 1500;
    g.gain.setValueAtTime(vol || 0.15, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(a.destination); s.start(t); s.stop(t + dur);
  }
  var lastCrash = 0;
  var sfx = {
    beep: function () { tone(520, 520, 0.18, 'square', 0.08); },
    go: function () { tone(880, 880, 0.45, 'square', 0.09); },
    crash: function (v) { var n = performance.now(); if (n - lastCrash < 90) return; lastCrash = n; noise(0.25, Math.min(0.3, 0.06 + v / 2500), 900); tone(120, 50, 0.2, 'square', 0.06); },
    nitro: function () { noise(0.6, 0.12, 2500); tone(200, 600, 0.5, 'sawtooth', 0.04); },
    boom: function () { noise(0.9, 0.35, 700); tone(90, 30, 0.8, 'sawtooth', 0.1); },
    rocket: function () { noise(0.35, 0.12, 3000); },
    pick: function () { tone(660, 660, 0.07, 'square', 0.06); setTimeout(function () { tone(990, 990, 0.12, 'square', 0.06); }, 70); },
    lap: function () { tone(660, 990, 0.3, 'triangle', 0.08); },
    win: function () { [523, 659, 784, 1046].forEach(function (f, i) { setTimeout(function () { tone(f, f, 0.25, 'triangle', 0.09); }, i * 150); }); },
    honk: function () { tone(400, 400, 0.25, 'square', 0.05); tone(500, 500, 0.25, 'square', 0.04); }
  };

  // ------------------------------------------------------------ السيارات
  // max: سرعة قصوى، acc: تسارع، turn: لف، grip: مسكة، mass: ثقل، hp: تحمّل
  var MODELS = [
    { id: 'stotta', name: 'ستوتة', desc: 'بطيئة بس تلف بسهولة', max: 520, acc: 640, turn: 3.6, grip: 9, mass: 0.7, hp: 70, L: 54, W: 34 },
    { id: 'saipa', name: 'سايبا', desc: 'خفيفة وتسارعها قوي', max: 600, acc: 720, turn: 3.1, grip: 7.5, mass: 0.9, hp: 85, L: 64, W: 34 },
    { id: 'brazili', name: 'برازيلي', desc: 'الكلاسيكية المتوازنة', max: 640, acc: 640, turn: 2.9, grip: 7, mass: 1.0, hp: 100, L: 74, W: 36 },
    { id: 'taxi', name: 'تكسي', desc: 'أسرع سرعة قصوى', max: 700, acc: 620, turn: 2.7, grip: 6.5, mass: 1.0, hp: 95, L: 74, W: 36 },
    { id: 'pickup', name: 'بيكب', desc: 'ثقيل ويدفع غيره', max: 620, acc: 560, turn: 2.5, grip: 6.5, mass: 1.45, hp: 125, L: 84, W: 40 },
    { id: 'jaksara', name: 'جكسارة', desc: 'أثقل وأقوى وحدة', max: 650, acc: 540, turn: 2.35, grip: 6, mass: 1.75, hp: 150, L: 88, W: 44 }
  ];

  function drawCar(c, car, x, y, a, sc) {
    var m = MODELS[car.model], L = m.L, Wd = m.W, col = car.color;
    c.save(); c.translate(x, y); c.rotate(a); if (sc) c.scale(sc, sc);
    // ظل
    c.fillStyle = 'rgba(0,0,0,.35)'; rrect(c, -L / 2 + 5, -Wd / 2 + 7, L, Wd, 10); c.fill();
    // تايرات
    c.fillStyle = '#151515';
    if (m.id === 'stotta') {
      c.fillRect(L / 2 - 16, -5, 12, 10);
      c.fillRect(-L / 2 + 4, -Wd / 2 - 3, 13, 7); c.fillRect(-L / 2 + 4, Wd / 2 - 4, 13, 7);
    } else {
      var wx = L / 2 - 18, wb = -L / 2 + 8;
      [[wx, -Wd / 2 - 3], [wx, Wd / 2 - 4], [wb, -Wd / 2 - 3], [wb, Wd / 2 - 4]].forEach(function (w) { c.fillRect(w[0], w[1], 13, 7); });
    }
    if (m.id === 'stotta') {
      // صندوق ورا + كابينة گدام
      c.fillStyle = shade(col, -0.25); rrect(c, -L / 2, -Wd / 2, L * 0.55, Wd, 5); c.fill();
      c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 2; c.strokeRect(-L / 2 + 4, -Wd / 2 + 4, L * 0.55 - 8, Wd - 8);
      c.fillStyle = col; rrect(c, L * 0.05 - 4, -Wd / 2 + 4, L * 0.45, Wd - 8, 9); c.fill();
      c.fillStyle = 'rgba(25,35,50,.85)'; rrect(c, L * 0.28, -Wd / 2 + 8, 9, Wd - 16, 3); c.fill();
    } else {
      // جسم
      c.fillStyle = col; rrect(c, -L / 2, -Wd / 2, L, Wd, m.id === 'saipa' ? 13 : 9); c.fill();
      c.fillStyle = 'rgba(255,255,255,.18)'; rrect(c, -L / 2 + 3, -Wd / 2 + 2, L - 6, 5, 3); c.fill();
      if (m.id === 'pickup') {
        c.fillStyle = shade(col, -0.3); c.fillRect(-L / 2 + 4, -Wd / 2 + 5, L * 0.45, Wd - 10);
        c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 2;
        for (var i = 1; i < 4; i++) { c.beginPath(); c.moveTo(-L / 2 + 4 + i * L * 0.11, -Wd / 2 + 6); c.lineTo(-L / 2 + 4 + i * L * 0.11, Wd / 2 - 6); c.stroke(); }
        c.fillStyle = 'rgba(25,35,50,.85)'; rrect(c, L * 0.08, -Wd / 2 + 6, 11, Wd - 12, 3); c.fill();
        c.fillStyle = shade(col, 0.12); rrect(c, -L * 0.02, -Wd / 2 + 6, L * 0.1, Wd - 12, 3); c.fill();
      } else {
        var front = m.id === 'saipa' ? 0.16 : 0.12;
        c.fillStyle = 'rgba(25,35,50,.85)';
        rrect(c, L * front, -Wd / 2 + 5, L * 0.13, Wd - 10, 4); c.fill();        // زجاج گدامي
        rrect(c, -L * 0.36, -Wd / 2 + 6, L * 0.09, Wd - 12, 3); c.fill();       // زجاج ورا
        c.fillStyle = shade(col, 0.1); rrect(c, -L * 0.27, -Wd / 2 + 5, L * 0.39 + L * (front - 0.12), Wd - 10, 4); c.fill(); // سقف
        if (m.id === 'taxi') { c.fillStyle = '#111'; c.fillRect(-8, -7, 16, 14); c.fillStyle = '#ffe066'; c.fillRect(-6, -5, 12, 10); }
        if (m.id === 'jaksara') { c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 2; for (i = 0; i < 3; i++) { c.beginPath(); c.moveTo(-L * 0.22 + i * L * 0.12, -Wd / 2 + 7); c.lineTo(-L * 0.22 + i * L * 0.12, Wd / 2 - 7); c.stroke(); } }
        if (m.id === 'brazili') { c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(L / 2 - 6, -Wd / 2 + 4, 3, Wd - 8); }
      }
    }
    // ضوايات
    c.fillStyle = '#fff6c2'; c.fillRect(L / 2 - 4, -Wd / 2 + 4, 4, 7); c.fillRect(L / 2 - 4, Wd / 2 - 11, 4, 7);
    c.fillStyle = car.brakeLight ? '#ff2a2a' : '#8a1414'; c.fillRect(-L / 2, -Wd / 2 + 4, 3, 7); c.fillRect(-L / 2, Wd / 2 - 11, 3, 7);
    // نار النيترو
    if (car.nitroT > 0) {
      c.fillStyle = 'rgba(80,180,255,.85)'; c.beginPath(); c.moveTo(-L / 2, -7); c.lineTo(-L / 2 - rnd(26, 40), 0); c.lineTo(-L / 2, 7); c.fill();
      c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.moveTo(-L / 2, -3); c.lineTo(-L / 2 - rnd(12, 20), 0); c.lineTo(-L / 2, 3); c.fill();
    }
    c.restore();
  }
  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
    var t = f < 0 ? 0 : 255, p = Math.abs(f);
    return 'rgb(' + Math.round((t - r) * p + r) + ',' + Math.round((t - g) * p + g) + ',' + Math.round((t - b) * p + b) + ')';
  }

  // ------------------------------------------------------------ المسارات
  var RACE = { w: 3200, h: 2000, half: 118, laps: 3 };
  var RAW = [[420, 1560], [400, 980], [560, 560], [1040, 360], [1560, 470], [1820, 860], [2220, 980], [2600, 700], [2880, 420], [3020, 880],
    [2880, 1480], [2420, 1740], [1820, 1680], [1420, 1330], [1020, 1440], [760, 1760]];
  var TRACK = [];
  (function () {
    var n = RAW.length, SEG = 10;
    for (var i = 0; i < n; i++) {
      var p0 = RAW[(i - 1 + n) % n], p1 = RAW[i], p2 = RAW[(i + 1) % n], p3 = RAW[(i + 2) % n];
      for (var k = 0; k < SEG; k++) {
        var t = k / SEG, t2 = t * t, t3 = t2 * t;
        TRACK.push({
          x: 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          y: 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
        });
      }
    }
  })();
  var TN = TRACK.length;
  var RIVER = { x1: 1960, x2: 2160 };          // دجلة يگص الطريق من جوه ويصير جسر
  var ARENA = { w: 2600, h: 1600 };
  var ARENA_OBST = [
    { c: true, x: 1300, y: 800, r: 120, label: 'الساحة' },
    { x: 620, y: 420, w: 160, h: 60 }, { x: 1820, y: 420, w: 160, h: 60 },
    { x: 620, y: 1120, w: 160, h: 60 }, { x: 1820, y: 1120, w: 160, h: 60 }
  ];

  function nearestOnTrack(x, y, hint) {
    var best = 1e18, bi = 0, bt = 0, from = 0, to = TN;
    if (hint != null) { from = hint - 12; to = hint + 12; }
    for (var j = from; j < to; j++) {
      var i = (j + TN) % TN, a = TRACK[i], b = TRACK[(i + 1) % TN];
      var dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
      var t = clamp(((x - a.x) * dx + (y - a.y) * dy) / l2, 0, 1);
      var px = a.x + dx * t - x, py = a.y + dy * t - y, d = px * px + py * py;
      if (d < best) { best = d; bi = i; bt = t; }
    }
    return { i: bi, t: bt, d: Math.sqrt(best) };
  }

  // ------------------------------------------------------------ رسم الخلفيات (مرة وحدة)
  var BGS = 0.5, bgRace = null, bgArena = null;
  function makeRaceBg() {
    var b = document.createElement('canvas'); b.width = RACE.w * BGS; b.height = RACE.h * BGS;
    var c = b.getContext('2d'); c.scale(BGS, BGS);
    c.fillStyle = '#c9b48a'; c.fillRect(0, 0, RACE.w, RACE.h);
    for (var i = 0; i < 900; i++) { c.fillStyle = Math.random() < 0.5 ? 'rgba(120,95,60,.12)' : 'rgba(255,240,200,.12)'; c.fillRect(Math.random() * RACE.w, Math.random() * RACE.h, rnd(4, 14), rnd(4, 14)); }
    // دجلة
    c.fillStyle = '#3d7fa3'; c.fillRect(RIVER.x1, 1150, RIVER.x2 - RIVER.x1, RACE.h - 1150);
    c.fillStyle = 'rgba(255,255,255,.12)'; for (i = 0; i < 40; i++) c.fillRect(rnd(RIVER.x1 + 10, RIVER.x2 - 40), rnd(1160, RACE.h), rnd(20, 40), 3);
    c.fillStyle = '#7fae5a'; c.fillRect(RIVER.x1 - 26, 1150, 26, RACE.h); c.fillRect(RIVER.x2, 1150, 26, RACE.h);
    c.font = '800 46px ' + FONT; c.fillStyle = 'rgba(255,255,255,.55)'; c.textAlign = 'center';
    c.save(); c.translate((RIVER.x1 + RIVER.x2) / 2, 1960); c.fillText('دجلة', 0, 0); c.restore();
    // بنايات وأحياء
    var blocks = [[700, 900, 'الكرادة'], [1150, 900, 'المنصور'], [2350, 1300, 'أبو نؤاس'], [2950, 1880, ''], [180, 260, ''], [1500, 1900, 'الجادرية'], [2500, 200, 'الأعظمية'], [130, 1900, '']];
    blocks.forEach(function (bl) {
      for (var k = 0; k < 4; k++) {
        var bx = bl[0] + (k % 2) * 140 - 120, by = bl[1] + Math.floor(k / 2) * 140 - 120;
        if (nearestOnTrack(bx + 60, by + 60).d < RACE.half + 110) continue;
        c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(bx + 10, by + 12, 120, 120);
        c.fillStyle = pick(['#d8c3a0', '#c4ab86', '#e1cfae', '#b99d78']); c.fillRect(bx, by, 120, 120);
        c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(bx + 14, by + 14, 40, 30); c.fillRect(bx + 66, by + 66, 40, 30);
      }
      if (bl[2]) { c.font = '800 44px ' + FONT; c.fillStyle = 'rgba(60,40,20,.55)'; c.fillText(bl[2], bl[0], bl[1] - 140); }
    });
    // رصيف وأحمر/أبيض
    c.lineJoin = 'round'; c.lineCap = 'round';
    function path() { c.beginPath(); c.moveTo(TRACK[0].x, TRACK[0].y); for (var j = 1; j <= TN; j++) c.lineTo(TRACK[j % TN].x, TRACK[j % TN].y); }
    path(); c.strokeStyle = '#d8d2c4'; c.lineWidth = RACE.half * 2 + 34; c.stroke();
    path(); c.strokeStyle = '#c0392b'; c.lineWidth = RACE.half * 2 + 20; c.setLineDash([40, 40]); c.stroke(); c.setLineDash([]);
    path(); c.strokeStyle = '#3b3b40'; c.lineWidth = RACE.half * 2; c.stroke();
    for (i = 0; i < 500; i++) { var tp = TRACK[Math.floor(Math.random() * TN)]; c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(tp.x + rnd(-100, 100), tp.y + rnd(-100, 100), 4, 4); }
    path(); c.strokeStyle = 'rgba(240,210,90,.8)'; c.lineWidth = 6; c.setLineDash([46, 46]); c.stroke(); c.setLineDash([]);
    // الجسر فوك دجلة
    for (i = 0; i < TN; i++) {
      var p = TRACK[i];
      if (p.x > RIVER.x1 - 10 && p.x < RIVER.x2 + 10 && p.y > 1150) {
        var q = TRACK[(i + 1) % TN], ang = Math.atan2(q.y - p.y, q.x - p.x);
        c.save(); c.translate(p.x, p.y); c.rotate(ang);
        c.fillStyle = '#9a9a9a'; c.fillRect(-30, -RACE.half - 16, 60, 12); c.fillRect(-30, RACE.half + 4, 60, 12);
        c.restore();
      }
    }
    // خط البداية
    var s0 = TRACK[0], s1 = TRACK[1], sa = Math.atan2(s1.y - s0.y, s1.x - s0.x);
    c.save(); c.translate(s0.x, s0.y); c.rotate(sa);
    for (var r = -RACE.half; r < RACE.half; r += 20) for (var k2 = 0; k2 < 2; k2++) { c.fillStyle = ((r / 20 + k2) % 2 === 0) ? '#fff' : '#111'; c.fillRect(k2 * 20 - 20, r, 20, 20); }
    c.restore();
    // نخل
    for (i = 0; i < 70; i++) {
      var px = rnd(80, RACE.w - 80), py = rnd(80, RACE.h - 80);
      if (nearestOnTrack(px, py).d < RACE.half + 60) continue;
      if (px > RIVER.x1 - 40 && px < RIVER.x2 + 40 && py > 1130) continue;
      palm(c, px, py);
    }
    return b;
  }
  function palm(c, x, y) {
    c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(x + 18, y + 20, 46, 14, 0, 0, 7); c.fill();
    c.fillStyle = '#3f7a2e';
    for (var i = 0; i < 7; i++) { var a = i / 7 * Math.PI * 2 + 0.3; c.beginPath(); c.ellipse(x + Math.cos(a) * 34, y + Math.sin(a) * 34, 38, 11, a, 0, 7); c.fill(); }
    c.fillStyle = '#5c9a3c'; c.beginPath(); c.arc(x, y, 14, 0, 7); c.fill();
  }
  function makeArenaBg() {
    var b = document.createElement('canvas'); b.width = ARENA.w * BGS; b.height = ARENA.h * BGS;
    var c = b.getContext('2d'); c.scale(BGS, BGS);
    c.fillStyle = '#9a9488'; c.fillRect(0, 0, ARENA.w, ARENA.h);
    for (var x = 0; x < ARENA.w; x += 100) for (var y = 0; y < ARENA.h; y += 100) { c.fillStyle = (x / 100 + y / 100) % 2 ? '#a39d90' : '#958f83'; c.fillRect(x, y, 100, 100); }
    for (var i = 0; i < 25; i++) { c.fillStyle = 'rgba(0,0,0,.12)'; c.beginPath(); c.ellipse(rnd(100, ARENA.w - 100), rnd(100, ARENA.h - 100), rnd(30, 90), rnd(15, 40), rnd(0, 3), 0, 7); c.fill(); }
    // سياج حول الساحة
    for (x = 0; x < ARENA.w; x += 60) { c.fillStyle = (x / 60) % 2 ? '#d33' : '#eee'; c.fillRect(x, 0, 60, 30); c.fillRect(x, ARENA.h - 30, 60, 30); }
    for (y = 0; y < ARENA.h; y += 60) { c.fillStyle = (y / 60) % 2 ? '#d33' : '#eee'; c.fillRect(0, y, 30, 60); c.fillRect(ARENA.w - 30, y, 30, 60); }
    ARENA_OBST.forEach(function (o) {
      if (o.c) {
        c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.arc(o.x + 12, o.y + 16, o.r, 0, 7); c.fill();
        c.fillStyle = '#c9b48a'; c.beginPath(); c.arc(o.x, o.y, o.r, 0, 7); c.fill();
        c.fillStyle = '#6a9a4a'; c.beginPath(); c.arc(o.x, o.y, o.r - 18, 0, 7); c.fill();
        palm(c, o.x, o.y);
      } else {
        c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(o.x + 8, o.y + 10, o.w, o.h);
        c.fillStyle = '#b8b2a6'; c.fillRect(o.x, o.y, o.w, o.h);
        c.fillStyle = 'rgba(0,0,0,.15)'; c.fillRect(o.x, o.y + o.h - 10, o.w, 10);
      }
    });
    c.font = '800 60px ' + FONT; c.textAlign = 'center'; c.fillStyle = 'rgba(40,30,20,.35)';
    c.fillText('ساحة التصادم', ARENA.w / 2, 140);
    return b;
  }

  // ------------------------------------------------------------ الحالة
  var G = { mode: 'lobby', game: 'race', t: 0, countT: 0, endT: 0, shake: 0, camX: 1600, camY: 1000, zoom: 0.5, results: [] };
  var joined = {}, inArcade = false;
  var slots = {};        // p -> {name, model, ready, input}
  var cars = [], rockets = [], mines = [], oils = [], pickups = [], parts = [], floats = [];
  var pickT = 0;

  function slot(p) {
    if (!slots[p]) slots[p] = { name: 'لاعب ' + p, model: (p + 1) % MODELS.length, ready: false, input: newInput() };
    return slots[p];
  }
  function newInput() { return { l: 0, r: 0, u: 0, d: 0, gas: 0, brake: 0, nitro: 0, fire: 0, ax: null, pressA: false, pressY: false, pressL: false, pressR: false, pressStart: false }; }
  function syncJoined() {
    for (var p = 1; p <= 4; p++) {
      if (joined[p]) { slot(p).name = joined[p].name || ('لاعب ' + p); }
      else if (slots[p]) {
        delete slots[p];
        for (var i = 0; i < cars.length; i++) if (cars[i].p === p) { cars[i].p = 0; cars[i].bot = true; cars[i].name = 'بوت'; }
      }
    }
  }
  function slotList() { var a = []; for (var p = 1; p <= 4; p++) if (slots[p]) a.push(+p); return a; }

  // ------------------------------------------------------------ الإدخال
  function onInput(p, code, down) {
    if (!slots[p]) { if (!inArcade && p === 1) { joined[1] = { name: 'لاعب 1' }; syncJoined(); } else return; }
    var inp = slots[p].input, v = down ? 1 : 0;
    if (code === 'ArrowLeft') { if (down && !inp.l) inp.pressL = true; inp.l = v; }
    if (code === 'ArrowRight') { if (down && !inp.r) inp.pressR = true; inp.r = v; }
    if (code === 'ArrowUp') inp.u = v;
    if (code === 'ArrowDown') inp.d = v;
    if (code === 'KeyW' || code === 'Space') { if (down && !inp.gas) inp.pressA = true; inp.gas = v; }
    if (code === 'KeyS') inp.brake = v;
    if (code === 'ShiftLeft' || code === 'ShiftRight') inp.nitro = v;
    if (code === 'KeyF') { if (down && !inp.fire) inp.pressY = true; inp.fire = v; }
    if (code === 'Enter' && down) inp.pressStart = true;
    ac();
  }
  addEventListener('message', function (e) {
    var d = e.data || {};
    if (d.ibraPlayers) { inArcade = true; joined = d.ibraPlayers; syncJoined(); }
    if (d.ibraPad) { inArcade = true; onInput(d.ibraPad.p, d.ibraPad.code, d.ibraPad.down); }
    if (d.ibraAxis && slots[d.ibraAxis.p]) slots[d.ibraAxis.p].input.ax = d.ibraAxis.x;
  });
  var KC = { 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 13: 'Enter', 32: 'Space' };
  addEventListener('keydown', function (e) {
    if (/^Arrow|Space/.test(e.code)) e.preventDefault();
    if (e.repeat) return;
    onInput(1, e.code || KC[e.keyCode], true);
  });
  addEventListener('keyup', function (e) { onInput(1, e.code || KC[e.keyCode], false); });
  function vibrate(p, ms) { if (inArcade && p) try { parent.postMessage({ ibraVibrate: { p: p, ms: ms } }, '*'); } catch (e) { } }

  function burst(x, y, color, n, sp, life) {
    for (var i = 0; i < n && parts.length < 260; i++) {
      var a = Math.random() * 7, s = rnd(40, sp || 300);
      parts.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.3, life || 0.8), c: color, r: rnd(5, 12) });
    }
  }
  function floatText(x, y, t, c) { floats.push({ x: x, y: y, t: t, c: c || '#fff', life: 1.4 }); }
  var HIT_LINES = ['شوف الطريق!', 'يمعود!', 'وين رايح؟', 'دبّرني!', 'هاي سياقة؟', 'خلي بالك!', 'عمي هدّي!', 'لا تدفر!'];
  function say(car, t) { car.say = t; car.sayT = 1.8; }

  // ------------------------------------------------------------ بداية اللعب
  function startMatch() {
    syncJoined();
    cars = []; rockets = []; mines = []; oils = []; pickups = []; parts = []; floats = [];
    var ps = slotList(), list = [];
    ps.forEach(function (p) { list.push({ p: p, name: slots[p].name, model: slots[p].model, color: PCOL[p] }); });
    var used = {}; list.forEach(function (c) { used[c.model] = 1; });
    var bi = 0;
    while (list.length < 4) {
      var mdl = Math.floor(Math.random() * MODELS.length);
      list.push({ p: 0, name: 'بوت ' + MODELS[mdl].name, model: mdl, color: BOTCOL[bi++ % BOTCOL.length], bot: true });
    }
    list.forEach(function (d, i) {
      var m = MODELS[d.model];
      var car = { p: d.p, bot: !!d.bot, name: d.name, model: d.model, color: d.color, x: 0, y: 0, a: 0, vx: 0, vy: 0, steer: 0,
        hp: m.hp, maxHp: m.hp, nitro: 100, nitroT: 0, lap: 0, seg: 0, half: false, prog: 0, finished: false, finishT: 0, place: 0,
        dead: false, weapon: null, spinT: 0, say: '', sayT: 0, brakeLight: false, skill: rnd(0.86, 0.97), hitCD: 0, kills: 0, aiT: 0, aiTarget: null };
      if (G.game === 'race') {
        var gi = TN - 2 - Math.floor(i / 2) * 3, s0 = TRACK[gi], s1 = TRACK[gi + 1];
        var ang = Math.atan2(s1.y - s0.y, s1.x - s0.x), side = (i % 2 ? 1 : -1) * 50;
        car.x = s0.x - Math.sin(ang) * side; car.y = s0.y + Math.cos(ang) * side; car.a = ang;
        car.seg = gi; car.lap = -1; car.half = true;   // يعبر خط البداية ويصير بالدورة 1
      } else {
        var spots = [[300, 260, 0.6], [2300, 260, 2.5], [300, 1340, -0.6], [2300, 1340, -2.5]];
        car.x = spots[i][0]; car.y = spots[i][1]; car.a = spots[i][2];
      }
      cars.push(car);
    });
    G.mode = 'count'; G.countT = 3.99; G.t = 0; G.endT = 0; G.lastBeep = 4; G.finishedAt = 0;
    G.zoom = 0.45; centerCam(true);
    pickT = 3;
  }

  // ------------------------------------------------------------ الفيزياء
  function controlFor(car, dt) {
    if (car.bot) return aiControl(car, dt);
    var s = slots[car.p]; if (!s) return { steer: 0, gas: 0, brake: 0, nitro: 0, fire: 0 };
    var inp = s.input;
    var st = inp.ax != null && Math.abs(inp.ax) > 0.04 ? inp.ax : (inp.r - inp.l);
    var fire = inp.pressY; inp.pressY = false;
    return { steer: st, gas: inp.gas || inp.u, brake: inp.brake || inp.d, nitro: inp.nitro, fire: fire };
  }
  function aiControl(car, dt) {
    var m = MODELS[car.model];
    var speed = Math.sqrt(car.vx * car.vx + car.vy * car.vy);
    var tx, ty, out = { steer: 0, gas: 1, brake: 0, nitro: 0, fire: 0 };
    if (G.game === 'race') {
      var look = 4 + Math.floor(speed / 160);
      var tp = TRACK[(car.seg + look) % TN];
      tx = tp.x; ty = tp.y;
      var da = angDiff(Math.atan2(ty - car.y, tx - car.x), car.a);
      out.steer = clamp(da * 2.4, -1, 1);
      if (Math.abs(da) > 0.75 && speed > m.max * 0.55) { out.gas = 0; out.brake = 1; }
      // بوت سابق اللاعبين هواي؟ يخفف شوية
      var bestP = -1e9; cars.forEach(function (c) { if (!c.bot) bestP = Math.max(bestP, c.lap * TN + c.seg); });
      if (bestP > -1e9 && car.lap * TN + car.seg > bestP + TN * 0.35) out.gas = 0.6;
      if (car.nitro >= 100 && Math.abs(da) < 0.15 && Math.random() < dt * 0.5) out.nitro = 1;
      // إذا علگ نرجع لورا
      car.stuckT = speed < 40 ? (car.stuckT || 0) + dt : 0;
      if (car.stuckT > 1.2) { out.gas = 0; out.brake = 1; out.steer = -out.steer; if (car.stuckT > 2.4) car.stuckT = 0; }
    } else {
      // ريوس شوية وبعدين يرجع يدعم (حتى ما يعلگ بالزاوية)
      if (car.reverseT > 0) { car.reverseT -= dt; return { steer: car.revSteer, gas: 0, brake: 1, nitro: 0, fire: 0 }; }
      car.slowT = speed < 70 ? (car.slowT || 0) + dt : 0;
      if (car.slowT > 0.7) { car.slowT = 0; car.reverseT = rnd(0.7, 1.1); car.revSteer = Math.random() < 0.5 ? -1 : 1; car.aiT = 0; return { steer: car.revSteer, gas: 0, brake: 1, nitro: 0, fire: 0 }; }
      car.aiT -= dt;
      if (car.aiT <= 0 || !car.aiTarget || car.aiTarget.dead) {
        car.aiT = rnd(1.5, 3);
        var best = null, bd = 1e9;
        cars.forEach(function (o) { if (o === car || o.dead) return; var d = Math.hypot(o.x - car.x, o.y - car.y) * (o.bot ? 1.3 : 1); if (d < bd) { bd = d; best = o; } });
        car.aiTarget = best;
        if (car.hp < car.maxHp * 0.4) pickups.forEach(function (k) { if (k.kind === 'fix' && Math.hypot(k.x - car.x, k.y - car.y) < 900) car.aiTarget = k; });
        if (!car.weapon) pickups.forEach(function (k) { if (k.kind !== 'fix' && Math.hypot(k.x - car.x, k.y - car.y) < 500) car.aiTarget = k; });
      }
      var tg = car.aiTarget;
      if (!tg) return out;
      tx = tg.x; ty = tg.y;
      var da2 = angDiff(Math.atan2(ty - car.y, tx - car.x), car.a);
      out.steer = clamp(da2 * 2.2, -1, 1);
      var dist = Math.hypot(tx - car.x, ty - car.y);
      if (Math.abs(da2) > 1.6 && dist < 400) { out.gas = 0; out.brake = 1; out.steer = -out.steer; }
      if (car.weapon && tg.model != null) {
        if (car.weapon === 'rocket' && Math.abs(da2) < 0.18 && dist < 1000) out.fire = 1;
        if ((car.weapon === 'mine' || car.weapon === 'oil') && Math.random() < dt * 0.6) out.fire = 1;
      }
      if (car.nitro >= 100 && Math.abs(da2) < 0.2 && dist > 300 && Math.random() < dt) out.nitro = 1;
    }
    return out;
  }

  function physics(car, ctl, dt) {
    var m = MODELS[car.model];
    var fx = Math.cos(car.a), fy = Math.sin(car.a), rx = -fy, ry = fx;
    var vf = car.vx * fx + car.vy * fy, vr = car.vx * rx + car.vy * ry;
    var off = false;
    if (G.game === 'race') {
      var n = nearestOnTrack(car.x, car.y, car.seg);
      off = n.d > RACE.half;
      var prevSeg = car.seg;
      car.seg = n.i; car.prog = n.i + n.t;
      if (car.seg > TN * 0.4 && car.seg < TN * 0.6) car.half = true;
      if (prevSeg > TN - 15 && car.seg < 15 && car.half && !car.finished) {
        car.lap++; car.half = false;
        if (car.lap >= RACE.laps) finishCar(car);
        else if (!car.bot && car.lap > 0) { floatText(car.x, car.y - 70, 'الدورة ' + (car.lap + 1) + '/' + RACE.laps, car.color); sfx.lap(); vibrate(car.p, 60); }
      }
      if (prevSeg < 15 && car.seg > TN - 15 && car.lap > -1) { car.lap--; car.half = true; }
    }
    // نيترو
    if (car.nitroT > 0) car.nitroT -= dt;
    else if (ctl.nitro && car.nitro >= 100) { car.nitroT = 1.4; car.nitro = 0; if (!car.bot) { sfx.nitro(); vibrate(car.p, 100); } }
    if (car.nitroT <= 0) car.nitro = Math.min(100, car.nitro + dt * (G.game === 'race' ? 9 : 12));
    var maxS = m.max * (car.bot ? car.skill : 1) * (car.nitroT > 0 ? 1.45 : 1) * (off ? 0.5 : 1) * (car.hp < car.maxHp * 0.3 ? 0.85 : 1);
    if (ctl.gas && !ctl.brake) vf += (car.nitroT > 0 ? m.acc * 1.8 : m.acc) * dt * Math.max(0, 1 - vf / maxS);
    if (ctl.brake) {
      if (vf > 30) vf -= 1300 * dt;
      else vf = Math.max(-maxS * 0.38, vf - m.acc * 0.6 * dt);
    }
    if (car.nitroT > 0 && !ctl.brake) vf += m.acc * 0.6 * dt;
    if (!ctl.gas && !ctl.brake) vf *= Math.pow(0.4, dt);
    if (vf > maxS) vf += (maxS - vf) * Math.min(1, dt * 3);
    var grip = car.spinT > 0 ? 0.5 : m.grip;
    vr *= Math.exp(-grip * dt);
    car.steer += (clamp(ctl.steer, -1, 1) - car.steer) * Math.min(1, dt * 12);
    var turnF = clamp(vf / 160, -1, 1);
    car.a += car.steer * m.turn * dt * turnF;
    if (car.spinT > 0) { car.spinT -= dt; car.a += dt * 7; }
    car.vx = fx * vf + rx * vr; car.vy = fy * vf + ry * vr;
    car.x += car.vx * dt; car.y += car.vy * dt;
    car.brakeLight = !!ctl.brake;
    // دخان الإطارات بالانجراف
    if (Math.abs(vr) > 160 && Math.random() < 0.6) parts.push({ x: car.x - fx * m.L * 0.4, y: car.y - fy * m.L * 0.4, vx: 0, vy: 0, life: 0.5, c: 'rgba(230,230,230,.5)', r: 10 });
    if (off && Math.abs(vf) > 120 && Math.random() < 0.4) parts.push({ x: car.x, y: car.y, vx: rnd(-40, 40), vy: rnd(-40, 40), life: 0.5, c: 'rgba(190,160,110,.6)', r: 12 });
    if (car.hp < car.maxHp * 0.35 && Math.random() < 0.3) parts.push({ x: car.x, y: car.y, vx: rnd(-20, 20), vy: rnd(-60, -20), life: 0.9, c: 'rgba(60,60,60,.5)', r: 14 });
    walls(car);
  }

  function walls(car) {
    var m = MODELS[car.model], r = m.L * 0.42;
    var W = G.game === 'race' ? RACE.w : ARENA.w, H = G.game === 'race' ? RACE.h : ARENA.h, pad = G.game === 'race' ? r : 30 + r;
    var hit = 0;
    if (car.x < pad) { car.x = pad; hit = Math.abs(car.vx); car.vx = Math.abs(car.vx) * 0.3; }
    if (car.x > W - pad) { car.x = W - pad; hit = Math.abs(car.vx); car.vx = -Math.abs(car.vx) * 0.3; }
    if (car.y < pad) { car.y = pad; hit = Math.abs(car.vy); car.vy = Math.abs(car.vy) * 0.3; }
    if (car.y > H - pad) { car.y = H - pad; hit = Math.abs(car.vy); car.vy = -Math.abs(car.vy) * 0.3; }
    if (G.game === 'crash') {
      ARENA_OBST.forEach(function (o) {
        var cx, cy, rr;
        if (o.c) { cx = o.x; cy = o.y; rr = o.r + r; var dx = car.x - cx, dy = car.y - cy, d = Math.hypot(dx, dy); if (d < rr) { var nx = dx / d, ny = dy / d; car.x = cx + nx * rr; car.y = cy + ny * rr; var vn = car.vx * nx + car.vy * ny; if (vn < 0) { hit = Math.max(hit, -vn); car.vx -= 1.4 * vn * nx; car.vy -= 1.4 * vn * ny; } } }
        else {
          cx = clamp(car.x, o.x, o.x + o.w); cy = clamp(car.y, o.y, o.y + o.h);
          var ddx = car.x - cx, ddy = car.y - cy, dd = Math.hypot(ddx, ddy);
          if (dd < r && dd > 0) { var mx = ddx / dd, my = ddy / dd; car.x = cx + mx * r; car.y = cy + my * r; var vn2 = car.vx * mx + car.vy * my; if (vn2 < 0) { hit = Math.max(hit, -vn2); car.vx -= 1.4 * vn2 * mx; car.vy -= 1.4 * vn2 * my; } }
        }
      });
    }
    if (hit > 180) {
      sfx.crash(hit); burst(car.x, car.y, '#ffd27a', 6, 200, 0.4); vibrate(car.p, 80);
      if (G.game === 'crash' && hit > 260) damage(car, hit * 0.012, null);
    }
  }

  function carCollisions() {
    for (var i = 0; i < cars.length; i++) for (var j = i + 1; j < cars.length; j++) {
      var a = cars[i], b = cars[j];
      if (a.dead || b.dead) continue;
      var ma = MODELS[a.model], mb = MODELS[b.model];
      var ra = ma.L * 0.42, rb = mb.L * 0.42, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), rr = ra + rb;
      if (d >= rr || d === 0) continue;
      var nx = dx / d, ny = dy / d, ov = rr - d, tm = ma.mass + mb.mass;
      a.x -= nx * ov * mb.mass / tm; a.y -= ny * ov * mb.mass / tm;
      b.x += nx * ov * ma.mass / tm; b.y += ny * ov * ma.mass / tm;
      var rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rv >= 0) continue;
      var jimp = -(1 + 0.4) * rv / (1 / ma.mass + 1 / mb.mass);
      a.vx -= jimp * nx / ma.mass; a.vy -= jimp * ny / ma.mass;
      b.vx += jimp * nx / mb.mass; b.vy += jimp * ny / mb.mass;
      var hit = -rv;
      if (hit > 120) {
        sfx.crash(hit); burst(a.x + nx * ra, a.y + ny * ra, '#ffd27a', 8, 240, 0.4);
        vibrate(a.p, 90); vibrate(b.p, 90); G.shake = Math.min(14, hit / 60);
        if (hit > 260 && Math.random() < 0.5) { var who = Math.random() < 0.5 ? a : b; if (who.sayT <= 0) say(who, pick(HIT_LINES)); }
        if (G.game === 'crash') {
          // اللي ضارب بمقدمته ياخذ ضرر أقل
          var aHead = Math.cos(a.a) * nx + Math.sin(a.a) * ny, bHead = -(Math.cos(b.a) * nx + Math.sin(b.a) * ny);
          damage(a, hit * 0.04 * (mb.mass / ma.mass) * (aHead > 0.6 ? 0.45 : 1), b);
          damage(b, hit * 0.04 * (ma.mass / mb.mass) * (bHead > 0.6 ? 0.45 : 1), a);
        }
      }
    }
  }

  function damage(car, dmg, by) {
    if (car.dead || G.mode !== 'play') return;
    car.hp -= dmg;
    if (car.hp <= 0) {
      car.hp = 0; car.dead = true; car.vx *= 0.2; car.vy *= 0.2;
      sfx.boom(); burst(car.x, car.y, '#ff8a2a', 30, 420, 1); burst(car.x, car.y, '#555', 20, 200, 1.2);
      G.shake = 18; vibrate(car.p, 500);
      if (by && by !== car) { by.kills++; floatText(by.x, by.y - 80, 'دمّرته!', by.color); }
      floatText(car.x, car.y - 60, car.name + ' انتهى', '#ff8a8a');
    }
  }

  function finishCar(car) {
    car.finished = true;
    var place = cars.filter(function (c) { return c.finished; }).length;
    car.place = place; car.finishT = G.playT;
    if (!G.finishedAt) G.finishedAt = G.t;
    floatText(car.x, car.y - 80, place === 1 ? 'المركز الأول! 🏆' : 'المركز ' + place, car.color);
    if (!car.bot) { vibrate(car.p, 300); if (place === 1) sfx.win(); else sfx.lap(); }
  }

  // ------------------------------------------------------------ أسلحة التصادم
  var PICK_KINDS = [['rocket', 'صاروخ'], ['mine', 'لغم'], ['oil', 'زيت'], ['fix', 'تصليح'], ['rocket', 'صاروخ']];
  function spawnPickup() {
    if (pickups.length >= 5) return;
    var k = pick(PICK_KINDS), x, y, tries = 0;
    do { x = rnd(200, ARENA.w - 200); y = rnd(200, ARENA.h - 200); tries++; }
    while (tries < 20 && (Math.hypot(x - 1300, y - 800) < 220 || ARENA_OBST.some(function (o) { return !o.c && x > o.x - 60 && x < o.x + o.w + 60 && y > o.y - 60 && y < o.y + o.h + 60; })));
    pickups.push({ x: x, y: y, kind: k[0], label: k[1], t: 0 });
  }
  function useWeapon(car) {
    var w = car.weapon; if (!w) return;
    car.weapon = null;
    var fx = Math.cos(car.a), fy = Math.sin(car.a), L = MODELS[car.model].L;
    if (w === 'rocket') { rockets.push({ x: car.x + fx * L * 0.7, y: car.y + fy * L * 0.7, vx: fx * 1500 + car.vx * 0.5, vy: fy * 1500 + car.vy * 0.5, a: car.a, life: 1.6, owner: car }); sfx.rocket(); }
    if (w === 'mine') { mines.push({ x: car.x - fx * L * 0.8, y: car.y - fy * L * 0.8, arm: 0.8, owner: car }); sfx.beep(); }
    if (w === 'oil') { oils.push({ x: car.x - fx * L, y: car.y - fy * L, r: 80, life: 12 }); sfx.beep(); }
  }
  function updateWeapons(dt) {
    for (var i = rockets.length - 1; i >= 0; i--) {
      var r = rockets[i]; r.x += r.vx * dt; r.y += r.vy * dt; r.life -= dt;
      if (Math.random() < 0.8) parts.push({ x: r.x, y: r.y, vx: rnd(-20, 20), vy: rnd(-20, 20), life: 0.4, c: 'rgba(200,200,200,.6)', r: 9 });
      var boom = r.life <= 0 || r.x < 30 || r.x > ARENA.w - 30 || r.y < 30 || r.y > ARENA.h - 30 || Math.hypot(r.x - 1300, r.y - 800) < 120;
      ARENA_OBST.forEach(function (o) { if (!o.c && r.x > o.x && r.x < o.x + o.w && r.y > o.y && r.y < o.y + o.h) boom = true; });
      cars.forEach(function (c) { if (c !== r.owner && !c.dead && Math.hypot(c.x - r.x, c.y - r.y) < MODELS[c.model].L * 0.5) boom = true; });
      if (boom) { explode(r.x, r.y, 34, r.owner); rockets.splice(i, 1); }
    }
    for (i = mines.length - 1; i >= 0; i--) {
      var mn = mines[i]; mn.arm -= dt;
      if (mn.arm > 0) continue;
      var trig = cars.some(function (c) { return !c.dead && Math.hypot(c.x - mn.x, c.y - mn.y) < 50; });
      if (trig) { explode(mn.x, mn.y, 38, mn.owner); mines.splice(i, 1); }
    }
    for (i = oils.length - 1; i >= 0; i--) {
      var o = oils[i]; o.life -= dt;
      cars.forEach(function (c) { if (!c.dead && c.spinT <= 0 && Math.hypot(c.x - o.x, c.y - o.y) < o.r && Math.hypot(c.vx, c.vy) > 150) { c.spinT = 0.9; if (c.sayT <= 0) say(c, 'زيييت!'); vibrate(c.p, 200); } });
      if (o.life <= 0) oils.splice(i, 1);
    }
    for (i = pickups.length - 1; i >= 0; i--) {
      var k = pickups[i]; k.t += dt;
      for (var j = 0; j < cars.length; j++) {
        var c = cars[j];
        if (c.dead || Math.hypot(c.x - k.x, c.y - k.y) > 60) continue;
        if (k.kind === 'fix') { if (c.hp >= c.maxHp) continue; c.hp = Math.min(c.maxHp, c.hp + 45); floatText(c.x, c.y - 70, 'تصليح +45', '#5be37d'); }
        else { if (c.weapon) continue; c.weapon = k.kind; floatText(c.x, c.y - 70, k.label + '!', GOLD); }
        if (!c.bot) { sfx.pick(); vibrate(c.p, 50); }
        pickups.splice(i, 1); break;
      }
    }
  }
  function explode(x, y, dmg, owner) {
    sfx.boom(); burst(x, y, '#ff8a2a', 22, 380, 0.8); burst(x, y, '#ffd27a', 10, 200, 0.5); G.shake = 12;
    cars.forEach(function (c) {
      if (c.dead) return;
      var d = Math.hypot(c.x - x, c.y - y);
      if (d < 150) {
        var f = 1 - d / 150; damage(c, dmg * (0.5 + f * 0.5), owner);
        var nx = (c.x - x) / (d || 1), ny = (c.y - y) / (d || 1);
        c.vx += nx * 500 * f / MODELS[c.model].mass; c.vy += ny * 500 * f / MODELS[c.model].mass;
        c.spinT = Math.max(c.spinT, 0.4 * f);
        vibrate(c.p, 250);
      }
    });
  }

  // ------------------------------------------------------------ التحديث
  function update(dt) {
    G.t += dt;
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 30);
    syncJoined();
    var ps = slotList();

    if (G.mode === 'lobby') {
      ps.forEach(function (p) {
        var s = slots[p], inp = s.input;
        if (!s.ready) {
          if (inp.pressL) s.model = (s.model + MODELS.length - 1) % MODELS.length;
          if (inp.pressR) s.model = (s.model + 1) % MODELS.length;
          if (inp.pressL || inp.pressR) sfx.beep();
        }
        if (inp.pressY && p === ps[0]) { G.game = G.game === 'race' ? 'crash' : 'race'; sfx.beep(); }
        if (inp.pressA || inp.pressStart) { s.ready = !s.ready; sfx.pick(); }
        clearPress(inp);
      });
      if (ps.length && ps.every(function (p) { return slots[p].ready; })) { ps.forEach(function (p) { slots[p].ready = false; }); startMatch(); }
      updateFx(dt);
      return;
    }
    if (G.mode === 'results') {
      ps.forEach(function (p) { var inp = slots[p].input; if ((inp.pressA || inp.pressStart) && G.t - G.endT > 1.5) { G.mode = 'lobby'; } clearPress(inp); });
      updateFx(dt);
      centerCam(false, dt);
      return;
    }
    if (G.mode === 'count') {
      G.countT -= dt;
      var sec = Math.ceil(G.countT);
      if (sec < G.lastBeep && sec > 0) { G.lastBeep = sec; sfx.beep(); }
      if (G.countT <= 0) { G.mode = 'play'; G.playT = 0; sfx.go(); }
      ps.forEach(function (p) { clearPress(slots[p].input); });
      centerCam(false, dt);
      updateFx(dt);
      return;
    }

    // play
    G.playT += dt;
    cars.forEach(function (car) {
      if (car.sayT > 0) car.sayT -= dt;
      if (car.dead) { car.vx *= Math.pow(0.1, dt); car.vy *= Math.pow(0.1, dt); car.x += car.vx * dt; car.y += car.vy * dt; if (Math.random() < 0.5) parts.push({ x: car.x, y: car.y, vx: rnd(-20, 20), vy: rnd(-70, -30), life: 1, c: 'rgba(40,40,40,.55)', r: 16 }); return; }
      var ctl = car.finished ? { steer: 0, gas: 0, brake: 1, nitro: 0, fire: 0 } : controlFor(car, dt);
      if (G.game === 'crash' && ctl.fire) useWeapon(car);
      physics(car, ctl, dt);
    });
    ps.forEach(function (p) { clearPress(slots[p].input); });
    carCollisions();
    if (G.game === 'crash') {
      pickT -= dt; if (pickT <= 0) { spawnPickup(); pickT = rnd(2.5, 4.5); }
      updateWeapons(dt);
      var alive = cars.filter(function (c) { return !c.dead; });
      var humansAlive = alive.filter(function (c) { return !c.bot; });
      if (alive.length <= 1 || (ps.length && !humansAlive.length && G.playT > 2)) endMatch();
    } else {
      // ترتيب المراكز
      var order = cars.slice().sort(function (a, b) {
        if (a.finished && b.finished) return a.place - b.place;
        if (a.finished) return -1; if (b.finished) return 1;
        return (b.lap * TN + b.prog) - (a.lap * TN + a.prog);
      });
      order.forEach(function (c, i) { c.pos = i + 1; });
      var humans = cars.filter(function (c) { return !c.bot; });
      if ((humans.length && humans.every(function (c) { return c.finished; })) || (G.finishedAt && G.t - G.finishedAt > 25)) endMatch();
    }
    updateFx(dt);
    centerCam(false, dt);
  }
  function clearPress(inp) { inp.pressA = inp.pressY = inp.pressL = inp.pressR = inp.pressStart = false; }

  function endMatch() {
    G.mode = 'results'; G.endT = G.t;
    if (G.game === 'race') {
      G.results = cars.slice().sort(function (a, b) {
        if (a.finished && b.finished) return a.place - b.place; if (a.finished) return -1; if (b.finished) return 1;
        return (b.lap * TN + b.prog) - (a.lap * TN + a.prog);
      });
    } else {
      G.results = cars.slice().sort(function (a, b) { return (b.dead ? 0 : 1) - (a.dead ? 0 : 1) || b.kills - a.kills || b.hp - a.hp; });
    }
    var w = G.results[0];
    if (w && !w.bot) sfx.win(); else sfx.boom();
  }
  function updateFx(dt) {
    for (var i = parts.length - 1; i >= 0; i--) { var p = parts[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; p.life -= dt; if (p.life <= 0) parts.splice(i, 1); }
    for (i = floats.length - 1; i >= 0; i--) { var f = floats[i]; f.y -= 50 * dt; f.life -= dt; if (f.life <= 0) floats.splice(i, 1); }
  }

  // ------------------------------------------------------------ الكاميرا: تشمل كل السيارات
  function centerCam(snap, dt) {
    var list = cars.filter(function (c) { return !c.dead || G.game === 'race'; });
    if (G.game === 'race') {
      // بالسباق نتبع اللاعبين بس (البوتات ممكن يبعدون)
      var hum = list.filter(function (c) { return !c.bot && !c.finished; });
      if (hum.length) list = hum;
    }
    if (!list.length) list = cars;
    if (!list.length) return;
    var x1 = 1e9, y1 = 1e9, x2 = -1e9, y2 = -1e9;
    list.forEach(function (c) { x1 = Math.min(x1, c.x); y1 = Math.min(y1, c.y); x2 = Math.max(x2, c.x); y2 = Math.max(y2, c.y); });
    var tx = (x1 + x2) / 2, ty = (y1 + y2) / 2;
    var W = G.game === 'race' ? RACE.w : ARENA.w, H = G.game === 'race' ? RACE.h : ARENA.h;
    var z = Math.min(VW / (x2 - x1 + 1000), VH / (y2 - y1 + 700));
    var zmin = Math.min(VW / W, VH / H);
    z = clamp(z, zmin, G.game === 'race' ? 0.85 : 0.75);
    if (snap) { G.camX = tx; G.camY = ty; G.zoom = z; }
    else { var k = Math.min(1, (dt || 0.016) * 5); G.camX += (tx - G.camX) * k; G.camY += (ty - G.camY) * k; G.zoom += (z - G.zoom) * Math.min(1, (dt || 0.016) * (z < G.zoom ? 4 : 1.2)); }
    // ما نطلع برا العالم
    var hw = VW / 2 / G.zoom, hh = VH / 2 / G.zoom;
    G.camX = W > hw * 2 ? clamp(G.camX, hw, W - hw) : W / 2;
    G.camY = H > hh * 2 ? clamp(G.camY, hh, H - hh) : H / 2;
  }

  // ------------------------------------------------------------ الرسم
  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0b0a0d'; ctx.fillRect(0, 0, cv.width, cv.height);
    if (G.mode === 'lobby') { drawLobby(); return; }
    var bg = G.game === 'race' ? (bgRace || (bgRace = makeRaceBg())) : (bgArena || (bgArena = makeArenaBg()));
    var W = G.game === 'race' ? RACE.w : ARENA.w, H = G.game === 'race' ? RACE.h : ARENA.h;
    var z = G.zoom * scale, sh = G.shake ? rnd(-G.shake, G.shake) : 0;
    ctx.setTransform(z, 0, 0, z, cv.width / 2 - (G.camX + sh) * z, cv.height / 2 - (G.camY + sh) * z);
    ctx.drawImage(bg, 0, 0, W, H);
    oils.forEach(function (o) { ctx.fillStyle = 'rgba(15,12,8,.75)'; ctx.beginPath(); ctx.ellipse(o.x, o.y, o.r, o.r * 0.7, 0.4, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(120,80,200,.18)'; ctx.beginPath(); ctx.ellipse(o.x - 12, o.y - 8, o.r * 0.5, o.r * 0.3, 0.4, 0, 7); ctx.fill(); });
    mines.forEach(function (m) { ctx.fillStyle = '#333'; ctx.beginPath(); ctx.arc(m.x, m.y, 16, 0, 7); ctx.fill(); ctx.fillStyle = m.arm > 0 || Math.floor(G.t * 4) % 2 ? '#f33' : '#600'; ctx.beginPath(); ctx.arc(m.x, m.y, 6, 0, 7); ctx.fill(); });
    pickups.forEach(function (k) {
      var b = Math.sin(G.t * 4 + k.x) * 4;
      ctx.fillStyle = 'rgba(242,195,91,.3)'; ctx.beginPath(); ctx.arc(k.x, k.y, 44 + b, 0, 7); ctx.fill();
      ctx.fillStyle = k.kind === 'fix' ? '#2e9a52' : '#2b2b30'; rrect(ctx, k.x - 28, k.y - 28, 56, 56, 12); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 4; rrect(ctx, k.x - 28, k.y - 28, 56, 56, 12); ctx.stroke();
      text(k.kind === 'fix' ? '🔧' : k.kind === 'rocket' ? '🚀' : k.kind === 'mine' ? '💣' : '🛢', k.x, k.y + 2, 30);
      outlined(k.label, k.x, k.y - 52, 26, GOLD);
    });
    parts.forEach(function (p) { if (p.r >= 9) { ctx.globalAlpha = Math.min(1, p.life * 1.5); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); } });
    ctx.globalAlpha = 1;
    cars.forEach(function (c) {
      if (c.dead) { ctx.globalAlpha = 0.85; drawCar(ctx, { model: c.model, color: '#2a2a2a' }, c.x, c.y, c.a); ctx.globalAlpha = 1; }
      else drawCar(ctx, c, c.x, c.y, c.a);
    });
    rockets.forEach(function (r) { ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.a); ctx.fillStyle = '#ddd'; ctx.fillRect(-16, -5, 32, 10); ctx.fillStyle = '#d33'; ctx.fillRect(12, -5, 8, 10); ctx.fillStyle = 'rgba(255,170,60,.9)'; ctx.fillRect(-28, -4, 12, 8); ctx.restore(); });
    parts.forEach(function (p) { if (p.r < 9) { ctx.globalAlpha = Math.min(1, p.life * 2); ctx.fillStyle = p.c; ctx.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r); } });
    ctx.globalAlpha = 1;
    // أسماء فوك السيارات (حجم ثابت على الشاشة)
    var inv = 1 / G.zoom;
    cars.forEach(function (c) {
      if (c.dead && G.game === 'crash') return;
      var ty = c.y - MODELS[c.model].L * 0.6 - 26 * inv;
      ctx.save(); ctx.translate(c.x, ty); ctx.scale(inv, inv);
      var label = (c.bot ? '' : c.p + ' · ') + c.name + (G.game === 'race' && c.pos ? '  #' + c.pos : '');
      outlined(label, 0, 0, 26, c.bot ? '#cfc6b6' : c.color);
      if (G.game === 'crash') {
        ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(-40, 18, 80, 9);
        ctx.fillStyle = c.hp > c.maxHp * 0.35 ? '#5be37d' : '#ff5f5f'; ctx.fillRect(-40, 18, 80 * c.hp / c.maxHp, 9);
        if (c.weapon) outlined({ rocket: '🚀', mine: '💣', oil: '🛢' }[c.weapon], 56, 0, 24, '#fff');
      }
      if (c.sayT > 0) {
        ctx.font = '700 24px ' + FONT; var w = ctx.measureText(c.say).width + 26;
        ctx.fillStyle = 'rgba(255,255,255,.95)'; rrect(ctx, -w / 2, -66, w, 40, 12); ctx.fill();
        text(c.say, 0, -46, 24, '#1a1a1a');
      }
      ctx.restore();
    });
    floats.forEach(function (f) { ctx.save(); ctx.translate(f.x, f.y); ctx.scale(inv, inv); ctx.globalAlpha = Math.min(1, f.life * 2); outlined(f.t, 0, 0, 34, f.c); ctx.restore(); });
    ctx.globalAlpha = 1;

    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawHud();
    if (G.mode === 'count') {
      var n = Math.ceil(G.countT);
      outlined(n > 0 ? String(n) : 'يلا!', VW / 2, VH / 2 - 40, 220, n > 0 ? GOLD : '#5be37d');
      text(G.game === 'race' ? 'سباق ' + RACE.laps + ' دورات بشوارع بغداد' : 'آخر واحد يبقى يفوز — لكط الأسلحة!', VW / 2, VH / 2 + 110, 40, '#fff');
    }
    if (G.mode === 'results') drawResults();
  }

  function drawHud() {
    var list = cars.filter(function (c) { return !c.bot; });
    list.forEach(function (c, i) {
      var x = 24 + i * 330, y = 20;
      ctx.fillStyle = 'rgba(10,8,12,.75)'; rrect(ctx, x, y, 310, 88, 18); ctx.fill();
      ctx.strokeStyle = c.color; ctx.lineWidth = 3; rrect(ctx, x, y, 310, 88, 18); ctx.stroke();
      ctx.fillStyle = c.color; ctx.beginPath(); ctx.arc(x + 42, y + 44, 26, 0, 7); ctx.fill();
      text(G.game === 'race' ? (c.finished ? '🏁' : '#' + (c.pos || '-')) : (c.dead ? '💥' : c.p), x + 42, y + 46, 24, '#111', 'center', 800);
      text(c.name + ' · ' + MODELS[c.model].name, x + 80, y + 28, 22, '#fff', 'left');
      var sub = G.game === 'race' ? (c.finished ? 'خلص بالمركز ' + c.place : 'الدورة ' + clamp(c.lap + 1, 1, RACE.laps) + '/' + RACE.laps) : (c.dead ? 'انتهى' : 'دمّر ' + c.kills);
      text(sub, x + 80, y + 56, 20, '#cfc6b6', 'left', 600);
      // نيترو
      ctx.fillStyle = 'rgba(255,255,255,.12)'; rrect(ctx, x + 200, y + 50, 96, 12, 6); ctx.fill();
      ctx.fillStyle = c.nitro >= 100 ? '#3ad1f0' : '#3a6a80'; rrect(ctx, x + 200, y + 50, 96 * c.nitro / 100, 12, 6); ctx.fill();
      text(c.nitro >= 100 ? 'نيترو جاهز' : 'نيترو', x + 248, y + 76, 16, c.nitro >= 100 ? '#3ad1f0' : '#8a8478', 'center', 600);
    });
  }

  function drawResults() {
    ctx.fillStyle = 'rgba(5,4,8,.78)'; ctx.fillRect(0, 0, VW, VH);
    var w = G.results[0];
    outlined(G.game === 'race' ? 'نتيجة السباق' : (w && !w.dead ? 'الفايز: ' + w.name : 'تعادل!'), VW / 2, 170, 86, GOLD);
    G.results.forEach(function (c, i) {
      var y = 320 + i * 110;
      ctx.fillStyle = 'rgba(255,255,255,.06)'; rrect(ctx, VW / 2 - 480, y - 44, 960, 88, 22); ctx.fill();
      ctx.strokeStyle = c.bot ? 'rgba(255,255,255,.15)' : c.color; ctx.lineWidth = 3; rrect(ctx, VW / 2 - 480, y - 44, 960, 88, 22); ctx.stroke();
      outlined(String(i + 1), VW / 2 + 430, y, 50, i === 0 ? GOLD : '#fff');
      drawCar(ctx, c, VW / 2 + 320, y, 0, 1);
      text(c.name, VW / 2 + 240, y - 14, 34, c.bot ? '#cfc6b6' : c.color, 'right');
      text(MODELS[c.model].name, VW / 2 + 240, y + 22, 22, '#9d9486', 'right', 600);
      var info = G.game === 'race' ? (c.finished ? (c.finishT.toFixed(1) + ' ثانية') : 'ما خلص') : ('دمّر ' + c.kills + (c.dead ? '' : '  · بقى صاحي'));
      text(info, VW / 2 - 440, y, 30, '#fff', 'left');
    });
    if (G.t - G.endT > 1.5 && Math.floor(G.t * 2) % 2) outlined('دوس A حتى نرجع للقائمة', VW / 2, 830, 44, '#fff');
  }

  function drawLobby() {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    var g = ctx.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, '#1d1622'); g.addColorStop(1, '#0a080c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    // شارع متحرك ورا
    ctx.fillStyle = '#26232a'; ctx.fillRect(0, 300, VW, 360);
    ctx.fillStyle = 'rgba(240,210,90,.5)'; for (var x = -((G.t * 400) % 160); x < VW; x += 160) ctx.fillRect(x, 476, 80, 8);
    outlined('IBRA CARS', VW / 2, 110, 110, GOLD);
    text('سيارات جماعي — لحد 4 لاعبين، والبوتات يكملون', VW / 2, 196, 34, '#e8e0d0');
    // المود
    var modes = [['race', 'سباق بغداد'], ['crash', 'ساحة التصادم']];
    modes.forEach(function (m, i) {
      var mx = VW / 2 + (i ? -230 : 230), on = G.game === m[0];
      ctx.fillStyle = on ? 'rgba(242,195,91,.22)' : 'rgba(255,255,255,.05)'; rrect(ctx, mx - 200, 236, 400, 56, 18); ctx.fill();
      ctx.strokeStyle = on ? GOLD : 'rgba(255,255,255,.15)'; ctx.lineWidth = 3; rrect(ctx, mx - 200, 236, 400, 56, 18); ctx.stroke();
      text((on ? '● ' : '') + m[1], mx, 265, 30, on ? GOLD : '#9d9486');
    });
    var ps = slotList();
    for (var p = 1; p <= 4; p++) {
      var cx = VW / 2 + (2.5 - p) * 440, s = slots[p];
      ctx.fillStyle = 'rgba(15,13,18,.85)'; rrect(ctx, cx - 200, 320, 400, 470, 28); ctx.fill();
      ctx.strokeStyle = s ? (s.ready ? '#5be37d' : PCOL[p]) : 'rgba(255,255,255,.12)'; ctx.lineWidth = s && s.ready ? 6 : 4; rrect(ctx, cx - 200, 320, 400, 470, 28); ctx.stroke();
      if (!s) { text(p, cx, 500, 110, 'rgba(255,255,255,.1)'); text('امسح الكود وادخل', cx, 620, 28, 'rgba(255,255,255,.35)'); continue; }
      var m = MODELS[s.model];
      text(p + ' · ' + s.name, cx, 360, 30, PCOL[p]);
      drawCar(ctx, { model: s.model, color: PCOL[p], nitroT: 0 }, cx, 480, -Math.PI / 2 + Math.sin(G.t * 1.5) * 0.25, 2.1);
      text('◀', cx - 160, 480, 44, s.ready ? 'rgba(255,255,255,.1)' : '#fff'); text('▶', cx + 160, 480, 44, s.ready ? 'rgba(255,255,255,.1)' : '#fff');
      text(m.name, cx, 600, 40, '#fff');
      text(m.desc, cx, 640, 22, '#9d9486', 'center', 600);
      var bars = [['سرعة', (m.max - 500) / 200], ['تحكم', (m.turn - 2.2) / 1.4], ['قوة', (m.mass - 0.6) / 1.2]];
      bars.forEach(function (b, i) {
        var by = 684 + i * 30;
        text(b[0], cx - 120, by, 20, '#cfc6b6', 'right', 600);
        ctx.fillStyle = 'rgba(255,255,255,.1)'; rrect(ctx, cx - 105, by - 7, 250, 14, 7); ctx.fill();
        ctx.fillStyle = PCOL[p]; rrect(ctx, cx - 105, by - 7, 250 * clamp(0.15 + b[1] * 0.85, 0.1, 1), 14, 7); ctx.fill();
      });
      if (s.ready) { ctx.fillStyle = '#5be37d'; rrect(ctx, cx - 90, 760, 180, 44, 14); ctx.fill(); text('جاهز ✓', cx, 783, 26, '#0a2a12'); }
    }
    var blink = Math.floor(G.t * 2) % 2;
    if (ps.length) outlined(blink ? 'السكان: اختار السيارة  ·  A: جاهز  ·  Y: تغيير المود (اللاعب ' + ps[0] + ')' : '', VW / 2, 850, 34, '#fff');
    text('بالسياقة: السكان لف  ·  A بانزين  ·  B بريك/ريوس  ·  X نيترو  ·  Y سلاح (بالتصادم)', VW / 2, 905, 28, '#cfc6b6', 'center', 600);
    ctx.fillStyle = 'rgba(255,255,255,.05)'; rrect(ctx, VW / 2 - 520, 950, 1040, 100, 22); ctx.fill();
    text('حول — برمجة وتطوير ابراهيم الخزرجي', VW / 2, 982, 28, GOLD);
    text('ibraprogram.netlify.app  ·  t.me/ibraprogram  ·  TikTok: ibraprogram', VW / 2, 1022, 24, '#cfc6b6', 'center', 600);
  }

  // ------------------------------------------------------------ الحلقة
  var last = 0, acc = 0, DT = 1 / 60;
  function frame(t) {
    var dt = Math.min(0.1, (t - last) / 1000 || 0); last = t;
    acc += dt; var n = 0;
    while (acc >= DT && n < 4) { update(DT); acc -= DT; n++; }
    if (n === 4) acc = 0;
    render();
    requestAnimationFrame(frame);
  }
  try { if (parent !== window) parent.postMessage({ ibraWantPlayers: 1 }, '*'); } catch (e) { }
  fit();
  requestAnimationFrame(frame);
  window.__ibraCars = { G: G, slots: slots, cars: function () { return cars; }, start: startMatch };
})();
