// Theme switcher: 5 palettes. Sets <html data-theme>, updates the 3D globe + charts, remembers the choice.
(() => {
  const THEMES = {
    midnight: { name: 'Midnight', sub: 'Enterprise blue', bg: '#05070d', a: '#4f8bff', g: { dots: '#5aa9ff', churn: '#ff6f91', core: '#060a14', rim: '#4f8bff', line: '#79b4ff', pulse: '#ffffff' } },
    aurora:   { name: 'Aurora',   sub: 'Emerald & teal', bg: '#04100d', a: '#19c39a', g: { dots: '#3ee0b5', churn: '#ff6f91', core: '#05110d', rim: '#19c39a', line: '#7ff0cf', pulse: '#eafff7' } },
    sunset:   { name: 'Sunset',   sub: 'Warm amber',     bg: '#150d0f', a: '#ff7a45', g: { dots: '#ffa06b', churn: '#c26bff', core: '#12080a', rim: '#ff7a45', line: '#ffc08f', pulse: '#fff1e8' } },
    violet:   { name: 'Violet',   sub: 'Original look',  bg: '#11142b', a: '#8b6cff', g: { dots: '#a993ff', churn: '#ff6fa8', core: '#0b0d22', rim: '#8b6cff', line: '#b9a7ff', pulse: '#ffffff' } },
    light:    { name: 'Daylight', sub: 'Clean light',    bg: '#f4f7fc', a: '#2563eb', g: { dots: '#2563eb', churn: '#e11d48', core: '#e4ecfb', rim: '#3b82f6', line: '#3b82f6', pulse: '#1d4ed8', light: true } }
  };
  let cur = 'midnight'; try { cur = localStorage.getItem('tiq-theme') || cur; } catch (e) {}
  if (!THEMES[cur]) cur = 'midnight';

  const dock = document.createElement('div'); dock.className = 'dock';
  const snd = document.querySelector('.snd-toggle'); if (snd) dock.appendChild(snd);
  const btn = document.createElement('button'); btn.className = 'theme-btn'; btn.setAttribute('aria-haspopup', 'true'); btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML = '<i class="sw"></i><span></span>';
  const pop = document.createElement('div'); pop.className = 'theme-pop'; pop.setAttribute('role', 'radiogroup'); pop.setAttribute('aria-label', 'Theme');
  pop.innerHTML = '<h4>Theme</h4>' + Object.entries(THEMES).map(([k, t]) =>
    `<button class="theme-opt" role="radio" data-t="${k}"><i style="background:${t.bg};--a:${t.a}"></i><div>${t.name}<small>${t.sub}</small></div><svg class="ck ic" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>`).join('');
  dock.append(pop, btn); document.body.appendChild(dock);

  function redrawCharts() {
    if (typeof Chart === 'undefined' || typeof drawCharts !== 'function') return;
    ['churnChart', 'planChart', 'cityChart'].forEach(id => { const c = Chart.getChart(id); if (c) c.destroy(); });
    chartsDrawn = false; drawCharts();
  }
  function apply(k, silent) {
    cur = k; const t = THEMES[k];
    document.documentElement.setAttribute('data-theme', k);
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', t.bg);
    btn.lastChild.textContent = t.name;
    pop.querySelectorAll('.theme-opt').forEach(o => o.setAttribute('aria-checked', o.dataset.t === k));
    window.Scene3D && Scene3D.setTheme && Scene3D.setTheme(t.g);
    redrawCharts();
    try { localStorage.setItem('tiq-theme', k); } catch (e) {}
    if (!silent) window.SFX && SFX.nav();
  }
  btn.addEventListener('click', e => { e.stopPropagation(); const o = pop.classList.toggle('open'); btn.setAttribute('aria-expanded', o); window.SFX && SFX.click(); });
  pop.addEventListener('click', e => { const o = e.target.closest('.theme-opt'); if (o) apply(o.dataset.t); });
  document.addEventListener('click', e => { if (!dock.contains(e.target)) { pop.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') pop.classList.remove('open'); });
  apply(cur, true);
})();
