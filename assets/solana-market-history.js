// Compare measurements independently. A newer report can still contain the same
// provider snapshot. Never substitute one pool or a token total for another.
(() => {
  'use strict';
  const mint = value => typeof value === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);
  const receipt = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
  const usd = n => Number.isFinite(n) && n > 0 && n <= Number.MAX_SAFE_INTEGER ? n : null;
  const utc = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,19) === value.slice(0,19) ? Date.parse(value) : NaN;
  const atCapture = (time, at) => time > 0 && time <= at && at-time <= 86400000;
  const currency = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:2});
  function token(r, at) {
    const t = r.token_history;
    if (t?.status !== 'reported' || t.address !== r.address || t.method !== 'jupiter_tokens_v2' || t.provider !== 'Jupiter') return null;
    const updated = utc(t.token_updated_at), got = utc(t.retrieved_at);
    if (!atCapture(got,at) || !atCapture(updated,got)) return null;
    const pct = t.top_holder_percent;
    return {updated, got, share:Number.isFinite(pct) && pct >= 0 && pct <= 100 ? pct : null, total:usd(t.liquidity_usd)};
  }
  function pool(r,at) {
    const p = r.pool_liquidity;
    if (Object.hasOwn(r,'pool_liquidity')) {
      if (p?.status !== 'reported' || p.address !== r.address || p.method !== 'pool_usd_v1' ||
          !mint(p.pool) || !mint(p.other_mint) || p.other_mint === r.address ||
          !usd(p.usd) || !atCapture(utc(p.retrieved_at),at) ||
          typeof p.venue !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(p.venue) ||
          r.market_source && p.provider !== r.market_source ||
          !(p.provider === 'DexScreener' || (p.provider === 'Raydium' && p.venue === 'raydium'))) return null;
      return {id:p.pool,source:p.provider,venue:p.venue,other:p.other_mint,amount:p.usd,time:utc(p.retrieved_at),rounded:false};
    }
    // Some pre-release receipts preserve only rounded USD, a venue and the exact
    // pool. Require a matching source, including the stored market link when needed.
    if (!Array.isArray(r.meta)) return null;
    const meta = label => r.meta.find(e=>e?.label===label)?.value;
    const match = /^([A-Za-z0-9][A-Za-z0-9._-]{0,63}) \/ ([1-9A-HJ-NP-Za-km-z]{32,44})$/.exec(meta('Top venue'));
    const price = meta('Top liquidity');
    if (!match || typeof price !== 'string' || !/^\$\d{1,3}(,\d{3})*$/.test(price)) return null;
    const amount = usd(Number(price.slice(1).replaceAll(',','')));
    const [,venue,id] = match;
    const linked = Array.isArray(r.links) && r.links.some(x=>x?.label==='Open top pair' &&
      x.url === 'https://dexscreener.com/solana/'+id.toLowerCase());
    const source = r.market_source || (linked ? 'DexScreener' : null);
    if (!amount || !(source === 'DexScreener' || source === 'Raydium' && venue === 'raydium')) return null;
    return {id,source,venue,amount,time:at,rounded:true};
  }
  function read(r) {
    const at = utc(r?.checked_at_utc);
    if (r?.network_id !== 'solana' || !mint(r.address) || !receipt(r.receipt_id) || !(at > 0 && at <= Date.now())) return null;
    return {at, address:r.address, id:r.receipt_id, token:token(r,at), pool:pool(r,at)};
  }
  function compare(first,last) {
    const a=read(first), b=read(last);
    if (!a || !b || a.id===b.id || a.address !== b.address || a.at >= b.at) return null;
    const jupProblem = !a.token || !b.token ? 'A dated Jupiter reading is missing.'
      : b.token.updated <= a.token.updated || b.token.got <= a.token.got ? 'Jupiter supplied no newer token update.' : '';
    const poolProblem = !a.pool || !b.pool ? 'A matching pool reading is missing.'
      : a.pool.id !== b.pool.id || a.pool.venue !== b.pool.venue || (a.pool.other && b.pool.other && a.pool.other !== b.pool.other)
        ? 'Different pools. Compare the same pool across both dates.'
      : a.pool.source !== b.pool.source ? 'The two pool readings use different providers.'
      : b.pool.time <= a.pool.time ? 'No later pool reading is available.' : '';
    function metric(label,before,after,problem,kind) {
      const reason = problem || (before == null || after == null ? 'One of the reported values is missing.' : '');
      const change = reason ? null : after-before;
      return {label,before,after,reason,change,kind};
    }
    const share=metric('Top-holder share',a.token?.share,b.token?.share,jupProblem,'share');
    const total=metric('Token liquidity',a.token?.total,b.token?.total,jupProblem,'total');
    const single=metric('Selected pool liquidity',a.pool?.amount,b.pool?.amount,poolProblem,'pool');
    return {a,b,share,total,single,available:[share,total,single].some(x=>x.change!==null)};
  }
  function value(n,kind) {
    if (n == null) return 'Unavailable';
    if (kind==='share') return (n>0 && n<0.000001 ? '<0.000001' : n.toFixed(6))+'%';
    return n>0 && n<0.01 ? '<$0.01' : currency.format(n);
  }
  function delta(m) {
    if (m.change === null) return 'Unavailable';
    if (m.change === 0) return 'Same reported value';
    const sign = m.change < 0 ? '−' : '+', n = Math.abs(m.change);
    if (m.kind==='share') return sign + (n < 0.000001 ? '<0.000001' : String(Number(n.toFixed(6)))) + ' percentage points';
    const relative=n/m.before*100;
    return sign + value(n,'usd') + (Number.isFinite(relative) ? ' (' + (relative<0.01?'under 0.01':sign+relative.toFixed(2)) + '%)' : '');
  }
  window.VectoraMarketHistory = {compare,value,delta};
})();
