/* 뽑기·게임 도구: 발표자, 돌림판, 사다리, 번호 추첨, 주사위, 동전, 레이스, 대진표 */
(function () {
  'use strict';
  const { h, btn, field, store, sound, COLORS, seg } = App;
  const need = (l, n) => { if (l.length >= n) return true; App.toast(n + '명 이상 넣어 주세요', true); return false; };
  const cut = (s, n) => ([...s].length > n ? [...s].slice(0, n - 1).join('') + '…' : s);

  App.tools.push({
    id: 'draw', ico: '🎰', name: '랜덤 뽑기', cat: 'pick', desc: '발표자 뽑기·사다리·번호 추첨. 뽑힌 사람은 한 바퀴 돌 때까지 빠집니다.',
    mount(root, ctx) {
      const pane = h('div'), modes = { pick, ladder, lotto };
      let m = store.get('draw.mode', 'pick'); if (!modes[m]) m = 'pick';
      const go = v => { m = v; store.set('draw.mode', v); ctx.primary = ctx.resize = null; pane.replaceChildren(); modes[v](); };
      root.append(h('div', { class: 'row center' }, seg([['pick', '발표자 뽑기'], ['ladder', '사다리 타기'], ['lotto', '번호 추첨']], m, go)), pane);

      function pick() {
        let used = store.get('p.draw.used', []), busy = false;
        const names = App.names('draw', { onchange: () => draw() }), res = h('div', { class: 'big name' }, '누가 될까요?'), left = h('div', { class: 'muted center-t' }), n = h('input', { class: 'inp n', type: 'number', min: 1, max: 20, value: 1, 'aria-label': '뽑을 인원' });
        const rep = h('input', { type: 'checkbox', checked: store.get('draw.norepeat', true), onchange: e => { store.set('draw.norepeat', e.target.checked); draw(); } }), b = btn('뽑기', run, 'main huge');
        function pool() { const l = names.list(); if (!rep.checked) return l; const u = [...used]; return l.filter(x => { const i = u.indexOf(x); if (i < 0) return true; u.splice(i, 1); return false; }); } // 같은 이름이 둘이어도 따로 센다
        function draw() { const t = names.list().length; left.textContent = rep.checked ? `남은 사람 ${pool().length} / ${t}` + (used.length ? ' · 뽑힘: ' + used.join(', ') : '') : '매번 전원 중에서 뽑습니다'; }
        async function run() {
          if (busy || !need(names.list(), 1)) return;
          let p = pool(); if (!p.length) { used = []; p = pool(); App.toast('모두 한 번씩 뽑혀 처음부터 다시 시작합니다'); }
          const win = App.shuffle(p).slice(0, Math.max(1, Math.min(+n.value || 1, p.length)));
          busy = b.disabled = true;
          for (let i = 0; i < 18 && !App.calm(); i++) { res.textContent = p[App.rand(p.length)]; sound.tick(); await new Promise(r => setTimeout(r, 40 + i * i * .6)); if (ctx.dead) return; }
          res.textContent = win.join('  '); res.classList.remove('pop'); void res.offsetWidth; res.classList.add('pop');
          if (rep.checked) { used = [...used, ...win]; store.set('p.draw.used', used); }
          busy = b.disabled = false; sound.win(); App.confetti(); draw();
        }
        ctx.primary = run; draw();
        pane.append(h('div', { class: 'split' }, h('div', {}, h('div', { class: 'stage' }, res), h('div', { class: 'row center' }, n, '명', b), left), h('div', {}, names.el, h('label', { class: 'check' }, rep, '뽑힌 사람은 다음에 빼기'), btn('뽑힌 기록 지우기', () => { used = []; store.set('p.draw.used', used); draw(); }, 'small'))));
      }

      function ladder() {
        const names = App.names('ladder', { n: 5, rows: 5, onchange: () => build() });
        const ends = h('textarea', { class: 'inp', rows: 5, 'aria-label': '결과', oninput: () => { store.set('ladder.ends', ends.value); build(); } }); ends.value = store.get('ladder.ends', '당첨\n꽝\n꽝\n꽝\n꽝');
        const cv = h('canvas', { width: 1000, height: 620, class: 'wide', onclick: tap }), out = h('div', { class: 'chips' }), hint = h('p', { class: 'muted center-t' }, '사다리 위의 이름을 누르면 길을 따라갑니다.');
        let P = [], E = [], rungs = [], found = {}, anim = null; const rowsN = 14, top = 70, bot = 550;
        const x = i => (i + .5) * 1000 / P.length, y = r => top + (r + 1) * (bot - top) / (rowsN + 1);
        function build() {
          anim = null; found = {}; P = names.list().slice(0, 20); E = App.lines(ends.value).slice(0, P.length); while (E.length < P.length) E.push('꽝'); E = App.shuffle(E);
          rungs = Array.from({ length: rowsN }, () => { const r = []; for (let i = 0; i < P.length - 1; i++) if (!r[i - 1] && App.rand(100) < 45) r[i] = true; return r; });
          paint(); show();
        }
        function path(i) { const p = [[x(i), top]]; let c = i; for (let r = 0; r < rowsN; r++) { const d = rungs[r][c] ? 1 : rungs[r][c - 1] ? -1 : 0; if (d) { p.push([x(c), y(r)]); c += d; p.push([x(c), y(r)]); } } p.push([x(c), bot]); return { p, end: c }; }
        function paint(trace) {
          const c = cv.getContext('2d'); c.clearRect(0, 0, 1000, 620); c.lineCap = 'round'; c.lineWidth = 5; c.strokeStyle = App.css('--muted'); c.textAlign = 'center'; c.font = `700 ${Math.max(15, Math.min(30, 170 / Math.sqrt(P.length + 2) - 30))}px "IBM Plex Sans KR",sans-serif`;
          const line = (a, b, d, e) => { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); };
          P.forEach((n, i) => { line(x(i), top, x(i), bot); c.fillStyle = found[i] != null ? COLORS[i % 8] : App.css('--ink'); c.fillText(cut(n, 6), x(i), 45); });
          rungs.forEach((r, k) => r.forEach((v, i) => v && line(x(i), y(k), x(i + 1), y(k))));
          const open = Object.values(found); E.forEach((e, i) => { c.fillStyle = App.css('--ink'); c.fillText(open.includes(i) ? cut(e, 6) : '?', x(i), 595); });
          if (trace) { c.strokeStyle = trace.col; c.lineWidth = 11; c.lineJoin = 'round'; c.beginPath(); trace.pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.stroke(); }
        }
        function show() { out.replaceChildren(...Object.entries(found).map(([i, e]) => h('span', { class: 'chip', style: { '--t': COLORS[i % 8] } }, P[i] + ' → ' + E[e]))); }
        function run(i) {
          const { p, end } = path(i), len = p.slice(1).map((q, k) => Math.hypot(q[0] - p[k][0], q[1] - p[k][1])), sum = len.reduce((a, b) => a + b, 0), t0 = performance.now(), me = (anim = {}), dur = App.calm() ? 1 : 2200;
          (function step(t) {
            if (ctx.dead || anim !== me) return;
            const k = Math.min(1, Math.max(0, (t - t0) / dur)); let d = k * sum; const pts = [p[0]];
            for (let j = 0; j < len.length; j++) { if (d >= len[j]) { pts.push(p[j + 1]); d -= len[j]; } else { const f = d / len[j]; pts.push([p[j][0] + (p[j + 1][0] - p[j][0]) * f, p[j][1] + (p[j + 1][1] - p[j][1]) * f]); break; } }
            if (k < 1) { paint({ pts, col: COLORS[i % 8] }); requestAnimationFrame(step); } else { found[i] = end; paint({ pts: p, col: COLORS[i % 8] }); show(); sound.ding(); anim = null; }
          })(t0);
        }
        function tap(e) { if (P.length < 2 || anim) return; const r = cv.getBoundingClientRect(); run(Math.min(P.length - 1, Math.floor((e.clientX - r.left) / r.width * P.length))); }
        pane.append(h('div', { class: 'split' }, h('div', {}, cv, hint, h('div', { class: 'row center' }, btn('새 사다리', () => { if (need(names.list(), 2)) build(); }, 'main'), btn('결과 모두 보기', () => { if (anim) return; P.forEach((n, i) => (found[i] = path(i).end)); paint(); show(); sound.win(); })), out), h('div', {}, names.el, field('결과 (한 줄에 하나, 모자라면 꽝)', ends))));
        ctx.theme = () => paint(); build();
      }

      function lotto() {
        const o = store.get('lotto', { a: 1, b: 45, n: 6 }), num = k => h('input', { class: 'inp n', type: 'number', value: o[k], min: 0, max: 999, onchange: e => { o[k] = Math.max(0, Math.min(999, Math.floor(+e.target.value) || 0)); e.target.value = o[k]; store.set('lotto', o); } }), balls = h('div', { class: 'balls' });
        const run = () => {
          const lo = Math.min(o.a, o.b), hi = Math.max(o.a, o.b), l = App.shuffle(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)).slice(0, Math.max(1, Math.min(o.n, 30))).sort((a, b) => a - b);
          balls.replaceChildren(...l.map((v, i) => h('span', { class: 'ball num', style: { background: COLORS[i % 8], animationDelay: i * .12 + 's' } }, v))); l.forEach((_, i) => sound.tone(400 + i * 60, i * .12, .12));
        };
        ctx.primary = run; pane.append(h('div', { class: 'row center' }, num('a'), '번부터', num('b'), '번까지', num('n'), '개'), h('div', { class: 'stage' }, balls), h('div', { class: 'row center' }, btn('추첨', run, 'main huge')));
      }
      go(m);
    }
  });

  App.tools.push({
    id: 'wheel', ico: '🎡', name: '돌림판', cat: 'pick', desc: '항목 뒤에 *2처럼 쓰면 그만큼 칸이 넓어집니다.',
    mount(root, ctx) {
      const names = App.names('wheel', { label: '항목', unit: '개', onchange: () => !busy && paint(angle), def: ['발표하기', '칭찬 스티커', '자리 바꾸기', '간식', '다음 기회에', '음악 신청'] });
      const cv = h('canvas', { width: 900, height: 900, class: 'face', onclick: () => run() }), res = h('div', { class: 'mid', 'aria-live': 'polite' }, '판을 누르면 돌아갑니다'), rm = h('input', { type: 'checkbox', checked: store.get('wheel.remove', false), onchange: e => store.set('wheel.remove', e.target.checked) });
      let angle = 0, busy = false, last = null;
      const items = () => names.list().slice(0, 60).map(s => { const m = s.match(/^(.+?)\s*\*\s*(\d+)$/); return m ? { t: m[1], w: Math.max(1, Math.min(20, +m[2])), raw: s } : { t: s, w: 1, raw: s }; });
      function paint(a) {
        const c = cv.getContext('2d'), l = items(), sum = l.reduce((x, i) => x + i.w, 0); c.clearRect(0, 0, 900, 900); let p = a - Math.PI / 2;
        l.forEach((it, i) => {
          const d = it.w / sum * Math.PI * 2, col = COLORS[l.length % 8 === 1 && i === l.length - 1 && l.length > 1 ? 3 : i % 8]; c.beginPath(); c.moveTo(450, 460); c.arc(450, 460, 410, p, p + d); c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = App.css('--card'); c.lineWidth = 4; c.stroke();
          c.save(); c.translate(450, 460); c.rotate(p + d / 2); c.fillStyle = col === '#f2b632' ? '#1b2420' : '#fff'; c.textAlign = 'right'; c.textBaseline = 'middle'; c.font = `700 ${Math.max(13, Math.min(42, d * 190))}px "IBM Plex Sans KR",sans-serif`; c.fillText(cut(it.t, 9), 390, 0); c.restore(); p += d;
        });
        c.fillStyle = App.css('--card'); c.beginPath(); c.arc(450, 460, 46, 0, 7); c.fill();
        c.fillStyle = App.css('--ink'); c.beginPath(); c.moveTo(415, 8); c.lineTo(485, 8); c.lineTo(450, 84); c.closePath(); c.fill(); // 바늘은 위쪽
      }
      function run() {
        if (busy) return; if (rm.checked && last) { names.fill(names.list().filter((x, i, a) => !(x === last && a.indexOf(x) === i))); last = null; }
        const l = items(); if (l.length < 2) return App.toast('항목을 2개 이상 넣어 주세요', true);
        // 결과를 먼저 고르고, 그 칸이 바늘에 오도록 돌린다.
        const sum = l.reduce((x, i) => x + i.w, 0); let r = App.rand(sum), k = 0; while (r >= l[k].w) r -= l[k++].w;
        const before = l.slice(0, k).reduce((x, i) => x + i.w, 0), stop = (before + l[k].w * (.1 + App.rand(800) / 1000)) / sum * Math.PI * 2, from = angle % (Math.PI * 2), to = Math.PI * 2 * 7 - stop, t0 = performance.now(), dur = App.calm() ? 1 : 4800; let tick = 0;
        busy = true; res.textContent = '…';
        (function step(t) {
          if (ctx.dead) return; const x = Math.min(1, Math.max(0, (t - t0) / dur)); angle = from + (to - from) * (1 - Math.pow(1 - x, 4)); paint(angle);
          const s = Math.floor(angle / .4); if (s !== tick) { tick = s; sound.tick(); }
          if (x < 1) return requestAnimationFrame(step); busy = false; last = l[k].raw; res.textContent = l[k].t; res.classList.remove('pop'); void res.offsetWidth; res.classList.add('pop'); sound.win(); App.confetti();
        })(t0);
      }
      ctx.primary = run; ctx.theme = () => paint(angle);
      root.append(h('div', { class: 'split' }, h('div', { class: 'stage col' }, res, cv, btn('돌리기', run, 'main huge')), h('div', {}, names.el, h('label', { class: 'check' }, rm, '나온 항목은 다음 판에서 빼기')))); paint(0);
      if (document.fonts) document.fonts.ready.then(() => !ctx.dead && !busy && paint(angle));
    }
  });

  App.tools.push({
    id: 'dice', ico: '🎲', name: '주사위', cat: 'pick', desc: '최대 6개까지. 4·8·12·20면 주사위도 됩니다.',
    mount(root, ctx) {
      const o = store.get('dice', { n: 1, f: 6 }); let v = Array(o.n).fill(1), busy = false;
      const box = h('div', { class: 'dice' }), sum = h('div', { class: 'mid', 'aria-live': 'polite' }), dots = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
      const draw = roll => { box.replaceChildren(...v.map(x => h('div', { class: 'die' + (roll ? ' roll' : ''), role: 'img', 'aria-label': x }, o.f === 6 ? Array.from({ length: 9 }, (_, i) => h('i', { class: dots[x].includes(i + 1) ? 'on' : '' })) : h('b', { class: 'num' }, x)))); sum.textContent = roll ? '…' : v.length > 1 ? '합 ' + v.reduce((a, b) => a + b, 0) : v[0]; };
      const pick = (k, l, u) => h('select', { class: 'inp auto', value: o[k], 'aria-label': u, onchange: e => { if (busy) return (e.target.value = o[k]); o[k] = +e.target.value; store.set('dice', o); v = Array(o.n).fill(1); draw(); } }, l.map(x => h('option', { value: x }, x + u)));
      async function run() { if (busy) return; busy = true; for (let i = 0; i < 9 && !App.calm(); i++) { v = v.map(() => App.rand(o.f) + 1); draw(true); sound.tick(); await new Promise(r => setTimeout(r, 70)); if (ctx.dead) return; } v = v.map(() => App.rand(o.f) + 1); draw(); sound.ding(); busy = false; }
      ctx.primary = run; root.append(h('div', { class: 'row center' }, pick('n', [1, 2, 3, 4, 5, 6], '개'), pick('f', [4, 6, 8, 12, 20], '면')), h('div', { class: 'stage col' }, box, sum), h('div', { class: 'row center' }, btn('굴리기', run, 'main huge'))); draw();
    }
  });

  App.tools.push({
    id: 'coin', ico: '🪙', name: '동전 던지기', cat: 'pick', desc: '앞뒤 횟수를 함께 셉니다. 확률 수업에도 쓰세요.',
    mount(root, ctx) {
      let a = 0, b = 0, busy = false; const c = h('button', { type: 'button', class: 'coin', onclick: () => run() }, '앞'), t = h('div', { class: 'mid' }, '동전을 눌러 던지세요'), s = h('div', { class: 'muted center-t' });
      const st = () => { const n = a + b; s.textContent = n ? `앞 ${a}번 (${Math.round(a / n * 100)}%) · 뒤 ${b}번 (${Math.round(b / n * 100)}%) · 모두 ${n}번` : ' '; };
      function run() { if (busy) return; busy = true; c.classList.add('flip'); t.textContent = '…'; sound.tone(1500, 0, .5, .1); setTimeout(() => { const f = App.rand(2) === 0; f ? a++ : b++; c.classList.remove('flip'); c.textContent = f ? '앞' : '뒤'; c.classList.toggle('back', !f); t.textContent = f ? '앞면' : '뒷면'; st(); sound.ding(); busy = false; }, App.calm() ? 50 : 800); }
      ctx.primary = run; root.append(h('div', { class: 'stage col' }, c, t, s), h('div', { class: 'row center' }, btn('던지기', run, 'main huge'), btn('100번 한꺼번에', () => { if (busy) return; for (let i = 0; i < 100; i++) App.rand(2) ? b++ : a++; st(); }), btn('기록 지우기', () => { a = b = 0; st(); }))); st();
    }
  });

  App.tools.push({
    id: 'race', ico: '🏎️', name: '뽑기 레이스', cat: 'pick', desc: '끝까지 달려 순위가 정해집니다.',
    mount(root, ctx) {
      const names = App.names('race', { n: 6, rows: 6, onchange: () => !busy && track() }), field_ = h('div', { class: 'track' }), out = h('div', { class: 'chips' }), b = btn('출발', run, 'main huge'), cars = ['🏎️', '🚗', '🚕', '🚙', '🚓', '🚜', '🛵', '🚲', '🐎', '🐢', '🐇', '🦖']; let busy = false, els = [];
      const track = () => { els = names.list().slice(0, 40).map((n, i) => { const car = h('span', { class: 'car' }, cars[i % 12]), row = h('div', { class: 'lane', style: { '--t': COLORS[i % 8] } }, h('b', {}, n), h('div', { class: 'road' }, car)); return { n, car, row, x: 0 }; }); field_.replaceChildren(...els.map(e => e.row)); field_.classList.toggle('many', els.length > 12); };
      function run() {
        if (busy) return; track(); if (!need(els, 2)) return; busy = b.disabled = true; out.replaceChildren(); const rank = []; els.forEach(e => { e.v = 0; }); let last = performance.now(), next = 0; sound.warn();
        (function step(t) {
          if (ctx.dead) return; const dt = Math.min(.05, Math.max(0, (t - last) / 1000)); last = t;
          if (t > next) { next = t + 350; els.forEach(e => { e.v = 9 + App.rand(1000) / 1000 * 16; }); }
          App.shuffle(els).forEach(e => { if (e.x >= 100) return; e.x += e.v * dt; if (e.x >= 100) { e.x = 100; rank.push(e); e.row.classList.add('done'); if (rank.length === 1) { sound.win(); App.confetti(); } out.append(h('span', { class: 'chip', style: { '--t': COLORS[els.indexOf(e) % 8] } }, rank.length + '등 ' + e.n)); } e.car.style.left = e.x + '%'; });
          if (rank.length < els.length) requestAnimationFrame(step); else busy = b.disabled = false;
        })(last);
      }
      ctx.primary = run; root.append(h('div', { class: 'split' }, h('div', {}, field_, h('div', { class: 'row center' }, b), out), names.el)); track();
    }
  });

  App.tools.push({
    id: 'bracket', ico: '🏆', name: '대진표', cat: 'pick', desc: '이긴 쪽을 누르면 다음 경기로 올라갑니다.',
    mount(root) {
      const names = App.names('bracket', { rows: 6 }), view = h('div', { class: 'bracket' }), champ = h('div', { class: 'mid' }); let R = store.get('p.bracket', null);
      const save = () => store.set('p.bracket', R);
      function make() {
        const p = App.shuffle(names.list()).slice(0, 64); if (!need(p, 2)) return; let size = 2; while (size < p.length) size *= 2;
        // 부전승은 서로 다른 경기의 한쪽 자리에만 들어간다.
        const byes = size - p.length, games = App.shuffle(Array.from({ length: size / 2 }, (_, i) => i < byes)), first = []; games.forEach(bye => first.push(p.pop(), bye ? null : p.pop()));
        R = [first]; for (let s = size / 2; s >= 1; s /= 2) R.push(Array(s).fill(null)); games.forEach((bye, i) => { if (bye) R[1][i] = first[i * 2]; }); save(); draw();
      }
      function win(r, i) {
        const n = R[r][i], other = R[r][i ^ 1]; if (!n || (!other && r > 0) || r === R.length - 1) return; const j = i >> 1, old = R[r + 1][j];
        if (old === n && (r > 0 || other)) { R[r + 1][j] = null; } else R[r + 1][j] = n;
        if (old && old !== R[r + 1][j]) for (let k = r + 2, q = j >> 1; k < R.length; k++, q >>= 1) if (R[k][q] === old) R[k][q] = null; // 결과를 바꾸면 뒤 경기도 되돌린다
        save(); draw(); if (r === R.length - 2 && R[r + 1][0]) { sound.win(); App.confetti(); }
      }
      function draw() {
        if (!R) return view.replaceChildren(h('p', { class: 'empty' }, '참가자를 넣고 대진표를 만드세요.')); const L = R.length - 1; champ.textContent = R[L][0] ? '우승 ' + R[L][0] : '';
        view.replaceChildren(...R.slice(0, L).map((round, r) => h('div', { class: 'round' }, h('small', {}, round.length === 2 ? '결승' : round.length === 4 ? '준결승' : round.length + '강'), h('div', { class: 'games' }, Array.from({ length: round.length / 2 }, (_, g) => h('div', { class: 'game' }, [0, 1].map(s => { const i = g * 2 + s, n = round[i], w = R[r + 1][g]; return h('button', { type: 'button', class: n && w === n ? 'won' : w ? 'lost' : '', disabled: !n, onclick: () => win(r, i) }, n || (r === 0 ? '부전승' : '–')); })))))));
      }
      root.append(champ, view, h('div', { class: 'split' }, names.el, h('div', {}, btn('대진표 만들기', async () => { if (!R || await App.confirm('새 대진표', '지금 대진표와 경기 결과가 사라집니다.', '새로 만들기')) make(); }, 'main')))); draw();
    }
  });
})();
