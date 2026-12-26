'use strict';
var three = document.documentElement.classList.contains('three');
var live = document.documentElement.classList.contains('live');

// ---- Arrivals: things move in when they come into view, from either side,
// and are made ready again once they have left the screen ----
var watch = (function () {
  var jobs = new Map(), eyes = {};
  var gone = live && new IntersectionObserver(function (seen) {
    seen.forEach(function (e) {
      if (e.isIntersecting) return;
      var above = e.boundingClientRect.top < 0;
      jobs.get(e.target).forEach(function (j) {
        j.items.forEach(function (x) { x.classList.remove(j.name); x.classList.toggle('above', above); });
      });
    });
  });
  function eye(part) {
    return eyes[part] || (eyes[part] = new IntersectionObserver(function (seen) {
      seen.forEach(function (e) {
        // Something taller than the screen can never show its full part.
        if (!e.isIntersecting || (e.intersectionRatio < part - .01 && e.intersectionRect.height < e.rootBounds.height * .45)) return;
        jobs.get(e.target).forEach(function (j) {
          if (j.part === part) j.items.forEach(function (x) { x.classList.add(j.name); });
        });
      });
    }, { rootMargin: '-7% 0px -7% 0px', threshold: [0, part * .25, part * .5, part * .75, part] }));
  }
  return function (el, items, part, name) {
    if (!live) return;
    if (!jobs.has(el)) jobs.set(el, []);
    jobs.get(el).push({ items: [el].concat(items || []), part: part, name: name || 'in' });
    eye(part).observe(el);
    gone.observe(el);
  };
})();
function each(selector, run) { Array.prototype.forEach.call(document.querySelectorAll(selector), run); }

if (live) {
  // One after another inside a group, or each on its own.
  var fx = function (x, i) { x.classList.add('fx'); x.style.setProperty('--i', i); };
  // Splits plain text into words that can arrive one after another.
  var split = function (el, from) {
    var n = from || 0;
    Array.prototype.slice.call(el.childNodes).forEach(function (node) {
      if (node.nodeType !== 3) return;
      var bits = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach(function (word) {
        if (!word.trim()) { if (word) bits.appendChild(document.createTextNode(' ')); return; }
        var w = document.createElement('span');
        w.className = 'w';
        w.textContent = word;
        w.style.setProperty('--i', Math.min(n++, 40));
        bits.appendChild(w);
      });
      el.replaceChild(bits, node);
    });
    return n;
  };
  each('.hero h1', function (h) {
    var n = 0;
    Array.prototype.forEach.call(h.children, function (line) { n = split(line, n); });
    watch(h, null, .3);
  });
  // On a phone a long introduction rises as one piece, which is lighter.
  var small = matchMedia('(max-width: 860px)').matches, leads = '.hero .lead,.page .lead,.head:not([data-slide]) .lead,.chapter .lead';
  each((small ? '' : leads + ',') + '.page h1,.head:not([data-slide]) h2,.steps h3,.chapter h2,.panelbox h2,.how h3,.text h2,.band h3+.note', function (el) {
    split(el);
    watch(el, null, .5);
  });
  each('.fold .name', function (el) { split(el); });
  // Twenty words moving at once slow a small phone down, so there a paragraph
  // is uncovered along its lines in one go.
  each('.steps p,.fold p', function (p) {
    if (!small) { split(p); return; }
    p.classList.add('sweep');
    p.style.setProperty('--lines', Math.min(8, Math.round(p.offsetHeight / parseFloat(getComputedStyle(p).lineHeight)) + .25));
  });
  each('.steps p', function (p) { watch(p, null, .5); });
  var group = function (selector, inside, part, order) {
    each(selector, function (el) {
      var items = Array.prototype.slice.call(inside ? el.querySelectorAll(inside) : el.children);
      items.forEach(function (x, i) { fx(x, order ? order(i) : Math.min(i, 9)); });
      watch(el, items, part);
    });
  };
  group('.hero .actions,.page .actions,.page .jump', '', .3);
  group('.open-app', '.phone,.tile', .02);
  group('.flow', 'li', .1, function (i) { return Math.min(Math.abs(i - (three ? 2 : 0)), 4); });
  group('.pick', '', .4);
  each('.jobs,.toy', function (el, i) { fx(el, small ? 0 : i % 4); watch(el, null, .2); });
  group('.chapter .photos', '.pic', .3);
  group('.panelbox', '.actions,.specs>*,p,.btn:not(.actions .btn)', .15);
  each('.page .photos', function (el) { watch(el, null, .2); });
  each('.belts', function (el) { fx(el, 0); watch(el, null, .15); });
  each((small ? leads + ',' : '') + '.hero small,.head:not([data-slide]) .more,.count,.page .note,.chapter .phone,.device,.list li,.qa details,.panelbox,.how li,.text p,.contact,.search,.next,.band h3:not(:is(li,.story,.jobs,.toys) *,.fold *),.print', function (el) {
    fx(el, 0);
    watch(el, null, .15);
  });
  // Cards of one row follow each other from left to right.
  each('.card,.row', function (el) {
    fx(el, 0);
    el.style.setProperty('--i', Math.round(el.offsetLeft / Math.max(el.offsetWidth, 1)));
    watch(el, null, .15);
  });
  each('.steps li,.stage', function (el) { watch(el, null, .2); watch(el, null, el.className === 'stage' ? .35 : .5, 'up'); });
  each('.fold', function (el, i) {
    fx(el, small ? 0 : i);
    watch(el, null, .12);
    watch(el, null, small ? .5 : .25, 'up');
  });
}

// ---- The subjects travel from right to left without end. A mouse slows them,
// a drag or swipe moves them, and the keyboard stops them ----
(function () {
  var box = document.querySelector('.belts');
  if (!box || !live || !box.animate) return;
  var EACH = 5200, shown = false, focus = false, held = null, rate = 1, want = 1, busy = false, moved = 0;
  var rows = Array.prototype.map.call(box.children, function (ul, r) {
    var own = Array.prototype.slice.call(ul.children), time = own.length * EACH;
    var copies = Math.ceil(Math.max(innerWidth, screen.width) / (own.length * 170)) + 1;
    for (var c = 1; c < copies; c++) own.forEach(function (li) {
      var twin = li.cloneNode(true);
      twin.setAttribute('aria-hidden', 'true');
      twin.querySelector('a').tabIndex = -1;
      ul.appendChild(twin);
    });
    var run = ul.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(' + -100 / copies + '%)' }], { duration: time, iterations: Infinity });
    // Far from the beginning, so a drag can also run backwards.
    run.currentTime = time * 1000 + EACH * r * .5;
    run.pause();
    return { ul: ul, run: run, own: own, time: time, speed: function () { return ul.offsetWidth / copies / time; } };
  });
  function pace() {
    rate += (want - rate) * .07;
    if (Math.abs(want - rate) < .01) rate = want;
    rows.forEach(function (r) { r.run.updatePlaybackRate(rate); });
    if (rate !== want && shown && !held) requestAnimationFrame(pace); else busy = false;
  }
  function go(to) { want = to; if (!busy) { busy = true; requestAnimationFrame(pace); } }
  function state() { rows.forEach(function (r) { if (shown && !focus && !held) r.run.play(); else r.run.pause(); }); }
  new IntersectionObserver(function (seen) {
    shown = seen[seen.length - 1].isIntersecting;
    if (shown) box.querySelectorAll('img').forEach(function (i) { i.loading = 'eager'; });
    state();
  }, { rootMargin: '200px 0px' }).observe(box);
  box.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') go(.2); });
  box.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') go(1); });
  box.addEventListener('focusin', function (e) {
    if (!e.target.matches(':focus-visible')) return;
    focus = true;
    state();
    rows.forEach(function (r) {
      var at = r.own.indexOf(e.target.parentNode);
      if (at >= 0) r.run.currentTime = r.time * 1000 + Math.max(0, at - .4) * EACH;
    });
  });
  box.addEventListener('focusout', function () { focus = false; state(); });
  box.addEventListener('dragstart', function (e) { e.preventDefault(); });
  box.addEventListener('pointerdown', function (e) {
    moved = 0;
    if (!e.button) held = { x: e.clientX, id: e.pointerId, v: 0, t: e.timeStamp };
  });
  box.addEventListener('pointermove', function (e) {
    if (!held || e.pointerId !== held.id) return;
    var d = e.clientX - held.x, gap = Math.max(1, e.timeStamp - held.t);
    if (!moved && Math.abs(d) < 6) return;
    if (!moved) { box.setPointerCapture(e.pointerId); state(); }
    moved += Math.abs(d);
    held.v = held.v * .5 + d / gap * .5;
    held.x = e.clientX;
    held.t = e.timeStamp;
    rows.forEach(function (r) { r.run.currentTime = r.run.currentTime - d / r.speed(); });
  });
  function drop(e) {
    if (!held) return;
    var v = e.timeStamp - held.t < 80 ? held.v : 0;
    held = null;
    if (moved) rate = Math.max(-18, Math.min(18, -v / rows[0].speed()));
    state();
    go(e.pointerType === 'mouse' && box.matches(':hover') ? .2 : 1);
  }
  box.addEventListener('pointerup', drop);
  box.addEventListener('pointercancel', drop);
  box.addEventListener('click', function (e) { if (moved > 6) { e.preventDefault(); moved = 0; } }, true);
})();

// ---- The step being read chooses the phone's screen ----
(function () {
  var stage = document.querySelector('.stage');
  if (!stage) return;
  var scenes = stage.children;
  var steps = Array.prototype.slice.call(document.querySelectorAll('.steps li'));
  var watcher = new IntersectionObserver(function (seen) {
    seen.forEach(function (e) {
      if (!e.isIntersecting) return;
      var now = steps.indexOf(e.target);
      Array.prototype.forEach.call(scenes, function (p, i) { p.classList.toggle('on', i === now); });
    });
  }, { rootMargin: '-50% 0px -50% 0px' });
  steps.forEach(function (s) { watcher.observe(s); });
})();

// ---- Sideways rows bent in space. They scroll natively; a mouse can drag ----
function bend(row, part, shape) {
  var items = Array.prototype.slice.call(row.children), due = false, seen = false;
  function paint() {
    due = false;
    var middle = row.scrollLeft + row.clientWidth / 2, step = items[1].offsetLeft - items[0].offsetLeft;
    items.forEach(function (li) {
      var d = (li.offsetLeft + li.offsetWidth / 2 - middle) / step;
      if (Math.abs(d) < 7) shape(li.querySelector(part), d, li);
    });
  }
  function soon() { if (!due && seen) { due = true; requestAnimationFrame(paint); } }
  row.addEventListener('scroll', soon, { passive: true });
  addEventListener('resize', soon);
  new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; soon(); }, { rootMargin: '200px' }).observe(row);
  var from = null, moved = 0, speed = 0;
  row.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'mouse' || e.button) return;
    from = e.clientX; moved = speed = 0;
  });
  addEventListener('pointermove', function (e) {
    if (from === null) return;
    var by = from - e.clientX;
    from = e.clientX; moved += Math.abs(by); speed = speed * .7 + by * .3;
    if (moved > 5) row.classList.add('held');
    row.scrollLeft += by;
  });
  addEventListener('pointerup', function () {
    if (from === null) return;
    from = null;
    if (moved < 6) return;
    (function glide() { // the row coasts to a stop, then settles
      if (from !== null || Math.abs(speed) < .5) { if (from === null) row.classList.remove('held'); return; }
      row.scrollLeft += speed; speed *= .94; requestAnimationFrame(glide);
    })();
  });
  // Letting go after a drag is not a click on the picture underneath.
  row.addEventListener('click', function (e) { if (moved > 5) { e.preventDefault(); moved = 0; } }, true);
  return items;
}
if (three) {
  document.querySelectorAll('.flow ul').forEach(function (row) {
    // Starts in the middle, so there are screens on both sides.
    var f = bend(row, '.screen', function (el, d, li) {
      var far = Math.min(Math.abs(d), 1), s = 1 - far * .16 - Math.min(Math.abs(d), 4) * .03;
      el.style.transform = 'perspective(1200px) translateX(' + (-d * 34).toFixed(1) + 'px) rotateY(' + (Math.max(-1, Math.min(1, d)) * -14).toFixed(2) + 'deg) scale(' + s.toFixed(4) + ')';
      li.style.zIndex = 20 - Math.round(Math.abs(d) * 2);
      li.lastElementChild.style.opacity = Math.max(0, 1 - Math.abs(d) * 1.6);
    });
    row.scrollLeft = (f[1].offsetLeft - f[0].offsetLeft) * 2;
  });
}

// ---- Panels: the one pointed at or tapped opens ----
(function () {
  var folds = Array.prototype.slice.call(document.querySelectorAll('.fold'));
  if (!folds.length) return;
  var wide = matchMedia('(min-width: 861px)');
  function open(now) {
    folds.forEach(function (f) {
      f.classList.toggle('on', f === now);
      var b = f.querySelector('button');
      if (wide.matches) b.setAttribute('aria-expanded', f === now); else b.removeAttribute('aria-expanded');
    });
  }
  folds.forEach(function (f) {
    f.querySelector('button').addEventListener('click', function () { open(f); });
    f.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') open(f); });
  });
  wide.addEventListener('change', function () { open(folds[0]); });
  open(folds[0]);
  // They open in turn while on screen, until someone chooses one.
  var turn = 0, timer = 0, row = folds[0].parentNode;
  if (!live) return;
  new IntersectionObserver(function (seen) {
    clearInterval(timer);
    if (seen[seen.length - 1].isIntersecting && turn >= 0) timer = setInterval(function () {
      if (turn < 0) clearInterval(timer);
      else if (wide.matches && !document.hidden) open(folds[turn = (turn + 1) % folds.length]);
    }, 4600);
  }, { threshold: .5 }).observe(row);
  ['pointerover', 'pointerdown', 'focusin'].forEach(function (what) {
    row.addEventListener(what, function () { turn = -1; });
  });
})();

// ---- What do you practise: one panel at a time, chosen by its capsule ----
(function () {
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.pick button'));
  if (!tabs.length) return;
  function choose(now, move) {
    tabs.forEach(function (b) {
      var on = b === now, job = document.getElementById(b.getAttribute('aria-controls'));
      b.setAttribute('aria-selected', on);
      b.tabIndex = on ? 0 : -1;
      job.classList.toggle('on', on);
    });
    if (move) now.focus();
    // On a phone the row of capsules is wider than the screen.
    var row = now.parentNode;
    row.scrollTo({ left: now.offsetLeft - (row.clientWidth - now.offsetWidth) / 2, behavior: live ? 'smooth' : 'auto' });
  }
  tabs.forEach(function (b, i) {
    b.addEventListener('click', function () { choose(b); });
    b.addEventListener('keydown', function (e) {
      var to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      choose(tabs[(to + tabs.length) % tabs.length], true);
    });
  });
  document.querySelector('.jobs').classList.add('one');
  choose(tabs[0]);
})();

// ---- Session tools: the counter and tones of the app, in small ----
(function () {
  var tap = document.querySelector('.bead-tap');
  if (!tap) return;
  var beads = tap.querySelectorAll('.beads i'), out = tap.querySelector('output'), malas = document.querySelector('.malas'), n = 0;
  function show() {
    var full = Math.floor(n / 108), left = n % 108;
    beads.forEach(function (b, i) { b.className = i < left ? 'done' : ''; });
    out.textContent = n;
    malas.textContent = full + ' ' + (full === 1 ? malas.dataset.one : malas.dataset.many);
  }
  tap.addEventListener('click', function () {
    n++;
    show();
    if (live) out.animate([{ transform: 'scale(1.18)' }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.23,1,.32,1)' });
  });
  document.querySelector('.again').addEventListener('click', function () { n = 0; show(); });

  var sound, note, says = document.querySelector('.tones .now'), end = 0;
  function hush() {
    clearTimeout(end);
    if (!note) return;
    note.level.gain.cancelScheduledValues(sound.currentTime);
    note.level.gain.setTargetAtTime(0, sound.currentTime, .06);
    note.wave.stop(sound.currentTime + .4);
    note.key.classList.remove('on');
    note = null;
    says.textContent = says.dataset.rest;
  }
  each('.keys button', function (key) {
    key.addEventListener('click', function () {
      var again = note && note.key === key;
      hush();
      if (again) return;
      var Sound = window.AudioContext || window.webkitAudioContext;
      if (!Sound) return;
      sound = sound || new Sound();
      sound.resume();
      var wave = sound.createOscillator(), level = sound.createGain();
      wave.frequency.value = +key.dataset.hertz;
      level.gain.value = 0;
      level.gain.setTargetAtTime(.16, sound.currentTime, .12);
      wave.connect(level).connect(sound.destination);
      wave.start();
      note = { wave: wave, level: level, key: key };
      key.classList.add('on');
      says.textContent = key.dataset.name + ', ' + key.dataset.hertz + ' Hz';
      end = setTimeout(hush, 4000);
    });
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden) hush(); });
})();

// Service search. Nothing typed here leaves the page.
(function () {
  var box = document.getElementById('search');
  if (!box) return;
  var results = document.getElementById('results');
  var items = Array.prototype.slice.call(results.children);
  var rows = document.getElementById('rows');
  var says = document.getElementById('says');
  // An everyday word finds a service when it starts one of its words.
  function byWord(words, wanted) {
    if (wanted.length < 2) return false;
    return words.split('|').some(function (w) {
      return w && (w === wanted || (wanted.length >= 3 && w.indexOf(wanted) === 0) ||
        (w.length >= 3 && (' ' + wanted + ' ').indexOf(' ' + w + ' ') !== -1));
    });
  }
  function find() {
    var wanted = box.value.trim().toLowerCase();
    var count = 0;
    items.forEach(function (a) {
      var match = wanted !== '' && (a.dataset.name.indexOf(wanted) !== -1 || byWord(a.dataset.words, wanted));
      a.hidden = !match;
      if (match) count++;
    });
    results.hidden = wanted === '';
    rows.hidden = wanted !== '';
    says.textContent = wanted === '' ? '' :
      count === 0 ? 'No service found. Try another word, such as kundli or office.' :
      count === 1 ? '1 service found' : count + ' services found';
  }
  box.addEventListener('input', find);
  find();
})();
