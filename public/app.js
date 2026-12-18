const STORAGE_KEY = 'food-notes.v1';

const $ = (sel) => document.querySelector(sel);

function makeId() {
  if (globalThis.crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function loadNotes() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const data = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(data)) return [];
    return data.filter((n) => n && typeof n === 'object' && typeof n.restaurant === 'string').map((n) => ({
      id: n.id || makeId(),
      url: String(n.url || ''),
      platform: String(n.platform || 'web'),
      thumbnail: String(n.thumbnail || ''),
      restaurant: String(n.restaurant || ''),
      note: String(n.note || ''),
      dishes: Array.isArray(n.dishes) ? n.dishes.map(String).filter(Boolean) : [],
      savedAt: String(n.savedAt || new Date().toISOString())
    }));
  } catch {
    return [];
  }
}

function saveNotes() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
  } catch {
    // Storage may be full or blocked; the page still works for this session.
  }
}

let notes = loadNotes();
let draft = null;
let randomPick = null;
let randomMessage = '';
let lastRandomKey = '';
let query = '';

const els = {
  form: $('#link-form'),
  input: $('#link-input'),
  readBtn: $('#read-btn'),
  status: $('#link-status'),
  draft: $('#draft'),
  notes: $('#notes'),
  count: $('#count'),
  search: $('#search'),
  randomBtn: $('#random-btn'),
  randomBox: $('#random-box')
};

function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

// Ready-made dishes that the user can add with one click.
const QUICK_DISHES = [
  'Tacos', 'Birria tacos', 'Pizza', 'Burger', 'Sushi', 'Ramen', 'Pad Thai', 'Fried chicken',
  'Pasta', 'Salad', 'Sandwich', 'Shawarma', 'Curry', 'Dumplings', 'BBQ ribs', 'Steak',
  'Pancakes', 'Ice cream', 'Coffee'
];

function platformLabel(p) {
  if (p === 'youtube') return 'YouTube';
  if (p === 'instagram') return 'Instagram';
  return 'Web link';
}

function platformClass(p) {
  if (p === 'youtube') return 'badge yt';
  if (p === 'instagram') return 'badge ig';
  return 'badge web';
}

function hostOf(link) {
  try {
    return new URL(link).hostname.replace(/^www\./, '');
  } catch {
    return link;
  }
}

function setStatus(message, kind = '') {
  els.status.textContent = message;
  els.status.className = 'status' + (kind ? ' ' + kind : '');
}

// ---------- Add link ----------

els.form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const url = els.input.value.trim();
  if (!url) {
    setStatus('Paste a link first.', 'warn');
    els.input.focus();
    return;
  }
  if (!/^https?:\/\//i.test(url)) {
    setStatus('The link must start with https://', 'warn');
    els.input.focus();
    return;
  }

  els.readBtn.disabled = true;
  setStatus('Reading the link…');
  try {
    const res = await fetch('/api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error((data && data.error) || 'The link could not be read.');
    draft = {
      url: data.url || url,
      platform: data.platform || 'web',
      title: data.title || '',
      author: data.author || '',
      thumbnail: data.thumbnail || '',
      restaurantName: data.restaurantName || '',
      note: data.caption || '',
      transcript: data.transcript || '',
      dishes: Array.isArray(data.dishes) ? data.dishes : [],
      warnings: Array.isArray(data.warnings) ? data.warnings : []
    };
    const extra = draft.warnings.length ? ' ' + draft.warnings.join(' ') : '';
    setStatus('Link read. Check the details and save.' + extra, draft.warnings.length ? 'warn' : 'ok');
  } catch (err) {
    draft = {
      url,
      platform: 'web',
      title: '',
      author: '',
      thumbnail: '',
      restaurantName: '',
      note: '',
      transcript: '',
      dishes: [],
      warnings: []
    };
    setStatus(
      (err && err.message ? err.message + ' ' : '') + 'You can still type the place name, dishes and note by hand.',
      'warn'
    );
  } finally {
    els.readBtn.disabled = false;
    renderDraft();
  }
});

function renderDraft() {
  els.draft.replaceChildren();
  if (!draft) {
    els.draft.hidden = true;
    return;
  }
  els.draft.hidden = false;
  const d = draft;

  const head = h(
    'div',
    { class: 'draft-head' },
    d.thumbnail ? h('img', { class: 'thumb', src: d.thumbnail, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : null,
    h(
      'div',
      { class: 'draft-info' },
      h('p', { class: platformClass(d.platform), text: platformLabel(d.platform) }),
      h('a', { class: 'draft-link', href: d.url, target: '_blank', rel: 'noopener noreferrer', text: d.url }),
      d.title ? h('p', { class: 'muted small', text: d.title }) : null
    )
  );

  const nameInput = h('input', {
    type: 'text',
    id: 'draft-name',
    placeholder: 'Restaurant name (type it if it is empty)',
    value: d.restaurantName || '',
    autocomplete: 'off',
    maxlength: '80'
  });
  nameInput.addEventListener('input', () => {
    d.restaurantName = nameInput.value;
  });

  const chips = h('div', { class: 'chips' });
  const drawChips = () => {
    chips.replaceChildren();
    if (!d.dishes.length) chips.append(h('span', { class: 'muted small', text: 'No dishes found yet. Add them below.' }));
    d.dishes.forEach((dish, i) => {
      chips.append(
        h(
          'span',
          { class: 'chip' },
          dish,
          h('button', {
            type: 'button',
            class: 'chip-x',
            'aria-label': 'Remove ' + dish,
            title: 'Remove',
            text: '×',
            onclick: () => {
              d.dishes.splice(i, 1);
              drawChips();
              drawQuick();
            }
          })
        )
      );
    });
  };
  drawChips();

  const dishInput = h('input', {
    type: 'text',
    placeholder: 'Add a dish, for example: birria tacos',
    autocomplete: 'off',
    maxlength: '60'
  });
  const addDish = () => {
    const value = dishInput.value.trim().replace(/\s+/g, ' ');
    if (!value) return;
    if (!d.dishes.some((x) => x.toLowerCase() === value.toLowerCase())) d.dishes.push(value);
    dishInput.value = '';
    drawChips();
    drawQuick();
    dishInput.focus();
  };
  dishInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addDish();
    }
  });

  const quickRow = h('div', { class: 'chips quick-row' });
  const drawQuick = () => {
    quickRow.replaceChildren();
    for (const dish of QUICK_DISHES) {
      const added = d.dishes.some((x) => x.toLowerCase() === dish.toLowerCase());
      quickRow.append(
        h('button', {
          type: 'button',
          class: 'chip quick-chip' + (added ? ' added' : ''),
          disabled: added,
          title: added ? 'Already added' : 'Add ' + dish,
          text: added ? '✓ ' + dish : '+ ' + dish,
          onclick: () => {
            if (!d.dishes.some((x) => x.toLowerCase() === dish.toLowerCase())) d.dishes.push(dish);
            drawChips();
            drawQuick();
          }
        })
      );
    }
  };
  drawQuick();

  const noteArea = h('textarea', {
    id: 'draft-note',
    rows: '4',
    placeholder: 'What is good here? What should you order? Prices, spice level, opening hours…',
    maxlength: '2000'
  });
  noteArea.value = d.note || '';
  noteArea.addEventListener('input', () => {
    d.note = noteArea.value;
  });

  els.draft.append(
    head,
    h('div', { class: 'field' }, h('label', { for: 'draft-name', text: 'Place name' }), nameInput),
    h(
      'div',
      { class: 'field' },
      h('span', { class: 'label', text: 'Dishes' }),
      chips,
      h(
        'div',
        { class: 'row small-row' },
        dishInput,
        h('button', { type: 'button', class: 'ghost', text: '+ Add dish', onclick: addDish })
      ),
      h('span', { class: 'label quick-label', text: 'Quick add' }),
      quickRow
    ),
    h('div', { class: 'field' }, h('label', { for: 'draft-note', text: 'Note' }), noteArea),
    d.transcript
      ? h(
          'details',
          { class: 'transcript' },
          h('summary', { text: 'Video transcript (used to find the place and dishes)' }),
          h('p', { class: 'muted small', text: d.transcript.slice(0, 3000) })
        )
      : null,
    h(
      'div',
      { class: 'actions' },
      h('button', { type: 'button', class: 'primary', text: 'Save to my food notes', onclick: saveDraft }),
      h('button', {
        type: 'button',
        class: 'ghost',
        text: 'Discard',
        onclick: () => {
          draft = null;
          setStatus('');
          els.input.value = '';
          renderDraft();
        }
      })
    )
  );
}

function saveDraft() {
  if (!draft) return;
  const restaurant = (draft.restaurantName || '').trim() || 'Untitled place';
  const dishes = [...new Set(draft.dishes.map((s) => s.trim()).filter(Boolean))];
  const existingIdx = notes.findIndex((n) => n.url === draft.url);
  const entry = {
    id: existingIdx >= 0 ? notes[existingIdx].id : makeId(),
    url: draft.url,
    platform: draft.platform || 'web',
    thumbnail: draft.thumbnail || '',
    restaurant,
    note: (draft.note || '').trim(),
    dishes,
    savedAt: new Date().toISOString()
  };
  if (existingIdx >= 0) notes[existingIdx] = entry;
  else notes.unshift(entry);
  saveNotes();

  draft = null;
  els.input.value = '';
  setStatus(
    existingIdx >= 0 ? 'Updated the saved note for this link.' : `Saved “${restaurant}”. Find it in your food notes below.`,
    'ok'
  );
  renderDraft();
  renderNotes();
}

// ---------- Library ----------

function emptyState(text) {
  return h('p', { class: 'empty', text });
}

function noteCard(n) {
  const dishes = h('div', { class: 'chips' });
  for (const dish of n.dishes) {
    dishes.append(
      h('button', {
        type: 'button',
        class: 'chip',
        title: 'Search for this dish',
        text: dish,
        onclick: () => {
          query = dish;
          els.search.value = dish;
          renderNotes();
          els.search.focus();
        }
      })
    );
  }

  const saved = new Date(n.savedAt);
  const dateText = isNaN(saved.getTime())
    ? ''
    : 'Saved ' + saved.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

  return h(
    'article',
    { class: 'card' },
    h(
      'div',
      { class: 'card-head' },
      n.thumbnail ? h('img', { class: 'card-thumb', src: n.thumbnail, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : null,
      h(
        'div',
        { class: 'grow' },
        h('h3', { class: 'card-title', text: n.restaurant }),
        h(
          'div',
          { class: 'card-meta' },
          h('span', { class: platformClass(n.platform), text: platformLabel(n.platform) }),
          n.url ? h('a', { class: 'card-link', href: n.url, target: '_blank', rel: 'noopener noreferrer', text: hostOf(n.url) }) : null
        )
      )
    ),
    n.dishes.length ? dishes : null,
    n.note ? h('p', { class: 'card-note', text: n.note }) : null,
    h(
      'div',
      { class: 'card-foot' },
      h('span', { class: 'date', text: dateText }),
      h('button', {
        type: 'button',
        class: 'delete-btn',
        text: 'Delete',
        onclick: () => {
          if (!confirm(`Delete the note for “${n.restaurant}”?`)) return;
          notes = notes.filter((x) => x.id !== n.id);
          saveNotes();
          if (randomPick && randomPick.note.id === n.id) {
            randomPick = null;
            randomMessage = '';
          }
          renderNotes();
          renderRandom();
        }
      })
    )
  );
}

function renderNotes() {
  const q = query.trim().toLowerCase();
  const list = notes.filter(
    (n) =>
      !q ||
      n.restaurant.toLowerCase().includes(q) ||
      n.note.toLowerCase().includes(q) ||
      n.dishes.some((d) => d.toLowerCase().includes(q))
  );

  els.count.textContent = notes.length ? `(${list.length} of ${notes.length})` : '';
  els.notes.replaceChildren();

  if (!notes.length) {
    els.notes.append(emptyState('No saved places yet. Paste an Instagram or YouTube link above to start your food notes.'));
    return;
  }
  if (!list.length) {
    els.notes.append(emptyState(`Nothing matches “${query.trim()}”. Try another dish or place.`));
    return;
  }
  for (const n of list) els.notes.append(noteCard(n));
}

// ---------- Random meal ----------

function randomMeal() {
  const pool = [];
  for (const n of notes) for (const d of n.dishes) pool.push({ note: n, dish: d });

  if (!pool.length) {
    randomPick = null;
    randomMessage = notes.length
      ? 'Add a dish to at least one saved place first. Then a random meal can be picked.'
      : 'Save a place with at least one dish first. Then a random meal can be picked.';
    renderRandom();
    return;
  }

  let pick = pool[Math.floor(Math.random() * pool.length)];
  if (pool.length > 1) {
    for (let i = 0; i < 8 && `${pick.note.id}|${pick.dish}` === lastRandomKey; i++) {
      pick = pool[Math.floor(Math.random() * pool.length)];
    }
  }
  lastRandomKey = `${pick.note.id}|${pick.dish}`;
  randomPick = pick;
  randomMessage = '';
  renderRandom();
}

function renderRandom() {
  els.randomBox.replaceChildren();
  if (!randomPick && !randomMessage) {
    els.randomBox.hidden = true;
    return;
  }
  els.randomBox.hidden = false;
  if (!randomPick) {
    els.randomBox.append(h('p', { class: 'muted', text: randomMessage }));
    return;
  }
  const { note, dish } = randomPick;
  els.randomBox.append(
    h('p', { class: 'random-label', text: 'Your random meal' }),
    h('p', { class: 'random-dish', text: dish }),
    h('p', { class: 'random-place' }, 'at ', h('strong', { text: note.restaurant })),
    h(
      'div',
      { class: 'actions' },
      note.url
        ? h('a', { class: 'link-btn primary', href: note.url, target: '_blank', rel: 'noopener noreferrer', text: 'Open link' })
        : null,
      h('button', { type: 'button', class: 'ghost', text: 'Pick again', onclick: randomMeal })
    )
  );
}

els.randomBtn.addEventListener('click', randomMeal);

els.search.addEventListener('input', () => {
  query = els.search.value;
  renderNotes();
});

renderNotes();
renderDraft();
renderRandom();
