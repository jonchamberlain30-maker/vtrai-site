(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const form = el('pair-form'), result = el('comparison'), select = el('saved-pair');
  const inputs = [el('receipt-a'), el('receipt-b')];
  const validId = id => typeof id === 'string' && /^[a-f0-9]{64}$/.test(id);
  const mint = id => typeof id === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(id);
  const fields = [['mint_authority', 'Mint authority'], ['freeze_authority', 'Freeze authority']];
  const link = id => 'https://getvectora.ai/report.html?receipt=' + id;
  const iso = time => new Date(time).toISOString();
  const utc = time => iso(time).slice(0,19).replace('T',' ') + ' UTC';
  const readTime = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value) ? Date.parse(value) : NaN;
  const node = (type, text, className) => {
    const n = document.createElement(type);
    if (text) n.textContent = text;
    if (className) n.className = className;
    return n;
  };
  let request, pair;
  function receipt(value) {
    const raw = value.trim();
    if (validId(raw)) return raw;
    try {
      const url = new URL(raw);
      if (url.username || url.password) return;
      if (url.origin === 'https://getvectora.ai' && url.pathname === '/report.html') {
        const ids = url.searchParams.getAll('receipt');
        if (ids.length === 1 && validId(ids[0])) return ids[0];
      }
      if (url.origin === 'https://api.getvectora.ai') return url.pathname.match(/^\/receipts\/([a-f0-9]{64})$/)?.[1];
    } catch { /* Invalid links must never become network targets. */ }
  }
  function invalid(message) { throw new Error(message); }
  async function load(id, signal) {
    let data;
    try {
      const res = await fetch('https://api.getvectora.ai/receipts/' + id, {
        signal, credentials:'omit', redirect:'error', referrerPolicy:'no-referrer'
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error();
      data = await res.json();
    } catch { invalid('Couldn’t load both reports. Check your connection and try again.'); }
    const r = data?.report, o = r?.control_observation;
    if (data?.ok !== true || data.immutable !== true || r?.receipt_id !== id)
      invalid('A receipt didn’t match the requested report. Check both links.');
    if (!mint(r.address) || r.network_id !== 'solana' || !o || o.address !== r.address || o.network_id !== r.network_id ||
        o.comparison_scope !== 'solana_mint_controls' || o.assessment_version !== 'solana-mint-controls-v1' ||
        o.level !== 'observed' || o.source_status !== 'complete_for_scope' || !validId(o.receipt_id) ||
        o.source !== 'https://solana-rpc.publicnode.com' || !Array.isArray(o.reasons) ||
        fields.some(([key]) => o[key] !== null && !mint(o[key])))
      invalid('Both reports need a complete Solana mainnet mint reading. Choose another receipt for the same classic SPL mint.');
    const at = readTime(r.checked_at_utc), checked = readTime(o.checked_at_utc), block = readTime(o.source_observed_at);
    if (!(block > 0 && block <= checked && checked <= at && at <= Date.now() && at - block <= 86400000))
      invalid('A report has missing, stale or inconsistent timestamps. Choose two dated reports.');
    const keys = ['slot', 'commitment', 'freeze_authority', 'mint_authority'];
    if (Array.isArray(r.sources) && r.sources.some(s => s?.name === 'Solana mainnet RPC' &&
        keys.some(k => k in s && s[k] !== o[k]))) invalid('The saved source and report disagree. Choose another report.');
    return { id, at, block, o };
  }
  function paint(rows) {
    const [a,b] = rows;
    const count = fields.filter(([k]) => a.o[k] !== b.o[k]).length;
    el('result-label').textContent = 'Solana · Saved reports';
    el('comparison-title').textContent = ['Both authorities were unchanged', 'One authority changed', 'Both authorities changed'][count];
    el('result-mint').textContent = 'Mint · ' + a.o.address;
    el('report-pair').replaceChildren(...rows.map(({id,at,block,o},i) => {
      const box = node('div', '', 'observation');
      const time = node('time', utc(at));
      time.dateTime = iso(at);
      const anchor = node('a', i ? 'Open later report →' : 'Open earlier report →');
      anchor.href = './report.html?receipt=' + id;
      box.append(time, node('div','Finalized slot ' + o.slot), node('small','Block time ' + utc(block)), node('br'), anchor);
      return box;
    }));
    el('authority-pair').replaceChildren(...fields.map(([key,title]) => {
      const field = node('div','','field'), grid = node('div','','reading-grid');
      const heading = node('h3',title);
      const changed = a.o[key] !== b.o[key];
      heading.append(node('span',changed ? 'Changed' : 'Unchanged',changed ? 'different' : ''));
      rows.forEach(({o}, i) => {
        const cell = node('div');
        cell.append(node('small',i ? 'After' : 'Before'),node('div',o[key] ?? 'None','value'));
        grid.append(cell);
      });
      field.append(heading,grid);
      return field;
    }));
    pair = rows;
    result.hidden = false;
    el('comparison-title').focus({preventScroll:true});
    result.scrollIntoView({block:'start'});
  }
  function resetResult() {
    request?.abort();
    request = pair = null;
    result.hidden = true;
    el('compare-reports').disabled = false;
    el('compare-state').textContent = el('compare-error').textContent = '';
  }
  form.addEventListener('reset', () => {
    resetResult();
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  });
  inputs.forEach(input => input.addEventListener('input', () => { resetResult(); select.value = ''; }));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    resetResult();
    const ids = inputs.map(input => receipt(input.value));
    if (!ids.every(validId)) {
      el('compare-error').textContent = 'Enter two Vectora report links or 64-character receipt IDs.';
      inputs[ids.findIndex(id => !validId(id))].focus();
      return;
    }
    if (ids[0] === ids[1]) {
      el('compare-error').textContent = 'That’s the same report twice. Use two different checks for one mint.';
      return;
    }
    const active = request = new AbortController();
    const timer = setTimeout(() => active.abort(), 15000);
    el('compare-reports').disabled = true;
    el('compare-state').textContent = 'Loading the two saved reports…';
    try {
      const rows = await Promise.all(ids.map(id => load(id, active.signal)));
      if (request !== active) return;
      if (!rows.every(Boolean)) invalid('A saved report wasn’t found. Check both receipt IDs.');
      rows.sort((a,b) => a.at - b.at);
      const [a,b] = rows;
      if (a.at === b.at) invalid('The two report times match. Choose checks from different times.');
      if (!window.VectoraJourney?.comparisonEligibility) invalid('Comparison is unavailable. Reload the page to try again.');
      // Archived pairs are evaluated at the second capture. Live Watchlist freshness stays unchanged.
      const check = window.VectoraJourney.comparisonEligibility(a.o, b.o, b.at);
      if (!check.eligible) invalid(check.message);
      paint(rows);
    } catch (err) {
      if (request === active) el('compare-error').textContent = active.signal.aborted ? 'The reports took too long to load. Try again.' : err.message;
    } finally {
      clearTimeout(timer);
      active.abort();
      if (request === active) {
        request = null;
        el('compare-reports').disabled = false;
        el('compare-state').textContent = '';
      }
    }
  });
  el('export-csv').addEventListener('click', () => {
    if (!pair || result.hidden) return;
    const changes = fields.map(([key]) => pair[0].o[key] === pair[1].o[key] ? 'Unchanged' : 'Changed');
    const csv = [
      ['reading','mint','checked_utc','block_utc','finalized_slot','mint_authority','freeze_authority','mint_authority_comparison','freeze_authority_comparison','report_url','rpc_source'],
      ...pair.map(({id,at,block,o},i) => [i ? 'after' : 'before', o.address, iso(at), iso(block), o.slot,
        o.mint_authority ?? 'None',o.freeze_authority ?? 'None',...changes,link(id),o.source])
    ].map(row => row.map(v => '"' + String(v).replaceAll('"','""') + '"').join(',')).join('\r\n') + '\r\n';
    const download = node('a');
    download.href = URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8'}));
    download.download = 'vectora-' + pair[0].o.address + '-' + pair.map(r => r.o.slot).join('-') + '.csv';
    download.click();
    setTimeout(() => URL.revokeObjectURL(download.href), 30000);
  });
  function fill(values) {
    resetResult();
    inputs.forEach((input,i) => input.value = values[i] || '');
  }
  el('example-pair').addEventListener('click', () => {
    select.value = '';
    fill(['early-example','late-example'].map(id => link(new URL(el(id).href).searchParams.get('receipt'))));
    form.requestSubmit();
    if (matchMedia('(max-width:925px)').matches) el('compare-state').scrollIntoView({block:'center'});
  });
  select.addEventListener('change', () => fill(select.value.split(',')));
  function populate() {
    let saved;
    try { saved = JSON.parse(localStorage.getItem('vectora_watchlist_v1')); } catch { return; }
    if (!Array.isArray(saved)) return;
    for (const item of saved) {
      if (!item || !mint(item.address)) continue;
      const history = Array.isArray(item.report_history) ? item.report_history.slice(-12) : [];
      const unique = new Map();
      for (const r of [...history,item.previous_report,item.last_report]) {
        if (r?.network_id === 'solana' && r.address === item.address && validId(r.receipt_id) && readTime(r.checked_at_utc) > 0)
          unique.set(r.receipt_id, readTime(r.checked_at_utc));
      }
      const dates = [...unique].sort((a,b) => b[1]-a[1]);
      const group = node('optgroup');
      group.label = item.address;
      dates.forEach(([b,end],i) => dates.slice(i+1).forEach(([a,start]) => {
        if (start === end) return;
        const label = item.address.slice(0,5) + '…' + item.address.slice(-4) + ' · ' + utc(start).slice(0,19) + ' → ' + utc(end);
        group.append(new Option(label, a + ',' + b));
      }));
      if (group.children.length) select.append(group);
    }
    el('local-pair').hidden = select.options.length <= 1;
  }
  function prefill() {
    const hash = new URLSearchParams(location.hash.slice(1));
    select.value = '';
    fill(['a','b'].map(key => validId(hash.get(key)) ? hash.get(key) : ''));
  }
  populate();
  prefill();
  window.addEventListener('hashchange',prefill);
})();
