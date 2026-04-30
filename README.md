# ReconX — Financial Reconciliation Engine

A comprehensive, AI-native financial transaction reconciliation system that detects settlement gaps, duplicates, rounding errors, and orphan refunds between platform and bank data.

## 🚀 Quick Start

Simply open `index.html` in any modern browser. The engine auto-executes on load.

```
# Or serve locally
npx serve .
```

## 📂 Project Structure

```
├── index.html                 # Main dashboard (single-page app)
├── styles.css                 # Design system & responsive styles
├── data-generator.js          # Synthetic dataset generation (Step 1)
├── reconciliation-engine.js   # Core matching & flagging logic (Step 3)
├── test-suite.js              # 8 automated unit tests (Step 5)
├── app.js                     # UI controller & rendering
└── README.md
```

## 🔍 Features

### Data Generation (Step 1)
- **Platform Transactions Table**: ~37 rows with varied amounts ($15–$4,500)
- **Bank Settlement Table**: ~39 rows with corresponding records
- Timestamps span **March–April 2026**
- Includes all required gap types embedded naturally

### Reconciliation Gap Types (Step 2)
| Gap Type | Description | Count |
|----------|-------------|-------|
| Delayed Settlement | Platform March → Bank April | 3 |
| Rounding Difference | 1-cent aggregation mismatch | 1 |
| Duplicate Entry | Same ID twice in bank | 2 |
| Orphan Refund | Refund without original | 2 |
| Missing in Bank | Platform-only transactions | 2 |
| Missing in Platform | Bank-only transactions | 2 |

### Reconciliation Engine (Step 3)
- ID-based transaction matching
- 6 issue categories with severity classification
- Filterable output table (All / High / Medium / Low)

### Summary Metrics (Step 4)
- Platform vs Bank totals
- Net difference calculation
- Matched transaction count
- Issue breakdown by type and severity

### Unit Tests (Step 5)
All **8/8 tests pass**:
1. ✅ Month Mismatch Detection
2. ✅ Rounding Aggregation Error
3. ✅ Duplicate Detection
4. ✅ Missing Original for Refund (Orphan)
5. ✅ Perfect Match (Control Test)
6. ✅ Missing in Bank Detection
7. ✅ Missing in Platform Detection
8. ✅ Amount Mismatch Detection

### Assumptions (Step 6)
- `transaction_id` is globally unique and consistent
- UTC timezone consistency
- 2-decimal-place monetary precision
- `REF-` prefix convention for refund linkage
- Complete dataset snapshots

### Limitations (Step 7)
1. Partial settlement splits not handled
2. Multi-currency & FX fluctuations not considered
3. Late-arriving data creates false positives
4. Transaction ID format drift breaks matching
5. Chargebacks vs refunds not differentiated

## 🛠 Tech Stack

- **Pure HTML/CSS/JavaScript** — zero dependencies
- Dark mode glassmorphism UI with Inter + JetBrains Mono typography
- Responsive design (mobile-friendly)
- SVG icons and CSS animations

## 📄 License

Built for AI-Native Product Assessment © 2026.
