// The part of the popup about paying: where the person stands, the way to the checkout,
// and the place for the key. Hidden until something is for sale. It asks the background
// script to do the talking, so an answer is kept even when the popup closes first.

(function (root) {
  const ANSWERS = {
    working: 'One moment.',
    ok: 'Unlocked. Thank you.',
    unknown: 'That key was not found. In this demo the key is DEMO.',
    refused: 'This key cannot be used here: it is no longer active, or it is on too many browsers. Manage purchase shows which, and lets you take one off.',
    offline: 'No answer from Polar. Check your connection and try again.',
    removed: 'Key removed here and, if Chrome sync is on, from your other computers. It still works: enter it again any time.',
    forgotten: 'Key removed.',
    ended: 'Still not active. If a payment failed, you can fix the card under Manage purchase.',
  };

  // What the plan section shows. standing: see plan.js.
  function view({ name, freeMinutes, price }, { state, ends, left, lapsed }) {
    if (state === 'open') return null;
    const day = ends && new Date(ends).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    const daily = freeMinutes === 60 ? 'one hour a day' : `${freeMinutes} minutes a day`;
    const said = {
      trial: { title: 'Everything is free', text: `Until ${day}. After that, it is free for ${daily}.` },
      free: { title: `${left} free ${left === 1 ? 'minute' : 'minutes'} left today`, text: 'Counted only while you use YouTube. The count stays on this computer.' },
      paused: { title: 'Paused until tomorrow', text: `Today's free ${freeMinutes === 60 ? 'hour' : 'time'} is used up, so YouTube shows everything again.` },
      paid: { title: 'On all day, every day', text: 'This is the demo: nothing was paid.' },
    }[state];
    const reason = {
      ended: ' Your key is no longer active. If a payment failed, fix it under Manage purchase.',
      unreachable: ' Your key could not be checked for two weeks.',
    }[lapsed] || '';
    const paid = state === 'paid';
    const early = state === 'trial'; // nobody is asked for anything yet: a link, no button
    return {
      title: said.title,
      text: lapsed && state === 'free' ? reason.trim() : said.text + reason, // or it would not fit in a popup
      price: paid || early ? '' : `${price.year} a year or ${price.month} a month until you cancel, or ${price.once} once.`,
      buy: !paid && !early,
      early,
      manage: paid || Boolean(lapsed),
      again: Boolean(lapsed),
      remove: paid || Boolean(lapsed),
      have: !paid,
    };
  }

  function start({ CONFIG, PLAN, chrome, document }) {
    if (!PLAN.isSelling(CONFIG)) return;
    const at = (id) => document.getElementById('plan-' + id);
    const send = (message) => chrome.runtime.sendMessage(message).catch(() => null);

    let state;
    let shown;
    let running = false;
    function render() {
      const where = plan.where();
      shown = view(CONFIG, where);
      document.getElementById('plan').hidden = !shown;
      document.body.dataset.plan = where.state;
      if (!shown) return;
      for (const id of ['title', 'text', 'price']) at(id).textContent = shown[id];
      for (const id of ['buy', 'early', 'manage', 'again', 'remove', 'have']) at(id).hidden = !shown[id];
      openForm(shown.have && !at('form').hidden, true);
      if (state !== where.state && !running) at('answer').textContent = ''; // it was about something else
      state = where.state;
    }

    // With the form open the switches make room for it, and for what it answers. The way to
    // the keys someone has paid for is beside it.
    function openForm(open, asItWas = false) {
      at('form').hidden = !open;
      at('manage').hidden = !open && !shown.manage;
      at('have').setAttribute('aria-expanded', String(open));
      document.body.toggleAttribute('data-key', open);
      if (open && !asItWas) at('key').focus();
    }

    // Sends one request and says how it went. Nothing can be pressed twice meanwhile.
    async function run(message, say) {
      const parts = [at('key'), at('unlock'), at('again'), at('remove')];
      running = true;
      for (const part of parts) part.disabled = true;
      at('answer').textContent = ANSWERS.working;
      const answer = await send(message);
      running = false;
      for (const part of parts) part.disabled = false;
      at('answer').textContent = ANSWERS[say(answer)] ?? '';
      return answer;
    }

    at('manage').href = CONFIG.portal;
    for (const id of ['buy', 'early']) at(id).href = PLAN.checkoutLink(CONFIG, 'popup');
    at('have').addEventListener('click', () => openForm(at('form').hidden));
    at('form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const answer = await run({ type: 'activate', key: at('key').value }, (a) => (a?.ok ? 'ok' : a?.problem || 'offline'));
      if (answer?.ok) at('key').value = '';
      else at('key').focus(); // it was locked meanwhile, and lost it
    });
    at('again').addEventListener('click', () => run({ type: 'check', now: true }, (a) => (a === 'good' ? 'ok' : a || 'offline')));
    at('remove').addEventListener('click', () => {
      const removed = plan.where().lapsed === 'ended' ? 'forgotten' : 'removed'; // one that ended does not still work
      return run({ type: 'remove' }, (a) => (a?.ok ? removed : 'offline'));
    });

    const plan = PLAN.followPlan({ CONFIG, storage: chrome.storage, changed: () => render() });
  }

  if (typeof document !== 'undefined') start(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = { view, ANSWERS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
