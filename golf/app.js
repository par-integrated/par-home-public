/* Golf Home Base. One file serves the private site and the public export (data.mode). */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  function h(tag, a) {
    const e = document.createElement(tag);
    if (a) for (const k in a) {
      const v = a[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (let i = 2; i < arguments.length; i++) add(e, arguments[i]);
    return e;
  }
  function add(e, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(x => add(e, x)); return; }
    e.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  const txt = x => (x == null ? '' : typeof x === 'string' ? x : Array.isArray(x) ? x.map(txt).join(' ') : typeof x === 'object' ? Object.values(x).map(txt).join(' ') : String(x));
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  function pd(s) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function fmtDate(s) { const d = pd(s); return d ? DOW[d.getDay()] + ', ' + MON[d.getMonth()] + ' ' + d.getDate() : (s || ''); }
  const pad = n => String(n).padStart(3, '0');
  const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b || a + 's');

  let D = null, PUB = false;
  const S = { answers: {}, comments: {}, actions: {}, tasks: {} };
  let DESK = null;
  let db = null, syncState = 'none';
  const pending = new Set();
  const LS = 'golfhome.v1';

  /* ---------- images ---------- */
  function paintCell(el, key, tier) {
    const c = D.cells[key];
    if (!c) return false;
    let t = tier;
    if (!c[t]) t = c.t ? 't' : c.m ? 'm' : null;
    if (!t) return false;
    const a = c[t], sh = D.sheets[t][a[0]];
    el.style.backgroundImage = 'url("img/' + sh.f + '")';
    el.style.backgroundSize = sh.cols * 100 + '% ' + sh.rows * 100 + '%';
    el.style.backgroundPosition = (sh.cols > 1 ? a[1] / (sh.cols - 1) * 100 : 0) + '% ' + (sh.rows > 1 ? a[2] / (sh.rows - 1) * 100 : 0) + '%';
    return true;
  }
  function cell(key, tier, cls, onclick, label) {
    const el = h(onclick ? 'button' : 'div', { class: 'cell ' + (cls || ''), type: onclick ? 'button' : null, 'aria-label': onclick ? (label || 'Open photo') : null, role: onclick ? null : 'img' });
    if (!onclick) el.setAttribute('aria-label', label || '');
    paintCell(el, key, tier || 't');
    if (onclick) el.addEventListener('click', onclick);
    return el;
  }

  /* ---------- lightbox ---------- */
  const LB = { items: [], i: 0, back: null };
  function openLb(items, i) {
    LB.items = items; LB.i = i || 0; LB.back = document.activeElement;
    $('#lb').hidden = false;
    document.body.style.overflow = 'hidden';
    renderLb();
    $('.lbx').focus();
  }
  function renderLb() {
    const it = LB.items[LB.i];
    if (!it) return;
    const im = $('#lbimg');
    im.style.backgroundImage = '';
    paintCell(im, it.key, 'm');
    im.setAttribute('role', 'img'); im.setAttribute('aria-label', it.title || 'Photo');
    const m = $('#lbmeta');
    m.textContent = '';
    m.append(h('h3', { text: it.title || '' }));
    if (it.lines) it.lines.forEach(l => l && m.append(h('p', { class: 'small', text: l })));
    if (it.body) m.append(h('p', { text: it.body }));
    if (it.path) {
      m.append(h('p', { class: 'mono', text: it.path }));
      m.append(h('button', { class: 'btn ghost sm', type: 'button', style: 'color:#F4EFE3;border-color:#cfc7b2', onclick: ev => { try { navigator.clipboard.writeText(it.path); ev.target.textContent = 'Copied'; } catch (e) { ev.target.textContent = 'Select the path above'; } } }, 'Copy local path'));
    }
    if (LB.items.length > 1) m.append(h('p', { class: 'mono', style: 'margin-top:14px', text: (LB.i + 1) + ' of ' + LB.items.length }));
    $('.lbp').hidden = $('.lbf').hidden = LB.items.length < 2;
  }
  function closeLb() {
    $('#lb').hidden = true; document.body.style.overflow = '';
    if (LB.back && LB.back.focus) try { LB.back.focus(); } catch (e) { /* gone */ }
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    const k = a.dataset.act;
    if (k === 'lb-close') closeLb();
    else if (k === 'lb-prev') { LB.i = (LB.i - 1 + LB.items.length) % LB.items.length; renderLb(); }
    else if (k === 'lb-next') { LB.i = (LB.i + 1) % LB.items.length; renderLb(); }
  });
  document.addEventListener('keydown', e => {
    if ($('#lb').hidden) return;
    if (e.key === 'Escape') closeLb();
    else if (e.key === 'ArrowLeft' && LB.items.length > 1) { LB.i = (LB.i - 1 + LB.items.length) % LB.items.length; renderLb(); }
    else if (e.key === 'ArrowRight' && LB.items.length > 1) { LB.i = (LB.i + 1) % LB.items.length; renderLb(); }
  });
  $('#lb').addEventListener('click', e => { if (e.target.id === 'lb') closeLb(); });

  /* ---------- store (db, with this-device fallback) ---------- */
  function loadLocal() {
    try { const j = JSON.parse(localStorage.getItem(LS) || '{}'); ['answers', 'comments', 'actions', 'tasks'].forEach(k => Object.assign(S[k], j[k] || {})); } catch (e) { /* none */ }
  }
  function saveLocal() { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) { /* none */ } }
  function setSync(s) {
    syncState = s;
    const el = $('#sync');
    if (!el) return;
    el.className = 'sync ' + (s === 'ok' ? 'ok' : s === 'none' ? '' : 'local');
    el.textContent = s === 'ok' ? 'Saved to your account' : s === 'err' ? 'Could not save. Kept on this device' : s === 'local' ? 'Saved on this device only' : '';
  }
  async function initDb() {
    if (PUB) return;
    try { db = await (window.claude && window.claude.use ? window.claude.use('db') : null); } catch (e) { db = null; }
    if (!db) { loadLocal(); setSync('local'); return; }
    setSync('ok');
    ['answers', 'comments', 'actions', 'tasks'].forEach(coll => {
      db.collection(coll).onSnapshot(snap => {
        const fresh = {};
        snap.docs.forEach(d => { fresh[d.id] = d.data(); });
        pending.forEach(k => { const [c, id] = k.split('|'); if (c === coll && S[coll][id]) fresh[id] = S[coll][id]; });
        S[coll] = fresh;
        paintAll();
      });
    });
  }
  async function put(coll, id, obj) {
    S[coll][id] = obj;
    paintAll();
    if (!db) { saveLocal(); setSync(PUB ? 'none' : 'local'); return; }
    const k = coll + '|' + id;
    pending.add(k);
    try { await db.doc(coll + '/' + id).set(obj); setSync('ok'); } catch (e) { setSync('err'); saveLocal(); }
    pending.delete(k);
  }

  /* ---------- derived state ---------- */
  function statusOf(p) {
    const a = S.actions[p.id];
    if (a) { if (a.action === 'approve') return 'approved'; if (a.action === 'hold') return 'held'; if (a.action === 'schedule') return 'scheduled'; }
    if (DESK && p.status === 'draft' && DESK.held(p)) return 'held';
    return p.status;
  }
  function dateOf(p) { const a = S.actions[p.id]; return a && a.action === 'schedule' && a.date ? a.date : p.date || ''; }
  const allPosts = () => (D.fos.posts || []).concat(D.bl.posts || []);
  function needCount() {
    if (PUB || !D.needs) return 0;
    return D.needs.decisions.filter(isOpen).length;
  }
  const SEED = {};
  function seedAll() { if (D.needs) D.needs.decisions.concat(D.needs.optional || []).forEach(q => { if (q.seed) SEED[q.id] = q.seed; }); }
  function ansOf(id) { const a = S.answers[id]; if (a && (a.choice || a.note)) return a; const sd = SEED[id]; return sd ? { choice: sd.choice, note: sd.note, savedAt: sd.at, seeded: true } : (a || {}); }
  function isOpen(q) { const a = S.answers[q.id]; if (a && a.choice) return false; return !(q.seed && q.seed.done); }
  function openComments() { return Object.entries(S.comments).filter(([, c]) => c.status !== 'done').sort((a, b) => (b[1].at || '').localeCompare(a[1].at || '')); }

  /* ---------- paint (patch the DOM in place after a data change) ---------- */
  function paintAll() {
    $$('[data-post]').forEach(li => paintPost(li.dataset.post));
    $$('[data-q]').forEach(paintQ);
    $$('[data-chipcount]').forEach(paintChip);
    $$('[data-live]').forEach(el => { el.textContent = live(el.dataset.live); });
    const q = $('#queue'); if (q) renderQueue(q);
    if (DESK) DESK.repaint();
    const nn = $('#nav .n'); if (nn) { const n = needCount(); nn.textContent = n ? n : ''; }
    const hx = $('[data-headline]'); if (hx && hx._set) hx._set();
  }
  function live(k) {
    const ps = allPosts();
    const c = s => ps.filter(p => statusOf(p) === s).length;
    return { draft: c('draft'), approved: c('approved'), held: c('held'), scheduled: c('scheduled'), posted: c('posted'), need: needCount() }[k];
  }
  function paintPost(id) {
    const li = $('[data-post="' + id + '"]');
    if (!li) return;
    const p = li._p;
    const s = statusOf(p);
    const st = $('.st', li); st.className = 'st ' + s; st.textContent = s;
    const dt = $('.date', li);
    const d = dateOf(p);
    dt.textContent = d ? fmtDate(d) + (S.actions[p.id] && S.actions[p.id].action === 'schedule' ? ' (your pick)' : p.date_label && !/^\w{3}, /.test(p.date_label) ? '' : ' (proposed)') : (p.date_label || 'No date yet');
    const cm = $('.cm', li);
    cm.textContent = '';
    Object.entries(S.comments).filter(([, c]) => c.postKey === id).sort((a, b) => (a[1].at || '').localeCompare(b[1].at || '')).forEach(([, c]) => {
      cm.append(h('li', null, h('span', { class: 'kind', text: c.kind === 'change' ? 'Change requested' : 'Comment' }), h('time', { text: (c.at || '').slice(0, 10) }), h('div', { text: c.text })));
    });
    $$('.acts .btn[data-a]', li).forEach(b => b.setAttribute('aria-pressed', S.actions[id] && S.actions[id].action === b.dataset.a ? 'true' : 'false'));
  }
  function paintChip(el) {
    const [brand, st] = el.dataset.chipcount.split(':');
    const ps = brand === 'fos' ? D.fos.posts : D.bl.posts;
    const n = st === 'all' ? ps.length : ps.filter(p => statusOf(p) === st).length;
    $('.n', el).textContent = n;
  }
  function paintQ(box) {
    const id = box.dataset.q, a = ansOf(id);
    $$('.opt-b', box).forEach(b => b.setAttribute('aria-pressed', a.choice === b.dataset.v ? 'true' : 'false'));
    const ta = $('textarea', box); if (ta && document.activeElement !== ta && a.note != null) ta.value = a.note;
    const sv = $('.saved', box);
    if (sv) {
      const sd = SEED[id];
      sv.textContent = a.seeded ? 'Carried over from ' + sd.from + (sd.at ? ', ' + sd.at : '') + '. Tap another option to change it.' + (sd.result ? ' ' + sd.result : '') : a.choice ? 'Saved' + (a.savedAt ? ' ' + a.savedAt.slice(0, 10) : '') : '';
      if (DESK) DESK.outcome(box, a);
    }
  }

  /* ---------- scroll reveal, count-up ---------- */
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let io = null;
  function reveal(root) {
    $$('.rv', root).forEach(el => el.classList.add('in'));
    if (reduce || !('IntersectionObserver' in window)) { $$('.num b[data-to]', root).forEach(b => { b.textContent = b.dataset.to; }); $$('.bar i', root).forEach(i => { i.style.width = i.dataset.w; }); return; }
    $$('.rv', root).forEach(el => el.classList.remove('in'));
    if (io) io.disconnect();
    io = new IntersectionObserver(es => {
      es.forEach(en => {
        if (!en.isIntersecting) return;
        const el = en.target; io.unobserve(el);
        if (el.classList.contains('rv')) el.classList.add('in');
        if (el.matches('.num b[data-to]')) countUp(el);
        if (el.matches('.bar i')) el.style.width = el.dataset.w;
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    $$('.rv,.num b[data-to],.bar i', root).forEach(el => io.observe(el));
    setTimeout(() => $$('.rv', root).forEach(el => el.classList.add('in')), 2500);
  }
  function countUp(b) {
    const to = +b.dataset.to; if (!isFinite(to)) { b.textContent = b.dataset.to; return; }
    const t0 = performance.now(), dur = 900;
    (function f(t) { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); b.textContent = Math.round(to * e).toLocaleString('en-US'); if (k < 1) requestAnimationFrame(f); else b.textContent = to.toLocaleString('en-US'); })(t0);
  }
  function band(cls) { const a = Array.prototype.slice.call(arguments, 1); return h.apply(null, ['section', { class: 'band rv ' + (cls || '') }].concat(a)); }
  function num(val, label, accent) { return h('div', { class: 'num' }, h('b', { class: accent ? 'accent' : '', 'data-to': String(val), text: '0' }), h('span', { text: label })); }
  function liveNum(k, label, accent) { return h('div', { class: 'num' }, h('b', { class: accent ? 'accent' : '', 'data-live': k, text: live(k) }), h('span', { text: label })); }

  /* ---------- nav ---------- */
  const SECTIONS = [
    ['home', 'Ask / do'], ['content', 'Content', 1], ['needs', 'Needs you', 1], ['fos', 'Fade or Snap'], ['bl', 'BirdLab'], ['swing', 'Swing'], ['story', 'Swing story', 1],
    ['courses', 'Courses'], ['branding', 'Branding'], ['images', 'Images'], ['yardages', 'Yardages', 1], ['lab', 'Lab', 1],
  ];
  function buildNav() {
    const nav = $('#nav'); nav.textContent = '';
    SECTIONS.forEach(([k, label, priv]) => {
      if (PUB && priv) return;
      const a = h('a', { href: '#' + k, 'data-k': k, text: PUB && k === 'home' ? 'Home' : label });
      if (k === 'needs') a.append(h('span', { class: 'n', text: needCount() || '' }));
      nav.append(a);
    });
  }
  function markNav(k) { $$('#nav a').forEach(a => { if (a.dataset.k === k) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); const c = $('#nav a[aria-current]'); if (c && c.scrollIntoView) { try { c.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) { /* ok */ } } }

  /* ---------- router ---------- */
  const VIEWS = {};
  function route() {
    if (!D) return;
    const raw = (location.hash || '#home').slice(1).toLowerCase();
    const parts = raw.split('-');
    let k = parts[0], sub = parts[1] || '';
    if (!VIEWS[k] || (PUB && /^(needs|content|yardages|lab|story)$/.test(k))) { k = 'home'; sub = ''; }
    markNav(k);
    const v = $('#view');
    v.textContent = '';
    VIEWS[k](v, sub);
    paintAll();
    reveal(v);
    window.scrollTo(0, 0);
    document.title = (k === 'home' ? '' : (SECTIONS.find(s => s[0] === k) || [0, ''])[1] + ' · ') + 'Golf Home Base';
  }
  window.addEventListener('hashchange', route);

  /* ---------- home ---------- */
  VIEWS.home = function (v) {
    const st = D.stats;
    if (DESK) DESK.home(v);
    const hero = h('section', { class: 'hero' });
    if (!PUB) {
      hero.append(h('div', null, h('p', { class: 'kick', text: 'Home base · ' + fmtDate(D.today) }),
        h('h1', { 'data-headline': '' })));
      const ix = D.scoring.index[D.scoring.index.length - 1];
      hero.append(h('div', { class: 'nums' }, h('div', { class: 'num' }, h('b', { text: ix.i.toFixed(1) }), h('span', { text: 'index ' + ix.d })), h('div', { class: 'num' }, h('b', { text: ix.low.toFixed(1) }), h('span', { text: 'low index' })), DESK ? [num(DESK.rounds, 'scored rounds'), num(DESK.two, 'verified, two sources'), num(DESK.ghin, 'GHIN record only')] : num(D.stats.rounds, 'rounds listed, not checked'), liveNum('draft', 'drafts waiting'), liveNum('approved', 'approved'), liveNum('posted', 'posted'), liveNum('need', 'need you', true)));
      if (DESK) hero.append(h('p', { class: 'small mute', text: 'Round counts: Golf\\Data_Sweep\\README.md, 2026-12-27.' }));
    } else {
      hero.append(h('div', null, h('p', { class: 'kick', text: 'Golf' }), h('h1', { text: 'Course photography, a swing guide and the gear, in plain words.' })));
      hero.append(h('p', { class: 'lede', text: 'Two golf brands, a library of own-camera frames, the photographed courses and a guide to the ten positions of the swing.' }));
      hero.append(h('div', { class: 'nums' }, num(st.frames, 'frames'), num(st.courses_photographed, 'courses photographed'), num(st.fault_cards, 'swing fault cards'), num(10, 'swing positions')));
    }
    v.append(hero);
    const keys = D.gallery.filter(g => g.s !== 'atlas').filter((g, i) => i % Math.max(1, Math.floor(D.gallery.length / 40)) === 0).slice(0, 12);
    const mos = h('div', { class: 'mosaic rv' });
    keys.forEach((g, i) => mos.append(cell(g.k, 't', '', () => openLb(keys.map(x => ({ key: x.k, title: x.place || x.cat, lines: [x.date] })), i), g.place || 'Photo')));
    v.append(mos);
    if (!PUB) {
      const h1 = $('[data-headline]', v);
      const setH = () => { const d = live('draft'), a = live('approved'), p = live('posted'); h1.textContent = p ? p + ' posted, ' + d + ' still drafts.' : a ? 'Nothing has posted. ' + a + ' approved, ' + d + ' more drafts wait on you.' : 'Nothing has posted. ' + d + ' drafts wait on your click.'; };
      setH(); h1._set = setH;
    }
    const rows = h('ul', { class: 'idx' });
    const items = [];
    if (!PUB) items.push(['needs', 'Needs you', 'Every open call in one list: data questions, decisions, and what the brand pages are waiting on.', () => needCount(), 'open']);
    items.push(['fos', 'Fade or Snap', PUB ? 'Golf photographed around the world.' : 'Course photography brand. 46 drafted posts, 22 courses, two articles.', PUB ? st.courses_photographed : st.posts_fos, PUB ? 'courses' : 'posts']);
    items.push(['bl', 'BirdLab', PUB ? 'Goofy equipment photos for golf sickos.' : 'Gear, bench and shop photo dumps. Drafted posts and a content calendar.', PUB ? st.bl_frames : st.posts_bl, PUB ? 'frames' : 'posts']);
    items.push(['swing', 'Swing', 'Ten positions, P1 to P10, and the fault cards in plain English.', st.fault_cards, 'cards']);
    items.push(['courses', 'Courses', PUB ? 'Courses photographed so far.' : 'Every round from GHIN and TheGrint, the ranked list, and every course you have not ranked yet with a suggested slot.', PUB ? st.courses_photographed : st.rounds, PUB ? 'courses' : 'rounds']);
    items.push(['branding', 'Branding', 'Logos, avatars, palettes and type for each brand.', '', '']);
    items.push(['images', 'Images', 'Search every own-camera frame. Thumbnails only; originals stay put.', st.frames, 'frames']);
    if (!PUB) {
      items.push(['yardages', 'Yardages', 'Play numbers pinned from TrackMan: carry ladder, wedge clock, tendencies.', st.rounds ? '' : '', '']);
      items.push(['lab', 'Lab', 'Golf Intel issues, Putting Lab, and the map of every golf project folder.', st.issues, 'issues']);
    }
    items.forEach(([k, t, d, c, u]) => {
      const cc = h('span', { class: 'c' }, h('span', { 'data-cnt': k, text: typeof c === 'function' ? c() : c }), u ? h('small', { text: u }) : null);
      if (typeof c === 'function') { cc.firstChild.setAttribute('data-live', 'need'); }
      rows.append(h('li', null, h('a', { href: '#' + k }, h('span', { class: 't', text: t }), h('span', { class: 'd', text: d }), cc)));
    });
    v.append(band('', h('div', { class: 'cols l' }, h('div', null, h('p', { class: 'kick', text: 'Everything golf' }), rows),
      h('div', null, h('p', { class: 'kick', text: PUB ? 'About' : 'Live pages' }), PUB ? h('p', { text: 'Photographs on this page are the owner\'s own frames. Course notes cite their sources. Nothing here is an offer or a tip.' }) : liveLinks()))));

  };
  function liveLinks() {
    const ul = h('ul', { class: 'rows' });
    D.links.forEach(l => ul.append(h('li', null, h('a', { href: l.u, target: '_blank', rel: 'noopener', text: l.t }), h('div', { class: 'small mute', text: l.d }))));
    D.local_links.forEach(l => ul.append(h('li', null, h('span', { text: l.t }), h('div', { class: 'small mute', text: l.d + ' · ' + l.u }))));
    return ul;
  }

  /* ---------- needs you ---------- */
  function decisionBlock(q) {
    const box = h('div', { class: 'qa', 'data-q': q.id });
    if (q.k) { const c = cell(q.k, 'm', 'qthumb', null, q.title); box.append(c); }
    box.append(h('p', { class: 'qtag', text: q.brand || '' }), h('h3', { text: q.title }), h('p', { text: q.detail }));
    const opts = h('div', { class: 'opts' });
    q.options.forEach(o => {
      const b = h('button', { class: 'opt-b', type: 'button', 'data-v': o.label, 'aria-pressed': 'false' }, h('b', { text: o.label }), h('span', { text: o.explain }));
      b.addEventListener('click', () => { const a = ansOf(q.id); put('answers', q.id, { choice: o.label, note: a.note || '', question: q.title, savedAt: new Date().toISOString() }); });
      opts.append(b);
    });
    box.append(opts);
    if (q.note) {
      const ta = h('textarea', { placeholder: q.notePlaceholder || 'A note, if you want to add one', 'aria-label': 'Note for ' + q.title });
      let t = null;
      ta.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { const a = ansOf(q.id); put('answers', q.id, { choice: a.choice || '', note: ta.value, question: q.title, savedAt: new Date().toISOString() }); }, 700); });
      box.append(ta);
    }
    box.append(h('div', { class: 'saved', 'aria-live': 'polite' }));
    return box;
  }
  VIEWS.needs = function (v) {
    const N = D.needs;
    const open = N.decisions.filter(isOpen), done = N.decisions.filter(q => !isOpen(q));
    v.append(h('section', { class: 'hero' }, h('div', null, h('p', { class: 'kick', text: 'Needs you' }), h('h1', null, h('span', { 'data-live': 'need', text: String(open.length) }), ' calls wait on you, all answered here.')),
      h('p', { class: 'lede', text: 'Every open question from this page, Fade or Snap and BirdLab, in one list. Tap an option and it saves. Answers you already gave were carried over, so nothing is asked twice. Nothing goes anywhere until you say so.' })));
    const brands = ['Rounds data', 'Home', 'Fade or Snap', 'BirdLab Golf'];
    const body = h('div', null);
    brands.forEach(br => {
      const qs = open.filter(q => q.brand === br);
      if (!qs.length) return;
      body.append(h('p', { class: 'kick brandk', text: (br === 'Home' ? 'This site' : br) + ' · ' + plural(qs.length, 'call') }));
      qs.forEach(q => body.append(decisionBlock(q)));
    });
    const links = h('p', { class: 'small mute' }, 'Posts waiting on an Approve click live on the ',
      h('a', { href: '#fos-content', text: 'Fade or Snap' }), ' and ', h('a', { href: '#bl-content', text: 'BirdLab' }), ' Content tabs. ');
    body.append(band('', links));
    v.append(band('', body));
    if (done.length) {
      const dt = h('details', { class: 'fold' }, h('summary', { text: 'Already answered, carried over (' + done.length + ')' }));
      done.forEach(q => dt.append(decisionBlock(q)));
      v.append(band('', dt));
    }
    if ((N.optional || []).length) {
      const dt = h('details', { class: 'fold' }, h('summary', { text: 'Only if you remember: ' + N.optional.length + ' Fade or Snap photos with no hole on record' }));
      N.optional.forEach(q => dt.append(decisionBlock(q)));
      v.append(band('', dt));
    }
    v.append(band('', h('p', { class: 'kick', text: 'Your queue on this page' }), h('div', { id: 'queue' })));
    v.append(band('', h('p', { class: 'small mute', text: 'Answers were copied from the old pages on ' + N.snapshot_at + ' (' + N.hole_answers + ' hole checks you confirmed are already in the posts). The old pages stay up until you say to retire them: ' }),
      h('p', { class: 'small' }, N.old_pages.map((o, i) => [i ? ' · ' : '', h('a', { href: o.u, target: '_blank', rel: 'noopener', text: o.t })]).reduce((x, y) => x.concat(y), []))));
  };
  function renderQueue(box) {
    box.textContent = '';
    const cm = openComments();
    const acts = Object.entries(S.actions).filter(([, a]) => a.action && a.action !== 'reset').sort((a, b) => (b[1].at || '').localeCompare(a[1].at || ''));
    const byId = {}; allPosts().forEach(p => { byId[p.id] = p; });
    const cols = h('div', { class: 'cols' });
    const l = h('div', null, h('h3', { text: 'Change requests and comments (' + cm.length + ')' }));
    if (!cm.length) l.append(h('p', { class: 'mute', text: 'None yet. Add one under any post on a Content tab.' }));
    const ul = h('ul', { class: 'cm' });
    cm.forEach(([, c]) => ul.append(h('li', null, h('span', { class: 'kind', text: (c.kind === 'change' ? 'Change' : 'Comment') + ' · ' + (c.brand === 'fos' ? 'Fade or Snap' : 'BirdLab') }), h('time', { text: (c.at || '').slice(0, 10) }), h('div', null, h('b', { text: (byId[c.postKey] ? byId[c.postKey].title : c.postKey) + ': ' }), c.text))));
    l.append(ul);
    const r = h('div', null, h('h3', { text: 'Approvals, holds and dates you set (' + acts.length + ')' }), h('p', { class: 'small mute', text: 'These record your intent only. Nothing posts or schedules from this page.' }));
    const ul2 = h('ul', { class: 'cm' });
    acts.forEach(([id, a]) => ul2.append(h('li', null, h('span', { class: 'kind', text: a.action + (a.date ? ' · ' + fmtDate(a.date) : '') }), h('time', { text: (a.at || '').slice(0, 10) }), h('div', { text: byId[id] ? byId[id].title : id }))));
    r.append(ul2);
    cols.append(l, r); box.append(cols);
  }

  VIEWS.content = function (v) { if (DESK) DESK.content(v); else v.append(h('p', { class: 'loading', text: 'The content table did not load.' })); };

  /* ---------- brand pages ---------- */
  const F = { fos: { status: 'all', q: '', view: 'list' }, bl: { status: 'all', q: '', view: 'list' } };
  function brandHead(brand, sub, tabs) {
    const b = D[brand];
    const head = h('div', { class: 'bhead' },
      h('p', { class: 'kick', text: brand === 'fos' ? 'Brand one' : 'Brand two' }),
      h('h1', { text: b.name }),
      h('div', { class: 'handle', text: b.handle + (b.web ? ' · ' + b.web : '') }),
      h('p', { class: 'lede', text: b.tagline }));
    const nav = h('nav', { class: 'tabs', 'aria-label': b.name + ' sections' });
    tabs.forEach(([k, label]) => {
      const a = h('a', { href: '#' + brand + (k ? '-' + k : ''), text: label });
      if ((k || '') === (sub || '')) a.setAttribute('aria-current', 'page');
      nav.append(a);
    });
    return [head, nav];
  }
  function brandTabs(brand) {
    if (PUB) return brand === 'fos' ? [['', 'Overview'], ['courses', 'Courses']] : [['', 'Overview']];
    return brand === 'fos' ? [['', 'Overview'], ['content', 'Content'], ['courses', 'Courses'], ['articles', 'Articles']] : [['', 'Overview'], ['content', 'Content'], ['ideas', 'Dumps and ideas']];
  }
  function brandPage(brand) {
    return function (v, sub) {
      const tabs = brandTabs(brand);
      if (!tabs.some(t => t[0] === sub)) sub = '';
      brandHead(brand, sub, tabs).forEach(x => v.append(x));
      const m = { fos: { '': fosOverview, content: content, courses: fosCourses, articles: fosArticles }, bl: { '': blOverview, content: content, ideas: blIdeas } }[brand][sub];
      m(v, brand);
    };
  }
  VIEWS.fos = brandPage('fos');
  VIEWS.bl = brandPage('bl');

  function statLine(brand) {
    return h('div', { class: 'nums' }, num(D[brand].posts.length, 'posts drafted'), brand === 'fos' ? num(D.fos.courses.length, 'courses') : num(D.stats.bl_frames, 'usable frames'), liveNum('approved', 'approved (both)'), liveNum('posted', 'posted'));
  }
  function factsList(arr) { return h('ul', null, arr.map(f => h('li', { text: f }))); }
  function fosOverview(v) {
    const f = D.fos;
    if (PUB) {
      const cols = h('div', { class: 'cols' });
      const left = h('div', null, h('p', { class: 'kick', text: 'The idea' }), h('p', { class: 'lede', text: f.tagline }));
      const right = h('div', null);
      if (f.logo && D.cells[f.logo]) right.append(cell(f.logo, 'm', 'sq', null, 'Fade or Snap profile mark'));
      cols.append(left, right);
      v.append(band('', cols));
      const keys = [].concat.apply([], f.courses.map(c => c.photos.slice(0, 1))).slice(0, 12);
      const g = h('div', { class: 'grid' });
      keys.forEach((k, i) => g.append(cell(k, 't', '', () => openLb(keys.map(x => ({ key: x, title: '' })), i), 'Course photo')));
      v.append(band('', h('p', { class: 'kick', text: 'From the courses' }), g));
      return;
    }
    v.append(band('', statLine('fos')));
    const cadence = h('table', null, h('thead', null, h('tr', null, h('th', { text: 'Where' }), h('th', { text: 'Proposed rhythm' }))), h('tbody', null, f.cadence.map(c => h('tr', null, h('td', { text: c.channel }), h('td', { text: c.rhythm })))));
    const left = h('div', null, h('p', { class: 'kick', text: 'Where it stands' }), factsList(f.facts), h('p', { class: 'kick', text: 'Cadence (a proposal; nothing is scheduled)' }), cadence);
    const right = h('div', { class: 'rail' }, h('p', { class: 'kick', text: 'Open on its own page' }),
      h('p', { text: f.open_questions.length + ' of ' + f.questions_total + ' decisions open as of ' + D.snapshot.read_at + '.' }),
      f.open_questions.length ? h('ul', null, f.open_questions.slice(0, 8).map(q => h('li', { text: q.title }))) : null,
      h('p', null, f.links.map(l => h('a', { href: l.u, target: '_blank', rel: 'noopener', text: l.t + ' ', style: 'display:block;margin:4px 0' }))));
    v.append(band('', h('div', { class: 'cols r' }, left, right)));
    const lg = h('div', { class: 'cols' });
    const logos = h('div', null, h('p', { class: 'kick', text: 'Profile mark' }));
    const grid = h('div', { class: 'grid', style: 'grid-template-columns:repeat(4,1fr)' });
    f.logos.forEach(l => { const c = cell(l.k, 'm', 'sq', null, l.name); grid.append(h('figure', { style: 'margin:0' }, c, h('figcaption', { class: 'small mute', text: l.name + (l.chosen ? ' (live)' : '') }))); });
    logos.append(grid);
    const bios = h('div', null, h('p', { class: 'kick', text: 'Bio' }));
    f.bios.forEach(b => bios.append(h('p', { text: b.text + (b.chosen ? '   [live]' : '') })));
    lg.append(logos, bios);
    v.append(band('', lg));
    const keys = f.posts.map(p => p.image).filter(Boolean).slice(0, 14);
    const g = h('div', { class: 'grid' });
    keys.forEach((k, i) => g.append(cell(k, 't', '', () => openLb(keys.map(x => ({ key: x, title: '' })), i), 'Post photo')));
    v.append(band('', h('p', { class: 'kick', text: 'First frames in the queue' }), g, h('p', null, h('a', { href: '#fos-content', text: 'Open the full content queue' }))));
  }
  function regionNames(rs) { return (rs || []).map(r => typeof r === 'string' ? r : (r.name || r.label || r.key || '')); }
  function fosCourses(v) {
    const list = D.courses.photographed.filter(c => c.photos.length);
    const rows = h('ul', { class: 'rows' });
    list.forEach(c => {
      const strip = h('div', { class: 'slides', style: 'margin:10px 0' });
      c.photos.slice(0, 8).forEach((k, i) => strip.append(cell(k, 'm', '', () => openLb(c.photos.map(x => ({ key: x, title: c.name, lines: [c.where] })), i), c.name)));
      const facts = (c.facts || []).slice(0, 5).map(x => h('li', { text: txt(x) }));
      const d = h('details', null, h('summary', null, h('div', { class: 'sum' }, h('span', { class: 't', text: c.name }), h('span', { class: 'id', text: (c.region || '') + ' · ' + plural(c.photos.length, 'photo') }))), strip, c.where ? h('p', { class: 'small mute', text: c.where }) : null, facts.length ? h('ul', null, facts) : null);
      if (!PUB && c.sources && c.sources.length) d.append(h('p', { class: 'small mute', text: 'Sources: ' + c.sources.map(s => txt(s)).join('; ').slice(0, 400) }));
      rows.append(h('li', null, d));
    });
    v.append(band('', h('p', { class: 'kick', text: plural(list.length, 'course') + ' photographed' }), rows));
  }
  function fosArticles(v) {
    const rows = h('ul', { class: 'rows' });
    D.fos.articles.forEach(a => {
      const body = h('div', { class: 'cap', style: 'margin-top:12px' });
      const doc = new DOMParser().parseFromString(a.html || '', 'text/html');
      $$('h1,h2,h3,p,li', doc.body).forEach(n => { const t = n.textContent.trim(); if (!t) return; body.append(h(/^h/i.test(n.tagName) ? 'h3' : 'p', { text: t, style: 'margin:.9em 0 .3em' })); });
      rows.append(h('li', null, h('details', null, h('summary', null, h('div', { class: 'sum' }, h('span', { class: 't', text: a.title }), h('span', { class: 'st draft', text: a.status || 'draft' }))), h('p', { class: 'mute', text: a.dek }), body)));
    });
    v.append(band('', h('p', { class: 'kick', text: 'Long reads, one every two weeks once the account is live' }), rows));
  }
  function blOverview(v) {
    const b = D.bl;
    if (PUB) {
      v.append(band('', h('div', { class: 'cols' }, h('div', null, h('p', { class: 'kick', text: 'The idea' }), h('p', { class: 'lede', text: b.tagline })), h('div', null, b.web ? h('p', { text: b.web }) : null))));
      const g = h('div', { class: 'grid' });
      const keys = D.gallery.filter(x => x.s === 'bl').slice(0, 14).map(x => x.k);
      keys.forEach((k, i) => g.append(cell(k, 't', '', () => openLb(keys.map(x => ({ key: x, title: '' })), i), 'Gear photo')));
      v.append(band('', h('p', { class: 'kick', text: 'Frames' }), g));
      return;
    }
    v.append(band('', statLine('bl')));
    const c = b.counts || {};
    const counts = h('table', null, h('tbody', null, Object.entries(c).filter(([, x]) => typeof x !== 'object').map(([k, x]) => h('tr', null, h('td', { text: k.replace(/_/g, ' ') }), h('td', { class: 'r' }, h('span', { class: 'hand', text: String(x) }))))));
    const left = h('div', null, h('p', { class: 'kick', text: 'Where it stands' }), b.status_line ? h('p', { text: b.status_line }) : null, factsList(b.facts), h('p', { class: 'kick', text: 'Cadence (a proposal; nothing is scheduled)' }), b.cadence.map(x => h('p', { text: x.channel + ': ' + x.rhythm })));
    const right = h('div', { class: 'rail' }, h('p', { class: 'kick', text: 'In the hub' }), counts, h('p', { class: 'kick', style: 'margin-top:18px', text: 'Open on its own page' }),
      h('p', { text: b.open_questions.length + ' of ' + b.questions_total + ' decisions open as of ' + D.snapshot.read_at + '.' }),
      b.open_questions.length ? h('ul', null, b.open_questions.slice(0, 8).map(q => h('li', { text: q.title }))) : null,
      b.links.map(l => h('a', { href: l.u, target: '_blank', rel: 'noopener', text: l.t, style: 'display:block' })));
    v.append(band('', h('div', { class: 'cols r' }, left, right)));
    const av = h('div', { class: 'grid', style: 'grid-template-columns:repeat(4,1fr)' });
    b.avatars.forEach(a => av.append(h('figure', { style: 'margin:0' }, cell(a.k, 'm', 'sq', null, a.name), h('figcaption', { class: 'small mute', text: a.name }))));
    v.append(band('', h('p', { class: 'kick', text: 'Avatar options (your pick is pending)' }), av));
  }
  function blIdeas(v) {
    const b = D.bl;
    const secs = {};
    b.hub.forEach(it => { (secs[it.section] = secs[it.section] || []).push(it); });
    const names = Object.keys(secs);
    const lab = k => { const hs = b.hub_sections; if (hs && !Array.isArray(hs) && hs[k]) return typeof hs[k] === 'string' ? hs[k] : (hs[k].label || hs[k].title || k); if (Array.isArray(hs)) { const x = hs.find(y => y.id === k || y.key === k); if (x) return x.label || x.title || k; } return k; };
    const cur = { s: names[0], q: '' };
    const out = h('ul', { class: 'rows' });
    const cnt = h('span', { class: 'count' });
    function draw() {
      out.textContent = '';
      const q = cur.q.toLowerCase();
      const its = secs[cur.s].filter(it => !q || txt([it.title, it.summary, it.body, it.facts]).toLowerCase().includes(q));
      cnt.textContent = its.length + ' shown';
      its.slice(0, 150).forEach(it => {
        const body = h('div', { class: 'dbody' });
        if (it.summary) body.append(h('div', null, h('h4', { text: 'Summary' }), h('p', { text: txt(it.summary) })));
        if (it.body) body.append(h('div', null, h('h4', { text: 'Detail' }), h('p', { class: 'cap', text: txt(it.body) })));
        if (it.facts && (Array.isArray(it.facts) ? it.facts.length : true)) body.append(h('div', null, h('h4', { text: 'Facts' }), h('ul', null, (Array.isArray(it.facts) ? it.facts : Object.entries(it.facts).map(e => e[0] + ': ' + txt(e[1]))).map(f => h('li', { text: txt(f) })))));
        out.append(h('li', null, h('details', null, h('summary', null, h('div', { class: 'sum' }, h('span', { class: 't', text: it.title || it.id }), h('span', { class: 'id', text: [it.type, it.status, it.date].filter(Boolean).join(' · ') }))), body)));
      });
    }
    const chips = h('div', { class: 'chips' });
    names.forEach(n => { const c = h('button', { class: 'chip', type: 'button', 'aria-pressed': n === cur.s ? 'true' : 'false' }, lab(n), h('span', { class: 'n', text: secs[n].length })); c.addEventListener('click', () => { cur.s = n; $$('.chip', chips).forEach(x => x.setAttribute('aria-pressed', 'false')); c.setAttribute('aria-pressed', 'true'); draw(); }); chips.append(c); });
    const q = h('input', { type: 'search', placeholder: 'Search the hub', 'aria-label': 'Search the hub' });
    q.addEventListener('input', () => { cur.q = q.value; draw(); });
    v.append(band('', h('div', { class: 'tool' }, chips, h('div', { class: 'grow' }, q), cnt), out));
    draw();
  }

  /* ---------- content tab (posts, calendar, comments) ---------- */
  function content(v, brand) {
    const b = D[brand], f = F[brand];
    const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter by status' });
    ['all', 'draft', 'approved', 'held', 'scheduled', 'posted'].forEach(s => {
      const c = h('button', { class: 'chip', type: 'button', 'data-chipcount': brand + ':' + s, 'aria-pressed': f.status === s ? 'true' : 'false' }, s, h('span', { class: 'n', text: '' }));
      c.addEventListener('click', () => { f.status = s; $$('.chip', chips).forEach(x => x.setAttribute('aria-pressed', 'false')); c.setAttribute('aria-pressed', 'true'); draw(); });
      chips.append(c);
    });
    const q = h('input', { type: 'search', placeholder: 'Search titles and captions', 'aria-label': 'Search posts', value: f.q });
    q.addEventListener('input', () => { f.q = q.value; draw(); });
    const vw = h('div', { class: 'chips', role: 'group', 'aria-label': 'View' });
    [['list', 'List'], ['cal', 'Calendar']].forEach(([k, l]) => { const c = h('button', { class: 'chip', type: 'button', 'aria-pressed': f.view === k ? 'true' : 'false' }, l); c.addEventListener('click', () => { f.view = k; $$('.chip', vw).forEach(x => x.setAttribute('aria-pressed', 'false')); c.setAttribute('aria-pressed', 'true'); draw(); }); vw.append(c); });
    const cnt = h('span', { class: 'count' });
    const out = h('div');
    v.append(band('', h('p', { class: 'lede', text: 'Approve, hold or pick a date for any post, and leave a comment or ask for a change. Each tap saves to your account and records intent only: nothing is posted, scheduled or sent from here.' }),
      h('div', { class: 'tool' }, chips, vw, h('div', { class: 'grow' }, q), cnt), out));
    function draw() {
      out.textContent = '';
      const qq = f.q.toLowerCase();
      const ps = b.posts.filter(p => (f.status === 'all' || statusOf(p) === f.status) && (!qq || (p.title + ' ' + p.caption + ' ' + (p.options || []).join(' ')).toLowerCase().includes(qq)));
      cnt.textContent = ps.length + ' of ' + b.posts.length;
      if (f.view === 'cal') { calendar(out, brand, ps); }
      else {
        const ul = h('ul', { class: 'posts' });
        ps.forEach(p => ul.append(postRow(p, brand)));
        if (!ps.length) ul.append(h('li', { class: 'mute', style: 'padding:24px 0', text: 'No posts match.' }));
        out.append(ul);
      }
      paintAll();
    }
    v._jump = id => { f.view = 'list'; f.status = 'all'; f.q = ''; q.value = ''; $$('.chip', vw).forEach((x, i) => x.setAttribute('aria-pressed', i === 0 ? 'true' : 'false')); $$('.chip', chips).forEach((x, i) => x.setAttribute('aria-pressed', i === 0 ? 'true' : 'false')); draw(); const el = $('[data-post="' + id + '"]'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    window._jump = v._jump;
    draw();
  }
  function postRow(p, brand) {
    const li = h('li', { class: 'post', 'data-post': p.id }); li._p = p;
    const imgs = p.images || [];
    const slides = h('div', { class: 'slides' + (imgs.length < 2 ? ' one' : '') });
    const lbItems = imgs.map((k, i) => ({ key: k, title: p.title, lines: [(i + 1) + ' of ' + imgs.length], body: i === 0 ? p.caption : '' }));
    imgs.slice(0, 10).forEach((k, i) => slides.append(cell(k, 'm', '', () => openLb(lbItems, i), p.title + ', slide ' + (i + 1))));
    if (!imgs.length) slides.append(h('div', { class: 'cell', style: 'display:flex;align-items:center;justify-content:center;font:12px var(--mono);color:var(--mute)', text: 'No image' }));
    li.append(h('div', null, slides, p.alt ? h('p', { class: 'small mute', style: 'margin-top:8px', text: 'Alt: ' + p.alt }) : null));
    const right = h('div');
    right.append(h('div', { class: 'meta' }, h('span', { class: 'st draft', text: 'draft' }), h('span', { class: 'date', text: '' }), p.persona ? h('span', { class: 'date', text: p.persona }) : null));
    right.append(h('h3', { text: p.title }));
    const cap = h('div', { class: 'cap clamp', text: p.caption || '(no caption yet)' });
    right.append(cap);
    if ((p.caption || '').length > 260) { const t = h('button', { class: 'linkbtn', type: 'button', text: 'Read the full caption' }); t.addEventListener('click', () => { const c = cap.classList.toggle('clamp'); t.textContent = c ? 'Read the full caption' : 'Fold it up'; }); right.append(t); }
    else cap.classList.remove('clamp');
    const opts = (p.options || []).slice(1), xo = p.x_options || [];
    if (opts.length || xo.length) {
      const d = h('details', { class: 'opt' }, h('summary', { class: 'linkbtn', text: (opts.length ? plural(opts.length, 'other caption option') : '') + (xo.length ? (opts.length ? ' and ' : '') + plural(xo.length, 'X version') : '') }));
      opts.forEach((o, i) => d.append(h('div', null, h('div', { class: 'k', text: 'Option ' + (i + 2) }), h('p', { text: o }))));
      xo.forEach((o, i) => d.append(h('div', null, h('div', { class: 'k', text: 'X version ' + (i + 1) }), h('p', { text: txt(o) }))));
      right.append(d);
    }
    if (p.note) right.append(h('p', { class: 'small mute', style: 'margin-top:8px', text: p.note }));
    const acts = h('div', { class: 'acts' });
    [['approve', 'Approve', 'btn ok sm'], ['hold', 'Hold', 'btn warn sm']].forEach(([a, l, cl]) => {
      const b = h('button', { class: cl, type: 'button', 'data-a': a, 'aria-pressed': 'false' }, l);
      b.addEventListener('click', () => put('actions', p.id, { postKey: p.id, brand, action: a, at: new Date().toISOString() }));
      acts.append(b);
    });
    const di = h('input', { type: 'date', 'aria-label': 'Date for ' + p.title, min: D.today, value: p.date || '' });
    const sb = h('button', { class: 'btn ghost sm', type: 'button', 'data-a': 'schedule', 'aria-pressed': 'false' }, 'Pick this date');
    sb.addEventListener('click', () => { if (!di.value) { di.focus(); return; } put('actions', p.id, { postKey: p.id, brand, action: 'schedule', date: di.value, at: new Date().toISOString() }); });
    const rb = h('button', { class: 'btn ghost sm', type: 'button' }, 'Reset');
    rb.addEventListener('click', () => put('actions', p.id, { postKey: p.id, brand, action: 'reset', at: new Date().toISOString() }));
    acts.append(h('label', null, di), sb, rb);
    right.append(acts);
    const fb = h('div', { class: 'fb' }, h('ul', { class: 'cm' }));
    const ta = h('textarea', { placeholder: 'Comment, or what to change (caption, photo, order, timing)', 'aria-label': 'Comment on ' + p.title });
    const row = h('div', { class: 'row' });
    [['comment', 'Save comment', 'btn ghost sm'], ['change', 'Request a change', 'btn sm']].forEach(([kind, l, cl]) => {
      const b = h('button', { class: cl, type: 'button' }, l);
      b.addEventListener('click', () => { const t = ta.value.trim(); if (!t) { ta.focus(); return; } put('comments', p.id + '-' + Date.now().toString(36), { postKey: p.id, brand, kind, text: t, title: p.title, at: new Date().toISOString(), status: 'open' }); ta.value = ''; });
      row.append(b);
    });
    fb.append(ta, row);
    right.append(fb);
    li.append(right);
    return li;
  }
  function calendar(out, brand, ps) {
    const slots = brand === 'fos' ? [2, 4, 0] : [];
    const ev = {};
    ps.forEach(p => { const d = dateOf(p); if (d) (ev[d] = ev[d] || []).push(p); });
    const dates = Object.keys(ev).sort();
    const today = pd(D.today);
    let start = new Date(today.getFullYear(), today.getMonth(), 1);
    let end = new Date(today.getFullYear(), today.getMonth() + 2, 1);
    if (dates.length) { const a = pd(dates[0]), z = pd(dates[dates.length - 1]); if (a < start) start = new Date(a.getFullYear(), a.getMonth(), 1); const ze = new Date(z.getFullYear(), z.getMonth(), 1); if (ze > end) end = ze; }
    for (let m = new Date(start); m <= end; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
      out.append(h('div', { class: 'calh', text: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m.getMonth()] + ' ' + m.getFullYear() }));
      const g = h('div', { class: 'cal' });
      DOW.forEach(d => g.append(h('div', { class: 'dow', text: d })));
      for (let i = 0; i < m.getDay(); i++) g.append(h('div', { class: 'day off' }));
      const dim = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
      for (let d = 1; d <= dim; d++) {
        const dt = new Date(m.getFullYear(), m.getMonth(), d), k = iso(dt);
        const cl = 'day' + (k === D.today ? ' today' : '') + (slots.includes(dt.getDay()) && dt >= today ? ' slot' : '');
        const c = h('div', { class: cl }, String(d));
        (ev[k] || []).forEach(p => { const s = statusOf(p); const a = h('button', { class: 'ev ' + s, type: 'button', style: 'text-align:left;background:none;border-left:0;border-right:0;border-bottom:0;cursor:pointer;width:100%;padding:3px 0', title: p.title + ' (' + s + ')', text: p.title }); a.addEventListener('click', () => window._jump(p.id)); c.append(a); });
        g.append(c);
      }
      out.append(g);
    }
    const und = ps.filter(p => !dateOf(p));
    out.append(h('p', { class: 'small mute', style: 'margin-top:18px', text: und.length + ' of the shown posts have no date. ' + (brand === 'fos' ? 'The marked slots are the proposed Tuesday, Thursday and Sunday rhythm. ' : '') + 'Dates drawn from the drafts are proposals. A date you pick under a post shows here too.' }));
  }

  /* ---------- swing ---------- */
  const SW = { p: '', q: '', cat: '' };
  VIEWS.swing = function (v) {
    const s = D.swing;
    if (!PUB) v.append(band('', h('p', null, h('a', { href: '#story', text: 'Your swing over the years: what changed, what stayed' }))));
    v.append(h('section', { class: 'hero' }, h('div', null, h('p', { class: 'kick', text: 'Swing library' }), h('h1', { text: 'Ten positions, ' + plural(s.cards.length, 'fault card') + ', all in plain English.' })),
      h('div', { class: 'nums' }, num(10, 'positions'), num(s.cards.length, 'fault cards'), !PUB && s.stats.sources ? num(s.stats.sources, 'sources') : null, !PUB && s.stats.passages ? num(s.stats.passages, 'passages searched') : null)));
    const rail = h('div', { class: 'prail', role: 'group', 'aria-label': 'Swing positions' });
    s.positions.forEach(p => { const b = h('button', { type: 'button', 'aria-pressed': SW.p === p.p ? 'true' : 'false', title: p.what }, h('span', { class: 'p', text: p.p }), h('span', { class: 'n', text: p.name })); b.addEventListener('click', () => { SW.p = SW.p === p.p ? '' : p.p; $$('button', rail).forEach(x => x.setAttribute('aria-pressed', 'false')); if (SW.p) b.setAttribute('aria-pressed', 'true'); draw(); info(); }); rail.append(b); });
    const pinfo = h('p', { class: 'lede', style: 'margin-top:14px' });
    function info() { const p = s.positions.find(x => x.p === SW.p); pinfo.textContent = p ? p.p + ', ' + p.name + '. ' + p.what : 'Tap a position to see which fault cards belong to it.'; }
    v.append(band('', rail, pinfo));
    if (!PUB && s.frames.length) {
      const bySw = {};
      s.frames.forEach(f => { (bySw[f.swing] = bySw[f.swing] || {})[f.p] = f; });
      const wrap = h('div');
      Object.keys(bySw).forEach((sw, si) => {
        const row = h('div', { class: 'frames', style: 'margin-bottom:16px' });
        const have = s.positions.filter(p => bySw[sw][p.p]);
        const items = have.map(p => ({ key: bySw[sw][p.p].k, title: 'Your swing ' + (si + 1) + ', ' + p.p + ' ' + p.name, lines: ['Down the line, cleared frame'] }));
        have.forEach((p, i) => row.append(h('figure', null, cell(bySw[sw][p.p].k, 'm', '', () => openLb(items, i), p.p + ' ' + p.name), h('figcaption', { text: p.p }))));
        wrap.append(row);
      });
      v.append(band('', h('p', { class: 'kick', text: 'Your own swings, down the line' }), wrap, s.frames_note ? h('p', { class: 'small mute', text: s.frames_note }) : null));
    }
    const cats = h('div', { class: 'chips' });
    const allc = h('button', { class: 'chip', type: 'button', 'aria-pressed': 'true' }, 'all'); cats.append(allc);
    const catName = {}; s.categories.forEach(c => { catName[c.id] = c.name; });
    const used = [...new Set(s.cards.map(c => c.category))];
    const cb = [allc];
    used.forEach(cid => { const b = h('button', { class: 'chip', type: 'button', 'aria-pressed': 'false' }, catName[cid] || cid, h('span', { class: 'n', text: s.cards.filter(c => c.category === cid).length })); b.addEventListener('click', () => { SW.cat = cid; cb.forEach(x => x.setAttribute('aria-pressed', 'false')); b.setAttribute('aria-pressed', 'true'); draw(); }); cats.append(b); cb.push(b); });
    allc.addEventListener('click', () => { SW.cat = ''; cb.forEach(x => x.setAttribute('aria-pressed', 'false')); allc.setAttribute('aria-pressed', 'true'); draw(); });
    const q = h('input', { type: 'search', placeholder: 'Search the cards (slice, early extension, casting)', 'aria-label': 'Search fault cards' });
    q.addEventListener('input', () => { SW.q = q.value; draw(); });
    const cnt = h('span', { class: 'count' });
    const list = h('ul', { class: 'rows' });
    v.append(band('', h('p', { class: 'kick', text: 'Fault cards' }), h('div', { class: 'tool' }, cats, h('div', { class: 'grow' }, q), cnt), list));
    function sec(title, arr) { return arr && arr.length ? h('div', null, h('h4', { text: title }), h('ul', null, arr.map(x => h('li', { text: typeof x === 'string' ? x : (x.name ? x.name + (x.how ? ': ' + x.how : '') : txt(x)) })))) : null; }
    function draw() {
      list.textContent = '';
      const qq = SW.q.toLowerCase();
      const cs = s.cards.filter(c => (!SW.p || c.p.includes(SW.p)) && (!SW.cat || c.category === SW.cat) && (!qq || (c.name + ' ' + c.what + ' ' + c.why).toLowerCase().includes(qq)));
      cnt.textContent = cs.length + ' of ' + s.cards.length;
      cs.forEach(c => {
        const body = h('div', { class: 'dbody' }, h('div', null, h('h4', { text: 'What it is' }), h('p', { text: c.what || '' }), h('h4', { text: 'Why it happens' }), h('p', { text: c.why || '' })),
          sec('What it tends to do', c.tendencies), sec('Swing thoughts', c.thoughts), sec('Practice', c.practice), PUB ? null : sec('Body screens', c.screens), PUB ? null : sec('Fixes', c.fixes), PUB ? null : (c.tour_pro ? h('div', null, h('h4', { text: 'Tour pro' }), h('p', { text: txt(c.tour_pro) })) : null), PUB ? null : sec('Feels', c.feels));
        list.append(h('li', null, h('details', null, h('summary', null, h('div', { class: 'sum' }, h('span', { class: 't', text: c.name }), h('span', { class: 'id', text: c.id + (c.p.length ? ' · ' + c.p.join(', ') : '') }))), body)));
      });
      if (!cs.length) list.append(h('li', { class: 'mute', text: 'No cards match.' }));
    }
    info(); draw();
    if (!PUB) v.append(band('', h('p', { class: 'small mute', text: 'Position map is a reading aid: cards are filed by the part of the swing they describe. Full text search of ' + (s.stats.passages || 0).toLocaleString('en-US') + ' passages lives in the library itself.' }), h('ul', { class: 'pathlist' }, s.paths.map(x => h('li', { text: x })))));
  };

  /* ---------- swing story (private only) ---------- */
  VIEWS.story = function (v) {
    v.append(h('iframe', { src: 'swing-report.html', title: 'Your swing over the years', style: 'display:block;width:100%;height:calc(100vh - 80px);border:0' }));
  };

  /* ---------- courses ---------- */
  const CR = { q: '', sort: 'rank', only: false };
  function scoreChips(arr, best) { return h('div', null, arr.map(x => h('span', { class: 'sc' + (x[1] === best ? ' b' : ''), title: x[0], text: (+x[0].slice(5,7)) + '/' + (+x[0].slice(8)) + '/' + x[0].slice(2,4) + '  ' + x[1] }))); }
  function spark(pts, key, lo, hi) {
    const W = 600, H = 120, P = 22;
    const xs = pts.map(p => +pd(p.d)), x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    const X = t => P + (t - x0) / (x1 - x0 || 1) * (W - 2 * P), Y = v => 8 + (hi - v) / (hi - lo) * (H - 30);
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('class', 'spark'); svg.setAttribute('preserveAspectRatio', 'none');
    const mk = (t, at) => { const e = document.createElementNS(ns, t); Object.keys(at).forEach(k => e.setAttribute(k, at[k])); svg.appendChild(e); return e; };
    for (let v = Math.ceil(lo); v <= hi; v += 1) { mk('line', { x1: P, x2: W - P, y1: Y(v), y2: Y(v), stroke: '#CFC7B2', 'stroke-width': .5 }); const t = mk('text', { x: 0, y: Y(v) + 3 }); t.textContent = v; }
    let d = '', prevYr = '';
    pts.forEach((p, i) => { d += (i && (+pd(p.d) - +pd(pts[i - 1].d)) < 1000 * 86400 * 200 ? 'L' : 'M') + X(+pd(p.d)).toFixed(1) + ' ' + Y(p[key]).toFixed(1); const yr = p.d.slice(0, 4); if (yr !== prevYr) { const t = mk('text', { x: X(+pd(p.d)), y: H - 4 }); t.textContent = yr; prevYr = yr; } });
    mk('path', { d: d, fill: 'none', stroke: '#1F4A3A', 'stroke-width': 2 });
    const last = pts[pts.length - 1]; mk('circle', { cx: X(+pd(last.d)), cy: Y(last[key]), r: 3.5, fill: '#A33B1F' });
    return svg;
  }
  VIEWS.courses = function (v) {
    const c = D.courses, SC = D.scoring;
    if (!PUB) {
      const R = SC.rounds.filter(r => !r.nine), ix = SC.index[SC.index.length - 1];
      const played = new Set(R.map(r => r.c)).size;
      v.append(h('section', { class: 'hero' }, h('div', null, h('p', { class: 'kick', text: 'Courses and scoring · rebuilt ' + SC.built }), h('h1', { text: R.length + ' rounds at ' + played + ' courses: your full GHIN history plus every round file on your PC.' })),
        h('p', { class: 'lede', text: SC.sources + ' Course names are matched exactly, never by shared words.' }),
        h('div', { class: 'nums' }, h('div', { class: 'num' }, h('b', { text: ix.i.toFixed(1) }), h('span', { text: 'GHIN index ' + ix.d })), h('div', { class: 'num' }, h('b', { text: ix.low.toFixed(1) }), h('span', { text: 'low index' })), num(R.length, '18-hole rounds'), num(played, 'courses played'), num(c.ranked.length, 'ranked'), num(c.unrated.length, 'not ranked yet', true))));
      { const cnt = {}; SC.rounds.forEach(r => { const k = r.src.split('+')[0]; cnt[k] = (cnt[k] || 0) + 1; });
        v.append(h('p', { class: 'small mute', text: 'Where they come from: ' + Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(e => e[0] + ' ' + e[1]).join(' · ') + ' (9-hole rounds included in these counts). ' + (SC.noscore ? SC.noscore.length + ' more days on a course show up only in GPS photos with no score.' : '') })); }
      SC.gaps.forEach(g => v.append(h('p', { class: 'gapnote', text: 'No email record for ' + g.label + '. Rounds in that window are missing here until a GHIN or TheGrint export is loaded (see Needs you).' })));
      // index + by year
      const yrs = {}; R.filter(r => !(+r.cr && +r.cr < 62)).forEach(r => { const y = r.d.slice(0, 4); (yrs[y] = yrs[y] || []).push(r.s); });
      const yb = h('div', { class: 'yr' }, Object.keys(yrs).sort().reverse().map(y => { const a = yrs[y]; return h('div', null, h('b', { text: Math.min.apply(null, a) }), h('span', { text: y + ' best · avg ' + (a.reduce((p, q) => p + q, 0) / a.length).toFixed(1) + ' · ' + a.length + ' rds' })); }));
      v.append(band('', h('div', { class: 'cols' }, h('div', null, h('p', { class: 'kick', text: 'Handicap index from GHIN revision emails (2020 on; the export carries scores, not index)' }), spark(SC.index, 'i', 2, 9)), h('div', null, h('p', { class: 'kick', text: 'By year (par-3 and executive courses left out)' }), yb))));
      // ranked
      const q = h('input', { type: 'search', placeholder: 'Find a course or architect', 'aria-label': 'Find a course' });
      const sel = h('select', { 'aria-label': 'Sort' }, h('option', { value: 'rank', text: 'By rank' }), h('option', { value: 'rounds', text: 'Most rounds' }), h('option', { value: 'best', text: 'Best score' }), h('option', { value: 'name', text: 'A to Z' }));
      const ck = h('input', { type: 'checkbox' });
      const cnt = h('span', { class: 'count' });
      const tb = h('tbody');
      const tbl = h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, ['#', 'Course', 'Where', 'Architect', 'Rds', 'Best', 'Avg', 'Last', 'Every score', 'Photos'].map((t, i) => h('th', { class: i >= 4 && i <= 6 ? 'r' : '', text: t })))), tb));
      v.append(band('', h('h2', { text: 'Your ranking' }), h('div', { class: 'tool' }, h('div', { class: 'grow' }, q), sel, h('label', { class: 'small' }, ck, ' played only'), cnt), tbl,
        h('p', { class: 'small mute', style: 'margin-top:8px', text: 'Grey italics: the old PC ledger had rounds here, dated inside an email gap. Not verified; kept so nothing disappears.' })));
      const draw = () => {
        tb.textContent = '';
        const qq = q.value.toLowerCase();
        let rs = c.ranked.filter(r => (!qq || (r.name + ' ' + r.designer + ' ' + r.where).toLowerCase().includes(qq)) && (!ck.checked || r.rounds || r.legacy));
        const so = sel.value;
        rs = rs.slice().sort((a, b) => so === 'rounds' ? b.rounds - a.rounds : so === 'best' ? (a.best || 999) - (b.best || 999) : so === 'name' ? a.name.localeCompare(b.name) : a.rank - b.rank);
        cnt.textContent = rs.length + ' shown';
        rs.forEach(r => {
          const lg = r.legacy;
          tb.append(h('tr', { class: 'row' }, h('td', { text: r.rank }), h('td', null, h('b', { text: r.name })), h('td', { class: 'small', text: r.where }), h('td', { class: 'small', text: r.designer }),
            h('td', { class: 'r' + (lg ? ' legacy' : ''), text: r.rounds || (lg ? lg.rounds + '?' : '') }), h('td', { class: 'r' }, r.best ? h('span', { class: 'hand', text: r.best }) : lg && lg.best ? h('span', { class: 'legacy', text: lg.best + '?' }) : ''),
            h('td', { class: 'r small', text: r.avg || '' }), h('td', { class: 'small' + (lg ? ' legacy' : ''), text: r.last || (lg ? lg.last : '') }), h('td', null, r.scores.length ? scoreChips(r.scores, r.best) : ''),
            h('td', null, r.photos.length ? h('button', { class: 'linkbtn', type: 'button', onclick: () => openLb(r.photos.map(k => ({ key: k, title: r.name, lines: [r.where] })), 0) }, r.photos.length + '') : '')));
        });
      };
      q.addEventListener('input', draw); sel.addEventListener('change', draw); ck.addEventListener('change', draw); draw();
      // unrated
      const ub = h('tbody');
      c.unrated.forEach(u => ub.append(h('tr', { class: 'row' }, h('td', null, u.suggest ? h('span', { class: 'hand', text: '#' + u.suggest }) : h('span', { class: 'mute small', text: 'below 62' })), h('td', null, h('b', { text: u.name }), u.why ? h('div', { class: 'small mute', text: u.why }) : null), h('td', { class: 'small', text: u.region || '' }),
        h('td', { class: 'r', text: u.rounds }), h('td', { class: 'r' }, h('span', { class: 'hand', text: u.best })), h('td', { class: 'small', text: u.last }), h('td', null, scoreChips(u.scores, u.best)))));
      v.append(band('', h('h2', { text: c.unrated.length + ' courses you have played but not ranked' }),
        h('p', { class: 'small mute', text: 'Suggested slot is my call, not yours: where it would land in your list given what is above and below it. Everything marked below 62 is a muni, a resort or a one-off. Tell me where any of them belong and the list updates.' }),
        h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, ['Suggested', 'Course', 'Region', 'Rds', 'Best', 'Last', 'Every score'].map((t, i) => h('th', { class: i === 3 || i === 4 ? 'r' : '', text: t })))), ub))));
      // architects
      v.append(band('', h('p', { class: 'kick', text: 'Architects on the ranked list' }), h('p', { class: 'small', text: c.architects.map(a => a.name + ' ' + a.n).join(' · ') })));
    } else {
      v.append(h('section', { class: 'hero' }, h('div', null, h('p', { class: 'kick', text: 'Courses' }), h('h1', { text: plural(c.photographed.filter(x => x.photos.length).length, 'course') + ' photographed so far.' }))));
    }
    const list = c.photographed.filter(x => x.photos.length);
    const g = h('div', { class: 'cols' });
    list.forEach(cc => {
      const strip = h('div', { class: 'slides' });
      cc.photos.slice(0, 6).forEach((k, i) => strip.append(cell(k, 'm', '', () => openLb(cc.photos.map(x => ({ key: x, title: cc.name, lines: [cc.where] })), i), cc.name)));
      g.append(h('div', { style: 'margin-bottom:22px' }, h('h3', { text: cc.name }), h('p', { class: 'small mute', text: [cc.region, cc.where].filter(Boolean).join(' · ') }), strip));
    });
    v.append(band('', h('p', { class: 'kick', text: 'Photographed' }), g));
  };

  /* ---------- branding ---------- */
  function swatches(pal) { return h('div', { class: 'sw' }, pal.map(p => h('div', null, h('i', { style: 'background:' + p.hex }), h('span', null, h('b', { text: p.name }), p.hex)))); }
  VIEWS.branding = function (v) {
    const B = D.branding;
    v.append(h('section', { class: 'hero' }, h('div', null, h('p', { class: 'kick', text: 'Branding' }), h('h1', { text: 'Two brands, two looks, one handwriting.' }))));
    ['fos', 'bl'].forEach(k => {
      const b = B[k];
      const left = h('div', null, h('h2', { text: b.name }), b.note ? h('p', { class: 'small mute', text: b.note }) : null, h('p', { class: 'kick', text: 'Palette' }), b.palette.length ? swatches(b.palette) : h('p', { class: 'mute', text: 'No palette file yet.' }));
      add(left, [h('p', { class: 'kick', style: 'margin-top:20px', text: 'Type' }), b.type.map(t => h('div', { class: 'spec' }, h('span', { style: 'font:600 22px ' + (/Fraunces/.test(t) ? 'Fraunces,Georgia,serif' : /Barlow/.test(t) ? '"Barlow Condensed",Impact,sans-serif' : /Public/.test(t) ? '"Public Sans",sans-serif' : /Source/.test(t) ? '"Source Sans 3",sans-serif' : /Plex/.test(t) ? '"IBM Plex Mono",monospace' : /JetBrains/.test(t) ? '"JetBrains Mono",monospace' : 'inherit'), text: t.replace(/ \(.*/, '') + '  Hole in one 0123456789' }), h('span', { class: 'small mute', text: t })))]);
      if (b.handles && !PUB) left.append(h('p', { class: 'small mute', text: b.handles }));
      const right = h('div');
      if (k === 'fos') {
        right.append(h('p', { class: 'kick', text: 'Profile marks' }));
        const gr = h('div', { class: 'grid', style: 'grid-template-columns:repeat(2,1fr)' });
        (b.logos || []).forEach(l => gr.append(h('figure', { style: 'margin:0' }, cell(l.k, 'm', 'sq', () => openLb([{ key: l.k, title: l.name, lines: [l.photo ? 'Photo: ' + l.photo : '', l.chosen ? 'Live on both accounts' : ''] }], 0), l.name), h('figcaption', { class: 'small mute', text: l.name + (l.chosen ? ' (live)' : '') }))));
        right.append(gr);
        if (b.profile && D.cells[b.profile]) right.append(h('p', { class: 'kick', style: 'margin-top:20px', text: 'Profile photo' }), cell(b.profile, 'm', 'sq', null, 'Profile photo'));
        if (b.bios && b.bios.length) add(right, [h('p', { class: 'kick', style: 'margin-top:20px', text: 'Bio' }), b.bios.map(x => h('p', { text: x.text }))]);
      } else if (b.avatars && b.avatars.length) {
        right.append(h('p', { class: 'kick', text: 'Avatar options' }));
        const gr = h('div', { class: 'grid', style: 'grid-template-columns:repeat(2,1fr)' });
        b.avatars.forEach(a => gr.append(h('figure', { style: 'margin:0' }, cell(a.k, 'm', 'sq', null, a.name), h('figcaption', { class: 'small mute', text: a.name }))));
        right.append(gr);
        if (b.avatar_answer) right.append(h('p', { class: 'small', style: 'margin-top:10px', text: 'Your note: ' + b.avatar_answer }));
      }
      v.append(band('', h('div', { class: 'cols' }, left, right)));
    });
    const hd = B.hand;
    v.append(band('', h('div', { class: 'cols' }, h('div', null, h('p', { class: 'kick', text: 'The handwriting' }), h('div', { class: 'big-hand', text: '0 1 2 3 4 5 6 7 8 9' }), h('div', { class: 'big-hand', text: '4.4  −3.2  285' })),
      h('div', null, h('p', { text: hd.font }), h('p', { class: 'small mute', text: hd.use }), !PUB && hd.path ? h('p', { class: 'mono small mute', text: hd.path }) : null))));
    v.append(band('', h('p', { class: 'kick', text: 'This site' }), h('p', { text: B.home.type.join(', ') + '. Ivory paper, ink, deep green for the live state, rust only for what needs you.' })));
  };

  /* ---------- images ---------- */
  const IMG = { q: '', src: '', cat: '', year: '', pub: false, sort: 'src', n: 70 };
  VIEWS.images = function (v) {
    const G = D.gallery;
    v.append(h('section', { class: 'hero' }, h('div', null, h('p', { class: 'kick', text: 'Images' }), h('h1', { text: plural(G.length, 'frame') + ' from the photo archive, searchable.' })),
      h('p', { class: 'lede', text: PUB ? 'Thumbnails only.' : 'Thumbnails only. Originals stay where they are; open a frame to copy its local path.' })));
    const uniq = k => [...new Set(G.map(g => g[k]).filter(Boolean))].sort();
    const mk = (label, vals, key, fmt) => { const s = h('select', { 'aria-label': label }, h('option', { value: '', text: label }), vals.map(x => h('option', { value: x, text: fmt ? fmt(x) : x }))); s.addEventListener('change', () => { IMG[key] = s.value; IMG.n = 70; draw(); }); s.value = IMG[key]; return s; };
    const q = h('input', { type: 'search', placeholder: 'Search: driver, bunker, Pebble, putter, dog', 'aria-label': 'Search images', value: IMG.q });
    q.addEventListener('input', () => { IMG.q = q.value; IMG.n = 70; draw(); });
    const srcName = { fos: 'Fade or Snap frames', bl: 'BirdLab library', atlas: 'Photo atlas picks' };
    const sort = h('select', { 'aria-label': 'Sort' }, h('option', { value: 'src', text: 'Source order' }), h('option', { value: 'new', text: 'Newest first' }), h('option', { value: 'old', text: 'Oldest first' }));
    sort.addEventListener('change', () => { IMG.sort = sort.value; draw(); }); sort.value = IMG.sort;
    const ck = h('input', { type: 'checkbox' }); ck.checked = IMG.pub;
    ck.addEventListener('change', () => { IMG.pub = ck.checked; IMG.n = 70; draw(); });
    const cnt = h('span', { class: 'count' });
    const grid = h('div', { class: 'grid' });
    const more = h('button', { class: 'btn ghost more', type: 'button', text: 'Show more' });
    more.addEventListener('click', () => { IMG.n += 70; draw(true); });
    v.append(band('', h('div', { class: 'tool' }, h('div', { class: 'grow' }, q), PUB ? null : mk('All sources', uniq('s'), 'src', x => srcName[x] || x), mk('All kinds', uniq('cat'), 'cat'), mk('All years', uniq('year').reverse(), 'year'), sort, PUB ? null : h('label', { class: 'small' }, ck, ' public-safe only'), cnt), grid, more));
    let cur = [];
    function draw(keep) {
      const qq = IMG.q.toLowerCase();
      cur = G.filter(g => (!IMG.src || g.s === IMG.src) && (!IMG.cat || g.cat === IMG.cat) && (!IMG.year || g.year === IMG.year) && (!IMG.pub || g.pub) && (!qq || (txt([g.d, g.place, g.course, g.cat, g.year, g.used])).toLowerCase().includes(qq)));
      if (IMG.sort !== 'src') cur = cur.slice().sort((a, b) => IMG.sort === 'new' ? (b.date || '').localeCompare(a.date || '') : (a.date || '9').localeCompare(b.date || '9'));
      cnt.textContent = cur.length + ' of ' + G.length;
      grid.textContent = '';
      cur.slice(0, IMG.n).forEach((g, i) => grid.append(cell(g.k, 't', '', () => openLb(cur.map(x => ({ key: x.k, title: x.place || x.cat || 'Frame', lines: [x.date, x.course ? 'Round at ' + x.course : '', !PUB && x.score ? 'Score ' + x.score : '', !PUB && x.used ? 'Used in: ' + x.used : ''], body: x.d && x.d !== x.place ? x.d : '', path: PUB ? '' : x.path })), i), g.d || g.place || g.cat)));
      more.hidden = cur.length <= IMG.n;
      if (!keep) window.scrollTo(0, window.scrollY);
    }
    draw();
  };

  /* ---------- yardages ---------- */
  VIEWS.yardages = function (v) {
    const Y = D.yardages;
    v.append(h('section', { class: 'hero' }, h('div', null, h('p', { class: 'kick', text: 'Yardages · play numbers as of ' + Y.as_of }), h('h1', { text: 'What each club carries on the course.' })),
      h('p', { class: 'lede', text: Y.rule }), h('div', { class: 'nums' }, Y.index ? h('div', { class: 'num' }, h('b', { text: Y.index }), h('span', { text: 'GHIN index, ' + Y.state_as_of })) : null, Y.low_index ? h('div', { class: 'num' }, h('b', { text: Y.low_index }), h('span', { text: 'low index' })) : null)));
    const max = Math.max.apply(null, Y.clubs.map(c => c.carry || 0));
    const bars = h('div', { class: 'bars' });
    Y.clubs.forEach(c => bars.append(h('div', { class: 'bar' + (c.bench ? ' bench' : '') }, h('span', { class: 'lab', text: c.club }), h('div', { class: 'tr' }, h('i', { 'data-w': (c.carry / max * 100).toFixed(1) + '%' })), h('span', { class: 'v', text: c.carry || '' }))));
    const tbl = h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, ['Club', 'Carry', 'Total', 'Stock', 'Source'].map((t, i) => h('th', { class: i === 1 || i === 2 ? 'r' : '', text: t })))), h('tbody', null, Y.clubs.map(c => h('tr', null, h('td', { text: c.club + (c.bench ? ' (bench)' : '') }), h('td', { class: 'r' }, h('span', { class: 'hand', text: c.carry })), h('td', { class: 'r', text: c.total || '' }), h('td', { text: c.stock }), h('td', { class: 'small mute', text: c.source }))))));
    v.append(band('', h('div', { class: 'cols' }, h('div', null, h('p', { class: 'kick', text: 'Carry ladder, yards' }), bars, Y.bag ? h('p', { class: 'small mute', style: 'margin-top:14px', text: Y.bag }) : null), h('div', null, h('p', { class: 'kick', text: 'The numbers' }), tbl))));
    if (Y.wedges.length) v.append(band('', h('p', { class: 'kick', text: 'Wedge clock' }), h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, Y.wedge_head.map((t, i) => h('th', { class: i ? 'r' : '', text: t })))), h('tbody', null, Y.wedges.map(r => h('tr', null, r.map((t, i) => h('td', { class: i ? 'r' : '', text: t })))))))));
    v.append(band('', h('div', { class: 'cols' },
      h('div', null, h('p', { class: 'kick', text: 'Speed to carry' }), factsList(Y.speed)),
      h('div', null, h('p', { class: 'kick', text: 'Tendencies' }), factsList(Y.tendencies), Y.rough.length ? h('p', { class: 'kick', style: 'margin-top:18px', text: 'Rough' }) : null, Y.rough.length ? factsList(Y.rough) : null))));
    v.append(band('', h('ul', { class: 'pathlist' }, Y.paths.map(x => h('li', { text: x })))));
  };

  /* ---------- lab ---------- */
  const PJ = { q: '', area: '' };
  VIEWS.lab = function (v) {
    const I = D.intel, P = D.putting, R = D.projects;
    v.append(h('section', { class: 'hero' }, h('div', null, h('p', { class: 'kick', text: 'Lab' }), h('h1', { text: 'Golf Intel, the putting study, and the map of every folder.' }))));
    const issues = h('table', null, h('tbody', null, I.issues.slice().reverse().map(i => h('tr', null, h('td', { text: 'Issue ' + String(i.issue).padStart(3, '0') }), h('td', { text: i.date }), h('td', { class: 'small mute', text: i.files.join(', ') })))));
    const themes = h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, ['Theme', 'Posts', 'Recent', 'Saved', 'Read'].map(t => h('th', { text: t })))), h('tbody', null, I.themes.map(t => h('tr', null, h('td', { text: t.theme }), h('td', { text: t.posts }), h('td', { text: t.recent }), h('td', { text: t.saved }), h('td', { class: 'small', text: t.read }))))));
    v.append(band('', h('h2', { text: 'Golf Intel' }), h('p', { class: 'small', style: 'color:var(--rust)', text: I.paused }), h('div', { class: 'cols' }, h('div', null, h('p', { class: 'kick', text: plural(I.issues.length, 'issue') + ' published' }), issues, h('ul', { class: 'pathlist' }, I.paths.map(x => h('li', { text: x })))), h('div', null, h('p', { class: 'kick', text: 'X themes (' + I.posts_scanned + ' posts, ' + I.accounts + ' accounts, built ' + I.themes_built + ')' }), themes))));
    if (I.engine) v.append(band('', h('div', { class: 'cols' },
      h('div', null, h('p', { class: 'kick', text: 'What runs each day' }), h('p', null, h('b', { text: I.engine.state + '. ' }), I.engine.why), h('p', { class: 'small mute', text: 'Last scan ' + I.engine.last_scan + ' · latest ' + I.engine.latest_issue + '. Nothing else is scheduled to pull golf news. A job on the OS board proposes a daily Grok X pull on the accounts below.' })),
      h('div', null, h('p', { class: 'kick', text: 'Follow lists by brand (from your likes and bookmarks)' }), Object.entries(I.x.follow).map(([k, arr]) => h('div', { style: 'margin-bottom:8px' }, h('b', { class: 'small', text: k.replace(': Follow', '') + ' ' }), h('span', { class: 'small', text: arr.map(a => a.h).join('  ') })))))));
    if (I.x) v.append(band('', h('h2', { text: 'Who we are watching on X' }), h('p', { class: 'small mute', text: I.x.note + ' Seed built ' + I.x.seed_built + ' from ' + I.x.posts + ' golf posts out of ' + I.x.bookmarks_total + ' bookmarks and your recent likes. Score = 3 per bookmark + 1 per like.' }),
      h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, ['#', 'Account', 'Name', 'Score', 'Saved', 'Liked', 'Last seen'].map(t => h('th', { text: t })))),
        h('tbody', null, I.x.accounts.map(a => h('tr', null, h('td', { text: a.n }), h('td', null, h('a', { href: 'https://x.com/' + a.h.slice(1), target: '_blank', rel: 'noopener', class: 'mono small', text: a.h })), h('td', { class: 'small', text: a.name }), h('td', { text: a.score }), h('td', { text: a.bm }), h('td', { text: a.likes }), h('td', { class: 'small mute', text: a.last }))))))));
    const stats = h('table', null, h('tbody', null, P.stats.map(s => h('tr', null, h('td', null, h('span', { class: 'hand', style: 'font-size:28px', text: s.n + (s.unit && s.unit !== ': 1' ? ' ' + s.unit : '') })), h('td', null, h('b', { text: s.label }), h('div', { class: 'small mute', text: s.simple }))))));
    const fr = h('div', { class: 'slides', style: 'margin:14px 0' });
    const pk = Object.values(P.images);
    pk.forEach((k, i) => fr.append(cell(k, 'm', '', () => openLb(pk.map(x => ({ key: x, title: 'Putting stroke frames' })), i), 'Putting frame')));
    v.append(band('', h('h2', { text: P.headline }), h('p', { class: 'lede', text: P.dek }), h('div', { class: 'cols' }, h('div', null, stats), h('div', null, fr, h('ol', { class: 'rows', style: 'padding-left:20px' }, P.findings.map(f => h('li', null, h('b', { text: f.title }), h('div', { class: 'small', text: f.simple })))))),
      h('p', { class: 'kick', style: 'margin-top:20px', text: 'Next' }), h('ol', null, P.plan.map(p => h('li', null, h('b', { text: p.title + '. ' }), p.simple))), h('p', { class: 'small mute', text: P.caveat }), h('ul', { class: 'pathlist' }, P.paths.map(x => h('li', { text: x })))));
    const areas = [...new Set(R.rows.map(r => r.area).filter(Boolean))].sort();
    const q = h('input', { type: 'search', placeholder: 'Search the folder map', 'aria-label': 'Search folders' });
    const sel = h('select', { 'aria-label': 'Area' }, h('option', { value: '', text: 'All areas' }), areas.map(a => h('option', { value: a, text: a })));
    const cnt = h('span', { class: 'count' });
    const tb = h('tbody');
    function draw() {
      tb.textContent = '';
      const qq = q.value.toLowerCase();
      const rs = R.rows.filter(r => (!sel.value || r.area === sel.value) && (!qq || (r.path + ' ' + r.what).toLowerCase().includes(qq)));
      cnt.textContent = rs.length + ' of ' + R.rows.length;
      rs.slice(0, 200).forEach(r => tb.append(h('tr', { class: 'row' }, h('td', { class: 'small', text: r.status }), h('td', { class: 'small', text: r.area || '' }), h('td', null, h('div', { class: 'mono small', style: 'word-break:break-all', text: r.path }), h('div', { class: 'small mute', text: r.what })), h('td', { class: 'small mute', text: r.dates }))));
    }
    q.addEventListener('input', draw); sel.addEventListener('change', draw);
    const cs = Object.entries(R.counts).map(([k, n]) => k + ' ' + n).join(' · ');
    v.append(band('', h('h2', { text: 'Every golf folder, mapped' }), h('p', { class: 'small mute', text: 'From the Repository inventory built ' + R.built + ': ' + cs + '. Secrets are left out.' }), h('div', { class: 'tool' }, h('div', { class: 'grow' }, q), sel, cnt), h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, ['Status', 'Area', 'Path and what it holds', 'Dates'].map(t => h('th', { text: t })))), tb))));
    draw();
  };

  /* ---------- boot ---------- */
  async function loadDesk() {
    try {
      const K = await (await fetch('desk.json')).json();
      await new Promise((ok, no) => { document.head.append(h('script', { src: 'desk.js', onload: ok, onerror: no })); });
      DESK = window.GHDesk.init({ D, S, h, band, num, put, cell, isOpen, decisionBlock }, K);
    } catch (e) { DESK = null; }
  }
  async function boot() {
    try {
      const r = await fetch('data.json');
      D = await r.json();
    } catch (e) {
      $('#view').textContent = 'Could not load data.json. If you opened index.html from disk, serve the folder (python -m http.server) instead.';
      return;
    }
    PUB = D.mode === 'public';
    seedAll();
    if (!PUB) await loadDesk();
    await initDb();
    buildNav();
    const foot = $('#foot');
    foot.textContent = PUB ? 'Built ' + D.built + '.' : 'Built ' + D.built + ' from the project files. Read-only on every source: nothing here posts, schedules, follows or messages anyone, and no original photo is stored in this page (thumbnails only). Rebuild with Golf\\Home\\refresh.bat.';
    route();
  }
  boot();
})();
