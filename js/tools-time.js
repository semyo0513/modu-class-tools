/* 시간 도구: 타이머, 시계, 교시 시계, 디데이 / 소리·환경: 소음, 효과음, 미세먼지 */
(function () {
  'use strict';
  const { h, btn, field, store, sound } = App;

  /* ── 타이머 엔진: 화면을 옮겨도 계속 간다. 끝나는 시각 기준이라 밀리지 않는다. ── */
  const T = (App.timer = {
    mode: 'down', total: 300, left: 300, end: 0, start: 0, passed: 0, on: false, laps: [],
    now() { return T.mode === 'down' ? (T.on ? Math.max(0, (T.end - Date.now()) / 1000) : T.left) : T.passed + (T.on ? (Date.now() - T.start) / 1000 : 0); },
    set(sec) { T.on = false; T.mode = 'down'; T.total = T.left = Math.max(1, Math.min(35999, Math.round(sec))); done(); },
    go() {
      if (T.on) return; sound.vol && sound.ctx();
      if (T.mode === 'down') { if (T.left <= 0) T.left = T.total; T.end = Date.now() + T.left * 1000; } else T.start = Date.now();
      T.on = true; T.lastTick = -1; done(); wake(true);
    },
    stop() { if (!T.on) return; const n = T.now(); T.on = false; if (T.mode === 'down') T.left = n; else T.passed = n; done(); wake(false); },
    reset() { T.on = false; T.left = T.total; T.passed = 0; T.laps = []; done(); wake(false); },
    add(s) { if (T.on) T.end += s * 1000; else T.left = Math.max(0, T.left + s); T.total = Math.max(T.total + (s > 0 ? s : 0), 1); done(); }
  });
  const done = () => App.emit('timer');
  let lock = null;
  async function wake(on) { try { if (on && navigator.wakeLock) lock = await navigator.wakeLock.request('screen'); else if (lock) { lock.release(); lock = null; } } catch (e) { /* 지원하지 않는 기기 */ } }
  setInterval(() => {
    if (!T.on) return;
    if (T.mode === 'down') {
      const s = Math.ceil(T.now());
      if (s <= 5 && s > 0 && s !== T.lastTick && store.get('timer.tick', true)) { T.lastTick = s; sound.tick(); }
      if (T.now() <= 0) { T.on = false; T.left = 0; wake(false); sound.alarm(); App.confetti(); App.toast('시간이 다 되었습니다'); App.emit('timerEnd'); }
    }
    done();
  }, 200);

  App.tools.push({
    id: 'timer', ico: '⏱️', name: '타이머', cat: 'time', desc: '카운트다운과 스톱워치. 다른 도구를 열어도 계속 갑니다.',
    mount(root, ctx) {
      let face = store.get('timer.face', 'digital');
      const big = h('div', { class: 'big num' }), cv = h('canvas', { width: 640, height: 640, class: 'face' }), laps = h('ol', { class: 'laps' });
      const min = h('input', { class: 'inp n', type: 'number', min: 0, max: 599, 'aria-label': '분', value: Math.floor(T.total / 60) }), sec = h('input', { class: 'inp n', type: 'number', min: 0, max: 59, 'aria-label': '초', value: T.total % 60 });
      const apply = () => T.set((+min.value || 0) * 60 + (+sec.value || 0));
      min.onchange = sec.onchange = apply;
      const go = btn('시작', () => (T.on ? T.stop() : T.go()), 'main huge'), lap = btn('기록', () => { T.laps.push(T.now()); draw(); }, 'huge');
      const faces = seg([['digital', '숫자'], ['pie', '파이'], ['sand', '모래시계'], ['analog', '바늘']], face, v => { face = v; store.set('timer.face', v); draw(); });
      const mode = seg([['down', '타이머'], ['up', '스톱워치']], T.mode, v => { T.reset(); T.mode = v; draw(); });
      const presets = h('div', { class: 'row center' }, [1, 3, 5, 10, 15, 20].map(m => btn(m + '분', () => { min.value = m; sec.value = 0; apply(); }, 'small')));
      const setRow = h('div', { class: 'row center' }, min, '분', sec, '초', btn('+30초', () => T.add(30), 'small'), btn('+1분', () => T.add(60), 'small'));
      root.append(h('div', { class: 'row center' }, mode, faces), h('div', { class: 'stage' }, big, cv), h('div', { class: 'row center' }, go, lap, btn('처음으로', () => T.reset(), 'huge')), presets, setRow, laps);
      function draw() {
        const v = T.now(), up = T.mode === 'up', s = up ? Math.floor(v) : Math.ceil(v), pct = up ? (v % 60) / 60 : Math.min(1, v / T.total), text = s >= 3600 ? Math.floor(s / 3600) + ':' + App.mmss(s % 3600) : App.mmss(s);
        if (!T.on && ![min, sec].includes(document.activeElement)) { min.value = Math.floor(T.total / 60); sec.value = Math.round(T.total) % 60; }
        const state = up ? '' : s === 0 ? ' over' : pct < .1 ? ' danger' : pct < .3 ? ' warn' : '';
        big.className = 'big num' + state; big.textContent = text;
        cv.hidden = face === 'digital'; big.classList.toggle('side', face !== 'digital');
        if (!cv.hidden) paint(cv, face, pct, s, state);
        go.textContent = T.on ? '잠시 멈춤' : v > 0 && (up ? true : v < T.total) ? '이어서' : '시작';
        lap.hidden = !up; presets.hidden = setRow.hidden = up; faces.hidden = up; if (up) { cv.hidden = true; big.classList.remove('side'); }
        laps.replaceChildren(...T.laps.map(x => h('li', {}, App.mmss(Math.floor(x)) + '.' + Math.floor(x % 1 * 10))));
      }
      ctx.primary = () => (T.on ? T.stop() : T.go());
      ctx.off(App.on('timer', draw)); draw();
    }
  });
  function paint(cv, face, pct, sec, state) {
    const c = cv.getContext('2d'), W = 640, R = 290, m = W / 2, ink = App.css('--ink'), line = App.css('--line'), col = App.css(state.includes('danger') || state.includes('over') ? '--red' : state.includes('warn') ? '--yellow' : '--accent');
    c.clearRect(0, 0, W, W); c.lineCap = 'round';
    if (face === 'pie') {
      c.fillStyle = line; circle(c, m, m, R); c.fill(); c.fillStyle = col; c.beginPath(); c.moveTo(m, m); c.arc(m, m, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct); c.closePath(); c.fill();
    } else if (face === 'sand') { // 위 모래는 줄고 아래 모래는 쌓인다
      const tri = up => { c.beginPath(); if (up) { c.moveTo(120, 40); c.lineTo(520, 40); c.lineTo(m, m); } else { c.moveTo(m, m); c.lineTo(520, 600); c.lineTo(120, 600); } c.closePath(); };
      c.fillStyle = col; c.save(); tri(true); c.clip(); const H = 280 * Math.sqrt(pct); c.fillRect(0, m - H, W, H); c.restore();
      c.save(); tri(false); c.clip(); const B = 280 * (1 - Math.sqrt(pct)); c.fillRect(0, 600 - B, W, B); c.restore();
      if (pct > 0 && pct < 1) c.fillRect(m - 3, m, 6, 280 - B);
      c.strokeStyle = ink; c.lineWidth = 10; c.lineJoin = 'round'; tri(true); c.stroke(); tri(false); c.stroke();
    } else dial(c, W, [[Math.floor(sec / 60) / 60 + (sec % 60) / 3600, .55, 14, ink], [(sec % 60) / 60, .82, 7, col]]);
  }
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); }
  function dial(c, W, hands) {
    const m = W / 2, R = m - 20, ink = App.css('--ink'); c.lineCap = 'round';
    c.fillStyle = App.css('--card'); circle(c, m, m, R); c.fill(); c.strokeStyle = App.css('--line'); c.lineWidth = 10; c.stroke();
    for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2, b = i % 5 ? .95 : .9; c.strokeStyle = i % 5 ? App.css('--muted') : ink; c.lineWidth = i % 5 ? 3 : 7; c.beginPath(); c.moveTo(m + Math.sin(a) * R * b, m - Math.cos(a) * R * b); c.lineTo(m + Math.sin(a) * R * .97, m - Math.cos(a) * R * .97); c.stroke(); }
    c.fillStyle = ink; c.font = '700 ' + W * .07 + 'px "IBM Plex Sans KR",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const [p, len, w, col] of hands) { const a = p * Math.PI * 2; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(m, m); c.lineTo(m + Math.sin(a) * R * len, m - Math.cos(a) * R * len); c.stroke(); }
    c.fillStyle = ink; circle(c, m, m, 13); c.fill();
  }
  function seg(opts, cur, on) {
    const el = h('div', { class: 'seg', role: 'group' });
    opts.forEach(([v, l]) => el.append(h('button', { type: 'button', 'aria-pressed': String(v === cur), onclick: e => { [...el.children].forEach(b => b.setAttribute('aria-pressed', 'false')); e.currentTarget.setAttribute('aria-pressed', 'true'); on(v); } }, l)));
    return el;
  }
  App.seg = seg;

  App.tools.push({
    id: 'clock', ico: '🕐', name: '시계', cat: 'time', desc: '교실 뒤에서도 보이는 큰 시계.',
    mount(root, ctx) {
      let face = store.get('clock.face', 'digital'), h12 = store.get('clock.h12', false);
      const big = h('div', { class: 'big num' }), cv = h('canvas', { width: 640, height: 640, class: 'face' }), date = h('div', { class: 'mid' });
      root.append(h('div', { class: 'row center' }, seg([['digital', '숫자'], ['analog', '바늘']], face, v => { face = v; store.set('clock.face', v); draw(); }), seg([[false, '24시간'], [true, '오전·오후']], h12, v => { h12 = v; store.set('clock.h12', v); draw(); })), h('div', { class: 'stage' }, big, cv), date);
      function draw() {
        const d = new Date(), H = d.getHours(), M = d.getMinutes(), S = d.getSeconds();
        big.hidden = face !== 'digital'; cv.hidden = face === 'digital';
        big.textContent = (h12 ? (H < 12 ? '오전 ' : '오후 ') + (H % 12 || 12) : App.pad(H)) + ':' + App.pad(M) + ':' + App.pad(S);
        date.textContent = d.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
        if (!cv.hidden) { const c = cv.getContext('2d'); c.clearRect(0, 0, 640, 640); dial(c, 640, [[(H % 12 + M / 60) / 12, .5, 16, App.css('--ink')], [(M + S / 60) / 60, .74, 10, App.css('--accent')], [S / 60, .82, 4, App.css('--red')]]); for (let i = 1; i <= 12; i++) { const a = i / 6 * Math.PI; c.fillStyle = App.css('--ink'); c.fillText(i, 320 + Math.sin(a) * 228, 320 - Math.cos(a) * 228); } }
      }
      ctx.every(250, draw); draw();
    }
  });

  /* ── 교시 시계 ── */
  const defPeriods = () => ['09:00', '09:55', '10:50', '11:45', '13:30', '14:25', '15:20'].map((s, i) => ({ n: i + 1 + '교시', s, m: 45 }));
  const toMin = s => { const [a, b] = String(s).split(':').map(Number); return a * 60 + b; };
  App.period = () => {
    const d = new Date(), now = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60, day = d.getDay();
    if (!day || day === 6) return null;
    const list = store.get('period.list', defPeriods()).filter(p => p.s).sort((a, b) => toMin(a.s) - toMin(b.s));
    const cur = list.find(p => now >= toMin(p.s) && now < toMin(p.s) + p.m), next = list.find(p => toMin(p.s) > now);
    if (cur) return { on: true, name: cur.n, left: Math.ceil((toMin(cur.s) + cur.m - now) * 60), pct: (now - toMin(cur.s)) / cur.m };
    return next ? { on: false, name: next.n, left: Math.ceil((toMin(next.s) - now) * 60), pct: 0 } : null;
  };
  App.tools.push({
    id: 'period', ico: '🔔', name: '교시 시계', cat: 'time', desc: '지금 몇 교시이고 몇 분 남았는지 보여 줍니다.',
    mount(root, ctx) {
      let list = store.get('period.list', defPeriods()), bell = store.get('period.bell', false), last = null;
      const name = h('div', { class: 'mid' }), big = h('div', { class: 'big num' }), bar = h('i'), rows = h('div', { class: 'table' });
      const save = () => { store.set('period.list', list); draw(); };
      function edit() {
        rows.replaceChildren(...list.map((p, i) => h('div', { class: 'row' }, h('input', { class: 'inp', value: p.n, maxlength: 12, 'aria-label': '이름', onchange: e => { p.n = e.target.value; save(); } }), h('input', { class: 'inp', type: 'time', value: p.s, 'aria-label': '시작', onchange: e => { p.s = e.target.value; save(); } }), h('input', { class: 'inp n', type: 'number', min: 1, max: 200, value: p.m, 'aria-label': '길이(분)', onchange: e => { p.m = Math.max(1, +e.target.value || 45); save(); } }), '분', btn('삭제', () => { list.splice(i, 1); save(); edit(); }, 'small quiet'))),
          h('div', { class: 'row' }, btn('교시 추가', () => { list.push({ n: list.length + 1 + '교시', s: '16:15', m: 45 }); save(); edit(); }, 'small'), h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: bell, onchange: e => { bell = e.target.checked; store.set('period.bell', bell); if (bell) sound.chime(); } }), '이 화면을 켜 둔 동안 종 울리기')));
      }
      function draw() {
        const p = App.period(), key = p ? p.name + p.on : 'none';
        if (last !== null && key !== last && bell) sound.chime(); last = key;
        name.textContent = p ? (p.on ? p.name + ' 진행 중' : p.name + ' 시작까지') : '오늘 남은 수업이 없습니다';
        big.textContent = p ? App.mmss(p.left) : '--:--'; bar.style.width = (p ? p.pct * 100 : 0) + '%';
      }
      root.append(h('div', { class: 'stage col' }, name, big, h('div', { class: 'meter' }, bar)), h('details', {}, h('summary', {}, '시간표 고치기'), rows)); edit(); ctx.every(500, draw); draw();
    }
  });

  App.ddays = () => { const today = new Date(App.day() + 'T00:00:00'); return store.get('dday', []).map(d => ({ ...d, left: Math.round((new Date(d.date + 'T00:00:00') - today) / 864e5) })).sort((a, b) => (a.left < 0) - (b.left < 0) || Math.abs(a.left) - Math.abs(b.left)); };
  App.tools.push({
    id: 'dday', ico: '📅', name: '디데이', cat: 'time', desc: '시험·행사까지 남은 날. 가장 가까운 날은 첫 화면에도 나옵니다.',
    mount(root) {
      const name = h('input', { class: 'inp', placeholder: '예: 현장체험학습', maxlength: 30, 'aria-label': '이름' }), date = h('input', { class: 'inp', type: 'date', 'aria-label': '날짜' }), list = h('div', { class: 'cards' });
      const add = () => { if (!name.value.trim() || !date.value) return App.toast('이름과 날짜를 모두 넣어 주세요', true); store.set('dday', [...store.get('dday', []), { id: Date.now(), name: name.value.trim(), date: date.value }]); name.value = ''; draw(); };
      function draw() {
        const l = App.ddays();
        list.replaceChildren(...(l.length ? l.map(d => h('div', { class: 'card' + (d.left < 0 ? ' dim' : '') }, h('div', { class: 'huge-t num' }, d.left === 0 ? '오늘' : d.left > 0 ? 'D-' + d.left : 'D+' + -d.left), h('b', {}, d.name), h('span', { class: 'muted' }, d.date), btn('삭제', () => { store.set('dday', store.get('dday', []).filter(x => x.id !== d.id)); draw(); }, 'small quiet'))) : [h('p', { class: 'empty' }, '아직 등록한 날이 없습니다. 위에서 추가하세요.')]));
      }
      root.append(h('form', { class: 'row', onsubmit: e => { e.preventDefault(); add(); } }, name, date, h('button', { class: 'btn main' }, '추가')), list); draw();
    }
  });

  /* ── 소음 측정 ── */
  App.tools.push({
    id: 'noise', ico: '🔊', name: '소음 측정기', cat: 'sound', desc: '마이크 소리 크기를 신호등으로. 소리는 녹음하거나 보내지 않습니다.',
    mount(root, ctx) {
      let stream, raf, level = 0, overSince = 0, over = 0, quiet = 0, lastT = 0, o = store.get('noise', { sens: 0, y: 40, r: 65, beep: false });
      const bulbs = ['g', 'y', 'r'].map(c => h('i', { class: 'bulb ' + c })), big = h('div', { class: 'big num' }, '--'), msg = h('div', { class: 'mid' }, '측정을 시작하세요'), bar = h('i'), info = h('div', { class: 'muted center-t' });
      const range = (k, label, min, max) => { const out = h('output', {}, o[k]); return field(label, h('span', { class: 'row' }, h('input', { type: 'range', min, max, value: o[k], oninput: e => { o[k] = +e.target.value; out.textContent = o[k]; store.set('noise', o); } }), out)); };
      const go = btn('측정 시작', () => (stream ? stop() : start()), 'main huge');
      async function start() {
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
        catch (e) { return App.toast('마이크를 쓸 수 없습니다. 브라우저의 마이크 권한을 확인하세요', true); }
        if (ctx.dead) return stop();
        const c = sound.ctx(), an = c.createAnalyser(), src = c.createMediaStreamSource(stream), buf = new Float32Array(2048); an.fftSize = 2048; src.connect(an);
        go.textContent = '측정 끝내기'; over = quiet = 0; lastT = performance.now();
        (function loop(t) {
          raf = requestAnimationFrame(loop); an.getFloatTimeDomainData(buf);
          let s = 0; for (const x of buf) s += x * x;
          const db = 20 * Math.log10(Math.sqrt(s / buf.length) || 1e-6), v = Math.max(0, Math.min(100, (db + 65) / 55 * 100 + o.sens));
          level += (v - level) * (v > level ? .25 : .06);
          const z = level >= o.r ? 2 : level >= o.y ? 1 : 0, now = performance.now(), dt = (now - lastT) / 1000; lastT = now;
          quiet = z === 2 ? 0 : quiet + dt;
          if (z === 2) { if (!overSince) overSince = now; if (overSince > 0 && now - overSince > 1500) { over++; overSince = -1; if (o.beep) sound.warn(); } } else if (level < o.r - 5) overSince = 0;
          bulbs.forEach((b, i) => b.classList.toggle('on', i === z)); big.textContent = Math.round(level); bar.style.width = level + '%';
          big.className = 'big num ' + ['', 'warn', 'danger'][z]; msg.textContent = ['조용해요', '조금 소란해요', '너무 시끄러워요'][z];
          info.textContent = '넘친 횟수 ' + over + '번 · 조용히 이어 온 시간 ' + App.mmss(Math.floor(quiet));
        })();
      }
      function stop() { cancelAnimationFrame(raf); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; go.textContent = '측정 시작'; msg.textContent = '측정을 시작하세요'; }
      root.append(h('div', { class: 'stage col' }, h('div', { class: 'lights' }, bulbs), big, msg, h('div', { class: 'meter' }, bar), info), h('div', { class: 'row center' }, go),
        h('details', {}, h('summary', {}, '기준 조절'), range('sens', '마이크 감도', -40, 40), range('y', '노란불 기준', 5, 90), range('r', '빨간불 기준', 10, 98), h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: o.beep, onchange: e => { o.beep = e.target.checked; store.set('noise', o); } }), '빨간불이 이어지면 경고음'), h('p', { class: 'muted' }, '숫자는 0~100으로 나타낸 상대값입니다. 실제 데시벨(dB)과는 다릅니다.')));
      ctx.off(stop);
    }
  });

  App.tools.push({
    id: 'soundfx', ico: '🎵', name: '효과음', cat: 'sound', desc: '버튼이나 숫자키 1~9로 바로 재생합니다.',
    mount(root, ctx) {
      const s = [['👏', '박수', sound.clap], ['🎺', '팡파르', sound.win], ['🥁', '두구두구', sound.drum], ['⭕', '정답', sound.ding], ['❌', '오답', sound.wrong], ['🔔', '수업종', sound.chime], ['⏰', '알람', sound.alarm], ['⚠️', '경고', sound.warn], ['🔈', '딸깍', sound.tick]];
      root.append(h('div', { class: 'pads' }, s.map(([i, n, f], k) => h('button', { type: 'button', class: 'pad', onclick: () => { if (!sound.vol) App.toast('소리가 꺼져 있습니다. 설정에서 켜세요', true); f(); } }, h('span', {}, i), h('b', {}, n), h('small', {}, k + 1)))));
      ctx.key = e => { const x = s[+e.key - 1]; if (x) x[2](); };
    }
  });

  /* ── 미세먼지: Open-Meteo 대기질(CAMS 모델) ── */
  const CITY = { 서울: [37.57, 126.98], 부산: [35.18, 129.08], 대구: [35.87, 128.6], 인천: [37.46, 126.71], 광주: [35.16, 126.85], 대전: [36.35, 127.38], 울산: [35.54, 129.31], 세종: [36.48, 127.29], 수원: [37.26, 127.03], 성남: [37.42, 127.13], 고양: [37.66, 126.83], 용인: [37.24, 127.18], 의정부: [37.74, 127.03], 춘천: [37.88, 127.73], 원주: [37.34, 127.92], 강릉: [37.75, 128.88], 청주: [36.64, 127.49], 충주: [36.99, 127.93], 천안: [36.82, 127.11], 홍성: [36.6, 126.66], 전주: [35.82, 127.15], 군산: [35.97, 126.74], 익산: [35.95, 126.96], 목포: [34.81, 126.39], 여수: [34.76, 127.66], 순천: [34.95, 127.49], 포항: [36.02, 129.34], 경주: [35.86, 129.22], 구미: [36.12, 128.34], 안동: [36.57, 128.73], 창원: [35.23, 128.68], 진주: [35.18, 128.11], 김해: [35.23, 128.89], 양산: [35.34, 129.04], 거제: [34.88, 128.62], 통영: [34.85, 128.43], 사천: [35.0, 128.06], 밀양: [35.5, 128.75], 거창: [35.69, 127.91], 합천: [35.57, 128.17], 하동: [35.07, 127.75], 제주: [33.5, 126.53], 서귀포: [33.25, 126.56] };
  App.tools.push({
    id: 'dust', ico: '🌫️', name: '미세먼지', cat: 'sound', desc: '지역별 미세먼지·초미세먼지 예측값.',
    mount(root, ctx) {
      let mine = store.get('dust', ['창원', '진주', '서울']).filter(c => CITY[c]);
      const grid = h('div', { class: 'cards' }), when = h('p', { class: 'muted' }), sel = h('select', { class: 'inp', 'aria-label': '지역' }, Object.keys(CITY).map(c => h('option', {}, c)));
      const grade = (v, a) => (v <= a[0] ? ['좋음', '--blue'] : v <= a[1] ? ['보통', '--green'] : v <= a[2] ? ['나쁨', '--yellow'] : ['매우 나쁨', '--red']);
      async function load() {
        if (!mine.length) { when.textContent = ''; return grid.replaceChildren(h('p', { class: 'empty' }, '지역을 추가하세요.')); }
        grid.replaceChildren(h('p', { class: 'empty' }, '불러오는 중…'));
        const asked = mine.join();
        try {
          const r = await fetch('https://air-quality-api.open-meteo.com/v1/air-quality?latitude=' + mine.map(c => CITY[c][0]) + '&longitude=' + mine.map(c => CITY[c][1]) + '&current=pm10,pm2_5&timezone=Asia%2FSeoul');
          if (!r.ok) throw 0; const d = [].concat(await r.json()); if (ctx.dead || asked !== mine.join()) return;
          grid.replaceChildren(...mine.map((c, i) => {
            const row = (l, v, a) => { const g = v == null ? ['자료 없음', '--muted'] : grade(Math.round(v), a); return h('div', { class: 'row between' }, h('span', {}, l + ' ' + (v == null ? '-' : Math.round(v))), h('span', { class: 'tag', style: { '--t': `var(${g[1]})` } }, g[0])); };
            return h('div', { class: 'card' }, h('div', { class: 'huge-t' }, c), row('미세먼지', d[i].current.pm10, [30, 80, 150]), row('초미세먼지', d[i].current.pm2_5, [15, 35, 75]), btn('빼기', () => { mine = mine.filter(x => x !== c); store.set('dust', mine); load(); }, 'small quiet'));
          }));
          when.textContent = d[0].current.time.replace('T', ' ') + ' 기준 · 단위 μg/m³ · 자료: Open-Meteo(CAMS 예측 모델). 측정소 값과 다를 수 있으니 야외수업 결정은 에어코리아에서 확인하세요.';
        } catch (e) { grid.replaceChildren(h('p', { class: 'empty' }, '자료를 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요.'), btn('다시 시도', load)); }
      }
      root.append(h('div', { class: 'row' }, sel, btn('지역 추가', () => { if (!mine.includes(sel.value)) { mine.push(sel.value); store.set('dust', mine); load(); } }, 'main'), btn('새로고침', load)), grid, when); load();
    }
  });
})();
