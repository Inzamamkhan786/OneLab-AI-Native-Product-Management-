/* ============================================================
   ReconX — Reconciliation Engine
   Core logic to match, flag, and classify discrepancies
   ============================================================ */

const ReconciliationEngine = (() => {

  /**
   * Run full reconciliation between platform and bank datasets.
   * Returns { issues, summary }
   */
  function reconcile(platformData, bankData) {
    const issues = [];

    // Build lookup maps
    const platformMap = buildMap(platformData);
    const bankMap = buildMap(bankData);

    // Detect duplicates within each dataset
    const platformDuplicates = findDuplicates(platformData);
    const bankDuplicates = findDuplicates(bankData);

    // --- 1. Flag duplicates in platform ---
    for (const [txnId, count] of Object.entries(platformDuplicates)) {
      issues.push({
        transaction_id: txnId,
        issue_type: 'Duplicate Entry',
        description: `Transaction appears ${count} times in Platform dataset. Expected once.`,
        severity: 'high'
      });
    }

    // --- 2. Flag duplicates in bank ---
    for (const [txnId, count] of Object.entries(bankDuplicates)) {
      issues.push({
        transaction_id: txnId,
        issue_type: 'Duplicate Entry',
        description: `Transaction appears ${count} times in Bank dataset. Expected once.`,
        severity: 'high'
      });
    }

    // --- 3. For each platform transaction, check against bank ---
    const processedPlatformIds = new Set();
    for (const ptx of platformData) {
      if (processedPlatformIds.has(ptx.transaction_id)) continue;
      processedPlatformIds.add(ptx.transaction_id);

      const bankRecords = bankMap[ptx.transaction_id];

      // Missing in bank
      if (!bankRecords || bankRecords.length === 0) {
        // Check if orphan refund
        if (ptx.type === 'refund' || ptx.status === 'refund') {
          const originalId = deriveOriginalIdFromRefund(ptx.transaction_id);
          const originalExists = platformMap[originalId] && platformMap[originalId].length > 0;
          if (!originalExists) {
            issues.push({
              transaction_id: ptx.transaction_id,
              issue_type: 'Orphan Refund',
              description: `Refund exists in Platform but no original transaction (${originalId}) found in either dataset. Amount: ₹${Math.abs(ptx.amount).toFixed(2)}.`,
              severity: 'high'
            });
          } else {
            issues.push({
              transaction_id: ptx.transaction_id,
              issue_type: 'Missing in Bank',
              description: `Refund ${ptx.transaction_id} exists in Platform but not in Bank. Original (${originalId}) exists. Amount: ₹${Math.abs(ptx.amount).toFixed(2)}.`,
              severity: 'medium'
            });
          }
        } else {
          issues.push({
            transaction_id: ptx.transaction_id,
            issue_type: 'Missing in Bank',
            description: `Transaction exists in Platform (status: ${ptx.status}) but not found in Bank settlement records. Amount: ₹${ptx.amount.toFixed(2)}.`,
            severity: 'high'
          });
        }
        continue;
      }

      // Matched — compare first record
      const btx = bankRecords[0];

      // Amount mismatch
      if (Math.abs(ptx.amount - btx.amount) > 0.001) {
        issues.push({
          transaction_id: ptx.transaction_id,
          issue_type: 'Amount Mismatch',
          description: `Platform amount: ₹${ptx.amount.toFixed(2)}, Bank amount: ₹${btx.amount.toFixed(2)}. Difference: ₹${Math.abs(ptx.amount - btx.amount).toFixed(2)}.`,
          severity: Math.abs(ptx.amount - btx.amount) > 1 ? 'high' : 'low'
        });
      }

      // Settlement date mismatch (month mismatch)
      if (ptx.settlement_date && btx.settlement_date) {
        const pMonth = ptx.settlement_date.slice(0, 7); // YYYY-MM
        const bMonth = btx.settlement_date.slice(0, 7);
        if (pMonth !== bMonth) {
          issues.push({
            transaction_id: ptx.transaction_id,
            issue_type: 'Settlement Date Mismatch',
            description: `Platform settlement: ${ptx.settlement_date} (${pMonth}), Bank settlement: ${btx.settlement_date} (${bMonth}). Cross-month delayed settlement detected.`,
            severity: 'medium'
          });
        }
      }
    }

    // --- 4. For each bank transaction, check if missing in platform ---
    const processedBankIds = new Set();
    for (const btx of bankData) {
      if (processedBankIds.has(btx.transaction_id)) continue;
      processedBankIds.add(btx.transaction_id);

      if (!platformMap[btx.transaction_id] || platformMap[btx.transaction_id].length === 0) {
        issues.push({
          transaction_id: btx.transaction_id,
          issue_type: 'Missing in Platform',
          description: `Transaction exists in Bank (status: ${btx.status}) but not found in Platform records. Amount: ₹${Math.abs(btx.amount).toFixed(2)}.`,
          severity: 'high'
        });
      }
    }

    // --- 5. Check for rounding aggregation error ---
    const platformTotal = sumAmounts(platformData);
    const bankTotal = sumAmounts(bankData);
    const rawDiff = platformTotal - bankTotal;

    // Check if there's a rounding discrepancy at the aggregation level
    // even when individual transactions match
    if (Math.abs(rawDiff) > 0.001 && Math.abs(rawDiff) < 1.00) {
      issues.push({
        transaction_id: 'AGGREGATION',
        issue_type: 'Rounding Aggregation Error',
        description: `Platform total: ₹${platformTotal.toFixed(4)}, Bank total: ₹${bankTotal.toFixed(4)}. Net difference: ₹${rawDiff.toFixed(4)} likely due to floating-point precision in summation.`,
        severity: 'low'
      });
    }

    // Build summary
    const uniquePlatformIds = new Set(platformData.map(t => t.transaction_id));
    const uniqueBankIds = new Set(bankData.map(t => t.transaction_id));
    const allIds = new Set([...uniquePlatformIds, ...uniqueBankIds]);
    const matchedIds = [...uniquePlatformIds].filter(id => uniqueBankIds.has(id));

    const issueCounts = {};
    for (const issue of issues) {
      issueCounts[issue.issue_type] = (issueCounts[issue.issue_type] || 0) + 1;
    }

    const summary = {
      platformTotal: platformTotal,
      bankTotal: bankTotal,
      netDifference: rawDiff,
      totalPlatformTransactions: platformData.length,
      totalBankTransactions: bankData.length,
      uniquePlatformIds: uniquePlatformIds.size,
      uniqueBankIds: uniqueBankIds.size,
      totalUniqueTransactions: allIds.size,
      matchedTransactions: matchedIds.length,
      totalIssues: issues.length,
      issuesByType: issueCounts,
      severityCounts: {
        high: issues.filter(i => i.severity === 'high').length,
        medium: issues.filter(i => i.severity === 'medium').length,
        low: issues.filter(i => i.severity === 'low').length
      }
    };

    return { issues, summary };
  }

  // ---- Internal helpers ----

  function buildMap(data) {
    const map = {};
    for (const row of data) {
      if (!map[row.transaction_id]) map[row.transaction_id] = [];
      map[row.transaction_id].push(row);
    }
    return map;
  }

  function findDuplicates(data) {
    const counts = {};
    for (const row of data) {
      counts[row.transaction_id] = (counts[row.transaction_id] || 0) + 1;
    }
    const dupes = {};
    for (const [id, count] of Object.entries(counts)) {
      if (count > 1) dupes[id] = count;
    }
    return dupes;
  }

  function sumAmounts(data) {
    return data.reduce((sum, row) => sum + row.amount, 0);
  }

  function deriveOriginalIdFromRefund(refundId) {
    // REF-01234 → TXN-01234
    if (refundId.startsWith('REF-')) {
      return 'TXN-' + refundId.slice(4);
    }
    return refundId;
  }

  // Expose for testing
  return {
    reconcile,
    _buildMap: buildMap,
    _findDuplicates: findDuplicates,
    _sumAmounts: sumAmounts,
    _deriveOriginalIdFromRefund: deriveOriginalIdFromRefund
  };
})();
