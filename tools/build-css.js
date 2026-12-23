// Writes extension/hide.css from extension/selectors.js. Run: bun tools/build-css.js
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');
const YTB = require('../extension/selectors.js');

const OUT = join(__dirname, '../extension/hide.css');

// One rule per selector: a browser drops a whole rule when one selector in it is invalid.
const rule = (selector) => `${selector} { display: none !important; }`;

function buildCss({ items, attr }) {
  const lines = [
    '/* Written by tools/build-css.js from selectors.js. Do not edit it here.',
    '   Everything is hidden until the script puts an attribute on <html> that says otherwise.',
    '   Only the Shorts tab needs the script, where YouTube does not call it "Shorts". */',
  ];
  for (const item of items) {
    const hidden = `html:not([${attr.masterOff}]):not([${attr.show(item.id)}])`;
    lines.push('', '', `/* ===== ${item.label} ===== */`);
    for (const { selector, what, places } of item.hide) {
      lines.push('', `/* ${what} */`, rule(`${hidden} ${selector}`));
      for (let n = 1; places && n <= places.count; n++) {
        lines.push(rule(`${hidden}[${attr.shortsTab}="${n}"] ${places.selector(n)}`));
      }
    }
  }
  return lines.join('\n') + '\n';
}

if (require.main === module) {
  writeFileSync(OUT, buildCss(YTB));
  console.log('Wrote ' + OUT);
}
module.exports = { buildCss, OUT };
