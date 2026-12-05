(function () {
  'use strict';

  const IPTV = 'https://iptv-org.github.io/iptv/';
  const CATALOG = [
    { label: 'Idioma', items: [['languages/spa.m3u', 'Todos en español'], ['languages/eng.m3u', 'Todos en inglés'], ['languages/por.m3u', 'Todos en portugués']] },
    { label: 'País', items: [
      ['countries/ar.m3u', 'Argentina'], ['countries/bo.m3u', 'Bolivia'], ['countries/cl.m3u', 'Chile'],
      ['countries/co.m3u', 'Colombia'], ['countries/cr.m3u', 'Costa Rica'], ['countries/cu.m3u', 'Cuba'],
      ['countries/ec.m3u', 'Ecuador'], ['countries/sv.m3u', 'El Salvador'], ['countries/es.m3u', 'España'],
      ['countries/us.m3u', 'Estados Unidos'], ['countries/gt.m3u', 'Guatemala'], ['countries/hn.m3u', 'Honduras'],
      ['countries/mx.m3u', 'México'], ['countries/ni.m3u', 'Nicaragua'], ['countries/pa.m3u', 'Panamá'],
      ['countries/py.m3u', 'Paraguay'], ['countries/pe.m3u', 'Perú'], ['countries/pr.m3u', 'Puerto Rico'],
      ['countries/do.m3u', 'República Dominicana'], ['countries/uy.m3u', 'Uruguay'], ['countries/ve.m3u', 'Venezuela']
    ] },
    { label: 'Temática', items: [
      ['categories/news.m3u', 'Noticias'], ['categories/sports.m3u', 'Deportes'], ['categories/music.m3u', 'Música'],
      ['categories/kids.m3u', 'Infantil'], ['categories/movies.m3u', 'Películas'], ['categories/documentary.m3u', 'Documentales'],
      ['categories/entertainment.m3u', 'Entretenimiento'], ['categories/religious.m3u', 'Religión']
    ] }
  ];
  const DEFAULT_SOURCE = 'iptv:languages/spa.m3u';
  const PAGE = 200;
  const START_TIMEOUT_MS = 20000;

  const $ = (id) => document.getElementById(id);
  const el = {
    source: $('source'), search: $('search'), list: $('list'), chips: $('chips'), count: $('count'),
    video: $('video'), screen: $('screen'), overlay: $('overlay'), spinner: $('spinner'),
    now: $('now'), nowLogo: $('nowLogo'), nowName: $('nowName'), nowGroup: $('nowGroup'),
    favBtn: $('favBtn'), pipBtn: $('pipBtn'), fsBtn: $('fsBtn'), prevBtn: $('prevBtn'), nextBtn: $('nextBtn'),
    modal: $('modal'), mine: $('mine'), toast: $('toast')
  };

  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem('antena.' + key); return v == null ? fallback : JSON.parse(v); }
      catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem('antena.' + key, JSON.stringify(value)); return true; }
      catch (e) { return false; }
    },
    drop(key) { try { localStorage.removeItem('antena.' + key); } catch (e) { /* storage unavailable */ } }
  };

  const state = {
    source: store.get('source', DEFAULT_SOURCE),
    lists: store.get('lists', []),
    mine: store.get('mine', []),
    favs: store.get('favs', []),
    recent: store.get('recent', []),
    memoryLists: {},
    channels: [],
    view: 'all',
    group: '',
    query: '',
    visible: [],
    shown: PAGE,
    current: null,
    loadToken: 0
  };

  let hls = null;
  let startTimer = 0;
  let recovered = { network: false, media: false };

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isWebUrl = (u) => /^https?:\/\//i.test(u || '');
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.toast.classList.remove('show'), 3200);
  }

  function hueOf(name) {
    let h = 0;
    for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) % 360;
    return h;
  }

  function logoHtml(ch) {
    const initials = esc(String(ch.name || '?').replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'TV');
    const h = hueOf(ch.name);
    const txt = `<div class="logo txt" style="--h1:hsl(${h} 60% 45%);--h2:hsl(${(h + 40) % 360} 60% 30%)">${initials}</div>`;
    if (!isWebUrl(ch.logo)) return txt;
    return `<div class="logo" data-fallback="${esc(txt)}"><img src="${esc(ch.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer"></div>`;
  }

  function isFav(ch) { return !!ch && state.favs.some((f) => f.url === ch.url); }

  function slim(ch) { return { name: ch.name, url: ch.url, logo: ch.logo || '', group: ch.group || 'General', tags: ch.tags || [] }; }

  function renderSources() {
    const opt = (value, label) => `<option value="${esc(value)}"${value === state.source ? ' selected' : ''}>${esc(label)}</option>`;
    let html = '';
    const own = state.lists.map((l) => opt('list:' + l.id, l.name));
    if (state.mine.length) own.unshift(opt('mine', `Mis canales (${state.mine.length})`));
    if (own.length) html += `<optgroup label="Mis listas">${own.join('')}</optgroup>`;
    for (const group of CATALOG) {
      html += `<optgroup label="${esc(group.label)}">${group.items.map(([p, l]) => opt('iptv:' + p, l)).join('')}</optgroup>`;
    }
    el.source.innerHTML = html;
    if (el.source.value !== state.source) { state.source = DEFAULT_SOURCE; el.source.value = DEFAULT_SOURCE; }
  }

  async function fetchText(url) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);
    try {
      const res = await fetch(url, { signal: ctrl.signal, cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.text();
    } finally { clearTimeout(timer); }
  }

  async function loadSource(id) {
    const token = ++state.loadToken;
    state.source = id;
    store.set('source', id);
    state.group = '';
    state.shown = PAGE;
    el.count.textContent = 'Cargando canales…';
    el.list.innerHTML = '';
    el.chips.innerHTML = '';
    let channels = [];
    try {
      if (id === 'mine') {
        channels = state.mine.slice();
      } else if (id.startsWith('list:')) {
        const list = state.lists.find((l) => 'list:' + l.id === id);
        if (!list) throw new Error('missing list');
        const text = list.text || state.memoryLists[list.id] || (list.url ? await cachedFetch(id, list.url) : '');
        channels = parseM3U(text);
      } else {
        channels = parseM3U(await cachedFetch(id, IPTV + id.slice(5)));
      }
    } catch (err) {
      if (token !== state.loadToken) return;
      state.channels = [];
      render();
      el.count.textContent = '';
      el.list.innerHTML = '<li class="empty">No se pudo descargar la lista. Revisa tu conexión e inténtalo de nuevo.</li>';
      return;
    }
    if (token !== state.loadToken) return;
    state.channels = channels;
    render();
  }

  async function cachedFetch(id, url) {
    const key = 'cache.' + id;
    try {
      const text = await fetchText(url);
      store.set(key, { at: Date.now(), text });
      return text;
    } catch (err) {
      const cached = store.get(key, null);
      if (cached && cached.text) { toast('Sin conexión: mostrando la última lista guardada'); return cached.text; }
      throw err;
    }
  }

  function currentPool() {
    if (state.view === 'fav') return state.favs;
    if (state.view === 'recent') return state.recent;
    return state.channels;
  }

  function renderChips() {
    if (state.view !== 'all') { el.chips.innerHTML = ''; return; }
    const counts = new Map();
    for (const ch of state.channels) counts.set(ch.group, (counts.get(ch.group) || 0) + 1);
    if (counts.size < 2) { el.chips.innerHTML = ''; return; }
    const groups = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    el.chips.innerHTML = [`<button data-group=""${state.group ? '' : ' class="on"'}>Todas</button>`]
      .concat(groups.map(([g, n]) => `<button data-group="${esc(g)}"${g === state.group ? ' class="on"' : ''}>${esc(g)} · ${n}</button>`))
      .join('');
  }

  function render() {
    const q = norm(state.query);
    state.visible = currentPool().filter((ch) =>
      (state.view !== 'all' || !state.group || ch.group === state.group) &&
      (!q || norm(ch.name).includes(q) || norm(ch.group).includes(q)));
    renderChips();
    const total = state.visible.length;
    el.count.textContent = total === 1 ? '1 canal' : `${total} canales`;
    if (!total) {
      const msg = state.view === 'fav' ? 'Aún no tienes favoritos. Toca ☆ en un canal para guardarlo aquí.'
        : state.view === 'recent' ? 'Aquí aparecerán los canales que veas.'
        : state.query ? 'Ningún canal coincide con la búsqueda.' : 'Esta lista no tiene canales.';
      el.list.innerHTML = `<li class="empty">${esc(msg)}</li>`;
      return;
    }
    const rows = state.visible.slice(0, state.shown).map((ch, i) => {
      const on = state.current && state.current.url === ch.url;
      const fav = isFav(ch);
      const meta = [ch.group].concat(ch.tags || []).filter(Boolean).join(' · ');
      return `<li class="row${on ? ' on' : ''}" data-i="${i}" tabindex="0" role="button" aria-label="${esc(ch.name)}">
        ${logoHtml(ch)}
        <div><div class="name">${esc(ch.name)}</div><div class="meta">${esc(meta)}</div></div>
        <button class="star${fav ? ' on' : ''}" data-star="${i}" aria-label="${fav ? 'Quitar de favoritos' : 'Agregar a favoritos'}">${fav ? '★' : '☆'}</button>
      </li>`;
    });
    if (total > state.shown) rows.push(`<li><button class="btn ghost" style="width:100%" data-more>Ver ${Math.min(PAGE, total - state.shown)} canales más</button></li>`);
    el.list.innerHTML = rows.join('');
  }

  function setOverlay(title, sub, isError) {
    el.overlay.hidden = false;
    el.overlay.classList.toggle('err', !!isError);
    el.overlay.querySelector('.overlay-title').textContent = title;
    el.overlay.querySelector('.overlay-sub').textContent = sub;
  }

  function teardown() {
    clearTimeout(startTimer);
    if (hls) { hls.destroy(); hls = null; }
    el.video.removeAttribute('src');
    el.video.load();
  }

  function fail(ch, sub) {
    if (state.current !== ch) return;
    teardown();
    el.spinner.hidden = true;
    setOverlay(`No se pudo abrir «${ch.name}»`, sub || 'El canal puede estar caído, bloqueado en tu país o no permitir reproducción web. Prueba otro.', true);
  }

  function updateNowBar() {
    const ch = state.current;
    el.now.hidden = !ch;
    if (!ch) return;
    el.nowLogo.innerHTML = logoHtml(ch);
    el.nowName.textContent = ch.name;
    el.nowGroup.textContent = [ch.group].concat(ch.tags || []).filter(Boolean).join(' · ');
    const fav = isFav(ch);
    el.favBtn.textContent = fav ? '★' : '☆';
    el.favBtn.classList.toggle('on', fav);
    el.favBtn.setAttribute('aria-label', fav ? 'Quitar de favoritos' : 'Agregar a favoritos');
  }

  function play(ch) {
    teardown();
    state.current = ch;
    recovered = { network: false, media: false };
    updateNowBar();
    render();
    el.overlay.hidden = true;
    el.spinner.hidden = false;
    document.title = ch.name + ' · Antena TV';
    state.recent = [slim(ch)].concat(state.recent.filter((r) => r.url !== ch.url)).slice(0, 30);
    store.set('recent', state.recent);
    setMediaSession(ch);

    if (location.protocol === 'https:' && /^http:/i.test(ch.url)) {
      fail(ch, 'Este canal usa una conexión no segura (http) que el navegador bloquea. Ábrelo desde la app de PC o de Android.');
      return;
    }
    if (!isWebUrl(ch.url)) { fail(ch, 'Este tipo de enlace (rtmp/rtsp) no se puede reproducir aquí.'); return; }

    const direct = /\.(mp4|webm|ogg|mp3|aac)(\?|$)/i.test(ch.url);
    const nativeHls = el.video.canPlayType('application/vnd.apple.mpegurl');
    if (!direct && window.Hls && Hls.isSupported()) {
      hls = new Hls({ enableWorker: true, maxBufferLength: 30, backBufferLength: 30 });
      hls.on(Hls.Events.MANIFEST_PARSED, () => { el.video.play().catch(() => { el.spinner.hidden = true; }); });
      hls.on(Hls.Events.ERROR, (_e, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && !recovered.network) { recovered.network = true; hls.startLoad(); return; }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered.media) { recovered.media = true; hls.recoverMediaError(); return; }
        fail(ch);
      });
      hls.loadSource(ch.url);
      hls.attachMedia(el.video);
    } else if (direct || nativeHls) {
      el.video.src = ch.url;
      el.video.play().catch(() => { el.spinner.hidden = true; });
    } else {
      fail(ch, 'Tu navegador no puede reproducir este formato de video.');
      return;
    }
    startTimer = setTimeout(() => { if (el.video.readyState < 3) fail(ch, 'El canal tardó demasiado en responder. Puede estar caído o saturado.'); }, START_TIMEOUT_MS);
  }

  function setMediaSession(ch) {
    if (!('mediaSession' in navigator)) return;
    try {
      const artwork = isWebUrl(ch.logo) ? [{ src: ch.logo, sizes: '512x512' }] : [];
      navigator.mediaSession.metadata = new MediaMetadata({ title: ch.name, artist: ch.group || 'Antena TV', artwork });
    } catch (e) { /* MediaMetadata unsupported */ }
  }

  function step(delta) {
    const list = state.visible.length ? state.visible : currentPool();
    if (!list.length) return;
    const idx = state.current ? list.findIndex((c) => c.url === state.current.url) : -1;
    const next = list[(idx + delta + list.length) % list.length];
    play(next);
    const row = el.list.querySelector('.row.on');
    if (row) row.scrollIntoView({ block: 'nearest' });
  }

  function toggleFav(ch) {
    if (!ch) return;
    if (isFav(ch)) { state.favs = state.favs.filter((f) => f.url !== ch.url); toast('Quitado de favoritos'); }
    else { state.favs = state.favs.concat(slim(ch)); toast('Guardado en favoritos'); }
    store.set('favs', state.favs);
    updateNowBar();
    render();
  }

  function toggleFullscreen() {
    const v = el.video;
    if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
    if (el.screen.requestFullscreen) {
      el.screen.requestFullscreen().then(() => {
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
      }).catch(() => { if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); });
    } else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();
  }

  function renderMine() {
    const items = state.lists.map((l) => `<div class="item"><span>📃 ${esc(l.name)}</span><button data-del-list="${esc(l.id)}">Quitar</button></div>`)
      .concat(state.mine.map((c, i) => `<div class="item"><span>📺 ${esc(c.name)}</span><button data-del-ch="${i}">Quitar</button></div>`));
    el.mine.innerHTML = items.length ? '<h3>Lo que agregaste</h3>' + items.join('') : '';
  }

  function openModal() { renderMine(); el.modal.hidden = false; $('listName').focus(); }
  function closeModal() { el.modal.hidden = true; }

  function addList(list, text) {
    state.lists.push(list);
    if (text != null) {
      list.text = text;
      if (!store.set('lists', state.lists)) {
        delete list.text;
        state.memoryLists[list.id] = text;
        store.set('lists', state.lists);
        toast('La lista es muy grande para guardarla: estará disponible hasta cerrar la app');
      }
    } else store.set('lists', state.lists);
    renderSources();
    el.source.value = 'list:' + list.id;
    closeModal();
    loadSource('list:' + list.id);
  }

  el.source.addEventListener('change', () => loadSource(el.source.value));
  el.search.addEventListener('input', () => { state.query = el.search.value; state.shown = PAGE; render(); });

  document.querySelector('.tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-view]');
    if (!b) return;
    state.view = b.dataset.view;
    state.shown = PAGE;
    document.querySelectorAll('.tabs [data-view]').forEach((t) => t.setAttribute('aria-selected', String(t === b)));
    render();
  });

  el.chips.addEventListener('click', (e) => {
    const b = e.target.closest('[data-group]');
    if (!b) return;
    state.group = b.dataset.group;
    state.shown = PAGE;
    render();
  });

  el.list.addEventListener('click', (e) => {
    if (e.target.closest('[data-more]')) { state.shown += PAGE; render(); return; }
    const star = e.target.closest('[data-star]');
    if (star) { e.stopPropagation(); toggleFav(state.visible[+star.dataset.star]); return; }
    const row = e.target.closest('.row');
    if (row) play(state.visible[+row.dataset.i]);
  });
  el.list.addEventListener('keydown', (e) => {
    const row = e.target.closest('.row');
    if (row && (e.key === 'Enter' || e.key === ' ') && e.target === row) { e.preventDefault(); play(state.visible[+row.dataset.i]); }
  });
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (img.tagName !== 'IMG' || !img.parentElement || !img.parentElement.dataset.fallback) return;
    img.parentElement.outerHTML = img.parentElement.dataset.fallback;
  }, true);

  el.favBtn.addEventListener('click', () => toggleFav(state.current));
  el.prevBtn.addEventListener('click', () => step(-1));
  el.nextBtn.addEventListener('click', () => step(1));
  el.fsBtn.addEventListener('click', toggleFullscreen);
  el.video.addEventListener('dblclick', toggleFullscreen);
  if (document.pictureInPictureEnabled) {
    el.pipBtn.addEventListener('click', () => {
      const p = document.pictureInPictureElement ? document.exitPictureInPicture() : el.video.requestPictureInPicture();
      p.catch(() => toast('La ventana flotante no está disponible para este canal'));
    });
  } else el.pipBtn.hidden = true;

  el.video.addEventListener('playing', () => { el.spinner.hidden = true; el.overlay.hidden = true; clearTimeout(startTimer); });
  el.video.addEventListener('waiting', () => { if (state.current) el.spinner.hidden = false; });
  el.video.addEventListener('error', () => { if (state.current && !hls && el.video.getAttribute('src')) fail(state.current); });

  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('previoustrack', () => step(-1));
      navigator.mediaSession.setActionHandler('nexttrack', () => step(1));
    } catch (e) { /* action unsupported */ }
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !el.modal.hidden) { closeModal(); return; }
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement && document.activeElement.tagName);
    if (typing || !el.modal.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === 'ChannelDown') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'ChannelUp') { e.preventDefault(); step(-1); }
    else if (e.key === 'f' || e.key === 'F') toggleFullscreen();
    else if (e.key === '/') { e.preventDefault(); el.search.focus(); }
  });

  $('addBtn').addEventListener('click', openModal);
  $('closeModal').addEventListener('click', closeModal);
  el.modal.addEventListener('click', (e) => { if (e.target === el.modal) closeModal(); });

  $('urlForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const url = $('listUrl').value.trim();
    if (!isWebUrl(url)) { toast('Escribe una dirección que empiece por http:// o https://'); return; }
    addList({ id: Date.now().toString(36), name: $('listName').value.trim() || 'Mi lista', url });
    e.target.reset();
  });

  $('fileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = $('listFile').files[0];
    if (!file) return;
    const text = await file.text();
    const n = parseM3U(text).length;
    if (!n) { toast('Ese archivo no tiene canales en formato M3U'); return; }
    addList({ id: Date.now().toString(36), name: file.name.replace(/\.m3u8?$/i, '') }, text);
    toast(`${n} canales cargados`);
    e.target.reset();
  });

  $('chForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const url = $('chUrl').value.trim();
    if (!isWebUrl(url)) { toast('Escribe una dirección que empiece por http:// o https://'); return; }
    state.mine.push({ name: $('chName').value.trim() || 'Canal', url, logo: '', group: 'Mis canales', tags: [] });
    store.set('mine', state.mine);
    e.target.reset();
    renderSources();
    el.source.value = 'mine';
    closeModal();
    loadSource('mine');
  });

  el.mine.addEventListener('click', (e) => {
    const dl = e.target.closest('[data-del-list]');
    const dc = e.target.closest('[data-del-ch]');
    if (dl) {
      const id = dl.dataset.delList;
      state.lists = state.lists.filter((l) => l.id !== id);
      store.set('lists', state.lists);
      store.drop('cache.list:' + id);
      if (state.source === 'list:' + id) state.source = DEFAULT_SOURCE;
    } else if (dc) {
      state.mine.splice(+dc.dataset.delCh, 1);
      store.set('mine', state.mine);
      if (state.source === 'mine' && !state.mine.length) state.source = DEFAULT_SOURCE;
    } else return;
    renderMine();
    renderSources();
    loadSource(state.source);
  });

  const top = document.querySelector('.top');
  const topObserver = new ResizeObserver(() => document.documentElement.style.setProperty('--top', top.offsetHeight + 'px'));
  topObserver.observe(top);

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  renderSources();
  loadSource(state.source);
})();
