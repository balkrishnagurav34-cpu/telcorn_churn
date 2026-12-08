// FX layer: synthesized UI sounds (Web Audio, no files), ripples, magnetic buttons, count-up, reveals, toast, particles.
(() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let on = true; try { on = localStorage.getItem('tiq-sound') !== 'off'; } catch (e) {}
  let ac = null;
  const ctx = () => { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (ac && ac.state === 'suspended') ac.resume(); return ac; };
  function tone(f0, f1, dur, type = 'sine', vol = .08, delay = 0) {
    if (!on) return; const a = ctx(); if (!a) return;
    const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .02);
  }
  const sfx = {
    click: () => { tone(900, 420, .09, 'triangle', .09); tone(1800, 900, .05, 'sine', .03); },
    hover: () => tone(1500, 1700, .035, 'sine', .02),
    nav: () => { tone(520, 780, .12, 'sine', .07); },
    open: () => [440, 660, 880].forEach((f, i) => tone(f, f * 1.01, .22, 'sine', .06, i * .07)),
    good: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .3, 'sine', .07, i * .09)),
    warn: () => { tone(440, 440, .18, 'triangle', .08); tone(370, 370, .22, 'triangle', .08, .14); },
    bad: () => { tone(330, 330, .2, 'sawtooth', .05); tone(247, 247, .3, 'sawtooth', .05, .15); }
  };
  window.SFX = sfx;

  // Sound toggle
  const sb = document.createElement('button');
  sb.className = 'snd-toggle'; sb.setAttribute('aria-label', 'Toggle sound');
  sb.innerHTML = '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4z"/><path class="w" d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/><path class="x" d="M16 9l5 6M21 9l-5 6"/></svg><span></span>';
  const paint = () => { sb.setAttribute('aria-pressed', on); sb.lastChild.textContent = on ? 'Sound on' : 'Sound off'; };
  paint(); document.body.appendChild(sb);
  sb.addEventListener('click', () => { on = !on; try { localStorage.setItem('tiq-sound', on ? 'on' : 'off'); } catch (e) {} paint(); if (on) sfx.click(); });

  // Click: sound + ripple + particles
  const CLICKABLE = '.btn,.nav-link,.side-link,.top-links a,.pill,.brand';
  document.addEventListener('pointerdown', e => {
    const el = e.target.closest(CLICKABLE); if (!el) return;
    if (el.matches('.nav-link')) sfx.nav(); else if (el.matches('[data-launch]')) sfx.open(); else sfx.click();
    if (el.matches('.btn,.nav-link')) {
      const b = el.getBoundingClientRect(), d = Math.max(b.width, b.height) * 2.2, r = document.createElement('span');
      r.className = 'ripple'; r.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - b.left - d / 2}px;top:${e.clientY - b.top - d / 2}px`;
      el.appendChild(r); setTimeout(() => r.remove(), 700);
    }
    if (el.matches('.btn-primary,.btn-light') && !calm) burst(e.clientX, e.clientY, ['#5aa9ff', '#3fd8f0', '#ffffff']);
  });
  // Hover tick
  let lastHover = 0;
  document.addEventListener('pointerover', e => {
    const el = e.target.closest('.btn,.nav-link'); if (!el || el.contains(e.relatedTarget) || e.pointerType === 'touch') return;
    const n = performance.now(); if (n - lastHover > 90) { lastHover = n; sfx.hover(); }
  });

  function burst(x, y, colors) {
    for (let i = 0; i < 14; i++) {
      const p = document.createElement('i'); p.className = 'burst'; p.style.background = colors[i % colors.length];
      p.style.left = x - 3 + 'px'; p.style.top = y - 3 + 'px'; document.body.appendChild(p);
      const a = Math.random() * 6.28, d = 40 + Math.random() * 70;
      p.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) scale(0)`, opacity: 0 }],
        { duration: 600 + Math.random() * 300, easing: 'cubic-bezier(.2,.7,.2,1)' }).onfinish = () => p.remove();
    }
  }

  // Magnetic primary buttons
  if (matchMedia('(hover:hover)').matches && !calm) {
    document.querySelectorAll('.btn-primary,.btn-light').forEach(b => {
      b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .14}px,${(e.clientY - r.top - r.height / 2) * .22 - 2}px)`; });
      b.addEventListener('pointerleave', () => { b.style.transform = ''; });
    });
    // Cursor glow
    const g = document.createElement('div'); g.className = 'cursor-glow'; document.body.appendChild(g);
    let tx = 0, ty = 0, cx = 0, cy = 0;
    addEventListener('pointermove', e => { tx = e.clientX; ty = e.clientY; g.style.opacity = 1; }, { passive: true });
    (function loop() { cx += (tx - cx) * .12; cy += (ty - cy) * .12; g.style.transform = `translate(${cx}px,${cy}px)`; requestAnimationFrame(loop); })();
  }

  // Count-up for metric numbers (ignores its own writes so it can't retrigger itself)
  const animateNum = el => {
    const raw = el.textContent.trim();
    if (raw === el._last || !/^[\d,]+$/.test(raw)) return;
    const to = +raw.replace(/,/g, ''), id = (el._id = (el._id || 0) + 1), t0 = performance.now(), dur = 1100;
    el._to = raw;
    (function step(n) {
      if (el._id !== id) return;
      const k = Math.min((n - t0) / dur, 1);
      el._last = k < 1 ? Math.round(to * (1 - Math.pow(1 - k, 3))).toLocaleString('en-IN') : raw;
      el.textContent = el._last;
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  };
  const NUMS = '.metric strong,.kpi strong';
  document.querySelectorAll(NUMS).forEach(el => {
    new MutationObserver(() => animateNum(el)).observe(el, { childList: true, characterData: true, subtree: true }); animateNum(el);
  });
  // replay the count-up whenever the dashboard is opened
  document.querySelectorAll('[data-launch],#homeBtn').forEach(b => b.addEventListener('click', () => setTimeout(() => document.querySelectorAll(NUMS).forEach(el => { if (el._to) { el._last = undefined; el.textContent = el._to; } }), 60)));

  // Scroll reveal for feature cards
  if (!calm && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.replace('fx-hide', 'fx-in'); io.unobserve(e.target); } }), { threshold: .15 });
    document.querySelectorAll('.features article').forEach((el, i) => { el.style.setProperty('--d', i * .12 + 's'); el.classList.add('fx-hide'); io.observe(el); });
  }

  // Prediction feedback: sound + toast + particles
  const toastEl = document.createElement('div'); toastEl.className = 'toast'; document.body.appendChild(toastEl);
  let tt; const toast = (msg, c) => { toastEl.innerHTML = `<i style="--c:${c}"></i>${msg}`; toastEl.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => toastEl.classList.remove('show'), 3200); };
  const res = document.getElementById('predictionResult');
  if (res) new MutationObserver(() => {
    const badge = res.querySelector('.risk-badge'), gauge = res.querySelector('.gauge'); if (!badge || !gauge || gauge.dataset.done) return;
    gauge.dataset.done = 1; const lvl = badge.textContent.toLowerCase(), pct = gauge.textContent;
    const c = lvl.includes('high') ? '#ff6f91' : lvl.includes('medium') ? '#fbbf24' : '#34d399';
    (lvl.includes('high') ? sfx.bad : lvl.includes('medium') ? sfx.warn : sfx.good)();
    toast(`${badge.textContent} · ${pct} churn probability`, c);
    if (!calm) { const r = gauge.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, [c, '#ffffff']); }
  }).observe(res, { childList: true });
})();
