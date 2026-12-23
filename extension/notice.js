// The paid version on the YouTube page: counts the free time, asks for the daily look at
// the license, and shows a small card at two moments only: when the free days are over,
// and when today's free time is used up. A video that is playing at that moment ends
// first. Nothing here runs until something is for sale.

(function (root) {
  // What the card says. kind: 'free', the free days are over, or 'paused'.
  function words({ name, fullDays, freeMinutes, price }, kind) {
    const hour = freeMinutes === 60;
    const said = {
      free: {
        title: fullDays === 7 ? 'Your free week is over' : `Your ${fullDays} free days are over`,
        text: `Distractions stay hidden for ${hour ? 'one free hour' : freeMinutes + ' free minutes'} every day. ` +
          'After that, YouTube shows everything again until the next day.',
        close: 'OK',
      },
      paused: {
        title: `Today's free ${hour ? 'hour' : 'time'} is used up`,
        text: 'We are paused until tomorrow, so YouTube shows everything again.',
        close: 'Not today',
      },
    }[kind];
    return {
      ...said,
      name, // beside the icon: nobody should take this for a message from YouTube
      buy: 'Keep it on all day',
      price: `${price.year} a year or ${price.month} a month until you cancel, or ${price.once} once.`,
      key: `Already paid? Click the puzzle piece at the top right of Chrome, then ${name}, then "I have a key".`,
    };
  }

  const STYLE = `
    :host { all: initial; direction: ltr; }
    .card {
      --page: #ffffff; --text: #1d2125; --quiet: #5b636b; --line: #d5dadd; --on: #1f766e; --on-text: #ffffff; --focus: #1a5fd0;
      position: fixed; right: 24px; top: 72px; z-index: 2100; /* over the page and its header, under YouTube's menus and notices */
      box-sizing: border-box; width: 340px; max-width: calc(100vw - 48px); padding: 18px 20px 16px;
      max-height: calc(100vh - 96px); overflow: auto;
      color: var(--text); background: var(--page); border: 1px solid var(--line); border-radius: 14px;
      box-shadow: 0 6px 28px rgba(0, 0, 0, 0.22); font: 14px/1.43 system-ui, sans-serif;
    }
    .card.dark {
      --page: #202124; --text: #e8eaed; --quiet: #a4abb2; --line: #45494e; --on: #6cc0b6; --on-text: #14211f; --focus: #8ab4f8;
    }
    .mark { display: grid; grid-template-columns: 7px 7px; gap: 3px; width: 28px; height: 28px; flex: none;
      box-sizing: border-box; padding: 5.5px; border-radius: 7px; background: #229286; }
    .mark i { width: 7px; height: 7px; border-radius: 2px; background: #ffffff; opacity: 0.3; }
    .mark i:first-child { opacity: 1; }
    .brand { display: flex; align-items: center; gap: 9px; margin-bottom: 12px; color: var(--quiet); font-weight: 600; }
    h2 { margin: 0 0 6px; font-size: 16px; line-height: 1.375; font-weight: 600; text-wrap: balance; }
    p { margin: 0; }
    .quiet { margin-top: 10px; color: var(--quiet); font-size: 12px; line-height: 1.42; }
    .row { display: flex; gap: 8px; margin-top: 14px; }
    a, button {
      box-sizing: border-box; min-height: 36px; padding: 8px 14px; border: 1px solid var(--line); border-radius: 9px;
      color: inherit; background: none; font: 600 14px/1.29 system-ui, sans-serif; text-decoration: none; cursor: pointer;
    }
    a { color: var(--on-text); background: var(--on); border-color: var(--on); }
    a:focus-visible, button:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
  `;

  // The card lives in a shadow root, so YouTube's styles and ours do not meet. It gets its
  // words a moment after it is on the page: only then does a screen reader read them out.
  function build({ document, said, link, close }) {
    const add = (parent, tag, text = '', className = '') => {
      const element = document.createElement(tag);
      element.textContent = text;
      if (className) element.className = className;
      return parent.appendChild(element);
    };
    const host = document.createElement('div');
    host.setAttribute('role', 'status');
    // YouTube's shortcuts stay out of it: Space presses the button and does not play the video.
    for (const type of ['keydown', 'keypress', 'keyup']) host.addEventListener(type, (event) => event.stopPropagation());
    const shadow = host.attachShadow({ mode: 'open' });
    add(shadow, 'style', STYLE);
    const fill = () => {
      const card = add(shadow, 'section', '', document.documentElement.hasAttribute('dark') ? 'card dark' : 'card');
      card.setAttribute('aria-labelledby', 'title');
      card.addEventListener('keydown', (event) => { if (event.key === 'Escape') close(); });
      const brand = add(card, 'div', '', 'brand');
      const mark = add(brand, 'div', '', 'mark');
      for (let tile = 0; tile < 4; tile += 1) add(mark, 'i');
      add(brand, 'span', said.name);
      add(card, 'h2', said.title).id = 'title';
      add(card, 'p', said.text);
      const row = add(card, 'div', '', 'row');
      const buy = add(row, 'a', said.buy);
      buy.href = link;
      buy.target = '_blank';
      buy.rel = 'noopener noreferrer';
      add(row, 'button', said.close).addEventListener('click', close);
      add(card, 'p', said.price, 'quiet');
      add(card, 'p', said.key, 'quiet');
    };
    return { host, fill };
  }

  function createNotice({ CONFIG, PLAN, storage, send, window, now }) {
    const { document } = window;
    let plan = null;
    let settings = null; // from content.js, once they are read
    let shown = null; // { kind, host }
    let paused = false; // what the plan said last
    let finishing = false; // it said so in the middle of a video, which ends first
    let closed = null; // the card closed on this page, in case that cannot be saved

    const isPaused = () => plan.isPaused() && !finishing;

    // The card that belongs on the page now, if any. None over a full-screen video. And
    // "your free week is over" is no news for someone who has paid: the popup says what is wrong.
    function wanted() {
      const { state, lapsed } = plan.where();
      if (state !== closed) closed = null;
      const due = state === 'paused' || (state === 'free' && !lapsed);
      return due && !finishing && !closed && !document.fullscreenElement && !plan.isTold(state) ? state : null;
    }

    function show() {
      const kind = document.body ? wanted() : null;
      if (kind === (shown?.kind ?? null)) return;
      shown?.host.remove();
      shown = kind && { kind, ...build({ document, said: words(CONFIG, kind), link: PLAN.checkoutLink(CONFIG, 'notice'), close }) };
      if (!shown) return;
      document.body.append(shown.host);
      window.setTimeout(shown.fill, 100);
    }

    // Gone at once, whether or not it can be saved: after an update of the extension it cannot.
    async function close() {
      closed = shown?.kind;
      show();
      try {
        await plan.tell(closed);
      } catch {}
    }

    // The plan may have moved: by a saved value, or by the clock alone, at midnight and at
    // the end of the free days. What is hidden follows first, the card after it.
    let act = () => {}; // content.js: puts what is hidden on the page
    let acted = false; // the pause it acted on last. Most changes, such as a minute less, are no pause
    function update() {
      const before = paused;
      paused = plan.isPaused();
      if (!paused) finishing = false;
      else if (!before && settings?.isPlaying()) finishing = true;
      if (acted !== isPaused()) {
        acted = !acted;
        act();
      }
      if (settings) show();
    }
    function finish() {
      if (!finishing) return;
      finishing = false;
      update();
    }

    function follow(changed) {
      act = changed;
      plan = PLAN.followPlan({ CONFIG, storage, now, changed: update });
      return { ...plan, isPaused };
    }

    async function attend(given) {
      if (!plan || !PLAN.isSelling(CONFIG)) return;
      await given.ready;
      settings = given;

      // counts: only the timer counts time. A look at the tab in between costs nothing.
      async function tick(counts) {
        if (document.visibilityState !== 'visible') return;
        try {
          await plan.begin();
          if (plan.isCheckDue()) await send({ type: 'check' }); // first: it may end the counting
          // Time counts only while something is hidden, on a page that someone is using.
          if (counts && settings.isMasterOn() && settings.isInUse()) await plan.count();
        } catch {
          // The extension was updated or removed under this page. The next page load is new.
        }
        if (paused !== plan.isPaused()) update();
        show();
      }
      settings.whenOver(finish); // now the pause begins
      window.setInterval(() => tick(true), PLAN.SLOT);
      document.addEventListener('visibilitychange', () => tick(false));
      document.addEventListener('fullscreenchange', show);
      window.addEventListener('DOMContentLoaded', show);
      await tick(false);
    }

    return { follow, attend };
  }

  const { chrome, CONFIG, PLAN } = root;
  if (typeof document !== 'undefined' && PLAN) {
    root.NOTICE = createNotice({
      CONFIG, PLAN, storage: chrome?.storage, send: (message) => chrome.runtime.sendMessage(message), window: root,
    });
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { createNotice, words };
})(typeof globalThis !== 'undefined' ? globalThis : this);
