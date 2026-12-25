# My Feed My Rules: the demo

A Chrome extension that takes YouTube™ down to what you came for: search, the video you opened and your own lists. No home feed, no Shorts, no suggested videos, no comments, and no next video that starts by itself.

![The same YouTube video page before and after: with the extension, the suggested videos and comments are gone](images/before-after.png)

This is the whole product with one part replaced: the seller. Here the key `DEMO` unlocks it, nothing can be bought, and the extension sends nothing anywhere. The version for everyone is in the [Chrome Web Store](https://chromewebstore.google.com/detail/hpdcobeiidindlfdnklmlaonlfkallob). Website: https://myfeedmyrules.com

## Install it with your AI agent

Paste this into Claude Code, Codex, Cursor, or any chat that can open links:

```text
Help me install this Chrome extension. Read the README, then follow its section "For AI agents":
https://github.com/oktav7/myfeedmyrules-demo
```

The agent can fetch the files and tell you what to click. The clicks in Chrome stay yours.

## Install it yourself

1. Get the files: [download the ZIP](https://github.com/oktav7/myfeedmyrules-demo/archive/refs/heads/main.zip) and unpack it, or run:

   ```bash
   git clone https://github.com/oktav7/myfeedmyrules-demo.git
   ```

   Put the folder where it can stay: Chrome runs the extension from there.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode**, top right, and leave it on: without it Chrome switches this extension off the next time it starts.
4. Click **Load unpacked**, top left, and choose the folder named `extension` inside the one you downloaded.
5. A page opens that says "My Feed My Rules is on". Open YouTube, and reload any YouTube tab that was already open.
6. To keep it on: click the puzzle piece at the top right of Chrome, then **DEMO My Feed My Rules**, then **I have a key**. Type `DEMO` and press **Unlock**.

**It worked when** youtube.com shows the search box and no videos, and the extension's popup says "On all day, every day".

Without the key it does what the real one does: everything is on for a week, then for 30 free minutes a day.

## For AI agents

You are helping a person install an unpacked Chrome extension on their own computer. Say what you are about to do, and ask before you run a command or download anything.

**What only the person can do.** Turning on Developer mode, pressing Load unpacked and choosing the folder happen in Chrome's own page, by hand. Google Chrome ignores the `--load-extension` flag. Do not look for a way around this: do not edit the Chrome profile, set a browser policy or start a second Chrome.

**If you can run commands on the person's computer:**

1. Ask where the folder may stay for good. Suggest `myfeedmyrules-demo` in their home folder. If it is already there, ask before you change it.
2. Fetch the files. macOS and Linux:

   ```bash
   git clone https://github.com/oktav7/myfeedmyrules-demo.git "$HOME/myfeedmyrules-demo"
   ```

   Windows, in PowerShell:

   ```powershell
   git clone https://github.com/oktav7/myfeedmyrules-demo.git "$HOME\myfeedmyrules-demo"
   ```

   Without git, download and unpack https://github.com/oktav7/myfeedmyrules-demo/archive/refs/heads/main.zip. That folder is called `myfeedmyrules-demo-main`.
3. Check that `extension/manifest.json` is there. Nothing needs to be built or installed.
4. Give the person the full path of the `extension` folder, then steps 2 to 6 of "Install it yourself", one at a time. On a Mac, Cmd+Shift+G in the folder window takes a pasted path.

**If you cannot run commands:** give the person the ZIP link and all six steps of "Install it yourself", one at a time.

**Finish** by asking the person whether youtube.com shows the search box and no videos, and whether the popup says "On all day, every day". Do not say it is installed before they confirm.

**If something is off:**

| What the person sees | What to do |
| --- | --- |
| "Manifest file is missing or unreadable" | They chose the outer folder. Choose the one named `extension` inside it. |
| The extension stopped working, and its card says it is off | Developer mode was turned off. Turn it on again and leave it on: the extension comes back by itself. |
| No Load unpacked button | Developer mode is off. If it cannot be turned on, the browser is managed by a company or school: stop there. |
| YouTube looks the same as before | Reload the tab. Then check that the extension is switched on in `chrome://extensions`. |
| "Paused until tomorrow" in the popup | Today's 30 free minutes are used up. Enter the key `DEMO`. |
| "That key was not found" | The key is `DEMO`. |
| The extension disappeared or shows an error after a restart | The folder was moved or deleted. Put it back, or load it again from its new place. |

**What to tell a person who asks if it is safe:** it asks for two things, to run on www.youtube.com and to save its settings (`extension/manifest.json`). It makes no network requests: `extension/demo-seller.js` answers in the seller's place. If Chrome sync is on, Chrome itself may save the switches and the key with the person's Google account. It is plain JavaScript with no dependencies, so you can read all of it before they install it.

**To update:** run `git pull` in the folder, or download the ZIP again and put the new files in the same place, because Chrome loads them from there. Then the person clicks the round arrow on the extension's card in `chrome://extensions` and reloads YouTube. **To remove:** Remove on that card, then delete the folder.

## What it hides

- the home feed
- Shorts, everywhere; a link to a Short opens the same video on the normal watch page
- the Subscriptions feed, Explore and Trending
- suggested videos, Mix lists and end screens
- comments
- extra shelves in search results

It also stops YouTube from starting the next video. In a list of your own, the next one still plays. Each part has its own switch in the popup, and YouTube follows at once.

## See every state

The page that opens after installing has a button for each moment in a customer's life: the free week, the free 30 minutes, the time used up, paid, and a key that has ended. To come back to it, right-click the extension's button in the toolbar and choose **Options**.

## How it is built

Plain JavaScript, HTML and CSS. No framework, no dependencies, no build step to run it.

- **Hidden before the first frame.** Hiding is a stylesheet that Chrome applies before YouTube draws, so nothing flashes on the screen.
- **It fails closed.** The script only ever reveals. If it breaks, or the settings cannot be read, the hidden parts stay hidden.
- **One file knows YouTube.** Every selector is in `selectors.js`, with a note on what it hides. The stylesheet and the popup's list both come from it, so when YouTube changes its pages there is one place to fix.
- **One file talks to the seller.** `license.js` sends the key and nothing about what you watch. A clear "no" from the seller ends a license at once. An outage does not: a key stays good for two weeks without an answer.
- **Tested on live YouTube.** A selector counts only when what it hides was found showing with the extension off, and hidden with it on. The few that no live run could show are marked `unproven` in `selectors.js`. The tests are not in this repo.

| File in `extension/` | What it does |
| --- | --- |
| `selectors.js` | everything it hides, in one list |
| `hide.css` | the stylesheet, written from that list by `tools/build-css.js` |
| `content.js` | applies the switches, opens Shorts as normal videos, stops autoplay |
| `popup.html`, `popup.css`, `popup.js`, `popup-plan.js` | the popup: the switches, the plan and the key |
| `plan.js`, `notice.js` | the free week, the free time of the day, and the card on YouTube |
| `license.js`, `background.js` | the check of the key |
| `config.js` | the name, the prices, the free time |
| `demo-seller.js`, `demo-states.js`, `demo.html`, `demo.js` | only in this demo: the stand-in seller and the page with the states |

## Known limits

- It works on www.youtube.com on a computer, not on a phone. It is tested in Chrome, not in other browsers.
- Ads stay.
- One version at a time: remove this demo before you install the one from the store. Two at once get in each other's way.
- YouTube sometimes shows a "Shorts" button above the search results. It stays, and leads to an empty or nearly empty list.
- For some visitors YouTube refuses to open a Short on the watch page when its address is typed or opened from another site. The extension goes round that, which takes a few seconds.
- Signed in, "Subscriptions" in the open left menu is the title over your channels. A click folds the list and does not open the feed, which is hidden.
- YouTube changes its pages without notice, so something hidden can show again until it is fixed here.

## Using the code

You are welcome to read it and to run it for yourself. It is not open source: please do not publish or sell it, or a version of it.

Made by Ed Mitsura. Questions: hello@myfeedmyrules.com

My Feed My Rules is an independent product, not made or endorsed by Google. YouTube is a trademark of Google LLC. Use of this trademark is subject to Google Permissions.
