/* ============================================================
   ReconX — Unit Test Suite
   Validates each reconciliation gap detection capability
   ============================================================ */

const TestSuite = (() => {

  /**
   * Run all tests and return array of test result objects.
   */
  function runAll() {
    const tests = [
      testMonthMismatchDetection,
      testRoundingAggregationError,
      testDuplicateDetection,
      testMissingOriginalForRefund,
      testPerfectMatch,
      testMissingInBank,
      testMissingInPlatform,
      testAmountMismatch
    ];

    return tests.map(fn => {
      try {
        return fn();
      } catch (err) {
        return {
          name: fn.name || 'Unknown Test',
          passed: false,
          input: 'Error during execution',
          expected: 'No error',
          actual: err.message,
          description: 'Test threw an unhandled exception.'
        };
      }
    });
  }

  // ====== TEST 1: Month Mismatch Detection ======
  function testMonthMismatchDetection() {
    const platform = [
      {
        transaction_id: 'TXN-TEST-001',
        user_id: 'USR-T001',
        amount: 500.00,
        transaction_date: '2026-03-28',
        settlement_date: '2026-03-30', // March
        status: 'success',
        type: 'payment'
      }
    ];
    const bank = [
      {
        transaction_id: 'TXN-TEST-001',
        user_id: 'USR-T001',
        amount: 500.00,
        transaction_date: '2026-03-28',
        settlement_date: '2026-04-02', // April — different month!
        status: 'settled',
        type: 'payment'
      }
    ];

    const { issues } = ReconciliationEngine.reconcile(platform, bank);
    const found = issues.some(i =>
      i.transaction_id === 'TXN-TEST-001' &&
      i.issue_type === 'Settlement Date Mismatch'
    );

    return {
      name: 'Month Mismatch Detection',
      passed: found,
      input: 'Platform settlement: 2026-03-30 (March), Bank settlement: 2026-04-02 (April)',
      expected: 'Issue flagged with type "Settlement Date Mismatch"',
      actual: found ? 'Settlement Date Mismatch correctly detected' : 'NOT detected — test failed',
      description: 'Verifies that the engine detects when a bank settlement date falls in a different calendar month from the platform settlement date.'
    };
  }

  // ====== TEST 2: Rounding Aggregation Error ======
  function testRoundingAggregationError() {
    // Three transactions that differ by 1 cent in one row
    const platform = [
      { transaction_id: 'TXN-R001', user_id: 'USR-R1', amount: 33.33, transaction_date: '2026-03-10', settlement_date: '2026-03-12', status: 'success', type: 'payment' },
      { transaction_id: 'TXN-R002', user_id: 'USR-R1', amount: 33.33, transaction_date: '2026-03-10', settlement_date: '2026-03-12', status: 'success', type: 'payment' },
      { transaction_id: 'TXN-R003', user_id: 'USR-R1', amount: 33.34, transaction_date: '2026-03-10', settlement_date: '2026-03-12', status: 'success', type: 'payment' }
    ];
    const bank = [
      { transaction_id: 'TXN-R001', user_id: 'USR-R1', amount: 33.33, transaction_date: '2026-03-10', settlement_date: '2026-03-12', status: 'settled', type: 'payment' },
      { transaction_id: 'TXN-R002', user_id: 'USR-R1', amount: 33.33, transaction_date: '2026-03-10', settlement_date: '2026-03-12', status: 'settled', type: 'payment' },
      { transaction_id: 'TXN-R003', user_id: 'USR-R1', amount: 33.33, transaction_date: '2026-03-10', settlement_date: '2026-03-12', status: 'settled', type: 'payment' }
    ];

    const { issues, summary } = ReconciliationEngine.reconcile(platform, bank);

    // We expect either an Amount Mismatch on TXN-R003 or a Rounding Aggregation Error
    const amountMismatch = issues.some(i =>
      i.transaction_id === 'TXN-R003' && i.issue_type === 'Amount Mismatch'
    );
    const roundingError = issues.some(i =>
      i.issue_type === 'Rounding Aggregation Error'
    );
    const detected = amountMismatch || roundingError;

    return {
      name: 'Rounding Aggregation Error',
      passed: detected,
      input: 'Platform total: ₹100.00 (33.33 + 33.33 + 33.34), Bank total: ₹99.99 (33.33 + 33.33 + 33.33)',
      expected: 'Amount Mismatch on TXN-R003 OR Rounding Aggregation Error detected',
      actual: detected
        ? `Detected: ${amountMismatch ? 'Amount Mismatch on TXN-R003' : ''}${amountMismatch && roundingError ? ' + ' : ''}${roundingError ? 'Rounding Aggregation Error' : ''}`
        : 'NOT detected — test failed',
      description: 'Verifies detection of aggregation-level rounding differences caused by IEEE 754 float precision or 1-cent discrepancies.'
    };
  }

  // ====== TEST 3: Duplicate Detection ======
  function testDuplicateDetection() {
    const platform = [
      { transaction_id: 'TXN-D001', user_id: 'USR-D1', amount: 750.00, transaction_date: '2026-04-05', settlement_date: '2026-04-06', status: 'success', type: 'payment' }
    ];
    const bank = [
      { transaction_id: 'TXN-D001', user_id: 'USR-D1', amount: 750.00, transaction_date: '2026-04-05', settlement_date: '2026-04-06', status: 'settled', type: 'payment' },
      { transaction_id: 'TXN-D001', user_id: 'USR-D1', amount: 750.00, transaction_date: '2026-04-05', settlement_date: '2026-04-06', status: 'settled', type: 'payment' }
    ];

    const { issues } = ReconciliationEngine.reconcile(platform, bank);
    const found = issues.some(i =>
      i.transaction_id === 'TXN-D001' &&
      i.issue_type === 'Duplicate Entry'
    );

    return {
      name: 'Duplicate Detection',
      passed: found,
      input: 'TXN-D001 appears once in Platform, twice in Bank',
      expected: 'Duplicate Entry issue flagged for TXN-D001',
      actual: found ? 'Duplicate Entry correctly detected in Bank dataset' : 'NOT detected — test failed',
      description: 'Verifies that the engine detects when the same transaction_id appears more than once in a single dataset.'
    };
  }

  // ====== TEST 4: Missing Original for Refund (Orphan Refund) ======
  function testMissingOriginalForRefund() {
    const platform = [
      { transaction_id: 'REF-99999', user_id: 'USR-O1', amount: -350.00, transaction_date: '2026-04-10', settlement_date: null, status: 'refund', type: 'refund' }
    ];
    const bank = [];

    const { issues } = ReconciliationEngine.reconcile(platform, bank);
    const found = issues.some(i =>
      i.transaction_id === 'REF-99999' &&
      i.issue_type === 'Orphan Refund'
    );

    return {
      name: 'Missing Original for Refund (Orphan)',
      passed: found,
      input: 'Refund REF-99999 exists in Platform; original TXN-99999 does NOT exist in either dataset',
      expected: 'Orphan Refund issue flagged for REF-99999',
      actual: found ? 'Orphan Refund correctly detected' : 'NOT detected — test failed',
      description: 'Verifies that the engine flags refunds where no corresponding original transaction exists in the system.'
    };
  }

  // ====== TEST 5: Perfect Match (Control Test) ======
  function testPerfectMatch() {
    const platform = [
      { transaction_id: 'TXN-P001', user_id: 'USR-P1', amount: 1250.75, transaction_date: '2026-03-15', settlement_date: '2026-03-17', status: 'success', type: 'payment' },
      { transaction_id: 'TXN-P002', user_id: 'USR-P2', amount: 89.99, transaction_date: '2026-03-16', settlement_date: '2026-03-18', status: 'success', type: 'payment' }
    ];
    const bank = [
      { transaction_id: 'TXN-P001', user_id: 'USR-P1', amount: 1250.75, transaction_date: '2026-03-15', settlement_date: '2026-03-17', status: 'settled', type: 'payment' },
      { transaction_id: 'TXN-P002', user_id: 'USR-P2', amount: 89.99, transaction_date: '2026-03-16', settlement_date: '2026-03-18', status: 'settled', type: 'payment' }
    ];

    const { issues } = ReconciliationEngine.reconcile(platform, bank);
    const noIssues = issues.length === 0;

    return {
      name: 'Perfect Match (Control Test)',
      passed: noIssues,
      input: '2 identical transactions in both Platform and Bank with matching IDs, amounts, and settlement dates',
      expected: 'Zero issues detected — clean reconciliation',
      actual: noIssues ? '0 issues — perfect match confirmed' : `${issues.length} unexpected issue(s) found: ${issues.map(i => i.issue_type).join(', ')}`,
      description: 'Control test verifying that perfectly matched datasets produce zero reconciliation issues.'
    };
  }

  // ====== TEST 6: Missing in Bank ======
  function testMissingInBank() {
    const platform = [
      { transaction_id: 'TXN-MB001', user_id: 'USR-MB1', amount: 420.00, transaction_date: '2026-04-12', settlement_date: null, status: 'pending', type: 'payment' }
    ];
    const bank = [];

    const { issues } = ReconciliationEngine.reconcile(platform, bank);
    const found = issues.some(i =>
      i.transaction_id === 'TXN-MB001' &&
      i.issue_type === 'Missing in Bank'
    );

    return {
      name: 'Missing in Bank Detection',
      passed: found,
      input: 'TXN-MB001 exists in Platform (pending) but not in Bank',
      expected: 'Missing in Bank issue flagged',
      actual: found ? 'Missing in Bank correctly detected' : 'NOT detected — test failed',
      description: 'Verifies that transactions present in Platform but absent from Bank are properly flagged.'
    };
  }

  // ====== TEST 7: Missing in Platform ======
  function testMissingInPlatform() {
    const platform = [];
    const bank = [
      { transaction_id: 'TXN-MP001', user_id: 'USR-MP1', amount: 315.50, transaction_date: '2026-03-20', settlement_date: '2026-03-22', status: 'settled', type: 'payment' }
    ];

    const { issues } = ReconciliationEngine.reconcile(platform, bank);
    const found = issues.some(i =>
      i.transaction_id === 'TXN-MP001' &&
      i.issue_type === 'Missing in Platform'
    );

    return {
      name: 'Missing in Platform Detection',
      passed: found,
      input: 'TXN-MP001 exists in Bank (settled) but not in Platform',
      expected: 'Missing in Platform issue flagged',
      actual: found ? 'Missing in Platform correctly detected' : 'NOT detected — test failed',
      description: 'Verifies that transactions present in Bank but absent from Platform are properly flagged.'
    };
  }

  // ====== TEST 8: Amount Mismatch ======
  function testAmountMismatch() {
    const platform = [
      { transaction_id: 'TXN-AM001', user_id: 'USR-AM1', amount: 199.99, transaction_date: '2026-03-14', settlement_date: '2026-03-16', status: 'success', type: 'payment' }
    ];
    const bank = [
      { transaction_id: 'TXN-AM001', user_id: 'USR-AM1', amount: 189.99, transaction_date: '2026-03-14', settlement_date: '2026-03-16', status: 'settled', type: 'payment' }
    ];

    const { issues } = ReconciliationEngine.reconcile(platform, bank);
    const found = issues.some(i =>
      i.transaction_id === 'TXN-AM001' &&
      i.issue_type === 'Amount Mismatch'
    );

    return {
      name: 'Amount Mismatch Detection',
      passed: found,
      input: 'Platform: ₹199.99, Bank: ₹189.99 for TXN-AM001',
      expected: 'Amount Mismatch issue flagged with ₹10.00 difference',
      actual: found ? 'Amount Mismatch correctly detected' : 'NOT detected — test failed',
      description: 'Verifies that the engine detects when the same transaction has different amounts across datasets.'
    };
  }

  return { runAll };
})();
