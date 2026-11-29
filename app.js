(() => {
  const $ = (id) => document.getElementById(id);
  const fields = ['rate', 'threshold', 'multiplier', 'currency'];
  const defaults = { rate: '20', threshold: '40', multiplier: '1.5', currency: 'USD', records: [] };
  let state;
  try { state = { ...defaults, ...JSON.parse(localStorage.getItem('paycheckCheckState') || '{}') }; }
  catch { state = { ...defaults }; }
  if (!Array.isArray(state.records)) state.records = [];
  let breaks = [];

  function persist() {
    fields.forEach(id => { state[id] = $(id).value; });
    try { localStorage.setItem('paycheckCheckState', JSON.stringify(state)); } catch {}
  }
  function num(id) { return Math.max(0, Number($(id).value) || 0); }
  function money(value) {
    const currency = ($(('currency')).value || 'USD').trim().toUpperCase().slice(0, 3) || 'USD';
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value); }
    catch { return `${currency} ${value.toFixed(2)}`; }
  }
  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  }
  function renderBreaks() {
    const list = $('breakList');
    if (!breaks.length) {
      list.innerHTML = '<p class="empty">No break deductions recorded.</p>';
      return;
    }
    list.innerHTML = breaks.map((item, index) => `<div class="break-row">
      <label>Minutes deducted<input type="number" min="0" step="1" inputmode="numeric" value="${item.minutes}" data-break-minutes="${index}"></label>
      <label class="worked-toggle"><input type="checkbox" ${item.disputed ? 'checked' : ''} data-break-disputed="${index}"> Break was worked / disputed</label>
      <button class="remove-break" type="button" data-remove-break="${index}" aria-label="Remove break ${index + 1}">Remove</button>
    </div>`).join('');
  }
  function estimate(hours, deductions) {
    const rate = num('rate');
    const threshold = num('threshold');
    const multiplier = num('multiplier');
    const paidHours = Math.max(0, hours - deductions.filter(item => !item.disputed).reduce((sum, item) => sum + item.minutes / 60, 0));
    const regular = Math.min(paidHours, threshold);
    const overtime = Math.max(0, paidHours - threshold);
    const expected = regular * rate + overtime * rate * multiplier;
    return { paidHours, expected, difference: expected };
  }
  function summaryText() {
    const currency = ($('currency').value || 'USD').toUpperCase();
    const lines = [
      'PAYCHECK CHECK — ORGANIZATION SUMMARY',
      `Generated: ${new Date().toLocaleString()}`,
      '',
      'Important: Illustrative estimate and organization aid only—not legal, tax, or accounting advice. Wage, overtime, and break rules vary by jurisdiction. Check original records and seek qualified guidance.',
      '',
      `User-configured assumptions: rate ${money(num('rate'))}/hour; overtime threshold ${num('threshold')} hours/week; multiplier ${num('multiplier')}x; currency ${currency}.`,
      'These assumptions are user-configured examples, not a statement of applicable law.',
      ''
    ];
    if (!state.records.length) lines.push('No shift records added yet.');
    state.records.forEach((record, index) => {
      lines.push(`${index + 1}. ${record.date || 'Date not specified'} — ${record.hours} hours entered`);
      lines.push(`   Break deductions: ${record.breaks.length ? record.breaks.map(item => `${item.minutes} min${item.disputed ? ' (worked/disputed; included in hours)' : ' (deducted)'}`).join('; ') : 'none entered'}`);
      lines.push(`   Illustrative expected amount: ${money(record.expected)}; pay received (user entered): ${money(record.received)}; estimated difference: ${money(record.difference)}.`);
      if (record.notes) lines.push(`   Note: ${record.notes}`);
    });
    lines.push('', `Estimated total difference: ${money(state.records.reduce((sum, record) => sum + record.difference, 0))}`);
    lines.push('', 'This summary organizes user inputs; it does not determine legal entitlement or validate the accuracy of source records.');
    return lines.join('\n');
  }
  function render() {
    const total = state.records.reduce((sum, record) => sum + record.difference, 0);
    $('totalEstimate').textContent = money(total);
    $('recordCount').textContent = `${state.records.length} record${state.records.length === 1 ? '' : 's'} added`;
    $('records').innerHTML = state.records.length ? state.records.map((record, index) => `<article class="record"><div class="record-head"><h4>${escapeHtml(record.date || 'Date not specified')} · ${record.hours}h entered</h4><span class="record-amount">${money(record.difference)}</span></div><p>${record.breaks.length ? record.breaks.map(item => `${item.minutes} min ${item.disputed ? 'worked/disputed' : 'deducted'}`).join(' · ') : 'No breaks entered'}${record.received > 0 ? ` · Pay received: ${money(record.received)}` : ''}</p>${record.notes ? `<p>${escapeHtml(record.notes)}</p>` : ''}<div class="record-controls"><button type="button" data-delete-record="${index}">Remove record</button></div></article>`).join('') : '<p class="empty">Your added records will appear here. Data stays in this browser.</p>';
    $('summaryPreview').textContent = summaryText();
    persist();
  }
  fields.forEach(id => {
    $(id).value = state[id] ?? defaults[id];
    $(id).addEventListener('input', render);
  });
  $('shiftDate').value = new Date().toISOString().slice(0, 10);
  $('addBreak').addEventListener('click', () => { breaks.push({ minutes: 30, disputed: false }); renderBreaks(); });
  $('breakList').addEventListener('input', event => {
    const index = Number(event.target.dataset.breakMinutes);
    if (Number.isInteger(index) && breaks[index]) breaks[index].minutes = Math.max(0, Number(event.target.value) || 0);
    const disputedIndex = Number(event.target.dataset.breakDisputed);
    if (event.target.dataset.breakDisputed !== undefined && breaks[disputedIndex]) breaks[disputedIndex].disputed = event.target.checked;
  });
  $('breakList').addEventListener('change', () => { renderBreaks(); render(); });
  $('breakList').addEventListener('click', event => {
    const index = Number(event.target.dataset.removeBreak);
    if (Number.isInteger(index)) { breaks.splice(index, 1); renderBreaks(); render(); }
  });
  $('addShift').addEventListener('click', () => {
    const hours = Math.max(0, Number($('hours').value) || 0);
    if (!hours) { $('formMessage').textContent = 'Enter total hours greater than zero to add a record.'; $('hours').focus(); return; }
    const deductions = breaks.map(item => ({ minutes: Math.max(0, Number(item.minutes) || 0), disputed: Boolean(item.disputed) }));
    const calc = estimate(hours, deductions);
    const received = Math.max(0, Number($('received')?.value) || 0);
    // Without a pay-received entry, estimated difference is zero rather than implying nonpayment.
    const paidInput = $('received');
    const actualReceived = paidInput ? received : calc.expected;
    const record = {
      date: $('shiftDate').value,
      hours,
      breaks: deductions,
      paidHours: calc.paidHours,
      expected: calc.expected,
      received: actualReceived,
      difference: Math.max(0, calc.expected - actualReceived),
      notes: $('notes').value.trim()
    };
    // User explicitly supplies pay received for comparison; ask for it before saving.
    if (!paidInput) {
      $('formMessage').textContent = 'Add a pay-received amount field to compare expected and received pay. This estimate will not infer missing payment.';
      return;
    }
    state.records.unshift(record);
    $('hours').value = '';
    $('notes').value = '';
    breaks = [];
    renderBreaks();
    $('formMessage').textContent = 'Record added. Review the assumptions and keep your original records.';
    render();
  });
  $('clearRecords').addEventListener('click', () => {
    if (state.records.length && confirm('Clear all saved records from this browser?')) { state.records = []; render(); }
  });
  $('records').addEventListener('click', event => {
    const index = Number(event.target.dataset.deleteRecord);
    if (Number.isInteger(index)) { state.records.splice(index, 1); render(); }
  });
  $('copySummary').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(summaryText()); $('copySummary').textContent = 'Copied'; setTimeout(() => $('copySummary').textContent = 'Copy summary', 1600); }
    catch { $('formMessage').textContent = 'Copy was unavailable. Select and copy the summary preview below.'; }
  });
  $('downloadSummary').addEventListener('click', () => {
    const blob = new Blob([summaryText()], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'paycheck-check-summary.txt';
    link.click();
    URL.revokeObjectURL(link.href);
  });
  renderBreaks();
  render();
})();
