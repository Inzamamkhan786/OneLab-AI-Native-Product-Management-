/* ============================================================
   ReconX — Synthetic Data Generator
   Generates Platform Transactions + Bank Settlements
   with embedded reconciliation gap types
   ============================================================ */

const DataGenerator = (() => {
  // ---- Helpers ----
  const userIds = ['USR-1001', 'USR-1002', 'USR-1003', 'USR-1004', 'USR-1005',
                   'USR-1006', 'USR-1007', 'USR-1008', 'USR-1009', 'USR-1010'];

  function randomAmount(min = 15, max = 4500) {
    return parseFloat((Math.random() * (max - min) + min).toFixed(2));
  }

  function randomUser() {
    return userIds[Math.floor(Math.random() * userIds.length)];
  }

  function dateStr(year, month, day) {
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  function randomDay(min = 1, max = 28) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function addDays(dateString, days) {
    const d = new Date(dateString);
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  }

  // ---- Generate ----
  function generate() {
    const platform = [];
    const bank = [];
    let txCounter = 1;

    const year = 2026;
    const month1 = 3; // March
    const month2 = 4; // April

    // ------------------------------------------
    // 1. Normal matched transactions (20 rows)
    // ------------------------------------------
    for (let i = 0; i < 20; i++) {
      const id = `TXN-${String(1000 + txCounter++).padStart(5, '0')}`;
      const user = randomUser();
      const amount = randomAmount();
      const month = i < 10 ? month1 : month2;
      const txDate = dateStr(year, month, randomDay());
      const settleDate = addDays(txDate, Math.floor(Math.random() * 3) + 1);

      platform.push({
        transaction_id: id,
        user_id: user,
        amount: amount,
        transaction_date: txDate,
        settlement_date: settleDate,
        status: 'success',
        type: 'payment'
      });

      bank.push({
        transaction_id: id,
        user_id: user,
        amount: amount,
        transaction_date: txDate,
        settlement_date: settleDate,
        status: 'settled',
        type: 'payment'
      });
    }

    // ------------------------------------------
    // 2. Delayed Settlement — Month Mismatch (3 rows)
    //    Platform shows March, Bank settles in April
    // ------------------------------------------
    for (let i = 0; i < 3; i++) {
      const id = `TXN-${String(1000 + txCounter++).padStart(5, '0')}`;
      const user = randomUser();
      const amount = randomAmount(200, 3000);
      const txDate = dateStr(year, month1, randomDay(25, 28)); // Late March
      const platformSettle = addDays(txDate, 2);
      const bankSettle = dateStr(year, month2, randomDay(1, 5)); // Early April

      platform.push({
        transaction_id: id,
        user_id: user,
        amount: amount,
        transaction_date: txDate,
        settlement_date: platformSettle,
        status: 'success',
        type: 'payment'
      });

      bank.push({
        transaction_id: id,
        user_id: user,
        amount: amount,
        transaction_date: txDate,
        settlement_date: bankSettle, // Different month!
        status: 'settled',
        type: 'payment'
      });
    }

    // ------------------------------------------
    // 3. Rounding Difference (3 rows)
    //    Individual amounts match but with float precision issues
    //    that cause aggregation totals to differ
    // ------------------------------------------
    const roundingAmounts = [
      { platform: 33.33, bank: 33.33 },
      { platform: 33.33, bank: 33.33 },
      { platform: 33.34, bank: 33.33 }  // 1 cent diff at row level
    ];
    // Additionally, we add amounts that cause float precision issues
    // 0.1 + 0.2 !== 0.3 in IEEE 754
    const floatTrickAmounts = [
      { platform: 1999.10, bank: 1999.10 },
      { platform: 0.20,    bank: 0.20 }
      // Sum: platform might compute 1999.30 but floating point may show 1999.3000000000002
    ];

    for (const pair of [...roundingAmounts, ...floatTrickAmounts]) {
      const id = `TXN-${String(1000 + txCounter++).padStart(5, '0')}`;
      const user = randomUser();
      const txDate = dateStr(year, month1, randomDay());
      const settleDate = addDays(txDate, 2);

      platform.push({
        transaction_id: id,
        user_id: user,
        amount: pair.platform,
        transaction_date: txDate,
        settlement_date: settleDate,
        status: 'success',
        type: 'payment'
      });

      bank.push({
        transaction_id: id,
        user_id: user,
        amount: pair.bank,
        transaction_date: txDate,
        settlement_date: settleDate,
        status: 'settled',
        type: 'payment'
      });
    }

    // ------------------------------------------
    // 4. Duplicate Entry (2 cases)
    //    Same transaction_id appears twice in bank but once in platform
    // ------------------------------------------
    for (let i = 0; i < 2; i++) {
      const id = `TXN-${String(1000 + txCounter++).padStart(5, '0')}`;
      const user = randomUser();
      const amount = randomAmount(500, 2500);
      const txDate = dateStr(year, month2, randomDay());
      const settleDate = addDays(txDate, 1);

      platform.push({
        transaction_id: id,
        user_id: user,
        amount: amount,
        transaction_date: txDate,
        settlement_date: settleDate,
        status: 'success',
        type: 'payment'
      });

      // Bank has it TWICE
      bank.push({
        transaction_id: id,
        user_id: user,
        amount: amount,
        transaction_date: txDate,
        settlement_date: settleDate,
        status: 'settled',
        type: 'payment'
      });
      bank.push({
        transaction_id: id,
        user_id: user,
        amount: amount,
        transaction_date: txDate,
        settlement_date: settleDate,
        status: 'settled',
        type: 'payment'
      });
    }

    // ------------------------------------------
    // 5. Refund Without Original (2 orphan refunds)
    //    Refund exists in platform but original never existed
    // ------------------------------------------
    for (let i = 0; i < 2; i++) {
      const fakeOriginalId = `TXN-${String(9990 + i).padStart(5, '0')}`;
      const refundId = `REF-${fakeOriginalId.slice(4)}`; // REF-09990, REF-09991
      const user = randomUser();
      const amount = randomAmount(100, 800);
      const txDate = dateStr(year, month2, randomDay());

      platform.push({
        transaction_id: refundId,
        user_id: user,
        amount: -amount,
        transaction_date: txDate,
        settlement_date: null,
        status: 'refund',
        type: 'refund'
      });
      // NOT adding to bank — orphan refund
    }

    // ------------------------------------------
    // 6. Missing in Bank (2 rows — platform has, bank doesn't)
    // ------------------------------------------
    for (let i = 0; i < 2; i++) {
      const id = `TXN-${String(1000 + txCounter++).padStart(5, '0')}`;
      const user = randomUser();
      const amount = randomAmount(100, 1500);
      const txDate = dateStr(year, month2, randomDay());

      platform.push({
        transaction_id: id,
        user_id: user,
        amount: amount,
        transaction_date: txDate,
        settlement_date: null,
        status: 'pending',
        type: 'payment'
      });
      // Not in bank
    }

    // ------------------------------------------
    // 7. Missing in Platform (2 rows — bank has, platform doesn't)
    // ------------------------------------------
    for (let i = 0; i < 2; i++) {
      const id = `TXN-${String(1000 + txCounter++).padStart(5, '0')}`;
      const user = randomUser();
      const amount = randomAmount(50, 900);
      const txDate = dateStr(year, month1, randomDay());
      const settleDate = addDays(txDate, 2);

      bank.push({
        transaction_id: id,
        user_id: user,
        amount: amount,
        transaction_date: txDate,
        settlement_date: settleDate,
        status: 'settled',
        type: 'payment'
      });
      // Not in platform
    }

    // ------------------------------------------
    // 8. A legitimate refund with original present (control case)
    // ------------------------------------------
    {
      const origId = `TXN-${String(1000 + txCounter++).padStart(5, '0')}`;
      const refundId = `REF-${origId.slice(4)}`;
      const user = randomUser();
      const amount = randomAmount(200, 1000);
      const txDate = dateStr(year, month1, randomDay());
      const settleDate = addDays(txDate, 1);
      const refundDate = addDays(txDate, 5);

      // Original in both
      platform.push({
        transaction_id: origId, user_id: user, amount: amount,
        transaction_date: txDate, settlement_date: settleDate,
        status: 'success', type: 'payment'
      });
      bank.push({
        transaction_id: origId, user_id: user, amount: amount,
        transaction_date: txDate, settlement_date: settleDate,
        status: 'settled', type: 'payment'
      });

      // Refund in both
      platform.push({
        transaction_id: refundId, user_id: user, amount: -amount,
        transaction_date: refundDate, settlement_date: null,
        status: 'refund', type: 'refund'
      });
      bank.push({
        transaction_id: refundId, user_id: user, amount: -amount,
        transaction_date: refundDate, settlement_date: addDays(refundDate, 2),
        status: 'settled', type: 'refund'
      });
    }

    return { platform, bank };
  }

  return { generate };
})();
