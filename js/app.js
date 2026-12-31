/* 화면 흐름: 첫 화면, 도구 화면, 보드(여러 도구), 우리 반, 설정, 계정 */
(function () {
  'use strict';
  const { h, btn, field, store, sound } = App, $ = id => document.getElementById(id);
  const CATS = [['all', '전체'], ['fav', '즐겨찾기'], ['time', '시간'], ['pick', '뽑기·게임'], ['class', '모둠·점수'], ['show', '보여주기'], ['sound', '소리·환경']];
  const ORDER = ['timer', 'clock', 'period', 'dday', 'draw', 'wheel', 'dice', 'coin', 'race', 'bracket', 'groups', 'seating', 'scoreboard', 'thermometer', 'checklist', 'poll', 'activity', 'chalkboard', 'memo', 'video', 'qr', 'shorturl', 'national', 'noise', 'soundfx', 'dust'];
  App.tools.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
  const byId = id => App.tools.find(t => t.id === id);
  let live = [], cat = 'all', query = '';

  /* ── 도구 붙이기: 도구마다 정리 함수를 모아 두었다가 닫을 때 모두 실행한다 ── */
  function mount(t, el) {
    const offs = [], ctx = { dead: false, primary: null, key: null, theme: null, off: f => offs.push(f), every: (ms, f) => { const i = setInterval(f, ms); offs.push(() => clearInterval(i)); } };
    const root = h('div', { class: 'tool tool-' + t.id }); el.append(root);
    try { t.mount(root, ctx); } catch (e) { console.error(e); root.replaceChildren(h('p', { class: 'empty' }, '이 도구를 여는 중 문제가 생겼습니다. 새로고침해 보세요.')); }
    App.count(t.id);
    return { id: t.id, ctx, close() { ctx.dead = true; offs.forEach(f => f()); root.remove(); } };
  }
  const closeAll = () => { live.forEach(x => x.close()); live = []; };

  /* ── 첫 화면 ── */
  function home() {
    const main = $('main'), fav = store.get('ui.fav', []), now = h('div', { class: 'now' }), grid = h('div', { class: 'grid' }), empty = h('p', { class: 'empty', hidden: true });
    const chips = h('div', { class: 'cats', role: 'group', 'aria-label': '분류' }, CATS.map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(k === cat), onclick: () => { cat = k; home(); } }, l)));
    function list() {
      const q = query.trim().toLowerCase(), l = App.tools.filter(t => (q ? (t.name + t.desc).toLowerCase().includes(q) : cat === 'all' || (cat === 'fav' ? fav.includes(t.id) : t.cat === cat)));
      grid.replaceChildren(...l.map(t => h('div', { class: 'tile c-' + t.cat }, h('a', { href: '#/' + t.id }, h('span', { class: 'ico', 'aria-hidden': 'true' }, t.ico), h('b', {}, t.name), h('small', {}, t.desc)), h('button', { type: 'button', class: 'star', 'aria-pressed': String(fav.includes(t.id)), 'aria-label': t.name + ' 즐겨찾기', onclick: e => { const i = fav.indexOf(t.id); i < 0 ? fav.push(t.id) : fav.splice(i, 1); store.set('ui.fav', fav); e.currentTarget.setAttribute('aria-pressed', String(i < 0)); if (cat === 'fav') list(); } }, '★'))));
      empty.hidden = !!l.length; empty.textContent = q ? `‘${query}’에 맞는 도구가 없습니다.` : '도구 오른쪽 위의 별을 누르면 여기에 모입니다.';
    }
    App.filter = v => { query = v; list(); };
    function strip() {
      const d = new Date(), p = App.period(), dd = App.ddays().find(x => x.left >= 0), c = App.curClass();
      const item = (href, small, big) => h('a', { href }, h('small', {}, small), h('b', { class: 'num' }, big));
      now.replaceChildren(item('#/clock', d.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' }), App.pad(d.getHours()) + ':' + App.pad(d.getMinutes())),
        item('#/period', p ? (p.on ? p.name + ' 남은 시간' : p.name + ' 시작까지') : '수업', p ? (p.left > 5999 ? Math.floor(p.left / 3600) + '시간 ' + Math.floor(p.left % 3600 / 60) + '분' : App.mmss(p.left)) : '없음'),
        item('#/dday', dd ? dd.name : '디데이', dd ? (dd.left ? 'D-' + dd.left : '오늘') : '등록하기'),
        h('button', { type: 'button', onclick: App.openClasses }, h('small', {}, c ? c.name + ' 오늘 출석' : '우리 반'), h('b', { class: 'num' }, c ? App.roster().length + '명' : '명단 넣기')));
    }
    main.className = 'home'; main.replaceChildren(now, chips, grid, empty); list(); strip(); clearInterval(home.t); home.t = setInterval(() => (now.isConnected ? strip() : clearInterval(home.t)), 1000);
    document.title = '모두의 수업도구';
  }

  /* ── 도구 한 개 ── */
  const full = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen ? document.documentElement.requestFullscreen().catch(() => App.toast('이 기기에서는 전체 화면을 쓸 수 없습니다', true)) : App.toast('이 기기에서는 전체 화면을 쓸 수 없습니다', true));
  function one(t) {
    const body = h('div', { class: 'body' });
    $('main').className = 'one'; $('main').replaceChildren(h('div', { class: 'bar noprint' }, h('a', { class: 'btn', href: '#/' }, '← 처음'), h('h1', {}, t.ico + ' ' + t.name), h('div', { class: 'row' }, btn('보드에 추가', () => { const b = store.get('ui.board', []); if (!b.includes(t.id)) { if (b.length > 3) b.shift(); b.push(t.id); store.set('ui.board', b); } location.hash = '#/board'; }), btn('전체 화면', full))), body);
    live = [mount(t, body)]; document.title = t.name + ' · 모두의 수업도구'; scrollTo(0, 0);
  }

  /* ── 보드: 도구를 네 개까지 한 화면에 ── */
  function board() {
    const ids = store.get('ui.board', ['timer', 'noise', 'scoreboard', 'activity']).filter(byId), main = $('main'), wrap = h('div', { class: 'board n' + ids.length });
    const save = l => { store.set('ui.board', l); closeAll(); board(); };
    const add = h('select', { class: 'inp auto', 'aria-label': '도구 추가', onchange: e => e.target.value && save([...ids, e.target.value]) }, h('option', { value: '' }, '도구 추가'), App.tools.filter(t => !ids.includes(t.id)).map(t => h('option', { value: t.id }, t.name))); if (ids.length > 3) add.disabled = true;
    const sets = [['수업 시작', ['clock', 'activity', 'noise', 'checklist']], ['모둠 활동', ['timer', 'noise', 'scoreboard', 'groups']], ['발표 수업', ['timer', 'draw']]];
    main.className = 'one'; main.replaceChildren(h('div', { class: 'bar noprint' }, h('a', { class: 'btn', href: '#/' }, '← 처음'), h('h1', {}, '수업 보드'), h('div', { class: 'row' }, sets.map(([n, l]) => btn(n, () => save(l), 'small')), add, btn('전체 화면', full))), wrap);
    if (!ids.length) wrap.append(h('p', { class: 'empty' }, '위에서 도구를 추가하거나 준비된 구성을 고르세요.'));
    live = ids.map((id, i) => { const t = byId(id), b = h('div', { class: 'pbody' }); wrap.append(h('section', { class: 'pane' }, h('header', {}, h('b', {}, t.ico + ' ' + t.name), h('div', { class: 'row' }, i ? btn('앞으로', () => { const l = [...ids]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; save(l); }, 'small quiet') : null, h('a', { class: 'btn small quiet', href: '#/' + id }, '크게'), btn('빼기', () => save(ids.filter(x => x !== id)), 'small quiet'))), b)); return mount(t, b); });
    document.title = '수업 보드 · 모두의 수업도구';
  }

  function route() {
    closeAll(); const id = location.hash.replace(/^#\/?/, ''); $('search').parentElement.hidden = !!id;
    if (id === 'board') return board(); const t = byId(id); t ? one(t) : home();
  }
  addEventListener('hashchange', route);
  App.on('data', route); // 계정 자료를 받은 뒤 화면을 새로 그린다

  /* ── 단축키 ── */
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !/^(checkbox|range)$/.test(e.target.type);
    if (typing) { if (e.key === 'Escape') e.target.blur(); return; }
    if (e.key === '/' && !location.hash.slice(2)) { e.preventDefault(); $('search').focus(); }
    else if (e.key === 'Escape' && location.hash.slice(2) && !document.fullscreenElement) location.hash = '#/';
    else if (e.key.toLowerCase() === 'f' && live.length) full();
    else if (live.length === 1) { const c = live[0].ctx; if (e.key === ' ' && c.primary && !/^(BUTTON|A|SUMMARY)$/.test(e.target.tagName)) { e.preventDefault(); c.primary(); } else if (c.key) c.key(e); }
  });

  /* ── 우리 반 명단·출석 ── */
  App.openClasses = function () {
    let L = App.classes(), cur = (App.curClass() || {}).id; const box = h('div');
    const save = () => { store.set('p.classes', L); store.set('p.class', cur || ''); };
    function draw() {
      const c = L.find(x => x.id === cur), a = store.get('p.absent', {}), off = c && a.date === App.day() && a.id === c.id ? a.names : [];
      const tabs = h('div', { class: 'row' }, L.map(x => btn(x.name, () => { cur = x.id; save(); draw(); }, 'small' + (x.id === cur ? ' main' : ''))), btn('반 추가', () => { cur = 'c' + Date.now(); L.push({ id: cur, name: L.length + 1 + '번째 반', students: [] }); save(); draw(); }, 'small'));
      if (!c) return box.replaceChildren(tabs, h('p', {}, '반을 추가하고 명단을 넣으면 뽑기·모둠·자리·체크리스트에서 바로 불러옵니다.'));
      const ta = h('textarea', { class: 'inp', rows: 8, placeholder: '한 줄에 한 명씩. 엑셀에서 이름 열을 복사해 붙여도 됩니다.', onchange: () => { c.students = App.lines(ta.value.replace(/\t/g, '\n')).slice(0, 60); save(); draw(); } }); ta.value = c.students.join('\n');
      box.replaceChildren(tabs, field('반 이름', h('input', { class: 'inp', value: c.name, maxlength: 20, onchange: e => { c.name = e.target.value.trim() || c.name; save(); draw(); } })), field(`명단 (${c.students.length}명, 이름 대신 번호나 별명을 권합니다)`, ta),
        c.students.length ? h('div', {}, h('p', { class: 'muted' }, '오늘 결석한 학생을 누르면 뽑기와 모둠에서 빠집니다. 내일이면 저절로 풀립니다.'), h('div', { class: 'row' }, c.students.map(n => h('button', { type: 'button', class: 'att' + (off.includes(n) ? ' off' : ''), 'aria-pressed': String(off.includes(n)), onclick: () => { store.set('p.absent', { id: c.id, date: App.day(), names: off.includes(n) ? off.filter(x => x !== n) : [...off, n] }); draw(); } }, n)))) : null,
        h('div', { class: 'row end' }, btn('이 반 지우기', async () => { if (await App.confirm('반 지우기', `‘${c.name}’ 명단을 지웁니다. 되돌릴 수 없습니다.`, '지우기')) { L = L.filter(x => x.id !== c.id); cur = (L[0] || {}).id; save(); draw(); } }, 'small quiet')));
    }
    draw(); App.dialog('우리 반', box).addEventListener('close', route);
  };

  /* ── 설정 ── */
  const theme = v => { document.documentElement.dataset.theme = v; const m = document.querySelector('meta[name=theme-color]'); m.content = App.css('--bg'); live.forEach(x => x.ctx.theme && x.ctx.theme()); };
  const curTheme = () => store.get('ui.theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  function settings() {
    const file = h('input', { type: 'file', accept: '.json', hidden: true, onchange: async () => { try { const j = JSON.parse(await file.files[0].text()); if (j.app !== 'modu-class-tools' || typeof j.data !== 'object') throw 0; if (!await App.confirm('백업 불러오기', '같은 항목은 백업 파일의 내용으로 바뀝니다.', '불러오기')) return; for (const [k, v] of Object.entries(j.data)) if (/^[A-Za-z][\w.\-]{0,59}$/.test(k)) store.set(k, v); theme(curTheme()); d.close(); route(); App.toast('백업을 불러왔습니다'); } catch (e) { App.toast('이 앱의 백업 파일이 아닙니다', true); } finally { file.value = ''; } } });
    const stats = h('div'), pass = h('input', { class: 'inp', type: 'password', placeholder: '관리자 암호', autocomplete: 'off', 'aria-label': '관리자 암호' }), sb = h('button', { class: 'btn' }, '통계 보기');
    const d = App.dialog('설정', field('화면', App.seg([['light', '화이트보드'], ['dark', '칠판']], curTheme(), v => { store.set('ui.theme', v); theme(v); })),
      field('소리 크기', h('input', { type: 'range', min: 0, max: 100, value: store.get('ui.sound', true) ? store.get('ui.volume', 70) : 0, onchange: e => { store.set('ui.volume', +e.target.value); store.set('ui.sound', +e.target.value > 0); sound.ding(); } })),
      h('h3', {}, '자료 백업'), h('div', { class: 'row' }, btn('파일로 저장', () => App.download('모두의수업도구_백업_' + App.day() + '.json', new Blob([JSON.stringify({ app: 'modu-class-tools', data: Object.fromEntries(store.keys().map(k => [k, store.get(k)])) })], { type: 'application/json' }))), btn('파일에서 불러오기', () => file.click()), file, btn('이 기기 자료 지우기', async () => { if (await App.confirm('자료 지우기', '이 기기에 저장된 명단·점수·메모를 모두 지웁니다.' + (App.user ? ' 계정에 저장된 자료는 남습니다.' : ' 되돌릴 수 없습니다.'), '지우기')) { store.clear(); d.close(); if (App.user) App.logout(true); theme(curTheme()); route(); } }, 'quiet')),
      h('h3', {}, '단축키'), h('p', { class: 'muted' }, 'Space 시작·뽑기 / F 전체 화면 / Esc 처음으로 / 슬래시(/) 도구 찾기'),
      h('h3', {}, '개인정보'), h('p', { class: 'muted' }, '입력한 내용은 이 기기에만 저장됩니다. 로그인하면 계정에도 저장되며, 학생 이름이 들어갈 수 있는 자료는 따로 허용해야 올라갑니다. 운영자는 도구별 사용 횟수만 봅니다.'),
      h('details', {}, h('summary', {}, '관리자'), h('form', { class: 'row', onsubmit: e => { e.preventDefault(); App.busy(sb, async () => { const r = await App.api('stats', { passcode: pass.value }); pass.value = ''; const t = Object.entries(r.tools).sort((a, b) => b[1] - a[1]), m = Math.max(1, ...t.map(x => x[1])); stats.replaceChildren(h('p', {}, `최근 30일 방문 ${Object.values(r.visits).reduce((a, b) => a + b, 0)}회 · 가입 ${r.users}명`), ...t.map(([k, n]) => h('div', { class: 'stat' }, h('span', {}, (byId(k) || { name: k }).name), h('i', { style: { width: n / m * 100 + '%' } }), h('b', {}, n)))); }); } }, pass, sb), stats));
  }

  /* ── 계정 ── */
  function account() {
    if (App.user) return mine();
    let up = false; const box = h('div');
    function draw() {
      const id = h('input', { class: 'inp', autocomplete: 'username', maxlength: 60 }), name = h('input', { class: 'inp', maxlength: 20 }), pw = h('input', { class: 'inp', type: 'password', autocomplete: up ? 'new-password' : 'current-password', maxlength: 100 }), keep = h('input', { type: 'checkbox' }), b = h('button', { class: 'btn main' }, up ? '가입하기' : '로그인');
      box.replaceChildren(App.seg([[false, '로그인'], [true, '회원가입']], up, v => { up = v; draw(); }), h('form', { onsubmit: e => { e.preventDefault(); App.busy(b, async () => { const r = await App.api(up ? 'signUp' : 'login', { id: id.value, name: name.value, pw: pw.value, keep: keep.checked }); d.close(); await entered(r, keep.checked); }); } }, up ? field('이름 또는 별명', name) : null, field(up ? '아이디 (영문·숫자 4~20자)' : '아이디', id), field(up ? '비밀번호 (8자 이상)' : '비밀번호', pw), h('label', { class: 'check' }, keep, '이 기기에서 30일 동안 로그인 유지 (공용 PC에서는 끄세요)'), b), h('p', { class: 'muted' }, up ? '비밀번호를 잊으면 찾을 수 없으니 적어 두세요. 다른 곳에서 쓰는 비밀번호는 피하세요.' : '예전 ‘수업 도구 모음’에서 쓰던 아이디로도 로그인할 수 있습니다. 로그인하지 않아도 모든 도구를 쓸 수 있습니다.'));
    }
    draw(); const d = App.dialog('계정', box);
  }
  async function entered(r, keep) {
    const owner = localStorage.getItem('mct-owner');
    // 다른 사람 자료가 남아 있으면 섞이지 않게 먼저 묻는다.
    if (owner && owner !== r.id && store.keys().length && !await App.confirm('이 기기에 남은 자료', '다른 계정으로 쓰던 자료가 이 기기에 있습니다. 내 계정에 합칠까요?', '합치기', '지우고 시작')) store.clear();
    localStorage.setItem('mct-owner', r.id); App.setUser({ id: r.id, name: r.name, token: r.token }, keep); App.toast(r.name + '님, 반갑습니다');
    await App.pull(); theme(curTheme());
  }
  function mine() {
    const names = h('input', { type: 'checkbox', checked: App.prefs.names, onchange: async e => { App.prefs.names = e.target.checked; if (e.target.checked) { store.keys().filter(k => k.startsWith('p.')).forEach(k => store.set(k, store.get(k))); return App.toast('명단과 관련 자료도 계정에 저장합니다'); } try { await App.api('removeKeys', { token: App.user.token, keys: store.keys().filter(k => k.startsWith('p.')).slice(0, 100) }); App.toast('계정에서 명단 관련 자료를 지웠습니다. 이 기기에는 남아 있습니다'); } catch (x) { App.prefs.names = true; e.target.checked = true; App.toast(x.message, true); } } });
    const old = h('input', { class: 'inp', type: 'password', autocomplete: 'current-password' }), nw = h('input', { class: 'inp', type: 'password', autocomplete: 'new-password' }), pb = h('button', { class: 'btn' }, '바꾸기'), del = h('input', { class: 'inp', type: 'password', autocomplete: 'off', 'aria-label': '비밀번호 확인' }), db = btn('계정 삭제', async () => { if (await App.confirm('계정 삭제', '계정과 계정에 저장된 자료를 모두 지웁니다. 되돌릴 수 없습니다.', '삭제')) App.busy(db, async () => { await App.api('deleteAccount', { token: App.user.token, pw: del.value }); d.close(); App.logout(true); App.toast('계정을 삭제했습니다'); }); }, 'danger');
    const sb = btn('지금 저장', () => App.busy(sb, async () => { await App.pull(); App.toast('계정과 맞췄습니다'); d.close(); }), 'main');
    const d = App.dialog(App.user.name + '님', h('div', { class: 'row' }, sb, btn('로그아웃', async () => { try { await App.push(); } catch (e) { if (!await App.confirm('저장하지 못한 내용', '계정에 저장하지 못한 내용이 있습니다. 이 기기에는 남습니다.', '로그아웃')) return; } d.close(); App.logout(true); if (await App.confirm('이 기기 자료', '공용 PC라면 이 기기에 남은 자료도 지우세요.' + (App.prefs.names ? '' : ' 학생 이름이 들어간 자료는 계정에 없어서 함께 사라집니다.'), '지우기', '남겨 두기')) { store.clear(); route(); } })),
      h('label', { class: 'check' }, names, '학생 이름이 들어갈 수 있는 자료(명단·자리·모둠·점수판·체크리스트·메모)도 계정에 저장'),
      h('details', {}, h('summary', {}, '비밀번호 바꾸기'), h('form', { onsubmit: e => { e.preventDefault(); App.busy(pb, async () => { const r = await App.api('changePassword', { token: App.user.token, pw: old.value, newPw: nw.value }); App.setUser({ ...App.user, token: r.token }, App.kept()); d.close(); App.toast('비밀번호를 바꿨습니다'); }); } }, field('현재 비밀번호', old), field('새 비밀번호 (8자 이상)', nw), pb)), h('details', {}, h('summary', {}, '계정 삭제'), field('비밀번호 확인', del), db));
  }

  /* ── 위쪽 막대 ── */
  const user = () => { $('account').textContent = App.user ? App.user.name : '로그인'; };
  $('account').onclick = account; $('settings').onclick = settings; $('classes').onclick = App.openClasses; $('search').oninput = e => App.filter && App.filter(e.target.value);
  App.on('user', user); App.on('sync', s => ($('sync').textContent = s)); user();
  App.on('timer', () => { const T = App.timer, c = $('tchip'), show = T.on && !live.some(x => x.id === 'timer'); c.hidden = !show; if (show) c.textContent = '⏱ ' + App.mmss(T.mode === 'up' ? Math.floor(T.now()) : Math.ceil(T.now())); });
  addEventListener('online', () => App.user && App.push().catch(() => {}));
  theme(curTheme()); route(); App.count('_visit');
  if (App.user) App.pull().catch(() => App.emit('sync', '저장 못 함'));
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
