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
    const at = readTime(r.checked_at_utc);
    if (!mint(r.address) || r.network_id !== 'solana' || !(at > 0 && at <= Date.now()))
      invalid('Choose two dated reports from Solana mainnet.');
    return {id,at,report:r,...controls(r,o,at)};
  }
  function controls(r,o,at) {
    if (!o || o.address !== r.address || o.network_id !== r.network_id ||
        o.comparison_scope !== 'solana_mint_controls' || o.assessment_version !== 'solana-mint-controls-v1' ||
        o.level !== 'observed' || o.source_status !== 'complete_for_scope' || !validId(o.receipt_id) ||
        o.source !== 'https://solana-rpc.publicnode.com' || !Array.isArray(o.reasons) ||
        o.reasons.some(x=>!x || typeof x.label!=='string') ||
        fields.some(([key]) => o[key] !== null && !mint(o[key]))) return {};
    const checked = readTime(o.checked_at_utc), block = readTime(o.source_observed_at);
    if (!(block > 0 && block <= checked && checked <= at && at - block <= 86400000)) return {};
    const keys = ['slot', 'commitment', 'freeze_authority', 'mint_authority'];
    if (Array.isArray(r.sources) && r.sources.some(s => s?.name === 'Solana mainnet RPC' &&
        keys.some(k => k in s && s[k] !== o[k]))) return {};
    return {block, o};
  }
  function renderMarket(market) {
    const {a,b,share,total,single} = market;
    const api = window.VectoraMarketHistory;
    const target = el('market-pair');
    target.replaceChildren();
    for (const [id,m] of [['share',share],['token',total],['pool',single]]) {
      const box = node('div','','snapshot-metric');
      box.id = id + '-change';
      box.dataset.state = m.change === null ? 'unavailable' : 'compared';
      const heading = node('h3',m.label);
      heading.append(node('span',api.delta(m),'delta'));
      const grid = node('div','','reading-grid');
      [a,b].forEach((r,i) => {
        const col = node('div');
        col.append(node('small',i ? 'After' : 'Before'), node('strong',api.value(i?m.after:m.before,m.kind)));
        if (id==='pool' && r.pool) {
          const p = r.pool;
          col.append(node('small',p.source + (p.source.toLowerCase()===p.venue ? '' : ' · ' + p.venue) + (p.rounded ? ' · rounded USD' : '')));
          const address = node('a',p.id,'pool-address');
          address.href='https://solscan.io/account/'+p.id;
          col.append(address,node('small',(p.rounded?'Report ':'Retrieved ')+utc(p.time)));
        } else if (id!=='pool' && r.token) {
          col.append(node('small','Jupiter · '+utc(r.token.updated)));
        }
        grid.append(col);
      });
      box.append(heading,grid);
      if (m.reason) box.append(node('p',m.reason,'fine limitation'));
      if (id==='pool' && b.pool?.venue==='raydium' && window.VectoraPoolHistory) {
        const button = node('button','Load this pool’s daily history →','quiet-link');
        button.type='button';
        button.addEventListener('click', () => window.VectoraPoolHistory.open(b.address,b.pool.id));
        box.append(button);
      }
      target.append(box);
    }
  }
  function paint(rows,market,check) {
    const [a,b] = rows;
    const comparable = check.eligible;
    const count = comparable ? fields.filter(([k]) => a.o[k] !== b.o[k]).length : 0;
    el('result-label').textContent = 'Solana · Saved reports';
    el('comparison-title').textContent = market.available ? 'What changed between checks' : ['Both authorities were unchanged', 'One authority changed', 'Both authorities changed'][count];
    el('result-mint').textContent = 'Mint · ' + a.report.address;
    el('report-pair').replaceChildren(...rows.map(({id,at,block,o},i) => {
      const box = node('div', '', 'observation');
      const time = node('time', utc(at));
      time.dateTime = iso(at);
      const anchor = node('a', i ? 'Open later report →' : 'Open earlier report →');
      anchor.href = './report.html?receipt=' + id;
      box.append(time);
      if (comparable) box.append(node('div','Finalized slot ' + o.slot), node('small','Block time ' + utc(block)));
      box.append(node('br'), anchor);
      return box;
    }));
    renderMarket(market);
    if (!comparable) el('authority-pair').replaceChildren(node('h3','Mint and freeze authority'),node('p','Authority comparison unavailable. '+check.message,'fine'));
    else el('authority-pair').replaceChildren(...fields.map(([key,title]) => {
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
    pair = {rows,market,comparable};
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
      if (a.report.address !== b.report.address) invalid('These reports cover different mints. Choose two reports for the same address.');
      const market = window.VectoraMarketHistory.compare(a.report,b.report);
      if (!market) invalid('The report dates or identities could not be verified.');
      const check = a.o && b.o ? window.VectoraJourney.comparisonEligibility(a.o, b.o, b.at) :
        {eligible:false,message:'Two compatible finalized authority readings are required.'};
      if (!check.eligible && !market.available) invalid('No comparable readings. ' + check.message + ' ' + market.share.reason + ' ' + market.single.reason);
      paint(rows,market,check);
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
    const {rows, market, comparable} = pair;
    const {share,total,single} = market;
    const changes = fields.map(([key]) => !comparable ? 'Unavailable' : rows[0].o[key] === rows[1].o[key] ? 'Unchanged' : 'Changed');
    const delta = m => m.change == null ? '' : Number(m.change.toPrecision(12));
    const csv = [
      ['reading','mint','checked_utc','block_utc','finalized_slot','mint_authority','freeze_authority',
       'mint_authority_comparison','freeze_authority_comparison','report_url','rpc_source',
       'token_provider','token_updated_utc','token_retrieved_utc','top_holder_percent','top_holder_delta_pp',
       'token_liquidity_usd','token_liquidity_delta_usd','pool_provider','venue','pool_address','other_mint',
       'pool_usd','pool_delta_usd','pool_retrieved_utc','pool_precision','holder_limit','token_limit','pool_limit'],
      ...rows.map(({id,at,block,o,report},i) => {
        const {token:t,pool:p} = i ? market.b : market.a;
        return [i ? 'after' : 'before',report.address,iso(at),
          ...(comparable ? [iso(block),o.slot,o.mint_authority ?? 'None',o.freeze_authority ?? 'None'] : ['','','','']),
          ...changes,link(id),comparable ? o.source : '',t?'Jupiter':'',t?iso(t.updated):'',t?iso(t.got):'',
          t?.share,i?delta(share):'',t?.total,i?delta(total):'',p?.source,p?.venue,p?.id,p?.other,p?.amount,i?delta(single):'',
          p&&!p.rounded?iso(p.time):'',p ? p.rounded ? 'whole USD in receipt' : 'provider value' : '',
          share.reason,total.reason,single.reason];
      })
    ].map(row => row.map(v => '"' + String(v ?? '').replaceAll('"','""') + '"').join(',')).join('\r\n') + '\r\n';
    const download = node('a');
    download.href = URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8'}));
    download.download = 'vectora-' + market.a.address + '-' + rows.map(r => iso(r.at).slice(0,10)).join('-') + '.csv';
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
  el('usdc-pair').addEventListener('click', () => {
    select.value = '';
    fill(['usdc-a','usdc-b'].map(id => link(new URL(el(id).href).searchParams.get('receipt'))));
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
  window.addEventListener('hashchange', () => { if (/^#(a|b)=/.test(location.hash)) prefill(); });
})();
