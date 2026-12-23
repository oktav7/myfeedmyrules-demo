// The toolbar popup: one switch for the whole extension, then one per item.
//
// The rows come from selectors.js. A switch that is on means the item is
// hidden. Nothing is written before the saved settings have been read, and a
// change writes only its own key.

(function (root) {
  const SENTENCES = {
    readFailed: 'Your settings did not load, so close this and open it again.',
    writeFailed: 'That change was not saved, so the switch went back.',
  };

  // The word beside each switch: [when it is on, when it is off].
  const WORDS = {
    master: ['On', 'Off'],
    item: ['Hidden', 'Shown'],
    autoplay: ['Stopped', 'Allowed'], // nothing to hide: the next video just does not start
  };

  // The logic, with no page in it.
  //   area      where the settings are saved: chrome.storage.sync
  //   controls  one per settings key, each with `checked` and `disabled`
  //   show      show(state, sentence): 'loading', 'ready' or 'failed'
  function createPopup({ YTB, area, controls, show }) {
    const master = YTB.master.id;
    const ids = [master, ...YTB.items.map((item) => item.id)];
    const writing = {}; // how many writes are under way, by key
    let saved = {};
    let ready = false;

    // Locked until the settings are read; the items also while the master is off.
    function lock() {
      for (const id of ids) {
        controls[id].disabled = !ready || (id !== master && !controls[master].checked);
      }
    }

    // Puts every switch where its saved value is. One that is being written
    // waits for the answer.
    function follow() {
      for (const id of ids) {
        if (!writing[id]) controls[id].checked = YTB.isHidden(saved, id);
      }
      lock();
    }

    async function load() {
      lock();
      show('loading', '');
      try {
        const stored = await area.get(ids);
        if (!stored) throw new Error('no answer from storage');
        saved = { ...stored, ...saved }; // a change that came in during the read is newer
        ready = true;
      } catch {
        show('failed', SENTENCES.readFailed);
        return;
      }
      follow();
      show('ready', '');
    }

    // The person flipped a switch: save that one key.
    async function change(id) {
      if (!ready) return;
      const value = controls[id].checked;
      writing[id] = (writing[id] || 0) + 1;
      lock();
      show('ready', '');
      try {
        await area.set({ [id]: value });
        saved[id] = value;
      } catch {
        show('ready', SENTENCES.writeFailed);
      }
      writing[id] -= 1;
      follow();
    }

    // The settings changed somewhere else, or here.
    function changed(changes, areaName) {
      if (areaName !== 'sync') return;
      for (const id of ids) {
        if (id in changes) saved[id] = changes[id].newValue;
      }
      if (ready) follow();
    }

    return { load, change, changed };
  }

  // One row: the checkbox, its label, the word for its state, the drawn switch.
  function buildRow({ id, label }, [on, off]) {
    const add = (parent, tag, className, text = '') => {
      const element = document.createElement(tag);
      element.className = className;
      element.textContent = text;
      return parent.appendChild(element);
    };
    const row = document.createElement('label');
    row.className = 'row';

    const input = add(row, 'input', '');
    input.type = 'checkbox';
    input.id = id;
    input.disabled = true;
    input.setAttribute('role', 'switch');
    input.setAttribute('aria-labelledby', id + '-name');
    input.setAttribute('aria-describedby', id + '-word');

    add(row, 'span', 'name', label).id = id + '-name';
    const word = add(row, 'span', 'word');
    word.id = id + '-word';
    add(word, 'span', 'on', on);
    add(word, 'span', 'off', off);
    add(row, 'span', 'switch');
    return { row, input };
  }

  function start(YTB, storage) {
    const controls = {};
    const place = (parent, entry, words) => {
      const { row, input } = buildRow(entry, words);
      document.getElementById(parent).append(row);
      controls[entry.id] = input;
    };
    place('master', YTB.master, WORDS.master);
    for (const item of YTB.items) place('items', item, WORDS[item.id] || WORDS.item);

    const popup = createPopup({
      YTB,
      area: storage?.sync,
      controls,
      show(state, sentence) {
        document.body.dataset.state = state;
        document.getElementById('message').textContent = sentence;
      },
    });
    for (const id in controls) controls[id].addEventListener('change', () => popup.change(id));
    storage?.onChanged?.addListener(popup.changed);
    popup.load();
  }

  if (typeof document !== 'undefined') start(root.YTB, root.chrome?.storage);
  if (typeof module !== 'undefined' && module.exports) module.exports = { createPopup, SENTENCES, WORDS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
