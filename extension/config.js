// Everything about the paid version that is a name, a number, a price or an address.
//
// Nothing is for sale until checkout, portal, organization and benefit are filled in. Until
// then the whole extension is free for everyone, with no limit and no word about paying:
// a version that cannot take a payment must never shut anybody out.

(function (root) {
  const CONFIG = {
    name: 'My Feed My Rules', // the manifest says the same; a test compares them

    fullDays: 7, // from the first visit to YouTube: everything on, nothing asked
    freeMinutes: 60, // after that: free minutes a day, for as long as the person likes

    price: { year: 'US$19.99', month: 'US$3.99', once: 'US$39' }, // words only: the checkout charges what Polar has
    places: 5, // browsers on one key; the same, words only

    // DEMO ONLY: stand-ins for the four values from Polar, the seller. Nothing can be bought here.
    checkout: 'https://myfeedmyrules.com/#price', // the checkout link, with all three products in it
    portal: 'https://myfeedmyrules.com/#questions', // where someone who paid finds the key, changes the card or cancels
    organization: 'demo',
    benefit: 'demo',

    api: 'https://demo.invalid/', // no such address: demo-seller.js answers instead
  };

  root.CONFIG = CONFIG;
  if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG;
})(typeof globalThis !== 'undefined' ? globalThis : this);
