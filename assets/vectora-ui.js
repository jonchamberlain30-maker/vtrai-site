(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const menu = document.querySelector('.vx-menu');
  document.addEventListener('click', event => {
    if (!menu.contains(event.target) || event.target.closest('a')) menu.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
  function saved() {
    let list = [];
    try {
      const items = JSON.parse(localStorage.getItem('vectora_watchlist_v1'));
      if (Array.isArray(items)) list = items.filter(i => typeof i?.address === 'string' && i.address);
    } catch { /* Storage is optional. */ }
    $('vx-count').hidden = !list.length;
    $('vx-count').textContent = list.length;
    if (!$('continue')) return;
    $('continue').hidden = !list.length;
    $('saved-rows').replaceChildren(...list.slice(0,3).map(item => {
      const link = document.createElement('a');
      const name = document.createElement('b'), caption = document.createElement('span');
      name.textContent = [item.token_label || item.network_label || 'Token', item.address.slice(0,5)+'…'+item.address.slice(-5)].join(' · ');
      const receipt = item.last_report?.receipt_id;
      const hasReceipt = /^[a-f0-9]{64}$/i.test(receipt);
      link.href = hasReceipt ? './report.html?receipt='+receipt : './watchlist.html';
      const time = new Date(item.last_report?.checked_at_utc || item.saved_at_utc);
      caption.textContent = (Number.isFinite(+time) ? time.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})+' · ' : '') + (hasReceipt ? 'View report →' : 'View in watchlist →');
      link.append(name,caption);
      return link;
    }));
  }
  ['pageshow','vectora:saved','storage'].forEach(name => window.addEventListener(name,saved));
  document.addEventListener('click', event => {
    if (event.target.closest('[data-watch-toggle]')) queueMicrotask(saved);
  });
  saved();
  if ($('guide-search')) {
    const cards = [...document.querySelectorAll('.grid .guide-card')];
    const filter = () => {
      const query = $('guide-search').value.trim().toLowerCase();
      const words = query.split(/\s+/);
      for (const card of cards) card.hidden = !words.every(word => card.textContent.toLowerCase().includes(word));
      const n = cards.filter(card => !card.hidden).length;
      $('guide-count').textContent = n ? n+' guide'+(n===1?'':'s') : 'No matches. Try “mint”, “liquidity” or “Base”.';
    };
    $('guide-search').addEventListener('input',filter);
    filter();
  }
  if (!$('trustInput')) return;
  const input = $('trustInput'), network = $('networkSelect'), button = $('trustButton'), hint = $('input-hint');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const form = document.querySelector('.trust-form');
  const wideHint = input.placeholder;
  function resizeHint() {
    input.placeholder = input.clientWidth >= 350 ? wideHint :
      input.clientWidth >= 280 ? 'Token address or DexScreener URL' : 'Token address or URL';
  }
  new ResizeObserver(resizeHint).observe(input);
  resizeHint();
  function sync() {
    $('paste').hidden = !!input.value;
    $('clear').hidden = !input.value;
    const busy = form.getAttribute('aria-busy') === 'true';
    $('clear').disabled = $('paste').disabled = busy;
    button.querySelector('span').textContent = busy ? 'Checking…' : 'Check token';
  }
  function reset() {
    if (input.readOnly) return;
    hint.textContent = '';
    if ($('trustResult').hasChildNodes()) renderTrustResult('');
    sync();
  }
  input.addEventListener('input',reset);
  network.addEventListener('change',reset);
  window.addEventListener('vectora:result',sync);
  window.addEventListener('pageshow',sync);
  sync();
  $('clear').onclick = () => {
    if (input.readOnly) return;
    input.value = '';
    network.value = 'auto';
    reset();
    input.focus();
  };
  $('paste').onclick = async () => {
    try {
      const value = (await navigator.clipboard.readText()).trim();
      if (input.readOnly || input.value) return;
      if (!value || /\s/.test(value) || value.length > 2048) throw Error();
      input.value = value;
      reset();
    } catch { hint.textContent = 'Paste a public token address into the field. Never enter a recovery phrase.'; }
    input.focus();
  };
  document.querySelectorAll('[data-example]').forEach(example => {
    example.addEventListener('click', () => {
      if (input.readOnly) return;
      input.value = example.dataset.example;
      network.value = example.dataset.chain;
      reset();
      hint.textContent = example.textContent+' on '+network.selectedOptions[0].textContent+' is ready. Select Check token for a fresh report.';
      button.focus({preventScroll:true});
    });
  });
  const canvas = $('waves'), ctx = canvas.getContext('2d');
  if (!ctx) return;
  // Two continuously woven ribbons. Use a static frame if motion is reduced.
  let w,h,ratio,visible=false,frame=0,last=0,phase=0;
  const particles = Array.from({length:190},()=>[Math.random(),Math.random(),Math.random()]);
  function draw(t) {
    ctx.clearRect(0,0,w,h);
    ctx.globalCompositeOperation = 'lighter';
    for (let side=0;side<2;side++) {
      ctx.save();
      if (side) {ctx.translate(w,0);ctx.scale(-1,1);}
      const width = w*.57;
      const ink = ctx.createLinearGradient(0,0,width,0);
      const colors = side ? ['#9a66ff','#8552ff','#6854ef','#3c4dc000'] : ['#29c9fc','#1c99fc','#426bfb','#343ba900'];
      [0,.25,.54,1].forEach((x,i)=>ink.addColorStop(x,colors[i]));
      ctx.strokeStyle=ctx.fillStyle=ink;
      const offset = side ? .8 : 0;
      const cycle = t*.35+offset;
      const center = w<700 ? .85 : .72;
      for (let n=0;n<=66;n++) {
        const row = n/66;
        const a = row*2-1;
        ctx.beginPath();
        for (let j=0;j<=140;j++) {
          const q = j/140;
          const y = center - (.22+offset*.028)*(1-q)*Math.cos(5*q-.22+Math.sin(cycle)*.34+offset*.48)
            + a*(.13*Math.cos(q*6.7+cycle*.08+offset)+.035)
            + .09*Math.sin(q*8+row*3+Math.cos(cycle)*.65+offset)*(.95-q)
            + .032*Math.sin(q*13+row*4+cycle);
          ctx.lineTo(q*width,y*h);
        }
        ctx.globalAlpha = (.16+.33*Math.pow(row,5)+.17*Math.pow(1-row,9))*(w<700?.6:1);
        ctx.lineWidth = n%9===0 ? 1.05 : .62;
        ctx.stroke();
      }
      ctx.restore();
    }
    for(const [x,y,a] of particles){
      ctx.fillStyle=x<.5?'#7ddfff':'#c19eff';
      ctx.globalAlpha=(.2+.23*Math.sin(t*.85+a*500)+.29)*Math.abs(x-.5)*1.65;
      ctx.beginPath();
      ctx.arc(x*w,y*h+Math.sin(x*48+t*.4)*6,.28+a*a*.99,0,Math.PI*2);
      ctx.fill();
    }
    ctx.globalAlpha=1;
  }
  function resize(){
    ratio=Math.min(devicePixelRatio,1.6);
    w=canvas.clientWidth;h=canvas.clientHeight;
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    draw(phase);
  }
  function tick(now){
    if (now-last>=32) {
      phase+=Math.min(60,now-last)*.001;
      last=now;draw(phase);
    }
    frame=requestAnimationFrame(tick);
  }
  const toggle = $('motion-toggle');
  let paused = false;
  try { paused = localStorage.getItem('vectora_motion') === 'paused'; } catch {}
  toggle.onclick = () => {
    paused = !paused;
    try { localStorage.setItem('vectora_motion',paused ? 'paused' : 'play'); } catch {}
    run();
  };
  window.addEventListener('vectora:result',run);
  function run(){
    cancelAnimationFrame(frame);
    toggle.hidden = motion.matches || document.querySelector('.vx-check').classList.contains('has-result');
    toggle.classList.toggle('paused',paused);
    toggle.title = paused ? 'Resume animation' : 'Pause animation';
    toggle.setAttribute('aria-label',toggle.title);
    if (visible && !document.hidden && !toggle.hidden && !paused) frame=requestAnimationFrame(tick);
  }
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;run()}).observe(canvas);
  motion.addEventListener('change',run);
  document.addEventListener('visibilitychange',run);
  resize();
})();
