// Day and night, type that fills its line, scroll-driven film, copy the email.
(function () {
  var root = document.documentElement, one = function (s) { return document.querySelector(s); };
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  one('.nav button').addEventListener('click', function () {
    var n = root.dataset.mode === 'night' ? 'day' : 'night'; root.dataset.mode = n; try { localStorage.setItem('mode', n); } catch (e) {} });

  function fit() { document.querySelectorAll('.fit').forEach(function (el) { var p = el.parentElement, c = getComputedStyle(p), w = p.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight);
    el.style.fontSize = '100px'; el.style.fontSize = (100 * w / el.getBoundingClientRect().width).toFixed(2) + 'px'; }); }
  fit(); if (document.fonts) document.fonts.ready.then(fit); addEventListener('resize', fit);

  var d = one('.drop');
  if (d) {
    var cv = d.querySelector('canvas'), c = cv.getContext('2d'), n = +d.dataset.frames, im = [], asked = false;
    var paint = function () { var r = d.getBoundingClientRect(), p = still ? .7 : Math.max(0, Math.min(1, (-r.top + innerHeight * .25) / (r.height - innerHeight * .95))), i = Math.round(p * (n - 1)), a = im[i];
      while (i > 0 && !(a && a.width)) a = im[--i]; if (!a || !a.width) return; c.globalAlpha = 1; c.drawImage(a, 0, 0); };
    new IntersectionObserver(function (e) { if (!e[0].isIntersecting || asked) return; asked = true;
      for (var i = 0; i < n; i++) { im[i] = new Image(); im[i].onload = paint; im[i].src = 'assets/drop/' + ('0' + i).slice(-2) + '.webp'; } }, { rootMargin: '150% 0px' }).observe(d);
    addEventListener('scroll', function () { requestAnimationFrame(paint); }, { passive: true });
  }
  var m = one('.mail'); if (m) m.addEventListener('click', function () { var s = m.querySelector('small'); navigator.clipboard.writeText(m.dataset.mail).then(function () { s.textContent = 'Copied. Talk soon.'; }, function () { location.href = 'mailto:' + m.dataset.mail; }); });
})();
