/* Kirei: Speichern auf dem Handy und Abgleich über das eigene Google-Skript.
   Der gemeinsame Stand wird in einzelne Einträge zerlegt ("tasks/123", "shop/456", "goal" …).
   Nur geänderte Einträge werden übertragen; bei demselben Eintrag gewinnt die neuere Änderung.
   Der persönliche Bereich (PRIV) verlässt das Handy nie. */
'use strict';
window.Sync = (() => {
  const LISTS = ['rooms', 'tasks', 'log', 'shop', 'swap', 'furn', 'love', 'w', 'red'], MAPS = ['walls', 'mons', 'cat'], ONE = ['goal', 'bon', 'vac', 'catn', 'gb', 'dz'];
  const PSHARED = ['name', 'a', 'photo', 'base', 'best', 'mail'], PRIV = ['me', 'mr', 'ml', 'pw', 'mood', 'tone', 'nq', 'th', 'mg', 'look', 'steps', 'plan'];
  const K_APP = 'kirei.app', K_PRIV = 'kirei.privat';
  const privat0 = () => ({ me: [], mr: [], ml: {}, pw: 0, mood: {}, tone: 'lieb', nq: { on: 1, from: '22:30', to: '07:00' }, th: 'himmel', mg: 1, steps: 1 });

  // ---------- Zerlegen und zusammensetzen ----------
  function flat(S) {
    const o = {}, put = (k, v) => { if (v !== undefined) o[k] = JSON.stringify(v); };
    for (const l of LISTS) for (const x of S[l]) put(l + '/' + x.id, x);
    for (const m of MAPS) for (const k in S[m]) put(m + '/' + k, S[m][k]);
    for (const k of ONE) put(k, S[k]);
    for (const [id, name] of S.lv) put('lv/' + id, name);
    for (const v of S.vacs) put('vacs/' + v.from, v);
    S.cats.forEach((c, i) => put('cats/' + i, c));
    S.p.forEach((p, i) => { for (const f of PSHARED) put(`p/${i}/${f}`, p[f]); });
    if (S.duel) { put('duel', { min: S.duel.min, to: S.duel.to }); put('duel/0', S.duel.n[0]); put('duel/1', S.duel.n[1]); }
    return o;
  }
  // Einträge kommen vom anderen Handy: nur Erwartetes durchlassen, da manche Werte direkt ins SVG fließen
  const word = v => typeof v === 'string' ? v.replace(/[^#\w äöüÄÖÜß-]/g, '').slice(0, 40) : typeof v === 'number' && isFinite(v) ? v : 0;
  const num = v => typeof v === 'number' && isFinite(v) ? v : 0, date = v => /^\d{4}-\d\d-\d\d$/.test(v) ? v : '2000-01-01';
  function clean(l, x) {
    if (!x || typeof x !== 'object') return null;
    for (const f of ['id', 'room', 'x', 'y', 'w', 'h', 'e', 'by', 'to', 'q', 'cost', 'fx', 'fy', 'task', 'give', 'want']) if (f in x && x[f] !== null) x[f] = num(x[f]);
    for (const f of ['due', 'at']) if (f in x) x[f] = date(x[f]);
    for (const f of ['icon', 'rep', 'k', 'art']) if (f in x) x[f] = word(x[f]);
    if (l === 'rooms') x.op = (Array.isArray(x.op) ? x.op : []).map(o => ({ id: num(o.id), t: word(o.t), s: word(o.s), p: num(o.p), w: num(o.w), o: num(o.o) }));
    if (l === 'tasks') { if ('rs' in x) x.rs = (Array.isArray(x.rs) ? x.rs : []).filter(i => typeof i === 'number' && isFinite(i)); if ('bis' in x) x.bis = /^\d{4}-\d\d-\d\d$/.test(x.bis) ? x.bis : ''; x.res = [0, 1, 2].includes(x.res) ? x.res : null; x.pts = x.pts == null ? null : num(x.pts); x.prop = x.prop ? { by: x.prop.by ? 1 : 0, val: num(x.prop.val) } : null; x.n = Math.max(1, num(x.n)); x.wd = Array.isArray(x.wd) ? x.wd.filter(d => d >= 0 && d < 7) : []; }
    if (l === 'log') { if (x.by !== 1) x.by = 0; if ('tg' in x) x.tg = x.tg ? 1 : 0; if ('b' in x) x.b = num(x.b); if ('ro' in x) x.ro = String(x.ro || '').slice(0, 120); x.pts = x.pts == null ? null : num(x.pts); x.st = x.st == null ? null : Math.min(11, Math.max(0, num(x.st))); }
    return x;
  }
  function unflat(m, me, priv) {
    const S = { me, lv: [], vacs: [], cats: [], duel: null, p: [0, 1].map(() => ({ ...privat0(), name: '', a: null, photo: '', base: 0, best: 0, mail: null })) };
    for (const l of LISTS) S[l] = []; for (const k of MAPS) S[k] = {};
    Object.assign(S, { goal: { t: 300, text: 'Filmabend' }, bon: 2, vac: null, catn: 2, gb: 0, dz: '' });
    const dn = [0, 0];
    for (const key in m) {
      let v; try { v = JSON.parse(m[key]); } catch (e) { continue; }
      const i = key.indexOf('/'), a = i < 0 ? key : key.slice(0, i), b = i < 0 ? '' : key.slice(i + 1);
      if (LISTS.includes(a)) { v = clean(a, v); if (v) S[a].push(v); }
      else if (MAPS.includes(a)) S[a][b] = a === 'mons' ? num(v) : String(v);
      else if (a === 'lv') S.lv.push([+b, String(v)]);
      else if (a === 'vacs') S.vacs.push({ from: date(v.from), to: date(v.to) });
      else if (a === 'cats' && b < 2) { const c = {}; for (const f of ['m', 'c1', 'c2', 'ec', 'ac', 'ea', 'ta']) c[f] = word(v[f]); c.name = String(v.name || '').slice(0, 14); for (const f of ['fo', 'c3']) if (f in v) c[f] = word(v[f]); S.cats[b] = c; }
      else if (a === 'p') { const [n, f] = b.split('/'), p = S.p[n]; if (!p || !PSHARED.includes(f)) continue;
        if (f === 'a') { p.a = {}; for (const q in v) p.a[word(q)] = word(v[q]); }
        else if (f === 'photo') p.photo = /^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(v) ? v : '';
        else if (f === 'base' || f === 'best') p[f] = num(v); else p[f] = f === 'name' ? String(v).slice(0, 14) : v; }
      else if (a === 'duel') { if (b) dn[b ? +b : 0] = num(v); else if (v) S.duel = { min: num(v.min) || 15, to: num(v.to) }; }
      else if (ONE.includes(a)) S[a] = a === 'vac' ? (v ? { from: date(v.from), to: date(v.to) } : null) : a === 'goal' ? { t: num(v.t) || 300, text: String(v.text) } : a === 'dz' ? String(v) : num(v);
    }
    if (S.duel) S.duel.n = dn;
    const up = (a, b) => a.id - b.id, down = (a, b) => b.id - a.id;
    S.rooms.sort(up); S.tasks.sort(up); S.swap.sort(up); S.furn.sort(up); S.log.sort(down); S.shop.sort(down); S.love.sort(down); S.red.sort(down);
    S.w.sort((a, b) => a.cost - b.cost); S.lv.sort((a, b) => a[0] - b[0]); S.vacs.sort((a, b) => a.from < b.from ? -1 : 1);
    if (!S.lv.length) S.lv = [[0, 'Wohnung']];
    Object.assign(S.p[me], privat0(), priv || {});
    return S;
  }

  // ---------- Speicher ----------
  // st: last = zuletzt bekannte Einträge, dirty = noch nicht übertragene mit Zeitpunkt, rev = Stand auf Drive
  let st = null, app = null, timer = 0, busyNet = false, fails = 0;
  const status = { state: 'aus', at: 0, msg: '' };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { status.msg = 'Der Speicher auf diesem Gerät ist voll.'; return false; } };
  const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const privOf = S => { const o = {}; for (const f of PRIV) o[f] = S.p[S.me][f]; return o; };
  const load = () => { st = read(K_APP); if (st?.at) status.at = st.at; return st && st.last && Object.keys(st.last).length ? unflat(st.last, st.me, read(K_PRIV)) : null; };
  const fresh = (me, cfg) => { st = { last: {}, dirty: {}, rev: 0, me, cfg: cfg || null }; };

  function changed(S) {
    if (!st) fresh(S.me);
    const cur = flat(S), now = Date.now(); let n = 0;
    for (const k in cur) if (cur[k] !== st.last[k]) { st.dirty[k] = now; n++; }
    for (const k in st.last) if (!(k in cur)) { st.dirty[k] = now; n++; }
    st.last = cur; st.me = S.me;
    write(K_PRIV, privOf(S));
    if (n) { write(K_APP, st); soon(1200); }
  }
  // Nur das zurücknehmen, was die Aktion selbst geändert hat, nicht was inzwischen vom anderen Handy kam
  function undo(S, before, after) {
    const b = flat(before), a = flat(after), c = flat(S);
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (a[k] !== b[k]) { if (k in b) c[k] = b[k]; else delete c[k]; }
    const priv = privOf(S), pb = privOf(before), pa = privOf(after);
    for (const f of PRIV) if (JSON.stringify(pa[f]) !== JSON.stringify(pb[f])) priv[f] = pb[f];
    return unflat(c, S.me, priv);
  }

  // ---------- Netz ----------
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const okUrl = u => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u) || (local && u === location.origin + '/exec');
  async function post(cfg, body) {
    const ab = new AbortController(), to = setTimeout(() => ab.abort(), 40000);
    try {
      const res = await fetch(cfg.url, { method: 'POST', body: JSON.stringify({ key: cfg.key, ...body }), signal: ab.signal });
      if (res.status >= 500) { const e = new TypeError('Google antwortet gerade nicht'); throw e; }
      let j; try { j = await res.json(); } catch (e) { throw new Error('Google antwortet nicht richtig. Ist der Zugriff der Web-App auf „Jeder“ gestellt?'); }
      if (j.error) { const e = new Error(j.error); e.fatal = true; throw e; }
      return j;
    } finally { clearTimeout(to); }
  }
  const soon = ms => { if (!st?.cfg) return; clearTimeout(timer); timer = setTimeout(run, ms); };
  async function run() {
    if (!st?.cfg) return false;
    if (busyNet) { soon(800); return false; }
    busyNet = true; clearTimeout(timer);
    const mine = st, sent = { ...st.dirty }, ch = Object.keys(sent).map(k => ({ k, v: st.last[k] ?? null, t: sent[k] }));
    status.state = 'läuft'; app.status();
    try {
      const j = await post(st.cfg, { since: st.rev, ch });
      if (st !== mine) return false;
      for (const k in sent) if (st.dirty[k] === sent[k]) delete st.dirty[k];
      if (j.neu) { // Drive hatte einen älteren Stand: alles Eigene noch einmal senden
        for (const k in st.last) st.dirty[k] ??= 1;
        st.rev = 0;
      } else if (!app.busy()) {
        const hits = j.ch.filter(c => !(c.k in st.dirty) && (st.last[c.k] ?? null) !== c.v);
        if (hits.length) { const prev = app.state(), m = { ...st.last }; for (const c of hits) if (c.v === null) delete m[c.k]; else m[c.k] = c.v; st.last = m; const next = unflat(m, st.me, prev ? privOf(prev) : read(K_PRIV)); st.last = flat(next); app.remote(next, prev); }
        st.rev = j.rev;
      }
      st.at = Date.now(); write(K_APP, st); fails = 0; Object.assign(status, { state: 'ok', at: st.at, msg: '', off: false });
      app.synced(); return true;
    } catch (e) {
      const off = !e.fatal && (navigator.onLine === false || e.name === 'TypeError' || e.name === 'AbortError');
      fails++; Object.assign(status, { state: 'fehler', off, msg: off ? 'Kein Internet. Alles ist gespeichert und wird später abgeglichen.' : e.message });
      return false;
    } finally {
      busyNet = false; app.status();
      soon(Object.keys(st?.dirty || {}).length && !fails ? 1500 : document.hidden ? 300000 : Math.min(300000, 15000 * 2 ** Math.min(fails, 4)));
    }
  }

  // ---------- Verbinden ----------
  const link = me => location.origin + location.pathname + '#c=' + btoa(JSON.stringify({ u: st.cfg.url, k: st.cfg.key, m: me })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function parseLink(t) {
    const m = String(t).match(/#?c=([\w-]+)/); if (!m) return null;
    try { const o = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))); return okUrl(o.u) && /^[\w-]{20,}$/.test(o.k) ? { url: o.u, key: o.k, me: o.m ? 1 : 0 } : null; } catch (e) { return null; }
  }
  async function join(c) { // auf diesem Gerät den vorhandenen Haushalt laden
    const j = await post(c, { since: 0, ch: [] });
    const m = {}; for (const x of j.ch) if (x.v !== null) m[x.k] = x.v;
    if (!Object.keys(m).some(k => k.startsWith('rooms/'))) throw new Error('Auf Google Drive liegt noch kein Haushalt. Richte ihn zuerst auf dem anderen Handy ein.');
    const S = unflat(m, c.me, read(K_PRIV));
    fresh(c.me, { url: c.url, key: c.key }); st.last = flat(S); st.rev = j.rev; write(K_APP, st);
    Object.assign(status, { state: 'ok', at: Date.now(), msg: '' }); soon(15000);
    return S;
  }
  async function connect(url, key) { // erstes Handy: prüfen, dann alles hochladen. Gibt true zurück, wenn dort schon Daten liegen.
    const cfg = { url: url.trim(), key: key.trim() };
    if (!okUrl(cfg.url)) throw new Error('Die Adresse muss mit https://script.google.com/macros/s/ beginnen und auf /exec enden.');
    const j = await post(cfg, { since: 0, ch: [] });
    if (j.ch.some(x => x.k.startsWith('rooms/'))) return cfg;
    st.cfg = cfg; st.rev = 0; for (const k in st.last) st.dirty[k] ??= Date.now(); write(K_APP, st);
    await run(); if (status.state !== 'ok') throw new Error(status.msg); return null;
  }
  const wipe = () => { clearTimeout(timer); st = null; try { localStorage.removeItem(K_APP); localStorage.removeItem(K_PRIV); } catch (e) {} };
  const backup = S => JSON.stringify({ app: 'kirei', v: 1, me: S.me, shared: flat(S), priv: privOf(S) });
  const restore = t => { const o = JSON.parse(t); if (o?.app !== 'kirei' || !o.shared) throw new Error('Das ist keine Kirei-Sicherung.'); return unflat(o.shared, o.me ? 1 : 0, o.priv); };

  function init(a) {
    app = a;
    document.addEventListener('visibilitychange', () => { if (st?.cfg) document.hidden ? Object.keys(st.dirty).length && run() : run(); });
    addEventListener('online', () => { fails = 0; soon(300); });
    addEventListener('offline', () => { if (st?.cfg) { Object.assign(status, { state: 'fehler', off: true, msg: 'Kein Internet. Alles ist gespeichert und wird später abgeglichen.' }); app.status(); } });
    soon(200);
  }
  return { init, load, changed, undo, run, join, connect, link, parseLink, wipe, backup, restore, status, privat0, flat, unflat, get cfg() { return st?.cfg; }, get open() { return Object.keys(st?.dirty || {}).length; } };
})();
