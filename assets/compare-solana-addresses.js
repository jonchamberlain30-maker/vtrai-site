(() => {
  'use strict';
  const form = document.getElementById('address-comparison');
  const first = document.getElementById('project-address');
  const second = document.getElementById('market-address');
  const output = document.getElementById('comparison-answer');
  const use = document.getElementById('use-matched-address');
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

  // Preserve leading zero bytes. Valid encoding alone cannot identify a mint.
  function addressShape(value) {
    if (value.length < 32 || value.length > 44) return false;
    let number = 0n;
    for (const char of value) {
      const digit = alphabet.indexOf(char);
      if (digit < 0) return false;
      number = number * 58n + BigInt(digit);
    }
    let bytes = value.match(/^1*/)[0].length;
    while (number) {
      number >>= 8n;
      bytes++;
    }
    return bytes === 32;
  }
  function reset() {
    use.hidden = true;
    output.textContent = '';
    for (const field of [first, second]) field.removeAttribute('aria-invalid');
  }
  function compare() {
    reset();
    for (const field of [first, second]) {
      if (!addressShape(field.value.trim())) {
        field.setAttribute('aria-invalid', 'true');
        output.textContent = 'Paste a complete Solana address in the ' + (field === first ? 'first' : 'second') + ' field. Tickers, links and shortened addresses won’t work.';
        field.focus();
        return;
      }
    }
    const a = first.value.trim(), b = second.value.trim();
    if (a === b) {
      output.textContent = 'Exact match. Both sources show the same address. Check whether it is a mint and who controls it.';
      use.hidden = false;
    } else {
      let i = 0;
      while (a[i] === b[i]) i++;
      const label = c => c ? '“' + c + '”' : 'end of address';
      output.textContent = 'Different addresses. First difference at character ' + (i + 1) + ' (' + label(a[i]) + ' vs ' + label(b[i]) + '). Check whether you copied a pool address or a different token.';
    }
  }
  form.addEventListener('input', reset);
  form.addEventListener('keydown', event => {
    if (event.target.tagName === 'TEXTAREA' && event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    compare();
    if (!form.querySelector('[aria-invalid]')) {
      window.VectoraJourney?.track('address_comparison_used', {page:'solana_token_checker'});
    }
  });
  use.addEventListener('click', () => {
    compare();
    if (use.hidden) return;
    const mint = document.getElementById('solana-mint');
    mint.value = first.value.trim();
    mint.focus({preventScroll:true});
    mint.scrollIntoView({block:'center'});
  });
  window.addEventListener('pageshow', reset);
  document.getElementById('compare-mints').hidden = false;
})();
