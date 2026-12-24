// Everything this extension hides, in one list.
//
// The stylesheet (hide.css), the popup's rows, the unit tests and the live
// test runs are all produced from this file. When YouTube changes its pages,
// this is the one place to fix. After an edit, run: bun tools/build-css.js
//
// item.id      the settings key, and part of the attribute that reveals the item
// item.label   the words the popup shows
// item.hide    what to hide, one entry per selector:
//                selector  CSS, keyed on YouTube's page attributes and link addresses.
//                          One selector, no list: a comma only inside :is(), :has() or :not()
//                what      plain words: what this selector hides
//                on        the kinds of page it appears on: home, search, watch,
//                          shorts, channel, subscriptions, or any
//                unproven  true when no live run has shown it hidden yet: a guard for a form
//                          YouTube rarely serves, or never did while we looked. Harmless
//                places    see the Shorts tab
//
// hooks holds what the content script needs to know of YouTube's pages. They hide nothing.

(function (root) {
  // The links that identify "Explore" and "More from YouTube". Any one is enough.
  const EXPLORE_LINKS = [
    'a[href^="/gaming"]',
    'a[href^="/podcasts"]',
    'a[href^="/playables"]',
    'a[href^="/feed/storefront"]', // Movies & TV
    'a[href^="/feed/trending"]',
    'a[href^="/feed/explore"]',
    'a[href="/premium"]',
    'a[href^="https://music.youtube.com"]',
    'a[href^="https://www.youtubekids.com"]',
    'a[href="/channel/UC-9-kyTW8ZkZNDHQJ6FgpwQ"]', // Music
    'a[href="/channel/UC4R8DWoMoI7CAwX8_LjQHig"]', // Live
  ].join(', ');

  // A menu group that also holds one of these is never hidden whole.
  const KEPT_LINKS = [
    'a[href="/"]',
    'a[href^="/feed/history"]',
    'a[href^="/feed/you"]',
    'a[href^="/feed/playlists"]',
    'a[href^="/playlist"]', // Watch later and Liked videos too
    'a[href^="/feed/subscriptions"]',
    'a[href^="/feed/channels"]',
  ].join(', ');

  // A playlist that holds only Shorts may be one of your own lists, so it stays.
  const NOT_IN_A_PLAYLIST = ':not(ytd-browse[page-subtype="playlist"] *)';

  // A batch of search results with Shorts and no video, playlist or channel.
  const ONLY_SHORTS = 'ytd-item-section-renderer:has(a[href^="/shorts/"]):not(:has(a[href^="/watch"], a[href^="/playlist"], ytd-channel-renderer))';

  const YTB = {
    master: { id: 'enabled', label: 'Hide distractions on YouTube' },
    items: [
      {
        id: 'home',
        label: 'Home feed',
        hide: [
          // Drawn by YouTube's first HTML, before its app exists and outside it, then
          // removed: only a stylesheet that is there from the start can catch it.
          {
            selector: '#home-page-skeleton',
            what: 'the grey placeholder cards while the home page loads',
            on: ['home'],
          },
          {
            selector: 'ytd-browse[page-subtype="home"]',
            what: 'the whole home page: feed, topic chips, Shorts shelves',
            on: ['home'],
          },
          // These two addresses turn into the home page but keep their own mark, so the
          // rule above does not reach them.
          {
            selector: 'ytd-browse[page-subtype="trending"]',
            what: 'the home feed when it is opened at /feed/trending',
            on: ['home'],
          },
          {
            selector: 'ytd-browse[page-subtype="explore"]',
            what: 'the home feed when it is opened at /feed/explore',
            on: ['home'],
          },
        ],
      },
      {
        id: 'shorts',
        label: 'Shorts',
        hide: [
          // This entry has no link and its only name is a visible word. So: an entry in
          // the same list as Home, after it, with no link and no id.
          {
            selector: 'ytd-guide-entry-renderer:has(> a[href="/"]) ~ ytd-guide-entry-renderer:not([id]):has(> a:not([href]))',
            what: 'Shorts in the left menu',
            on: ['any'],
          },
          // In the small menu it does have a link. The full menu is covered too, in case
          // YouTube gives that entry a link again.
          {
            selector: ':is(ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer):has(> a[href^="/shorts"])',
            what: 'Shorts in the small left menu',
            on: ['any'],
          },
          // By the links inside, because some of these shelves do not say "Shorts" at all.
          {
            selector: 'ytd-search grid-shelf-view-model:has(a[href^="/shorts/"])',
            what: 'a shelf of Shorts in search results',
            on: ['search'],
          },
          // The element is the same as for a normal video. Only the link tells them apart.
          {
            selector: 'ytd-search ytd-video-renderer:has(a#thumbnail[href^="/shorts/"])',
            what: 'a single Short among the search results',
            on: ['search'],
          },
          {
            selector: 'ytd-browse[page-subtype="channels"] ytd-video-renderer:has(a#thumbnail[href^="/shorts/"])',
            what: "a single Short among the results of a channel's own search",
            on: ['channel'],
          },
          // Matters when the added shelves are shown and Shorts are not.
          {
            selector: 'ytd-search ytd-grid-video-renderer:has(a[href^="/shorts/"])',
            what: 'a Short inside another shelf in search results',
            on: ['search'],
          },
          // sp=EgIQCQ is the filter's code in the address, the same in every language.
          {
            selector: 'ytd-search-filter-renderer:has(a[href*="sp=EgIQCQ"])',
            what: '"Shorts" in the search filters window',
            on: ['search'],
          },
          // When each new batch of results is hidden, the load-more mark never leaves the
          // screen and YouTube loads without end: 18 requests in 12 seconds after a press on
          // the Shorts chip. So the mark goes after three such batches in a row. One is not
          // enough: "funny shorts" starts with a batch of only Shorts, and its videos follow.
          {
            selector: 'ytd-search ' + ONLY_SHORTS + ' + ' + ONLY_SHORTS + ' + ' + ONLY_SHORTS + ' + ytd-continuation-item-renderer',
            what: 'the load-more mark under results that are only Shorts',
            on: ['search'],
          },
          // The same in a channel's own search. There every result is a section of its own, thirty
          // to a batch, so it is three batches without one video. Without this: 13 requests in
          // 10 seconds with nothing touched, on a channel that makes only Shorts.
          {
            selector: 'ytd-browse[page-subtype="channels"] #contents:has(> ytd-item-section-renderer:nth-child(90)):not(:has(> ytd-item-section-renderer a[href^="/watch"])) > ytd-continuation-item-renderer',
            what: "the load-more mark under a channel's own search that finds only Shorts",
            on: ['channel'],
          },
          {
            selector: 'ytd-reel-shelf-renderer',
            what: 'a shelf of Shorts',
            on: ['any'],
          },
          // The item itself, because ordinary shelves mix Shorts with videos. One of these
          // two elements wraps the other; both names, in case one goes.
          {
            selector: 'ytm-shorts-lockup-view-model-v2' + NOT_IN_A_PLAYLIST,
            what: 'a single Short in any shelf',
            on: ['any'],
          },
          {
            selector: 'ytm-shorts-lockup-view-model' + NOT_IN_A_PLAYLIST,
            what: 'a single Short in any shelf, its inner part',
            on: ['any'],
          },
          // The newer Shorts item is another element. This is the ordinary one, seen on
          // hashtag pages, where only the link says that it is a Short.
          {
            selector: 'ytd-rich-item-renderer:has(ytd-rich-grid-media a[href^="/shorts/"])' + NOT_IN_A_PLAYLIST,
            what: 'a single Short among ordinary videos',
            on: ['channel', 'home'],
          },
          // Whole, not cell by cell: its cells are the same element as ordinary videos.
          {
            selector: 'ytd-rich-grid-renderer[is-shorts-grid]' + NOT_IN_A_PLAYLIST,
            what: 'the grid of a Shorts tab',
            on: ['channel'],
          },
          {
            selector: 'ytd-shorts',
            what: 'the Shorts player',
            on: ['shorts'],
          },
          // YouTube draws this one before its app exists, outside it. Never without
          // .shorts: a normal video starts in body > #player too.
          {
            selector: 'body > #player.shorts',
            what: 'the Shorts player while its page loads',
            on: ['shorts'],
          },
          {
            selector: 'ytd-item-section-renderer:has(> #contents > ytd-reel-shelf-renderer:only-child)',
            what: 'the empty section around a shelf of Shorts',
            on: ['channel'],
          },
          {
            selector: 'ytd-rich-shelf-renderer[is-shorts]',
            what: 'a shelf of Shorts in the home feed',
            on: ['home', 'subscriptions'],
          },
          // The tab has no link, only a visible word, and the word changes with the
          // language. So the script finds the tab by its address in YouTube's page data
          // and writes its place in the row on <html>; `places` gives the stylesheet one
          // rule per place. Those rules match nothing until the script has run, so they
          // are kept out of `selector`, which stays a check that works on a plain page:
          // the English word, and the fallback when the script fails.
          {
            selector: 'ytd-tabbed-page-header yt-tab-shape[tab-title="Shorts"]',
            what: 'the Shorts tab of a channel',
            on: ['channel'],
            places: {
              count: 12,
              selector: (n) => 'ytd-tabbed-page-header yt-tab-shape:nth-child(' + n + ')',
            },
          },
        ],
      },
      {
        id: 'subscriptions',
        label: 'Subscriptions feed',
        hide: [
          {
            selector: 'ytd-browse[page-subtype="subscriptions"]',
            what: 'the Subscriptions page',
            on: ['subscriptions'],
          },
          // Signed in, the same entry can be the title over the subscribed channels. The channels
          // stay, so their title does too: hooks.channelsTitle takes its link away.
          {
            selector: 'ytd-guide-entry-renderer:not(ytd-guide-collapsible-section-entry-renderer #header-entry):has(> a[href^="/feed/subscriptions"])',
            what: 'Subscriptions in the left menu',
            on: ['any'],
          },
          // Nobody to list, so the title is only a link to the hidden feed: the group goes whole.
          {
            selector: 'ytd-guide-collapsible-section-entry-renderer:has(#header-entry > a[href^="/feed/subscriptions"]):not(:has(#section-items > *))',
            what: 'Subscriptions in the left menu, with no channels under it',
            on: ['any'],
            unproven: true,
          },
          {
            selector: 'ytd-mini-guide-entry-renderer:has(> a[href^="/feed/subscriptions"])',
            what: 'Subscriptions in the small left menu',
            on: ['any'],
          },
        ],
      },
      {
        id: 'explore',
        label: 'Explore, Trending and More',
        hide: [
          // YouTube has two left menus. This is the one most visitors get: a folded group.
          {
            selector: 'ytd-guide-collapsible-section-entry-renderer:has(' + EXPLORE_LINKS + '):not(:has(' + KEPT_LINKS + '))',
            what: 'the "More" group in the left menu',
            on: ['any'],
          },
          // The classic menu. Few visitors get it: this found both its sections for two of
          // them, but it never came up with the extension loaded.
          {
            selector: 'ytd-guide-section-renderer:has(' + EXPLORE_LINKS + '):not(:has(' + KEPT_LINKS + '))',
            what: 'the Explore and More from YouTube sections in the classic left menu',
            on: ['any'],
            unproven: true,
          },
          // A bare # link. Only the last entry, so that You is safe if it ever gets one.
          {
            selector: 'ytd-mini-guide-entry-renderer:last-of-type:has(> a[href="#"])',
            what: '"More" in the small left menu',
            on: ['any'],
          },
          // It opens outside the menu, so it needs its own rule.
          {
            selector: 'tp-yt-iron-dropdown:has(yt-sheet-view-model a[href^="https://music.youtube.com"])',
            what: 'the list that opens from "More" in the small left menu',
            on: ['any'],
          },
        ],
      },
      {
        id: 'suggestions',
        label: 'Suggested videos, Mix lists and end screens',
        hide: [
          // By its id alone: it moves between two parents with the window's width.
          {
            selector: '#related',
            what: 'suggested videos beside or under the video',
            on: ['watch'],
          },
          {
            selector: '.ytp-ce-element',
            what: 'the cards over the last seconds of a video',
            on: ['watch'],
          },
          {
            selector: '.ytp-ce-hide-button-container',
            what: 'the button that hides those cards',
            on: ['watch'],
          },
          // In a normal window too, whatever its name says.
          {
            selector: '.ytp-fullscreen-grid',
            what: 'the grid of videos after the end, and "More videos" in full screen',
            on: ['watch'],
          },
          {
            selector: '.html5-endscreen',
            what: 'the older grid of videos after the end',
            on: ['watch'],
            unproven: true,
          },
          {
            selector: '.ytp-autonav-endscreen-countdown-overlay',
            what: 'the "Up next" countdown',
            on: ['watch'],
          },
          // RD starts the id of a Mix, the endless list YouTube fills by itself. RDCL starts
          // the id of a fixed playlist from YouTube Music, which a person can save: it stays.
          {
            selector: 'ytd-playlist-panel-renderer[playlist-type^="RD"]:not([playlist-type="RDCL"])',
            what: 'the list of a Mix beside the video',
            on: ['watch'],
          },
        ],
      },
      {
        id: 'autoplay',
        label: 'Autoplay of the next video',
        hide: [
          // The stopping is done by the script. The switch would only mislead.
          {
            selector: '.ytp-autonav-toggle',
            what: "the player's own autoplay switch",
            on: ['watch'],
          },
        ],
      },
      {
        id: 'comments',
        label: 'Comments',
        hide: [
          {
            selector: 'ytd-comments',
            what: 'the comments under a video',
            on: ['watch'],
          },
          {
            selector: 'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-comments-section"]',
            what: 'the comments panel beside a video',
            on: ['watch'],
          },
          // By its place: like, dislike, share and more are other elements.
          {
            selector: '.ytp-fullscreen-quick-actions yt-player-quick-action-buttons > toggle-button-view-model',
            what: 'the comments button in full screen',
            on: ['watch'],
          },
          {
            selector: '#comments-leave-behind',
            what: 'a place YouTube reserves for a comments teaser',
            on: ['watch'],
            unproven: true,
          },
          {
            selector: 'ytd-watch-metadata #comment-teaser',
            what: 'another place reserved for a comments teaser',
            on: ['watch'],
            unproven: true,
          },
        ],
      },
      {
        id: 'search',
        label: 'Extra shelves and cards in search results',
        hide: [
          // Everything here starts at ytd-search: channel pages use the same shelves.
          {
            selector: 'ytd-search ytd-shelf-renderer',
            what: 'a shelf YouTube adds, such as "Latest from" or "Top news"',
            on: ['search'],
          },
          {
            selector: 'ytd-search yt-official-card-view-model horizontal-shelf-view-model',
            what: "the row of mixes in a music artist's card",
            on: ['search'],
          },
          // The column, not only the card in it, so that the results use the width.
          {
            selector: 'ytd-search ytd-secondary-search-container-renderer:has(ytd-universal-watch-card-renderer)',
            what: 'the column with a channel or game card beside the results',
            on: ['search'],
          },
          {
            selector: 'ytd-search grid-shelf-view-model:not(:has(a[href^="/shorts/"]))',
            what: 'a shelf of videos in the newer style',
            on: ['search'],
            unproven: true,
          },
          // These two only directly in the list. Deeper down the same elements hold the
          // chapters of a normal video, and parts of the artist's card.
          {
            selector: 'ytd-search ytd-item-section-renderer > #contents > ytd-horizontal-card-list-renderer',
            what: 'a row of cards such as "People also search for"',
            on: ['search'],
            unproven: true,
          },
          {
            selector: 'ytd-search ytd-item-section-renderer > #contents > horizontal-shelf-view-model',
            what: 'a row of videos in the newer style',
            on: ['search'],
            unproven: true,
          },
        ],
      },
    ],

    hooks: {
      // YouTube moves between pages without a reload and announces each step.
      navigate: 'yt-navigate', // someone asks for another page: a click, or the player at the end
      navigateStart: 'yt-navigate-start', // the move begins; its detail names the new address
      navigateFinish: 'yt-navigate-finish', // the page is there, the first one too
      pageData: ['yt-page-data-fetched', 'yt-navigate-finish'], // both carry the new page's data

      // What YouTube's own links send with `navigate` to open a video, and who hears it.
      app: 'ytd-app',
      watchRequest: (videoId) => ({
        endpoint: {
          commandMetadata: { webCommandMetadata: { url: '/watch?v=' + videoId, webPageType: 'WEB_PAGE_TYPE_WATCH', rootVe: 3832 } },
          watchEndpoint: { videoId },
        },
      }),

      // The title over the subscribed channels, which YouTube links to the Subscriptions feed;
      // the group it stands in; and the arrow beside it, which folds the group.
      channelsTitle: 'ytd-guide-collapsible-section-entry-renderer #header-entry > a[href^="/feed/subscriptions"]',
      menuGroup: 'ytd-guide-collapsible-section-entry-renderer',
      menuGroupFold: '#expander-collapser-button',

      shortsVideo: '#shorts-player video', // the Shorts player has a video of its own

      player: '#movie_player',
      playerEnded: 'ended-mode', // class on the player: the video is over
      adShowing: 'ad-showing', // class on the player: an ad is playing
      video: '#movie_player video',

      // At the end of a single video the player counts down to YouTube's next pick.
      countdown: '.ytp-autonav-endscreen-countdown-overlay',
      countdownCancel: '.ytp-autonav-endscreen-upnext-cancel-button',
      countdownClose: '.ytp-autonav-endscreen-upnext-header-close-button', // another design of the same
      countdownCancelled: 'ytp-autonav-endscreen-cancelled-state', // class on the player: it worked

      // The element that asks for the next item of a list, a Mix included.
      listPlayer: 'yt-playlist-manager',
      listPanel: 'ytd-playlist-panel-renderer[playlist-type]',
      listType: 'playlist-type', // attribute on the panel: how the list's id starts
      mix: /^RD(?!CL)/, // how the id of a Mix starts; RDCL is a fixed playlist
    },

    // Attributes on <html>. With none set, every selector above hides: the script
    // only reveals. One exception: it also points at the Shorts tab, which has no
    // mark of its own where YouTube does not call it "Shorts".
    attr: {
      loaded: 'data-ytb',
      masterOff: 'data-ytb-off',
      show: (id) => 'data-ytb-show-' + id,
      shortsTab: 'data-ytb-shorts-tab', // the place of the Shorts tab in its row, from 1
    },

    // Saved settings are flat keys, true or false. Anything but false,
    // a missing key included, means hidden.
    isHidden: (settings, id) => !settings || settings[id] !== false,
  };

  root.YTB = YTB;
  if (typeof module !== 'undefined' && module.exports) module.exports = YTB;
})(typeof globalThis !== 'undefined' ? globalThis : this);
