/* Шкала времени: шаги для разных элементов идут по одним часам. pick(to) отдаёт элементы шага */
function vsLine(steps, pick) {
  var has = function (p, k) { return p && p[k] != null && p[k] !== ''; }, num = function (p, k, z) { return has(p, k) ? +p[k] : z; }, jobs = [], total = 0, had = new Map(), cut = new Map(); // cut — тексты, разбитые на слова или буквы
  var KIND = [
    ['opacity', ['o'], function (p) { return String(num(p, 'o', 1)); }], ['filter', ['b'], function (p) { return 'blur(' + num(p, 'b', 0) + 'px)'; }],
    ['translate', ['x', 'y'], function (p) { return num(p, 'x', 0) + 'px ' + num(p, 'y', 0) + 'px'; }], ['scale', ['s'], function (p) { return String(num(p, 's', 1)); }], ['rotate', ['r'], function (p) { return num(p, 'r', 0) + 'deg'; }]];
  steps.forEach(function (s) {
    var list = pick(s.to || ''); if (s.by && typeof vsSplit === 'function') { var parts = []; list.forEach(function (el) { if (!cut.has(el)) cut.set(el, vsSplit(el, s.by)); cut.get(el).groups.forEach(function (g) { parts = parts.concat(g); }); }); list = parts; }
    list.forEach(function (el, i) {
      var at = (+s.t || 0) + i * (+s.st || 0), d = Math.max(1, +s.d || 600), any = false;
      KIND.forEach(function (k) { if (!k[1].some(function (x) { return has(s.p, x) || has(s.q, x); })) return; any = true; jobs.push({ el: el, k: k[0], a: k[2](s.p), b: k[2](s.q), at: at, d: d, e: s.ease || 'ease-out' }); });
      if (any) total = Math.max(total, at + d);
    });
  });
  jobs.sort(function (a, b) { return a.at - b.at; });
  // Начальный кадр держит только первый шаг свойства, следующие вступают в свой черёд. Конец у всех общий, чтобы обратный ход был слаженным
  var runs = jobs.map(function (j) {
    var m = had.get(j.el) || {}, first = !m[j.k], a = {}, b = {}; m[j.k] = 1; had.set(j.el, m); a[j.k] = j.a; b[j.k] = j.b;
    var r = j.el.animate([a, b], { delay: j.at, duration: j.d, endDelay: total - j.at - j.d, easing: j.e, fill: first ? 'both' : 'forwards' }); r.pause(); r.currentTime = 0; return r;
  });
  var me = {
    total: total, runs: runs,
    now: function () { return runs.length ? Math.max(0, Math.min(total, +runs[0].currentTime || 0)) : 0; },
    seek: function (t) { runs.forEach(function (r) { r.pause(); r.currentTime = Math.max(0, Math.min(total, t)); }); },
    go: function (on) { var t = me.now(); if (on ? t >= total : t <= 0) return; runs.forEach(function (r) { r.playbackRate = on ? 1 : -1; r.play(); }); },
    stop: function () { runs.forEach(function (r) { r.cancel(); }); cut.forEach(function (c) { c.undo(); }); cut.clear(); }
  };
  return me;
}
/* Текст по частям: буквы, слова, строки. Разбит он, только пока идёт анимация, потом на место встаёт прежний текст */
function vsSplit(el, by, mask, still) {
  var d = el.ownerDocument, cs = function (x) { return d.defaultView.getComputedStyle(x); }, back = [], units = [], groups = [], prev = null, glue = [], deco = '', full = el.textContent, len = full.replace(/\s/g, '').length;
  var clipped = function (c) { return /text/.test((c.backgroundClip || '') + (c.webkitBackgroundClip || '')); }, slice = function (l) { return Array.prototype.slice.call(l); };
  // градиентный текст по частям браузеры не рисуют: двигаем целиком
  if (!len || clipped(cs(el))) return { groups: [[el]], whole: true, undo: function () {} };
  if (by === 'char' && (len > 600 || /[\u0590-\u08ff\u0900-\u0dff]/.test(full))) by = 'word'; // связное письмо на буквы не режут
  var span = function (css) { var s = d.createElement('span'); s.style.cssText = css; return s; }, BOX = 'display:inline-block;text-decoration:inherit;';
  var chars = function (t) { return typeof Intl === 'object' && Intl.Segmenter ? Array.from(new Intl.Segmenter().segment(t), function (x) { return x.segment; }) : Array.from(t); };
  var unit = function (t, width) {
    var u = span((deco ? 'display:inline-block;text-decoration:' + deco + ';' : BOX) + 'position:relative;text-indent:0;' + (mask ? 'clip-path:inset(-.12em -.3em -.18em);' : '')), list = [];
    if (by === 'char') { // буквы читает только глаз, вслух читается слово целиком
      var say = span('position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;user-select:none'), see = span('display:inline-block;white-space:nowrap;text-decoration:inherit'); say.textContent = t; see.setAttribute('aria-hidden', 'true');
      chars(t).forEach(function (c) { var s = span(BOX); s.textContent = c; see.appendChild(s); list.push(s); }); u.appendChild(say); u.appendChild(see);
    } else { var s = span(BOX); s.textContent = t; u.appendChild(s); list.push(s); }
    if (width) { u.style.width = width + 'px'; u.style.whiteSpace = 'nowrap'; } var x = { u: u, list: list }; units.push(x); return x;
  };
  var cut = function (t) { // слово, но с местами, где браузер и сам переносит: после дефиса и между иероглифами
    return t.replace(/([A-Za-zА-Яа-яЁё][-\u2013\u2014])(?=[A-Za-zА-Яа-яЁё])/g, '$1\u0000').replace(/([\u3040-\u30ff\u3400-\u9fff])(?=[^\u3001\u3002\uff0c\uff01\uff1f])/g, '$1\u0000').split('\u0000').filter(Boolean);
  };
  var zoom = el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1;
  var jobs = [], stop = function () { jobs.push(null); }; // сначала меряем весь текст, потом режем: иначе замеры испортит уже разрезанное
  var words = function (t) {
    var at = 0, r = d.createRange(), list = [];
    t.data.split(/([ \t\r\n\f\u2002-\u200b\u3000]+)/).forEach(function (w, i) {
      if (i % 2) { list.push({ gap: w }); at += w.length; return; }
      cut(w).forEach(function (p) { r.setStart(t, at); r.setEnd(t, at + p.length); at += p.length; var b = r.getClientRects(); list.push({ w: p, width: b.length === 1 ? b[0].width / (zoom || 1) : 0, y: b.length ? (b[0].top + b[0].bottom) / 2 : null, h: b.length ? b[0].height : 0 }); });
    }); jobs.push({ t: t, list: list, deco: deco });
  };
  var slash = function (job) {
    if (!job) { prev = null; return; } var t = job.t, p = t.parentNode, first = true; deco = job.deco;
    var made = job.list.map(function (o) { if (o.gap != null) { prev = null; first = false; return d.createTextNode(o.gap); } var x = unit(o.w, o.width); x.was = o; if (first && prev) glue.push([prev, x]); first = false; prev = x; return x.u; });
    made.forEach(function (n) { p.insertBefore(n, t); }); p.removeChild(t);
    back.push(function () { var x = made.filter(function (n) { return n.parentNode; })[0]; if (x) x.parentNode.insertBefore(t, x); made.forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); }); });
  };
  var go = function (box) {
    var c0 = cs(box), row = /flex|grid/.test(c0.display), was = deco, line = c0.textDecorationLine;
    if (line && line !== 'none') { // подчёркивание едет вместе со словом, а под пробелами его пока нет
      deco = [line, c0.textDecorationStyle, c0.textDecorationColor, /px/.test(c0.textDecorationThickness) ? c0.textDecorationThickness : ''].join(' '); if (!still) { var old = box.style.textDecorationColor; box.style.textDecorationColor = 'transparent'; back.push(function () { box.style.textDecorationColor = old; if (!box.getAttribute('style')) box.removeAttribute('style'); }); }
    }
    slice(box.childNodes).forEach(function (n) {
      if (n.nodeType === 3) {
        if (!n.data.trim()) { stop(); return; }
        if (row) { var s = span(''); box.insertBefore(s, n); s.appendChild(n); stop(); back.push(function () { box.insertBefore(n, s); box.removeChild(s); }); } // в ряду кнопки каждый кусок стал бы отдельным элементом
        words(n); if (row) stop(); return;
      }
      if (n.nodeType !== 1 || /^(SCRIPT|STYLE|TEMPLATE)$/.test(n.tagName)) return; if (n.tagName === 'BR' || n.tagName === 'WBR') { stop(); return; }
      var c = cs(n), show = c.display; if (show === 'none') return;
      if (clipped(c) && show === 'inline') { var g = span(BOX); box.insertBefore(g, n); g.appendChild(n); jobs.push({ own: { u: g, list: [g] } }); back.push(function () { box.insertBefore(n, g); box.removeChild(g); }); return; }
      if (!n.textContent.trim() || /^inline-|^ruby/.test(show) || n.namespaceURI !== d.documentElement.namespaceURI) { jobs.push({ own: { u: n, list: [n] } }); return; } // значок, картинка, плашка: целиком
      if (show !== 'inline' && show !== 'contents') stop(); go(n); if (show !== 'inline' && show !== 'contents') stop();
    }); deco = was;
  };
  go(el); deco = ''; jobs.forEach(function (j) { if (j && j.own) { units.push(j.own); prev = null; } else slash(j); });
  // «<b>слово</b>,»: запятая не должна уехать на новую строку
  glue.forEach(function (g) {
    var a = g[0].u, b = g[1].u, up = a.parentNode; while (!up.contains(b)) up = up.parentNode;
    var top = function (x) { while (x.parentNode !== up) x = x.parentNode; return x; }, A = top(a), B = top(b);
    var alone = function (T, u, after) { // отделяет слово от остальной выделенной фразы
      if (T === u || T.vsNo || T.childNodes.length < 2) return T; if (u.parentNode !== T || T.tagName === 'A') return null;
      var c = T.cloneNode(false); c.removeAttribute('id'); up.insertBefore(c, after ? T.nextSibling : T); c.appendChild(u); back.push(function () { T.insertBefore(u, after ? null : T.firstChild); if (c.parentNode) c.parentNode.removeChild(c); }); return c;
    };
    if (A.tagName === 'A' && A !== a && a.parentNode === A && B === b) { // ссылку на части не делим: знак после неё на время переезжает внутрь
      var look = cs(up), next0 = b.nextSibling, pair = span('white-space:nowrap'); ['color', 'fontWeight', 'fontStyle', 'fontSize', 'fontFamily'].forEach(function (k) { b.style[k] = look[k]; }); b.style.textDecoration = 'none';
      A.insertBefore(pair, a); pair.appendChild(a); pair.appendChild(b); back.push(function () { A.insertBefore(a, pair); up.insertBefore(b, next0 && next0.parentNode === up ? next0 : A.nextSibling); A.removeChild(pair); }); return;
    }
    A = alone(A, a, true); if (!A) return; B = alone(B, b, false); if (!B) return;
    if (A.vsNo) { var next = B.nextSibling; A.appendChild(B); back.push(function () { up.insertBefore(B, next && next.parentNode === up ? next : A.nextSibling); }); return; }
    var no = span('white-space:nowrap'); no.vsNo = true; up.insertBefore(no, A); no.appendChild(A); no.appendChild(B); back.push(function () { while (no.firstChild) up.insertBefore(no.firstChild, no); up.removeChild(no); });
  });
  // без кернинга строка чуть шире: если слово из-за этого перескочило, ужимаем пробелы на доли пикселя
  var jumped = function () { var a = null, b = null; return units.some(function (x) { if (!x.was || x.was.y == null) return false; var q = x.u.getBoundingClientRect(), y = (q.top + q.bottom) / 2, bad = a && (Math.abs(x.was.y - a.y) > x.was.h * 0.6) !== (Math.abs(y - b) > x.was.h * 0.6); a = x.was; b = y; return bad; }); };
  if (jumped()) { var ws = el.style.wordSpacing, had = el.hasAttribute('style'), base = parseFloat(cs(el).wordSpacing) || 0; [-0.4, -0.8, -1.4, -2.2, -3.2, 0.5, 1].some(function (v) { el.style.wordSpacing = base + v + 'px'; return !jumped(); }) || (el.style.wordSpacing = ws); back.push(function () { el.style.wordSpacing = ws; if (!had && !el.getAttribute('style')) el.removeAttribute('style'); }); }
  if (by === 'line') {
    var bottom = -1e9, line = null, rects = units.map(function (x) { return x.u.getBoundingClientRect(); });
    units.forEach(function (x, i) { var r = rects[i]; if (!line || r.top + r.height / 2 > bottom) { line = []; line.box = [r.left, r.right, r.top, r.bottom]; groups.push(line); bottom = r.bottom; } var b = line.box; b[0] = Math.min(b[0], r.left); b[1] = Math.max(b[1], r.right); b[3] = Math.max(b[3], r.bottom); x.list.forEach(function (t) { line.push(t); t.vsAt = [r.left, r.top]; }); });
    // строка крутится и растёт как одно целое, вокруг своей середины
    groups.forEach(function (l) { l.forEach(function (t) { t.vsWas = t.style.transformOrigin; t.style.transformOrigin = ((l.box[0] + l.box[1]) / 2 - t.vsAt[0]) + 'px ' + ((l.box[2] + l.box[3]) / 2 - t.vsAt[1]) + 'px'; }); });
    back.push(function () { groups.forEach(function (l) { l.forEach(function (t) { t.style.transformOrigin = t.vsWas; }); }); });
  } else units.forEach(function (x) { x.list.forEach(function (t) { groups.push([t]); }); });
  el.vsFull = full;
  return { groups: groups, by: by, undo: function () { back.reverse().forEach(function (f) { f(); }); back = []; delete el.vsFull; } };
}
function vsText(el, f) {
  var p = f.p || {}, has = function (k) { return p[k] != null && p[k] !== ''; }, s = vsSplit(el, f.by || 'word', f.mask, f.run === 'scroll'), n = s.groups.length, d = Math.max(1, +f.d || 600), k = { offset: 0 }, wait = f.run === 'scroll' ? 0 : +f.delay || 0;
  var step = Math.min(f.stagger == null || f.stagger === '' ? 40 : +f.stagger, f.run === 'scroll' ? 1e9 : 3000 / n), runs = [], ended = false; // длинный текст появляется не дольше трёх секунд
  if (has('o')) k.opacity = +p.o; if (has('b')) k.filter = 'blur(' + +p.b + 'px)'; if (has('s')) k.scale = String(+p.s); if (has('r')) k.rotate = +p.r + 'deg';
  if (f.mask) k.translate = (+p.x || 0) + 'px ' + (+p.y < 0 ? '-130%' : '130%'); else if (has('x') || has('y')) k.translate = (+p.x || 0) + 'px ' + (+p.y || 0) + 'px';
  var place = s.groups.map(function (g, i) { return f.from === 'end' ? n - 1 - i : f.from === 'center' ? Math.abs(i - (n - 1) / 2) - (n % 2 ? 0 : 0.5) : i; });
  if (f.from === 'random') for (var i = n - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = place[i]; place[i] = place[j]; place[j] = t; }
  var total = wait + Math.max.apply(null, place) * step + d;
  s.groups.forEach(function (g, i) { g.forEach(function (x) { var a = x.animate([k], { delay: wait + place[i] * step, duration: d, easing: f.ease || 'cubic-bezier(.2,.8,.2,1)', fill: 'both' }); if (f.run === 'scroll') a.pause(); runs.push(a); }); });
  var me = { total: total, runs: runs, seek: function (v) { runs.forEach(function (a) { a.currentTime = Math.max(0, Math.min(1, v)) * total; }); }, stop: function () { if (ended) return; ended = true; runs.forEach(function (a) { a.cancel(); }); s.undo(); if (me.end) me.end(); } };
  if (f.run !== 'scroll') Promise.all(runs.map(function (a) { return a.finished; })).then(me.stop, function () {});
  return me;
}
// Freehold: поведение опубликованного сайта (меню, вкладки, слайдер, лайтбокс, анимации)
(function () {
  'use strict';
  var d = document, all = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };
  var ruS = /^ru/.test(d.documentElement.lang);
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Переключатель режима переменных, например тёмной темы
  all('[data-mode-set]').forEach(function (b) {
    var root = d.documentElement, to = b.getAttribute('data-mode-set'), on = function () { return root.getAttribute('data-mode') === to || (!root.hasAttribute('data-mode') && b.hasAttribute('data-mode-dark') && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches); };
    var mark = function () { b.setAttribute('aria-pressed', on()); };
    mark(); if (b.tagName !== 'BUTTON') { b.setAttribute('role', 'button'); if (!b.hasAttribute('href')) b.tabIndex = 0; }
    var go = function (e) {
      e.preventDefault(); var m = on() ? 'base' : to; root.setAttribute('data-mode', m);
      try { localStorage.setItem('vs-mode', m); } catch (x) { /* хранилище закрыто */ }
      all('[data-mode-set]').forEach(function (x) { x.setAttribute('aria-pressed', root.getAttribute('data-mode') === x.getAttribute('data-mode-set')); });
    };
    b.addEventListener('click', go); b.addEventListener('keydown', function (e) { if (b.tagName !== 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) go(e); });
  });
  // Меню
  all('.vs-nav').forEach(function (nav) {
    var b = nav.querySelector('.vs-nav-btn');
    if (!b) return;
    var set = function (v) { nav.classList.toggle('open', v); b.setAttribute('aria-expanded', v); };
    set(false);
    b.addEventListener('click', function () { set(!nav.classList.contains('open')); });
    all('.vs-nav-menu a', nav).forEach(function (a) { a.addEventListener('click', function () { set(false); }); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') set(false); });
  });
  // Выпадающие списки
  all('.vs-drop').forEach(function (x) {
    var b = x.querySelector('.vs-drop-btn'), menu = x.closest('.vs-nav-menu'), list = x.querySelector('.vs-drop-list');
    var set = function (v) { x.classList.toggle('open', v); b.setAttribute('aria-expanded', v); };
    set(false);
    b.addEventListener('click', function () { set(!x.classList.contains('open')); });
    // в свёрнутом меню список раздвигает пункты: щелчок по соседнему пункту его не закрывает, чтобы меню не прыгало под пальцем
    d.addEventListener('click', function (e) { if (x.contains(e.target) ? menu && e.target.closest('a') : !(menu && menu.contains(e.target) && !e.target.closest('a') && getComputedStyle(list).position === 'static')) set(false); });
    x.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (x.classList.contains('open')) e.stopPropagation(); set(false); b.focus(); } });
  });
  // Выбор языка
  all('.vs-langs details').forEach(function (x) { d.addEventListener('click', function (e) { if (!x.contains(e.target)) x.open = false; }); x.addEventListener('keydown', function (e) { if (e.key === 'Escape') { x.open = false; x.querySelector('summary').focus(); } }); });
  // Вкладки
  all('.vs-tabs').forEach(function (t) {
    var own = function (s) { return all(s, t).filter(function (x) { return x.closest('.vs-tabs') === t; }); };
    var tabs = own('.vs-tab'), panes = own('.vs-pane');
    var go = function (i) {
      tabs.forEach(function (b, j) { b.classList.toggle('on', i === j); b.setAttribute('aria-selected', i === j); b.tabIndex = i === j ? 0 : -1; });
      panes.forEach(function (p, j) { p.classList.toggle('on', i === j); });
    };
    tabs.forEach(function (b, i) {
      b.addEventListener('click', function () { go(i); });
      b.addEventListener('keydown', function (e) {
        var k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (k) { var n = (i + k + tabs.length) % tabs.length; go(n); tabs[n].focus(); }
      });
    });
    go(0);
  });
  // Слайдер. Ширину слайда задаёт его класс: на экране может быть и один слайд, и несколько
  all('.vs-slider').forEach(function (s) {
    var tr = s.querySelector('.vs-track'), kids = Array.prototype.slice.call(tr.children), n = kids.length, dots = all('.vs-dot', s), cur = 0, last = 0;
    if (!n) return;
    var left = function (i) { return kids[i].offsetLeft - kids[0].offsetLeft; }, max = function () { return tr.scrollWidth - tr.clientWidth; };
    var go = function (i) { cur = i < 0 ? last : i > last ? 0 : i; tr.scrollTo({ left: left(cur), behavior: calm ? 'auto' : 'smooth' }); };
    var mark = function () {
      var x = tr.scrollLeft, i = 0; while (i < last && Math.abs(left(i + 1) - x) <= Math.abs(left(i) - x)) i++;
      cur = x >= max() - 2 ? last : i;
      dots.forEach(function (d, j) { d.classList.toggle('on', j === cur); });
    };
    var size = function () { // последний слайд, до которого можно долистать
      last = 0; while (last < n - 1 && left(last) < max() - 2) last++;
      dots.forEach(function (d, j) { d.hidden = j > last; }); s.classList.toggle('vs-still', !last); mark();
    };
    tr.addEventListener('scroll', mark, { passive: true }); addEventListener('resize', size); addEventListener('load', size); size();
    if (window.ResizeObserver) new ResizeObserver(size).observe(tr); // картинки догрузились: у ленты появились высота и прокрутка
    s.querySelector('.vs-prev').addEventListener('click', function () { go(cur - 1); });
    s.querySelector('.vs-next').addEventListener('click', function () { go(cur + 1); });
    dots.forEach(function (x, j) { x.addEventListener('click', function () { go(j); }); });
    var auto = Number(s.getAttribute('data-auto')) * 1000, stop = false;
    ['pointerenter', 'focusin'].forEach(function (e) { s.addEventListener(e, function () { stop = true; }); });
    ['pointerleave', 'focusout'].forEach(function (e) { s.addEventListener(e, function () { stop = false; }); });
    if (auto && !calm) setInterval(function () { if (!stop && !d.hidden && last) go(cur + 1); }, auto);
  });
  // Список по частям: сначала N карточек, кнопка показывает следующие N. Без скриптов видны все
  all('[data-more]').forEach(function (list) {
    var step = parseInt(list.getAttribute('data-more'), 10), kids = Array.prototype.slice.call(list.children), shown = step, box = list.parentElement, b = null;
    while (box && !(b = box.querySelector('[data-more-btn]'))) box = box.parentElement;
    if (!b || !(step > 0)) return;
    var draw = function () { kids.forEach(function (k, i) { if (i < shown) k.style.removeProperty('display'); else k.style.setProperty('display', 'none', 'important'); }); if (shown >= kids.length) b.style.setProperty('display', 'none', 'important'); dispatchEvent(new Event('resize')); };
    var next = function (e) {
      e.preventDefault(); var from = shown; shown += step; draw();
      kids.slice(from, shown).forEach(function (k, i) { if (!calm) k.animate([{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }], { duration: 500, delay: i * 80, easing: 'ease-out', fill: 'backwards' }); });
      var f = kids[from] && (kids[from].matches('a[href],button') ? kids[from] : kids[from].querySelector('a[href],button')); if (f) f.focus({ preventScroll: true });
    };
    if (b.tagName !== 'BUTTON') { b.setAttribute('role', 'button'); b.tabIndex = 0; b.addEventListener('keydown', function (e) { if (e.key === ' ' || (e.key === 'Enter' && !b.hasAttribute('href'))) next(e); }); }
    b.addEventListener('click', next); draw();
    list.vsMore = function (l) { all(':scope>*', list).forEach(function (k) { k.style.setProperty('display', 'none', 'important'); }); kids = l; shown = step; b.style.removeProperty('display'); draw(); };
  });
  // Фильтр и сортировка списка: кнопки [data-filter] и <select data-sort> рядом со списком
  all('[data-filter-by],[data-sort-by]').forEach(function (list) {
    var kids = Array.prototype.slice.call(list.children), pick = '', order = 0;
    var near = function (s) { for (var p = list.parentElement; p; p = p.parentElement) { var x = p.querySelector(s); if (x) return x; } return null; };
    var val = function (k) { return k.getAttribute('data-s') || ''; }, num = function (x) { return x !== '' && !isNaN(x); };
    var draw = function () {
      var l = kids.slice(); // пустые значения всегда в конце
      if (order) l.sort(function (a, b) { var x = val(a), y = val(b); if (!x || !y) return x ? -1 : y ? 1 : 0; return (order === 1 ? 1 : -1) * (num(x) && num(y) ? x - y : x.localeCompare(y)); });
      l.forEach(function (k) { list.appendChild(k); });
      var on = l.filter(function (k) { return !pick || JSON.parse(k.getAttribute('data-f') || '[]').indexOf(pick) >= 0; });
      if (list.vsMore) return list.vsMore(on);
      l.forEach(function (k) { if (on.indexOf(k) >= 0) k.style.removeProperty('display'); else k.style.setProperty('display', 'none', 'important'); }); dispatchEvent(new Event('resize'));
    };
    var box = list.hasAttribute('data-filter-by') && near('[data-filters]'), sel = list.hasAttribute('data-sort-by') && near('select[data-sort]'), chips = box ? all('[data-filter]', box) : [];
    chips.forEach(function (b) {
      var go = function (e) { e.preventDefault(); pick = b.getAttribute('data-filter'); chips.forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); draw(); };
      if (b.tagName !== 'BUTTON') { b.setAttribute('role', 'button'); b.tabIndex = 0; b.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') go(e); }); } b.addEventListener('click', go);
    });
    if (sel) { sel.addEventListener('change', function () { order = sel.selectedIndex; draw(); }); sel.selectedIndex = 0; }
  });
  // Миниатюры меняют большое фото: ближайшую картинку вне списка. Она сама становится первой миниатюрой
  all('[data-swap]').forEach(function (list) {
    var main = null, p = list.parentElement; while (p && !main) { main = all('img', p).filter(function (i) { return !list.contains(i); })[0]; if (!main) p = p.parentElement; }
    if (!main || !list.children.length) return;
    var src = main.getAttribute('src'), has = all('img', list).some(function (i) { return i.getAttribute('src') === src; });
    if (!has) { var c = list.children[0].cloneNode(true), ci = c.matches('img') ? c : c.querySelector('img'); if (ci) { ci.src = src; if (main.srcset) ci.srcset = main.srcset; else ci.removeAttribute('srcset'); ci.alt = main.alt; list.prepend(c); } }
    var l = all('img', list), n = p.querySelector('[data-swap-count]');
    var show = function (k) {
      l.forEach(function (x, j) { x.setAttribute('aria-pressed', j === k); }); if (n) n.textContent = (k + 1) + ' / ' + l.length;
      if (k || main.getAttribute('src') !== l[0].getAttribute('src')) { main.src = l[k].getAttribute('src'); if (l[k].srcset) main.srcset = l[k].srcset; else main.removeAttribute('srcset'); main.alt = l[k].alt; }
    };
    l.forEach(function (i, k) { i.setAttribute('role', 'button'); i.tabIndex = 0; if (!i.alt) i.setAttribute('aria-label', (ruS ? 'Фото ' : 'Photo ') + (k + 1)); i.addEventListener('click', function (e) { e.preventDefault(); show(k); }); i.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); show(k); } }); });
    show(Math.max(0, l.findIndex(function (i) { return i.getAttribute('src') === src; })));
  });
  // Лайтбокс: картинка или видео. В слайдере открытое окно тоже листается
  var ru = /^ru/.test(d.documentElement.lang);
  function media(a) {
    var src = a.getAttribute('data-lightbox') || '', name = a.getAttribute('aria-label') || '', m;
    var yt = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/.exec(src), vm = /vimeo\.com\/(?:video\/)?(\d+)/.exec(src);
    if (yt || vm) {
      m = d.createElement('iframe'); m.src = yt ? 'https://www.youtube-nocookie.com/embed/' + yt[1] + '?autoplay=1&rel=0' : 'https://player.vimeo.com/video/' + vm[1] + '?autoplay=1';
      m.title = name; m.allow = 'autoplay; fullscreen; picture-in-picture'; m.allowFullscreen = true; m.referrerPolicy = 'strict-origin-when-cross-origin';
    } else if (/\.(mp4|webm|mov|m4v)([?#]|$)/i.test(src)) { m = d.createElement('video'); m.src = src; m.controls = m.autoplay = m.playsInline = true; } else { m = d.createElement('img'); m.src = src; m.alt = name; }
    return m;
  }
  all('[data-lightbox]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      var box = a.closest('.vs-slider'), set = box ? all('[data-lightbox]', box) : [a], i = set.indexOf(a), o = d.createElement('dialog'), now = null;
      var show = function (k) { i = (k + set.length) % set.length; var m = media(set[i]); if (now) now.replaceWith(m); else o.prepend(m); now = m; };
      var add = function (cls, sign, label, fn) { var x = d.createElement('button'); x.type = 'button'; x.className = cls; x.textContent = sign; x.setAttribute('aria-label', label); x.addEventListener('click', fn); o.append(x); return x; };
      o.className = 'vs-light'; show(i);
      add('vs-light-x', '×', ru ? 'Закрыть' : 'Close', function () { o.close(); }).autofocus = true;
      if (set.length > 1) {
        add('vs-light-prev', '‹', ru ? 'Назад' : 'Previous', function () { show(i - 1); }); add('vs-light-next', '›', ru ? 'Вперёд' : 'Next', function () { show(i + 1); });
        o.addEventListener('keydown', function (ev) { if (ev.key === 'ArrowLeft') show(i - 1); if (ev.key === 'ArrowRight') show(i + 1); });
      }
      d.body.append(o); o.showModal();
      o.addEventListener('click', function (ev) { if (ev.target === o) o.close(); });
      o.addEventListener('close', function () { o.remove(); a.focus({ preventScroll: true }); });
    });
  });
  // Окна и подсказки. Ищем ближайшее: в повторяющихся карточках у каждой своё
  (function () {
    var near = function (el, id) { for (var p = el.parentElement; p; p = p.parentElement) { var m = p.querySelector('[data-m="' + id + '"]'); if (m) return m; } return null; };
    var esc = function (e) { return e.key === 'Escape'; }, press = function (el, fn) {
      if (!/^(A|BUTTON|INPUT|SUMMARY)$/.test(el.tagName) || (el.tagName === 'A' && !el.hasAttribute('href'))) { el.tabIndex = 0; el.addEventListener('keydown', function (e) { if (e.target === el && (e.key === 'Enter' || e.key === ' ')) fn(e); }); }
      if (el.tagName !== 'BUTTON') el.setAttribute('role', 'button'); el.addEventListener('click', fn);
    };
    var openBox = function (m, from) {
      if (m.open) return; m._from = from || null; m.showModal(); m.scrollTop = 0; dispatchEvent(new Event('resize'));
    };
    all('dialog[data-m]').forEach(function (m) {
      var down = false, out = function (e) { var r = m.getBoundingClientRect(); return e.target === m && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
      m.addEventListener('pointerdown', function (e) { down = out(e); }); m.addEventListener('click', function (e) { if (down && out(e)) m.close(); down = false; });
      all('.vs-x', m).forEach(function (x) { if (x.closest('dialog') === m) x.addEventListener('click', function () { m.close(); }); });
      m.addEventListener('close', function () { all('iframe[src]', m).forEach(function (f) { f.src = f.src; }); all('video', m).forEach(function (v) { v.pause(); }); });
      m.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href*="#"]'); if (a && !a.hasAttribute('data-open') && a.hash.length > 1 && a.pathname === location.pathname && a.host === location.host) m.close(); }); // ссылка на раздел этой же страницы
      var auto = m.getAttribute('data-auto'), key = 'vs-seen-' + m.getAttribute('data-m'), once = m.hasAttribute('data-once'), wait = (parseFloat(m.getAttribute('data-delay')) || 0) * 1000, done = false; if (!auto) return;
      try { if (once && localStorage.getItem(key)) return; } catch (x) { /* хранилище закрыто */ }
      var go = function () { if (done) return; if (d.querySelector('dialog[open]')) { setTimeout(go, 3000); return; } done = true; try { if (once) localStorage.setItem(key, '1'); } catch (x) { /* хранилище закрыто */ } openBox(m); };
      if (auto === 'leave') setTimeout(function () { d.documentElement.addEventListener('mouseleave', function (e) { if (e.clientY <= 0) go(); }); }, wait); else setTimeout(go, wait);
    });
    var byHash = function (h) { var id = ''; try { id = decodeURIComponent(h.slice(1)); } catch (x) { return null; } var m = id && d.getElementById(id); return m && m.matches('dialog[data-m]') ? m : null; };
    d.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href*="#"]'), m = a && !e.defaultPrevented && a.pathname === location.pathname && a.host === location.host && byHash(a.hash); if (m) { e.preventDefault(); openBox(m, a); } });
    if (byHash(location.hash)) openBox(byHash(location.hash));

    var rect = function (o) { // абзац занимает всю колонку: подсказка нужна у самих слов
      if (!/^(P|H[1-6])$/.test(o.tagName)) return o.getBoundingClientRect(); var g = d.createRange(); g.selectNodeContents(o); var r = g.getBoundingClientRect(); return r.width ? r : o.getBoundingClientRect();
    };
    var now = null, put = function () {
      if (!now) return; var p = now.p, r = rect(now.o), W = d.documentElement.clientWidth, H = innerHeight, w = p.offsetWidth, h = p.offsetHeight, g = parseFloat(p.getAttribute('data-gap')) || 0, s = p.getAttribute('data-place');
      var room = { top: r.top, bottom: H - r.bottom, left: r.left, right: W - r.right }, need = s === 'top' || s === 'bottom' ? h + g : w + g, back = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }[s];
      if (room[s] < need && room[back] > room[s]) s = back;
      var x = s === 'left' ? r.left - w - g : s === 'right' ? r.right + g : r.left + (r.width - w) / 2, y = s === 'top' ? r.top - h - g : s === 'bottom' ? r.bottom + g : r.top + (r.height - h) / 2;
      p.style.left = Math.max(8, Math.min(x, W - w - 8)) + 'px'; p.style.top = Math.max(8, Math.min(y, H - h - 8)) + 'px';
    };
    var hide = function (focus) { if (!now) return; var n = now; now = null; clearTimeout(n.t); if (n.p.hidePopover) try { n.p.hidePopover(); } catch (x) { /* уже закрыта */ } n.p.classList.remove('vs-on'); n.o.setAttribute('aria-expanded', 'false'); if (focus) n.o.focus(); };
    var show = function (p, o, hover) { if (now && now.p === p && now.o === o) return; hide(); now = { p: p, o: o, hover: hover }; p.classList.add('vs-on'); if (p.showPopover) try { p.showPopover(); } catch (x) { /* уже открыта */ } o.setAttribute('aria-expanded', 'true'); put(); };
    addEventListener('scroll', put, { passive: true, capture: true }); addEventListener('resize', put);
    d.addEventListener('pointerdown', function (e) { if (now && !now.p.contains(e.target) && !now.o.contains(e.target)) hide(); });
    d.addEventListener('keydown', function (e) { if (esc(e) && now) { e.preventDefault(); hide(!now.hover); } });
    all('[data-shut]').forEach(function (x) { press(x, function (e) { var box = x.closest('dialog,.vs-pop'); if (!box) return; if (!x.matches('a[href]:not([href="#"])')) e.preventDefault(); if (box.tagName === 'DIALOG') box.close(); else hide(true); }); });
    all('[data-open]').forEach(function (o, i) {
      var p = near(o, o.getAttribute('data-open')); if (!p) return;
      if (p.tagName === 'DIALOG') { o.setAttribute('aria-haspopup', 'dialog'); press(o, function (e) { e.preventDefault(); openBox(p, o); }); return; }
      if (!p.id) p.id = 'vs-pop-' + i; o.setAttribute('aria-expanded', 'false');
      if (o.getAttribute('data-on') !== 'hover') { press(o, function (e) { e.preventDefault(); if (now && now.p === p && now.o === o) hide(); else show(p, o); }); return; }
      o.setAttribute('aria-describedby', p.id); if (!/^(A|BUTTON|INPUT)$/.test(o.tagName)) o.tabIndex = 0; if (!p.querySelector('a,button,input')) p.setAttribute('role', 'tooltip');
      var t, over = function (e) { if (e.pointerType === 'touch') return; clearTimeout(t); t = setTimeout(function () { show(p, o, true); }, 90); }, off = function (e) { if (e.pointerType === 'touch') return; clearTimeout(t); t = setTimeout(function () { if (now && now.p === p && now.o === o) hide(); }, 160); };
      o.addEventListener('pointerenter', over); o.addEventListener('pointerleave', off); p.addEventListener('pointerenter', function () { if (now && now.o === o) clearTimeout(t); }); p.addEventListener('pointerleave', off);
      o.addEventListener('focus', function () { if (o.matches(':focus-visible')) show(p, o, true); }); o.addEventListener('blur', function (e) { if (!p.contains(e.relatedTarget)) off({}); });
      o.addEventListener('click', function (e) { if (o.matches('a[href="#"]')) e.preventDefault(); if (e.pointerType === 'touch' || e.pointerType === 'pen') { if (now && now.o === o) hide(); else { if (o.matches('a[href]')) e.preventDefault(); show(p, o, true); } } });
    });
  })();
  //#hosted
  // Счётчики: сразу, а если на сайте есть баннер cookie — только после согласия. На компьютере автора не считаем
  (function () {
    var s = window.vsStats || {}, bar = d.querySelector('.vs-cookie'), KEY = 'vs-consent', w = window, on = {}, told = false, mine = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname), YEAR = 31536e6;
    var kinds = bar ? (bar.getAttribute('data-kinds') || '').split(' ').filter(Boolean) : [];
    var get = function () { // что посетитель уже решил. Через год спросим снова
      try { var v = localStorage.getItem(KEY); if (v === 'yes') return { yes: ['stat', 'ads'], no: [] }; if (v === 'no') return { yes: [], no: ['stat', 'ads', 'media'] }; v = JSON.parse(v); return v && v.yes && v.no && Date.now() - v.t < YEAR ? v : null; } catch (x) { return null; }
    };
    var said = get(), can = function (k) { return !bar || k === 'need' || !!said && said.yes.indexOf(k) >= 0; };
    var load = function (u) { var e = d.createElement('script'); e.async = true; e.src = u; d.head.appendChild(e); };
    var own = function (id) { return all('script').some(function (x) { return x.type !== 'text/plain' && !/vsStats/.test(x.textContent) && (x.src + x.textContent).indexOf(id) >= 0; }); }; // этот же счётчик уже стоит в коде сайта: второй раз не подключаем
    var tell = function () { // Consent Mode: говорим Google, что разрешили
      var a = can('ads') ? 'granted' : 'denied'; w.gtag('consent', told ? 'update' : 'default', { ad_storage: a, ad_user_data: a, ad_personalization: a, analytics_storage: can('stat') ? 'granted' : 'denied' }); told = true;
    };
    var run = function () {
      if (!mine) {
        var ga = s.ga && can('stat'), gtm = s.gtm && (can('stat') || can('ads'));
        if (ga || gtm) { w.dataLayer = w.dataLayer || []; if (ga || bar) w.gtag = w.gtag || function () { w.dataLayer.push(arguments); }; if (bar) tell(); }
        if (ga && !on.ga) { on.ga = 1; if (!own(s.ga)) { w.gtag('js', new Date()); w.gtag('config', s.ga); load('https://www.googletagmanager.com/gtag/js?id=' + s.ga); } }
        if (gtm && !on.gtm) { on.gtm = 1; if (!own(s.gtm)) { w.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' }); load('https://www.googletagmanager.com/gtm.js?id=' + s.gtm); } }
        if (s.fb && can('ads') && !on.fb) { on.fb = 1; if (!own(s.fb)) { if (!w.fbq) { var q = w.fbq = function () { if (q.callMethod) q.callMethod.apply(q, arguments); else q.queue.push(arguments); }; w._fbq = q; q.push = q; q.loaded = true; q.version = '2.0'; q.queue = []; } w.fbq('init', s.fb); w.fbq('track', 'PageView'); load('https://connect.facebook.net/en_US/fbevents.js'); } }
      }
      // свой код: <script type="text/plain" data-consent="stat"> оживает после согласия
      all('script[data-consent]').forEach(function (x) { if (!can(x.getAttribute('data-consent')) || (mine && x.hasAttribute('data-tracker'))) return; var e = d.createElement('script'); Array.prototype.forEach.call(x.attributes, function (a) { if (!/^(type|data-consent|data-tracker)$/.test(a.name)) e.setAttribute(a.name, a.value); }); e.text = x.textContent; x.parentNode.replaceChild(e, x); });
      all('iframe[data-consent]').forEach(function (f) { if (can('media')) show(f); });
    };
    var show = function (f) { var u = f.getAttribute('data-src'), box = f.vsBox; if (!u) return; f.vsBox = null; f.removeAttribute('data-src'); f.removeAttribute('data-consent'); if (box != null) f.setAttribute('sandbox', box); f.removeAttribute('srcdoc'); f.src = u; };
    var wait = function (f) { // пока согласия нет, на месте видео или карты — пояснение и кнопка: она откроет только это окно
      var u = f.getAttribute('data-src'), host = '', safe = function (t) { return String(t || '').replace(/[&<>"]/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }; try { host = new URL(u, location.href).hostname.replace(/^www\./, '').replace('youtube-nocookie.com', 'youtube.com'); } catch (x) { /* странный адрес */ }
      if (f.hasAttribute('sandbox')) { f.vsBox = f.getAttribute('sandbox'); f.removeAttribute('sandbox'); }
      f.addEventListener('load', function () { var b = null; try { b = f.hasAttribute('data-src') && f.contentDocument.querySelector('button'); } catch (x) { /* уже чужой сайт */ } if (b) b.onclick = function () { show(f); f.focus(); }; });
      f.setAttribute('srcdoc', '<!DOCTYPE html><meta name="viewport" content="width=device-width"><style>body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;box-sizing:border-box;padding:16px;background:#f1f2f4;color:#1a1a1a;font:15px/1.45 system-ui,sans-serif;text-align:center}p{margin:0;max-width:34em}button{font:inherit;padding:9px 18px;border:1px solid;border-radius:8px;background:#fff;color:inherit;cursor:pointer}</style><p>' + safe((bar.getAttribute('data-wait') || '').replace('{host}', host)) + '</p><button type="button">' + safe(bar.getAttribute('data-show')) + '</button>');
    };
    var clean = function () { // отказ стирает то, что счётчики уже успели сохранить
      var names = []; if (s.ga && !can('stat')) w['ga-disable-' + s.ga] = true; else if (s.ga) w['ga-disable-' + s.ga] = false; if (!can('stat')) names.push(/^(_ga|_gid|_gat|_dc_gtm_|__utm)/); if (!can('ads')) names.push(/^(_fbp|_fbc|_gcl_|_gac_)/);
      d.cookie.split(/;\s*/).forEach(function (c) { var n = c.split('=')[0], h = location.hostname.split('.'); if (!names.some(function (r) { return r.test(n); })) return; var end = n + '=; path=/; max-age=0'; d.cookie = end; for (; h.length > 1; h.shift()) d.cookie = end + '; domain=.' + h.join('.'); });
    };
    var goal = function (name, ga, fb, more) { if (on.ga && w.gtag) w.gtag('event', ga, more || {}); if (on.gtm) w.dataLayer.push({ event: name }); if (on.fb && fb && w.fbq) w.fbq('track', fb); };
    d.addEventListener('vs:sent', function (e) { goal('form_sent', 'generate_lead', 'Lead', { form_name: e.detail.form }); });
    d.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href^="tel:"],a[href^="mailto:"]'); if (a) { var t = /^tel:/.test(a.getAttribute('href')) ? 'phone_click' : 'email_click'; goal(t, t, 'Contact'); } });
    var ready = function (fn) { if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', fn); else fn(); }; // код перед </body> стоит ниже этого файла: ждём и его
    if (!bar) return ready(run);
    ready(function () { run(); all('iframe[data-consent]').forEach(wait); });
    var ask = function (more) { all('.vs-kinds', bar).forEach(function (x) { x.hidden = !more; }); all('[data-cookie]', bar).forEach(function (b) { var k = b.getAttribute('data-cookie'); if (k === 'pick') b.hidden = more; if (k === 'save') b.hidden = !more; }); };
    if (!said || !kinds.every(function (k) { return said.yes.concat(said.no).indexOf(k) >= 0; })) bar.hidden = false;
    all('[data-cookie]', bar).forEach(function (b) { b.addEventListener('click', function () {
      var v = b.getAttribute('data-cookie'), boxes = all('.vs-kinds input', bar), had = said ? said.yes : [], yes;
      if (v === 'pick') { boxes.forEach(function (x) { x.checked = had.indexOf(x.value) >= 0; }); ask(true); if (boxes[0]) boxes[0].focus(); return; }
      yes = v === 'yes' ? kinds : v === 'save' ? boxes.filter(function (x) { return x.checked; }).map(function (x) { return x.value; }) : [];
      said = { v: 2, yes: yes, no: (v === 'no' ? ['stat', 'ads', 'media'] : kinds).filter(function (k) { return yes.indexOf(k) < 0; }), t: Date.now() };
      try { localStorage.setItem(KEY, JSON.stringify(said)); } catch (x) { /* хранилище закрыто */ }
      bar.hidden = true; ask(false); clean(); if (had.some(function (k) { return yes.indexOf(k) < 0; })) location.reload(); else run(); // то, что уже загрузилось, убирает только перезагрузка
    }); });
    d.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href="#cookies"]'); if (a) { e.preventDefault(); bar.hidden = false; bar.querySelector('button').focus(); } }); // ссылка «Настройки cookie» в подвале
  })();

  // У ссылки ещё нет адреса: страница не прыгает наверх. Если адрес поставил свой скрипт, ссылка работает
  d.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[data-void]'); if (a && a.getAttribute('href') === '#') e.preventDefault(); });

  // Формы: «Спасибо» только после ответа обработчика { ok: true }. Иначе форма остаётся заполненной, а под ней видна причина
  var sendForm = function (f, to, signal) { // одна отправка: обработчик Freehold, HubSpot или вебхук. Обещание с true, если приняли
    var data = new FormData(f), plain = [], hub = new Map(); data.append('_page', location.href);
    data.forEach(function (v, k) { if (k[0] !== '_' && typeof v === 'string') plain.push([k, v]); });
    if (to.t === 'php' || to.t === 'relay') { var c = /(?:^|; )hubspotutk=([0-9a-f]{32})/.exec(d.cookie || ''); if (c) data.append('_hutk', c[1]); return fetch(to.u, { method: 'POST', body: data, headers: { Accept: 'application/json' }, signal: signal }).then(function (r) { return r.ok ? r.json() : null; }).then(function (r) { return !!r && r.ok === true; }); }
    if ((f.elements._hp || {}).value) return Promise.resolve(true); // ловушка для роботов
    if (to.t === 'hook') return fetch(to.u, { method: 'POST', body: new URLSearchParams(plain.concat([['form', (f.elements._form || {}).value || ''], ['page', location.href], ['sent_at', new Date().toISOString()]])), signal: signal }).then(function (r) { return r.ok; });
    plain.forEach(function (x) { var n = to.m[x[0]]; if (n && x[1]) hub.set(n, hub.has(n) ? hub.get(n) + ';' + x[1] : x[1]); }); if (!hub.size) return Promise.resolve(false);
    var u = /(?:^|; )hubspotutk=([0-9a-f]{32})/.exec(d.cookie || ''), ctx = { pageUri: location.href, pageName: d.title }; if (u) ctx.hutk = u[1];
    return fetch(to.u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Array.from(hub, function (x) { return { objectTypeId: '0-1', name: x[0], value: x[1] }; }), context: ctx }), signal: signal }).then(function (r) { return r.ok; });
  };
  all('form[data-success]').forEach(function (f) {
    var url = f.getAttribute('action') || '', list = f.getAttribute('data-to'), to = list ? JSON.parse(list) : /\/verstak-form\.php$/.test(url) ? [{ t: 'php', u: url }] : /^https:\/\/[^/]+\/f\/[\w-]+$/.test(url) && /\.workers\.dev\//.test(url) ? [{ t: 'relay', u: url }] : null;
    if (!to) return; // чужой сервис отвечает своей страницей
    var busy = false, note = null;
    var show = function (cls, text, role) { var m = d.createElement('div'); m.className = cls; m.setAttribute('role', role); m.tabIndex = -1; m.textContent = text; return m; };
    f.addEventListener('submit', function (e) {
      e.preventDefault(); if (busy) return; busy = true; f.setAttribute('aria-busy', 'true'); if (note) { note.remove(); note = null; }
      var ctl = window.AbortController ? new AbortController() : null, late = setTimeout(function () { if (ctl) ctl.abort(); }, 20000);
      Promise.all(to.map(function (x) { return Promise.resolve().then(function () { return sendForm(f, x, ctl ? ctl.signal : undefined); }).catch(function () { return false; }); })).then(function (r) {
        clearTimeout(late); busy = false; f.removeAttribute('aria-busy');
        if (r.indexOf(true) >= 0) { var m = show('vs-form-done', f.getAttribute('data-success'), 'status'); d.dispatchEvent(new CustomEvent('vs:sent', { detail: { form: (f.elements._form || {}).value || '' } })); f.replaceWith(m); m.focus({ preventScroll: true }); } else { note = show('vs-form-fail', f.getAttribute('data-fail'), 'alert'); f.append(note); }
      });
    });
  });

  //#end
  // Взаимодействия
  var KEYS = ['o', 'b', 's', 'r', 'x', 'y'], has = function (p, k) { return p && p[k] != null && p[k] !== ''; };
  // Свои свойства translate, scale и rotate складываются с transform из стилей, а не затирают его. Что не меняется, в кадр не попадает
  function frame(p, q) {
    var k = {}, on = function (x) { return has(p, x) || has(q, x); }, v = function (x, z) { return has(p, x) ? +p[x] : z; };
    if (on('o')) k.opacity = v('o', 1);
    if (on('b')) k.filter = 'blur(' + v('b', 0) + 'px)';
    if (on('x') || on('y')) k.translate = v('x', 0) + 'px ' + v('y', 0) + 'px';
    if (on('s')) k.scale = String(v('s', 1));
    if (on('r')) k.rotate = v('r', 0) + 'deg';
    return k;
  }
  function targets(el, f) {
    if (!f.target) return [el];
    if (f.target !== 'children') return all('.' + f.target, el.querySelector('.' + f.target) ? el : d);
    // у кого есть своя такая же анимация, того родитель не двигает
    return Array.prototype.filter.call(el.children, function (c) { return (c.getAttribute('data-fx') || '').indexOf('"on":"' + f.on + '"') < 0; });
  }
  function mid(e) { var r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }
  function start(el, t, f, mine) { // кадр, из которого элемент появляется. «Из центра» — из середины блока
    var k = frame(f.p); if (!f.gather || t === el) return k;
    var a = mid(el), b = mine || mid(t); k.translate = (a[0] - b[0] + (+(f.p || {}).x || 0)) + 'px ' + (a[1] - b[1] + (+(f.p || {}).y || 0)) + 'px'; return k;
  }
  function play(el, f, out, list) {
    return (list || targets(el, f)).map(function (t, i) {
      var k = out ? frame(f.p) : start(el, t, f); k.offset = out ? 1 : 0; t.style.removeProperty('visibility');
      return t.animate([k], { duration: +f.d || 600, delay: (+f.delay || 0) + i * (+f.stagger || 0), easing: f.ease || 'ease-out', fill: out ? 'forwards' : 'backwards' });
    });
  }
  function seen(el, fn) { new IntersectionObserver(function (es) { fn(es[es.length - 1].isIntersecting); }).observe(el); } // виден ли сейчас
  var LINE = [0, 0.01, 0.02, 0.03, 0.05, 0.07, 0.1, 0.15, 0.3];

  function onView(el, f) {
    var list = targets(el, f), hide = function (l) { l.forEach(function (t) { t.style.visibility = 'hidden'; }); }, inner = f.target && f.target !== 'children' && el.querySelector('.' + f.target);
    if (inner) hide(list);
    if (f.exit) { // приходит, когда блок виден на треть, и уходит, когда почти скрылся
      var gone = null, now = false, at = null;
      new IntersectionObserver(function (es) {
        var e = es[es.length - 1], h = e.intersectionRect.height, r = e.intersectionRatio;
        if (!now && e.isIntersecting && (r >= 0.29 || h > innerHeight * 0.3)) {
          now = true; el.classList.add('fx-on'); if (gone) gone.forEach(function (a) { a.cancel(); }); gone = null; at = list.map(mid).map(function (m) { var c = mid(el); return [m[0] - c[0], m[1] - c[1]]; }); play(el, f, false, list);
        } else if (now && r < 0.15 && h < innerHeight * 0.15) {
          now = false; gone = list.map(function (t, i) {
            var c = mid(el), k = start(el, t, f, at && [c[0] + at[i][0], c[1] + at[i][1]]); k.offset = 1;
            return t.animate([k], { duration: Math.max(250, (+f.d || 600) * 0.5), delay: i * Math.min(30, +f.stagger || 0), easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' });
          });
        }
      }, { threshold: LINE }).observe(el); return;
    }
    new IntersectionObserver(function (es, io) {
      es.forEach(function (e) {
        // высокий блок на телефоне может никогда не показаться на десятую часть: хватает и заметного куска экрана
        if (!e.isIntersecting || !(e.intersectionRatio >= 0.1 || e.intersectionRect.height > innerHeight * 0.15)) return;
        el.classList.add('fx-on'); if (!f.repeat) io.disconnect();
        if (f.repeat || f.gather || f.target !== 'children' || el.offsetHeight <= innerHeight) { play(el, f, false, list); return; }
        // список длиннее экрана: каждая карточка появляется, когда до неё долистали
        hide(list); var one = new IntersectionObserver(function (xs) { var l = xs.filter(function (x) { return x.isIntersecting; }).map(function (x) { one.unobserve(x.target); return x.target; }); if (l.length) play(el, f, false, l); }, { rootMargin: '0px 0px -8% 0px' });
        list.forEach(function (t) { one.observe(t); });
      });
    }, { threshold: LINE }).observe(el);
  }
  // Бесконечное движение. Складывается с появлением и со стилями, за экраном стоит
  function onLoop(el, f) {
    var p = f.p || {}, a = {}, b = {}, tr = function (q) { return 'translate(' + (+q.x || 0) + 'px,' + (+q.y || 0) + 'px) rotate(' + (+q.r || 0) + 'deg) scale(' + (has(q, 's') ? +q.s : 1) + ')'; };
    if (has(p, 'o')) { a.opacity = 1; b.opacity = +p.o; } if (has(p, 'b')) { a.filter = 'blur(0px)'; b.filter = 'blur(' + (+p.b) + 'px)'; }
    var run = []; targets(el, f).forEach(function (t, i) {
      var o = { duration: +f.d || 3000, delay: (+f.delay || 0) - i * (+f.stagger || 0), iterations: Infinity, direction: f.round ? 'normal' : 'alternate' };
      [[{ transform: tr({}), composite: 'add' }, { transform: tr(p), composite: 'add' }], [a, b]].forEach(function (k, j) { if (j ? !Object.keys(b).length : !['x', 'y', 'r', 's'].some(function (q) { return has(p, q); })) return; k[0].easing = f.ease || 'ease-in-out'; var x = t.animate(k, o); x.pause(); run.push(x); });
    });
    seen(el, function (v) { run.forEach(function (x) { if (v) x.play(); else x.pause(); }); });
  }
  // За курсором: элементы сдвигаются на разную глубину, пока мышь внутри секции
  function onMouse(el, f) {
    if (!window.matchMedia || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    var zone = el.closest('section') || el, list = targets(el, f), one = list.length < 2, k = +f.k || 20, goal = [0, 0], cur = [0, 0], raf = 0;
    var step = function () {
      cur = cur.map(function (c, i) { return c + (goal[i] - c) * 0.07; }); var far = Math.abs(goal[0] - cur[0]) + Math.abs(goal[1] - cur[1]) > 0.002; if (!far) cur = goal.slice();
      list.forEach(function (t, i) { var m = one ? k : k * (0.42 + (i % 3) * 0.29) * (i % 2 ? -1 : 1); t.style.translate = cur[0] || cur[1] ? (cur[0] * m).toFixed(2) + 'px ' + (cur[1] * m * 0.7).toFixed(2) + 'px' : ''; });
      raf = far ? requestAnimationFrame(step) : 0;
    }, go = function (x, y) { goal = [x, y]; if (!raf) raf = requestAnimationFrame(step); }, lim = function (v) { return Math.max(-1, Math.min(1, v)); };
    zone.addEventListener('pointermove', function (e) { if (e.pointerType !== 'mouse') return; var r = el.getBoundingClientRect(); go(lim((e.clientX - r.left - r.width / 2) / (r.width / 2)), lim((e.clientY - r.top - r.height / 2) / (r.height / 2))); }, { passive: true });
    zone.addEventListener('pointerleave', function () { go(0, 0); });
  }
  // Бегущая строка: дети повторяются, пока не заполнят экран, и едут по кругу
  function onMarquee(el, f) {
    var kids = Array.prototype.slice.call(el.children), box = el.parentElement, run = null, wide = 0, view = false, hold = false, k = +f.k || 60, back = !!f.back !== k < 0; if (!kids.length) return; // скорость с минусом — тоже обратный ход
    box.style.overflowX = 'hidden'; if (window.CSS && CSS.supports('overflow-x', 'clip')) box.style.overflowX = 'clip';
    var move = function () { if (run) { if (view && !hold) run.play(); else run.pause(); } };
    var build = function () {
      all('[data-copy]', el).forEach(function (x) { x.remove(); }); if (run) run.cancel(); wide = innerWidth; el.style.display = el.style.flexDirection = '';
      var add = function () { kids.forEach(function (c) { var x = c.cloneNode(true); x.setAttribute('data-copy', ''); x.setAttribute('aria-hidden', 'true'); x.removeAttribute('id'); x.inert = true; el.appendChild(x); }); };
      var step = function () { return el.children[kids.length].offsetLeft - kids[0].offsetLeft; };
      add(); var w = step(); if (!(w > 0) && el.offsetWidth) { el.style.display = 'flex'; el.style.flexDirection = 'row'; w = step(); } if (!(w > 0)) return; // блок стоял столбиком
      for (var i = Math.ceil(box.offsetWidth / w); i > 0; i--) add();
      run = el.animate([{ translate: '0 0' }, { translate: -w + 'px 0' }], { duration: w / Math.abs(k) * 1000, iterations: Infinity, direction: back ? 'reverse' : 'normal' }); move();
    };
    all('img', el).forEach(function (i) { i.loading = 'eager'; }); build(); addEventListener('load', build);
    var late; addEventListener('resize', function () { if (innerWidth !== wide) { clearTimeout(late); late = setTimeout(build, 200); } });
    seen(box, function (v) { view = v; move(); }); box.addEventListener('pointerenter', function (e) { hold = e.pointerType === 'mouse'; move(); }); box.addEventListener('pointerleave', function () { hold = false; move(); });
  }
  // Колода: верхняя карточка уходит, остальные встают на место соседа, ушедшая возвращается вниз
  function onDeck(el, f) {
    var cards = Array.prototype.slice.call(el.children), n = cards.length, order = cards.slice(), slots = [], view = false, hold = false, stop = false, busy = false, D = +f.d || 850, W = 0; if (n < 2) return;
    var at = function (c, j) { var s = slots[j], me = slots[cards.indexOf(c)], k = s.w / me.w; return { translate: (s.x - me.x).toFixed(1) + 'px ' + (s.y - me.y).toFixed(1) + 'px', scale: k.toFixed(4) }; };
    var put = function (c, j) { var p = at(c, j); c.style.translate = p.translate; c.style.scale = p.scale; c.style.zIndex = n - j; };
    var free = function () { return !f.min || innerWidth >= +f.min; };
    var size = function () {
      W = innerWidth; cards.forEach(function (c) { ['min-height', 'translate', 'scale', 'z-index', 'transform-origin'].forEach(function (x) { c.style.removeProperty(x); }); }); if (!free()) return;
      var w0 = cards[0].offsetWidth, H = Math.max.apply(null, cards.map(function (c) { return c.offsetHeight * w0 / c.offsetWidth; })); // высота одна на всех, с поправкой на масштаб
      cards.forEach(function (c) { c.style.transformOrigin = '50% 0'; c.style.minHeight = H * c.offsetWidth / w0 + 'px'; });
      slots = cards.map(function (c) { return { x: c.offsetLeft + c.offsetWidth / 2, y: c.offsetTop, w: c.offsetWidth }; }); order.forEach(put);
    };
    var step = function () {
      if (busy || stop || hold || !view || d.hidden || !free()) return; busy = true; if (innerWidth !== W) size();
      var top = order.shift(), was = at(top, 0), low, up; order.push(top); low = at(top, n - 1); up = low.translate.split(' ');
      order.slice(0, -1).forEach(function (c, j) { var a = at(c, j + 1); put(c, j); c.animate([a, at(c, j)], { duration: D, delay: (j + 1) * 120, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'backwards' }); });
      top.style.zIndex = n + 1; var y = was.translate.split(' ');
      top.animate([was, { translate: y[0] + ' ' + (parseFloat(y[1]) - top.offsetHeight * 0.14) + 'px', scale: String(was.scale * 1.03), opacity: 0 }], { duration: D * 0.6, easing: 'ease-in-out', fill: 'forwards' }).onfinish = function () {
        put(top, n - 1); this.cancel(); top.animate([{ translate: up[0] + ' ' + (parseFloat(up[1]) + top.offsetHeight * low.scale * 0.5) + 'px', scale: String(low.scale * 0.88), opacity: 0 }, Object.assign({ opacity: 1 }, low)], { duration: D * 0.8, easing: 'cubic-bezier(.2,.7,.2,1)' }).onfinish = function () { busy = false; };
      };
    };
    // то, что движется само, должно останавливаться: кнопка для всех, а под мышью и фокусом колода ждёт
    var b = d.createElement('button'); b.type = 'button'; b.className = 'vs-pause'; var mark = function () { b.setAttribute('aria-label', stop ? (ru ? 'Продолжить' : 'Play') : (ru ? 'Остановить' : 'Pause')); b.classList.toggle('off', stop); };
    b.addEventListener('click', function () { stop = !stop; mark(); }); mark(); el.appendChild(b); if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    ['pointerenter', 'focusin'].forEach(function (e) { el.addEventListener(e, function (x) { hold = x.pointerType !== 'touch' && x.target !== b; }); }); ['pointerleave', 'focusout'].forEach(function (e) { el.addEventListener(e, function () { hold = false; }); });
    var late, fit = function () { b.hidden = !free(); if (innerWidth !== W) { clearTimeout(late); late = setTimeout(size, 150); } }; addEventListener('resize', fit); addEventListener('load', size); if (d.fonts && d.fonts.ready) d.fonts.ready.then(size); size(); b.hidden = !free();
    seen(el, function (v) { view = v; }); setInterval(step, Math.max(1500, +f.every || 3200));
  }
  // Насколько прокручено, от 0 до 1. Внутри закреплённого блока считает само закрепление
  function pinned(el) { return typeof vsPin === 'function' ? vsPin.of(el) : null; }
  // Доля пути блока через экран. top — отсчёт от начала страницы: блок первого экрана при загрузке уже прошёл часть пути, для него ноль там, где он стоит без прокрутки
  function passed(r, top) {
    var H = innerHeight, v = (H - r.top) / (H + r.height), z = top ? Math.max(0, Math.min(0.99, (H - r.top - scrollY) / (H + r.height))) : 0; return (v - z) / (1 - z);
  }
  // Свой слой на видеокарте: пока блок рядом с экраном, браузер двигает готовую картинку, а не рисует её заново на каждый кадр. Потом слой снимаем, чтобы не держать память
  function layers(zone, moves) { // moves: [[элемент, кадр, кадр…]]
    if (!window.IntersectionObserver) return; var set = new Map(), mine = [];
    moves.forEach(function (m) {
      var k = set.get(m[0]) || {}; set.set(m[0], k);
      if (m[0].textContent.trim() && m.slice(1).some(function (p) { return has(p, 's') && +p.s > 1; })) return; // текст крупнее своего размера на готовом слое может замылиться
      m.slice(1).forEach(function (p) { if (has(p, 'x') || has(p, 'y')) k.translate = 1; if (has(p, 's')) k.scale = 1; if (has(p, 'r')) k.rotate = 1; });
    });
    new IntersectionObserver(function (es) {
      if (!es[es.length - 1].isIntersecting) { mine.splice(0).forEach(function (t) { t.style.willChange = ''; }); return; }
      if (mine.length) return; var room = innerWidth * innerHeight * 6; // не больше шести экранов на блок
      set.forEach(function (k, t) { var w = t.offsetWidth * t.offsetHeight, l = Object.keys(k); if (!l.length || !w || w > room || mine.length > 11 || getComputedStyle(t).willChange !== 'auto') return; room -= w; t.style.willChange = l.join(','); mine.push(t); });
    }, { rootMargin: '50% 0px' }).observe(zone);
  }
  function onScroll(move) { addEventListener('scroll', move, { passive: true }); addEventListener('resize', move); addEventListener('load', move); move(); }
  function reading(el, first) { // текст и фигура: от нижней части экрана до середины
    var r = el.getBoundingClientRect(), H = innerHeight, pin = pinned(el); if (pin) return pin();
    if (scrollY > 0 && scrollY + H >= d.documentElement.scrollHeight - 2) return 1; return (Math.min(H * 0.88, first) - r.top) / (H * 0.45 + r.height);
  }
  // Ждёт шрифты именно этих элементов: пока страница не разложена, document.fonts.status отвечает «loaded», хотя загрузка ещё не началась. Дольше полутора секунд не ждёт, а если шрифт пришёл позже, зовёт late
  function fonts(els, fn, late) {
    var need = {}, wait = [], came = false;
    if (d.fonts && d.fonts.load) els.forEach(function (el) {
      [el].concat(all('*', el)).forEach(function (x) {
        var t = Array.prototype.map.call(x.childNodes, function (n) { return n.nodeType === 3 ? n.data : ''; }).join('').trim(); if (!t) return;
        var c = getComputedStyle(x), k = [c.fontStyle, c.fontWeight, c.fontSize, c.fontFamily].join(' '); need[k] = (need[k] || '') + t + (c.textTransform === 'none' ? '' : t.toUpperCase());
      });
    });
    Object.keys(need).forEach(function (k) { try { if (!d.fonts.check(k, need[k])) wait.push(d.fonts.load(k, need[k]).then(function (l) { if (l.length) came = true; }, function () {})); } catch (e) { /* такой шрифт браузер не разобрал */ } });
    if (!wait.length) return fn();
    var timer = setTimeout(function () { timer = 0; fn(); }, 1500);
    Promise.all(wait).then(function () { if (timer) { clearTimeout(timer); fn(); } else if (came && late) late(); });
  }
  // Текст по буквам, словам и строкам
  function onText(el, f) {
    if (typeof vsText !== 'function') return; var t = null, w = innerWidth, on = false, late;
    if (f.run === 'scroll') {
      var first = 0, move = function () { if (t) t.seek(reading(el, first)); }, build = function () { if (t) t.stop(); w = innerWidth; first = el.getBoundingClientRect().top + scrollY; t = vsText(el, f); move(); };
      fonts([el], function () { build(); onScroll(move); addEventListener('resize', function () { if (innerWidth !== w) { clearTimeout(late); late = setTimeout(build, 150); } }); }, build); return;
    }
    var go = function () { fonts([el], function () { el.classList.add('fx-on'); w = innerWidth; if (t) t.stop(); t = vsText(el, f); t.end = function () { t = null; }; }, function () { if (t) t.stop(); }); };
    addEventListener('resize', function () { if (t && innerWidth !== w) t.stop(); }); if (f.run === 'load') return go();
    new IntersectionObserver(function (es, io) {
      var e = es[es.length - 1], near = e.isIntersecting && (e.intersectionRatio >= 0.3 || e.intersectionRect.height > innerHeight * 0.2);
      if (near && !on) { on = true; go(); if (!f.repeat) io.disconnect(); } else if (!e.isIntersecting && on) { on = false; if (t) t.stop(); el.classList.remove('fx-on'); }
    }, { threshold: LINE }).observe(el);
  }
  // Одна фигура превращается в другую
  function onMorph(el, f) {
    var m = typeof vsMorph === 'function' && vsMorph(el, f); if (!m) return; var on = false, zone = el.closest('a,button,[role=button],summary') || el, flip = function (v) { if (v !== on) { on = v; m.go(v); } };
    if (f.run === 'scroll') { var first = el.getBoundingClientRect().top + scrollY; return onScroll(function () { m.seek(reading(el, first)); }); }
    if (f.run === 'load') return flip(true); if (f.run === 'click') return zone.addEventListener('click', function () { flip(!on); });
    if (f.run === 'loop') { var view = false; seen(el, function (v) { view = v; }); setInterval(function () { if (view && !d.hidden) flip(!on); }, m.total + (+f.every || 900)); return; }
    if (f.run === 'view') { new IntersectionObserver(function (es, io) { var e = es[es.length - 1]; if (e.isIntersecting && e.intersectionRatio >= 0.5) { flip(true); if (!f.repeat) io.disconnect(); } else if (!e.isIntersecting && on) { on = false; m.seek(0); } }, { threshold: [0, 0.5] }).observe(el); return; }
    zone.addEventListener('mouseenter', function () { flip(true); }); zone.addEventListener('mouseleave', function () { flip(false); });
  }
  // Шкала времени: несколько элементов, один запуск
  function onLine(el, f) {
    var pick = function (to) { if (!to) return [el]; if (to[0] !== '@') return targets(el, { target: to }); var q = '[data-m~="' + to.slice(1) + '"]', l = all(q, el); return el.matches(q) ? [el].concat(l) : l.length ? l : all(q); };
    var cut = typeof vsSplit === 'function' && f.tl.some(function (s) { return s.by; }), rest = f.tl.every(function (s) { return !Object.keys(s.q || {}).length; }), on = false, ready = !cut, want = false, over = false, W = innerWidth, late;
    // слова меряем настоящим шрифтом. Пока его нет, текст стоит целым куском в начальном кадре
    var run = vsLine(cut ? f.tl.map(function (s) { return Object.assign({}, s, { by: '' }); }) : f.tl, pick); if (!cut) el.classList.add('fx-on'); if (!run.runs.length) { el.classList.add('fx-on'); return; }
    var go = function (v) { want = v; if (ready) run.go(v); }, move = null;
    var arm = function () { if ((f.on === 'load' || (f.on === 'view' && !f.repeat)) && rest) run.runs[0].onfinish = function () { over = true; run.stop(); }; }; // всё вернулось к своим стилям: отпускаем элементы
    if (cut) {
      var build = function () { // ширина слов записана в пикселях: новый шрифт или другая ширина окна — режем заново, с того же места
        if (over) return; var t = run.now(), a = run.runs[0], live = a.playState === 'running', dir = a.playbackRate > 0; W = innerWidth;
        run.stop(); run = vsLine(f.tl, pick); arm(); run.seek(t); if (live) run.go(dir); if (move) move();
      };
      fonts(f.tl.filter(function (s) { return s.by; }).reduce(function (l, s) { return l.concat(pick(s.to || '')); }, []), function () { ready = true; build(); el.classList.add('fx-on'); if (want) run.go(true); }, build);
      addEventListener('resize', function () { if (ready && innerWidth !== W) { clearTimeout(late); late = setTimeout(build, 150); } });
    } else arm();
    if (f.on === 'load') go(true);
    if (f.on === 'view') new IntersectionObserver(function (es, io) {
      var e = es[es.length - 1], near = e.isIntersecting && (e.intersectionRatio >= 0.2 || e.intersectionRect.height > innerHeight * 0.3);
      if (near && !on) { on = true; go(true); if (!f.repeat) io.disconnect(); } else if (!e.isIntersecting && on) { on = want = false; run.seek(0); }
    }, { threshold: [0, 0.05, 0.1, 0.2, 0.3, 0.5] }).observe(el);
    if (f.on === 'click') el.addEventListener('click', function () { on = !on; go(on); });
    if (f.on === 'hover') { el.addEventListener('mouseenter', function () { go(true); }); el.addEventListener('mouseleave', function () { go(false); }); }
    if (f.on === 'scroll') {
      var pin = pinned(el); move = function () { var r = el.getBoundingClientRect(); run.seek((pinned(el) && pin ? pin() : passed(r, f.top)) * run.total); }; onScroll(move);
      layers(el, f.tl.filter(function (s) { return !s.by; }).reduce(function (l, s) { return l.concat(pick(s.to || '').map(function (t) { return [t, s.p, s.q]; })); }, []));
    }
  }
  // закрепление меняет высоту страницы, поэтому первым
  if (!calm && typeof vsPin === 'function') all('[data-fx*=\'"on":"pin"\']').forEach(function (el) { try { JSON.parse(el.getAttribute('data-fx')).forEach(function (f) { if (f.on === 'pin') vsPin(el, f); }); } catch (e) { /* не разобралось */ } });
  all('[data-fx]').forEach(function (el) {
    var list; try { list = JSON.parse(el.getAttribute('data-fx')); } catch (e) { list = []; }
    if (calm) { el.classList.add('fx-on'); return; }
    list.forEach(function (f) {
      if (f.on === 'deck') return onDeck(el, f); // сам следит за шириной
      if (f.min && innerWidth < +f.min) { if (f.on === 'view' || f.on === 'load' || f.on === 'text') el.classList.add('fx-on'); return; }
      if (f.tl) return onLine(el, f);
      if (f.on === 'load') { el.classList.add('fx-on'); play(el, f); }
      if (f.on === 'view') onView(el, f);
      if (f.on === 'text') onText(el, f);
      if (f.on === 'morph') onMorph(el, f);
      if (f.on === 'loop') onLoop(el, f);
      if (f.on === 'mouse') onMouse(el, f);
      if (f.on === 'marquee') onMarquee(el, f);
      if (f.on === 'hover' || f.on === 'click') {
        var run = null, on = false;
        var flip = function (v) { if (v === on) return; on = v; if (!run) run = play(el, f, true); else run.forEach(function (a) { a.reverse(); }); };
        if (f.on === 'hover') { el.addEventListener('mouseenter', function () { flip(true); }); el.addEventListener('mouseleave', function () { flip(false); }); }
        else el.addEventListener('click', function () { flip(!on); });
      }
      if (f.on === 'scroll') {
        var a = el.animate([frame(f.p, f.q), frame(f.q, f.p)], { duration: 1000, fill: 'both' }); a.pause();
        var move = function () {
          var r = el.parentElement.getBoundingClientRect(), pin = pinned(el), v = pin ? pin() : passed(r, f.top);
          a.currentTime = Math.max(0, Math.min(1, v)) * 999;
        };
        addEventListener('scroll', move, { passive: true }); addEventListener('resize', move); move(); layers(el.parentElement, [[el, f.p, f.q]]);
      }
    });
  });
})();
