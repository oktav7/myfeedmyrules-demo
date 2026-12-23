// Where a person stands: in the free first days, in the free time of the day, paused, or
// paid. Used by the page, the popup and the background script. Sends nothing.
//
// What is saved, and where:
//   sync   since    when YouTube was first opened with the extension, in ms
//          license  { key, activation, at }, once someone has paid. at: when it was entered
//   local  since    the same again, so that losing one of the two changes nothing
//          used     { day, slots, last }: today's free time, in slots of ten seconds. last: the
//                   slot of the hour counted last, so that nothing says when someone watched
//          check    { of, next, ended, silent }: the last look at the license. of: its at;
//                   next: when to look again; silent: the first try nobody has answered
//          told     { free, paused }: which notices were closed
//
// Whatever is unknown counts in the person's favor: everything stays hidden, nothing is asked.

(function (root) {
  const SLOT = 10 * 1000;
  const DAY = 24 * 60 * 60 * 1000;
  const TRUST = 14 * DAY; // how long a license stays good while we ask and nobody answers
  const HOUR_OF_SLOTS = 360;
  const SYNC = ['since', 'license'];
  const LOCAL = ['since', 'used', 'check', 'told'];

  const isSelling = ({ checkout, portal, organization, benefit }) => Boolean(checkout && portal && organization && benefit);

  // The day on the person's own clock, such as 2026-12-22.
  function dayOf(ms) {
    const date = new Date(ms);
    const two = (n) => String(n).padStart(2, '0');
    return [date.getFullYear(), two(date.getMonth() + 1), two(date.getDate())].join('-');
  }

  // saved: { sync, local }. Answers with a state:
  //   open     nothing is for sale: no limit, and no word about paying
  //   trial    the free first days; ends: when they are over, in ms
  //   free     free time left today; left: minutes, rounded up
  //   paused   today's free time is used up
  //   paid     no limit
  // lapsed: there is a license, but it does not count any more: 'ended' or 'unreachable'.
  function standing(CONFIG, { sync, local }, now) {
    if (!isSelling(CONFIG)) return { state: 'open' };

    let lapsed;
    if (sync.license?.key) {
      const check = checkOf(sync.license, local.check);
      if (check?.ended) lapsed = 'ended';
      else if (check?.silent && check.next - check.silent > TRUST) lapsed = 'unreachable'; // two weeks of tries
      else return { state: 'paid' };
    }

    const starts = [sync.since, local.since].filter(Number.isFinite);
    const ends = (starts.length ? Math.min(...starts) : now) + CONFIG.fullDays * DAY;
    if (now < ends) return { state: 'trial', ends, lapsed };

    const slots = local.used?.day === dayOf(now) ? local.used.slots : 0;
    const left = CONFIG.freeMinutes - (slots * SLOT) / 60000;
    return left > 0 ? { state: 'free', left: Math.ceil(left), lapsed } : { state: 'paused', lapsed };
  }

  // What the last look said, if it was about this license. A new one may arrive from another
  // computer at any time, and what was true of the old one says nothing about it.
  const checkOf = (license, check) => (check && check.of === license.at ? check : undefined);

  // Is it time to look at the license again? Also when the saved time makes no sense,
  // because the clock was changed.
  function isCheckDue(license, saved, now) {
    const check = checkOf(license, saved);
    return !check || !(now < check.next) || check.next - now > DAY;
  }

  // Reads what is saved, follows every change, and counts.
  // `changed` runs once the first read has answered or failed, and after each change.
  function followPlan({ CONFIG, storage, now = Date.now, changed = () => {} }) {
    const saved = { sync: {}, local: {} };
    const keys = { sync: SYNC, local: LOCAL };
    let known = false;

    const where = () => (known ? standing(CONFIG, saved, now()) : { state: 'open' });

    async function read() {
      try {
        const [sync, local] = await Promise.all([storage.sync.get(SYNC), storage.local.get(LOCAL)]);
        saved.sync = { ...sync, ...saved.sync }; // a change that came in meanwhile is newer
        saved.local = { ...local, ...saved.local };
        known = true;
      } catch {
        // Not known, so nothing is limited.
      }
      changed();
    }

    function follow(changes, area) {
      const mine = (keys[area] || []).filter((key) => key in changes);
      for (const key of mine) saved[area][key] = changes[key].newValue;
      if (mine.length) changed();
    }

    // The free days start here, once. Both copies are kept: the older one counts.
    async function begin() {
      if (!known) return;
      const starts = [saved.sync.since, saved.local.since].filter(Number.isFinite);
      const since = starts.length ? Math.min(...starts) : now();
      if (saved.sync.since !== since) await storage.sync.set({ since });
      if (saved.local.since !== since) await storage.local.set({ since });
    }

    // One more slot of today's free time. Every open tab may call this: a slot has a number
    // on the clock, and two tabs in the same slot write the same thing.
    async function count() {
      if (where().state !== 'free') return;
      const last = Math.floor(now() / SLOT) % HOUR_OF_SLOTS;
      const day = dayOf(now());
      const { used } = await storage.local.get(['used']); // another tab may have counted
      const slots = used?.day === day ? used.slots : 0;
      if (used?.last !== last) await storage.local.set({ used: { day, slots: slots + 1, last } });
    }

    // A notice was closed: the one about the free days for good, the one about the pause for today.
    const tell = (kind) => storage.local.set({ told: { ...saved.local.told, [kind]: dayOf(now()) } });
    function isTold(kind) {
      const day = saved.local.told?.[kind];
      return kind === 'free' ? Boolean(day) : day === dayOf(now());
    }

    let ready = Promise.resolve();
    if (isSelling(CONFIG)) {
      try {
        storage.onChanged.addListener(follow);
      } catch {
        // No storage: the read below fails too, and nothing is limited.
      }
      ready = read();
    }

    return {
      ready,
      where,
      begin,
      count,
      tell,
      isTold,
      isPaused: () => where().state === 'paused',
      isCheckDue: () => known && Boolean(saved.sync.license?.key) && isCheckDue(saved.sync.license, saved.local.check, now()),
    };
  }

  // The checkout, told where the click came from: 'notice' or 'popup'. Nothing else is told.
  function checkoutLink(CONFIG, place) {
    const link = new URL(CONFIG.checkout);
    link.searchParams.set('utm_source', 'extension');
    link.searchParams.set('utm_content', place);
    return link.href;
  }

  const PLAN = { SLOT, DAY, TRUST, isSelling, dayOf, standing, checkOf, isCheckDue, followPlan, checkoutLink };
  root.PLAN = PLAN;
  if (typeof module !== 'undefined' && module.exports) module.exports = PLAN;
})(typeof globalThis !== 'undefined' ? globalThis : this);
