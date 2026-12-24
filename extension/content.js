// Runs on every youtube.com page, before the page draws. hide.css has already
// hidden everything; this script does what a stylesheet cannot:
//   1. puts the saved settings on <html>, which reveals what is switched off;
//   2. opens a Short on the normal watch page;
//   3. finds the Shorts tab of a channel, for hide.css;
//   4. stops the next video that YouTube picks;
//   5. makes the title over the subscribed channels fold them, not open the feed;
//   6. steps aside when today's free time is used up (plan.js, notice.js).
// It never touches YouTube's own settings and sends nothing anywhere. What it
// knows of YouTube's pages is in selectors.js, under hooks.

(function (root) {
  const ACTION_COUNTS_FOR = 1000; // ms after a click or key in which a move is the person's own
  const LOOK_EVERY = 100; // ms between looks for the countdown
  const LOOKS = 60; // so for 6 seconds: it opens about a second after the end
  const HOLD_FOR = 5000; // ms after a video loads by itself in which its start is undone
  const LEAVING_TAKES = 10000; // ms after which a Short that is still here was not left: ask again
  const IDLE_AFTER = 60000; // ms without a touch after which a page with no video playing is not in use
  // Our mark on an address, alone or with a video. What follows # stays in the browser: no server sees it.
  const MARK = '#ytb';
  const MARKED = /^#ytb(?:=([\w-]{11}))?$/;

  // The video a Shorts address names. Empty when it names none, null when the
  // address is not a Shorts address.
  function shortsId(address, page) {
    let url;
    try {
      url = new URL(address, page);
      if (url.origin !== new URL(page).origin) return null;
    } catch {
      return null;
    }
    const shorts = url.pathname.match(/^\/shorts(?:\/([\w-]{11}))?\/?$/);
    return shorts && (shorts[1] || '');
  }

  // The place of the Shorts tab in a channel's row of tabs, from 1. 0 when the
  // page has none. The tab shows no link, but the data behind the page has its address.
  // The last match, because on /hashtag/shorts the first tab's own address ends that way too.
  function shortsTabPlace(detail) {
    try {
      const data = detail.pageData || detail.response;
      const { tabs } = (data.response || data).contents.twoColumnBrowseResultsRenderer;
      return 1 + tabs.findLastIndex((tab) => {
        const address = tab?.tabRenderer?.endpoint?.commandMetadata?.webCommandMetadata?.url;
        return typeof address === 'string' && /\/shorts\/?$/.test(address);
      });
    } catch {
      return 0;
    }
  }

  // YouTube asks for another page. Is that the player moving on by itself?
  //   ended     the video is over
  //   acted     the person clicked or pressed a key a moment ago
  //   detail    the request itself. Null when the browser cannot hand it to an
  //             extension: that happens when it holds more than plain data
  //   fromList  it comes from the element that plays lists
  //   listType  how the id of the open list starts
  // The next item of a normal list may play: the person chose that list.
  function isAutoplay({ ended, acted, detail, fromList, listType }, mix) {
    if (!ended || acted) return false;
    const endpoint = detail?.endpoint;
    if (endpoint && !endpoint.watchEndpoint) return false; // to a page that is not a video
    const list = endpoint ? endpoint.watchEndpoint.playlistId : fromList && listType;
    return !list || mix.test(list);
  }

  // Reads the saved settings once, keeps them on <html>, and follows changes.
  // `applied` runs when the read has answered or failed, and after each change.
  // While the plan is paused, everything is as if the master switch were off.
  function followSettings({ YTB, html, storage, plan, applied }) {
    const ids = [YTB.master.id, ...YTB.items.map((item) => item.id)];
    let saved = {}; // nothing known yet: everything hidden
    const isMasterOn = () => YTB.isHidden(saved, YTB.master.id);

    function apply() {
      html.toggleAttribute(YTB.attr.masterOff, plan.isPaused() || !isMasterOn());
      for (const { id } of YTB.items) html.toggleAttribute(YTB.attr.show(id), !YTB.isHidden(saved, id));
      applied();
    }

    async function read() {
      try {
        const [stored] = await Promise.all([storage.sync.get(ids), plan.ready]);
        saved = { ...stored, ...saved }; // a change that came in meanwhile is newer
      } catch {
        // Nothing to go by, so everything stays hidden.
      }
      apply();
    }

    function changed(changes, area) {
      if (area !== 'sync') return;
      for (const id of ids) if (id in changes) saved[id] = changes[id].newValue;
      apply();
    }

    try {
      storage.onChanged.addListener(changed);
    } catch {
      // No storage, so no changes to follow either.
    }
    return {
      read,
      apply,
      isMasterOn,
      isOn: (id) => !plan.isPaused() && isMasterOn() && YTB.isHidden(saved, id),
    };
  }

  // follow: starts following the plan, and is told whom to call when it changes. Without it
  // there is no plan, and nothing ever pauses.
  const NO_PLAN = { ready: Promise.resolve(), isPaused: () => false };
  function start(YTB, window, storage, follow = () => NO_PLAN) {
    const { document, location, performance } = window;
    const { attr, hooks } = YTB;
    const html = document.documentElement;
    html.setAttribute(attr.loaded, '1');

    // An error stays in here: the page goes on as YouTube made it, and the
    // stylesheet still hides.
    const safely = (act) => (event) => {
      try {
        act(event);
      } catch {}
    };
    // Every listener runs before YouTube's own.
    const on = (types, act) => {
      for (const type of [types].flat()) window.addEventListener(type, safely(act), true);
    };

    let settings = null;
    let read = false; // before that, a change of plan has nothing to act on
    const plan = follow(() => read && settings.apply());
    settings = followSettings({ YTB, html, storage, plan, applied: safely(leaveOnce) });

    // When the person last did something. First of all listeners, so that nothing below
    // can keep an action from being counted.
    let lastAction = -Infinity;
    on(['pointerdown', 'click', 'keydown'], (event) => {
      if (event.isTrusted) lastAction = performance.now();
    });

    // --- Shorts ---

    // There are two ways to a Short on the watch page.
    //   Ask the server for /watch. It sends some visitors straight back to /shorts, always
    //   and whatever else the address says. Asking again would go round without end.
    //   Move inside YouTube, as its own links do. That works for everyone, but only on a
    //   page that has finished loading.
    // So a click moves inside. An address opened from outside asks the server once, with our
    // mark on it. A Short that still carries the mark was sent back: then it goes through the
    // home page, which stays hidden, and moves inside from there.
    const watch = (id) => '/watch?v=' + id + MARK;
    const here = () => new URL(location.href);

    // Hiding does not silence the Shorts player; only leaving the page does. Runs once
    // the settings are read (the page stays hidden until then), when a switch moves, and
    // on Back or Forward into a Short. Replacing the address leaves no step for Back to
    // get stuck on.
    function leaveShorts() {
      const id = settings.isOn('shorts') ? shortsId(location.href, location.href) : null;
      if (id === null) return;
      const sentBack = here().hash === MARK;
      location.replace(!id ? '/' : sentBack ? '/' + MARK + '=' + id : watch(id));
      // Until the watch page answers this page lives on. It is hidden, so it is silent too.
      document.querySelector(hooks.shortsVideo)?.pause();
    }
    on('popstate', leaveShorts);

    // The settings are applied again whenever the plan or a switch reports in, also while the
    // browser is already on its way. Only a switch that goes on is a new reason to leave.
    let wasOn = false;
    let leftAt = -Infinity;
    function leaveOnce() {
      const isOn = settings.isOn('shorts');
      if (isOn && (!wasOn || performance.now() - leftAt > LEAVING_TAKES)) {
        leftAt = performance.now();
        leaveShorts();
      }
      wasOn = isOn;
    }

    // Arriving with the mark: take it off before YouTube reads the address. On the home
    // page it names the video that waits for the page to finish.
    let waiting = null;
    safely(() => {
      const { hash, pathname, search } = here();
      const mark = hash.match(MARKED);
      if (!mark || shortsId(location.href, location.href) !== null) return;
      if (pathname === '/') waiting = mark[1] || null;
      window.history.replaceState(window.history.state, '', pathname + search);
    })();

    let finished = false; // YouTube has loaded its first page and takes requests to move
    on(hooks.navigateFinish, () => {
      if (finished) return;
      finished = true;
      if (waiting && settings.isOn('shorts')) moveInside(waiting);
    });

    // Says whether YouTube took it: then the address has changed already.
    function moveInside(id) {
      const app = finished && document.querySelector(hooks.app);
      if (!app) return false;
      const detail = hooks.watchRequest(id);
      app.dispatchEvent(new window.CustomEvent(hooks.navigate, { bubbles: true, composed: true, detail }));
      return here().searchParams.get('v') === id;
    }

    // For the free time: is a video playing here, and is anyone using this page at all?
    let lastTouch = performance.now();
    on(['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchmove'], () => { lastTouch = performance.now(); });
    settings.isPlaying = () => {
      const video = document.querySelector(hooks.video);
      return Boolean(video && !video.paused && !video.ended);
    };
    settings.isInUse = () => settings.isPlaying() || performance.now() - lastTouch < IDLE_AFTER;
    // Runs act when the video is over (not when an ad is), and when the person goes on to another page.
    settings.whenOver = (act) => {
      on('ended', (event) => {
        if (event.target.matches?.(hooks.video) && !player()?.classList.contains(hooks.adShowing)) act();
      });
      on(hooks.navigateStart, act);
    };

    settings.ready = settings.read().then(() => { read = true; });

    // A plain click on a Short: YouTube never hears of it. A click that opens a new tab
    // is left alone, and the new tab does the rest. A link to Shorts in general does nothing.
    const isPlain = (event) => event.button === 0 && !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
    on('click', (event) => {
      if (!isPlain(event) || !settings.isOn('shorts')) return;
      const link = event.composedPath().find((node) => node.localName === 'a' && node.href);
      const id = link && link.target !== '_blank' ? shortsId(link.href, location.href) : null;
      if (id === null) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (id && !moveInside(id)) location.assign(watch(id));
    });

    // The net under it: any other way to a Short inside YouTube. By now the new address
    // is about to be added to the history, and that step is the one replaced. If even the
    // move inside leads back to the Short, it ends on the home page.
    on(hooks.navigateStart, (event) => {
      const id = settings.isOn('shorts') && event.detail ? shortsId(event.detail.url, location.href) : null;
      if (id !== null) location.replace(id && id !== waiting ? watch(id) : '/');
    });

    // --- The left menu ---

    // The title over the subscribed channels is a link to the Subscriptions feed, which is
    // hidden. So a plain click on it, or the Enter key, folds the list as the arrow beside it does.
    on('click', (event) => {
      if (!isPlain(event) || !settings.isOn('subscriptions')) return;
      const title = event.composedPath().find((node) => node.matches?.(hooks.channelsTitle));
      if (!title) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      title.closest(hooks.menuGroup)?.querySelector(hooks.menuGroupFold)?.click();
    });

    on(hooks.pageData, (event) => {
      const place = shortsTabPlace(event.detail);
      if (place) html.setAttribute(attr.shortsTab, place);
      else html.removeAttribute(attr.shortsTab);
    });

    // --- Autoplay ---

    const player = () => document.querySelector(hooks.player);
    const hasEnded = () =>
      Boolean(document.querySelector(hooks.video)?.ended || player()?.classList.contains(hooks.playerEnded));

    const listType = () => document.querySelector(hooks.listPanel)?.getAttribute(hooks.listType);
    const adShowing = () => Boolean(player()?.classList.contains(hooks.adShowing));

    // First: YouTube asks for its next page, and nobody hears it.
    let askedAt = -Infinity; // the last request that was let through
    on(hooks.navigate, (event) => {
      const autoplay = settings.isOn('autoplay') && isAutoplay({
        ended: hasEnded(),
        acted: performance.now() - lastAction < ACTION_COUNTS_FOR,
        detail: event.detail,
        fromList: event.target.localName === hooks.listPlayer,
        listType: listType(),
      }, hooks.mix);
      if (autoplay) event.stopImmediatePropagation();
      else askedAt = performance.now();
    });

    // Second: the small player in the corner starts the next video without asking for a
    // page. In a tab nobody is looking at it does so at once, with no countdown to cancel.
    // So a video that loads after the end, when neither the person nor a request that was
    // let through asked for it, is paused as it starts. Only for a moment, so that a media
    // key can still start it. An ad in one of the person's lists plays: the list waits for it.
    let endedAt = -Infinity;
    let loadedAt = -Infinity; // when a video loaded that nobody asked for
    const nobodyAsked = () => endedAt > Math.max(askedAt, lastAction);
    const inOwnList = () => Boolean(listType()) && !hooks.mix.test(listType());
    const onPlayer = (types, act) => on(types, (event) => {
      if (event.target.matches?.(hooks.video)) act(event.target);
    });
    onPlayer('ended', () => {
      if (!adShowing()) endedAt = performance.now();
    });
    onPlayer('loadstart', () => {
      loadedAt = nobodyAsked() ? performance.now() : -Infinity;
    });
    onPlayer(['play', 'playing'], (video) => {
      if (performance.now() - loadedAt > HOLD_FOR || !nobodyAsked() || !settings.isOn('autoplay')) return;
      if (!(adShowing() && inOwnList())) video.pause();
    });

    // Third: press the countdown's own Cancel, so that YouTube does not even try.
    let looking;
    on('ended', () => {
      window.clearInterval(looking);
      if (!settings.isOn('autoplay')) return;
      let looks = 0;
      looking = window.setInterval(safely(() => {
        const done = player()?.classList.contains(hooks.countdownCancelled);
        if (done || !hasEnded() || ++looks > LOOKS) return window.clearInterval(looking);
        const countdown = document.querySelector(hooks.countdown);
        // Its own inline style says whether it is open; hide.css hides it either way.
        if (!countdown || countdown.style.display === 'none') return;
        (countdown.querySelector(hooks.countdownCancel) || countdown.querySelector(hooks.countdownClose))?.click();
      }), LOOK_EVERY);
    });
    return settings;
  }

  if (typeof document !== 'undefined') {
    const settings = start(root.YTB, root, root.chrome?.storage, root.NOTICE?.follow);
    root.NOTICE?.attend(settings).catch(() => {});
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { shortsId, shortsTabPlace, isAutoplay, followSettings, start };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
