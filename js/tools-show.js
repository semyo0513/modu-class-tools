/* 보여주기 도구: 활동 안내, 판서, 영상, QR, 주소 줄이기, 국민의례 */
(function () {
  'use strict';
  const { h, btn, field, store, sound, seg } = App;

  App.tools.push({
    id: 'activity', ico: '🚥', name: '활동 안내', cat: 'show', desc: '지금 할 일과 목소리 크기를 크게 띄우고 타이머까지 한 번에.',
    mount(root) {
      const A = [['👂', '듣기', '선생님을 봐 주세요', '--blue'], ['✏️', '혼자 하기', '말하지 않고 혼자 해요', '--red'], ['🧑‍🤝‍🧑', '짝 활동', '짝에게만 들리는 목소리', '--yellow'], ['👥', '모둠 활동', '우리 모둠에만 들리는 목소리', '--green'], ['🙋', '발표', '발표하는 친구를 봐요', '--blue'], ['🧹', '정리', '자리를 정리해요', '--accent']]; let cur = store.get('activity', 0);
      const ico = h('div', { class: 'act-ico' }), t = h('div', { class: 'big name' }), s = h('input', { class: 'qline', maxlength: 60, 'aria-label': '안내 문구', onchange: () => store.set('activity.msg.' + cur, s.value) }), st = h('div', { class: 'stage col act' });
      const draw = () => { const a = A[cur] || A[0]; ico.textContent = a[0]; t.textContent = a[1]; s.value = store.get('activity.msg.' + cur, a[2]); st.style.setProperty('--t', `var(${a[3]})`); };
      st.append(ico, t, s); root.append(h('div', { class: 'row center' }, seg(A.map((a, i) => [i, a[1]]), cur, v => { cur = v; store.set('activity', v); draw(); sound.ding(); })), st, h('div', { class: 'row center' }, '함께 타이머 시작', [1, 3, 5, 10].map(m => btn(m + '분', () => { App.timer.set(m * 60); App.timer.go(); }, 'small')))); draw();
    }
  });

  App.tools.push({
    id: 'chalkboard', ico: '🖊️', name: '판서', cat: 'show', desc: '손·펜·마우스로 쓰고 그림 파일로 저장합니다.',
    mount(root, ctx) {
      const W = 1600, H = 900, bg = h('canvas', { width: W, height: H }), cv = h('canvas', { width: W, height: H }), b = bg.getContext('2d'), c = cv.getContext('2d'); let mode = 'pen', col = '#ffffff', size = 6, back = store.get('board.bg', 'green'), hist = [], redo = [], cur = null;
      const BG = { green: ['칠판', '#24493b'], white: ['화이트보드', '#ffffff'], grid: ['모눈', '#ffffff'], music: ['오선', '#ffffff'], wongo: ['원고지', '#fffdf6'] }, dark = () => back === 'green';
      function paper() { b.fillStyle = BG[back][1]; b.fillRect(0, 0, W, H); b.strokeStyle = back === 'wongo' ? '#d98b7b' : '#b9c6cf'; b.lineWidth = 2; const l = (x, y, X, Y) => { b.beginPath(); b.moveTo(x, y); b.lineTo(X, Y); b.stroke(); }; if (back === 'grid') { for (let x = 0; x <= W; x += 50) l(x, 0, x, H); for (let y = 0; y <= H; y += 50) l(0, y, W, y); } if (back === 'music') for (let s = 90; s < H - 100; s += 200) for (let i = 0; i < 5; i++) l(40, s + i * 24, W - 40, s + i * 24); if (back === 'wongo') for (let r = 0; r < 9; r++) for (let q = 0; q < 20; q++) b.strokeRect(40 + q * 76, 20 + r * 98, 76, 76); }
      const snap = () => { hist.push(c.getImageData(0, 0, W, H)); if (hist.length > 15) hist.shift(); redo = []; }, pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
      const text = h('input', { class: 'inp', placeholder: '쓸 글자를 넣고 판을 누르세요', hidden: true, maxlength: 60, 'aria-label': '글자' });
      cv.onpointerdown = e => {
        if (cur) return; const p = pos(e);
        if (mode === 'text') { if (!text.value) return App.toast('위 칸에 글자를 먼저 넣어 주세요', true); snap(); c.globalCompositeOperation = 'source-over'; c.fillStyle = col; c.font = `700 ${28 + size * 6}px "IBM Plex Sans KR",sans-serif`; c.textBaseline = 'middle'; c.fillText(text.value, ...p); return; }
        snap(); cv.setPointerCapture(e.pointerId); cur = { id: e.pointerId, p }; c.globalCompositeOperation = mode === 'erase' ? 'destination-out' : 'source-over'; c.lineCap = c.lineJoin = 'round'; c.lineWidth = mode === 'erase' ? size * 7 : size; c.strokeStyle = col; c.beginPath(); c.moveTo(...p); c.lineTo(p[0] + .1, p[1]); c.stroke();
      };
      cv.onpointermove = e => { if (!cur || e.pointerId !== cur.id) return; for (const v of e.getCoalescedEvents ? e.getCoalescedEvents() : [e]) { const p = pos(v); c.beginPath(); c.moveTo(...cur.p); c.lineTo(...p); c.stroke(); cur.p = p; } }; cv.onpointerup = cv.onpointercancel = e => { if (cur && e.pointerId === cur.id) cur = null; };
      const step = (a, z) => { if (!a.length) return; z.push(c.getImageData(0, 0, W, H)); c.putImageData(a.pop(), 0, 0); }, pal = h('div', { class: 'row' });
      const colors = () => { const l = [dark() ? '#ffffff' : '#1b2420', '#ffd84d', '#ff8a70', '#5fb7e8', '#62c47f', '#c58be8']; if (col === '#ffffff' || col === '#1b2420') col = l[0]; pal.replaceChildren(...l.map(x => h('button', { type: 'button', class: 'sw', 'aria-label': '색 ' + x, 'aria-pressed': String(x === col), style: { background: x }, onclick: () => { col = x; colors(); } }))); };
      root.append(h('div', { class: 'row' }, seg([['pen', '펜'], ['erase', '지우개'], ['text', '글자']], mode, v => { mode = v; text.hidden = v !== 'text'; if (v === 'text') text.focus(); }), pal, h('input', { type: 'range', min: 2, max: 30, value: size, 'aria-label': '굵기', oninput: e => (size = +e.target.value) }), h('select', { class: 'inp auto', value: back, 'aria-label': '바탕', onchange: e => { back = e.target.value; store.set('board.bg', back); paper(); colors(); } }, Object.entries(BG).map(([k, v]) => h('option', { value: k }, v[0]))), btn('되돌리기', () => step(hist, redo), 'small'), btn('다시', () => step(redo, hist), 'small'), btn('전체 지우기', () => { snap(); c.clearRect(0, 0, W, H); }, 'small'), btn('그림 저장', () => { const o = h('canvas', { width: W, height: H }), x = o.getContext('2d'); x.drawImage(bg, 0, 0); x.drawImage(cv, 0, 0); o.toBlob(z => App.download('판서_' + App.day() + '.png', z)); }, 'small')), text, h('div', { class: 'boardwrap' }, bg, cv)); paper(); colors();
    }
  });

  const yt = u => { const m = String(u).match(/(?:v=|youtu\.be\/|\/shorts\/|\/live\/|\/embed\/)([\w-]{11})/); if (!m) return null; const t = String(u).match(/[?&#](?:t|start)=(?:(\d+)m)?(\d+)/); return { id: m[1], t: t ? (+t[1] || 0) * 60 + +t[2] : 0 }; };
  const frame = (v, auto) => h('iframe', { src: `https://www.youtube-nocookie.com/embed/${v.id}?rel=0&start=${v.t}${auto ? '&autoplay=1' : ''}`, allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture', allowfullscreen: true, title: '유튜브 영상', referrerpolicy: 'strict-origin-when-cross-origin' });
  App.tools.push({
    id: 'video', ico: '▶️', name: '영상 재생', cat: 'show', desc: '유튜브를 추천 영상 없이 넓게 봅니다.',
    mount(root) {
      const u = h('input', { class: 'inp', placeholder: '유튜브 주소를 붙여 넣으세요', 'aria-label': '유튜브 주소' }), w = h('div', { class: 'video' }, h('p', { class: 'empty' }, '주소를 넣으면 여기에서 재생됩니다.')), recent = h('div', { class: 'row' });
      const play = s => { const v = yt(s); if (!v) return App.toast('유튜브 주소가 아닙니다', true); w.replaceChildren(frame(v, true)); store.set('video.recent', [s, ...store.get('video.recent', []).filter(x => x !== s)].slice(0, 5)); draw(); }, draw = () => { const l = store.get('video.recent', []); recent.replaceChildren(...(l.length ? ['최근', ...l.map(s => btn(s.replace(/^https?:\/\/(www\.)?/, '').slice(0, 28), () => { u.value = s; play(s); }, 'small quiet'))] : [])); };
      root.append(h('form', { class: 'row', onsubmit: e => { e.preventDefault(); play(u.value.trim()); } }, u, h('button', { class: 'btn main' }, '재생')), w, recent); draw();
    }
  });

  App.qr = (text, px = 640) => { qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8']; const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(), s = Math.max(3, Math.floor(px / (n + 8))), cv = h('canvas', { width: s * (n + 8), height: s * (n + 8), class: 'qr', role: 'img', 'aria-label': 'QR 코드' }), c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.fillStyle = '#000'; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) c.fillRect((x + 4) * s, (y + 4) * s, s, s); return cv; };
  App.tools.push({
    id: 'qr', ico: '📱', name: 'QR 코드', cat: 'show', desc: '주소나 글을 QR로. 입력한 내용은 밖으로 나가지 않습니다.',
    mount(root) {
      const t = h('textarea', { class: 'inp', rows: 2, placeholder: 'https:// 또는 글자', 'aria-label': 'QR에 담을 내용', oninput: () => draw() }), out = h('div', { class: 'stage' }); t.value = App.qrText || ''; App.qrText = ''; let cv = null;
      function draw() { cv = null; const v = t.value.trim(); if (!v) return out.replaceChildren(h('p', { class: 'empty' }, '내용을 넣으면 바로 QR이 만들어집니다.')); try { out.replaceChildren((cv = App.qr(v))); } catch (e) { out.replaceChildren(h('p', { class: 'empty' }, '내용이 너무 길어 QR로 만들 수 없습니다.')); } }
      root.append(t, out, h('div', { class: 'row center' }, btn('그림 저장', () => (cv ? cv.toBlob(b => App.download('qr.png', b)) : App.toast('먼저 내용을 넣어 주세요', true)), 'main'))); draw();
    }
  });

  async function shorten(url) { // 브라우저에서 바로 요청한다(서버를 거치지 않음)
    let r;
    try { r = await (await fetch('https://is.gd/create.php?format=json&url=' + encodeURIComponent(url), { signal: AbortSignal.timeout(15000) })).json(); } catch (e) { throw new Error('주소를 줄이지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요.'); }
    if (!/^https:\/\/is\.gd\/\w+$/.test(r.shorturl || '')) throw new Error('이 주소는 줄일 수 없습니다. 주소를 확인하거나 잠시 후 다시 시도하세요.');
    return { short: r.shorturl };
  }
  App.tools.push({
    id: 'shorturl', ico: '🔗', name: '주소 줄이기', cat: 'show', desc: '긴 주소를 짧게 줄이고 바로 QR로 띄웁니다. is.gd를 씁니다.',
    mount(root) {
      const u = h('input', { class: 'inp', placeholder: 'https://', 'aria-label': '긴 주소' }), out = h('div', { class: 'stage col' }), b = h('button', { class: 'btn main' }, '줄이기');
      root.append(h('form', { class: 'row', onsubmit: e => { e.preventDefault(); let v = u.value.trim(); if (!v) return App.toast('주소를 넣어 주세요', true); if (!/^https?:\/\//i.test(v)) v = 'https://' + v; try { v = new URL(v).href; } catch (x) { return App.toast('주소 형식이 올바르지 않습니다', true); } App.busy(b, async () => { out.replaceChildren(h('p', { class: 'empty' }, '줄이는 중…')); try { const r = await shorten(v); out.replaceChildren(h('div', { class: 'short' }, r.short), App.qr(r.short, 360), btn('주소 복사', () => App.copy(r.short), 'main')); } catch (x) { out.replaceChildren(); throw x; } }); } }, u, b), out, h('p', { class: 'muted' }, '줄인 주소는 누구나 열 수 있습니다. 비공개 문서 주소는 넣지 마세요.'));
    }
  });

  /* 태극기: 대한민국국기법 비율(3:2)에 맞춘 도형 */
  const flag = () => { const d = document.createElement('div'); d.className = 'flag'; d.innerHTML = '<svg viewBox="-36 -24 72 48" role="img" aria-label="태극기"><path fill="#fff" d="M-36-24h72v48h-72z"/><g transform="rotate(-56.3099325)"><g id="tgA"><path id="tgB" stroke="#000" stroke-width="2" d="M-6-26H6M-6-23H6M-6-20H6"/><use href="#tgB" y="46"/></g><path stroke="#fff" d="M0 17v10"/><circle fill="#cd2e3a" r="12"/><path fill="#0047a0" d="M0-12A6 6 0 0 0 0 0a6 6 0 0 1 0 12A12 12 0 0 1 0-12z"/></g><g transform="rotate(-123.6900675)"><use href="#tgA"/><path stroke="#fff" d="M0-24.5v3M0 18.5v3M0 24.5v3"/></g></svg>'; return d; };
  App.flag = flag;
  App.tools.push({
    id: 'national', ico: '🎖️', name: '국민의례', cat: 'show', desc: '진행 멘트와 태극기를 순서대로 보여 줍니다.',
    mount(root, ctx) {
      const S = [['국기에 대한 경례', '모두 자리에서 일어나 국기를 향해 주시기 바랍니다. 국기에 대하여 경례!', '나는 자랑스러운 태극기 앞에 자유롭고 정의로운 대한민국의 무궁한 영광을 위하여 충성을 다할 것을 굳게 다짐합니다.'], ['애국가 제창', '이어서 애국가를 제창하겠습니다.', ''], ['순국선열과 호국영령에 대한 묵념', '순국선열과 호국영령에 대한 묵념을 올리겠습니다. 일동 묵념!', '']]; let i = 0, end = 0;
      const t = h('div', { class: 'mid' }), a = h('p', { class: 'say' }), p = h('p', { class: 'pledge' }), x = h('div'), nav = h('div', { class: 'row center' });
      function draw() {
        const s = S[i]; end = 0; t.textContent = i + 1 + '. ' + s[0]; a.textContent = s[1]; p.textContent = s[2]; x.replaceChildren(); nav.replaceChildren(btn('이전', () => { i--; draw(); }, 'huge', { disabled: i === 0 }), btn('다음', () => { i++; draw(); }, 'main huge', { disabled: i === 2 }));
        if (i === 1) { const u = h('input', { class: 'inp', placeholder: '학교에서 쓰는 애국가 영상의 유튜브 주소 (한 번만 넣으면 기억합니다)', 'aria-label': '애국가 영상 주소', value: store.get('anthem', '') }), w = h('div', { class: 'video', hidden: true }); x.append(h('div', { class: 'row' }, u, btn('재생', () => { const v = yt(u.value); if (!v) return App.toast('유튜브 주소를 넣어 주세요', true); store.set('anthem', u.value.trim()); w.hidden = false; w.replaceChildren(frame(v, true)); }, 'main')), w); }
        if (i === 2) { const n = h('div', { class: 'big num' }); x.append(h('div', { class: 'row center' }, btn('묵념 30초', () => { end = Date.now() + 30000; sound.tone(440, 0, 1.2); }, 'main')), n); x.tick = () => { if (!end) return; const l = Math.ceil((end - Date.now()) / 1000); if (l <= 0) { end = 0; n.textContent = ''; a.textContent = '바로! 이상으로 국민의례를 마치겠습니다.'; sound.tone(440, 0, 1.2); } else n.textContent = l; }; } else x.tick = null;
      }
      ctx.every(250, () => x.tick && x.tick()); root.append(h('div', { class: 'stage col' }, flag(), t, a, p), x, nav); draw();
    }
  });
})();
