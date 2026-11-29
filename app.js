(() => {
  const $ = id => document.getElementById(id);
  const fields = ['rate', 'threshold', 'multiplier', 'currency'];
  const defaults = { rate: '20', threshold: '40', multiplier: '1.5', currency: 'USD', records: [] };
  let state;
  try { state = { ...defaults, ...JSON.parse(localStorage.getItem('paycheckCheckState') || '{}') }; }
  catch { state = { ...defaults }; }
  if (!Array.isArray(state.records)) state.records = [];
  let breaks = [];
  const number = id => Math.max(0, Number($(id).value) || 0);
  const currencyCode = () => ($('currency').value || 'USD').trim().toUpperCase().slice(0, 3) || 'USD';
  function money(value) {
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: currencyCode() }).format(value); }
    catch { return `${currencyCode()} ${Number(value).toFixed(2)}`; }
  }
  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  }
  function persist() {
    fields.forEach(id => { state[id] = $(id).value; });
    try { localStorage.setItem('paycheckCheckState', JSON.stringify(state)); } catch {}
  }
  function renderBreaks() {
    $('breakList').innerHTML = breaks.length ? breaks.map((item, index) => `<div class="break-row"><label>Minutes deducted<input type="number" min="0" step="1" inputmode="numeric" value="${item.minutes}" data-break-minutes="${index}"></label><label class="worked-toggle"><input type="checkbox" ${item.disputed ? 'checked' : ''} data-break-disputed="${index}"> Break was worked / disputed</label><button class="remove-break" type="button" data-remove-break="${index}" aria-label="Remove break ${index + 1}">Remove</button></div>`).join('') : '<p class="empty">No break deductions recorded.</p>';
  }
  function calculate(hours, deductions) {
    const deductedMinutes = deductions.filter(item => !item.disputed).reduce((sum, item) => sum + item.minutes, 0);
    const paidHours = Math.max(0, hours - deductedMinutes / 60);
    const regularHours = Math.min(paidHours, number('threshold'));
    const overtimeHours = Math.max(0, paidHours - number('threshold'));
    const expected = regularHours * number('rate') + overtimeHours * number('rate') * number('multiplier');
    return { paidHours, regularHours, overtimeHours, expected };
  }
  function summaryText() {
    const lines = ['PAYCHECK CHECK — ORGANIZATION SUMMARY', `Generated: ${new Date().toLocaleString()}`, '', 'Important: Estimate and organization aid only—not legal, tax, or accounting advice. Wage, overtime, and break rules vary by jurisdiction. Verify with original records and authoritative local resources.', '', `User-configured assumptions: ${money(number('rate'))}/hour; overtime threshold ${number('threshold')} hours/week; multiplier ${number('multiplier')}x; currency ${currencyCode()}.`, 'These are user-configured illustrative assumptions, not a statement of applicable law.', ''];
    if (!state.records.length) lines.push('No shift records added yet.');
    state.records.forEach((record, index) => {
      lines.push(`${index + 1}. ${record.date || 'Date not specified'} — ${record.hours} hours entered`);
      lines.push(`   Break deductions: ${record.breaks.length ? record.breaks.map(item => `${item.minutes} min${item.disputed ? ' (worked/disputed; included)' : ' (deducted)'}`).join('; ') : 'none entered'}`);
      lines.push(`   Estimated pay: ${money(record.expected)}; pay received (user entered): ${money(record.received)}; estimated difference (expected minus received): ${money(record.difference)}.`);
      if (record.notes) lines.push(`   Note: ${record.notes}`);
    });
    lines.push('', `Estimated total difference: ${money(state.records.reduce((sum, record) => sum + record.difference, 0))}`, '', 'This summary organizes user inputs; it does not determine legal entitlement or validate source records.');
    return lines.join('\n');
  }
  function render() {
    const total = state.records.reduce((sum, record) => sum + record.difference, 0);
    $('totalEstimate').textContent = money(total);
    $('recordCount').textContent = `${state.records.length} record${state.records.length === 1 ? '' : 's'} added`;
    $('records').innerHTML = state.records.length ? state.records.map((record, index) => `<article class="record"><div class="record-head"><h4>${escapeHtml(record.date || 'Date not specified')} · ${record.hours}h entered</h4><span class="record-amount">${money(record.difference)}</span></div><p>${record.breaks.length ? record.breaks.map(item => `${item.minutes} min ${item.disputed ? 'worked/disputed' : 'deducted'}`).join(' · ') : 'No breaks entered'} · Pay received: ${money(record.received)}</p>${record.notes ? `<p>${escapeHtml(record.notes)}</p>` : ''}<div class="record-controls"><button type="button" data-delete-record="${index}">Remove record</button></div></article>`).join('') : '<p class="empty">Your added records will appear here. Data stays in this browser.</p>';
    $('summaryPreview').textContent = summaryText();
    persist();
  }
  fields.forEach(id => { $(id).value = state[id] ?? defaults[id]; $(id).addEventListener('input', render); });
  $('shiftDate').value = new Date().toISOString().slice(0, 10);
  $('addBreak').addEventListener('click', () => { breaks.push({ minutes: 30, disputed: false }); renderBreaks(); });
  $('breakList').addEventListener('input', event => {
    if (event.target.dataset.breakMinutes !== undefined) { const i = Number(event.target.dataset.breakMinutes); if (breaks[i]) breaks[i].minutes = Math.max(0, Number(event.target.value) || 0); }
    if (event.target.dataset.breakDisputed !== undefined) { const i = Number(event.target.dataset.breakDisputed); if (breaks[i]) breaks[i].disputed = event.target.checked; }
  });
  $('breakList').addEventListener('change', () => { renderBreaks(); render(); });
  $('breakList').addEventListener('click', event => { if (event.target.dataset.removeBreak !== undefined) { breaks.splice(Number(event.target.dataset.removeBreak), 1); renderBreaks(); render(); } });
  $('addShift').addEventListener('click', () => {
    const hours = number('hours');
    if (!hours) { $('formMessage').textContent = 'Enter total hours greater than zero.'; $('hours').focus(); return; }
    if ($('received').value === '' || !Number.isFinite(Number($('received').value))) { $('formMessage').textContent = 'Enter the gross pay received for this same period to calculate a comparison.'; $('received').focus(); return; }
    const deductions = breaks.map(item => ({ minutes: Math.max(0, Number(item.minutes) || 0), disputed: Boolean(item.disputed) }));
    const calc = calculate(hours, deductions);
    const received = number('received');
    state.records.unshift({ date: $('shiftDate').value, hours, breaks: deductions, paidHours: calc.paidHours, expected: calc.expected, received, difference: calc.expected - received, notes: $('notes').value.trim() });
    $('hours').value = ''; $('received').value = ''; $('notes').value = ''; breaks = []; renderBreaks();
    $('formMessage').textContent = 'Record added. Review the assumptions and keep your original records.';
    render();
  });
  $('clearRecords').addEventListener('click', () => { if (state.records.length && confirm('Clear all saved records from this browser?')) { state.records = []; render(); } });
  $('records').addEventListener('click', event => { if (event.target.dataset.deleteRecord !== undefined) { state.records.splice(Number(event.target.dataset.deleteRecord), 1); render(); } });
  $('copySummary').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(summaryText()); $('copySummary').textContent = 'Copied'; setTimeout(() => $('copySummary').textContent = 'Copy summary', 1600); }
    catch { $('formMessage').textContent = 'Copy unavailable. Select and copy the summary preview below.'; }
  });
  $('downloadSummary').addEventListener('click', () => { const url = URL.createObjectURL(new Blob([summaryText()], { type: 'text/plain;charset=utf-8' })); const link = document.createElement('a'); link.href = url; link.download = 'paycheck-check-summary.txt'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); });
  renderBreaks(); render();
})();
