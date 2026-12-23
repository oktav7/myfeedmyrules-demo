// DEMO ONLY. The page with the five buttons.
const buttons = [...document.querySelectorAll('button[data-state]')];
const plan = PLAN.followPlan({ CONFIG, storage: chrome.storage, changed: () => show() });
function show() {
  const { state, lapsed } = plan.where();
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.state === (lapsed ? 'ended' : state)));
}
for (const button of buttons) button.addEventListener('click', () => DEMO.go(button.dataset.state));
