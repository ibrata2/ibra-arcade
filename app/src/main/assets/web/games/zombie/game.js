/* IBRA ZOMBIE — جماعي (نسخة التلفزيون)
 * شارع ببغداد، كاميرا ثابتة، لحد 4 لاعبين كل واحد بموبايله.
 * الأزرار توصل من IBRA ARCADE برسائل {ibraPad:{p,code,down}}، وبالحاسبة: الأسهم + Space + Shift للاعب 1.
 * برمجة وتطوير ابراهيم الخزرجي — ibraprogram.netlify.app
 * مكتوبة بجافاسكربت بسيطة حتى تشتغل على تلفزيونات أندرويد القديمة */
(function () {
  'use strict';

  var W = 1920, H = 1080;
  var cv = document.getElementById('c'), ctx = cv.getContext('2d');
  var scale = 1;
  var PCOL = { 1: '#f5c542', 2: '#3ad1f0', 3: '#ff5fa2', 4: '#5be37d' };
  var GOLD = '#f2c35b';
  var FONT = '"Noto Sans Arabic","Segoe UI",Tahoma,sans-serif';

  // ------------------------------------------------------------ الشاشة
  // دقة داخلية خفيفة (1280×720 كحد أعلى) حتى تمشي على تلفزيون رامه 1GB
  function fit() {
    var vw = innerWidth, vh = innerHeight;
    var s = Math.min(vw / W, vh / H);
    var cw = Math.round(W * s), ch = Math.round(H * s);
    var rw = Math.min(cw, 1280), rh = Math.round(rw * H / W);
    cv.width = rw; cv.height = rh;
    cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
    scale = rw / W;
    bg = null;
  }
  addEventListener('resize', fit);

  // ------------------------------------------------------------ أدوات
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
  function rrect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  function text(t, x, y, size, color, align, weight) {
    ctx.font = (weight || 700) + ' ' + size + 'px ' + FONT;
    ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = color || '#fff'; ctx.fillText(t, x, y);
  }
  function outlined(t, x, y, size, color, align) {
    ctx.font = '800 ' + size + 'px ' + FONT; ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = size / 6; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.lineJoin = 'round'; ctx.strokeText(t, x, y);
    ctx.fillStyle = color || '#fff'; ctx.fillText(t, x, y);
  }

  // ------------------------------------------------------------ الصوت (مولّد، بدون ملفات)
  var AC = null;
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
  var noiseBuf = null;
  function noise(dur, vol, freq) {
    var a = ac(); if (!a) return;
    if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate * 0.5, a.sampleRate); var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    var s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime;
    s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.value = freq || 1800;
    g.gain.setValueAtTime(vol || 0.15, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(a.destination); s.start(t); s.stop(t + dur);
  }
  var sfx = {
    swing: function () { noise(0.12, 0.08, 900); },
    hit: function () { tone(180, 60, 0.12, 'square', 0.09); noise(0.08, 0.1, 600); },
    shot: function () { noise(0.14, 0.2, 2600); tone(400, 80, 0.08, 'sawtooth', 0.05); },
    rifle: function () { noise(0.07, 0.14, 3200); },
    groan: function () { tone(rnd(90, 130), rnd(55, 70), rnd(0.5, 0.8), 'sawtooth', 0.035); },
    die: function () { tone(160, 40, 0.35, 'sawtooth', 0.06); },
    hurt: function () { tone(300, 120, 0.2, 'triangle', 0.1); },
    pick: function () { tone(660, 660, 0.07, 'square', 0.06); setTimeout(function () { tone(990, 990, 0.12, 'square', 0.06); }, 70); },
    wave: function () { tone(220, 440, 0.4, 'triangle', 0.08); setTimeout(function () { tone(330, 660, 0.5, 'triangle', 0.08); }, 250); },
    revive: function () { tone(440, 880, 0.3, 'sine', 0.1); },
    over: function () { tone(330, 110, 1.2, 'triangle', 0.1); }
  };

  // ------------------------------------------------------------ الكلام
  var Z_LINES = ['عمو وين الكهرباء؟', 'انطيني شحن!', 'اكو كباب؟', 'اني بس جاي اسلّم', 'ليش تضربني؟', 'المولدة طفت!',
    'خالو جوعان', 'اريد دولمة', 'وين الراتب؟', 'افتحلي الباب', 'شكد الامبير؟', 'عيني بس عضّة وحدة', 'هلو بالحبايب', 'وين اللبلبي؟'];
  var HURT_LINES = ['آخ!', 'دبّرني!', 'هيّه!', 'يمعود!'];
  var DOWN_LINES = ['ساعدوني يا جماعة!', 'گعدوني!', 'وين راحوا؟'];
  var CHAI_LINES = ['الله على الچاي!', 'استكان يرد الروح', 'هسه صرت زين'];
  var GUN_LINES = { 1: 'لگيت مسدس!', 2: 'كلاشنكوف! تعالوا هسه' };

  // ------------------------------------------------------------ الساحة
  var ARENA = { x: 60, y: 330, w: 1800, h: 600 };
  var OBST = [
    { x: 380, y: 470, w: 230, h: 110, kind: 'car', col: '#c9c4b8' },
    { x: 1270, y: 660, w: 230, h: 110, kind: 'car', col: '#f0c419' },   // تكسي
    { x: 860, y: 790, w: 190, h: 40, kind: 'barrier' },
    { x: 1500, y: 420, w: 60, h: 60, kind: 'gen' }                      // مولدة
  ];
  var PALMS = [{ x: 240, y: 370 }, { x: 1700, y: 880 }, { x: 1040, y: 360 }];
  var SHOPS = [
    { t: 'كباب أبو علي', c: '#b5402f' }, { t: 'موبايلات الكرادة', c: '#2f6fb5' }, { t: 'أفران الصمون', c: '#c98a2b' },
    { t: 'صيدلية', c: '#2a9a62' }, { t: 'مكتبة المتنبي', c: '#6b4caf' }, { t: 'حلويات', c: '#d2557a' }
  ];
  var bg = null;
  function drawBackground() {
    var b = document.createElement('canvas'); b.width = cv.width; b.height = cv.height;
    var c = b.getContext('2d'); c.setTransform(scale, 0, 0, scale, 0, 0);
    var o = ctx; ctx = c;
    // سما الفجر فوق البنايات
    var g = c.createLinearGradient(0, 0, 0, 200); g.addColorStop(0, '#2b1d3a'); g.addColorStop(1, '#a25a3c');
    c.fillStyle = g; c.fillRect(0, 0, W, 200);
    // البنايات فوك
    for (var i = 0; i < 6; i++) {
      var x = i * 320, s = SHOPS[i];
      c.fillStyle = ['#c8b293', '#b89f7f', '#d2bf9f'][i % 3]; c.fillRect(x, 40 + (i % 2) * 20, 320, 260);
      // شبابيك
      c.fillStyle = 'rgba(40,30,20,.55)';
      for (var k = 0; k < 3; k++) c.fillRect(x + 40 + k * 90, 80 + (i % 2) * 20, 50, 50);
      c.fillStyle = 'rgba(255,210,120,.35)'; c.fillRect(x + 130, 80 + (i % 2) * 20, 50, 50);
      // لافتة المحل
      c.fillStyle = s.c; rrect(x + 22, 170, 276, 52, 8); c.fill();
      text(s.t, x + 160, 197, 30, '#fff');
      // باب المحل (شتر)
      c.fillStyle = '#6d6a66'; c.fillRect(x + 60, 230, 200, 70);
      c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 2;
      for (var r = 0; r < 7; r++) { c.beginPath(); c.moveTo(x + 60, 236 + r * 10); c.lineTo(x + 260, 236 + r * 10); c.stroke(); }
      // واير الكهرباء
      c.strokeStyle = 'rgba(20,20,20,.6)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, 60); c.quadraticCurveTo(x + 160, 110, x + 320, 64); c.stroke();
    }
    // الرصيف فوك
    c.fillStyle = '#a49d92'; c.fillRect(0, 300, W, 60);
    c.fillStyle = '#e7dfcf'; for (var j = 0; j < W; j += 80) { c.fillRect(j, 356, 40, 8); }
    // الشارع
    c.fillStyle = '#3a3a3e'; c.fillRect(0, 364, W, 520);
    c.fillStyle = 'rgba(255,255,255,.06)'; for (var n = 0; n < 220; n++) c.fillRect(Math.random() * W, 364 + Math.random() * 520, 3, 3);
    c.fillStyle = '#e9d36a'; for (j = 20; j < W; j += 140) c.fillRect(j, 620, 80, 10);
    // بقع وشقوق
    c.fillStyle = 'rgba(0,0,0,.25)'; [[300, 720, 90], [1150, 470, 70], [1600, 780, 60]].forEach(function (p) { c.beginPath(); c.ellipse(p[0], p[1], p[2], p[2] * 0.45, 0, 0, 7); c.fill(); });
    // الرصيف جوه
    c.fillStyle = '#e7dfcf'; for (j = 0; j < W; j += 80) c.fillRect(j, 884, 40, 8);
    c.fillStyle = '#a49d92'; c.fillRect(0, 892, W, 60);
    // بنايات جوه (سطوح من فوك)
    c.fillStyle = '#8f7c63'; c.fillRect(0, 952, W, 128);
    for (i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#a08b70' : '#957f64'; c.fillRect(i * 240 + 10, 962, 220, 118); c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(i * 240 + 30, 990, 60, 40); }
    // علم عراقي على عمود
    c.fillStyle = '#555'; c.fillRect(1820, 120, 6, 200);
    c.fillStyle = '#ce1126'; c.fillRect(1826, 122, 70, 16); c.fillStyle = '#fff'; c.fillRect(1826, 138, 70, 16); c.fillStyle = '#000'; c.fillRect(1826, 154, 70, 16);
    c.fillStyle = '#007a3d'; c.font = '700 11px ' + FONT; c.textAlign = 'center'; c.fillText('الله أكبر', 1861, 147);
    ctx = o;
    bg = b;
  }

  function drawObstacle(o) {
    if (o.kind === 'car') {
      ctx.fillStyle = 'rgba(0,0,0,.35)'; rrect(o.x + 6, o.y + 14, o.w, o.h, 22); ctx.fill();
      ctx.fillStyle = o.col; rrect(o.x, o.y, o.w, o.h, 22); ctx.fill();
      ctx.fillStyle = 'rgba(30,40,55,.85)'; rrect(o.x + 50, o.y + 12, o.w - 100, o.h - 24, 14); ctx.fill();
      ctx.fillStyle = o.col; ctx.fillRect(o.x + 90, o.y + 12, o.w - 180, o.h - 24);
      ctx.fillStyle = '#ffe9a6'; ctx.fillRect(o.x + o.w - 10, o.y + 14, 8, 18); ctx.fillRect(o.x + o.w - 10, o.y + o.h - 32, 8, 18);
      if (o.col === '#f0c419') { ctx.fillStyle = '#111'; ctx.fillRect(o.x + 100, o.y + o.h / 2 - 12, 30, 24); text('تكسي', o.x + 115, o.y - 12, 22, '#ffe066'); }
    } else if (o.kind === 'barrier') {
      for (var i = 0; i < 4; i++) { ctx.fillStyle = i % 2 ? '#fff' : '#d33'; ctx.fillRect(o.x + i * o.w / 4, o.y, o.w / 4, o.h); }
      ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 3; ctx.strokeRect(o.x, o.y, o.w, o.h);
    } else if (o.kind === 'gen') {
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(o.x + 5, o.y + 10, o.w, o.h);
      ctx.fillStyle = '#3d6b3f'; rrect(o.x, o.y, o.w, o.h, 8); ctx.fill();
      ctx.fillStyle = '#222'; ctx.fillRect(o.x + 10, o.y + 10, 40, 10);
      text('مولدة', o.x + 30, o.y - 14, 20, '#cfe8c0');
    }
  }
  function drawPalm(p) {
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(p.x + 20, p.y + 26, 60, 18, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#7a5530'; ctx.beginPath(); ctx.arc(p.x, p.y, 16, 0, 7); ctx.fill();
    ctx.fillStyle = '#3f7a2e';
    for (var i = 0; i < 7; i++) {
      var a = i / 7 * Math.PI * 2 + 0.3;
      ctx.beginPath(); ctx.ellipse(p.x + Math.cos(a) * 46, p.y - 40 + Math.sin(a) * 30, 52, 14, a, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#5c9a3c'; ctx.beginPath(); ctx.arc(p.x, p.y - 40, 18, 0, 7); ctx.fill();
  }

  // ------------------------------------------------------------ الحالة
  var G = { mode: 'title', wave: 0, toSpawn: 0, spawnT: 0, breakT: 0, t: 0, shake: 0, best: 0, bannerT: 0, banner: '' };
  var players = {};      // p -> player
  var joined = {};       // p -> {name,color} من الأركيد
  var inArcade = false;
  var zombies = [], bullets = [], pickups = [], parts = [], floats = [];
  try { G.best = +localStorage.getItem('ibraZombieBest') || 0; } catch (e) { }

  function makePlayer(p, info) {
    var spots = { 1: [860, 620], 2: [1060, 620], 3: [860, 720], 4: [1060, 720] };
    return {
      p: p, name: (info && info.name) || ('لاعب ' + p), color: PCOL[p] || '#fff',
      x: spots[p][0], y: spots[p][1], face: 0, hp: 100, down: false, reviveT: 0, gone: false,
      weapon: 0, ammo: 0, atkCD: 0, swingT: 0, dashCD: 0, dashT: 0, kills: 0, inv: 0, walk: 0,
      say: '', sayT: 0, input: { l: 0, r: 0, u: 0, d: 0, a: 0, b: 0, start: 0 }
    };
  }
  function syncPlayers() {
    // كل لاعب متصل بالأركيد عنده شخصية، واللي طلع تختفي
    for (var p = 1; p <= 4; p++) {
      if (joined[p] && !players[p]) {
        players[p] = makePlayer(p, joined[p]);
        if (G.mode === 'play') { players[p].inv = 2; say(players[p], 'وصلت يا جماعة!'); }
      } else if (joined[p] && players[p]) players[p].name = joined[p].name || players[p].name;
      else if (!joined[p] && players[p]) delete players[p];
    }
  }
  function plist() { var a = []; for (var p in players) a.push(players[p]); return a; }
  function alive() { return plist().filter(function (pl) { return !pl.down; }); }

  // ------------------------------------------------------------ الإدخال
  var DIR = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd', KeyA: 'l', KeyD: 'r', KeyW: 'u', KeyS: 'd' };
  function onInput(p, code, down) {
    var pl = players[p];
    if (!pl) { if (!inArcade && p === 1) { joined[1] = { name: 'لاعب 1' }; syncPlayers(); pl = players[1]; } else return; }
    var v = down ? 1 : 0;
    if (DIR[code]) pl.input[DIR[code]] = v;
    if (code === 'Space' || code === 'KeyZ' || code === 'KeyJ') { if (down && !pl.input.a) pl.pressA = true; pl.input.a = v; }
    if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyX' || code === 'KeyK') { if (down && !pl.input.b) pl.pressB = true; pl.input.b = v; }
    if (code === 'Enter' && down) pl.pressStart = true;
    ac();
  }
  addEventListener('message', function (e) {
    var d = e.data || {};
    if (d.ibraPlayers) { inArcade = true; joined = d.ibraPlayers; syncPlayers(); }
    if (d.ibraPad) { inArcade = true; onInput(d.ibraPad.p, d.ibraPad.code, d.ibraPad.down); }
  });
  // بالحاسبة أو بريموت التلفزيون: لاعب 1
  addEventListener('keydown', function (e) {
    if (/^Arrow|Space/.test(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (inArcade && e.isTrusted === false) return;
    onInput(1, e.code || ({ 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 13: 'Enter', 32: 'Space' })[e.keyCode], true);
  });
  addEventListener('keyup', function (e) {
    if (inArcade && e.isTrusted === false) return;
    onInput(1, e.code || ({ 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 13: 'Enter', 32: 'Space' })[e.keyCode], false);
  });
  function vibrate(p, ms) { if (inArcade) try { parent.postMessage({ ibraVibrate: { p: p, ms: ms } }, '*'); } catch (e) { } }

  function say(who, t, dur) { who.say = t; who.sayT = dur || 2.2; }
  function floatText(x, y, t, c) { floats.push({ x: x, y: y, t: t, c: c || '#fff', life: 1.1 }); }
  function burst(x, y, color, n, sp) {
    for (var i = 0; i < n && parts.length < 220; i++) {
      var a = Math.random() * 7, s = rnd(60, sp || 260);
      parts.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, life: rnd(0.3, 0.7), c: color, r: rnd(3, 7) });
    }
  }

  // ------------------------------------------------------------ الحركة والتصادم
  function collide(e, r) {
    e.x = clamp(e.x, ARENA.x + r, ARENA.x + ARENA.w - r);
    e.y = clamp(e.y, ARENA.y + r, ARENA.y + ARENA.h - r);
    for (var i = 0; i < OBST.length; i++) {
      var o = OBST[i];
      var cx = clamp(e.x, o.x, o.x + o.w), cy = clamp(e.y, o.y, o.y + o.h);
      var dx = e.x - cx, dy = e.y - cy, d2 = dx * dx + dy * dy;
      if (d2 < r * r) {
        if (d2 === 0) { // جوه الجسم: نطلعه لأقرب جهة
          var l = e.x - o.x, rr = o.x + o.w - e.x, t = e.y - o.y, b = o.y + o.h - e.y, m = Math.min(l, rr, t, b);
          if (m === l) e.x = o.x - r; else if (m === rr) e.x = o.x + o.w + r; else if (m === t) e.y = o.y - r; else e.y = o.y + o.h + r;
        } else { var d = Math.sqrt(d2); e.x = cx + dx / d * r; e.y = cy + dy / d * r; }
      }
    }
    for (i = 0; i < PALMS.length; i++) {
      var p = PALMS[i], ddx = e.x - p.x, ddy = e.y - p.y, dd = Math.sqrt(ddx * ddx + ddy * ddy), rr2 = r + 16;
      if (dd < rr2 && dd > 0) { e.x = p.x + ddx / dd * rr2; e.y = p.y + ddy / dd * rr2; }
    }
  }

  // ------------------------------------------------------------ الأسلحة
  var WEAPONS = [
    { name: 'بوري', cd: 0.42, dmg: 36, melee: true },
    { name: 'مسدس', cd: 0.28, dmg: 32, speed: 1300, ammo: 36, snd: 'shot' },
    { name: 'كلاشنكوف', cd: 0.1, dmg: 24, speed: 1600, ammo: 120, snd: 'rifle' }
  ];
  function attack(pl) {
    var w = WEAPONS[pl.weapon];
    pl.atkCD = w.cd;
    if (w.melee) {
      pl.swingT = 0.2; sfx.swing();
      var hitAny = false;
      zombies.forEach(function (z) {
        if (z.dead) return;
        var dx = z.x - pl.x, dy = z.y - pl.y, d = Math.sqrt(dx * dx + dy * dy);
        if (d > 105) return;
        var da = Math.atan2(dy, dx) - pl.face; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
        if (Math.abs(da) > 1.0 && d > 40) return;
        damage(z, w.dmg, pl, Math.cos(pl.face) * 260, Math.sin(pl.face) * 260);
        hitAny = true;
      });
      if (hitAny) { sfx.hit(); vibrate(pl.p, 30); }
      return;
    }
    // تصويب مساعد: أقرب زومبي بنفس الاتجاه تقريباً
    var aim = pl.face, best = 1e9;
    zombies.forEach(function (z) {
      if (z.dead) return;
      var dx = z.x - pl.x, dy = z.y - pl.y, d = Math.sqrt(dx * dx + dy * dy);
      var a = Math.atan2(dy, dx), da = a - pl.face; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      if (Math.abs(da) < 0.6 && d < 900 && d < best) { best = d; aim = a; }
    });
    aim += rnd(-0.05, 0.05) * (pl.weapon === 2 ? 1.6 : 1);
    bullets.push({ x: pl.x + Math.cos(aim) * 34, y: pl.y - 18 + Math.sin(aim) * 34, vx: Math.cos(aim) * w.speed, vy: Math.sin(aim) * w.speed, life: 0.8, dmg: w.dmg, p: pl.p });
    sfx[w.snd]();
    pl.ammo--;
    if (pl.ammo <= 0) { pl.weapon = 0; say(pl, 'خلص الفشگ!'); floatText(pl.x, pl.y - 90, 'رجعنا للبوري', '#ffb86b'); }
  }
  function damage(z, dmg, pl, kx, ky) {
    z.hp -= dmg; z.hitT = 0.15; z.kx += kx || 0; z.ky += ky || 0;
    burst(z.x, z.y - 20, '#6bbf3a', 5, 180);
    if (z.hp <= 0 && !z.dead) {
      z.dead = true; z.deadT = 0.6;
      if (pl) { pl.kills++; vibrate(pl.p, 50); }
      G.killsTotal++;
      sfx.die(); burst(z.x, z.y - 20, '#4d8f2a', 14, 300);
      floatText(z.x, z.y - 70, '+1', pl ? pl.color : '#fff');
      // يطيح شي أحياناً
      var r = Math.random();
      if (r < 0.06) dropPickup(z.x, z.y, 'chai');
      else if (r < 0.085) dropPickup(z.x, z.y, 'ammo');
      else if (r < 0.095) dropPickup(z.x, z.y, G.wave >= 4 ? 'rifle' : 'pistol');
    }
  }
  function dropPickup(x, y, kind) {
    var p = { x: x, y: y, kind: kind, t: 18 };
    collide(p, 20);
    pickups.push(p);
  }

  // ------------------------------------------------------------ الزومبي
  function spawnZombie() {
    var types = ['walker'];
    if (G.wave >= 3) types.push('fat');
    if (G.wave >= 4) types.push('runner', 'walker');
    var type = pick(types);
    var side = Math.random(), x, y;
    if (side < 0.38) { x = ARENA.x + 10; y = rnd(420, 860); }
    else if (side < 0.76) { x = ARENA.x + ARENA.w - 10; y = rnd(420, 860); }
    else { x = pick([220, 540, 860, 1180, 1500, 1820]) - 60; y = ARENA.y + 10; } // من أبواب المحلات
    var hpMul = 1 + (G.wave - 1) * 0.08;
    var z = {
      x: x, y: y, type: type, kx: 0, ky: 0, hitT: 0, atkCD: rnd(0.3, 0.8), wob: Math.random() * 7, dead: false, deadT: 0,
      hp: (type === 'fat' ? 190 : type === 'runner' ? 45 : 70) * hpMul,
      speed: type === 'fat' ? rnd(26, 34) : type === 'runner' ? rnd(110, 135) : rnd(36, 58) + G.wave * 1.5,
      r: type === 'fat' ? 34 : 24, skin: pick(['#8fae6a', '#9bb57a', '#7fa060', '#a3b98a']),
      shirt: pick(['#6d5a8a', '#8a5a4a', '#4a6a8a', '#7a7a5a', '#9a4a4a', '#3c5c4c']), say: '', sayT: 0, tgt: null
    };
    z.max = z.hp;
    if (Math.random() < 0.35) say(z, pick(Z_LINES), 2.6);
    zombies.push(z);
  }

  // ------------------------------------------------------------ الموجات
  function startGame() {
    syncPlayers();
    if (!plist().length) { joined[1] = { name: 'لاعب 1' }; syncPlayers(); }
    plist().forEach(function (pl) { var n = makePlayer(pl.p, pl); n.input = pl.input; players[pl.p] = n; });  // نحتفظ بالأزرار المدعوسة
    zombies = []; bullets = []; pickups = []; parts = []; floats = [];
    G.mode = 'play'; G.wave = 0; G.killsTotal = 0; G.t = 0;
    nextWave();
  }
  function nextWave() {
    G.wave++;
    var np = Math.max(1, plist().length);
    G.toSpawn = Math.round((5 + G.wave * 4) * (1 + 0.45 * (np - 1)));
    G.spawnT = 1.5; G.breakT = 0;
    G.banner = 'الموجة ' + G.wave; G.bannerT = 2.4;
    sfx.wave();
    // صندوق هدية ويه كل موجة
    if (G.wave > 1) {
      dropPickup(rnd(700, 1200), rnd(450, 800), 'chai');
      dropPickup(rnd(300, 1600), rnd(450, 820), G.wave >= 4 && Math.random() < 0.5 ? 'rifle' : 'pistol');
    }
    // اللي واگعين يگعدون بداية كل موجة بنص صحة
    plist().forEach(function (pl) { if (pl.down) { pl.down = false; pl.hp = 50; pl.inv = 2; say(pl, 'رجعت!'); } });
  }

  // ------------------------------------------------------------ التحديث
  function update(dt) {
    G.t += dt;
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 30);
    if (G.bannerT > 0) G.bannerT -= dt;

    var list = plist();
    if (G.mode !== 'play') {
      var ready = G.mode === 'title' || G.t - (G.overAt || 0) > 1.5;
      list.forEach(function (pl) {
        if (ready && (pl.pressA || pl.pressStart)) startGame();
        pl.pressA = pl.pressB = pl.pressStart = false;
      });
      updateFx(dt);
      return;
    }

    // اللاعبين
    list.forEach(function (pl) {
      var inp = pl.input;
      if (pl.sayT > 0) pl.sayT -= dt;
      if (pl.inv > 0) pl.inv -= dt;
      if (pl.down) { pl.pressA = pl.pressB = false; return; }
      var mx = inp.r - inp.l, my = inp.d - inp.u, ml = Math.sqrt(mx * mx + my * my);
      var sp = 300;
      if (pl.dashCD > 0) pl.dashCD -= dt;
      if (pl.pressB && pl.dashCD <= 0) { pl.dashT = 0.18; pl.dashCD = 0.9; burst(pl.x, pl.y + 10, 'rgba(200,190,170,.8)', 6, 120); }
      if (pl.dashT > 0) { pl.dashT -= dt; sp = 900; }
      if (ml > 0) {
        mx /= ml; my /= ml;
        pl.face = Math.atan2(my, mx);
        pl.x += mx * sp * dt; pl.y += my * sp * dt; pl.walk += dt * 12;
      } else if (pl.dashT > 0) { pl.x += Math.cos(pl.face) * sp * dt; pl.y += Math.sin(pl.face) * sp * dt; }
      collide(pl, 26);
      if (pl.atkCD > 0) pl.atkCD -= dt;
      if (pl.swingT > 0) pl.swingT -= dt;
      if ((inp.a || pl.pressA) && pl.atkCD <= 0) attack(pl);
      pl.pressA = pl.pressB = pl.pressStart = false;

      // يگعّد صاحبه
      list.forEach(function (o) {
        if (!o.down || o === pl) return;
        if (dist(o, pl) < 80) {
          o.reviveT += dt;
          if (o.reviveT >= 2) { o.down = false; o.hp = 50; o.inv = 1.5; o.reviveT = 0; sfx.revive(); say(o, 'تسلم يا ' + pl.name + '!'); vibrate(o.p, 120); }
        }
      });
      // يلكط الأغراض
      for (var i = pickups.length - 1; i >= 0; i--) {
        var k = pickups[i];
        if (dist(k, pl) > 48) continue;
        if (k.kind === 'chai') { if (pl.hp >= 100) continue; pl.hp = Math.min(100, pl.hp + 45); say(pl, pick(CHAI_LINES)); }
        else if (k.kind === 'ammo') { if (pl.weapon === 0) { pl.weapon = 1; pl.ammo = WEAPONS[1].ammo; } else pl.ammo = WEAPONS[pl.weapon].ammo; say(pl, 'فشگ!'); }
        else { var wi = k.kind === 'rifle' ? 2 : 1; if (pl.weapon > wi) { pl.ammo = WEAPONS[pl.weapon].ammo; } else { pl.weapon = wi; pl.ammo = WEAPONS[wi].ammo; say(pl, GUN_LINES[wi]); } }
        sfx.pick(); vibrate(pl.p, 40); pickups.splice(i, 1);
      }
    });
    list.forEach(function (o) { if (o.down && !list.some(function (pl) { return !pl.down && pl !== o && dist(o, pl) < 80; })) o.reviveT = Math.max(0, o.reviveT - dt); });

    // الرصاص
    for (var b = bullets.length - 1; b >= 0; b--) {
      var bl = bullets[b];
      bl.x += bl.vx * dt; bl.y += bl.vy * dt; bl.life -= dt;
      var hit = false;
      for (var zi = 0; zi < zombies.length && !hit; zi++) {
        var z = zombies[zi];
        if (z.dead) continue;
        if (Math.abs(z.x - bl.x) < z.r + 6 && Math.abs(z.y - 20 - bl.y) < z.r + 22) {
          damage(z, bl.dmg, players[bl.p], bl.vx * 0.12, bl.vy * 0.12); hit = true; sfx.hit();
        }
      }
      var inObst = OBST.some(function (o) { return bl.x > o.x && bl.x < o.x + o.w && bl.y > o.y && bl.y < o.y + o.h; });
      if (hit || inObst || bl.life <= 0 || bl.x < 0 || bl.x > W || bl.y < 250 || bl.y > 980) {
        if (inObst) burst(bl.x, bl.y, '#ffd27a', 4, 120);
        bullets.splice(b, 1);
      }
    }

    // الزومبي
    var liveP = alive();
    if (G.toSpawn > 0) {
      G.spawnT -= dt;
      var maxAlive = 18 + plist().length * 6;
      if (G.spawnT <= 0 && zombies.length < maxAlive) {
        spawnZombie(); G.toSpawn--;
        G.spawnT = Math.max(0.35, 1.6 - G.wave * 0.1) * rnd(0.6, 1.3);
        if (Math.random() < 0.3) sfx.groan();
      }
    }
    for (var i = zombies.length - 1; i >= 0; i--) {
      var z2 = zombies[i];
      if (z2.sayT > 0) z2.sayT -= dt;
      if (z2.dead) { z2.deadT -= dt; if (z2.deadT <= 0) zombies.splice(i, 1); continue; }
      if (z2.hitT > 0) z2.hitT -= dt;
      z2.wob += dt * (z2.type === 'runner' ? 12 : 5);
      // أقرب لاعب واگف
      var tgt = null, td = 1e9;
      liveP.forEach(function (pl) { var d = dist(pl, z2); if (d < td) { td = d; tgt = pl; } });
      var vx = 0, vy = 0;
      if (tgt) {
        var dx = tgt.x - z2.x, dy = tgt.y - z2.y, dl = Math.sqrt(dx * dx + dy * dy) || 1;
        // مشية متمايلة مضحكة
        var sway = Math.sin(z2.wob * 0.8) * 0.5;
        vx = (dx / dl + -dy / dl * sway) * z2.speed; vy = (dy / dl + dx / dl * sway) * z2.speed;
        if (td < z2.r + 30) {
          vx *= 0.2; vy *= 0.2;
          z2.atkCD -= dt;
          if (z2.atkCD <= 0 && tgt.inv <= 0) {
            z2.atkCD = z2.type === 'fat' ? 1.1 : 0.8;
            var dmg = z2.type === 'fat' ? 22 : z2.type === 'runner' ? 9 : 12;
            tgt.hp -= dmg; tgt.inv = 0.35; G.shake = 6; sfx.hurt(); vibrate(tgt.p, 90);
            burst(tgt.x, tgt.y - 20, '#c0392b', 6, 160);
            if (Math.random() < 0.4) say(tgt, pick(HURT_LINES), 1);
            if (tgt.hp <= 0) { tgt.hp = 0; tgt.down = true; tgt.reviveT = 0; tgt.input.a = 0; say(tgt, pick(DOWN_LINES), 3); vibrate(tgt.p, 400); }
          }
        }
      }
      // يبتعدون شوية عن بعض
      for (var j = 0; j < zombies.length; j++) {
        var o = zombies[j]; if (o === z2 || o.dead) continue;
        var ox = z2.x - o.x, oy = z2.y - o.y, od = ox * ox + oy * oy, rr = z2.r + o.r;
        if (od < rr * rr && od > 0.01) { od = Math.sqrt(od); vx += ox / od * 60; vy += oy / od * 60; }
      }
      z2.x += (vx + z2.kx) * dt; z2.y += (vy + z2.ky) * dt;
      z2.kx *= Math.pow(0.02, dt); z2.ky *= Math.pow(0.02, dt);
      collide(z2, z2.r);
      if (Math.random() < dt * 0.04 && z2.sayT <= 0) say(z2, pick(Z_LINES), 2.4);
    }

    // الأغراض تختفي
    for (i = pickups.length - 1; i >= 0; i--) { pickups[i].t -= dt; if (pickups[i].t <= 0) pickups.splice(i, 1); }

    // نهاية الموجة
    if (G.toSpawn <= 0 && !zombies.some(function (z) { return !z.dead; })) {
      if (G.breakT <= 0) { G.breakT = 4; G.banner = 'خلصت الموجة ' + G.wave + '! استراحة چاي'; G.bannerT = 3; }
      else { G.breakT -= dt; if (G.breakT <= 0.01) nextWave(); }
    }

    // كلهم واگعين
    if (list.length && !alive().length) {
      G.mode = 'over'; sfx.over();
      G.record = G.killsTotal > 0 && G.wave > G.best;
      if (G.record) { G.best = G.wave; try { localStorage.setItem('ibraZombieBest', G.best); } catch (e) { } }
      G.overAt = G.t;
    }
    updateFx(dt);
  }
  function updateFx(dt) {
    for (var i = parts.length - 1; i >= 0; i--) { var p = parts[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 600 * dt; p.life -= dt; if (p.life <= 0) parts.splice(i, 1); }
    for (i = floats.length - 1; i >= 0; i--) { var f = floats[i]; f.y -= 60 * dt; f.life -= dt; if (f.life <= 0) floats.splice(i, 1); }
  }

  // ------------------------------------------------------------ الرسم
  function drawShadow(x, y, r) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, y + 4, r * 1.1, r * 0.42, 0, 0, 7); ctx.fill(); }
  function bubble(t, x, y, col) {
    ctx.font = '700 26px ' + FONT;
    var w = ctx.measureText(t).width + 30;
    ctx.fillStyle = 'rgba(255,255,255,.95)'; rrect(x - w / 2, y - 24, w, 44, 14); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 8, y + 20); ctx.lineTo(x + 6, y + 20); ctx.lineTo(x - 4, y + 34); ctx.fill();
    if (col) { ctx.strokeStyle = col; ctx.lineWidth = 3; rrect(x - w / 2, y - 24, w, 44, 14); ctx.stroke(); }
    text(t, x, y - 1, 26, '#1a1a1a');
  }

  function drawPlayer(pl) {
    var x = pl.x, y = pl.y;
    drawShadow(x, y, 26);
    if (pl.down) {
      // ممدود على الگاع
      ctx.save(); ctx.translate(x, y - 8); ctx.rotate(Math.PI / 2);
      ctx.fillStyle = pl.color; rrect(-16, -26, 32, 44, 12); ctx.fill();
      ctx.fillStyle = '#e0b48a'; ctx.beginPath(); ctx.arc(0, -36, 14, 0, 7); ctx.fill();
      ctx.restore();
      // دائرة الإنعاش
      ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(x, y - 10, 56, 0, 7); ctx.stroke();
      if (pl.reviveT > 0) { ctx.strokeStyle = pl.color; ctx.beginPath(); ctx.arc(x, y - 10, 56, -Math.PI / 2, -Math.PI / 2 + pl.reviveT / 2 * Math.PI * 2); ctx.stroke(); }
      outlined('وگع! تعال يمّه', x, y - 92, 24, '#ff8a8a');
    } else {
      var bob = Math.sin(pl.walk) * 3, blink = pl.inv > 0 && Math.floor(G.t * 20) % 2;
      if (blink) ctx.globalAlpha = 0.5;
      // رجلين
      ctx.fillStyle = '#2b2f3a';
      ctx.fillRect(x - 12, y - 18 + Math.sin(pl.walk) * 5, 9, 20); ctx.fillRect(x + 3, y - 18 - Math.sin(pl.walk) * 5, 9, 20);
      // جسم
      ctx.fillStyle = pl.color; rrect(x - 19, y - 58 + bob, 38, 44, 13); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x - 19, y - 24 + bob, 38, 8);
      // راس
      ctx.fillStyle = '#e0b48a'; ctx.beginPath(); ctx.arc(x, y - 72 + bob, 17, 0, 7); ctx.fill();
      ctx.fillStyle = '#2a1d14'; ctx.beginPath(); ctx.arc(x, y - 78 + bob, 17, Math.PI, 0); ctx.fill();
      // عيون باتجاه الحركة
      var fx = Math.cos(pl.face) * 6, fy = Math.sin(pl.face) * 3;
      ctx.fillStyle = '#111'; ctx.fillRect(x - 7 + fx, y - 72 + bob + fy, 4, 5); ctx.fillRect(x + 3 + fx, y - 72 + bob + fy, 4, 5);
      // السلاح
      var w = WEAPONS[pl.weapon];
      ctx.save(); ctx.translate(x, y - 38 + bob);
      var ang = pl.face;
      if (w.melee && pl.swingT > 0) ang += (pl.swingT / 0.2 - 0.5) * 2.2;
      ctx.rotate(ang);
      if (w.melee) { ctx.fillStyle = '#9aa0a8'; ctx.fillRect(14, -4, 58, 8); ctx.fillStyle = '#6a7078'; ctx.fillRect(66, -6, 8, 12); }
      else if (pl.weapon === 1) { ctx.fillStyle = '#222'; ctx.fillRect(16, -5, 30, 10); ctx.fillRect(16, 0, 9, 14); }
      else { ctx.fillStyle = '#5b3a1e'; ctx.fillRect(8, -5, 22, 10); ctx.fillStyle = '#222'; ctx.fillRect(26, -4, 50, 8); ctx.fillRect(40, 2, 8, 14); }
      ctx.restore();
      if (w.melee && pl.swingT > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,' + (pl.swingT * 3) + ')'; ctx.lineWidth = 8;
        ctx.beginPath(); ctx.arc(x, y - 38, 88, pl.face - 0.9, pl.face + 0.9); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // صحة
      ctx.fillStyle = 'rgba(0,0,0,.6)'; rrect(x - 34, y - 112, 68, 10, 5); ctx.fill();
      ctx.fillStyle = pl.hp > 40 ? '#5be37d' : '#ff5f5f'; rrect(x - 34, y - 112, 68 * pl.hp / 100, 10, 5); ctx.fill();
    }
    // الاسم
    outlined(pl.p + ' · ' + pl.name, x, y - 128, 24, pl.color);
    if (pl.sayT > 0) bubble(pl.say, x, y - 175, pl.color);
  }

  function drawZombie(z) {
    var x = z.x, y = z.y, s = z.r / 24;
    var a = z.dead ? Math.max(0, z.deadT / 0.6) : 1;
    ctx.globalAlpha = a;
    drawShadow(x, y, z.r);
    var tilt = Math.sin(z.wob) * 0.18;
    ctx.save(); ctx.translate(x, y);
    if (z.dead) ctx.rotate((1 - a) * 1.4);
    ctx.rotate(tilt);
    var hit = z.hitT > 0;
    // رجلين
    ctx.fillStyle = '#3b3a35';
    ctx.fillRect(-11 * s, -18 * s + Math.sin(z.wob) * 4, 9 * s, 20 * s); ctx.fillRect(3 * s, -18 * s - Math.sin(z.wob) * 4, 9 * s, 20 * s);
    // جسم
    ctx.fillStyle = hit ? '#fff' : z.shirt; rrect(-20 * s, -58 * s, 40 * s, 44 * s, 12 * s); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(-8 * s, -50 * s, 10 * s, 14 * s);
    // ايدين ممدودة لگدام
    ctx.fillStyle = hit ? '#fff' : z.skin;
    var reach = Math.sin(z.wob * 1.3) * 6;
    ctx.fillRect(-26 * s, -50 * s + reach, 12 * s, 34 * s); ctx.fillRect(14 * s, -50 * s - reach, 12 * s, 34 * s);
    // راس مايل
    ctx.beginPath(); ctx.arc(2 * s, -72 * s, 17 * s, 0, 7); ctx.fill();
    ctx.fillStyle = '#c62828'; ctx.beginPath(); ctx.arc(-4 * s, -74 * s, 3.5 * s, 0, 7); ctx.arc(8 * s, -73 * s, 3.5 * s, 0, 7); ctx.fill();
    ctx.fillStyle = '#2b2b2b'; ctx.fillRect(-4 * s, -63 * s, 12 * s, 3 * s);
    if (z.type === 'fat') { ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.beginPath(); ctx.arc(0, -36 * s, 16 * s, 0, 7); ctx.fill(); }
    if (z.type === 'runner') { ctx.fillStyle = '#d33'; ctx.fillRect(-14 * s, -92 * s, 28 * s, 6 * s); }
    ctx.restore();
    ctx.globalAlpha = 1;
    if (!z.dead && z.hp < z.max) {
      ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(x - 26, y - 104 * s, 52, 7);
      ctx.fillStyle = '#9be36b'; ctx.fillRect(x - 26, y - 104 * s, 52 * z.hp / z.max, 7);
    }
    if (!z.dead && z.sayT > 0) bubble(z.say, x, y - 130 * s, '#6bbf3a');
  }

  function drawPickup(k) {
    var bob = Math.sin(G.t * 4 + k.x) * 5, blink = k.t < 4 && Math.floor(G.t * 8) % 2;
    if (blink) return;
    drawShadow(k.x, k.y, 20);
    ctx.save(); ctx.translate(k.x, k.y - 26 + bob);
    ctx.fillStyle = 'rgba(242,195,91,.25)'; ctx.beginPath(); ctx.arc(0, 0, 32, 0, 7); ctx.fill();
    if (k.kind === 'chai') {
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.moveTo(-12, -18); ctx.lineTo(12, -18); ctx.lineTo(8, 14); ctx.lineTo(-8, 14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b5401f'; ctx.beginPath(); ctx.moveTo(-10, -10); ctx.lineTo(10, -10); ctx.lineTo(7, 12); ctx.lineTo(-7, 12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ddd'; ctx.beginPath(); ctx.ellipse(0, 16, 18, 5, 0, 0, 7); ctx.fill();
    } else if (k.kind === 'ammo') {
      ctx.fillStyle = '#5a6b3a'; ctx.fillRect(-18, -12, 36, 26); ctx.fillStyle = '#e8c050'; ctx.fillRect(-12, -8, 4, 12); ctx.fillRect(-4, -8, 4, 12); ctx.fillRect(4, -8, 4, 12);
    } else if (k.kind === 'pistol') {
      ctx.fillStyle = '#222'; ctx.fillRect(-16, -8, 32, 10); ctx.fillRect(-14, 0, 10, 16);
    } else {
      ctx.fillStyle = '#5b3a1e'; ctx.fillRect(-28, -5, 18, 10); ctx.fillStyle = '#222'; ctx.fillRect(-12, -4, 40, 8); ctx.fillRect(0, 2, 7, 14);
    }
    ctx.restore();
    var label = { chai: 'چاي', ammo: 'فشگ', pistol: 'مسدس', rifle: 'كلاشنكوف' }[k.kind];
    outlined(label, k.x, k.y - 70 + bob, 22, GOLD);
  }

  function drawHud() {
    // فوك: الموجة والقتلى
    ctx.fillStyle = 'rgba(10,8,12,.7)'; rrect(W / 2 - 220, 14, 440, 66, 22); ctx.fill();
    ctx.strokeStyle = 'rgba(242,195,91,.5)'; ctx.lineWidth = 2; rrect(W / 2 - 220, 14, 440, 66, 22); ctx.stroke();
    text('الموجة ' + G.wave + '   ·   زومبي باقي ' + (G.toSpawn + zombies.filter(function (z) { return !z.dead; }).length), W / 2, 48, 30, GOLD);
    // اللاعبين
    var list = plist(), x0 = 30;
    list.forEach(function (pl, i) {
      var x = x0 + i * 300;
      ctx.fillStyle = 'rgba(10,8,12,.7)'; rrect(x, 100, 280, 74, 18); ctx.fill();
      ctx.strokeStyle = pl.color; ctx.lineWidth = 3; rrect(x, 100, 280, 74, 18); ctx.stroke();
      ctx.fillStyle = pl.color; ctx.beginPath(); ctx.arc(x + 40, 137, 22, 0, 7); ctx.fill();
      text(pl.p, x + 40, 138, 26, '#111', 'center', 800);
      text(pl.name, x + 72, 122, 24, '#fff', 'left');
      var w = WEAPONS[pl.weapon];
      text(w.name + (w.melee ? '' : ' ' + pl.ammo) + '  ·  ☠ ' + pl.kills, x + 72, 154, 22, pl.down ? '#ff8a8a' : '#cfc6b6', 'left', 600);
    });
  }

  function drawTitle() {
    ctx.fillStyle = 'rgba(5,4,8,.72)'; ctx.fillRect(0, 0, W, H);
    outlined('IBRA ZOMBIE', W / 2, 190, 130, GOLD);
    outlined('زومبي جماعي — بغداد', W / 2, 300, 56, '#9be36b');
    text('كل واحد يمسح الكود بموبايله ويدخل — لحد 4 لاعبين سوا', W / 2, 380, 32, '#e8e0d0');
    var list = plist();
    for (var p = 1; p <= 4; p++) {
      var x = W / 2 + (p - 2.5) * 330, pl = players[p];
      ctx.fillStyle = 'rgba(255,255,255,.05)'; rrect(x - 145, 440, 290, 230, 26); ctx.fill();
      ctx.strokeStyle = pl ? PCOL[p] : 'rgba(255,255,255,.15)'; ctx.lineWidth = 4; rrect(x - 145, 440, 290, 230, 26); ctx.stroke();
      if (pl) {
        var save = { x: pl.x, y: pl.y, sayT: pl.sayT, down: pl.down };
        pl.x = x; pl.y = 620; pl.sayT = 0; pl.down = false; pl.walk = G.t * 3;
        drawPlayer(pl);
        pl.x = save.x; pl.y = save.y; pl.sayT = save.sayT; pl.down = save.down;
      } else { text(p, x, 540, 80, 'rgba(255,255,255,.15)'); text('ينتظر…', x, 625, 28, 'rgba(255,255,255,.35)'); }
    }
    var blink = Math.floor(G.t * 2) % 2;
    if (list.length) outlined(blink ? 'دوس A حتى نبدي' : '', W / 2, 760, 50, '#fff');
    text('الجويستك: مشي  ·  A: ضرب (اضغط مطوّل)  ·  B: ركضة  ·  وگع صاحبك؟ وگف يمّه حتى يگعد', W / 2, 840, 28, '#cfc6b6', 'center', 600);
    if (G.best) text('أحسن نتيجة: الموجة ' + G.best, W / 2, 890, 28, GOLD);
    // حول
    ctx.fillStyle = 'rgba(255,255,255,.05)'; rrect(W / 2 - 520, 935, 1040, 110, 22); ctx.fill();
    text('حول — برمجة وتطوير ابراهيم الخزرجي', W / 2, 970, 28, GOLD);
    text('ibraprogram.netlify.app  ·  t.me/ibraprogram  ·  TikTok: ibraprogram', W / 2, 1012, 24, '#cfc6b6', 'center', 600);
  }

  function drawOver() {
    ctx.fillStyle = 'rgba(5,4,8,.75)'; ctx.fillRect(0, 0, W, H);
    outlined('أكلونا!', W / 2, 260, 120, '#ff5f5f');
    text('صمدتوا لحد الموجة ' + G.wave + '  ·  قتلتوا ' + G.killsTotal + ' زومبي', W / 2, 380, 40, '#fff');
    var list = plist().slice().sort(function (a, b) { return b.kills - a.kills; });
    list.forEach(function (pl, i) {
      var y = 480 + i * 80;
      ctx.fillStyle = 'rgba(255,255,255,.06)'; rrect(W / 2 - 360, y - 32, 720, 64, 18); ctx.fill();
      ctx.strokeStyle = pl.color; ctx.lineWidth = 3; rrect(W / 2 - 360, y - 32, 720, 64, 18); ctx.stroke();
      text((i === 0 ? '👑 ' : '') + pl.name, W / 2 + 320, y, 32, pl.color, 'right');
      text(pl.kills + ' زومبي', W / 2 - 320, y, 32, '#fff', 'left');
    });
    if (G.record) outlined('رقم قياسي جديد!', W / 2, 860, 44, GOLD);
    if (Math.floor(G.t * 2) % 2) outlined('دوس A حتى نعيد', W / 2, 950, 48, '#fff');
  }

  function render() {
    if (!bg) drawBackground();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    var sx = G.shake ? rnd(-G.shake, G.shake) * scale : 0, sy = G.shake ? rnd(-G.shake, G.shake) * scale : 0;
    ctx.drawImage(bg, sx, sy);
    ctx.setTransform(scale, 0, 0, scale, sx, sy);

    // كل شي مرتب حسب y حتى اللي ورا يطلع ورا
    var items = [];
    OBST.forEach(function (o) { items.push({ y: o.y + o.h, f: drawObstacle, o: o }); });
    PALMS.forEach(function (p) { items.push({ y: p.y + 10, f: drawPalm, o: p }); });
    pickups.forEach(function (k) { items.push({ y: k.y - 30, f: drawPickup, o: k }); });
    zombies.forEach(function (z) { items.push({ y: z.y, f: drawZombie, o: z }); });
    if (G.mode === 'play' || G.mode === 'over') plist().forEach(function (pl) { items.push({ y: pl.y, f: drawPlayer, o: pl }); });
    items.sort(function (a, b) { return a.y - b.y; });
    items.forEach(function (it) { it.f(it.o); });

    ctx.fillStyle = '#ffe27a';
    bullets.forEach(function (b) { ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.vy, b.vx)); ctx.fillRect(-14, -2.5, 28, 5); ctx.restore(); });
    parts.forEach(function (p) { ctx.globalAlpha = Math.min(1, p.life * 2); ctx.fillStyle = p.c; ctx.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r); });
    ctx.globalAlpha = 1;
    floats.forEach(function (f) { ctx.globalAlpha = Math.min(1, f.life * 2); outlined(f.t, f.x, f.y, 34, f.c); });
    ctx.globalAlpha = 1;

    if (G.mode === 'play') {
      drawHud();
      if (G.bannerT > 0) { ctx.globalAlpha = Math.min(1, G.bannerT); outlined(G.banner, W / 2, 420, 84, GOLD); ctx.globalAlpha = 1; }
    } else if (G.mode === 'title') drawTitle();
    else drawOver();
  }

  // ------------------------------------------------------------ الحلقة
  var last = 0, acc = 0, DT = 1 / 60;
  function frame(t) {
    var dt = Math.min(0.1, (t - last) / 1000 || 0); last = t;
    acc += dt;
    var n = 0;
    while (acc >= DT && n < 4) { update(DT); acc -= DT; n++; }
    if (n === 4) acc = 0;
    render();
    requestAnimationFrame(frame);
  }

  // بالأركيد نطلب قائمة اللاعبين، وبالحاسبة يدخل لاعب 1 أول ما يدوس
  try { if (parent !== window) parent.postMessage({ ibraWantPlayers: 1 }, '*'); } catch (e) { }
  fit();
  // زومبي بالخلفية بشاشة البداية حتى تكون حية
  for (var i = 0; i < 6; i++) { G.wave = 1; spawnZombie(); }
  G.wave = 0;
  requestAnimationFrame(frame);

  // للفحص
  window.__ibraZombie = { G: G, players: players, zombies: zombies, get: function () { return { G: G, players: players, nz: zombies.length }; } };
})();
