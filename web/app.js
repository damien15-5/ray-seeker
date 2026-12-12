const RAY_API_BASE = 'https://utyotajopicntbdbkbgk.supabase.co/functions/v1/ray-api';

const FALLBACK_STOCKS = [
  { symbol: 'NVDAx', name: 'NVIDIA xStock', address: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh', price_usd: 128.50, price_change_24h_pct: null },
  { symbol: 'TSLAx', name: 'Tesla xStock', address: 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB', price_usd: 346.02, price_change_24h_pct: null },
  { symbol: 'SPYx', name: 'SP500 xStock', address: 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W', price_usd: 709.45, price_change_24h_pct: null },
  { symbol: 'QQQx', name: 'Nasdaq xStock', address: 'Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ', price_usd: 636.75, price_change_24h_pct: null },
  { symbol: 'GOOGLx', name: 'Alphabet xStock', address: 'XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN', price_usd: 274.21, price_change_24h_pct: null },
  { symbol: 'METAx', name: 'Meta xStock', address: 'Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu', price_usd: 615.40, price_change_24h_pct: null },
  { symbol: 'AMZNx', name: 'Amazon xStock', address: 'Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg', price_usd: 212.10, price_change_24h_pct: null },
  { symbol: 'MSFTx', name: 'Microsoft xStock', address: 'XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX', price_usd: 441.20, price_change_24h_pct: null },
  { symbol: 'COINx', name: 'Coinbase xStock', address: 'Xs7ZdzSHLU9ftNJsii5fCeJhoRWSC32SQGzGQtePxNu', price_usd: 288.45, price_change_24h_pct: null },
  { symbol: 'HOODx', name: 'Robinhood xStock', address: 'XsvNBAYkrDRNhA7wPHQfX3ZUXZyZLdnCQDfHZ56bzpg', price_usd: 49.80, price_change_24h_pct: null },
  { symbol: 'MSTRx', name: 'Strategy xStock', address: 'XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ', price_usd: 356.10, price_change_24h_pct: null },
  { symbol: 'CRCLx', name: 'Circle xStock', address: 'XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1', price_usd: 158.90, price_change_24h_pct: null },
  { symbol: 'GLDx', name: 'Gold xStock', address: 'Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re', price_usd: 268.40, price_change_24h_pct: null },
];

const FALLBACK_LIBRA = {
  token: {
    symbol: 'LIBRA',
    name: 'LIBRA',
    price_usd: 0.001557,
    liquidity_usd: 329000,
    top_10_holder_pct: 98.8,
    mint_authority_active: false,
    developer_holding_percentage: 0,
    buys_24h: 72,
    sells_24h: 8,
    socials: { twitter: 'JMilei', websites: [], telegram: null, discord: null, count: 1 },
  },
  verdict: 'HIGH_RISK',
  safety_score: 25,
  counter_pick: {
    symbol: 'mihao',
    price_usd: 0.00048,
    note: 'Trending · MCap matched · CoinGecko Onchain',
  },
  risk_breakdown: [
    { label: 'CoinGecko GT Score', value: '43/100', impact: 0, status: 'fail', reason: 'Low base score across CoinGecko Onchain telemetry.' },
    { label: 'Top 10 Holders (incl. LP)', value: '98.8%', impact: -32, status: 'fail', reason: 'Exceeds your 60% Top-10 guardrail (includes LP & largest wallets).' },
    { label: 'Pool Liquidity', value: '$329K', impact: 0, status: 'pass', reason: 'Meets minimum pool liquidity guardrail.' },
    { label: 'Mint & Freeze Authority', value: 'Disabled', impact: 4, status: 'pass', reason: 'Mint and freeze authorities are disabled.' },
    { label: 'Socials & Identity', value: 'X only', impact: -4, status: 'warn', reason: 'Only 1 social channel verified on CoinGecko.' },
  ],
  roast: 'LIBRA is flagged HIGH_RISK (25/100) because the top 10 holders control 98.8% of supply. Ray recommends pivoting to a lower-concentration trending Solana alternative matched to your tier.',
};

function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function fmtUsd(val) {
  if (val == null || !Number.isFinite(Number(val))) return 'N/A';
  const n = Number(val);
  if (n >= 1000) return `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  if (n >= 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(6)}`;
}

function fmtLiq(val) {
  if (val == null || !Number.isFinite(Number(val))) return 'N/A';
  const n = Number(val);
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1_000)}K`;
  return `$${Math.round(n)}`;
}

// Theme Toggle
const rootEl = document.documentElement;
const themeBtn = document.getElementById('themeToggle');
const sunIcon = document.getElementById('themeIconSun');
const moonIcon = document.getElementById('themeIconMoon');

function applyTheme(mode) {
  rootEl.setAttribute('data-theme', mode);
  try {
    localStorage.setItem('ray.web.theme', mode);
  } catch {
    // Ignore storage restriction
  }
  if (mode === 'light') {
    sunIcon.classList.add('hidden');
    moonIcon.classList.remove('hidden');
  } else {
    sunIcon.classList.remove('hidden');
    moonIcon.classList.add('hidden');
  }
}

try {
  const saved = localStorage.getItem('ray.web.theme');
  applyTheme(saved === 'light' ? 'light' : 'dark');
} catch {
  applyTheme('dark');
}

themeBtn?.addEventListener('click', () => {
  const current = rootEl.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  applyTheme(current === 'light' ? 'dark' : 'light');
});

// Live Scanner Preview Rendering
const liveSheetBody = document.getElementById('liveSheetBody');
const scannerApiBadge = document.getElementById('scannerApiBadge');
const scanInput = document.getElementById('scanInput');
const liveScanForm = document.getElementById('liveScanForm');

function renderScanResult(data) {
  if (!liveSheetBody || !data) return;
  const tok = data.token || {};
  const score = data.safety_score ?? (tok.gt_score != null ? Math.round(tok.gt_score) : '—');
  const verdict = data.verdict || 'CAUTION';
  const verdictClass =
    verdict === 'SAFE' ? 'verdict-safe' : verdict === 'CAUTION' ? 'verdict-caution' : 'verdict-danger';
  const ringColor =
    verdict === 'SAFE' ? 'var(--safe)' : verdict === 'CAUTION' ? 'var(--caution)' : 'var(--danger)';

  const top10Str =
    tok.top_10_holder_pct != null
      ? `${Number(tok.top_10_holder_pct).toFixed(1)}%`
      : tok.holders_indexing
        ? 'Indexing (<60s)'
        : 'N/A';

  const socials = tok.socials;
  const socialParts = [];
  if (socials?.twitter) socialParts.push('X');
  if (socials?.telegram) socialParts.push('TG');
  if (socials?.websites?.length) socialParts.push('Web');
  if (socials?.discord) socialParts.push('Discord');
  const socialsStr = socials ? (socialParts.length ? socialParts.join(' · ') : 'None') : '—';

  const flowStr =
    tok.buys_24h != null && tok.sells_24h != null
      ? `${Math.round(tok.buys_24h)}B / ${Math.round(tok.sells_24h)}S`
      : '—';

  const breakdownRows = (data.risk_breakdown || [])
    .map((f) => {
      const impLabel =
        f.impact > 0 ? `+${f.impact}` : f.impact < 0 ? `${f.impact}` : f.status === 'pass' ? 'Pass' : 'Info';
      return `
        <div class="bd-row">
          <div class="bd-left">
            <strong>${escapeHtml(f.label)}</strong>
            <span>${escapeHtml(f.reason)}</span>
          </div>
          <div class="bd-right">
            <span class="mono">${escapeHtml(f.value)}</span>
            <span class="bd-impact impact-${escapeHtml(f.status || 'info')}">${escapeHtml(impLabel)}</span>
          </div>
        </div>`;
    })
    .join('');

  const counterHtml =
    verdict !== 'SAFE' && data.counter_pick
      ? `
        <div class="counter-pick-box">
          <div>
            <span class="cp-eyebrow">Ray Recommendation</span>
            <div class="cp-title tabular">${escapeHtml(data.counter_pick.symbol)} · ${escapeHtml(fmtUsd(data.counter_pick.price_usd))}</div>
            <div class="cp-note">${escapeHtml(data.counter_pick.note || '')}</div>
          </div>
        </div>`
      : '';

  liveSheetBody.innerHTML = `
    <div class="verdict-header">
      <div>
        <span class="verdict-pill ${verdictClass}">${escapeHtml(verdict.replace('_', ' '))}</span>
        <h3 class="tok-title">${escapeHtml(tok.name || tok.symbol || 'Token')}</h3>
        <p class="tok-sub tabular">${escapeHtml(tok.symbol || 'TOKEN')} · ${escapeHtml(fmtUsd(tok.price_usd))}</p>
      </div>
      <div class="score-ring" style="border-color: ${ringColor}">
        <span class="score-num tabular">${escapeHtml(score)}</span>
        <span class="score-lbl">SAFETY</span>
      </div>
    </div>

    <div class="mini-metrics-strip">
      <div class="mini-m-col">
        <span class="mini-m-lbl">Top 10 · LP</span>
        <span class="mini-m-val tabular">${escapeHtml(top10Str)}</span>
      </div>
      <div class="mini-m-col">
        <span class="mini-m-lbl">Liquidity</span>
        <span class="mini-m-val tabular">${escapeHtml(fmtLiq(tok.liquidity_usd))}</span>
      </div>
      <div class="mini-m-col">
        <span class="mini-m-lbl">Socials / Flow</span>
        <span class="mini-m-val tabular">${escapeHtml(socialsStr)} · ${escapeHtml(flowStr)}</span>
      </div>
    </div>

    <div class="breakdown-card">
      <div class="breakdown-head">
        <span>How Ray Graded This (${escapeHtml(score)}/100)</span>
        <span class="mono" style="color: var(--azure-text)">CoinGecko Onchain</span>
      </div>
      <div class="breakdown-rows">${breakdownRows}</div>
    </div>

    ${counterHtml}

    <p class="roast-box">${escapeHtml(data.roast || data.grading_summary || '')}</p>
  `;
}

async function runLiveCheck(query) {
  const q = String(query || '').trim();
  if (!q) return;
  if (scanInput) scanInput.value = q;
  if (scannerApiBadge) scannerApiBadge.textContent = 'Scanning CoinGecko…';
  try {
    const resp = await fetch(`${RAY_API_BASE}/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: q, rules: {} }),
    });
    const json = await resp.json();
    if (!resp.ok) throw new Error(json.detail || `HTTP ${resp.status}`);
    renderScanResult(json);
    if (scannerApiBadge) scannerApiBadge.textContent = 'Live CoinGecko';
  } catch (err) {
    if (scannerApiBadge) scannerApiBadge.textContent = 'Snapshot Fallback';
    if (q.toUpperCase() === 'LIBRA') {
      renderScanResult(FALLBACK_LIBRA);
    } else if (liveSheetBody) {
      liveSheetBody.innerHTML = `<p class="roast-box">Could not reach backend (${escapeHtml(err.message)}). Install the APK or retry shortly.</p>`;
    }
  }
}

liveScanForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  runLiveCheck(scanInput?.value || 'LIBRA');
});

document.querySelectorAll('.quick-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    const q = btn.getAttribute('data-query');
    if (q) runLiveCheck(q);
  });
});

// Live Solana Tokenized Stocks Shelf
const stocksShelf = document.getElementById('stocksShelf');
const refreshStocksBtn = document.getElementById('refreshStocksBtn');

function renderStocks(stocks) {
  if (!stocksShelf) return;
  stocksShelf.innerHTML = (stocks || [])
    .map((s) => {
      const chg = s.price_change_24h_pct;
      const badgeCls = chg == null ? '' : chg >= 0 ? 'pos' : 'neg';
      const badgeText = chg == null ? 'xStock' : `${chg > 0 ? '+' : ''}${Number(chg).toFixed(1)}%`;
      return `
        <button type="button" class="stock-tile" data-address="${escapeHtml(s.address)}" aria-label="Scan ${escapeHtml(s.symbol)} live">
          <div class="stock-top">
            <span class="stock-sym">${escapeHtml(s.symbol)}</span>
            <span class="stock-badge tabular ${badgeCls}">${escapeHtml(badgeText)}</span>
          </div>
          <span class="stock-name">${escapeHtml(s.name)}</span>
          <span class="stock-price tabular">${escapeHtml(fmtUsd(s.price_usd))}</span>
        </button>`;
    })
    .join('');

  stocksShelf.querySelectorAll('.stock-tile').forEach((tile) => {
    tile.addEventListener('click', () => {
      const addr = tile.getAttribute('data-address');
      if (addr) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        runLiveCheck(addr);
      }
    });
  });
}

async function loadLiveStocks() {
  renderStocks(FALLBACK_STOCKS);
  try {
    const resp = await fetch(`${RAY_API_BASE}/stocks`);
    if (!resp.ok) return;
    const data = await resp.json();
    if (Array.isArray(data.stocks) && data.stocks.length > 0) {
      renderStocks(data.stocks);
    }
  } catch {
    // Keep fallback snapshot
  }
}

refreshStocksBtn?.addEventListener('click', loadLiveStocks);

// Interactive You vs Ray Widget Mood Simulator
const MOOD_STATES = {
  laugh: {
    emoji: '😂',
    youVal: '-34.2%',
    youColor: '#fca5a5',
    rayVal: '+18.4%',
    rayColor: '#6ee7b7',
    caption: 'Ray is laughing at that override.',
    formula: 'if (overrideCount > 0 && rayRoi > youOverrideRoi) widgetMood = "😂";',
  },
  angry: {
    emoji: '😡',
    youVal: '+42.0%',
    youColor: '#6ee7b7',
    rayVal: '+6.1%',
    rayColor: '#cbd5e1',
    caption: 'Your override actually beat Ray — Ray is fuming!',
    formula: 'if (overrideCount > 0 && rayRoi < youOverrideRoi) widgetMood = "😡";',
  },
  neutral: {
    emoji: '⚡',
    youVal: '—',
    youColor: '#cbd5e1',
    rayVal: '+14.8%',
    rayColor: '#6ee7b7',
    caption: 'You followed Ray cleanly — no override triggered.',
    formula: 'if (overrideCount === 0) widgetMood = ""; // Only reacts when you override Ray',
  },
};

const widgetMoodEmoji = document.getElementById('widgetMoodEmoji');
const widgetYouVal = document.getElementById('widgetYouVal');
const widgetRayVal = document.getElementById('widgetRayVal');
const widgetCaption = document.getElementById('widgetCaption');
const moodFormulaText = document.getElementById('moodFormulaText');

document.querySelectorAll('.mood-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.mood-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const key = btn.getAttribute('data-mood') || 'laugh';
    const s = MOOD_STATES[key] || MOOD_STATES.laugh;
    if (widgetMoodEmoji) widgetMoodEmoji.textContent = s.emoji;
    if (widgetYouVal) {
      widgetYouVal.textContent = s.youVal;
      widgetYouVal.style.color = s.youColor;
    }
    if (widgetRayVal) {
      widgetRayVal.textContent = s.rayVal;
      widgetRayVal.style.color = s.rayColor;
    }
    if (widgetCaption) widgetCaption.textContent = s.caption;
    if (moodFormulaText) moodFormulaText.textContent = s.formula;
  });
});

// Initial live hydration
renderScanResult(FALLBACK_LIBRA);
runLiveCheck('LIBRA');
loadLiveStocks();
