(function () {
  "use strict";

  var API_BASE = "https://utyotajopicntbdbkbgk.supabase.co/functions/v1/ray-api";

  var themeToggle = document.getElementById("theme-toggle");
  var scannerForm = document.getElementById("scanner-form");
  var tokenInput = document.getElementById("token-input");
  var scanSubmit = document.getElementById("scan-submit");
  var scannerState = document.getElementById("scanner-state");
  var scannerError = document.getElementById("scanner-error");
  var scannerResult = document.getElementById("scanner-result");
  var presetButtons = document.querySelectorAll(".preset-btn");

  var resSymbol = document.getElementById("res-symbol");
  var resName = document.getElementById("res-name");
  var resAddress = document.getElementById("res-address");
  var resVerdict = document.getElementById("res-verdict");
  var resScore = document.getElementById("res-score");
  var resPrice = document.getElementById("res-price");
  var resLiquidity = document.getElementById("res-liquidity");
  var resTop10 = document.getElementById("res-top10");
  var resTxs = document.getElementById("res-txs");
  var resCounterBox = document.getElementById("res-counter-box");
  var resCounterPair = document.getElementById("res-counter-pair");
  var resCounterNote = document.getElementById("res-counter-note");
  var resRoast = document.getElementById("res-roast");
  var resGradingSummary = document.getElementById("res-grading-summary");
  var resBreakdownList = document.getElementById("res-breakdown-list");
  var resBreakdownDetails = document.getElementById("res-breakdown-details");

  var stocksGrid = document.getElementById("stocks-grid");
  var refreshStocksBtn = document.getElementById("refresh-stocks-btn");

  var moodButtons = document.querySelectorAll(".mood-btn");
  var androidWidget = document.getElementById("android-widget");
  var widgetBadge = document.getElementById("widget-badge");
  var widgetMoodFace = document.getElementById("widget-mood-face");
  var widgetHeadline = document.getElementById("widget-headline");
  var widgetSubline = document.getElementById("widget-subline");
  var widgetPasteBtn = document.getElementById("widget-paste-btn");

  var activeAbortController = null;

  function formatUsd(value) {
    if (value === null || value === undefined || isNaN(Number(value))) {
      return "—";
    }
    var n = Number(value);
    if (n === 0) return "$0.00";
    if (n < 0.0001) return "$" + n.toExponential(2);
    if (n < 1) return "$" + n.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
    if (n < 1000) return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (n < 1e6) return "$" + (n / 1e3).toFixed(1) + "K";
    if (n < 1e9) return "$" + (n / 1e6).toFixed(2) + "M";
    return "$" + (n / 1e9).toFixed(2) + "B";
  }

  function formatCompactInt(value) {
    if (value === null || value === undefined || isNaN(Number(value))) {
      return "—";
    }
    var n = Number(value);
    if (n >= 1000) return (n / 1000).toFixed(1) + "K";
    return String(Math.round(n));
  }

  function sanitizeText(str) {
    return String(str === null || str === undefined ? "" : str);
  }

  function setPresetActive(query) {
    var lower = sanitizeText(query).trim().toLowerCase();
    presetButtons.forEach(function (btn) {
      var target = sanitizeText(btn.getAttribute("data-query")).toLowerCase();
      btn.classList.toggle("is-active", target === lower);
    });
  }

  // Theme Toggle
  if (themeToggle) {
    themeToggle.addEventListener("click", function () {
      var current = document.documentElement.getAttribute("data-theme") || "light";
      var next = current === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try {
        localStorage.setItem("ray_theme", next);
      } catch (e) {}
    });
  }

  // Scanner
  function renderScanResult(data) {
    var token = data.token || {};
    var verdict = data.verdict || "CAUTION";
    var score = data.safety_score !== undefined ? data.safety_score : "—";

    resSymbol.textContent = sanitizeText(token.symbol || "TOKEN");
    resName.textContent = sanitizeText(token.name || "");
    resAddress.textContent = sanitizeText(token.address || "Solana SPL");

    resVerdict.textContent = verdict.replace("_", " ");
    resVerdict.className = "verdict-label verdict-" + verdict;
    resScore.textContent = sanitizeText(score);

    resPrice.textContent = formatUsd(token.price_usd);
    resLiquidity.textContent = formatUsd(token.liquidity_usd);

    if (token.holders_indexing) {
      resTop10.textContent = "Indexing...";
    } else if (token.top_10_holder_pct !== null && token.top_10_holder_pct !== undefined) {
      resTop10.textContent = Number(token.top_10_holder_pct).toFixed(1) + "%";
    } else {
      resTop10.textContent = "N/A";
    }

    if (token.buys_24h !== undefined && token.sells_24h !== undefined) {
      resTxs.textContent = formatCompactInt(token.buys_24h) + " / " + formatCompactInt(token.sells_24h);
    } else {
      resTxs.textContent = "—";
    }

    if (verdict !== "SAFE" && data.counter_pick && data.counter_pick.symbol) {
      resCounterBox.hidden = false;
      resCounterPair.textContent = data.counter_pick.symbol + " · " + formatUsd(data.counter_pick.price_usd);
      resCounterNote.textContent = sanitizeText(
        data.counter_pick.note || ("Lower-risk alternative in a similar market-cap range: " + data.counter_pick.symbol)
      );
    } else {
      resCounterBox.hidden = true;
    }

    if (data.roast) {
      resRoast.hidden = false;
      resRoast.textContent = sanitizeText(data.roast);
    } else {
      resRoast.hidden = true;
    }

    resGradingSummary.textContent = sanitizeText(
      data.grading_summary || "8-factor deterministic audit from CoinGecko Onchain Analyst endpoints."
    );

    resBreakdownList.innerHTML = "";
    var breakdown = Array.isArray(data.risk_breakdown) ? data.risk_breakdown : [];
    breakdown.forEach(function (item) {
      var row = document.createElement("div");
      row.className = "factor-row";

      var top = document.createElement("div");
      top.className = "factor-top";

      var nameEl = document.createElement("span");
      nameEl.className = "factor-name";
      nameEl.textContent = sanitizeText(item.label || item.key || "Factor");

      var metaEl = document.createElement("span");
      metaEl.className = "factor-meta";
      var valEl = document.createElement("span");
      valEl.textContent = sanitizeText(item.value);

      var impactNum = Number(item.impact || 0);
      var impactEl = document.createElement("span");
      var status = sanitizeText(item.status || "").toLowerCase();
      if (status === "pass" || impactNum >= 0) {
        impactEl.className = "factor-impact-good";
        impactEl.textContent = impactNum > 0 ? "+" + impactNum : String(impactNum);
      } else if (status === "warn" || impactNum > -15) {
        impactEl.className = "factor-impact-warn";
        impactEl.textContent = String(impactNum);
      } else {
        impactEl.className = "factor-impact-bad";
        impactEl.textContent = String(impactNum);
      }

      metaEl.appendChild(valEl);
      metaEl.appendChild(impactEl);
      top.appendChild(nameEl);
      top.appendChild(metaEl);

      var reasonEl = document.createElement("p");
      reasonEl.className = "factor-reason";
      reasonEl.textContent = sanitizeText(item.reason || "");

      row.appendChild(top);
      row.appendChild(reasonEl);
      resBreakdownList.appendChild(row);
    });

    resBreakdownDetails.open = false;
    scannerResult.hidden = false;
  }

  async function runScan(query) {
    var clean = sanitizeText(query).trim();
    if (!clean) return;

    tokenInput.value = clean;
    setPresetActive(clean);

    if (activeAbortController) {
      activeAbortController.abort();
    }
    activeAbortController = new AbortController();

    scannerError.hidden = true;
    scannerState.hidden = false;
    scanSubmit.disabled = true;

    try {
      var resp = await fetch(API_BASE + "/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: clean, rules: {} }),
        signal: activeAbortController.signal,
      });

      if (!resp.ok) {
        throw new Error("Audit request failed (" + resp.status + ")");
      }

      var payload = await resp.json();
      if (payload.error) {
        throw new Error(payload.error);
      }

      renderScanResult(payload);
    } catch (err) {
      if (err && err.name === "AbortError") return;
      scannerError.textContent = (err && err.message) || "Unable to reach Ray audit service.";
      scannerError.hidden = false;
    } finally {
      scannerState.hidden = true;
      scanSubmit.disabled = false;
    }
  }

  if (scannerForm) {
    scannerForm.addEventListener("submit", function (e) {
      e.preventDefault();
      runScan(tokenInput.value);
    });
  }

  presetButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var q = btn.getAttribute("data-query");
      if (q) runScan(q);
    });
  });

  // Live 13 Solana xStocks
  async function loadStocks() {
    if (!stocksGrid) return;
    if (refreshStocksBtn) refreshStocksBtn.disabled = true;

    try {
      var resp = await fetch(API_BASE + "/stocks");
      if (!resp.ok) throw new Error("Failed to fetch xStocks (" + resp.status + ")");
      var data = await resp.json();
      var stocks = Array.isArray(data.stocks) ? data.stocks : [];

      stocksGrid.innerHTML = "";
      if (!stocks.length) {
        var empty = document.createElement("div");
        empty.className = "stock-skeleton";
        empty.textContent = "No xStocks returned right now.";
        stocksGrid.appendChild(empty);
        return;
      }

      stocks.forEach(function (stock) {
        var card = document.createElement("button");
        card.type = "button";
        card.className = "stock-card";
        card.title = "Scan " + sanitizeText(stock.symbol) + " with Ray";

        var top = document.createElement("div");
        top.className = "stock-top";

        var sym = document.createElement("span");
        sym.className = "stock-sym";
        sym.textContent = sanitizeText(stock.symbol);

        var chgNum = Number(stock.price_change_24h_pct || 0);
        var chg = document.createElement("span");
        chg.className = "stock-chg " + (chgNum >= 0 ? "up" : "down");
        chg.textContent = (chgNum >= 0 ? "+" : "") + chgNum.toFixed(2) + "%";

        top.appendChild(sym);
        top.appendChild(chg);

        var name = document.createElement("p");
        name.className = "stock-name";
        name.textContent = sanitizeText(stock.name);

        var price = document.createElement("span");
        price.className = "stock-price";
        price.textContent = formatUsd(stock.price_usd);

        card.appendChild(top);
        card.appendChild(name);
        card.appendChild(price);

        card.addEventListener("click", function () {
          var target = document.getElementById("scanner");
          if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
          runScan(stock.address || stock.symbol);
        });

        stocksGrid.appendChild(card);
      });
    } catch (err) {
      stocksGrid.innerHTML = "";
      var errBox = document.createElement("div");
      errBox.className = "stock-skeleton";
      errBox.textContent = (err && err.message) || "Failed to load xStocks feed.";
      stocksGrid.appendChild(errBox);
    } finally {
      if (refreshStocksBtn) refreshStocksBtn.disabled = false;
    }
  }

  if (refreshStocksBtn) {
    refreshStocksBtn.addEventListener("click", loadStocks);
  }

  // You vs. Ray Widget Simulator
  var WIDGET_STATES = {
    follow: {
      badge: "FOLLOWED RAY · SAFE",
      face: "✓",
      headline: "You: +11.4% · Disciplined",
      subline: "Followed Ray's caution and held $JUP instead of aping unverified pools.",
    },
    losing: {
      badge: "OVERRIDE · REKT",
      face: "😂",
      headline: "You: -38.4% · Ray: +14.2%",
      subline: "Overrode caution on $MEME — Ray's $JUP counter-pick outperformed.",
    },
    winning: {
      badge: "OVERRIDE · WINNING",
      face: "😡",
      headline: "You: +19.2% · Ray: +6.8%",
      subline: "Overrode High Risk caution on $PIPPIN and caught an early bounce.",
    },
  };

  function setWidgetMood(mood) {
    var state = WIDGET_STATES[mood] || WIDGET_STATES.losing;
    androidWidget.setAttribute("data-mood", mood);
    widgetBadge.textContent = state.badge;
    widgetMoodFace.textContent = state.face;
    widgetHeadline.textContent = state.headline;
    widgetSubline.textContent = state.subline;

    moodButtons.forEach(function (btn) {
      var active = btn.getAttribute("data-mood") === mood;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
  }

  moodButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var mood = btn.getAttribute("data-mood");
      if (mood) setWidgetMood(mood);
    });
  });

  if (widgetPasteBtn) {
    widgetPasteBtn.addEventListener("click", function () {
      var target = document.getElementById("scanner");
      if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
      runScan("Pippin");
    });
  }

  // Initial Hydration
  runScan("LIBRA");
  loadStocks();
})();
