/* ============================================================
   ReconX — Application Controller
   Wires UI to data generation, reconciliation, and test suite
   ============================================================ */

(function () {
  'use strict';

  // ---- State ----
  let platformData = [];
  let bankData = [];
  let reconResults = null;
  let testResults = [];

  // ---- DOM Refs ----
  const runBtn = document.getElementById('run-engine-btn');
  const navLinks = document.querySelectorAll('.nav-link');
  const sections = document.querySelectorAll('.section');
  const tabBtns = document.querySelectorAll('.tab-btn');
  const filterBtns = document.querySelectorAll('.filter-btn');

  // ---- Navigation ----
  navLinks.forEach(link => {
    link.addEventListener('click', e => {
      e.preventDefault();
      const sectionId = link.dataset.section;
      navLinks.forEach(l => l.classList.remove('active'));
      link.classList.add('active');
      sections.forEach(s => s.classList.remove('active'));
      document.getElementById(`${sectionId}-section`).classList.add('active');
    });
  });

  // ---- Dataset Tabs ----
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      tabBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('.data-table').forEach(t => t.classList.remove('active'));
      document.getElementById(btn.dataset.tab).classList.add('active');
    });
  });

  // ---- Filter Buttons (Reconciliation) ----
  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      filterBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      applyFilter(btn.dataset.filter);
    });
  });

  function applyFilter(severity) {
    const rows = document.querySelectorAll('#recon-tbody tr');
    rows.forEach(row => {
      if (severity === 'all') {
        row.style.display = '';
      } else {
        row.style.display = row.dataset.severity === severity ? '' : 'none';
      }
    });
  }

  // ---- Run Engine ----
  runBtn.addEventListener('click', () => {
    runBtn.classList.add('running');
    runBtn.innerHTML = `
      <svg class="spin" width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="2" stroke-dasharray="20 10" stroke-linecap="round"/></svg>
      Processing…`;

    // Small delay for visual feedback
    setTimeout(() => {
      executeEngine();
      runBtn.classList.remove('running');
      runBtn.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M4 2l10 6-10 6V2z" fill="currentColor"/></svg>
        Run Engine`;
    }, 600);
  });

  function executeEngine() {
    // 1. Generate Data
    const data = DataGenerator.generate();
    platformData = data.platform;
    bankData = data.bank;

    // 2. Run Reconciliation
    reconResults = ReconciliationEngine.reconcile(platformData, bankData);

    // 3. Run Tests
    testResults = TestSuite.runAll();

    // 4. Render Everything
    renderDatasets();
    renderReconciliation();
    renderDashboard();
    renderTests();
  }

  // ---- Render Datasets ----
  function renderDatasets() {
    const platformTbody = document.getElementById('platform-tbody');
    const bankTbody = document.getElementById('bank-tbody');

    platformTbody.innerHTML = platformData.map(row => renderDataRow(row)).join('');
    bankTbody.innerHTML = bankData.map(row => renderDataRow(row)).join('');

    // Stats
    document.getElementById('dataset-stats').innerHTML = `
      <div class="dataset-stat">Platform Rows: <strong>${platformData.length}</strong></div>
      <div class="dataset-stat">Bank Rows: <strong>${bankData.length}</strong></div>
      <div class="dataset-stat">Date Range: <strong>March–April 2026</strong></div>
    `;
  }

  function renderDataRow(row) {
    const statusClass = row.status === 'success' ? 'status-success'
      : row.status === 'refund' ? 'status-refund'
      : row.status === 'pending' ? 'status-pending'
      : 'status-settled';

    const amountClass = row.amount < 0 ? 'amount negative' : 'amount';
    const amountStr = row.amount < 0 ? `-₹${Math.abs(row.amount).toFixed(2)}` : `₹${row.amount.toFixed(2)}`;

    return `<tr>
      <td class="mono">${row.transaction_id}</td>
      <td class="mono">${row.user_id}</td>
      <td class="${amountClass}">${amountStr}</td>
      <td>${row.transaction_date}</td>
      <td>${row.settlement_date || '—'}</td>
      <td><span class="status-badge ${statusClass}">${row.status}</span></td>
      <td>${row.type}</td>
    </tr>`;
  }

  // ---- Render Reconciliation ----
  function renderReconciliation() {
    const tbody = document.getElementById('recon-tbody');
    tbody.innerHTML = reconResults.issues.map(issue => {
      const sevClass = `severity-${issue.severity}`;
      return `<tr data-severity="${issue.severity}">
        <td class="mono">${issue.transaction_id}</td>
        <td><span class="status-badge ${sevClass}">${issue.issue_type}</span></td>
        <td>${issue.description}</td>
        <td><span class="severity-badge ${sevClass}">${issue.severity.toUpperCase()}</span></td>
      </tr>`;
    }).join('');

    // Summary Panel
    const panel = document.getElementById('summary-panel');
    const s = reconResults.summary;
    panel.classList.add('visible');
    panel.innerHTML = `
      <h3 class="chart-title" style="margin-bottom: 20px;">Reconciliation Summary</h3>
      <div class="summary-grid">
        <div class="summary-item">
          <span class="summary-item-label">Platform Total</span>
          <span class="summary-item-value neutral">₹${s.platformTotal.toFixed(2)}</span>
        </div>
        <div class="summary-item">
          <span class="summary-item-label">Bank Total</span>
          <span class="summary-item-value neutral">₹${s.bankTotal.toFixed(2)}</span>
        </div>
        <div class="summary-item">
          <span class="summary-item-label">Net Difference</span>
          <span class="summary-item-value ${s.netDifference >= 0 ? 'positive' : 'negative'}">₹${s.netDifference.toFixed(2)}</span>
        </div>
        <div class="summary-item">
          <span class="summary-item-label">Matched Transactions</span>
          <span class="summary-item-value positive">${s.matchedTransactions}</span>
        </div>
        <div class="summary-item">
          <span class="summary-item-label">Total Issues</span>
          <span class="summary-item-value warning">${s.totalIssues}</span>
        </div>
        <div class="summary-item">
          <span class="summary-item-label">Platform Rows</span>
          <span class="summary-item-value neutral">${s.totalPlatformTransactions}</span>
        </div>
        <div class="summary-item">
          <span class="summary-item-label">Bank Rows</span>
          <span class="summary-item-value neutral">${s.totalBankTransactions}</span>
        </div>
        <div class="summary-item">
          <span class="summary-item-label">Unique Transaction IDs</span>
          <span class="summary-item-value neutral">${s.totalUniqueTransactions}</span>
        </div>
      </div>
      <div style="margin-top: 24px;">
        <h4 class="chart-title" style="margin-bottom: 12px;">Mismatches by Type</h4>
        <div style="display: flex; flex-wrap: wrap; gap: 12px;">
          ${Object.entries(s.issuesByType).map(([type, count]) =>
            `<div class="dataset-stat"><span class="status-badge severity-medium">${type}</span> <strong>${count}</strong></div>`
          ).join('')}
        </div>
      </div>
    `;
  }

  // ---- Render Dashboard ----
  function renderDashboard() {
    const s = reconResults.summary;

    // KPI Values
    animateValue('kpi-platform-val', `₹${s.platformTotal.toFixed(2)}`);
    animateValue('kpi-bank-val', `₹${s.bankTotal.toFixed(2)}`);
    animateValue('kpi-matched-val', `${s.matchedTransactions}`);
    animateValue('kpi-issues-val', `${s.totalIssues}`);
    animateValue('kpi-diff-val', `₹${s.netDifference.toFixed(2)}`);

    const passed = testResults.filter(t => t.passed).length;
    animateValue('kpi-tests-val', `${passed}/${testResults.length}`);

    // Issue Bars
    const issueBars = document.getElementById('issue-bars');
    const maxCount = Math.max(...Object.values(s.issuesByType), 1);
    const barColors = {
      'Missing in Bank': '#f43f5e',
      'Missing in Platform': '#f97316',
      'Amount Mismatch': '#eab308',
      'Duplicate Entry': '#8b5cf6',
      'Settlement Date Mismatch': '#06b6d4',
      'Orphan Refund': '#ec4899',
      'Rounding Aggregation Error': '#10b981'
    };

    issueBars.innerHTML = Object.entries(s.issuesByType).map(([type, count]) => {
      const pct = Math.max((count / maxCount) * 100, 8);
      const color = barColors[type] || '#000000';
      return `<div class="issue-bar-row">
        <span class="issue-bar-label">${type}</span>
        <div class="issue-bar-track">
          <div class="issue-bar-fill" style="width: ${pct}%; background: ${color};">${count}</div>
        </div>
      </div>`;
    }).join('');

    // Severity Rings
    const sevRings = document.getElementById('severity-rings');
    const total = s.totalIssues || 1;
    const ringData = [
      { label: 'High', count: s.severityCounts.high, color: '#f43f5e' },
      { label: 'Medium', count: s.severityCounts.medium, color: '#f59e0b' },
      { label: 'Low', count: s.severityCounts.low, color: '#06b6d4' }
    ];

    sevRings.innerHTML = ringData.map(r => {
      const pct = r.count / total;
      const circumference = 2 * Math.PI * 36;
      const offset = circumference * (1 - pct);
      return `<div class="severity-ring">
        <svg class="ring-svg" width="90" height="90" viewBox="0 0 90 90">
          <circle class="ring-bg" cx="45" cy="45" r="36"/>
          <circle class="ring-fill" cx="45" cy="45" r="36"
            stroke="${r.color}"
            stroke-dasharray="${circumference}"
            stroke-dashoffset="${offset}"/>
        </svg>
        <span class="ring-value" style="color: ${r.color}; position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);">${r.count}</span>
        <span class="ring-label">${r.label}</span>
      </div>`;
    }).join('');
  }

  function animateValue(elementId, value) {
    const el = document.getElementById(elementId);
    el.textContent = value;
    el.classList.remove('animated');
    void el.offsetWidth; // trigger reflow
    el.classList.add('animated');
  }

  // ---- Render Tests ----
  function renderTests() {
    const container = document.getElementById('test-results');
    container.innerHTML = testResults.map((test, i) => {
      const statusClass = test.passed ? 'pass' : 'fail';
      const statusIcon = test.passed ? '✓' : '✗';
      const statusText = test.passed ? 'PASSED' : 'FAILED';

      return `<div class="test-card" id="test-card-${i}">
        <div class="test-card-header" onclick="document.getElementById('test-card-${i}').classList.toggle('expanded')">
          <div class="test-card-left">
            <div class="test-icon ${statusClass}">${statusIcon}</div>
            <span class="test-name">${test.name}</span>
          </div>
          <span class="test-badge ${statusClass}">${statusText}</span>
        </div>
        <div class="test-card-body">
          <div class="test-detail">
            <div class="test-detail-label">Description</div>
            <div class="test-detail-content">${test.description}</div>
          </div>
          <div class="test-detail">
            <div class="test-detail-label">Input Scenario</div>
            <div class="test-detail-content">${test.input}</div>
          </div>
          <div class="test-detail">
            <div class="test-detail-label">Expected Output</div>
            <div class="test-detail-content">${test.expected}</div>
          </div>
          <div class="test-detail">
            <div class="test-detail-label">Actual Output</div>
            <div class="test-detail-content">${test.actual}</div>
          </div>
        </div>
      </div>`;
    }).join('');
  }

  // ---- Auto-run on load ----
  window.addEventListener('DOMContentLoaded', () => {
    // Auto-execute after a brief visual delay
    setTimeout(() => {
      runBtn.click();
    }, 800);
  });

  // ---- Spinning animation for loading ----
  const style = document.createElement('style');
  style.textContent = `
    @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
    .spin { animation: spin 0.8s linear infinite; }
  `;
  document.head.appendChild(style);

})();
