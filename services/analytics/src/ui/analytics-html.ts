import { BRAND_COLORS } from "@campus-pulse/contracts";

/**
 * Renders the self-contained, offline-capable HTML5/CSS/JS stakeholder showcase
 * served at GET /analytics (Port 4003). Zero external CDN dependencies.
 */
export function renderAnalyticsDashboardHtml(): string {
  const orange = BRAND_COLORS.swiggyOrange;
  const charcoal = BRAND_COLORS.charcoal;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Swiggy Campus Pulse — CFO, CRT Pilot &amp; Exam-Night Analytics</title>
  <style>
    :root {
      --swiggy-orange: ${orange};
      --swiggy-orange-deep: #d96408;
      --swiggy-orange-soft: #fff3e8;
      --charcoal: ${charcoal};
      --charcoal-muted: #2c2d38;
      --bg-page: #f5f6f8;
      --bg-card: #ffffff;
      --border: #e2e5ec;
      --text-primary: #1c1c24;
      --text-secondary: #525866;
      --green: #0f7b4b;
      --green-soft: #e6f6ee;
      --red: #c62828;
      --red-soft: #fdeaea;
      --amber: #9a5b00;
      --amber-soft: #fff6e0;
      --blue: #1558b0;
      --blue-soft: #e9f1fc;
      --radius: 12px;
      --shadow: 0 2px 10px rgba(28, 28, 36, 0.06);
      --brand-color: ${orange};
    }

    *, *::before, *::after {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      background: var(--bg-page);
      color: var(--text-primary);
      line-height: 1.5;
      accent-color: var(--brand-color);
    }

    .mono, .num {
      font-variant-numeric: tabular-nums;
    }

    .mono {
      font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
    }

    /* Header & Top Status Bar */
    .topbar {
      background: var(--charcoal);
      color: #ffffff;
      border-bottom: 3px solid var(--swiggy-orange);
      padding: 1rem 1.5rem;
    }

    .topbar-inner {
      max-width: 1320px;
      margin: 0 auto;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }

    .brand-block {
      display: flex;
      align-items: center;
      gap: 0.875rem;
    }

    .brand-mark {
      width: 42px;
      height: 42px;
      border-radius: 10px;
      background: var(--swiggy-orange);
      color: #ffffff;
      display: grid;
      place-items: center;
      font-weight: 800;
      font-size: 1.125rem;
      flex-shrink: 0;
    }

    .brand-title {
      margin: 0;
      font-size: 1.25rem;
      font-weight: 700;
      letter-spacing: -0.01em;
    }

    .brand-subtitle {
      margin: 0.125rem 0 0;
      font-size: 0.8125rem;
      color: #c5c9d6;
    }

    .status-strip {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }

    .pill {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      padding: 0.25rem 0.65rem;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 600;
      line-height: 1.4;
      border: 1px solid transparent;
      white-space: nowrap;
    }

    .pill-dark {
      background: rgba(255, 255, 255, 0.1);
      color: #f3f4f8;
      border-color: rgba(255, 255, 255, 0.16);
    }

    .pill-ok {
      background: var(--green-soft);
      color: var(--green);
      border-color: #b7e4cc;
    }

    .pill-warn {
      background: var(--amber-soft);
      color: var(--amber);
      border-color: #f5d896;
    }

    .pill-fail {
      background: var(--red-soft);
      color: var(--red);
      border-color: #f3b8b8;
    }

    .pill-orange {
      background: var(--swiggy-orange-soft);
      color: #a84700;
      border-color: #fbd0ad;
    }

    .pill-info {
      background: var(--blue-soft);
      color: var(--blue);
      border-color: #bfd6f6;
    }

    .dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: currentColor;
      display: inline-block;
    }

    /* Quick Section Nav */
    .subnav {
      background: #ffffff;
      border-bottom: 1px solid var(--border);
      padding: 0.625rem 1.5rem;
      position: sticky;
      top: 0;
      z-index: 20;
    }

    .subnav-inner {
      max-width: 1320px;
      margin: 0 auto;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
    }

    .nav-links {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    .nav-link {
      text-decoration: none;
      color: var(--text-secondary);
      font-size: 0.875rem;
      font-weight: 600;
      padding: 0.375rem 0.75rem;
      border-radius: 8px;
      transition: background-color 0.15s ease, color 0.15s ease;
    }

    .nav-link:hover, .nav-link:focus-visible {
      background: var(--swiggy-orange-soft);
      color: var(--swiggy-orange-deep);
      outline: none;
    }

    /* Main Container & Cards */
    main {
      max-width: 1320px;
      margin: 0 auto;
      padding: 1.5rem;
      display: grid;
      gap: 1.75rem;
    }

    .section-card {
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      box-shadow: var(--shadow);
      padding: 1.5rem;
    }

    .section-header {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 1.25rem;
      padding-bottom: 0.875rem;
      border-bottom: 1px solid var(--border);
    }

    .section-eyebrow {
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--swiggy-orange-deep);
      margin: 0 0 0.25rem;
    }

    .section-title {
      margin: 0;
      font-size: 1.25rem;
      font-weight: 700;
      color: var(--text-primary);
    }

    .section-desc {
      margin: 0.25rem 0 0;
      font-size: 0.875rem;
      color: var(--text-secondary);
    }

    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 1rem;
      margin-bottom: 1.25rem;
    }

    .kpi-box {
      background: #fafbfc;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 1rem;
    }

    .kpi-box.highlight {
      background: var(--swiggy-orange-soft);
      border-color: #f8c69c;
    }

    .kpi-label {
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--text-secondary);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .kpi-value {
      font-size: 1.5rem;
      font-weight: 800;
      margin: 0.25rem 0;
      color: var(--text-primary);
      font-variant-numeric: tabular-nums;
    }

    .kpi-sub {
      font-size: 0.8125rem;
      color: var(--text-secondary);
    }

    .split-layout {
      display: grid;
      grid-template-columns: 1.15fr 0.85fr;
      gap: 1.25rem;
      align-items: start;
    }

    @media (max-width: 980px) {
      .split-layout {
        grid-template-columns: 1fr;
      }
    }

    /* Buttons */
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      font-family: inherit;
      font-size: 0.875rem;
      font-weight: 700;
      padding: 0.625rem 1.1rem;
      border-radius: 8px;
      border: 1px solid transparent;
      cursor: pointer;
      transition: transform 0.1s ease, background-color 0.15s ease, border-color 0.15s ease;
    }

    .btn:focus-visible {
      outline: 2px solid var(--charcoal);
      outline-offset: 2px;
    }

    .btn:active {
      transform: translateY(1px);
    }

    .btn-primary {
      background: var(--swiggy-orange);
      color: #ffffff;
    }

    .btn-primary:hover {
      background: var(--swiggy-orange-deep);
    }

    .btn-secondary {
      background: #ffffff;
      color: var(--text-primary);
      border-color: var(--border);
    }

    .btn-secondary:hover {
      background: #f3f4f6;
    }

    .segmented {
      display: inline-flex;
      background: #f0f2f5;
      padding: 0.25rem;
      border-radius: 9px;
      border: 1px solid var(--border);
      gap: 0.25rem;
    }

    .seg-btn {
      background: transparent;
      border: none;
      padding: 0.4rem 0.75rem;
      border-radius: 6px;
      font-family: inherit;
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--text-secondary);
      cursor: pointer;
    }

    .seg-btn[aria-pressed="true"] {
      background: var(--charcoal);
      color: #ffffff;
    }

    .seg-btn:focus-visible {
      outline: 2px solid var(--swiggy-orange);
      outline-offset: 1px;
    }

    /* Responsive Accessible Tables */
    .table-wrapper {
      overflow: auto;
      max-inline-size: 100%;
      max-block-size: min(460px, 75vh);
      border: 1px solid var(--border);
      border-radius: 10px;
      container-type: inline-size;
      background: #ffffff;
    }

    .table-wrapper:focus-visible {
      outline: 2px solid var(--swiggy-orange);
      outline-offset: 2px;
    }

    table {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0;
      font-size: 0.84rem;
    }

    caption {
      text-align: left;
      padding: 0.65rem 0.875rem;
      font-size: 0.8125rem;
      font-weight: 700;
      color: var(--text-secondary);
      background: #fafbfc;
      border-bottom: 1px solid var(--border);
    }

    thead {
      position: sticky;
      inset-block-start: 0;
      z-index: 2;
    }

    th {
      background: #f3f5f8;
      color: var(--text-primary);
      font-weight: 700;
      text-align: left;
      padding: 0.6rem 0.75rem;
      border-bottom: 1px solid var(--border);
      white-space: nowrap;
    }

    td {
      padding: 0.55rem 0.75rem;
      border-bottom: 1px solid #eef0f4;
      white-space: nowrap;
    }

    tbody th {
      position: sticky;
      inset-inline-start: 0;
      background: #ffffff;
      z-index: 1;
      border-bottom: 1px solid #eef0f4;
      font-weight: 700;
    }

    tbody tr:hover td,
    tbody tr:hover th {
      background: #fafbfd;
    }

    tbody tr.row-highlight td,
    tbody tr.row-highlight th {
      background: #fff8f1;
    }

    .text-right {
      text-align: right;
    }

    .pos {
      color: var(--green);
      font-weight: 700;
    }

    .neg {
      color: var(--red);
      font-weight: 700;
    }

    @container (width < 580px) {
      .responsive-stack table,
      .responsive-stack thead,
      .responsive-stack tbody,
      .responsive-stack tr,
      .responsive-stack th,
      .responsive-stack td {
        display: block;
      }

      .responsive-stack thead {
        display: none;
      }

      .responsive-stack tbody tr {
        margin: 0.75rem;
        border: 1px solid var(--border);
        border-radius: 8px;
        overflow: hidden;
      }

      .responsive-stack tbody th {
        position: static;
        background: #f3f5f8;
        border-bottom: 1px solid var(--border);
      }

      .responsive-stack td {
        display: flex;
        justify-content: space-between;
        gap: 0.75rem;
        text-align: right;
        white-space: normal;
      }

      .responsive-stack td::before {
        content: attr(data-label);
        font-weight: 600;
        color: var(--text-secondary);
        text-align: left;
      }
    }

    /* Channel CM Visual Bars */
    .bar-chart {
      display: grid;
      gap: 0.625rem;
      margin-top: 1rem;
    }

    .bar-row {
      display: grid;
      grid-template-columns: 150px 1fr 110px;
      align-items: center;
      gap: 0.75rem;
      font-size: 0.8125rem;
    }

    .bar-track {
      height: 14px;
      background: #eef0f4;
      border-radius: 999px;
      position: relative;
      overflow: hidden;
    }

    .bar-fill {
      height: 100%;
      border-radius: 999px;
      transition: width 0.25s ease;
    }

    /* Interactive Sensitivity Sliders */
    .panel-box {
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 1.125rem;
      background: #fafbfc;
    }

    .slider-list {
      display: grid;
      gap: 0.9rem;
    }

    .slider-item {
      display: grid;
      gap: 0.25rem;
    }

    .slider-head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      font-size: 0.84rem;
      font-weight: 600;
    }

    .slider-val {
      font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
      font-weight: 700;
      color: var(--swiggy-orange-deep);
    }

    input[type="range"] {
      --slider-track-size: 0.45rem;
      --slider-thumb-size: 1.15rem;
      --slider-track-radius: 999px;
      --slider-thumb-radius: 50%;
      --slider-track-color: #d7dce4;
      --slider-fill-color: var(--swiggy-orange);
      --slider-thumb-color: var(--charcoal);
      --attr-min: 0;
      --attr-max: 100;
      --control-value: 50;
      --slider-progress: calc(
        (var(--control-value) - var(--attr-min)) /
        (var(--attr-max) - var(--attr-min)) * 100%
      );

      appearance: none;
      inline-size: 100%;
      block-size: 2rem;
      margin: 0;
      padding: 0;
      border: 0;
      background: transparent;
      cursor: pointer;
    }

    input[type="range"]::-webkit-slider-runnable-track {
      block-size: var(--slider-track-size);
      border-radius: var(--slider-track-radius);
      background: linear-gradient(
        to right,
        var(--slider-fill-color) var(--slider-progress),
        var(--slider-track-color) var(--slider-progress)
      );
    }

    input[type="range"]::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      inline-size: var(--slider-thumb-size);
      block-size: var(--slider-thumb-size);
      margin-block-start: calc((var(--slider-track-size) - var(--slider-thumb-size)) / 2);
      border: 2px solid #ffffff;
      border-radius: var(--slider-thumb-radius);
      background: var(--slider-thumb-color);
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
    }

    input[type="range"]::-moz-range-track {
      block-size: var(--slider-track-size);
      border-radius: var(--slider-track-radius);
      background: var(--slider-track-color);
    }

    input[type="range"]::-moz-range-progress {
      block-size: var(--slider-track-size);
      border-radius: var(--slider-track-radius);
      background: var(--slider-fill-color);
    }

    input[type="range"]::-moz-range-thumb {
      inline-size: var(--slider-thumb-size);
      block-size: var(--slider-thumb-size);
      border: 2px solid #ffffff;
      border-radius: var(--slider-thumb-radius);
      background: var(--slider-thumb-color);
    }

    input[type="range"]:focus-visible {
      outline: 2px solid var(--swiggy-orange);
      outline-offset: 3px;
    }

    .delta-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 0.75rem;
      margin-top: 1rem;
    }

    .delta-card {
      background: #ffffff;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 0.75rem;
    }

    /* CRT Stage Gates & Power Gauge */
    .gate-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 0.75rem;
      margin-bottom: 1.25rem;
    }

    .gate-card {
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 0.875rem;
      background: #ffffff;
      display: grid;
      gap: 0.35rem;
    }

    .gate-card.pass {
      border-left: 4px solid var(--green);
    }

    .gate-card.fail {
      border-left: 4px solid var(--red);
      background: #fff9f9;
    }

    .power-meter {
      display: grid;
      gap: 0.5rem;
      margin-bottom: 1.25rem;
      padding: 1rem;
      background: #fafbfc;
      border: 1px solid var(--border);
      border-radius: 10px;
    }

    .power-track {
      height: 16px;
      border-radius: 999px;
      background: #e5e8ef;
      position: relative;
      overflow: hidden;
    }

    .power-fill {
      height: 100%;
      border-radius: 999px;
      transition: width 0.25s ease;
    }

    .power-threshold-mark {
      position: absolute;
      left: 80%;
      top: 0;
      bottom: 0;
      width: 2px;
      background: var(--charcoal);
    }

    /* Exam-Night Timeline */
    .timeline {
      list-style: none;
      margin: 1rem 0 0;
      padding: 0;
      display: grid;
      gap: 0.75rem;
    }

    .timeline-item {
      display: grid;
      grid-template-columns: 34px 1fr;
      gap: 0.875rem;
      align-items: start;
      padding: 0.875rem;
      border: 1px solid var(--border);
      border-radius: 10px;
      background: #fafbfc;
    }

    .step-badge {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      background: var(--swiggy-orange);
      color: #ffffff;
      font-weight: 800;
      display: grid;
      place-items: center;
      font-size: 0.875rem;
    }

    details.json-drawer {
      margin-top: 1rem;
      border: 1px solid var(--border);
      border-radius: 10px;
      background: var(--charcoal);
      color: #e6e9f2;
      overflow: hidden;
    }

    details.json-drawer summary {
      cursor: pointer;
      padding: 0.75rem 1rem;
      font-weight: 600;
      font-size: 0.875rem;
      user-select: none;
    }

    details.json-drawer pre {
      margin: 0;
      padding: 1rem;
      max-height: 380px;
      overflow: auto;
      font-size: 0.78rem;
      line-height: 1.45;
      border-top: 1px solid rgba(255, 255, 255, 0.12);
    }

    .note-banner {
      padding: 0.75rem 1rem;
      border-radius: 8px;
      font-size: 0.84rem;
      background: var(--blue-soft);
      color: #103f7a;
      border: 1px solid #c5daf8;
      margin-top: 0.75rem;
    }

    .error-banner {
      padding: 0.75rem 1rem;
      border-radius: 8px;
      font-size: 0.84rem;
      background: var(--red-soft);
      color: var(--red);
      border: 1px solid #f3b8b8;
      margin-bottom: 1rem;
    }

    .hidden {
      display: none;
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand-block">
        <div class="brand-mark" aria-hidden="true">CP</div>
        <div>
          <h1 class="brand-title">Swiggy Campus Pulse &mdash; Executive Analytics</h1>
          <p class="brand-subtitle">Phase 5 Telemetry &bull; CFO Unit Economics, 20-Site CRT Pilot &amp; Exam-Night Wave Seeder</p>
        </div>
      </div>
      <div class="status-strip" id="status-strip" aria-live="polite">
        <span class="pill pill-dark" id="mode-pill">Mode: loading&hellip;</span>
        <span class="pill pill-dark" id="source-pill">Source: loading&hellip;</span>
        <span class="pill pill-dark" id="upstream-pill">Upstreams: probing&hellip;</span>
      </div>
    </div>
  </header>

  <nav class="subnav" aria-label="Dashboard sections">
    <div class="subnav-inner">
      <div class="nav-links">
        <a class="nav-link" href="#cfo-section">CFO Unit Economics</a>
        <a class="nav-link" href="#sensitivity-section">Sensitivity Lab</a>
        <a class="nav-link" href="#crt-section">20-Site CRT Pilot</a>
        <a class="nav-link" href="#exam-section">Exam-Night Seeder</a>
      </div>
      <button type="button" class="btn btn-secondary" id="refresh-all-btn">Refresh Live Telemetry</button>
    </div>
  </nav>

  <main>
    <div id="global-error" class="error-banner hidden" role="alert"></div>

    <!-- Section 1: CFO Unit Economics -->
    <section class="section-card" id="cfo-section" aria-labelledby="cfo-heading">
      <div class="section-header">
        <div>
          <p class="section-eyebrow">R2 &bull; CFO Financial Model</p>
          <h2 class="section-title" id="cfo-heading">5-Channel Contribution Margin, 3-Year Net GOV &amp; DeskEats LTV</h2>
          <p class="section-desc">Unified per-order P&amp;L calibrated with 5% Delivery GST, 3% Gig Welfare Cess, 25% cannibalization haircut, and 10 active campus months.</p>
        </div>
        <span class="pill pill-orange" id="cfo-rules-pill">Wave Fee: Rs 0 Delivery &bull; Rs 5 Flat Campus</span>
      </div>

      <div class="kpi-grid" id="cfo-kpis"></div>

      <div class="split-layout">
        <div>
          <div tabindex="0" role="region" aria-labelledby="channels-caption" class="table-wrapper responsive-stack">
            <table>
              <caption id="channels-caption">5-Channel Unit Economics Comparison (INR / Order)</caption>
              <thead>
                <tr>
                  <th>Channel</th>
                  <th class="text-right">AOV</th>
                  <th class="text-right">Batch</th>
                  <th class="text-right">Comm %</th>
                  <th class="text-right">Cust Fees</th>
                  <th class="text-right">Total Rev</th>
                  <th class="text-right">Total Cost</th>
                  <th class="text-right">CM (INR)</th>
                  <th class="text-right">CM %</th>
                </tr>
              </thead>
              <tbody id="channels-tbody"></tbody>
            </table>
          </div>
          <div id="rapido-note" class="note-banner hidden"></div>
        </div>

        <div class="panel-box">
          <h3 style="margin:0 0 0.5rem;font-size:1rem;">Contribution Margin (%) by Channel</h3>
          <p style="margin:0 0 0.75rem;font-size:0.8125rem;color:var(--text-secondary);">Campus Wave achieves +9.20% CM (+Rs 19.41/order) via 4.5x thermal-rack batching vs. -11.70% solo delivery.</p>
          <div class="bar-chart" id="cm-bars"></div>
        </div>
      </div>

      <div style="margin-top:1.25rem;" tabindex="0" role="region" aria-labelledby="three-year-caption" class="table-wrapper responsive-stack">
        <table>
          <caption id="three-year-caption">3-Year Campus Wave Financial Trajectory (INR Crores &bull; 10 Academic Months/Yr &bull; 25% Haircut)</caption>
          <thead>
            <tr>
              <th>Horizon</th>
              <th class="text-right">Active Students</th>
              <th class="text-right">Orders/Mo</th>
              <th class="text-right">Gross GOV (Cr)</th>
              <th class="text-right">Haircut (Cr)</th>
              <th class="text-right">Net GOV (Cr)</th>
              <th class="text-right">Contrib. Profit</th>
              <th class="text-right">Fixed/Rack Opex</th>
              <th class="text-right">Adj. EBITDA (Cr)</th>
              <th class="text-right">EBITDA %</th>
            </tr>
          </thead>
          <tbody id="three-year-tbody"></tbody>
        </table>
      </div>
    </section>

    <!-- Section 2: Interactive Sensitivity Lab -->
    <section class="section-card" id="sensitivity-section" aria-labelledby="sensitivity-heading">
      <div class="section-header">
        <div>
          <p class="section-eyebrow">R2 &bull; Interactive Sensitivity Engine</p>
          <h2 class="section-title" id="sensitivity-heading">Live Parameter Sensitivity Sliders</h2>
          <p class="section-desc">Adjust batch density, AOV, cannibalization haircut, academic months, and DeskEats retention to recompute P&amp;L live via <code>GET /metrics/sensitivity</code>.</p>
        </div>
        <button type="button" class="btn btn-secondary" id="reset-sliders-btn">Reset to Calibrated Baseline</button>
      </div>

      <div class="split-layout">
        <div class="panel-box">
          <div class="slider-list">
            <div class="slider-item">
              <div class="slider-head">
                <label for="slider-aov">Campus Wave AOV (INR)</label>
                <span class="slider-val" id="val-aov">Rs 211</span>
              </div>
              <input type="range" id="slider-aov" min="120" max="350" step="1" value="211" />
            </div>

            <div class="slider-item">
              <div class="slider-head">
                <label for="slider-batch">Wave Batch Size (orders/trip)</label>
                <span class="slider-val" id="val-batch">4.5x</span>
              </div>
              <input type="range" id="slider-batch" min="1.5" max="7.0" step="0.1" value="4.5" />
            </div>

            <div class="slider-item">
              <div class="slider-head">
                <label for="slider-haircut">Cannibalization Haircut</label>
                <span class="slider-val" id="val-haircut">25%</span>
              </div>
              <input type="range" id="slider-haircut" min="0" max="0.60" step="0.05" value="0.25" />
            </div>

            <div class="slider-item">
              <div class="slider-head">
                <label for="slider-months">Active Academic Months / Yr</label>
                <span class="slider-val" id="val-months">10 mo</span>
              </div>
              <input type="range" id="slider-months" min="6" max="12" step="1" value="10" />
            </div>

            <div class="slider-item">
              <div class="slider-head">
                <label for="slider-retention">DeskEats Graduation Retention</label>
                <span class="slider-val" id="val-retention">45%</span>
              </div>
              <input type="range" id="slider-retention" min="0.10" max="0.80" step="0.05" value="0.45" />
            </div>
          </div>
        </div>

        <div class="panel-box">
          <h3 style="margin:0 0 0.5rem;font-size:1rem;">Scenario Output vs. Baseline</h3>
          <div class="delta-grid" id="sensitivity-cards"></div>
          <div style="margin-top:1rem;" tabindex="0" role="region" aria-labelledby="matrix-caption" class="table-wrapper">
            <table>
              <caption id="matrix-caption">Batch Size Sensitivity Matrix</caption>
              <thead>
                <tr>
                  <th>Batch Size</th>
                  <th class="text-right">CM (INR)</th>
                  <th class="text-right">CM %</th>
                  <th class="text-right">Yr 3 Net GOV</th>
                  <th class="text-right">Yr 3 EBITDA</th>
                </tr>
              </thead>
              <tbody id="sensitivity-matrix-tbody"></tbody>
            </table>
          </div>
        </div>
      </div>
    </section>

    <!-- Section 3: 20-Site CRT Pilot Tracker -->
    <section class="section-card" id="crt-section" aria-labelledby="crt-heading">
      <div class="section-header">
        <div>
          <p class="section-eyebrow">R3 &bull; Cluster-Randomized Trial</p>
          <h2 class="section-title" id="crt-heading">20-Site CRT Pilot Tracker (10 Treatment vs. 10 Control)</h2>
          <p class="section-desc">Hayes &amp; Moulton cluster power model (m = 400/site, ICC = 0.02) and 5 hard Stage-Gate launch criteria.</p>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:0.75rem;align-items:center;">
          <div class="segmented" role="group" aria-label="CRT scenario selector">
            <button type="button" class="seg-btn" id="crt-btn-baseline" aria-pressed="true">Baseline (Pass)</button>
            <button type="button" class="seg-btn" id="crt-btn-fail" aria-pressed="false">Fail-Demo</button>
          </div>
          <div class="segmented" role="group" aria-label="CRT arm filter">
            <button type="button" class="seg-btn" id="crt-filter-all" aria-pressed="true">All 20</button>
            <button type="button" class="seg-btn" id="crt-filter-t" aria-pressed="false">10 Treatment</button>
            <button type="button" class="seg-btn" id="crt-filter-c" aria-pressed="false">10 Control</button>
          </div>
        </div>
      </div>

      <div class="power-meter" id="crt-power-meter"></div>

      <div class="gate-grid" id="crt-gates"></div>

      <div tabindex="0" role="region" aria-labelledby="crt-table-caption" class="table-wrapper responsive-stack">
        <table>
          <caption id="crt-table-caption">20-Site CRT Panel Telemetry</caption>
          <thead>
            <tr>
              <th>Site ID</th>
              <th>Campus</th>
              <th>City</th>
              <th>Arm</th>
              <th class="text-right">Panel</th>
              <th class="text-right">Avg Batch</th>
              <th class="text-right">Orders/Mo</th>
              <th class="text-right">Rider Pay Lift</th>
              <th class="text-right">Shrinkage</th>
              <th class="text-right">Food CM %</th>
            </tr>
          </thead>
          <tbody id="crt-sites-tbody"></tbody>
        </table>
      </div>
    </section>

    <!-- Section 4: 1-Click Exam-Night Demo Seeder -->
    <section class="section-card" id="exam-section" aria-labelledby="exam-heading">
      <div class="section-header">
        <div>
          <p class="section-eyebrow">R4 &bull; Contract-Verified Showcase</p>
          <h2 class="section-title" id="exam-heading">1-Click Exam-Night Wave Demo Seeder</h2>
          <p class="section-desc">Triggers <code>POST /demo/seed-exam-night</code> and validates <code>CampusSite</code>, <code>WaveOrder</code>, <code>SquadSplitSession</code> &amp; <code>MessSkipCredit</code> payloads against <code>@campus-pulse/contracts</code>.</p>
        </div>
        <button type="button" class="btn btn-primary" id="seed-exam-btn">
          Seed Exam-Night Wave (23:15 Block B)
        </button>
      </div>

      <div id="exam-contract-badges" style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-bottom:1rem;"></div>

      <div class="kpi-grid" id="exam-kpis">
        <div class="kpi-box">
          <div class="kpi-label">Demo Status</div>
          <div class="kpi-value" style="font-size:1.125rem;">Ready to Seed</div>
          <div class="kpi-sub">Click the orange button above to run the 5-step Exam-Night Wave simulation.</div>
        </div>
      </div>

      <ol class="timeline" id="exam-timeline"></ol>

      <details class="json-drawer" id="exam-json-drawer">
        <summary>Expand Raw Contract-Verified JSON Payload (<code>POST /demo/seed-exam-night</code>)</summary>
        <pre class="mono" id="exam-json-output">Click "Seed Exam-Night Wave" to inspect the live response payload.</pre>
      </details>
    </section>
  </main>

  <script>
    (function () {
      "use strict";

      var state = {
        crtScenario: "baseline",
        crtArmFilter: "ALL",
        lastCrtData: null,
        sensitivityTimer: null
      };

      function el(tag, className, text) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
      }

      function fmtNum(n, digits) {
        var d = typeof digits === "number" ? digits : 2;
        return Number(n).toLocaleString("en-IN", {
          minimumFractionDigits: d,
          maximumFractionDigits: d
        });
      }

      function fmtInt(n) {
        return Math.round(Number(n)).toLocaleString("en-IN");
      }

      function fmtSigned(n, prefix, suffix, digits) {
        var num = Number(n);
        var sign = num >= 0 ? "+" : "-";
        return sign + (prefix || "") + fmtNum(Math.abs(num), digits === undefined ? 2 : digits) + (suffix || "");
      }

      function showError(msg) {
        var box = document.getElementById("global-error");
        if (!msg) {
          box.classList.add("hidden");
          box.textContent = "";
          return;
        }
        box.textContent = msg;
        box.classList.remove("hidden");
      }

      async function fetchJson(url, options) {
        var res = await fetch(url, options);
        var text = await res.text();
        var data = null;
        try {
          data = text ? JSON.parse(text) : null;
        } catch (err) {
          throw new Error("Invalid JSON from " + url);
        }
        if (!res.ok) {
          var errMsg = (data && data.error && data.error.message) || ("HTTP " + res.status);
          throw new Error(url + ": " + errMsg);
        }
        return data;
      }

      function renderHealthBar(health) {
        var modePill = document.getElementById("mode-pill");
        var sourcePill = document.getElementById("source-pill");
        var upstreamPill = document.getElementById("upstream-pill");

        modePill.textContent = "Mode: " + String(health.mode || "mock").toUpperCase();
        modePill.className = "pill " + (health.mode === "live" ? "pill-info" : "pill-dark");

        var ds = health.dataSource || "mock";
        sourcePill.textContent = "Source: " + ds;
        if (ds === "live") {
          sourcePill.className = "pill pill-ok";
        } else if (ds === "mock-fallback") {
          sourcePill.className = "pill pill-warn";
        } else {
          sourcePill.className = "pill pill-dark";
        }

        if (!health.upstream) {
          upstreamPill.textContent = "Upstreams: offline deterministic mode";
          upstreamPill.className = "pill pill-dark";
        } else {
          var u = health.upstream;
          var wH = u.waveEngineHealth && u.waveEngineHealth.ok ? "WE-Health OK" : "WE-Health DOWN";
          var siteCount = u.waveEngineSites && u.waveEngineSites.siteCount !== null ? " (" + u.waveEngineSites.siteCount + " sites)" : "";
          var wS = (u.waveEngineSites && u.waveEngineSites.ok ? "WE-Sites OK" : "WE-Sites DOWN") + siteCount;
          var mH = u.mcpOrchHealth && u.mcpOrchHealth.ok ? "MCP OK" : "MCP DOWN";
          upstreamPill.textContent = wH + " | " + wS + " | " + mH;
          upstreamPill.className = "pill " + (u.allReachable ? "pill-ok" : "pill-warn");
        }
      }

      function renderCfoReport(report) {
        var kpis = document.getElementById("cfo-kpis");
        var channels = report.channels || [];
        var campusWave = channels.find(function (c) { return c.channelId === "campus-wave"; }) || channels[channels.length - 1];
        var yr3 = (report.threeYearModel && report.threeYearModel.years && report.threeYearModel.years[2]) || null;
        var ltv = report.deskEatsLtv;

        kpis.replaceChildren();

        if (campusWave) {
          var c1 = el("div", "kpi-box highlight");
          c1.appendChild(el("div", "kpi-label", "Campus Wave CM"));
          c1.appendChild(el("div", "kpi-value", fmtSigned(campusWave.cmPct, "", "%", 2)));
          c1.appendChild(el("div", "kpi-sub", fmtSigned(campusWave.cmInr, "Rs ", "/order", 2) + " @ " + fmtNum(campusWave.batchSize, 1) + "x batch"));
          kpis.appendChild(c1);
        }

        if (yr3) {
          var c2 = el("div", "kpi-box");
          c2.appendChild(el("div", "kpi-label", "Year 3 Net GOV"));
          c2.appendChild(el("div", "kpi-value", "Rs " + fmtNum(yr3.netGovCr, 1) + " Cr"));
          c2.appendChild(el("div", "kpi-sub", "Gross Rs " + fmtNum(yr3.grossGovCr, 1) + " Cr (after 25% haircut)"));
          kpis.appendChild(c2);

          var c3 = el("div", "kpi-box");
          c3.appendChild(el("div", "kpi-label", "Year 3 Adj. EBITDA"));
          c3.appendChild(el("div", "kpi-value", "Rs " + fmtNum(yr3.adjustedEbitdaCr, 1) + " Cr"));
          c3.appendChild(el("div", "kpi-sub", fmtNum(yr3.ebitdaMarginPct, 1) + "% EBITDA margin on Net GOV"));
          kpis.appendChild(c3);
        }

        if (ltv) {
          var c4 = el("div", "kpi-box");
          c4.appendChild(el("div", "kpi-label", "DeskEats Graduation LTV"));
          c4.appendChild(el("div", "kpi-value", "Rs " + fmtNum(ltv.deskEatsAnnualCoreFoodGovCr, 1) + " Cr/yr"));
          c4.appendChild(el("div", "kpi-sub", fmtInt(ltv.retainedGraduates) + " retained grads @ " + Math.round(ltv.deskEatsRetentionRate * 100) + "%"));
          kpis.appendChild(c4);
        }

        if (report.pricingRules) {
          var rulesPill = document.getElementById("cfo-rules-pill");
          rulesPill.textContent =
            "Wave Fee: Rs " + report.pricingRules.waveDeliveryFeeInr +
            " Delivery | Rs " + report.pricingRules.flatCampusFeeInr +
            " Flat | " + Math.round(report.pricingRules.deliveryGstRate * 100) + "% GST | " +
            Math.round(report.pricingRules.gigWelfareCessRate * 100) + "% Cess";
        }

        var tbody = document.getElementById("channels-tbody");
        tbody.replaceChildren();
        var rapidoNoteText = "";

        channels.forEach(function (ch) {
          var tr = el("tr", ch.channelId === "campus-wave" ? "row-highlight" : "");
          var nameCell = el("th");
          nameCell.textContent = ch.channelName + (ch.isTeamBenchmark ? " *" : "");
          tr.appendChild(nameCell);

          var commPctDisplay = ch.commissionPct <= 1 ? ch.commissionPct * 100 : ch.commissionPct;
          var custFees = ch.custDeliveryFeeInr + ch.custPlatformFeeInr + ch.custPackagingFeeInr;

          var cells = [
            ["AOV", "Rs " + fmtNum(ch.aovInr, 0), "text-right num"],
            ["Batch", fmtNum(ch.batchSize, 2) + "x", "text-right num"],
            ["Comm %", fmtNum(commPctDisplay, 1) + "%", "text-right num"],
            ["Cust Fees", "Rs " + fmtNum(custFees, 0), "text-right num"],
            ["Total Rev", "Rs " + fmtNum(ch.totalRevenueInr, 2), "text-right num"],
            ["Total Cost", "Rs " + fmtNum(ch.totalCostInr, 2), "text-right num"],
            ["CM (INR)", fmtSigned(ch.cmInr, "Rs ", "", 2), "text-right num " + (ch.cmInr >= 0 ? "pos" : "neg")],
            ["CM %", fmtSigned(ch.cmPct, "", "%", 2), "text-right num " + (ch.cmPct >= 0 ? "pos" : "neg")]
          ];

          cells.forEach(function (c) {
            var td = el("td", c[2], c[1]);
            td.setAttribute("data-label", c[0]);
            tr.appendChild(td);
          });

          tbody.appendChild(tr);

          if (ch.isTeamBenchmark && ch.assumptionsNote) {
            rapidoNoteText = "* " + ch.channelName + " (Documented Team Benchmark): " + ch.assumptionsNote;
          }
        });

        var noteBox = document.getElementById("rapido-note");
        if (rapidoNoteText) {
          noteBox.textContent = rapidoNoteText;
          noteBox.classList.remove("hidden");
        } else {
          noteBox.classList.add("hidden");
        }

        var bars = document.getElementById("cm-bars");
        bars.replaceChildren();
        var maxAbsPct = Math.max(12, Math.max.apply(null, channels.map(function (c) { return Math.abs(c.cmPct); })));

        channels.forEach(function (ch) {
          var row = el("div", "bar-row");
          row.appendChild(el("div", "", ch.channelName));

          var track = el("div", "bar-track");
          var fill = el("div", "bar-fill");
          var widthPct = Math.min(100, Math.max(4, (Math.abs(ch.cmPct) / maxAbsPct) * 100));
          fill.style.width = widthPct.toFixed(1) + "%";
          fill.style.background = ch.channelId === "campus-wave"
            ? "${orange}"
            : (ch.cmPct >= 0 ? "#0f7b4b" : "#c62828");
          track.appendChild(fill);
          row.appendChild(track);

          var val = el("div", "text-right num " + (ch.cmPct >= 0 ? "pos" : "neg"),
            fmtSigned(ch.cmPct, "", "%", 2) + " (" + fmtSigned(ch.cmInr, "Rs ", "", 1) + ")"
          );
          row.appendChild(val);
          bars.appendChild(row);
        });

        var tyBody = document.getElementById("three-year-tbody");
        tyBody.replaceChildren();
        var years = (report.threeYearModel && report.threeYearModel.years) || [];
        years.forEach(function (yr) {
          var tr = el("tr", yr.year === 3 ? "row-highlight" : "");
          tr.appendChild(el("th", "", yr.label || ("Year " + yr.year)));
          var cols = [
            ["Active Students", fmtInt(yr.activeStudents)],
            ["Orders/Mo", fmtNum(yr.ordersPerStudentMonth, 1)],
            ["Gross GOV", "Rs " + fmtNum(yr.grossGovCr, 1)],
            ["Haircut", "Rs " + fmtNum(yr.cannibalizedGovCr, 1)],
            ["Net GOV", "Rs " + fmtNum(yr.netGovCr, 1)],
            ["Contrib. Profit", "Rs " + fmtNum(yr.contributionProfitCr, 1)],
            ["Opex", "Rs " + fmtNum(yr.fixedAndRackOpexCr, 1)],
            ["Adj. EBITDA", "Rs " + fmtNum(yr.adjustedEbitdaCr, 1)],
            ["EBITDA %", fmtNum(yr.ebitdaMarginPct, 1) + "%"]
          ];
          cols.forEach(function (col) {
            var td = el("td", "text-right num", col[1]);
            td.setAttribute("data-label", col[0]);
            tr.appendChild(td);
          });
          tyBody.appendChild(tr);
        });

        var cum = report.threeYearModel && report.threeYearModel.cumulative;
        if (cum) {
          var cumTr = el("tr");
          cumTr.appendChild(el("th", "", "3-Year Cumulative"));
          var cumCols = [
            ["Active Students", "—"],
            ["Orders/Mo", "—"],
            ["Gross GOV", "Rs " + fmtNum(cum.grossGovCr, 1)],
            ["Haircut", "Rs " + fmtNum(cum.cannibalizedGovCr, 1)],
            ["Net GOV", "Rs " + fmtNum(cum.netGovCr, 1)],
            ["Contrib. Profit", "Rs " + fmtNum(cum.contributionProfitCr, 1)],
            ["Opex", "Rs " + fmtNum(cum.fixedAndRackOpexCr, 1)],
            ["Adj. EBITDA", "Rs " + fmtNum(cum.adjustedEbitdaCr, 1)],
            ["EBITDA %", fmtNum(cum.ebitdaMarginPct, 1) + "%"]
          ];
          cumCols.forEach(function (col) {
            var td = el("td", "text-right num", col[1]);
            td.setAttribute("data-label", col[0]);
            cumTr.appendChild(td);
          });
          tyBody.appendChild(cumTr);
        }
      }

      function syncSliderStyle(input) {
        input.style.setProperty("--attr-min", input.min || "0");
        input.style.setProperty("--attr-max", input.max || "100");
        input.style.setProperty("--control-value", input.value);
      }

      function updateSliderReadouts() {
        var aov = document.getElementById("slider-aov");
        var batch = document.getElementById("slider-batch");
        var haircut = document.getElementById("slider-haircut");
        var months = document.getElementById("slider-months");
        var retention = document.getElementById("slider-retention");

        [aov, batch, haircut, months, retention].forEach(syncSliderStyle);

        var aovText = "Rs " + aov.value;
        var batchText = Number(batch.value).toFixed(1) + "x";
        var haircutText = Math.round(Number(haircut.value) * 100) + "%";
        var monthsText = months.value + " mo";
        var retText = Math.round(Number(retention.value) * 100) + "%";

        document.getElementById("val-aov").textContent = aovText;
        document.getElementById("val-batch").textContent = batchText;
        document.getElementById("val-haircut").textContent = haircutText;
        document.getElementById("val-months").textContent = monthsText;
        document.getElementById("val-retention").textContent = retText;

        aov.setAttribute("aria-valuetext", aovText);
        batch.setAttribute("aria-valuetext", batchText);
        haircut.setAttribute("aria-valuetext", haircutText);
        months.setAttribute("aria-valuetext", monthsText);
        retention.setAttribute("aria-valuetext", retText);
      }

      var sensitivitySeq = 0;

      async function loadSensitivity() {
        updateSliderReadouts();
        var reqId = ++sensitivitySeq;
        var params = new URLSearchParams({
          aovInr: document.getElementById("slider-aov").value,
          batchSize: document.getElementById("slider-batch").value,
          cannibalizationHaircut: document.getElementById("slider-haircut").value,
          activeMonths: document.getElementById("slider-months").value,
          deskEatsRetentionRate: document.getElementById("slider-retention").value
        });

        var report = await fetchJson("/metrics/sensitivity?" + params.toString());
        if (reqId !== sensitivitySeq) return;
        var cards = document.getElementById("sensitivity-cards");
        cards.replaceChildren();

        var s = report.scenario;
        var d = report.deltas;

        var items = [
          {
            label: "Campus Wave CM",
            value: fmtSigned(s.campusWave.cmPct, "", "%", 2) + " (" + fmtSigned(s.campusWave.cmInr, "Rs ", "", 2) + ")",
            delta: fmtSigned(d.campusWaveCmPctPoints, "", " pp", 2) + " vs base",
            positive: d.campusWaveCmPctPoints >= 0
          },
          {
            label: "Year 3 Net GOV",
            value: "Rs " + fmtNum(s.year3NetGovCr, 1) + " Cr",
            delta: fmtSigned(d.year3NetGovCr, "Rs ", " Cr", 1) + " vs base",
            positive: d.year3NetGovCr >= 0
          },
          {
            label: "Year 3 Adj. EBITDA",
            value: "Rs " + fmtNum(s.year3AdjustedEbitdaCr, 1) + " Cr (" + fmtNum(s.year3EbitdaMarginPct, 1) + "%)",
            delta: fmtSigned(d.year3AdjustedEbitdaCr, "Rs ", " Cr", 1) + " vs base",
            positive: d.year3AdjustedEbitdaCr >= 0
          },
          {
            label: "DeskEats LTV GOV",
            value: "Rs " + fmtNum(s.deskEatsLtv.deskEatsAnnualCoreFoodGovCr, 1) + " Cr/yr",
            delta: fmtSigned(d.deskEatsAnnualCoreFoodGovCr, "Rs ", " Cr", 1) + " vs base",
            positive: d.deskEatsAnnualCoreFoodGovCr >= 0
          }
        ];

        items.forEach(function (it) {
          var box = el("div", "delta-card");
          box.appendChild(el("div", "kpi-label", it.label));
          box.appendChild(el("div", "num", it.value));
          box.lastChild.style.fontWeight = "800";
          box.lastChild.style.fontSize = "1.02rem";
          box.lastChild.style.margin = "0.2rem 0";
          box.appendChild(el("div", it.positive ? "pos" : "neg", it.delta));
          box.lastChild.style.fontSize = "0.78rem";
          cards.appendChild(box);
        });

        var mBody = document.getElementById("sensitivity-matrix-tbody");
        mBody.replaceChildren();
        var batchPoints = (report.sensitivityMatrix && report.sensitivityMatrix.batchSize) || [];
        batchPoints.forEach(function (pt) {
          var tr = el("tr", Math.abs(pt.parameterValue - 4.5) < 0.05 ? "row-highlight" : "");
          tr.appendChild(el("th", "num", fmtNum(pt.parameterValue, 1) + "x"));
          tr.appendChild(el("td", "text-right num " + (pt.campusWaveCmInr >= 0 ? "pos" : "neg"), fmtSigned(pt.campusWaveCmInr, "Rs ", "", 2)));
          tr.appendChild(el("td", "text-right num " + (pt.campusWaveCmPct >= 0 ? "pos" : "neg"), fmtSigned(pt.campusWaveCmPct, "", "%", 2)));
          tr.appendChild(el("td", "text-right num", "Rs " + fmtNum(pt.year3NetGovCr, 1) + " Cr"));
          tr.appendChild(el("td", "text-right num", "Rs " + fmtNum(pt.year3AdjustedEbitdaCr, 1) + " Cr"));
          mBody.appendChild(tr);
        });
      }

      function renderCrtSitesTable(report) {
        var tbody = document.getElementById("crt-sites-tbody");
        tbody.replaceChildren();
        var allSites = [];
        if (state.crtArmFilter === "ALL" || state.crtArmFilter === "TREATMENT") {
          allSites = allSites.concat(report.treatmentSites || []);
        }
        if (state.crtArmFilter === "ALL" || state.crtArmFilter === "CONTROL") {
          allSites = allSites.concat(report.controlSites || []);
        }

        allSites.forEach(function (site) {
          var tr = el("tr", site.arm === "TREATMENT" ? "row-highlight" : "");
          tr.appendChild(el("th", "mono", site.siteId));
          var cols = [
            ["Campus", site.campusName, ""],
            ["City", site.city, ""],
            ["Arm", site.arm, ""],
            ["Panel", fmtInt(site.panelStudents), "text-right num"],
            ["Avg Batch", fmtNum(site.avgBatchSize, 2) + "x", "text-right num"],
            ["Orders/Mo", fmtNum(site.ordersPerStudentMonth, 2), "text-right num"],
            ["Rider Pay Lift", fmtSigned(site.riderPayLiftPct, "", "%", 1), "text-right num"],
            ["Shrinkage", fmtNum(site.shrinkagePct, 2) + "%", "text-right num"],
            ["Food CM %", fmtSigned(site.foodCmPct, "", "%", 2), "text-right num " + (site.foodCmPct >= 0 ? "pos" : "neg")]
          ];
          cols.forEach(function (c) {
            var td = el("td", c[2], c[1]);
            td.setAttribute("data-label", c[0]);
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
        });
      }

      function renderCrtReport(report) {
        state.lastCrtData = report;

        var meter = document.getElementById("crt-power-meter");
        meter.replaceChildren();

        var p = report.power;
        var comp = report.comparison;

        var topRow = el("div");
        topRow.style.display = "flex";
        topRow.style.flexWrap = "wrap";
        topRow.style.justifyContent = "space-between";
        topRow.style.alignItems = "center";
        topRow.style.gap = "0.5rem";

        var powerTitle = el("strong", "num",
          "Statistical Power: " + fmtNum(p.statisticalPowerPct, 2) + "% " +
          (p.meets80PctPower ? "(>80% Target Met)" : "(Below 80% Target)")
        );
        topRow.appendChild(powerTitle);

        var statsMeta = el("span", "pill " + (report.allGatesPassed ? "pill-ok" : "pill-fail"),
          (report.allGatesPassed ? "ALL 5 STAGE-GATES PASSED" : "STAGE-GATE FAILURE DETECTED")
        );
        topRow.appendChild(statsMeta);
        meter.appendChild(topRow);

        var track = el("div", "power-track");
        var fill = el("div", "power-fill");
        fill.style.width = Math.min(100, Math.max(0, p.statisticalPowerPct)).toFixed(1) + "%";
        fill.style.background = p.meets80PctPower ? "#0f7b4b" : "#c62828";
        track.appendChild(fill);
        track.appendChild(el("div", "power-threshold-mark"));
        meter.appendChild(track);

        var detailLine = el("div", "mono");
        detailLine.style.fontSize = "0.8rem";
        detailLine.style.color = "var(--text-secondary)";
        detailLine.textContent =
          "ICC=" + p.icc +
          " | DEFF=" + fmtNum(p.designEffect, 2) +
          " | N_eff/arm=" + fmtNum(p.effectiveSampleSizePerArm, 1) +
          " | Freq Lift=" + fmtSigned(comp.frequencyLiftPct, "", "%", 2) +
          " | t=" + fmtNum(comp.tStatistic, 2) +
          " (df=" + comp.degreesOfFreedom + ")" +
          " | p=" + (comp.pValue < 0.0001 ? "< 0.0001" : comp.pValue.toFixed(4));
        meter.appendChild(detailLine);

        var gatesGrid = document.getElementById("crt-gates");
        gatesGrid.replaceChildren();
        (report.stageGates || []).forEach(function (g) {
          var card = el("div", "gate-card " + (g.passed ? "pass" : "fail"));
          var head = el("div");
          head.style.display = "flex";
          head.style.justifyContent = "space-between";
          head.style.alignItems = "center";
          head.style.gap = "0.5rem";

          head.appendChild(el("strong", "", g.label));
          head.appendChild(el("span", "pill " + (g.passed ? "pill-ok" : "pill-fail"), g.passed ? "PASS" : "FAIL"));
          card.appendChild(head);

          var val = el("div", "num", "Actual: " + g.actualLabel);
          val.style.fontWeight = "700";
          val.style.fontSize = "0.95rem";
          card.appendChild(val);

          var thr = el("div", "", "Gate: " + g.thresholdLabel);
          thr.style.fontSize = "0.8rem";
          thr.style.color = "var(--text-secondary)";
          card.appendChild(thr);

          gatesGrid.appendChild(card);
        });

        renderCrtSitesTable(report);
      }

      async function loadCrt(scenario) {
        state.crtScenario = scenario;
        document.getElementById("crt-btn-baseline").setAttribute("aria-pressed", String(scenario === "baseline"));
        document.getElementById("crt-btn-fail").setAttribute("aria-pressed", String(scenario === "fail-demo"));
        var report = await fetchJson("/pilot/crt?scenario=" + encodeURIComponent(scenario));
        renderCrtReport(report);
      }

      function renderExamNightSeed(payload) {
        var badges = document.getElementById("exam-contract-badges");
        badges.replaceChildren();
        [
          "Scenario: " + payload.scenarioId,
          "CampusSite Verified",
          "WaveOrder Verified",
          "SquadSplitSession Verified",
          "MessSkipCredit x" + (payload.messSkipCredits ? payload.messSkipCredits.length : 0) + " Verified"
        ].forEach(function (label, idx) {
          badges.appendChild(el("span", "pill " + (idx === 0 ? "pill-orange" : "pill-ok"), label));
        });

        var kpis = document.getElementById("exam-kpis");
        kpis.replaceChildren();

        var cardData = [
          {
            label: "Wave Progression",
            value: payload.waveLocked.ordersCount + " -> " + payload.waveCompleted.ordersCount + " Orders",
            sub: payload.waveCompleted.waveId + " (" + payload.waveCompleted.status + ")",
            highlight: true
          },
          {
            label: "Squad UPI Split",
            value: "Rs " + fmtNum(payload.squadSplit.members[0].shareInr, 2) + " x 4",
            sub: "Total Rs " + fmtNum(payload.squadSplit.totalAmountInr, 2) + " | " + payload.squadSplit.members[0].upiStatus + " | Rs " + payload.squadSplit.dineCashEarned + " DineCash"
          },
          {
            label: "Thermal Rack Drop",
            value: "Cubby #" + payload.rackDrop.cubbyId,
            sub: payload.rackDrop.fifthFriendName + " (" + payload.rackDrop.fifthFriendOrderId + ") | " + payload.rackDrop.dropDurationMinutes + " min drop"
          },
          {
            label: payload.weekendRedemption.platform,
            value: "Rs " + fmtNum(payload.weekendRedemption.netPayableInr, 0) + " Net",
            sub: "Rs " + payload.weekendRedemption.baseBillInr + " - Rs " + payload.weekendRedemption.dineCashRedeemedInr + " DineCash (" + payload.weekendRedemption.slotLabel + ")"
          }
        ];

        cardData.forEach(function (c) {
          var box = el("div", "kpi-box" + (c.highlight ? " highlight" : ""));
          box.appendChild(el("div", "kpi-label", c.label));
          box.appendChild(el("div", "kpi-value", c.value));
          box.appendChild(el("div", "kpi-sub", c.sub));
          kpis.appendChild(box);
        });

        var list = document.getElementById("exam-timeline");
        list.replaceChildren();
        (payload.timeline || []).forEach(function (step) {
          var li = el("li", "timeline-item");
          li.appendChild(el("div", "step-badge", String(step.step)));
          var body = el("div");
          var head = el("div");
          head.style.display = "flex";
          head.style.flexWrap = "wrap";
          head.style.alignItems = "center";
          head.style.gap = "0.5rem";
          head.appendChild(el("strong", "", step.title));
          head.appendChild(el("span", "pill pill-orange", step.status));
          head.appendChild(el("span", "mono", step.timestamp));
          head.lastChild.style.fontSize = "0.75rem";
          head.lastChild.style.color = "var(--text-secondary)";
          body.appendChild(head);
          var detail = el("p", "", step.detail);
          detail.style.margin = "0.35rem 0 0";
          detail.style.fontSize = "0.86rem";
          detail.style.color = "var(--text-secondary)";
          body.appendChild(detail);
          li.appendChild(body);
          list.appendChild(li);
        });

        document.getElementById("exam-json-output").textContent = JSON.stringify(payload, null, 2);
      }

      async function seedExamNight() {
        var btn = document.getElementById("seed-exam-btn");
        btn.disabled = true;
        btn.textContent = "Seeding Exam-Night Scenario...";
        try {
          showError("");
          var payload = await fetchJson("/demo/seed-exam-night", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}"
          });
          renderExamNightSeed(payload);
        } catch (err) {
          showError(err instanceof Error ? err.message : String(err));
        } finally {
          btn.disabled = false;
          btn.textContent = "Seed Exam-Night Wave (23:15 Block B)";
        }
      }

      async function loadAll() {
        try {
          showError("");
          var results = await Promise.all([
            fetchJson("/health"),
            fetchJson("/metrics/unit-economics"),
            loadSensitivity(),
            loadCrt(state.crtScenario)
          ]);
          renderHealthBar(results[0]);
          renderCfoReport(results[1]);
        } catch (err) {
          showError(err instanceof Error ? err.message : String(err));
        }
      }

      // Wire events
      ["slider-aov", "slider-batch", "slider-haircut", "slider-months", "slider-retention"].forEach(function (id) {
        var input = document.getElementById(id);
        input.addEventListener("input", function () {
          updateSliderReadouts();
          if (state.sensitivityTimer) clearTimeout(state.sensitivityTimer);
          state.sensitivityTimer = setTimeout(function () {
            loadSensitivity().catch(function (err) {
              showError(err instanceof Error ? err.message : String(err));
            });
          }, 120);
        });
      });

      document.getElementById("reset-sliders-btn").addEventListener("click", function () {
        document.getElementById("slider-aov").value = "211";
        document.getElementById("slider-batch").value = "4.5";
        document.getElementById("slider-haircut").value = "0.25";
        document.getElementById("slider-months").value = "10";
        document.getElementById("slider-retention").value = "0.45";
        loadSensitivity().catch(function (err) {
          showError(err instanceof Error ? err.message : String(err));
        });
      });

      document.getElementById("crt-btn-baseline").addEventListener("click", function () {
        loadCrt("baseline").catch(function (err) {
          showError(err instanceof Error ? err.message : String(err));
        });
      });

      document.getElementById("crt-btn-fail").addEventListener("click", function () {
        loadCrt("fail-demo").catch(function (err) {
          showError(err instanceof Error ? err.message : String(err));
        });
      });

      function setArmFilter(arm) {
        state.crtArmFilter = arm;
        document.getElementById("crt-filter-all").setAttribute("aria-pressed", String(arm === "ALL"));
        document.getElementById("crt-filter-t").setAttribute("aria-pressed", String(arm === "TREATMENT"));
        document.getElementById("crt-filter-c").setAttribute("aria-pressed", String(arm === "CONTROL"));
        if (state.lastCrtData) renderCrtSitesTable(state.lastCrtData);
      }

      document.getElementById("crt-filter-all").addEventListener("click", function () { setArmFilter("ALL"); });
      document.getElementById("crt-filter-t").addEventListener("click", function () { setArmFilter("TREATMENT"); });
      document.getElementById("crt-filter-c").addEventListener("click", function () { setArmFilter("CONTROL"); });

      document.getElementById("seed-exam-btn").addEventListener("click", seedExamNight);
      document.getElementById("refresh-all-btn").addEventListener("click", loadAll);

      updateSliderReadouts();
      loadAll();
    })();
  </script>
</body>
</html>`;
}
