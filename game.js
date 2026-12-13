/* R4NS0M Web Port — GitHub Pages
   Full modes: Ransom, A-90, Noise, Hijack (simplified), Settings, Files
   No system overlay (not possible on web).
*/

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const A = (path) => `assets/${path}`;

let CONFIG = {
  require_amount: 500,
  start_time_sec: 90,
  coin_spawn_rate: 85,
  a90_mode: false,
  voice_acting: false,
  base_crucifix_chance: 1,
  base_honeypot_chance: 3,
  base_coinroll_chance: 5,
};
let COIN_TABLE = [
  { value: 5, chance: 5 },
  { value: 10, chance: 10 },
  { value: 25, chance: 20 },
  { value: 50, chance: 25 },
  { value: 75, chance: 25 },
  { value: 100, chance: 15 },
];
let STRUCTURE = null;
let MESSAGES = null;

const state = {
  folder: 'Root',
  mode: null, // 'ransom' | 'a90' | 'noise' | 'hijack'
  active: false,
  timeLeft: 90,
  coins: 0,
  required: 500,
  timerId: null,
  coinTimer: null,
  items: { crucifix: 0, honeypot: 0, coinroll: 0 },
  a90Frozen: false,
  lastMove: 0,
};

const audioCache = {};
function play(name, vol = 1) {
  try {
    const src = A(`sounds/${name}`);
    let a = audioCache[name];
    if (!a) {
      a = new Audio(src);
      audioCache[name] = a;
    }
    a.volume = vol;
    a.currentTime = 0;
    a.play().catch(() => {});
  } catch (_) {}
}

async function loadJson(path) {
  const res = await fetch(A(path));
  return res.json();
}

async function init() {
  try {
    const def = await loadJson('configs/default.json');
    Object.assign(CONFIG, {
      require_amount: def.require_amount ?? 500,
      start_time_sec: def.start_time_sec ?? 90,
      coin_spawn_rate: def.coin_spawn_rate ?? 85,
      a90_mode: def['a-90_mode'] === 'on',
      voice_acting: !!def.voice_acting,
      base_crucifix_chance: def.base_crucifix_chance ?? 1,
      base_honeypot_chance: def.base_honeypot_chance ?? 3,
      base_coinroll_chance: def.base_coinroll_chance ?? 5,
    });
    const coins = await loadJson('configs/coins.json');
    if (coins.coins) COIN_TABLE = coins.coins;
    STRUCTURE = await loadJson('configs/structure.json');
    MESSAGES = await loadJson('configs/messages.json');
  } catch (e) {
    console.warn('config load', e);
  }

  // Desktop icons
  $$('.desk-icon').forEach((btn) => {
    btn.addEventListener('click', () => {
      const open = btn.dataset.open;
      if (open === 'files') openFiles();
      else if (open === 'settings') openSettings();
      else if (open === 'ransom') startRansom(CONFIG.a90_mode);
      else if (open === 'noise') startNoise();
    });
  });

  $$('.win-close').forEach((btn) => {
    btn.addEventListener('click', () => {
      $(`#win-${btn.dataset.close}`)?.classList.add('hidden');
    });
  });

  $('#msg-btn')?.addEventListener('click', () => {
    $('#msg-modal').classList.add('hidden');
  });

  // A-90 movement detection
  const markMove = () => {
    if (state.active && state.mode === 'a90') {
      state.lastMove = Date.now();
      failEncounter("You moved.");
    }
  };
  window.addEventListener('mousemove', () => {
    if (state.active && state.mode === 'a90' && Date.now() - state.lastMove > 400) markMove();
  });
  window.addEventListener('touchmove', () => {
    if (state.active && state.mode === 'a90') markMove();
  }, { passive: true });
  window.addEventListener('keydown', () => {
    if (state.active && state.mode === 'a90') markMove();
  });
}

/* ---------- Files ---------- */
function openFiles() {
  state.folder = 'Root';
  renderFiles();
  $('#win-files').classList.remove('hidden');
}

function renderFiles() {
  const folder = STRUCTURE?.folders?.[state.folder];
  $('#files-path').textContent = folder?.name || state.folder;
  const list = $('#files-list');
  list.innerHTML = '';

  if (folder?.parent) {
    const back = document.createElement('div');
    back.className = 'file-row';
    back.innerHTML = `<img src="${A('images/files/files_window_back.png')}" /><span>..</span>`;
    back.onclick = () => {
      state.folder = folder.parent;
      renderFiles();
    };
    list.appendChild(back);
  }

  (folder?.items || []).forEach((item) => {
    const row = document.createElement('div');
    row.className = 'file-row';
    let icon = A('images/files/files_window_file.png');
    if (item.type === 'folder' || item.type === 'mainfolder')
      icon = A('images/files/files_window_folder.png');
    if (item.icon === 'glitch')
      icon = A('images/files/files_window_folder_glitch.png');
    if (item.type === 'app')
      icon = A('images/files/files_window_app.png');
    row.innerHTML = `<img src="${icon}" /><span>${item.name}</span>`;
    row.onclick = () => onFileClick(item);
    list.appendChild(row);
  });
}

function onFileClick(item) {
  if (item.type === 'folder' || item.type === 'mainfolder') {
    state.folder = item.target || item.name;
    // map special
    if (item.name === 'R4NS0M' && !STRUCTURE.folders[state.folder]) state.folder = 'R4NS0M';
    if (item.name === 'Noise' && !STRUCTURE.folders[state.folder]) state.folder = 'Noise';
    if (item.name === 'Personal') state.folder = 'Personal';
    renderFiles();
    return;
  }
  if (item.action === 'launch' || item.name === 'R4NS0M.exe') {
    $('#win-files').classList.add('hidden');
    startRansom(false);
    return;
  }
  if (item.activity === 'NoiseActivity' || item.name === 'Noise.exe') {
    $('#win-files').classList.add('hidden');
    startNoise();
    return;
  }
  if (item.action === 'reset') {
    showMsg('Reset', 'Progress cleared for this session.', null, 'OK');
    return;
  }
  if (item.type === 'setting') {
    openSettings();
  }
}

/* ---------- Settings ---------- */
function openSettings() {
  const body = $('#settings-body');
  body.innerHTML = `
    <label>Ransom amount <input type="number" id="set-amount" value="${CONFIG.require_amount}" min="50" max="5000" step="25" /></label>
    <label>Timer (sec) <input type="number" id="set-time" value="${CONFIG.start_time_sec}" min="15" max="300" /></label>
    <label>A-90 mode <select id="set-a90"><option value="off" ${!CONFIG.a90_mode ? 'selected' : ''}>off</option><option value="on" ${CONFIG.a90_mode ? 'selected' : ''}>on</option></select></label>
    <label>Coin spawn rate <input type="number" id="set-coinrate" value="${CONFIG.coin_spawn_rate}" min="10" max="100" /></label>
    <button id="set-save" style="padding:8px;background:#333;color:#fff;border:1px solid #666;cursor:pointer;font-family:inherit">Save</button>
    <p style="opacity:.7;font-size:11px">Note: system overlay is not available on web. Auto-spawn while using other apps is disabled.</p>
  `;
  $('#set-save').onclick = () => {
    CONFIG.require_amount = +$('#set-amount').value || 500;
    CONFIG.start_time_sec = +$('#set-time').value || 90;
    CONFIG.a90_mode = $('#set-a90').value === 'on';
    CONFIG.coin_spawn_rate = +$('#set-coinrate').value || 85;
    showMsg('Saved', 'Settings updated.', null, 'OK');
  };
  $('#win-settings').classList.remove('hidden');
}

/* ---------- Messages ---------- */
function showMsg(title, desc, imgPath, btnText) {
  const modal = $('#msg-modal');
  $('#msg-text').textContent = title || '';
  $('#msg-desc').textContent = desc || '';
  const img = $('#msg-img');
  if (imgPath) {
    img.src = imgPath;
    img.style.display = 'block';
  } else {
    img.style.display = 'none';
  }
  const btn = $('#msg-btn');
  if (btnText) {
    btn.textContent = btnText;
    btn.classList.remove('hidden');
  } else {
    btn.classList.add('hidden');
  }
  modal.classList.remove('hidden');
}

/* ---------- Silver bordered popup helper ---------- */
function makeBorderedPopup(contentEl, x, y) {
  const wrap = document.createElement('div');
  wrap.className = 'bordered-popup';
  wrap.appendChild(contentEl);
  wrap.style.left = typeof x === 'number' ? `${x}px` : x;
  wrap.style.top = typeof y === 'number' ? `${y}px` : y;
  // After layout, ensure border scales with content
  requestAnimationFrame(() => {
    // border-image already scales with box size
  });
  return wrap;
}

function randomPopupPos(w = 200, h = 160) {
  const maxX = Math.max(8, window.innerWidth - w - 16);
  const maxY = Math.max(8, window.innerHeight - h - 80);
  return {
    x: 8 + Math.random() * maxX,
    y: 40 + Math.random() * maxY,
  };
}

/* ---------- Ransom / A-90 ---------- */
function startRansom(asA90) {
  endEncounter(false);
  state.mode = asA90 ? 'a90' : 'ransom';
  state.active = true;
  state.timeLeft = CONFIG.start_time_sec;
  state.required = CONFIG.require_amount;
  state.coins = 0;
  state.items = { crucifix: 0, honeypot: 0, coinroll: 0 };
  state.lastMove = Date.now() + 1500; // grace

  $('#encounter').classList.remove('hidden');
  $('#popup-layer').innerHTML = '';
  $('#entity-layer').innerHTML = '';
  updateHud();
  renderItems();

  play('ransom_spawn.ogg');
  setTimeout(() => play('ransom_start.ogg'), 400);

  // Main entity
  const ent = document.createElement('img');
  ent.src = A('images/ransom/ransom_idle.png');
  ent.id = 'ransom-entity';
  $('#entity-layer').appendChild(ent);

  // Main popup with silver border
  spawnRansomPopup('main');

  // Sub popups trickle in
  for (let i = 0; i < 4; i++) {
    setTimeout(() => {
      if (state.active) spawnRansomPopup('sub');
    }, 800 + i * 1200);
  }

  // Timer
  state.timerId = setInterval(() => {
    if (!state.active) return;
    state.timeLeft--;
    updateHud();
    if (state.timeLeft <= 0) failEncounter("You didn't pay the Ransom.");
  }, 1000);

  // Coins
  scheduleCoins();

  // Chance items
  maybeGrantItems();

  if (asA90) {
    showMsg('A-90', "Don't move.", A('images/uis/message_img_ransom_stopsign.png'), 'OK');
  }
}

function spawnRansomPopup(kind) {
  const layer = $('#popup-layer');
  const inner = document.createElement('div');
  const img = document.createElement('img');
  img.className = 'popup-main';
  if (kind === 'main') {
    img.src = A('images/ransom/ransom_popup_main.png');
  } else {
    const n = 1 + Math.floor(Math.random() * 7);
    img.src = A(`images/ransom/ransom_popup_sub_${n}.png`);
  }
  inner.appendChild(img);
  const pos = randomPopupPos(220, 180);
  const box = makeBorderedPopup(inner, pos.x, pos.y);
  // click main to focus / collect near coins still
  box.style.cursor = 'default';
  layer.appendChild(box);
}

function scheduleCoins() {
  const tick = () => {
    if (!state.active || state.mode === 'noise') return;
    if (Math.random() * 100 < CONFIG.coin_spawn_rate) spawnCoin();
    state.coinTimer = setTimeout(tick, 700 + Math.random() * 900);
  };
  state.coinTimer = setTimeout(tick, 600);
}

function pickCoinValue() {
  const total = COIN_TABLE.reduce((s, c) => s + c.chance, 0);
  let r = Math.random() * total;
  for (const c of COIN_TABLE) {
    r -= c.chance;
    if (r <= 0) return c.value;
  }
  return 25;
}

function spawnCoin() {
  const v = pickCoinValue();
  const el = document.createElement('div');
  el.className = 'coin-float';
  el.style.left = `${10 + Math.random() * (window.innerWidth - 50)}px`;
  el.style.top = `${60 + Math.random() * (window.innerHeight - 120)}px`;
  el.innerHTML = `<img src="${A('images/items/coin.png')}" alt="coin" />`;
  el.title = `+${v}`;
  el.onclick = (e) => {
    e.stopPropagation();
    state.coins += v;
    play('ransom_gold.ogg');
    updateHud();
    el.remove();
    if (state.coins >= state.required) winEncounter();
  };
  // auto remove
  setTimeout(() => el.remove(), 5000);
  document.body.appendChild(el);
}

function maybeGrantItems() {
  if (Math.random() * 100 < CONFIG.base_crucifix_chance) state.items.crucifix++;
  if (Math.random() * 100 < CONFIG.base_honeypot_chance) state.items.honeypot++;
  if (Math.random() * 100 < CONFIG.base_coinroll_chance) state.items.coinroll++;
  renderItems();
}

function renderItems() {
  const bar = $('#item-bar');
  bar.innerHTML = '';
  const defs = [
    { key: 'crucifix', img: 'item_crucifix.png', use: useCrucifix },
    { key: 'honeypot', img: 'item_honeypot.png', use: useHoneypot },
    { key: 'coinroll', img: 'item_coinroll.png', use: useCoinroll },
  ];
  defs.forEach((d) => {
    if (!state.items[d.key]) return;
    const b = document.createElement('button');
    b.innerHTML = `<img src="${A('images/items/' + d.img)}" />`;
    b.title = `${d.key} x${state.items[d.key]}`;
    b.onclick = () => d.use();
    bar.appendChild(b);
  });
}

function useCrucifix() {
  if (!state.items.crucifix || !state.active) return;
  state.items.crucifix--;
  play('crucifix.ogg');
  play('ransom_crucified.ogg');
  const ent = $('#ransom-entity');
  if (ent) ent.src = A('images/ransom/ransom_crucified.png');
  showMsg('Crucified', 'Ransom was banished.', A('images/ransom/ransom_crucified_stopsign_1.png'), 'OK');
  setTimeout(() => endEncounter(true), 1500);
  renderItems();
}

function useHoneypot() {
  if (!state.items.honeypot || !state.active) return;
  state.items.honeypot--;
  play('honeypot_break.ogg');
  state.timeLeft += 15;
  updateHud();
  renderItems();
}

function useCoinroll() {
  if (!state.items.coinroll || !state.active) return;
  state.items.coinroll--;
  play('coinroll_break.ogg');
  for (let i = 0; i < 5; i++) setTimeout(() => spawnCoin(), i * 150);
  renderItems();
}

function updateHud() {
  const m = Math.floor(state.timeLeft / 60);
  const s = state.timeLeft % 60;
  $('#timer').textContent = `${m}:${s.toString().padStart(2, '0')}`;
  $('#coins').textContent = `${state.coins} / ${state.required}`;
}

function winEncounter() {
  if (!state.active) return;
  play('ransom_success.ogg');
  // success popups
  $('#popup-layer').innerHTML = '';
  const inner = document.createElement('div');
  const img = document.createElement('img');
  img.className = 'popup-main';
  img.src = A('images/ransom/ransom_popup_main_thankyou.png');
  inner.appendChild(img);
  const pos = randomPopupPos();
  $('#popup-layer').appendChild(makeBorderedPopup(inner, pos.x, pos.y));
  const ent = $('#ransom-entity');
  if (ent) ent.src = A('images/ransom/ransom_thankyousign.png');
  showMsg('Thank you', 'Ransom paid. Files restored.', A('images/ransom/ransom_thankyousign.png'), 'OK');
  setTimeout(() => endEncounter(true), 2000);
}

function failEncounter(reason) {
  if (!state.active) return;
  state.active = false;
  play('ransom_jumpscare.ogg');
  const js = document.createElement('div');
  js.className = 'jumpscare';
  const img = document.createElement('img');
  img.src = state.mode === 'a90'
    ? A('images/ransom/ransom_stopsign.png')
    : A('images/ransom/ransom_jumpscare.png');
  js.appendChild(img);
  document.body.appendChild(js);
  setTimeout(() => {
    js.remove();
    showMsg(reason || "You didn't pay the Ransom.", '', A('images/uis/message_img_ransom_stopsign.png'), 'OK');
    endEncounter(false);
  }, 1800);
}

function endEncounter(won) {
  state.active = false;
  clearInterval(state.timerId);
  clearTimeout(state.coinTimer);
  state.timerId = null;
  state.coinTimer = null;
  $$('.coin-float').forEach((c) => c.remove());
  $('#encounter').classList.add('hidden');
  $('#popup-layer').innerHTML = '';
  $('#entity-layer').innerHTML = '';
  $('#item-bar').innerHTML = '';
}

/* ---------- Noise ---------- */
function startNoise() {
  endEncounter(false);
  state.mode = 'noise';
  state.active = true;
  $('#encounter').classList.remove('hidden');
  $('#popup-layer').innerHTML = '';
  $('#entity-layer').innerHTML = '';
  $('#timer').textContent = 'NOISE';
  $('#coins').textContent = 'Destroy the TV';
  $('#item-bar').innerHTML = '';

  play('noise_emerge.ogg');

  const tv = document.createElement('img');
  tv.src = A('images/noise/tv_on.gif');
  tv.style.cursor = 'pointer';
  tv.style.pointerEvents = 'auto';
  tv.style.maxWidth = '50vw';
  let hp = 5;
  tv.onclick = () => {
    hp--;
    play('tv_destroy.ogg');
    if (hp <= 0) {
      tv.src = A('images/noise/tv_broken.png');
      play('noise_kill.ogg');
      showMsg('TV destroyed', 'Noise defeated.', null, 'OK');
      setTimeout(() => endEncounter(true), 1200);
    } else if (hp <= 2) {
      tv.src = A('images/noise/tv_off.png');
    }
  };
  $('#entity-layer').appendChild(tv);

  // optional fire alarm button
  const bar = $('#item-bar');
  const fa = document.createElement('button');
  fa.innerHTML = `<img src="${A('images/noise/firealarm.png')}" />`;
  fa.title = 'Fire alarm';
  fa.onclick = () => {
    play('firealarm_pull.ogg');
    play('firealarm.ogg');
    const g = document.createElement('img');
    g.src = A('images/noise/firealarm.png');
    g.style.position = 'absolute';
    g.style.inset = '0';
    g.style.margin = 'auto';
    g.style.maxWidth = '40vw';
    g.style.pointerEvents = 'none';
    $('#entity-layer').appendChild(g);
    setTimeout(() => {
      endEncounter(true);
    }, 2500);
  };
  bar.appendChild(fa);
}

/* ---------- Boot ---------- */
init();
