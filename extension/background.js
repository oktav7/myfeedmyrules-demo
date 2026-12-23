// Wakes up only when the page or the popup asks something about the license, so that an
// answer is kept even when the popup closes first. See license.js for what it may send.

importScripts('config.js', 'plan.js', 'license.js', 'demo-seller.js', 'demo-states.js');

// DEMO ONLY: starts in the free week, as the real one does, and opens the demo's page.
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason !== 'install') return;
  await DEMO.go('trial');
  chrome.runtime.openOptionsPage();
});

(function ({ chrome, CONFIG, PLAN, LICENSE, fetch }) {
  const license = LICENSE.createLicense({
    CONFIG, PLAN, storage: chrome.storage, fetch: (...request) => fetch(...request),
  });

  chrome.runtime.onMessage.addListener((message, sender, answer) => {
    // A page may ask for the daily check. Everything else comes from the popup.
    const fromPopup = sender.id === chrome.runtime.id && Boolean(sender.url?.startsWith(chrome.runtime.getURL('')));
    const act = {
      check: () => license.check(fromPopup && message.now === true),
      activate: () => fromPopup && license.activate(message.key),
      remove: () => fromPopup && license.remove(),
    }[PLAN.isSelling(CONFIG) ? message?.type : ''];
    if (!act) return undefined;
    Promise.resolve(act()).then(answer, () => answer({ problem: 'offline' }));
    return true; // the answer comes later
  });
})(globalThis);
