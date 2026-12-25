/* IBRA ARCADE — عصا التحكم بالموبايل (تنفتح من QR التلفزيون، بدون تنزيل تطبيق) */
(function () {
  'use strict';
  var COLORS = { 1: '#f5c542', 2: '#3ad1f0', 3: '#ff5fa2', 4: '#5be37d' };
  var $ = function (s) { return document.querySelector(s); };

  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  var myId = store('ibraPadId');
  if (!myId) { myId = Math.random().toString(36).slice(2) + Date.now().toString(36); store('ibraPadId', myId); }
  var myName = store('ibraPadName') || '';

  var ws = null, me = 0, layout = null, active = true, everConnected = false;
  var keysDown = {};

  // ---------------------------------------------------------------- الاتصال
  function connect() {
    var url = 'ws://' + location.host + '/ws?role=pad&id=' + encodeURIComponent(myId) + '&name=' + encodeURIComponent(myName);
    ws = new WebSocket(url);
    ws.onopen = function () { everConnected = true; };
    ws.onmessage = function (e) {
      var m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.t === 'welcome') { me = m.p; setPlayer(); hideStatus(); return; }
      if (m.t === 'full') { showStatus('التلفزيون مليان (4 لاعبين)', 'انتظر واحد يطلع وجرب مرة ثانية', false); return; }
      if (m.t === 'layout') { applyLayout(m); return; }
      if (m.t === 'vibrate') { buzz(m.ms || 60); return; }
    };
    ws.onclose = function () {
      releaseAll(false);
      showStatus(everConnected ? 'انقطع الاتصال… أرجع أتصل' : 'جاري الاتصال بالتلفزيون…', 'تأكد الموبايل على نفس الواي فاي وتطبيق IBRA ARCADE مفتوح', true);
      setTimeout(connect, 1200);
    };
  }
  function send(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }
  setInterval(function () { send({ t: 'ping' }); }, 15000);

  function showStatus(t, sub, spin) {
    $('#stText').textContent = t; $('#stSub').textContent = sub || '';
    $('#status .spin').style.display = spin ? '' : 'none';
    $('#status').hidden = false;
  }
  function hideStatus() { $('#status').hidden = true; if (!myName) askName(); }

  function setPlayer() {
    var c = COLORS[me] || '#f5c542';
    document.documentElement.style.setProperty('--pc', c);
    $('#pnum').textContent = me;
    $('#pname').textContent = myName || ('لاعب ' + me);
    var meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = '#07060a';
  }

  function askName() {
    $('#nameIn').value = myName;
    $('#nameDlg').hidden = false;
    setTimeout(function () { $('#nameIn').focus(); }, 50);
  }
  $('#nameForm').addEventListener('submit', function (e) {
    e.preventDefault();
    myName = ($('#nameIn').value || '').trim().slice(0, 14) || ('لاعب ' + me);
    store('ibraPadName', myName);
    $('#nameDlg').hidden = true;
    $('#nameIn').blur();
    setPlayer();
    send({ t: 'hello', name: myName });
    goFull();
  });
  $('#me').addEventListener('click', askName);

  // ---------------------------------------------------------------- الواجهة حسب اللعبة
  function applyLayout(m) {
    // نفلت الأزرار بس إذا تغيرت اللعبة أو صار دور غيرك (مثلاً A اللي شغّل اللعبة)،
    // مو كل مرة يدخل أو يطلع لاعب، حتى ما يضيع الاتجاه وانت ماسك الجويستك
    var same = layout && layout.game === m.game && (layout.active !== false) === (m.active !== false) && layout.stick === m.stick;
    if (same) {
      layout = m;
      $('#gtitle').textContent = m.title || 'IBRA ARCADE';
      return;
    }
    releaseAll(true);
    layout = m;
    active = m.active !== false;
    $('#gtitle').textContent = m.title || 'IBRA ARCADE';
    $('#wait').hidden = active;
    if (!active) { $('#ctrlP').textContent = m.controller || 1; releaseAll(true); }

    var box = $('#buttons'); box.innerHTML = '';
    var btns = m.buttons || [];
    box.className = 'abxy' + (m.pedals ? ' pedals' : btns.length <= 2 ? ' n2' : '');
    // سكان عرضي للسيارات بدل الجويستك الدائري
    wheel = m.stick === 'wheel';
    stick.classList.toggle('wheel', wheel);
    setStick(0, 0, true);
    btns.slice(0, 4).forEach(function (b) {
      var el = document.createElement('button');
      el.className = b.id || 'A';
      el.style.setProperty('--bc', b.color || '#f2c35b');
      el.innerHTML = '<b>' + (b.id || '') + '</b><small>' + (b.label || '') + '</small>';
      bindHold(el, b.code);
      box.appendChild(el);
    });

    var ex = $('#extra'); ex.innerHTML = '';
    (m.extra || []).forEach(function (b) {
      var el = document.createElement('button');
      el.textContent = b.label;
      bindHold(el, b.code);
      ex.appendChild(el);
    });
  }


  // ---------------------------------------------------------------- لمس متعدد ثابت
  // نستعمل أحداث اللمس مباشرة: كل إصبع له رقم، والمتصفح ما يلغيها إذا دست بإصبع ثاني
  // (أحداث pointer كانت تنلغي بالآيفون والأندرويد ويضيع الاتجاه)
  function track(el, start, move, end) {
    var tid = null;
    el.addEventListener('touchstart', function (e) {
      e.preventDefault();
      if (tid !== null) return;
      var t = e.changedTouches[0]; tid = t.identifier; start(t);
    }, { passive: false });
    el.addEventListener('touchmove', function (e) {
      e.preventDefault();
      for (var i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === tid) move(e.changedTouches[i]);
    }, { passive: false });
    function fin(e) {
      for (var i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === tid) { tid = null; end(e.changedTouches[i]); }
    }
    el.addEventListener('touchend', fin);
    el.addEventListener('touchcancel', fin);
    // ماوس (الحاسبة)
    var mdown = false;
    el.addEventListener('mousedown', function (e) { if (tid !== null) return; e.preventDefault(); mdown = true; start(e); });
    addEventListener('mousemove', function (e) { if (mdown) move(e); });
    addEventListener('mouseup', function (e) { if (mdown) { mdown = false; end(e); } });
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  function bindHold(el, code) {
    track(el,
      function () { el.classList.add('down'); key(code, true); buzz(14); },
      function () { },
      function () { el.classList.remove('down'); key(code, false); });
  }

  function key(code, down) {
    if (!code) return;
    if (down) { if (keysDown[code]) return; keysDown[code] = true; }
    else { if (!keysDown[code]) return; delete keysDown[code]; }
    send({ t: 'k', c: code, d: down ? 1 : 0 });
  }
  function releaseAll(notify) {
    Object.keys(keysDown).forEach(function (c) { if (notify) send({ t: 'k', c: c, d: 0 }); });
    keysDown = {};
    Array.prototype.forEach.call(document.querySelectorAll('.down'), function (el) { el.classList.remove('down'); });
    setStick(0, 0, true);
  }

  function buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { } }

  // ---------------------------------------------------------------- الجويستك (8 اتجاهات → أسهم)
  var stick = $('#stick'), knob = $('#knob'), stickPid = null, dirNow = '', wheel = false, axT = 0, axLast = '';
  // قيمة الجويستك الدقيقة (-1..1) للألعاب اللي تحتاجها مثل السيارات
  function sendAxis(x, y, force) {
    var k = x.toFixed(2) + ',' + y.toFixed(2);
    if (k === axLast) return;
    var now = Date.now();
    if (!force && now - axT < 33) return;
    axT = now; axLast = k;
    send({ t: 'ax', x: +x.toFixed(2), y: +y.toFixed(2) });
  }
  var DIRS = { u: 'ArrowUp', d: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight' };

  function stickMove(e) {
    var r = stick.getBoundingClientRect();
    var cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2;
    var dx = e.clientX - cx, dy = e.clientY - cy;
    if (wheel) {
      var mw = r.width / 2 - r.height / 2;
      dx = Math.max(-mw, Math.min(mw, dx)); dy = 0;
      setStick(dx, 0, false);
      sendAxis(dx / mw, 0);
      var dw = dx > mw * 0.18 ? 'r' : dx < -mw * 0.18 ? 'l' : '';
      applyDir(dw);
      return;
    }
    var len = Math.sqrt(dx * dx + dy * dy), max = R * 0.62;
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    setStick(dx, dy, false);
    sendAxis(dx / max, dy / max);
    // الاتجاه
    var dir = '';
    if (len > R * 0.22) {
      var a = Math.atan2(dy, dx) * 180 / Math.PI; // 0 = يمين ، 90 = جوه
      if (a > -67.5 && a < 67.5) dir += 'r';
      if (a > 112.5 || a < -112.5) dir += 'l';
      if (a > 22.5 && a < 157.5) dir += 'd';
      if (a < -22.5 && a > -157.5) dir += 'u';
    }
    applyDir(dir);
  }
  function setStick(dx, dy, reset) {
    knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    if (reset) { applyDir(''); stick.classList.remove('active'); sendAxis(0, 0, true); }
  }
  function applyDir(dir) {
    if (dir === dirNow) return;
    var old = dirNow; dirNow = dir;
    'udlr'.split('').forEach(function (c) {
      var was = old.indexOf(c) >= 0, is = dir.indexOf(c) >= 0;
      if (was && !is) key(DIRS[c], false);
      if (is && !was) { key(DIRS[c], true); }
      var el = stick.querySelector('.ar.' + c); if (el) el.classList.toggle('on', is);
    });
    if (dir && dir !== old) buzz(8);
  }
  track(stick,
    function (t) { stick.classList.add('active'); stickMove(t); },
    function (t) { stickMove(t); },
    function () { setStick(0, 0, true); });

  // ---------------------------------------------------------------- وضع الماوس
  var mouseMode = false;
  $('#bMouse').addEventListener('click', function () {
    mouseMode = !mouseMode;
    releaseAll(true);
    $('#bMouse').classList.toggle('on', mouseMode);
    $('#pad').hidden = mouseMode; $('#touchpad').hidden = !mouseMode;
    if (mouseMode) send({ t: 'm', x: 0, y: 0 });
  });
  var tp = $('#tp'), last = null, moved = 0, downAt = 0, acc = { x: 0, y: 0 }, flushT = 0;
  track(tp,
    function (t) { last = { x: t.clientX, y: t.clientY }; moved = 0; downAt = Date.now(); },
    function (t) {
      if (!last) return;
      var dx = t.clientX - last.x, dy = t.clientY - last.y;
      last = { x: t.clientX, y: t.clientY }; moved += Math.abs(dx) + Math.abs(dy);
      // تسريع خفيف للحركات السريعة
      var sp = Math.sqrt(dx * dx + dy * dy), f = sp > 12 ? 1.8 : 1;
      acc.x += dx * f; acc.y += dy * f;
      if (!flushT) flushT = requestAnimationFrame(function () {
        flushT = 0;
        if (acc.x || acc.y) send({ t: 'm', x: Math.round(acc.x), y: Math.round(acc.y) });
        acc.x = acc.y = 0;
      });
    },
    function () {
      if (last && moved < 10 && Date.now() - downAt < 300) { send({ t: 'tap' }); buzz(14); }
      last = null;
    });
  $('#tpClick').addEventListener('click', function () { send({ t: 'tap' }); buzz(14); });
  bindHold($('#tpBack'), 'Escape');

  // ---------------------------------------------------------------- أزرار الشريط
  $('#bHome').addEventListener('click', function () { releaseAll(true); send({ t: 'home' }); buzz(20); });
  function goFull() {
    var d = document.documentElement;
    var req = d.requestFullscreen || d.webkitRequestFullscreen;
    if (req && !document.fullscreenElement && !document.webkitFullscreenElement) {
      try {
        var p = req.call(d);
        if (p && p.then) p.then(function () { try { screen.orientation.lock('landscape').catch(function () { }); } catch (e) { } }).catch(function () { });
      } catch (e) { }
    }
  }
  $('#bFull').addEventListener('click', goFull);
  // أول لمسة بعد الاتصال تفتح ملء الشاشة
  document.addEventListener('pointerdown', function once() {
    if (!me) return;
    document.removeEventListener('pointerdown', once);
    if ($('#nameDlg').hidden) goFull();
  });

  // إذا طلع من الصفحة نفلت الأزرار حتى ما تعلگ
  document.addEventListener('visibilitychange', function () { if (document.hidden) releaseAll(true); });
  addEventListener('blur', function () { releaseAll(true); });

  ['gesturestart', 'gesturechange', 'dblclick'].forEach(function (ev) { document.addEventListener(ev, function (e) { e.preventDefault(); }, { passive: false }); });
  connect();
})();
