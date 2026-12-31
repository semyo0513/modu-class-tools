/* 학급 도구: 모둠, 자리, 점수판, 온도계, 체크리스트, 즉석 투표, 메모 */
(function () {
  'use strict';
  const { h, btn, field, store, sound, COLORS, seg } = App;
  /** "가,나" 줄마다 서로 떨어뜨릴 사람 */
  const apartBox = key => { const t = h('textarea', { class: 'inp', rows: 2, placeholder: '예: 3번, 7번', oninput: () => store.set('p.apart.' + key, t.value) }); t.value = store.get('p.apart.' + key, ''); return { el: field('떨어뜨릴 사람 (한 줄에 한 묶음, 쉼표로 구분)', t), get: () => t.value.split('\n').map(l => l.split(',').map(s => s.trim()).filter(Boolean)).filter(l => l.length > 1) }; };

  App.tools.push({
    id: 'groups', ico: '👥', name: '모둠 구성', cat: 'class', desc: '인원이나 모둠 수로 나누고, 모둠장과 떨어뜨릴 사람도 정합니다.',
    mount(root, ctx) {
      const names = App.names('groups', { n: 20 }), apart = apartBox('groups'), o = store.get('groups', { by: 'size', n: 4 }), out = h('div', { class: 'cards groups' }), lead = h('input', { class: 'inp', placeholder: '예: 1번, 5번, 9번', oninput: () => store.set('p.leaders', lead.value) }); lead.value = store.get('p.leaders', '');
      let G = store.get('p.groups', []);
      const n = h('input', { class: 'inp n', type: 'number', min: 2, max: 20, value: o.n, 'aria-label': '수', onchange: () => { o.n = Math.max(2, Math.min(20, +n.value || 4)); n.value = o.n; store.set('groups', o); } });
      function run() {
        const all = names.list(); if (all.length < 2) return App.toast('2명 이상 넣어 주세요', true);
        const k = Math.max(1, Math.min(all.length, o.by === 'size' ? Math.round(all.length / o.n) || 1 : o.n)), L = App.lines(lead.value).filter(x => all.includes(x)), A = apart.get(); let best = null, bad = 1e9;
        for (let t = 0; t < 400 && bad; t++) {
          const rest = [...all]; const ls = App.shuffle([...new Set(L)]); ls.forEach(x => rest.splice(rest.indexOf(x), 1));
          const g = Array.from({ length: k }, () => []); [...ls, ...App.shuffle(rest)].forEach((x, i) => g[i % k].push(x)); // 한 명씩 돌아가며 넣어 인원 차이는 최대 1명
          const c = A.reduce((s, a) => s + g.filter(m => a.filter(x => m.includes(x)).length > 1).length, 0); if (c < bad) { bad = c; best = g; }
        }
        G = best; store.set('p.groups', G); if (bad) App.toast('조건을 모두 맞출 수 없어 가장 가까운 결과를 보여 줍니다', true); draw(); sound.win();
      }
      const draw = () => { const ls = App.lines(lead.value); out.replaceChildren(...G.map((g, i) => h('div', { class: 'card pop', style: { '--t': COLORS[i % 8], animationDelay: i * .05 + 's' } }, h('b', { class: 'gname' }, i + 1 + '모둠', h('small', {}, ' ' + g.length + '명')), g.map(x => h('span', {}, ls.includes(x) ? '⭐ ' + x : x))))); };
      ctx.primary = run; root.append(h('div', { class: 'split' }, h('div', {}, h('div', { class: 'row' }, seg([['size', '한 모둠 인원'], ['count', '모둠 수']], o.by, v => { o.by = v; store.set('groups', o); }), n, btn('모둠 만들기', run, 'main'), btn('결과 복사', () => (G.length ? App.copy(G.map((g, i) => i + 1 + '모둠: ' + g.join(', ')).join('\n')) : App.toast('먼저 모둠을 만드세요', true)))), out), h('div', {}, names.el, field('모둠장 (모둠마다 나눠 넣기)', lead), apart.el))); draw();
    }
  });

  App.tools.push({
    id: 'seating', ico: '🪑', name: '자리 배치', cat: 'class', desc: '자리 고정·빈자리·떨어뜨리기를 지키며 섞습니다. 인쇄도 됩니다.',
    mount(root, ctx) {
      const names = App.names('seating', { n: 24 }), apart = apartBox('seating'); let S = store.get('p.seats', { r: 5, c: 6, cells: {} }), sel = null, tool = 'swap', flip = store.get('seat.flip', false);
      const grid = h('div', { class: 'seats' }), desk = h('div', { class: 'desk' }, '교탁'), wrap = h('div', { class: 'room' }), save = () => store.set('p.seats', S);
      // cells["행-열"] = { n: 이름, off: 빈자리, lock: 고정 } — 1행이 교탁 앞
      const cell = k => (S.cells[k] = S.cells[k] || {}), all = () => { const a = []; for (let r = 0; r < S.r; r++) for (let c = 0; c < S.c; c++) a.push(r + '-' + c); return a; };
      const size = k => h('input', { class: 'inp n', type: 'number', min: 1, max: 10, value: S[k], 'aria-label': k === 'r' ? '줄 수' : '칸 수', onchange: e => { S[k] = Math.max(1, Math.min(10, +e.target.value || 5)); e.target.value = S[k]; const ok = new Set(all()); Object.keys(S.cells).forEach(x => ok.has(x) || delete S.cells[x]); sel = null; save(); draw(); } });
      function run() {
        const list = names.list(), free = all().filter(k => !cell(k).off), keep = {}; free.forEach(k => { if (cell(k).lock && list.includes(cell(k).n)) keep[k] = cell(k).n; });
        const rest = [...list]; Object.values(keep).forEach(n => rest.splice(rest.indexOf(n), 1)); const open = free.filter(k => !keep[k]);
        if (rest.length > open.length) return App.toast(`자리가 ${rest.length - open.length}개 모자랍니다. 줄이나 칸을 늘려 주세요`, true);
        const A = apart.get(), near = (a, b) => { const [r, c] = a.split('-').map(Number), [x, y] = b.split('-').map(Number); return Math.max(Math.abs(r - x), Math.abs(c - y)) <= 1; }; let best, bad = 1e9;
        const seats = open.slice(0, rest.length); // 앞자리부터 채운다
        for (let t = 0; t < 600 && bad; t++) { const m = { ...keep }; App.shuffle(rest).forEach((n, i) => (m[seats[i]] = n)); const at = {}; for (const k in m) at[m[k]] = k; let c = 0; A.forEach(g => g.forEach((a, i) => g.slice(i + 1).forEach(b => { if (at[a] && at[b] && near(at[a], at[b])) c++; }))); if (c < bad) { bad = c; best = m; } }
        all().forEach(k => { cell(k).n = best[k] || null; if (!keep[k]) cell(k).lock = false; }); sel = null; save(); draw(); sound.win(); if (bad) App.toast('떨어뜨리기 조건을 모두 맞추지는 못했습니다', true);
      }
      function tap(k) {
        const c = cell(k);
        if (tool === 'off') { c.off = !c.off; if (c.off) { c.n = null; c.lock = false; } } else if (tool === 'lock') { if (c.n) c.lock = !c.lock; } else if (sel === null) { if (!c.off) sel = k; return draw(); } else { const a = cell(sel); if (!c.off && sel !== k) [a.n, c.n, a.lock, c.lock] = [c.n, a.n, c.lock, a.lock]; sel = null; }
        save(); draw();
      }
      function draw() {
        let ks = all(); if (flip) ks = ks.reverse(); grid.style.gridTemplateColumns = `repeat(${S.c},minmax(0,1fr))`;
        grid.replaceChildren(...ks.map(k => { const c = cell(k); return h('button', { type: 'button', class: 'seat' + (c.off ? ' off' : '') + (c.lock ? ' lock' : '') + (sel === k ? ' sel' : ''), onclick: () => tap(k) }, c.off ? '' : (c.lock ? '📌 ' : '') + (c.n || '·')); })); wrap.replaceChildren(...(flip ? [grid, desk] : [desk, grid]));
      }
      ctx.primary = run; root.append(h('div', { class: 'row noprint' }, size('r'), '줄 ×', size('c'), '칸', btn('자리 섞기', run, 'main'), btn('교사 시점으로 뒤집기', () => { flip = !flip; store.set('seat.flip', flip); draw(); }), btn('인쇄', () => window.print())), h('div', { class: 'row noprint' }, seg([['swap', '두 자리 맞바꾸기'], ['lock', '자리 고정'], ['off', '빈자리 만들기']], tool, v => { tool = v; sel = null; draw(); })), wrap, h('div', { class: 'split noprint' }, names.el, apart.el)); draw();
    }
  });

  App.tools.push({
    id: 'scoreboard', ico: '🎯', name: '점수판', cat: 'class', desc: '점수는 자동으로 저장됩니다. 되돌리기도 됩니다.',
    mount(root) {
      let S = store.get('p.score', { step: 1, t: ['1모둠', '2모둠', '3모둠', '4모둠'].map(n => ({ n, s: 0 })) }), undo = [];
      const grid = h('div', { class: 'cards score' }), name = h('input', { class: 'inp', placeholder: '팀 이름', maxlength: 20, 'aria-label': '팀 이름' }), save = () => { store.set('p.score', S); draw(); }, snap = () => { undo.push(JSON.stringify(S.t)); if (undo.length > 50) undo.shift(); };
      const add = (i, d) => { snap(); S.t[i].s += d; save(); d > 0 ? sound.ding() : sound.tone(300, 0, .15); };
      function draw() { const max = Math.max(...S.t.map(x => x.s)); grid.replaceChildren(...S.t.map((x, i) => h('div', { class: 'card', style: { '--t': COLORS[i % 8] } }, h('input', { class: 'tname', value: x.n, maxlength: 20, 'aria-label': '팀 이름', onchange: e => { x.n = e.target.value.trim() || x.n; save(); } }), h('div', { class: 'huge-t num' }, x.s, max > 0 && x.s === max ? h('small', {}, ' 👑') : ''), h('div', { class: 'row center' }, btn('−', () => add(i, -S.step), 'sq', { 'aria-label': x.n + ' 점수 빼기' }), btn('+', () => add(i, S.step), 'sq main', { 'aria-label': x.n + ' 점수 더하기' }), btn('삭제', () => { snap(); S.t.splice(i, 1); save(); }, 'small quiet'))))); }
      root.append(h('form', { class: 'row', onsubmit: e => { e.preventDefault(); snap(); S.t.push({ n: name.value.trim() || S.t.length + 1 + '모둠', s: 0 }); name.value = ''; save(); } }, name, h('button', { class: 'btn' }, '팀 추가'), seg([[1, '1점씩'], [5, '5점씩'], [10, '10점씩'], [100, '100점씩']], S.step, v => { S.step = v; save(); }), btn('되돌리기', () => { if (undo.length) { S.t = JSON.parse(undo.pop()); save(); } else App.toast('되돌릴 내용이 없습니다'); }), btn('모두 0점', () => { snap(); S.t.forEach(x => (x.s = 0)); save(); })), grid); draw();
    }
  });

  App.tools.push({
    id: 'thermometer', ico: '🌡️', name: '학급 온도계', cat: 'class', desc: '함께 목표를 채웁니다. 닫아도 점수가 남습니다.',
    mount(root) {
      const S = store.get('thermo', { v: 0, goal: 100, what: '우리 반 간식 파티' }), fill = h('i'), big = h('div', { class: 'big num' }), txt = h('div', { class: 'mid' }), save = () => { store.set('thermo', S); draw(); };
      const add = d => { const b = S.v < S.goal; S.v = Math.max(0, S.v + d); save(); if (d > 0) sound.ding(); if (b && S.v >= S.goal) { sound.win(); App.confetti(); } };
      const draw = () => { fill.style.height = Math.min(100, S.v / S.goal * 100) + '%'; big.textContent = S.v + '°'; txt.textContent = S.v >= S.goal ? S.what + ' 달성!' : `${S.what}까지 ${S.goal - S.v}°`; };
      root.append(h('div', { class: 'stage' }, h('div', { class: 'thermo' }, h('div', { class: 'tube' }, fill), h('div', { class: 'bulb0' })), h('div', {}, big, txt)), h('div', { class: 'row center' }, btn('−1', () => add(-1), 'huge'), btn('+1', () => add(1), 'main huge'), btn('+5', () => add(5), 'main huge'), btn('+10', () => add(10), 'main huge')),
        h('details', {}, h('summary', {}, '목표 바꾸기'), h('div', { class: 'row' }, h('input', { class: 'inp', value: S.what, maxlength: 30, 'aria-label': '목표 내용', onchange: e => { S.what = e.target.value.trim() || '목표'; save(); } }), h('input', { class: 'inp n', type: 'number', min: 1, max: 9999, value: S.goal, 'aria-label': '목표 점수', onchange: e => { S.goal = Math.max(1, +e.target.value || 100); save(); } }), btn('0°부터 다시', async () => { if (await App.confirm('온도계 초기화', '지금까지 모은 온도가 0이 됩니다.', '초기화')) { S.v = 0; save(); } })))); draw();
    }
  });

  App.tools.push({
    id: 'checklist', ico: '✅', name: '체크리스트', cat: 'class', desc: '숙제·동의서 확인. 여러 개를 만들고 엑셀용 파일로 받습니다.',
    mount(root) {
      let L = store.get('p.checks', []), cur = 0; const tabs = h('div', { class: 'row' }), body = h('div'), save = () => store.set('p.checks', L);
      function make() { const t = h('input', { class: 'inp', placeholder: '예: 가정통신문 회신', maxlength: 40 }), r = App.roster(), d = App.dialog('새 체크리스트', h('form', { onsubmit: e => { e.preventDefault(); L.push({ t: t.value.trim() || '체크리스트 ' + (L.length + 1), i: (r.length ? r : Array.from({ length: 25 }, (_, i) => i + 1 + '번')).map(n => ({ n, c: false, m: '' })) }); cur = L.length - 1; save(); draw(); d.close(); } }, field('제목', t), h('p', { class: 'muted' }, r.length ? `우리 반 명단 ${r.length}명으로 만듭니다.` : '명단이 없어 1~25번으로 만듭니다.'), h('button', { class: 'btn main' }, '만들기'))); t.focus(); }
      function csv() { const c = L[cur], q = s => { s = String(s); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }; App.download(c.t.replace(/[\\/:*?"<>|]/g, '_') + '.csv', new Blob(['\ufeff' + [['이름', '확인', '메모'], ...c.i.map(x => [x.n, x.c ? 'O' : '', x.m])].map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' })); }
      function draw() {
        cur = Math.max(0, Math.min(cur, L.length - 1)); tabs.replaceChildren(...L.map((c, i) => btn(c.t, () => { cur = i; draw(); }, 'small' + (i === cur ? ' main' : ''))), btn('새로 만들기', make, 'small')); const c = L[cur]; if (!c) return body.replaceChildren(h('p', { class: 'empty' }, '아직 체크리스트가 없습니다. ‘새로 만들기’를 누르세요.'));
        const left = c.i.filter(x => !x.c), sum = h('div', { class: 'row between' }, h('b', { class: 'mid' }, `${c.i.length - left.length} / ${c.i.length}`), h('div', { class: 'row' }, btn('안 낸 사람 복사', () => App.copy(left.map(x => x.n).join(', ') || '모두 확인됨'), 'small'), btn('모두 체크', () => { c.i.forEach(x => (x.c = true)); save(); draw(); }, 'small'), btn('엑셀용 저장', csv, 'small'), btn('목록 삭제', async () => { if (await App.confirm('목록 삭제', `‘${c.t}’ 목록을 지웁니다. 되돌릴 수 없습니다.`, '삭제')) { L.splice(cur, 1); save(); draw(); } }, 'small quiet')));
        body.replaceChildren(sum, h('div', { class: 'checks' }, c.i.map(x => h('div', { class: 'ck' + (x.c ? ' on' : '') }, h('label', {}, h('input', { type: 'checkbox', checked: x.c, onchange: e => { x.c = e.target.checked; save(); draw(); } }), x.n), h('input', { class: 'memo-in', value: x.m, placeholder: '메모', maxlength: 60, 'aria-label': x.n + ' 메모', onchange: e => { x.m = e.target.value; save(); } })))));
      }
      root.append(tabs, body); draw();
    }
  });

  App.tools.push({
    id: 'poll', ico: '🙋', name: '즉석 투표', cat: 'class', desc: '손 든 수를 눌러 세면 막대로 보여 줍니다.',
    mount(root, ctx) {
      let P = store.get('poll', { q: '어떤 활동을 먼저 할까요?', o: [{ t: '1번', n: 0 }, { t: '2번', n: 0 }, { t: '3번', n: 0 }] }); const list = h('div', { class: 'poll' }), sum = h('div', { class: 'muted center-t' }), save = () => { store.set('poll', P); draw(); }, vote = (i, d) => { if (!P.o[i]) return; P.o[i].n = Math.max(0, P.o[i].n + d); save(); if (d > 0) sound.tone(500 + i * 80, 0, .12); };
      function draw() { const t = P.o.reduce((a, x) => a + x.n, 0), m = Math.max(1, ...P.o.map(x => x.n)); sum.textContent = `모두 ${t}표 · 숫자키로도 올릴 수 있습니다`; list.replaceChildren(...P.o.map((x, i) => h('div', { class: 'opt', style: { '--t': COLORS[i % 8] } }, h('input', { class: 'tname', value: x.t, maxlength: 40, 'aria-label': '선택지', onchange: e => { x.t = e.target.value; save(); } }), h('button', { type: 'button', class: 'pbar', 'aria-label': x.t + ' 한 표 더하기', onclick: () => vote(i, 1) }, h('i', { style: { width: x.n / m * 100 + '%' } }), h('b', { class: 'num' }, x.n + '표' + (t ? ` · ${Math.round(x.n / t * 100)}%` : ''))), btn('−', () => vote(i, -1), 'sq', { 'aria-label': '한 표 빼기' }), btn('삭제', () => { P.o.splice(i, 1); save(); }, 'small quiet')))); }
      ctx.key = e => { if (/^[1-9]$/.test(e.key)) vote(+e.key - 1, 1); };
      root.append(h('input', { class: 'qline', value: P.q, maxlength: 80, 'aria-label': '질문', onchange: e => { P.q = e.target.value; save(); } }), list, sum, h('div', { class: 'row center' }, btn('선택지 추가', () => { if (P.o.length < 9) { P.o.push({ t: P.o.length + 1 + '번', n: 0 }); save(); } }), btn('표 지우기', () => { P.o.forEach(x => (x.n = 0)); save(); }))); draw();
    }
  });

  App.tools.push({
    id: 'memo', ico: '📝', name: '메모', cat: 'show', desc: '붙임쪽지처럼 적어 두고 화면에 띄웁니다.',
    mount(root) {
      let M = store.get('p.memo', []); const g = h('div', { class: 'memos' }), save = () => store.set('p.memo', M), tint = ['#ffe58a', '#ffc9b5', '#c4ebc9', '#bfe0f5', '#e3cff2'];
      const draw = () => g.replaceChildren(...(M.length ? M.map((m, i) => h('div', { class: 'memo', style: { background: tint[m.c % 5] } }, (() => { const t = h('textarea', { maxlength: 1000, 'aria-label': '메모', oninput: () => { m.t = t.value; save(); } }); t.value = m.t; return t; })(), h('div', { class: 'row between' }, btn('색', () => { m.c++; save(); draw(); }, 'small quiet'), btn('삭제', () => { M.splice(i, 1); save(); draw(); }, 'small quiet')))) : [h('p', { class: 'empty' }, '메모가 없습니다.')]));
      root.append(btn('메모 추가', () => { M.unshift({ t: '', c: M.length % 5 }); save(); draw(); g.querySelector('textarea').focus(); }, 'main'), g); draw();
    }
  });
})();
