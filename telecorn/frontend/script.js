const homePage = document.getElementById('homePage');
const dashboardPage = document.getElementById('dashboardPage');

// Every "open dashboard" button (top bar, hero)
document.querySelectorAll('[data-launch]').forEach(btn => btn.addEventListener('click', () => {
  homePage.classList.add('hidden');
  dashboardPage.classList.remove('hidden');
  window.scrollTo(0, 0);
  window.Scene3D && Scene3D.setMode('dash');
  drawCharts();
  animateBars();
}));

document.getElementById('homeBtn').addEventListener('click', (event) => {
  event.preventDefault();
  dashboardPage.classList.add('hidden');
  homePage.classList.remove('hidden');
  window.scrollTo(0, 0);
  window.Scene3D && Scene3D.setMode('home');
});

const FALLBACK_STATS = {"total_customers":8000,"churned_customers":2379,"retained_customers":5621,"churn_rate":29.74,"retention_rate":70.26,"top_plan":{"plan":"Basic","retention_rate":72.29},"plans":[],"payment_churn":[],"support_calls_churn":[],"city_churn":[]};
const API_BASE = location.protocol === 'file:' ? 'http://127.0.0.1:8000' : '';
let stats = null;
let chartsDrawn = false;

const cv = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const COLORS = { get blue() { return cv('--blue'); }, get sky() { return cv('--blue-2'); }, get cyan() { return cv('--cyan'); }, get rose() { return cv('--rose'); }, green: '#34d399', amber: '#fbbf24' };
const fmt = n => Number(n).toLocaleString('en-IN');
const setTag = (text, ok) => {
  const tag = document.getElementById('dataTag');
  tag.innerHTML = `<i></i>${text}`;
  tag.classList.toggle('off', !ok);
};

async function loadStats() {
  let live = null;
  try {
    const res = await fetch(`${API_BASE}/api/stats`);
    if (!res.ok) throw new Error(res.status);
    live = await res.json();
  } catch (err) {
    console.warn('Stats API unavailable:', err);
  }
  if (live) {
    stats = live;
    renderStats();
    setTag('Live data', true);
  } else {
    stats = FALLBACK_STATS; renderStats();
    setTag('Snapshot data', false);
    document.getElementById('apiNotice').innerHTML =
      '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg><span><b>Backend not reachable — showing saved snapshot counts.</b> For live charts and predictions start it with <code>uvicorn backend.main:app --reload</code> from the project folder, then refresh.</span>';
  }
}

function animateBars() {
  if (!stats) return;
  requestAnimationFrame(() => {
    document.getElementById('barChurn').style.width = `${stats.churn_rate}%`;
    document.getElementById('barRetain').style.width = `${stats.retention_rate}%`;
  });
}

function renderStats() {
  window.Scene3D && Scene3D.setChurn(stats.churn_rate / 100);
  [['hTotal', fmt(stats.total_customers)], ['hChurned', fmt(stats.churned_customers)], ['hRetained', fmt(stats.retained_customers)], ['hTopPlan', stats.top_plan.plan]]
    .forEach(([id, v]) => { const el = document.getElementById(id); if (el) el.textContent = v; });
  document.getElementById('mTotal').textContent = fmt(stats.total_customers);
  document.getElementById('mChurned').textContent = fmt(stats.churned_customers);
  document.getElementById('mChurnedPct').textContent = `${stats.churn_rate.toFixed(2)}% of customers`;
  document.getElementById('mRetained').textContent = fmt(stats.retained_customers);
  document.getElementById('mRetainedPct').textContent = `${stats.retention_rate.toFixed(2)}% retained`;
  document.getElementById('mTopPlan').textContent = stats.top_plan.plan;
  document.getElementById('mTopPlanPct').textContent = `${stats.top_plan.retention_rate.toFixed(2)}% retention rate`;

  if (stats.plans.length) document.getElementById('planTableBody').innerHTML = stats.plans.map(p =>
    `<tr><td>${p.plan}</td><td>${fmt(p.total)}</td><td>${fmt(p.retained)}</td><td>${p.retention_rate.toFixed(2)}%</td><td>#${p.rank}</td></tr>`).join('');

  if (!stats.plans.length) { drawCharts(); if (!dashboardPage.classList.contains('hidden')) animateBars(); return; }
  const pay = stats.payment_churn;
  document.getElementById('insPayment').textContent =
    `Churn is highest for ${pay[0].payment_mode} (${pay[0].churn_rate.toFixed(1)}%) and lowest for ${pay[pay.length - 1].payment_mode} (${pay[pay.length - 1].churn_rate.toFixed(1)}%).`;
  const worst = stats.plans[stats.plans.length - 1];
  document.getElementById('insPlan').textContent =
    `${stats.top_plan.plan} retains ${stats.top_plan.retention_rate.toFixed(2)}% of customers; ${worst.plan} retains the fewest at ${worst.retention_rate.toFixed(2)}%.`;
  const calls = stats.support_calls_churn;
  const hi = calls.reduce((a, b) => (b.churn_rate > a.churn_rate ? b : a));
  document.getElementById('insSupport').textContent =
    `Churn rate peaks at ${hi.churn_rate.toFixed(1)}% for customers with ${hi.calls} support calls, against ${stats.churn_rate.toFixed(1)}% overall.`;

  drawCharts();
  if (!dashboardPage.classList.contains('hidden')) animateBars();
}

function drawCharts() {
  if (chartsDrawn || !stats || typeof Chart === 'undefined') return;
  if (dashboardPage.classList.contains('hidden')) return; // draw once the dashboard is visible
  chartsDrawn = true;
  Chart.defaults.color = cv('--muted');
  Chart.defaults.font.family = 'Inter, sans-serif';
  Chart.defaults.font.size = 12;
  Chart.defaults.plugins.tooltip.backgroundColor = `rgba(${cv('--surf-rgb')},.96)`;
  Chart.defaults.plugins.tooltip.borderColor = `rgba(${cv('--fg')},.14)`;
  Chart.defaults.plugins.tooltip.borderWidth = 1;
  Chart.defaults.plugins.tooltip.padding = 10;
  Chart.defaults.plugins.tooltip.cornerRadius = 9;
  Chart.defaults.plugins.tooltip.titleColor = cv('--text');
  Chart.defaults.plugins.tooltip.bodyColor = cv('--text-2');
  const grid = { color: `rgba(${cv('--fg')},.07)` };

  new Chart(document.getElementById('churnChart'), {
    type: 'doughnut',
    data: {
      labels: ['Retained', 'Churned'],
      datasets: [{ data: [stats.retained_customers, stats.churned_customers], backgroundColor: [COLORS.sky, COLORS.rose], borderColor: cv('--surf'), borderWidth: 3, hoverOffset: 6 }]
    },
    options: { maintainAspectRatio: false, cutout: '74%', plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, pointStyle: 'circle', padding: 20, boxWidth: 8 } } } }
  });

  new Chart(document.getElementById('planChart'), {
    type: 'bar',
    data: {
      labels: stats.plans.map(p => p.plan),
      datasets: [{ label: 'Retention rate', data: stats.plans.map(p => p.retention_rate), backgroundColor: [COLORS.blue, cv('--btn-2'), COLORS.sky], borderRadius: 8, maxBarThickness: 44 }]
    },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, border: { display: false } }, y: { min: 0, max: 100, grid, border: { display: false }, ticks: { callback: v => v + '%' } } } }
  });

  new Chart(document.getElementById('cityChart'), {
    type: 'bar',
    data: {
      labels: stats.city_churn.map(c => c.city),
      datasets: [{ label: 'Churned customers', data: stats.city_churn.map(c => c.churned), backgroundColor: COLORS.rose + 'd9', hoverBackgroundColor: COLORS.rose, borderRadius: 7, maxBarThickness: 36 }]
    },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, border: { display: false } }, y: { grid, border: { display: false } } } }
  });
}

loadStats();

// ---------- Sidebar navigation (also updates the page header) ----------
const navButtons = document.querySelectorAll('.nav-link');
const views = {
  overview: document.getElementById('overviewView'),
  customers: document.getElementById('customersView'),
  prediction: document.getElementById('predictionView')
};
const headers = {
  overview: ['Analytics / Overview', 'Customer overview', 'Monitor customer health and discover churn patterns.'],
  customers: ['Analytics / Customers', 'Customer insights', 'Insights computed from the dataset.'],
  prediction: ['Models / Prediction', 'Churn prediction', 'Enter customer details to estimate churn risk with the trained model.']
};
navButtons.forEach(button => {
  button.addEventListener('click', () => {
    navButtons.forEach(item => item.classList.remove('active'));
    button.classList.add('active');
    Object.values(views).forEach(view => view.classList.add('hidden'));
    views[button.dataset.view].classList.remove('hidden');
    const [crumb, title, desc] = headers[button.dataset.view];
    document.getElementById('pageCrumb').textContent = crumb;
    document.getElementById('pageTitle').textContent = title;
    document.getElementById('pageDesc').textContent = desc;
  });
});

// ---------- Prediction ----------
const RISK_COLOR = { low: '#34d399', medium: '#fbbf24', high: '#ff6f91' };
const SPARK = '<div class="result-icon"><svg viewBox="0 0 24 24"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/></svg></div>';

document.getElementById('predictionForm').addEventListener('submit', async event => {
  event.preventDefault();
  const val = id => document.getElementById(id).value;
  const payload = {
    Age: Number(val('age')),
    Gender: val('gender'),
    City: val('city'),
    Plan: val('plan'),
    Monthly_Bill: Number(val('bill')),
    Tenure_Months: Number(val('tenure')),
    Complaints: Number(val('complaints')),
    Payment_Mode: val('payment'),
    Internet_Usage_GB: Number(val('usage')),
    Customer_Support_Calls: Number(val('calls'))
  };
  const box = document.getElementById('predictionResult');
  box.innerHTML = `${SPARK}<small>Prediction</small><h3>Scoring…</h3>`;
  try {
    const res = await fetch(`${API_BASE}/api/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      let msg = `Server error ${res.status}`;
      try {
        const body = await res.json();
        msg = Array.isArray(body.detail)
          ? body.detail.map(e => `${(e.loc || []).slice(1).join('.')}: ${e.msg}`).join('; ')
          : (body.detail || msg);
      } catch (_) { /* non-JSON error body */ }
      throw new Error(msg);
    }
    const r = await res.json();
    window.Scene3D && Scene3D.setRisk(r.risk_level);
    const key = String(r.risk_level).toLowerCase();
    const color = RISK_COLOR[key] || RISK_COLOR.low;
    const drivers = r.drivers.map(d =>
      `<li>${d.feature}<i class="${d.effect.includes('increases') ? 'up' : 'down'}">${d.effect}</i></li>`).join('');
    box.innerHTML = `
      <small class="risk-badge" style="--c:${color}">${r.risk_level} churn risk</small>
      <div class="gauge" style="--p:${r.churn_probability};--c:${color}"><b>${r.churn_probability.toFixed(1)}%</b></div>
      <div class="gauge-cap">Probability to churn</div>
      <p>Model verdict: <b>${r.churn_prediction === 'Yes' ? 'Likely to churn' : 'Likely to stay'}</b> · Retention probability ${r.retention_probability.toFixed(1)}%.</p>
      ${drivers ? `<p class="drivers-title">Biggest factors</p><ul class="drivers">${drivers}</ul>` : ''}`;
  } catch (err) {
    box.innerHTML = `<div class="result-icon" style="color:#ff6f91">!</div><small>Error</small><h3>Prediction failed</h3><p>${err.message}. Make sure the backend is running (<code>uvicorn backend.main:app --reload</code>).</p>`;
  }
});

// ---------- Card interaction: cursor spotlight + subtle 3D tilt ----------
const finePointer = matchMedia('(hover: hover)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (finePointer) {
  document.querySelectorAll('.panel,.metric,.features article').forEach(el => {
    const tilt = !calm && !el.matches('.form-panel,.table-panel,.prediction-result');
    if (tilt) el.classList.add('tilt');
    el.addEventListener('pointermove', e => {
      const b = el.getBoundingClientRect();
      const x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
      el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
      el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
      if (tilt) el.style.transform = `perspective(1000px) rotateX(${((.5 - y) * 4).toFixed(2)}deg) rotateY(${((x - .5) * 4).toFixed(2)}deg) translateY(-2px)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}
