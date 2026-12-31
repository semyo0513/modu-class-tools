/* 공통 기능: 화면 요소 만들기, 저장, 소리, 서버 통신, 알림창 */
(function () {
  'use strict';
  const App = (window.App = { tools: [], timer: null });

  /* ── 요소 만들기: 글자는 항상 텍스트로만 넣는다(HTML 삽입 없음) ── */
  App.h = function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') { for (const [p, x] of Object.entries(v)) p.startsWith('--') ? el.style.setProperty(p, x) : (el.style[p] = x); }
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value' || k === 'checked') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c);
    if (tag === 'select' && attrs && attrs.value != null) el.value = attrs.value;
    return el;
  };
  const h = App.h;
  App.btn = (label, onclick, cls = '', attrs = {}) => h('button', { type: 'button', class: 'btn ' + cls, onclick, ...attrs }, label);
  App.field = (label, input) => h('label', { class: 'field' }, h('span', {}, label), input);
  App.css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  App.COLORS = ['#e4572e', '#2e86ab', '#3a9d5d', '#f2b632', '#8e5bb5', '#17a2a2', '#d1477a', '#7a8b2f'];
  App.pad = n => String(n).padStart(2, '0');
  App.mmss = s => App.pad(Math.floor(s / 60)) + ':' + App.pad(s % 60);
  App.lines = s => String(s || '').split(/\n|,/).map(x => x.trim()).filter(Boolean);
  App.day = (d = new Date()) => d.getFullYear() + '-' + App.pad(d.getMonth() + 1) + '-' + App.pad(d.getDate());

  /* ── 고른 난수: 나머지 연산 때문에 한쪽으로 치우치지 않게 뽑는다 ── */
  App.rand = n => {
    if (n < 2) return 0;
    const a = new Uint32Array(1), max = Math.floor(4294967296 / n) * n;
    do crypto.getRandomValues(a); while (a[0] >= max);
    return a[0] % n;
  };
  App.shuffle = list => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = App.rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  /* ── 저장: 이 기기(localStorage)에 먼저, 로그인하면 계정에도 ──
     'p.'로 시작하는 키는 학생 이름이 들어갈 수 있는 자료다. 사용자가 허용할 때만 계정에 올린다. */
  const PRE = 'mct:', dirty = new Set(JSON.parse(localStorage.getItem('mct-dirty') || '[]'));
  const LOCAL_ONLY = new Set(['ui.sound', 'ui.volume']);
  let syncTimer = null, syncing = null;
  const Store = (App.store = {
    raw(k) { try { return JSON.parse(localStorage.getItem(PRE + k)); } catch (e) { return null; } },
    get(k, def) { const r = Store.raw(k); return r ? r.v : def; },
    set(k, v) {
      try { localStorage.setItem(PRE + k, JSON.stringify({ v, t: Date.now() })); }
      catch (e) { App.toast('이 기기의 저장 공간이 가득 찼습니다', true); return; }
      if (!LOCAL_ONLY.has(k)) { dirty.add(k); saveDirty(); App.schedule(); }
    },
    keys() { return Object.keys(localStorage).filter(k => k.startsWith(PRE)).map(k => k.slice(PRE.length)); },
    clear() { Store.keys().forEach(k => localStorage.removeItem(PRE + k)); dirty.clear(); saveDirty(); }
  });
  function saveDirty() { localStorage.setItem('mct-dirty', JSON.stringify([...dirty])); }
  App.prefs = { get names() { return localStorage.getItem('mct-names') === '1'; }, set names(v) { localStorage.setItem('mct-names', v ? '1' : '0'); } };
  const allowed = k => !LOCAL_ONLY.has(k) && (App.prefs.names || !k.startsWith('p.'));

  /* ── 서버 ── */
  App.api = async function (action, payload = {}) {
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), CONFIG.TIMEOUT);
    let r;
    try {
      // Content-Type을 지정하지 않아야 Apps Script가 받는다(사전 요청 방지).
      const res = await fetch(CONFIG.GAS_URL, { method: 'POST', body: JSON.stringify({ action, ...payload }), signal: ac.signal });
      r = await res.json();
    } catch (e) { throw new Error(navigator.onLine ? '서버에 연결하지 못했습니다. 잠시 후 다시 시도하세요.' : '인터넷에 연결되어 있지 않습니다.'); }
    finally { clearTimeout(timer); }
    if (!r.ok) { if (r.code === 'AUTH' && payload.token) App.logout(false); throw Object.assign(new Error(r.msg), { code: r.code }); }
    return r;
  };
  const SES = 'mct-user';
  App.user = JSON.parse(localStorage.getItem(SES) || sessionStorage.getItem(SES) || 'null');
  App.setUser = (u, keep) => {
    App.user = u; localStorage.removeItem(SES); sessionStorage.removeItem(SES);
    if (u) (keep ? localStorage : sessionStorage).setItem(SES, JSON.stringify(u));
    App.emit('user');
  };
  App.kept = () => !!localStorage.getItem(SES);
  App.logout = byUser => { App.setUser(null); App.emit('sync', ''); if (!byUser) App.toast('로그인이 만료되었습니다. 다시 로그인하세요', true); };
  App.schedule = () => { if (!App.user) return; clearTimeout(syncTimer); App.emit('sync', '저장 대기'); syncTimer = setTimeout(() => App.push().catch(() => {}), CONFIG.SYNC_DELAY); };

  App.push = function () {
    if (syncing) return syncing.then(() => App.push());
    const keys = [...dirty].filter(k => allowed(k) && Store.raw(k));
    if (!App.user || !keys.length) { App.emit('sync', App.user ? '계정에 저장됨' : ''); return Promise.resolve(); }
    const items = {}, sent = {};
    let size = 0;
    for (const k of keys) { // 요청 크기 한도를 넘지 않게 나눠 보낸다
      const r = Store.raw(k), v = JSON.stringify(r.v);
      if (v.length > 44000) { dirty.delete(k); App.toast('너무 큰 항목은 이 기기에만 저장됩니다', true); continue; }
      if (size + v.length > 250000) break;
      size += v.length; items[k] = { v, t: r.t }; sent[k] = r.t;
    }
    App.emit('sync', '저장 중');
    syncing = App.api('save', { token: App.user.token, items }).then(() => {
      for (const k in sent) if ((Store.raw(k) || {}).t === sent[k]) dirty.delete(k);
      saveDirty(); syncing = null;
      App.emit('sync', '계정에 저장됨');
      if ([...dirty].some(allowed)) App.schedule();
    }, e => { syncing = null; App.emit('sync', '저장 못 함'); throw e; });
    return syncing;
  };
  /** 계정 자료 내려받기: 항목마다 더 최근 것을 남긴다. */
  App.pull = async function () {
    const r = await App.api('load', { token: App.user.token });
    for (const [k, it] of Object.entries(r.items)) {
      const mine = Store.raw(k);
      if (!mine || it.t > mine.t) { try { localStorage.setItem(PRE + k, JSON.stringify({ v: JSON.parse(it.v), t: it.t })); dirty.delete(k); } catch (e) { /* 깨진 항목은 건너뛴다 */ } }
    }
    Store.keys().forEach(k => { const s = r.items[k]; if (!LOCAL_ONLY.has(k) && (!s || Store.raw(k).t > s.t)) dirty.add(k); });
    saveDirty(); await App.push(); App.emit('data');
  };

  /* ── 이벤트 ── */
  const subs = {};
  App.on = (n, f) => { (subs[n] = subs[n] || new Set()).add(f); return () => subs[n].delete(f); };
  App.emit = (n, d) => (subs[n] || []).forEach(f => f(d));

  /* ── 소리 ── */
  let ac = null;
  const Sound = (App.sound = {
    ctx() { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); return ac; },
    get vol() { return Store.get('ui.sound', true) ? Store.get('ui.volume', 70) / 100 : 0; },
    tone(f, at = 0, dur = .3, v = .4, type = 'sine') {
      if (!Sound.vol) return;
      try {
        const c = Sound.ctx(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
        o.type = type; o.frequency.value = f; o.connect(g).connect(c.destination);
        g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.001, v * Sound.vol), t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
        o.start(t); o.stop(t + dur + .02);
      } catch (e) { /* 소리를 못 내도 도구는 계속 쓴다 */ }
    },
    noise(at = 0, dur = .07, v = .4) {
      if (!Sound.vol) return;
      try {
        const c = Sound.ctx(), b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-5 * i / d.length);
        const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = v * Sound.vol; s.connect(g).connect(c.destination); s.start(c.currentTime + at);
      } catch (e) { /* 무시 */ }
    },
    tick() { Sound.tone(1200, 0, .04, .12, 'square'); },
    ding() { Sound.tone(880, 0, .6); Sound.tone(1320, 0, .4, .15); },
    win() { [523, 659, 784, 1047].forEach((f, i) => Sound.tone(f, i * .13, .32)); },
    alarm() { for (let i = 0; i < 6; i++) { Sound.tone(988, i * .32, .16, .6, 'triangle'); Sound.tone(784, i * .32 + .16, .16, .6, 'triangle'); } },
    chime() { [659, 523, 587, 392, 392, 587, 659, 523].forEach((f, i) => Sound.tone(f, i * .5, i % 4 === 3 ? 1.2 : .7, .45)); },
    clap() { for (let i = 0; i < 26; i++) Sound.noise(i * .075 + Math.random() * .04, .06, .25 + Math.random() * .25); },
    warn() { Sound.tone(220, 0, .25, .5, 'sawtooth'); Sound.tone(220, .32, .25, .5, 'sawtooth'); },
    wrong() { Sound.tone(196, 0, .5, .45, 'sawtooth'); Sound.tone(185, 0, .5, .45, 'sawtooth'); },
    drum() { for (let i = 0; i < 28; i++) Sound.noise(i * .055, .05, .12 + i * .012); Sound.noise(1.6, .4, .7); Sound.tone(90, 1.6, .5, .7); }
  });

  /* ── 알림·확인창 ── */
  let toastT;
  App.toast = (msg, bad) => {
    const t = document.getElementById('toast'); t.textContent = msg; t.className = 'on' + (bad ? ' bad' : '');
    clearTimeout(toastT); toastT = setTimeout(() => (t.className = ''), bad ? 4500 : 2600);
  };
  App.dialog = function (title, ...body) {
    const d = h('dialog', { 'aria-label': title }, h('div', { class: 'dlg-head' }, h('h2', {}, title), App.btn('닫기', () => d.close(), 'quiet')), h('div', { class: 'dlg-body' }, body));
    d.addEventListener('close', () => d.remove());
    d.addEventListener('mousedown', e => { if (e.target === d) d.close(); });
    document.body.append(d); d.showModal(); return d;
  };
  App.confirm = (title, text, yes, no = '취소') => new Promise(res => {
    let ans = false;
    const d = App.dialog(title, h('p', {}, text), h('div', { class: 'row end' }, App.btn(no, () => d.close()), App.btn(yes, () => { ans = true; d.close(); }, 'main')));
    d.addEventListener('close', () => res(ans));
  });
  App.busy = async (button, fn) => { button.disabled = true; try { return await fn(); } catch (e) { App.toast(e.message, true); } finally { button.disabled = false; } };
  App.copy = async t => { try { await navigator.clipboard.writeText(t); App.toast('복사했습니다'); } catch (e) { App.toast('복사하지 못했습니다. 직접 선택해 복사하세요', true); } };
  App.download = (name, blob) => { const a = h('a', { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  App.calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  App.confetti = () => {
    if (App.calm()) return;
    for (let i = 0; i < 48; i++) {
      const e = h('i', { class: 'confetti', style: { left: Math.random() * 100 + 'vw', background: App.COLORS[i % 8], animationDuration: 1.4 + Math.random() * 1.6 + 's', animationDelay: Math.random() * .4 + 's' } });
      document.body.append(e); setTimeout(() => e.remove(), 3600);
    }
  };

  /* ── 우리 반 명단 ── */
  App.classes = () => Store.get('p.classes', []);
  App.curClass = () => { const c = App.classes(); return c.find(x => x.id === Store.get('p.class', '')) || c[0] || null; };
  /** 오늘 결석으로 표시한 학생을 뺀 명단 */
  App.roster = () => {
    const c = App.curClass(); if (!c) return [];
    const a = Store.get('p.absent', {}), off = a.date === App.day() && a.id === c.id ? a.names : [];
    return c.students.filter(n => !off.includes(n));
  };
  /** 이름 목록 입력칸: 도구마다 내용을 기억하고, 명단을 바로 불러온다. */
  App.names = function (key, opt = {}) {
    const k = 'p.n.' + key, def = App.roster();
    const ta = h('textarea', { class: 'inp', rows: opt.rows || 7, spellcheck: 'false', placeholder: '한 줄에 한 명씩', oninput: () => { Store.set(k, ta.value); count(); opt.onchange && opt.onchange(); } });
    ta.value = Store.get(k, (def.length ? def : opt.def || Array.from({ length: opt.n || 8 }, (_, i) => i + 1 + '번')).join('\n'));
    const num = h('span', { class: 'muted' }), list = () => App.lines(ta.value), count = () => (num.textContent = list().length + (opt.unit || '명'));
    const fill = v => { ta.value = v.join('\n'); Store.set(k, ta.value); count(); opt.onchange && opt.onchange(); };
    count();
    const el = h('div', { class: 'names' }, h('div', { class: 'row between' }, h('b', {}, opt.label || '참여자'), num), ta,
      h('div', { class: 'row' },
        App.btn('명단 불러오기', () => { const r = App.roster(); r.length ? fill(r) : App.openClasses(); }, 'small'),
        App.btn('번호로 채우기', () => { const c = App.curClass(), n = +prompt('몇 번까지 채울까요?', c ? c.students.length : 25); if (n > 0) fill(Array.from({ length: Math.min(60, Math.floor(n)) }, (_, i) => i + 1 + '번')); }, 'small')));
    return { el, list, fill };
  };

  /* ── 익명 사용 횟수(도구 이름과 횟수만) ── */
  const counts = {};
  App.count = id => { counts[id] = (counts[id] || 0) + 1; };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    if (App.user) App.push().catch(() => {});
    if (Object.keys(counts).length && navigator.sendBeacon) {
      navigator.sendBeacon(CONFIG.GAS_URL, JSON.stringify({ action: 'usage', counts }));
      for (const k in counts) delete counts[k];
    }
  });
})();
