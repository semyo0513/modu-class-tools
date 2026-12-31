/**
 * 모두의 수업도구 — 서버 (Google Apps Script, 시트에 바인딩)
 * 화면은 깃허브 Pages에 있고, 이 서버는 JSON API만 제공한다.
 *
 * 시트 탭(첫 요청 때 자동 생성)
 *   users_v2 : id, name, salt, hash, created_at, status(active|deleted)
 *   data_v2  : user_id, key, value(JSON), updated_ms
 *   usage_v2 : date, tool, count   ← 도구별 하루 합계만. 누가 썼는지는 남기지 않는다.
 * 이전 웹앱의 users 탭은 읽기만 한다(기존 아이디로 로그인할 수 있게).
 *
 * 스크립트 속성
 *   ADMIN_PASSCODE : 관리자 통계용 암호(직접 입력, 8자 이상). 없으면 통계 기능은 잠긴다.
 *   TOKEN_SECRET   : 로그인 토큰 서명키. 첫 실행 때 자동 생성된다.
 */
var CONFIG = {
  VERSION: '2.0.0',
  SHEETS: {
    USERS: { name: 'users_v2', headers: ['id', 'name', 'salt', 'hash', 'created_at', 'status'] },
    DATA: { name: 'data_v2', headers: ['user_id', 'key', 'value', 'updated_ms'] },
    USAGE: { name: 'usage_v2', headers: ['date', 'tool', 'count'] }
  },
  LEGACY_USERS: 'users',
  HASH_ROUNDS: 200,
  TOKEN_HOURS: 12,          // 기본 로그인 유지 시간
  TOKEN_HOURS_KEEP: 24 * 30, // '로그인 유지' 선택 시
  MAX_BODY: 400000,
  MAX_VALUE: 45000,         // 시트 한 칸 한도(50,000자)보다 작게
  MAX_KEYS: 100,
  LOGIN_FAILS: 8, LOGIN_LOCK_SEC: 600,
  SIGNUP_PER_HOUR: 60
};

/** 요청 이름 → 처리 함수. auth: 로그인 필요, admin: 관리자 암호 필요 */
var ROUTES = {
  ping: { fn: ping_ },
  signUp: { fn: signUp_ },
  login: { fn: login_ },
  load: { fn: load_, auth: true },
  save: { fn: save_, auth: true },
  removeKeys: { fn: removeKeys_, auth: true },
  changePassword: { fn: changePassword_, auth: true },
  deleteAccount: { fn: deleteAccount_, auth: true },
  usage: { fn: usage_ },
  stats: { fn: stats_, admin: true }
};

function doPost(e) {
  var req;
  try {
    var body = (e && e.postData && e.postData.contents) || '';
    if (body.length > CONFIG.MAX_BODY) return json_(fail_('TOO_LARGE', '저장할 내용이 너무 큽니다.'));
    req = JSON.parse(body);
  } catch (err) { return json_(fail_('BAD_REQUEST', '요청 형식이 올바르지 않습니다.')); }
  return json_(dispatch_(req));
}

function dispatch_(req) {
  try {
    if (!req || typeof req !== 'object' || typeof req.action !== 'string' ||
        !Object.prototype.hasOwnProperty.call(ROUTES, req.action)) return fail_('NOT_FOUND', '알 수 없는 요청입니다.');
    var route = ROUTES[req.action];
    if (route.admin) checkAdmin_(req.passcode);
    var user = route.auth ? requireUser_(req.token) : null;
    return route.fn(req, user);
  } catch (err) {
    if (err && err.appCode) return fail_(err.appCode, err.message);
    console.error(req.action + ': ' + (err && err.message)); // 요청 본문은 남기지 않는다
    return fail_('SERVER', '서버에서 처리하지 못했습니다. 잠시 후 다시 시도하세요.');
  }
}

/* ───────── 계정 ───────── */
function ping_() { return { ok: true, app: 'modu-class-tools', version: CONFIG.VERSION }; }

function signUp_(req) {
  var id = text_(req.id, 20), name = safeName_(req.name), pw = req.pw;
  if (!/^[A-Za-z0-9_]{4,20}$/.test(id)) throw err_('INVALID', '아이디는 영문·숫자·밑줄 4~20자로 정하세요.');
  if (!name) throw err_('INVALID', '이름(별명)을 입력하세요.');
  checkPassword_(pw);
  limit_('signup', CONFIG.SIGNUP_PER_HOUR, 3600);
  return withLock_(function () {
    if (findUser_(id) || findLegacy_(id)) throw err_('EXISTS', '이미 사용 중인 아이디입니다.');
    var user = createUser_(id, name, pw);
    return { ok: true, id: id, name: name, token: makeToken_(user, req.keep === true) };
  });
}

function login_(req) {
  var id = text_(req.id, 60), pw = typeof req.pw === 'string' ? req.pw.slice(0, 100) : '';
  if (!id || !pw) throw err_('INVALID', '아이디와 비밀번호를 입력하세요.');
  var cache = CacheService.getScriptCache(), key = 'fail_' + sha_(id);
  var fails = Number(cache.get(key) || 0);
  if (fails >= CONFIG.LOGIN_FAILS) throw err_('LOCKED', '여러 번 틀려 잠시 잠겼습니다. 10분 뒤 다시 시도하세요.');

  var user = findUser_(id);
  if (user) {
    if (user.status !== 'active' || !same_(user.hash, hashPw_(pw, user.salt))) user = null;
  } else {
    // 이전 웹앱에서 가입한 아이디: 처음 한 번 이전 방식으로 확인하고 새 방식으로 옮긴다.
    var old = findLegacy_(id);
    if (old && same_(old.hash, legacyHash_(pw))) {
      user = withLock_(function () { return findUser_(id) || createUser_(id, safeName_(old.name) || id, pw); });
    }
  }
  if (!user) {
    cache.put(key, String(fails + 1), CONFIG.LOGIN_LOCK_SEC);
    throw err_('AUTH', '아이디 또는 비밀번호가 맞지 않습니다.');
  }
  cache.remove(key);
  return { ok: true, id: user.id, name: user.name, token: makeToken_(user, req.keep === true) };
}

function changePassword_(req, user) {
  if (!same_(user.hash, hashPw_(String(req.pw || ''), user.salt))) throw err_('AUTH_PW', '현재 비밀번호가 맞지 않습니다.');
  checkPassword_(req.newPw);
  return withLock_(function () {
    var fresh = findUser_(user.id);
    fresh.salt = Utilities.getUuid(); fresh.hash = hashPw_(req.newPw, fresh.salt);
    sheet_(CONFIG.SHEETS.USERS).getRange(fresh.row, 3, 1, 2).setValues([[fresh.salt, fresh.hash]]);
    return { ok: true, token: makeToken_(fresh, false) }; // 다른 기기의 로그인은 풀린다
  });
}

function deleteAccount_(req, user) {
  if (!same_(user.hash, hashPw_(String(req.pw || ''), user.salt))) throw err_('AUTH_PW', '비밀번호가 맞지 않습니다.');
  return withLock_(function () {
    dropRows_(user.id, null);
    var fresh = findUser_(user.id);
    // 아이디만 남겨 다른 사람이 같은 아이디로 가입하지 못하게 한다.
    sheet_(CONFIG.SHEETS.USERS).getRange(fresh.row, 2, 1, 5).setValues([['', '', '', '', 'deleted']]);
    return { ok: true };
  });
}

/* ───────── 저장 자료 ───────── */
function load_(req, user) {
  var rows = rows_(CONFIG.SHEETS.DATA), items = {};
  rows.forEach(function (r) {
    if (String(r[0]) === user.id) items[String(r[1])] = { v: String(r[2]), t: Number(r[3]) || 0 };
  });
  return { ok: true, items: items };
}

/** items: { key: { v: JSON문자열, t: 바뀐시각(ms) } } — 키마다 더 최근 것이 남는다. */
function save_(req, user) {
  var items = req.items;
  if (!items || typeof items !== 'object' || Array.isArray(items)) throw err_('INVALID', '저장할 내용이 없습니다.');
  var keys = Object.keys(items);
  if (keys.length > CONFIG.MAX_KEYS) throw err_('INVALID', '한 번에 저장할 수 있는 항목 수를 넘었습니다.');
  var now = Date.now();
  keys.forEach(function (k) {
    var it = items[k];
    checkKey_(k);
    if (!it || typeof it.v !== 'string') throw err_('INVALID', '저장 형식이 올바르지 않습니다.');
    if (it.v.length > CONFIG.MAX_VALUE) throw err_('TOO_LARGE', '한 항목이 너무 커서 저장하지 못했습니다.');
    try { JSON.parse(it.v); } catch (e) { throw err_('INVALID', '저장 형식이 올바르지 않습니다.'); }
  });
  return withLock_(function () {
    var sh = sheet_(CONFIG.SHEETS.DATA), rows = rows_(CONFIG.SHEETS.DATA), at = {}, count = 0, added = [];
    rows.forEach(function (r, i) { if (String(r[0]) === user.id) { at[String(r[1])] = i; count++; } });
    keys.forEach(function (k) {
      // 기기 시계가 미래로 틀어져 있어도 이후 저장이 막히지 않게 서버 시각으로 자른다.
      var t = Math.min(Number(items[k].t) || 0, now), v = cell_(items[k].v);
      if (Object.prototype.hasOwnProperty.call(at, k)) {
        if (t >= (Number(rows[at[k]][3]) || 0)) sh.getRange(at[k] + 2, 3, 1, 2).setValues([[v, t]]);
      } else { added.push([user.id, k, v, t]); }
    });
    if (count + added.length > CONFIG.MAX_KEYS) throw err_('INVALID', '저장할 수 있는 항목 수를 넘었습니다.');
    if (added.length) sh.getRange(rows.length + 2, 1, added.length, 4).setValues(added);
    return { ok: true, saved: keys.length };
  });
}

function removeKeys_(req, user) {
  if (!Array.isArray(req.keys) || req.keys.length > CONFIG.MAX_KEYS) throw err_('INVALID', '지울 항목이 올바르지 않습니다.');
  req.keys.forEach(checkKey_);
  return withLock_(function () { return { ok: true, removed: dropRows_(user.id, req.keys) }; });
}

function dropRows_(userId, keys) {
  var sh = sheet_(CONFIG.SHEETS.DATA), rows = rows_(CONFIG.SHEETS.DATA), n = 0;
  for (var i = rows.length - 1; i >= 0; i--) { // 아래에서 위로 지워야 행 번호가 밀리지 않는다
    if (String(rows[i][0]) === userId && (!keys || keys.indexOf(String(rows[i][1])) >= 0)) { sh.deleteRow(i + 2); n++; }
  }
  return n;
}

/* ───────── 사용 통계 (익명 합계) ───────── */
function usage_(req) {
  var counts = req.counts;
  if (!counts || typeof counts !== 'object') return { ok: true };
  var keys = Object.keys(counts).filter(function (k) { return /^[a-z_]{2,20}$/.test(k); }).slice(0, 40);
  if (!keys.length) return { ok: true };
  limit_('usage', 3000, 3600);
  return withLock_(function () {
    var sh = sheet_(CONFIG.SHEETS.USAGE), rows = rows_(CONFIG.SHEETS.USAGE), day = today_(), at = {}, added = [];
    rows.forEach(function (r, i) { if (dateText_(r[0]) === day) at[r[1]] = i; });
    keys.forEach(function (k) {
      var n = Math.max(1, Math.min(50, Math.floor(Number(counts[k])) || 1));
      if (Object.prototype.hasOwnProperty.call(at, k)) sh.getRange(at[k] + 2, 3).setValue((Number(rows[at[k]][2]) || 0) + n);
      else added.push([day, k, n]);
    });
    if (added.length) sh.getRange(rows.length + 2, 1, added.length, 3).setValues(added);
    return { ok: true };
  });
}

function stats_() {
  var from = Utilities.formatDate(new Date(Date.now() - 29 * 864e5), 'Asia/Seoul', 'yyyy-MM-dd'), tools = {}, days = {};
  rows_(CONFIG.SHEETS.USAGE).forEach(function (r) {
    var d = dateText_(r[0]), n = Number(r[2]) || 0;
    if (d < from) return;
    if (r[1] === '_visit') days[d] = (days[d] || 0) + n; else tools[r[1]] = (tools[r[1]] || 0) + n;
  });
  var users = rows_(CONFIG.SHEETS.USERS).filter(function (r) { return r[5] === 'active'; }).length;
  return { ok: true, users: users, visits: days, tools: tools };
}

function checkAdmin_(passcode) {
  var saved = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSCODE');
  if (!saved || saved.length < 8) throw err_('ADMIN_OFF', '관리자 암호가 아직 설정되지 않았습니다.');
  var cache = CacheService.getScriptCache(), fails = Number(cache.get('admin_fail') || 0);
  if (fails >= CONFIG.LOGIN_FAILS) throw err_('LOCKED', '여러 번 틀려 잠시 잠겼습니다. 10분 뒤 다시 시도하세요.');
  if (!same_(sha_(saved), sha_(String(passcode || '')))) {
    cache.put('admin_fail', String(fails + 1), CONFIG.LOGIN_LOCK_SEC);
    throw err_('AUTH_PW', '관리자 암호가 맞지 않습니다.');
  }
}

/* ───────── 토큰·암호 ───────── */
function makeToken_(user, keep) {
  var exp = Date.now() + (keep ? CONFIG.TOKEN_HOURS_KEEP : CONFIG.TOKEN_HOURS) * 36e5;
  var body = Utilities.base64EncodeWebSafe(JSON.stringify({ id: user.id, exp: exp, v: user.hash.slice(0, 10) }), Utilities.Charset.UTF_8);
  return body + '.' + sign_(body);
}
function requireUser_(token) {
  var bad = err_('AUTH', '로그인이 만료되었습니다. 다시 로그인하세요.');
  var p = String(token || '').split('.');
  if (p.length !== 2 || !same_(sign_(p[0]), p[1])) throw bad;
  var o = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(p[0])).getDataAsString());
  if (!(o.exp > Date.now())) throw bad;
  var user = findUser_(o.id);
  if (!user || user.status !== 'active' || user.hash.slice(0, 10) !== o.v) throw bad;
  return user;
}
function sign_(s) { return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s, secret_())); }
function secret_() {
  var props = PropertiesService.getScriptProperties(), s = props.getProperty('TOKEN_SECRET');
  if (s) return s;
  return withLock_(function () {
    s = props.getProperty('TOKEN_SECRET');
    if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('TOKEN_SECRET', s); }
    return s;
  });
}
function hashPw_(pw, salt) {
  var h = salt + ':' + pw;
  for (var i = 0; i < CONFIG.HASH_ROUNDS; i++) h = sha_(h + salt);
  return 'h1$' + h;
}
function sha_(s) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)); }
function same_(a, b) {
  a = String(a); b = String(b);
  var d = a.length ^ b.length;
  for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}
/** 이전 웹앱의 비밀번호 확인용. 새 비밀번호에는 쓰지 않는다. */
function legacyHash_(str) {
  var hash = 0;
  for (var i = 0; i < str.length; i++) hash = Math.imul(31, hash) + str.charCodeAt(i) | 0;
  return Math.abs(hash).toString(16) + str.length.toString(16);
}

/* ───────── 시트 ───────── */
function sheet_(def) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(def.name);
  if (!sh) {
    sh = ss.insertSheet(def.name);
    // 글자 서식으로 두어 숫자 아이디·날짜가 다른 값으로 바뀌지 않게 한다.
    sh.getRange(1, 1, sh.getMaxRows(), def.headers.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, def.headers.length).setValues([def.headers]);
    sh.setFrozenRows(1);
  }
  return sh;
}
function rows_(def) {
  var sh = sheet_(def), last = sh.getLastRow();
  return last < 2 ? [] : sh.getRange(2, 1, last - 1, def.headers.length).getValues();
}
function findUser_(id) {
  var rows = rows_(CONFIG.SHEETS.USERS);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).toLowerCase() === id.toLowerCase()) {
      return { row: i + 2, id: String(rows[i][0]), name: String(rows[i][1]), salt: String(rows[i][2]), hash: String(rows[i][3]), status: String(rows[i][5]) };
    }
  }
  return null;
}
function findLegacy_(id) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.LEGACY_USERS);
  if (!sh || sh.getLastRow() < 2) return null;
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).toLowerCase() === id.toLowerCase()) return { hash: String(rows[i][1]), name: String(rows[i][2]) };
  }
  return null;
}
function createUser_(id, name, pw) {
  var u = { id: id, name: name, salt: Utilities.getUuid(), status: 'active' };
  u.hash = hashPw_(pw, u.salt);
  sheet_(CONFIG.SHEETS.USERS).appendRow([cell_(id), cell_(name), u.salt, u.hash, new Date().toISOString(), 'active']);
  return u;
}

/* ───────── 공통 ───────── */
var lockDepth_ = 0; // 잠금 안에서 다시 잠글 때(토큰키 생성 등) 먼저 풀리지 않게 한다
function withLock_(fn) {
  if (lockDepth_ > 0) return fn();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw err_('BUSY', '지금 사용자가 많습니다. 잠시 후 다시 시도하세요.');
  lockDepth_++;
  try { return fn(); } finally { SpreadsheetApp.flush(); lockDepth_--; lock.releaseLock(); }
}
function limit_(name, max, sec) {
  var cache = CacheService.getScriptCache(), key = 'lim_' + name + '_' + Math.floor(Date.now() / 1000 / sec);
  var n = Number(cache.get(key) || 0);
  if (n >= max) throw err_('LIMIT', '요청이 많아 잠시 멈췄습니다. 나중에 다시 시도하세요.');
  cache.put(key, String(n + 1), sec);
}
function checkPassword_(pw) {
  if (typeof pw !== 'string' || pw.length < 8 || pw.length > 100) throw err_('INVALID', '비밀번호는 8자 이상으로 정하세요.');
}
function checkKey_(k) { if (typeof k !== 'string' || !/^[A-Za-z][A-Za-z0-9.\-]{0,59}$/.test(k)) throw err_('INVALID', '항목 이름이 올바르지 않습니다.'); }
function text_(v, max) { return (typeof v === 'string' ? v : '').trim().slice(0, max); }
function safeName_(v) { return text_(String(v == null ? '' : v), 20).replace(/[\u0000-\u001f<>]/g, '').replace(/^[=+\-@']+/, '').trim(); }
/** 수식으로 해석될 수 있는 글자로 시작하면 앞에 ' 를 붙인다(시트가 읽을 때는 사라진다). */
function cell_(s) { return /^[=+\-@]/.test(s) ? "'" + s : s; }
function today_() { return Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd'); }
function dateText_(v) { return v instanceof Date ? Utilities.formatDate(v, 'Asia/Seoul', 'yyyy-MM-dd') : String(v); }
function err_(code, msg) { var e = new Error(msg); e.appCode = code; return e; }
function fail_(code, msg) { return { ok: false, code: code, msg: msg }; }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
