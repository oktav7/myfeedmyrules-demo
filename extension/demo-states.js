// DEMO ONLY. Puts the saved values as they are at each point of a person's way.
globalThis.DEMO = {
  states: ['trial', 'free', 'paused', 'paid', 'ended'],
  async go(state) {
    const { DAY, dayOf } = globalThis.PLAN;
    const { sync, local } = chrome.storage;
    const now = Date.now();
    const since = state === 'trial' ? now : now - 8 * DAY;
    const usedUp = state === 'paused' || state === 'ended';
    const hasKey = state === 'paid' || state === 'ended';
    await sync.remove('license');
    await local.remove(['check', 'told', 'used']); // the cards may show again
    await Promise.all([sync.set({ since }), local.set({ since })]);
    if (usedUp) await local.set({ used: { day: dayOf(now), slots: 360 } });
    if (hasKey) {
      await local.set({ check: { of: now, next: now + DAY, ended: state === 'ended' } });
      await sync.set({ license: { key: 'DEMO', activation: 'demo-place', at: now } });
    }
  },
};
