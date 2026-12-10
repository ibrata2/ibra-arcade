/* IBRA ARCADE — واجهة التلفزيون
 * - تتصل بالخادم كـ tv وتستلم أزرار الموبايلات
 * - تشغّل اللعبة داخل iframe وتدوس الكيبورد داخلها (الألعاب ما تحتاج أي تعديل)
 * - ريموت التلفزيون يشتغل هم
 * مكتوبة بجافاسكربت قديمة شوية حتى تشتغل على تلفزيونات أندرويد القديمة */
(function () {
  'use strict';

  var COLORS = { 1: '#f5c542', 2: '#3ad1f0', 3: '#ff5fa2', 4: '#5be37d' };
  var REPO = 'ibrata2/ibra-arcade';
  var NATIVE = window.IbraNative || null;
  var VERSION = NATIVE && NATIVE.version ? NATIVE.version() : 'dev';

  var KEYNAME = { Space: ' ', Enter: 'Enter', Escape: 'Escape', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown',
    ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', PageUp: 'PageUp', PageDown: 'PageDown', Tab: 'Tab',
    ShiftLeft: 'Shift', ControlLeft: 'Control', Backspace: 'Backspace' };
  var KEYCODE = { Space: 32, Enter: 13, Escape: 27, ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39,
    PageUp: 33, PageDown: 34, Tab: 9, ShiftLeft: 16, ControlLeft: 17, Backspace: 8 };

  var $ = function (s) { return document.querySelector(s); };
  var games = [];
  var players = {};          // p -> {name}
  var held = {};             // p -> {code:true} أزرار مدعوسة حالياً
  var current = null;        // اللعبة الشغالة
  var focusIdx = 0;
  var ws = null;
  var cursor = { x: 960, y: 540, timer: 0 };
  var latest = null;         // معلومات آخر نسخة

  // ---------------------------------------------------------------- المسرح
  function fit() {
    var s = Math.min(innerWidth / 1920, innerHeight / 1080);
    $('#stage').style.transform = 'translate(-50%,-50%) scale(' + s + ')';
  }
  addEventListener('resize', fit); fit();

  // ---------------------------------------------------------------- الساعة
  var DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  function tick() {
    var d = new Date(), h = d.getHours() % 12 || 12, m = d.getMinutes();
    $('#clockTime').textContent = h + ':' + (m < 10 ? '0' : '') + m;
    $('#clockDate').textContent = DAYS[d.getDay()] + ' ' + d.getDate() + '/' + (d.getMonth() + 1);
  }
  tick(); setInterval(tick, 10000);

  // ---------------------------------------------------------------- الألعاب
  function hexA(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function renderGames() {
    var box = $('#games'); box.innerHTML = '';
    games.forEach(function (g, i) {
      var b = document.createElement('button');
      b.className = 'gcard focusable' + (g.ready ? '' : ' soon');
      b.setAttribute('data-game', i);
      b.style.background = 'linear-gradient(135deg,' + hexA(g.color || '#f2c35b', 0.42) + ' 0%,#121016 72%)';
      var icon = g.icon ? '<img class="gicon" src="../' + g.icon + '" alt="">' : '<div class="gicon">' + (g.emoji || '🎮') + '</div>';
      var tag = g.ready ? (g.players > 1 ? 'لحد ' + g.players + ' لاعبين' : 'لاعب واحد') : 'قريباً';
      b.innerHTML = '<span class="tag">' + tag + '</span>' + icon +
        '<div><h3>' + g.name + '</h3><div class="ar">' + g.nameAr + '</div><div class="d">' + (g.desc || '') + '</div></div>';
      b.onclick = function () { launch(i); };
      box.appendChild(b);
    });
    setFocus(focusIdx);
  }

  fetch('../games.json').then(function (r) { return r.json(); }).then(function (j) {
    games = j.games || []; renderGames();
  });

  // ---------------------------------------------------------------- QR والاتصال
  function showQr(url) {
    $('#padUrl').textContent = url.replace('http://', '');
    try {
      var q = qrcode(0, 'M'); q.addData(url); q.make();
      $('#qr').innerHTML = q.createSvgTag({ cellSize: 8, margin: 0, scalable: true });
    } catch (e) { $('#qr').textContent = url; }
  }
  function loadInfo() {
    fetch('/info').then(function (r) { return r.json(); }).then(function (i) {
      showQr('http://' + i.ip + ':' + i.port + '/');
    }).catch(function () { setTimeout(loadInfo, 2000); });
  }
  loadInfo();
  setInterval(loadInfo, 30000); // إذا تغيّر عنوان الواي فاي

  function renderPlayers() {
    var box = $('#players'); box.innerHTML = '';
    for (var p = 1; p <= 4; p++) {
      var on = !!players[p];
      var d = document.createElement('div');
      d.className = 'pl' + (on ? ' on' : '');
      d.style.setProperty('--pc', COLORS[p]);
      d.innerHTML = '<i>' + p + '</i><span>' + (on ? esc(players[p].name || ('لاعب ' + p)) : 'ينتظر…') + '</span>';
      box.appendChild(d);
    }
    renderHud();
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function connect() {
    ws = new WebSocket('ws://' + location.host + '/ws?role=tv');
    ws.onmessage = function (e) {
      var m; try { m = JSON.parse(e.data); } catch (x) { return; }
      onMessage(m);
    };
    ws.onclose = function () { setTimeout(connect, 1000); };
  }
  function send(obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }
  connect();

  function toast(text, p) {
    var t = document.createElement('div');
    t.className = 'toast';
    if (p) t.style.setProperty('--pc', COLORS[p]);
    t.innerHTML = (p ? '<i>' + p + '</i>' : '') + esc(text);
    $('#toasts').appendChild(t);
    setTimeout(function () { t.remove(); }, 3200);
  }

  // ---------------------------------------------------------------- رسائل الموبايلات
  function onMessage(m) {
    if (m.t === 'join') {
      var isNew = !players[m.p];
      players[m.p] = { name: m.name || ('لاعب ' + m.p) };
      renderPlayers();
      if (isNew) toast((m.name || ('لاعب ' + m.p)) + ' دخل', m.p);
      sendLayout(m.p);
      postPlayers();
      return;
    }
    if (m.t === 'leave') {
      releaseAll(m.p);
      if (players[m.p]) toast(players[m.p].name + ' طلع', m.p);
      delete players[m.p];
      renderPlayers();
      if (current) sendLayoutAll(); // يمكن الدور انتقل للاعب ثاني
      postPlayers();
      return;
    }
    var p = m.from;
    if (!p) return;
    if (m.t === 'hello') { players[p] = { name: m.name || ('لاعب ' + p) }; renderPlayers(); sendLayout(p); postPlayers(); return; }
    if (m.t === 'k') { onKey(p, m.c, !!m.d); return; }
    if (m.t === 'ax') {
      if (current && isActive(p)) try { $('#frame').contentWindow.postMessage({ ibraAxis: { p: p, x: m.x, y: m.y } }, '*'); } catch (e) { }
      return;
    }
    if (m.t === 'm') { moveCursor(m.x, m.y); return; }
    if (m.t === 'tap') { tapCursor(); return; }
    if (m.t === 'home') { if (current) closeGame(); else closeModal(); return; }
  }

  /** اللاعب اللي يتحكم بلعبة لاعب واحد = أصغر رقم متصل */
  function controller() {
    for (var p = 1; p <= 4; p++) if (players[p]) return p;
    return 1;
  }
  function isActive(p) {
    if (!current) return true;                           // بالقائمة الكل يتحكم
    return (current.players || 1) > 1 ? p <= current.players : p === controller();
  }

  function layoutFor(p) {
    if (!current) {
      return { t: 'layout', to: p, game: 'home', title: 'IBRA ARCADE', active: true, stick: 'arrows',
        buttons: [{ id: 'A', label: 'اختيار', code: 'Enter', color: '#5be37d' }, { id: 'B', label: 'رجوع', code: 'Escape', color: '#ff5f5f' }] };
    }
    return { t: 'layout', to: p, game: current.id, title: current.name + ' — ' + current.nameAr, pedals: !!current.pedals,
      active: isActive(p), controller: controller(), stick: current.stick || 'arrows',
      buttons: current.buttons || [], extra: current.extra || [] };
  }
  function sendLayout(p) { send(layoutFor(p)); }
  function sendLayoutAll() { for (var p = 1; p <= 4; p++) if (players[p]) sendLayout(p); }

  // ---------------------------------------------------------------- الأزرار
  function onKey(p, code, down) {
    if (!code) return;
    if (!held[p]) held[p] = {};
    if (down) held[p][code] = true; else delete held[p][code];

    if (current) {
      if (!isActive(p)) return;
      var c = code;
      // ألعاب أكثر من لاعب: كل لاعب ممكن ياخذ أزرار مختلفة (keymap بملف الألعاب)
      if (current.keymap && current.keymap[p] && current.keymap[p][code]) c = current.keymap[p][code];
      // قوائم اللعبة (أزرار HTML): الأسهم تتنقل و Enter يختار
      if (current.nav && gameNav(c, down)) return;
      if (current.input !== 'pad') fireInGame(c, down);
      // واجهة للألعاب اللي تريد تعرف رقم اللاعب
      try { if ($('#frame')) $('#frame').contentWindow.postMessage({ ibraPad: { p: p, code: code, down: down } }, '*'); } catch (e) { }
      return;
    }
    if (down) homeKey(code);
  }


  // ---------------------------------------------------------------- تنقل بقوائم الألعاب
  // بعض الألعاب قوائمها أزرار تنلمس بالماوس بس؛ هنا الأسهم تمشي بينها و A تختار
  var NAV_STYLE = '.ibra-navf{outline:4px solid #f2c35b!important;outline-offset:3px!important;box-shadow:0 0 0 8px rgba(242,195,91,.35)!important}';
  function navButtons(d, w) {
    var boxes = d.querySelectorAll(current.nav), out = [];
    Array.prototype.forEach.call(boxes, function (box) {
      var cs = w.getComputedStyle(box);
      if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity < 0.5) return;
      Array.prototype.forEach.call(box.querySelectorAll('button,[role=option],a[href],input,select,label.btn'), function (b) {
        if (b.disabled || b.closest('[hidden]')) return;
        var r = b.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) return;
        var bs = w.getComputedStyle(b);
        if (bs.visibility === 'hidden' || bs.display === 'none') return;
        out.push(b);
      });
    });
    return out;
  }
  function gameNav(code, down) {
    if (!/^Arrow|^Enter$|^Space$/.test(code)) return false;
    var f = $('#frame'), w, d;
    try { w = f.contentWindow; d = w.document; } catch (e) { return false; }
    var list = navButtons(d, w);
    if (!list.length) return false;
    if (!down) return true;
    if (!d.getElementById('ibra-nav-style')) {
      var st = d.createElement('style'); st.id = 'ibra-nav-style'; st.textContent = NAV_STYLE; (d.head || d.body).appendChild(st);
    }
    var cur = d.querySelector('.ibra-navf');
    if (list.indexOf(cur) < 0) {
      if (cur) cur.classList.remove('ibra-navf');
      cur = list.indexOf(d.activeElement) >= 0 ? d.activeElement : list[0];
      cur.classList.add('ibra-navf');
      if (/^Arrow/.test(code)) return true;
    }
    if (code === 'Enter' || code === 'Space') {
      if (cur.tagName === 'INPUT' || cur.tagName === 'SELECT') { cur.focus(); return true; }
      cur.click(); return true;
    }
    var dir = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[code];
    var r0 = cur.getBoundingClientRect(), cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2, best = null, bestD = 1e9;
    list.forEach(function (el) {
      if (el === cur) return;
      var r = el.getBoundingClientRect(), dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
      var along = dir[0] ? dx * dir[0] : dy * dir[1];
      if (along <= 2) return;
      var dist = along + (dir[0] ? Math.abs(dy) : Math.abs(dx)) * 2.5;
      if (dist < bestD) { bestD = dist; best = el; }
    });
    if (best) {
      cur.classList.remove('ibra-navf'); best.classList.add('ibra-navf');
      try { best.focus({ preventScroll: true }); } catch (e) { }
      if (best.scrollIntoView) try { best.scrollIntoView({ block: 'nearest' }); } catch (e) { }
    }
    return true;
  }


  // ---------------------------------------------------------------- اللاعبين للعبة
  function postPlayers() {
    var f = $('#frame'); if (!f || !current) return;
    var list = {};
    for (var p = 1; p <= 4; p++) if (players[p]) list[p] = { name: players[p].name, color: COLORS[p] };
    try { f.contentWindow.postMessage({ ibraPlayers: list }, '*'); } catch (e) { }
  }
  // اللعبة تطلب اهتزاز موبايل لاعب: {ibraVibrate:{p:2,ms:80}}
  addEventListener('message', function (e) {
    var m = e.data && e.data.ibraVibrate;
    if (m && m.p) send({ t: 'vibrate', to: m.p, ms: m.ms || 60 });
    if (e.data && e.data.ibraWantPlayers) postPlayers();
  });

  function releaseAll(p) {
    var h = held[p]; if (!h) return;
    Object.keys(h).forEach(function (c) { if (current && isActive(p)) fireInGame(c, false); });
    held[p] = {};
  }
  function releaseEveryone() { for (var p in held) releaseAll(+p); }

  function fireInGame(code, down) {
    var f = $('#frame'), w, d;
    if (!f) return;
    try { w = f.contentWindow; d = w.document; } catch (e) { return; }
    if (!w || !d) return;
    var Ctor = w.KeyboardEvent || KeyboardEvent;
    var kc = KEYCODE[code] || (/^Key[A-Z]$/.test(code) ? code.charCodeAt(3) : /^Digit\d$/.test(code) ? 48 + (+code[5]) : 0);
    var key = KEYNAME[code] || (/^Key[A-Z]$/.test(code) ? code[3].toLowerCase() : /^Digit\d$/.test(code) ? code[5] : code);
    var ev = new Ctor(down ? 'keydown' : 'keyup', { code: code, key: key, bubbles: true, cancelable: true });
    try {
      Object.defineProperty(ev, 'keyCode', { get: function () { return kc; } });
      Object.defineProperty(ev, 'which', { get: function () { return kc; } });
    } catch (e) { }
    var target = d.activeElement && d.activeElement !== d.documentElement ? d.activeElement : (d.body || d);
    target.dispatchEvent(ev);
  }

  // ---------------------------------------------------------------- التنقل بالقائمة (ريموت أو موبايل)
  function focusables() {
    var modal = document.querySelector('.modal:not([hidden])');
    return Array.prototype.slice.call((modal || $('#home')).querySelectorAll('.focusable:not([hidden])'));
  }
  function setFocus(i) {
    var list = focusables(); if (!list.length) return;
    focusIdx = Math.max(0, Math.min(list.length - 1, i));
    list.forEach(function (el, k) { el.classList.toggle('focus', k === focusIdx); });
    var f = list[focusIdx];
    if (f && f.scrollIntoView && f.classList.contains('gcard')) { try { f.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { f.scrollIntoView(false); } }
  }
  function homeKey(code) {
    var list = focusables(); if (!list.length) return;
    var cur = list[focusIdx] || list[0];
    if (code === 'Enter' || code === 'Space') { cur.click(); return; }
    if (code === 'Escape' || code === 'Backspace') { back(); return; }
    var dir = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[code];
    if (!dir) return;
    // الأقرب بالاتجاه المطلوب (الواجهة عربية: يمين = الأول)
    var r0 = cur.getBoundingClientRect(), cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2;
    var best = -1, bestD = 1e9;
    list.forEach(function (el, k) {
      if (k === focusIdx) return;
      var r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      var dx = x - cx, dy = y - cy;
      var along = dir[0] ? dx * dir[0] : dy * dir[1];
      if (along <= 4) return;
      var across = dir[0] ? Math.abs(dy) : Math.abs(dx);
      var dist = along + across * 2.2;
      if (dist < bestD) { bestD = dist; best = k; }
    });
    if (best >= 0) setFocus(best);
  }

  addEventListener('keydown', function (e) {
    if (current) return; // اللعبة تستلم الريموت بنفسها
    var map = { 13: 'Enter', 23: 'Enter', 27: 'Escape', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 8: 'Backspace' };
    var code = e.code && e.code !== 'Unidentified' ? e.code : map[e.keyCode];
    if (code === 'NumpadEnter') code = 'Enter';
    if (!code) return;
    if (/^Arrow|Enter|Escape|Backspace/.test(code)) e.preventDefault();
    homeKey(code);
  });

  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!a) return;
    var act = a.getAttribute('data-act');
    if (act === 'about') openModal('#about');
    if (act === 'closeModal') closeModal();
    if (act === 'exitYes') { if (NATIVE && NATIVE.exit) NATIVE.exit(); else closeModal(); }
    if (act === 'update' && latest && latest.apk && NATIVE && NATIVE.installUpdate) {
      NATIVE.installUpdate(latest.apk);
      toast('جاري تنزيل التحديث…');
    }
  });

  var focusBeforeModal = 0;
  function openModal(sel) {
    focusBeforeModal = focusIdx;
    $(sel).hidden = false; setFocus(0);
  }
  function closeModal() {
    var open = document.querySelectorAll('.modal:not([hidden])');
    if (!open.length) return false;
    Array.prototype.forEach.call(open, function (m) { m.hidden = true; });
    setFocus(focusBeforeModal);
    return true;
  }

  /** زر الرجوع بالريموت — يرجع true إذا تعامل وياه */
  function back() {
    if (current) { closeGame(); return true; }
    if (closeModal()) return true;
    openModal('#exit');
    return true;
  }
  window.__ibraBack = back;

  // ---------------------------------------------------------------- تشغيل لعبة
  function launch(i) {
    var g = games[i]; if (!g) return;
    if (!g.ready) { toast(g.nameAr + ' — قريباً إن شاء الله'); return; }
    current = g;
    releaseEveryone();
    // iframe جديد لكل لعبة حتى ما يبقى ماسك الريموت بعد ما نسدها
    var f = document.createElement('iframe');
    f.id = 'frame';
    f.setAttribute('allow', 'autoplay; fullscreen; gamepad');
    f.onload = function () { try { f.contentWindow.focus(); } catch (e) { } postPlayers(); };
    f.src = '../' + g.url;
    $('#game').insertBefore(f, $('#gameHud'));
    $('#home').hidden = true;
    $('#game').hidden = false;
    document.body.classList.add('playing');
    sendLayoutAll();
    renderHud();
  }
  function closeGame() {
    releaseEveryone();
    current = null;
    var f = $('#frame');
    if (f) { try { f.src = 'about:blank'; } catch (e) { } f.parentNode.removeChild(f); }
    $('#game').hidden = true;
    $('#home').hidden = false;
    document.body.classList.remove('playing');
    hideCursor();
    sendLayoutAll();
    window.focus();
  }

  var hudTimer = 0;
  function renderHud() {
    var h = $('#gameHud'); if (!current) { h.innerHTML = ''; return; }
    h.innerHTML = '';
    for (var p = 1; p <= 4; p++) if (players[p]) {
      var c = document.createElement('div'); c.className = 'chip'; c.style.setProperty('--pc', COLORS[p]);
      c.innerHTML = '<b>' + p + '</b>' + esc(players[p].name) + (isActive(p) ? ' 🎮' : ' 👀');
      h.appendChild(c);
    }
    h.classList.remove('fade');
    clearTimeout(hudTimer);
    hudTimer = setTimeout(function () { h.classList.add('fade'); }, 3500);
  }

  // ---------------------------------------------------------------- الماوس من الموبايل
  function moveCursor(dx, dy) {
    cursor.x = Math.max(0, Math.min(1920, cursor.x + dx * 2.2));
    cursor.y = Math.max(0, Math.min(1080, cursor.y + dy * 2.2));
    var c = $('#cursor'); c.hidden = false; c.style.opacity = 1;
    c.style.left = cursor.x + 'px'; c.style.top = cursor.y + 'px';
    clearTimeout(cursor.timer);
    cursor.timer = setTimeout(hideCursor, 6000);
  }
  function hideCursor() { $('#cursor').style.opacity = 0; }
  function tapCursor() {
    var c = $('#cursor');
    if (c.style.opacity === '0' || c.hidden) { moveCursor(0, 0); return; }
    c.classList.add('tap'); setTimeout(function () { c.classList.remove('tap'); }, 120);
    // من إحداثيات المسرح إلى إحداثيات الشاشة
    var r = $('#stage').getBoundingClientRect(), s = r.width / 1920;
    var sx = r.left + cursor.x * s, sy = r.top + cursor.y * s;
    if (current) {
      var f = $('#frame'); if (!f) return;
      var fr = f.getBoundingClientRect(), w, d;
      try { w = f.contentWindow; d = w.document; } catch (e) { return; }
      var x = sx - fr.left, y = sy - fr.top;
      clickAt(w, d, x, y);
    } else {
      clickAt(window, document, sx, sy);
    }
  }
  function clickAt(w, d, x, y) {
    var el = d.elementFromPoint(x, y); if (!el) return;
    var o = { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true };
    try {
      if (w.PointerEvent) el.dispatchEvent(new w.PointerEvent('pointerdown', o));
      el.dispatchEvent(new w.MouseEvent('mousedown', o));
      if (w.PointerEvent) el.dispatchEvent(new w.PointerEvent('pointerup', o));
      el.dispatchEvent(new w.MouseEvent('mouseup', o));
      el.dispatchEvent(new w.MouseEvent('click', o));
    } catch (e) { if (el.click) el.click(); }
  }

  // ---------------------------------------------------------------- التحديث
  $('#aboutVer').textContent = 'النسخة ' + VERSION;
  function cmpVer(a, b) {
    a = String(a).replace(/^v/, '').split('.'); b = String(b).replace(/^v/, '').split('.');
    for (var i = 0; i < 3; i++) { var d = (+a[i] || 0) - (+b[i] || 0); if (d) return d; }
    return 0;
  }
  function checkUpdate() {
    var st = $('#verStatus');
    st.textContent = 'النسخة ' + VERSION + ' · جاري الفحص…';
    fetch('https://api.github.com/repos/' + REPO + '/releases/latest').then(function (r) {
      if (!r.ok) throw new Error(r.status); return r.json();
    }).then(function (rel) {
      var apk = null;
      (rel.assets || []).forEach(function (a) { if (/\.apk$/i.test(a.name)) apk = a.browser_download_url; });
      latest = { tag: rel.tag_name, apk: apk };
      if (VERSION !== 'dev' && cmpVer(rel.tag_name, VERSION) > 0) {
        st.textContent = 'نسخة جديدة متوفرة ' + rel.tag_name; st.className = 'ver new';
        $('#btnUpdate').hidden = !apk;
      } else {
        st.textContent = 'النسخة ' + VERSION + ' · أحدث نسخة ✓'; st.className = 'ver';
      }
    }).catch(function () {
      st.textContent = 'النسخة ' + VERSION + ' · ما كدرت أفحص التحديث'; st.className = 'ver';
    });
  }
  checkUpdate();

  renderPlayers();
})();
