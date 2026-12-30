(() => {
  'use strict';
  const root = document.getElementById('pool-history-app');
  if (!root) return;
  const api = 'https://api-v3.raydium.io/pools/';
  const sol = 'So11111111111111111111111111111111111111112';
  const usdc = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
  const example = '3ucNos4NbumPLZNWztqGHNFFgkHeRMBQAVemeeomsUxv';
  const day = 86400;
  const $ = id => root.querySelector('#pool-' + id);
  const money = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:0,maximumFractionDigits:2});
  const compact = new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1});
  const short = new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
  const date = point => new Date(point.time*1000).toISOString().slice(0,10);
  const usd = n => n !== 0 && Math.abs(n) < 0.01 ? '<$0.01' : money.format(Math.abs(n));
  const address = value => typeof value === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);
  const style = document.createElement('style');
  style.textContent = `
    #pool-history-app {margin-top:20px;overflow-wrap:anywhere;scroll-margin-top:22px}
    #pool-history-app .ph-row {display:flex;flex-wrap:wrap;align-items:center;gap:12px}
    #pool-history-app #pool-mint {flex:1 1 330px;min-width:0}
    #pool-history-app #pool-submit,#pool-history-app #pool-example {min-height:50px}
    #pool-history-app #pool-example {color:var(--cyan);background:#112538;border-color:#2d5367}
    #pool-history-app label {display:block;margin-bottom:8px;font-size:14px}
    #pool-history-app .ph-note {font-size:14px;margin:12px 0}
    #pool-status {color:#bed4ef}
    #pool-error {color:var(--warn)}
    #pool-result {border:1px solid #2a435c;border-radius:18px;padding:clamp(14px,2.5vw,30px);margin-top:20px;background:linear-gradient(138deg,#101e31,#0b101d 65%);font-variant-numeric:tabular-nums}
    #pool-history-app #pool-name {font-size:21px;letter-spacing:-.035em}
    #pool-history-app .ph-stats {display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px;margin:22px 0}
    #pool-history-app .ph-stats>div {min-width:0}
    #pool-history-app .ph-stats label,#pool-history-app .ph-stats small {color:var(--muted);font-size:14px}
    #pool-history-app .ph-stats strong {display:block;font-size:clamp(19px,2.3vw,30px);line-height:1.15;letter-spacing:-.04em;font-weight:550}
    #pool-history-app .ph-stats select {display:block;max-width:100%;padding:8px 10px;margin-top:10px;font-size:15px}
    #pool-history-app #pool-start {color:var(--vio)}
    #pool-history-app #pool-end {color:var(--cyan)}
    #pool-history-app #pool-shift {margin-bottom:8px;display:block}
    #pool-chart svg {display:block;width:100%;font:12px "Space Grotesk",system-ui,sans-serif}
    #pool-history-app details {padding-bottom:0}
    #pool-history-app .ph-ids {display:grid;grid-template-columns:max-content minmax(0,1fr);gap:6px 14px;margin:14px 0 0;font-size:14px}
    #pool-history-app .ph-ids dt {color:var(--muted)}
    #pool-history-app .ph-ids dd {margin:0;font:13px/1.55 ui-monospace,monospace}
    #pool-history-app table {border-collapse:collapse;width:100%;margin:16px 0}
    #pool-history-app :is(th,td) {text-align:left;padding:6px;border-bottom:1px solid var(--line)}
    #pool-history-app :is(th,td):last-child {text-align:right}
    @media(max-width:680px){
      #pool-history-app .ph-stats {grid-template-columns:1fr 1fr;gap:14px 10px}
      #pool-history-app .ph-stats>div:last-child {grid-column:1/-1}
      #pool-history-app .ph-stats select {width:100%;padding:8px 2px;font-size:14px}
      #pool-history-app .ph-stats strong {font-size:clamp(16px,4.7vw,23px)}
      #pool-history-app .ph-ids {display:block}
      #pool-history-app dt {margin-top:10px}
      #pool-history-app #pool-example,#pool-history-app #pool-submit {flex:1 1 185px}
    }
    @media(max-width:370px){#pool-history-app .ph-stats {grid-template-columns:1fr}}
  `;
  document.head.append(style);
  // Only static markup is parsed. All provider values are assigned as text.
  root.innerHTML = `
    <form id="pool-form" autocomplete="off" novalidate>
      <label for="pool-mint">Solana mint address</label>
      <div class="ph-row">
        <input id="pool-mint" type="text" placeholder="Paste the full mint address" spellcheck="false" autocapitalize="none" maxlength="64" required>
        <button id="pool-submit" type="submit" class="btn gold">Find a pool</button>
        <button id="pool-example" type="button" class="btn">Load SOL / USDC history</button>
      </div>
      <p class="ph-note">A mint search selects the matching Raydium pool with the highest reported 24-hour volume among the results returned. The example uses one fixed wrapped SOL / USDC pool.</p>
    </form>
    <div id="pool-status" role="status"></div><div id="pool-error" role="alert"></div>
    <div id="pool-result" hidden>
      <h3 id="pool-name" tabindex="-1"></h3>
      <p id="pool-method" class="ph-note"></p>
      <dl class="ph-ids">
        <dt>Pool</dt><dd><a id="pool-address"></a></dd>
        <dt>Mint</dt><dd id="pool-token"></dd>
        <dt>Paired mint</dt><dd id="pool-paired"></dd>
      </dl>
      <div class="ph-stats">
        <div><label for="pool-from">Earlier date · UTC</label><strong id="pool-start"></strong><select id="pool-from"></select></div>
        <div><label for="pool-to">Later date · UTC</label><strong id="pool-end"></strong><select id="pool-to"></select></div>
        <div aria-live="polite" aria-atomic="true"><small id="pool-shift"></small><strong id="pool-delta"></strong><span id="pool-percent"></span></div>
      </div>
      <div id="pool-chart"></div>
      <p class="ph-note" id="pool-description"></p>
      <p class="ph-note">Raydium reports the pool’s daily total value locked (TVL) in USD. A price move alone can change that value. It doesn’t tell you what a sell would return.</p>
      <div class="ph-row"><button class="btn" type="button" id="pool-csv">Download daily CSV</button><a id="pool-source">Raydium data ↗</a></div>
      <details><summary>All reported dates and values</summary>
        <table><thead><tr><th scope="col">Date (UTC)</th><th scope="col">Pool TVL (USD)</th></tr></thead><tbody id="pool-table"></tbody></table>
      </details>
    </div>`;

  const failed = message => { throw new Error(message); };
  async function read(url, signal) {
    let response, payload;
    try {
      response = await fetch(url,{method:'GET',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal});
      if (response.ok) payload = await response.json();
    } catch { failed('Couldn’t read Raydium. Check the connection and try again later.'); }
    if (response.status === 429) failed('Raydium is limiting requests. Please try again later.');
    if (payload?.success !== true || !payload.data) failed('Raydium did not return usable data for this request.');
    return payload.data;
  }
  function validPool(pool, mint) {
    const a = pool?.mintA, b = pool?.mintB;
    return address(pool?.id) && address(a?.address) && address(b?.address) && a.address !== b.address &&
      a.chainId === 101 && b.chainId === 101 && (a.address === mint || b.address === mint);
  }
  async function find(mint, id, signal) {
    if (id) {
      const data = await read(api + 'info/ids?ids=' + id, signal);
      if (Array.isArray(data) && data.length === 1 && validPool(data[0],mint) && data[0].id === id) return data[0];
      failed('This pool could not be matched to the specified mainnet mint.');
    }
    const query = new URLSearchParams({mint1:mint,poolType:'all',poolSortField:'volume24h',sortType:'desc',pageSize:'10',page:'1'});
    const data = await read(api + 'info/mint?' + query,signal);
    const matches = Array.isArray(data.data) && data.data.filter(p => validPool(p,mint) &&
      Number.isFinite(p.tvl) && p.tvl > 0 && Number.isFinite(p.day?.volume) && p.day.volume > 0);
    if (!matches?.length) failed('No matching Raydium pool with reported liquidity and trading volume was found. Other pools may exist.');
    return matches.sort((a,b) => b.day.volume - a.day.volume)[0];
  }
  function validate(data) {
    const rows = data.line;
    if (!Array.isArray(rows) || rows.length < 2) failed('Raydium returned fewer than two daily readings for this pool.');
    const now = Date.now()/1000;
    if (rows.length > 30 || data.count !== rows.length ||
        rows.some(p => !Number.isSafeInteger(p?.time) || p.time < 1577836800 || p.time > now || p.time % day !== 0 ||
          !Number.isFinite(p.liquidity) || p.liquidity < 0 || p.liquidity > Number.MAX_SAFE_INTEGER))
      failed('These daily readings could not be verified. No change was calculated.');
    rows.sort((a,b) => a.time - b.time);
    if (new Set(rows.map(p => p.time)).size !== rows.length || rows.at(-1).time - rows[0].time >= 30 * day)
      failed('Raydium returned repeated dates or an inconsistent time range.');
    return rows;
  }

  let request, current;
  function clear() {
    request?.abort();
    current = request = null;
    $('result').hidden = true;
    $('error').textContent = $('status').textContent = '';
    $('submit').disabled = $('example').disabled = false;
  }
  const symbol = mint => mint === sol ? 'Wrapped SOL' : mint === usdc ? 'USDC' : mint.slice(0,5) + '…' + mint.slice(-4);
  function show() {
    const {rows,pool,mint,fixed,source,retrieved} = current;
    const other = pool.mintA.address === mint ? pool.mintB.address : pool.mintA.address;
    $('name').textContent = symbol(mint) + ' / ' + symbol(other) + ' · Raydium';
    $('method').textContent = fixed ? 'Exact pool selected by address.' : 'Selected by reported trading volume. The pool selected on another day may differ.';
    $('address').textContent = pool.id;
    $('address').href = 'https://solscan.io/account/' + pool.id;
    $('token').textContent = mint;
    $('paired').textContent = other;
    $('source').href = source;
    $('from').replaceChildren();
    $('to').replaceChildren();
    $('table').replaceChildren();
    for (const point of rows) {
      for (const id of ['from','to']) $(id).add(new Option(date(point), date(point)));
      const tr = document.createElement('tr');
      tr.insertCell().textContent = date(point);
      tr.insertCell().textContent = usd(point.liquidity);
      $('table').append(tr);
    }
    const last = rows.at(-1);
    $('from').value = date(rows.find(p => p.time === last.time - 7*day) || rows[0]);
    $('to').value = date(last);
    const gaps = (last.time - rows[0].time) / day + 1 - rows.length;
    $('description').textContent = rows.length + ' daily readings from ' + date(rows[0]) + ' to ' + date(last) +
      ' (UTC labels).' + (gaps ? ' Missing days are left blank.' : '') +
      ' The two dots mark your selection. Retrieved ' + retrieved.slice(0,16).replace('T',' ') + ' UTC.';
    $('result').hidden = false;
    update();
    $('name').focus({preventScroll:true});
    $('result').scrollIntoView({block:'nearest'});
  }

  function draw() {
    if (!current || $('result').hidden) return;
    const {rows,start,end} = current;
    const w = $('chart').clientWidth;
    if (!w) return;
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 '+ w +' 218');
    svg.setAttribute('role','img');
    svg.setAttribute('aria-label','Daily pool TVL in USD. ' + date(start) + ' ' + usd(start.liquidity) +
      ' to ' + date(end) + ' ' + usd(end.liquidity) + '. All values in table below.');
    function add(tag, attrs, text, parent=svg) {
      const element = document.createElementNS(svg.namespaceURI,tag);
      for (const [k,v] of Object.entries(attrs)) element.setAttribute(k,v);
      if (text) element.textContent = text;
      parent.append(element);
      return element;
    }
    const top = Math.max(...rows.map(r => r.liquidity));
    const span = (rows.at(-1).time - rows[0].time) / day + 1;
    const step = Math.max(1,(w-66)/span);
    const base = 182;
    for (const fraction of top > 0 ? [1,0.5,0] : [0]) {
      const y = base - fraction * 160;
      add('line',{x1:60,x2:w-6,y1:y,y2:y,stroke:'#2a3b50'});
      add('text',{x:0,y:y+4,fill:'#a6b1c6'},'$'+compact.format(top*fraction));
    }
    for (const point of rows) {
      const x = 60 + ((point.time-rows[0].time)/day + 0.5)*step;
      const height = top ? 160 * point.liquidity / top : 0;
      const color = point === start ? '#bb9aff' : point === end ? '#69e8fc' :
        point.time > start.time && point.time < end.time ? '#4789ae' : '#38536a';
      const width = Math.min(42,step*0.73);
      const bar = add('rect',{x:x-width/2,y:base-height,width,height:height||1,rx:Math.min(3,width/4),fill:color});
      add('title',{},date(point) + ' · ' + usd(point.liquidity),bar);
      if (point === start || point === end) add('circle',{cx:x,cy:base-height-5,r:3,fill:color});
    }
    add('text',{x:60,y:207,fill:'#b7c8db'},short.format(rows[0].time*1000));
    add('text',{x:w-6,y:207,fill:'#b7c8db','text-anchor':'end'},short.format(rows.at(-1).time*1000));
    $('chart').replaceChildren(svg);
  }
  function update() {
    if (!current) return;
    const {rows} = current;
    const start = rows.find(p => date(p) === $('from').value);
    const end = rows.find(p => date(p) === $('to').value);
    if (!start || !end || start.time >= end.time) return;
    for (const opt of $('from').options) opt.disabled = opt.value >= date(end);
    for (const opt of $('to').options) opt.disabled = opt.value <= date(start);
    Object.assign(current,{start,end});
    $('start').textContent = usd(start.liquidity);
    $('end').textContent = usd(end.liquidity);
    $('shift').textContent = (end.time-start.time)/day + '-day change';
    const delta = end.liquidity - start.liquidity;
    const sign = delta > 0 ? '+' : delta < 0 ? '−' : '';
    $('delta').textContent = sign + usd(delta);
    const percent = start.liquidity ? Math.abs(delta/start.liquidity*100) : NaN;
    $('percent').textContent = Number.isFinite(percent) ?
      sign + (percent > 0 && percent < 0.01 ? '<0.01' : percent.toLocaleString('en-US',{maximumFractionDigits:2})) + '%' :
      'Percentage unavailable from zero';
    $('percent').style.color = delta < 0 ? 'var(--warn)' : delta > 0 ? 'var(--good)' : 'var(--muted)';
    draw();
  }

  async function open(mint, poolId) {
    clear();
    if (!address(mint) || (poolId !== undefined && !address(poolId))) {
      $('error').textContent = 'Enter a valid Solana mint and, for an exact pool, a valid pool address.';
      return;
    }
    $('mint').value = mint;
    const controller = request = new AbortController();
    const timer = setTimeout(() => controller.abort(),15000);
    $('submit').disabled = $('example').disabled = true;
    $('status').textContent = 'Checking the pool and reading Raydium’s daily history…';
    try {
      const pool = await find(mint,poolId,controller.signal);
      if (request !== controller) return;
      if (pool.id === example && ![sol,usdc].every(a => [pool.mintA.address,pool.mintB.address].includes(a)))
        failed('The example pool no longer matches the expected wrapped SOL and USDC pair.');
      const source = api + 'line/liquidity?id=' + pool.id;
      const rows = validate(await read(source,controller.signal));
      if (request !== controller) return;
      current = {pool,rows,mint,source,fixed:Boolean(poolId),retrieved:new Date().toISOString()};
      show();
    } catch (error) {
      if (request !== controller) return;
      current = null;
      $('result').hidden = true;
      $('error').textContent = controller.signal.aborted ? 'Raydium took too long to respond. Try again later.' : error.message;
      $('error').scrollIntoView({block:'nearest'});
    } finally {
      clearTimeout(timer);
      if (request === controller) {
        request = null;
        $('status').textContent = '';
        $('submit').disabled = $('example').disabled = false;
      }
    }
  }
  $('mint').addEventListener('input',clear);
  $('from').addEventListener('change',update);
  $('to').addEventListener('change',update);
  $('form').addEventListener('submit', event => { event.preventDefault(); open($('mint').value.trim()); });
  $('example').addEventListener('click', () => open(sol,example));
  $('csv').addEventListener('click', () => {
    if (!current) return;
    const {pool,mint,source,rows,start,end,retrieved} = current;
    const csv = [
      ['pool','mint_queried','mint_a','mint_b','daily_label_utc','tvl_usd','selection','retrieved_utc','source'],
      ...rows.map(p => [pool.id,mint,pool.mintA.address,pool.mintB.address,date(p)+'T00:00:00Z',p.liquidity,
        p === start ? 'earlier' : p === end ? 'later' : '',retrieved,source])
    ].map(row => row.join(',')).join('\r\n')+'\r\n';
    const a = document.createElement('a');
    a.download = 'vectora-raydium-'+pool.id+'-'+date(rows.at(-1))+'.csv';
    a.href = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href),30000);
  });
  new ResizeObserver(draw).observe($('chart'));
  window.VectoraPoolHistory = Object.freeze({open});
})();
