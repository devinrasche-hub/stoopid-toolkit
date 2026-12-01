// Sizes each framed page to its own content, the way the old host did, so the
// whole page scrolls as one document. The frames are same-origin files in embeds/.
(function () {
  var frames = [].slice.call(document.querySelectorAll('iframe.embed'));
  if (!frames.length) return;

  function fit(f) {
    var doc;
    try { doc = f.contentDocument; } catch (e) { return; }
    if (!doc || !doc.documentElement || !doc.body) return;
    var h = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight);
    if (h && Math.abs(h - f.offsetHeight) > 1) f.style.height = h + 'px';
  }

  // Re-measure from a small height so a frame can shrink as well as grow.
  function refit(f) {
    f.style.height = '200px';
    fit(f);
  }

  function watch(f) {
    refit(f);
    var doc;
    try { doc = f.contentDocument; } catch (e) { return; }
    if (!doc || !doc.body) return;
    if (window.ResizeObserver) {
      new ResizeObserver(function () { fit(f); }).observe(doc.body);
    }
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(function () { fit(f); });
    [300, 1200, 3000].forEach(function (t) { setTimeout(function () { fit(f); }, t); });
  }

  frames.forEach(function (f) {
    f.addEventListener('load', function () { watch(f); });
    try {
      if (f.contentDocument && f.contentDocument.readyState === 'complete' &&
          f.contentDocument.body && f.contentDocument.body.childElementCount) watch(f);
    } catch (e) {}
  });

  var timer, lastW = window.innerWidth;
  window.addEventListener('resize', function () {
    if (window.innerWidth === lastW) return; // ignore mobile toolbar show/hide
    lastW = window.innerWidth;
    clearTimeout(timer);
    timer = setTimeout(function () { frames.forEach(refit); }, 150);
  });
})();

// Newsletter and Earn sign-ups post to /api/signup on this site.
(function () {
  var loaded = Date.now();
  [].forEach.call(document.querySelectorAll('form.signup'), function (form) {
    var msg = form.querySelector('.form-msg');
    var btn = form.querySelector('button');
    function say(text, cls) { msg.textContent = text; msg.className = 'form-msg ' + cls; }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var data = { list: form.getAttribute('data-list'), elapsed_ms: Date.now() - loaded };
      [].forEach.call(form.elements, function (el) { if (el.name) data[el.name] = el.value.trim(); });
      if (!/^\S+@\S+\.\S+$/.test(data.email || '')) { say('Add a real email address.', 'bad'); form.elements.email.focus(); return; }
      if (form.elements.first_name && !data.first_name) { say('Add your name.', 'bad'); form.elements.first_name.focus(); return; }
      if (form.elements.promote && !data.promote) { say('Tell us what you want to promote.', 'bad'); form.elements.promote.focus(); return; }
      btn.disabled = true; say('Sending...', '');
      fetch(form.getAttribute('action'), {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data)
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (out) {
          if (res.ok && out.ok) { form.reset(); say(form.getAttribute('data-ok') || "You're in. Thanks.", 'ok'); }
          else { say(out.error || "That didn't go through. Try again in a minute.", 'bad'); }
        });
      }).catch(function () {
        say("That didn't go through. Check your connection and try again.", 'bad');
      }).then(function () { btn.disabled = false; });
    });
  });
})();

// Arcade billboards: an open slot opens the rent form with that slot picked.
(function () {
  var dlg = document.getElementById('rent');
  if (!dlg || typeof dlg.showModal !== 'function') return;
  var form = dlg.querySelector('form');
  var opener = null;

  [].forEach.call(document.querySelectorAll('.bb-open'), function (b) {
    b.addEventListener('click', function () {
      opener = b;
      var slot = b.getAttribute('data-slot');
      if (form.elements.slot.querySelector('option[value="' + slot + '"]')) form.elements.slot.value = slot;
      var msg = form.querySelector('.form-msg');
      msg.textContent = ''; msg.className = 'form-msg';
      dlg.showModal();
      form.elements.first_name.focus();
    });
  });

  dlg.querySelector('.rent-x').addEventListener('click', function () { dlg.close(); });
  // A click on the dimmed backdrop (outside the box) closes it too.
  dlg.addEventListener('click', function (e) {
    if (e.target !== dlg) return;
    var r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
  });
  dlg.addEventListener('close', function () { if (opener) opener.focus(); });
})();

// Sample ads: now and then an empty billboard flips to a pretend ad for a few seconds, to show
// what a rented one looks like. Each is tagged "SAMPLE AD"; clicking still opens the rent form.
(function () {
  var data = document.getElementById('sample-ads');
  var slots = [].slice.call(document.querySelectorAll('.bb-open'));
  if (!data || !slots.length) return;
  var ads;
  try { ads = JSON.parse(data.textContent); } catch (e) { return; }
  if (!ads.length) return;

  var SHOW_MS = 7000, MAX_UP = 2;
  var deck = [];
  function nextAd() {
    if (!deck.length) deck = ads.slice().sort(function () { return Math.random() - 0.5; });
    return deck.pop();
  }
  function el(cls, text) { var s = document.createElement('span'); s.className = cls; s.textContent = text; return s; }

  function show(b) {
    var ad = nextAd(), box = b.querySelector('.bb-sample');
    box.className = 'bb-sample s-' + ad.theme;
    box.textContent = '';
    box.appendChild(el('s-tag', 'Sample ad'));
    box.appendChild(el('s-name', ad.name));
    box.appendChild(el('s-line', ad.line));
    box.appendChild(el('s-fine', ad.fine));
    box.appendChild(el('s-yours', 'Your ad could be here'));
    b.classList.add('is-sample');
    setTimeout(function () { hide(b); }, SHOW_MS);
  }
  // Don't yank an ad out from under someone pointing at it.
  function hide(b) {
    if (b.matches(':hover') || b === document.activeElement) { setTimeout(function () { hide(b); }, 1500); return; }
    b.classList.remove('is-sample');
  }

  function tick() {
    if (!document.hidden && !(document.getElementById('rent') || {}).open) {
      var up = slots.filter(function (b) { return b.classList.contains('is-sample'); }).length;
      var free = slots.filter(function (b) {
        return !b.classList.contains('is-sample') && !b.matches(':hover') && b !== document.activeElement;
      });
      if (up < MAX_UP && free.length) show(free[Math.floor(Math.random() * free.length)]);
    }
    setTimeout(tick, 7000 + Math.random() * 5000);
  }
  setTimeout(tick, 3500);
})();

// "· yesterday" when a billboard date is yesterday in America/Chicago.
// The word is not baked into the HTML, so a rebuild at another hour stays the same.
(function () {
  var nodes = document.querySelectorAll(".yh-rel");
  if (!nodes.length || !window.Intl || !Intl.DateTimeFormat) return;
  var fmt;
  try {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Chicago",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    });
  } catch (e) { return; }
  function key(d) {
    var g = {};
    fmt.formatToParts(d).forEach(function (p) { g[p.type] = p.value; });
    return g.year + "-" + g.month + "-" + g.day;
  }
  var today = key(new Date()).split("-").map(Number);
  var prev = new Date(Date.UTC(today[0], today[1] - 1, today[2] - 1));
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  var yest = prev.getUTCFullYear() + "-" + pad(prev.getUTCMonth() + 1) + "-" + pad(prev.getUTCDate());
  [].forEach.call(nodes, function (el) {
    if (el.getAttribute("data-date") === yest) el.textContent = "\u00b7 yesterday";
  });
})();
