// The only file that talks to the network, and it talks to one address: Polar, the seller.
// It does so only for a person who has entered a license key, and sends
// the key, the ids of this product and this browser's place on the key. Never what is
// watched, searched or hidden.
//
// Someone who pays must not lose what they paid for by accident. So only one answer ends a
// license: Polar's own "this key is not valid". Everything else counts as no answer.
// No Polar-Version is sent: Polar removes each version after some months, and a request that
// names a removed one gets a 404 as well.
//
// In this demo nothing is sent at all: demo-seller.js answers in Polar's place.

(function (root) {
  const HOUR = 60 * 60 * 1000;
  const DAY = 24 * HOUR;
  const WAIT = 15 * 1000; // ms before an answer counts as none

  function createLicense({ CONFIG, PLAN, storage, fetch, now = Date.now }) {
    // Answers { said }: 'yes', 'no' (Polar does not know this key, or it is not valid any more),
    // 'refused', 'malformed' or 'nothing'. After a new activation also its id and what the key is for.
    async function ask(call, body) {
      try {
        const answer = await fetch(CONFIG.api + call, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ organization_id: CONFIG.organization, ...body }),
          credentials: 'omit',
          cache: 'no-store',
          referrerPolicy: 'no-referrer',
          signal: AbortSignal.timeout(WAIT),
        });
        // Polar's answer also names the buyer. That is dropped here.
        const data = await answer.json().catch(() => null); // deactivate answers with nothing
        const { status } = answer;
        if (status === 404 && data?.error === 'ResourceNotFound') return { said: 'no' };
        if (status === 403 && data?.error === 'NotPermitted') return { said: 'refused' };
        if (status === 422) return { said: 'malformed' };
        if (status === 200 && data?.id) return { said: 'yes', id: data.id, benefit: data.license_key?.benefit_id };
      } catch {
        // Nobody answered.
      }
      return { said: 'nothing' };
    }

    const saved = async () => (await storage.sync.get(['license'])).license;
    const isValid = ({ key, activation }) => ask('validate', { key, benefit_id: CONFIG.benefit, activation_id: activation });

    async function keep(key, activation) {
      const at = now();
      await storage.local.set({ check: { of: at, next: at + DAY } });
      await storage.sync.set({ license: { key, activation, at } });
      return { ok: true };
    }

    // Someone entered a key. Takes one of its places for this browser, unless it has one.
    // Answers { ok: true } or { problem }: 'unknown', 'refused' or 'offline'.
    async function activate(entered) {
      const key = String(entered ?? '').trim();
      if (!key) return { problem: 'unknown' };

      // The same key again, or a new one for the same purchase: the place stays.
      const before = await saved();
      if (before?.activation) {
        const { said } = await isValid({ key, activation: before.activation });
        if (said === 'yes') return keep(key, before.activation);
        if (said === 'nothing') return { problem: 'offline' };
      }

      const { said, id, benefit } = await ask('activate', { key, label: 'Browser added ' + PLAN.dayOf(now()) });
      if (said === 'no' || said === 'malformed') return { problem: 'unknown' };
      if (said === 'refused') return { problem: 'refused' }; // ended, or every place is taken
      if (said === 'nothing') return { problem: 'offline' };
      const giveBack = () => ask('deactivate', { key, activation_id: id });
      if (benefit !== CONFIG.benefit) {
        await giveBack();
        return { problem: 'unknown' }; // a key for something else
      }
      try {
        await keep(key, id);
      } catch (error) {
        await giveBack();
        throw error;
      }
      if (before?.activation) await ask('deactivate', { key: before.key, activation_id: before.activation });
      return { ok: true };
    }

    // Is the license still good? Asks at most once a day, unless told to ask now.
    // Answers 'good', 'ended', 'offline' or undefined when there was nothing to ask.
    let asking = null;
    function check(askNow = false) {
      asking ||= look(askNow).finally(() => { asking = null; });
      return asking;
    }

    async function look(askNow) {
      const license = await saved();
      if (!license?.key) return undefined;
      const { check: last } = await storage.local.get(['check']);
      if (!askNow && !PLAN.isCheckDue(license, last, now())) return undefined;

      const { said } = await isValid(license);
      const of = license.at;
      if ((await saved())?.at !== of) return undefined; // removed or replaced meanwhile

      if (said === 'yes') {
        await storage.local.set({ check: { of, next: now() + DAY } });
        return 'good';
      }
      if (said === 'no') {
        await storage.local.set({ check: { of, next: now() + DAY, ended: true } });
        return 'ended';
      }
      // What was true stays true, and the next try is in an hour. Days in which nobody asked,
      // because YouTube was not opened, are no days of silence: then it starts again.
      const before = PLAN.checkOf(license, last);
      const goesOn = before?.silent && now() - before.next < DAY;
      await storage.local.set({ check: { ...before, of, next: now() + HOUR, silent: goesOn ? before.silent : now() } });
      return 'offline';
    }

    // Forgets the key, here and wherever Chrome sync has carried it, and gives its place back.
    async function remove() {
      const license = await saved();
      await storage.sync.remove('license');
      await storage.local.remove('check');
      if (license?.activation) await ask('deactivate', { key: license.key, activation_id: license.activation });
      return { ok: true };
    }

    return { activate, check, remove };
  }

  root.LICENSE = { createLicense };
  if (typeof module !== 'undefined' && module.exports) module.exports = { createLicense };
})(typeof globalThis !== 'undefined' ? globalThis : this);
