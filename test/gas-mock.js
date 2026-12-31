/** Apps Script 서비스를 흉내 내 Code.gs를 Node에서 실행한다(테스트·로컬 서버 공용). */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
module.exports = function load() {
  const sheets = {}, props = {}, cache = {};
  const strip = v => (typeof v === 'string' && v[0] === "'" ? v.slice(1) : v);
  function mk(name) {
    const d = [];
    const sh = {
      d, getLastRow: () => d.length, getMaxRows: () => 1000, setFrozenRows() {}, deleteRow: r => d.splice(r - 1, 1),
      appendRow: r => { d.push(r.map(strip)); },
      getRange(r, c, nr = 1, nc = 1) {
        return {
          setNumberFormat() { return this; },
          getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (d[r - 1 + i] || [])[c - 1 + j] ?? '')),
          setValues(v) { v.forEach((row, i) => { const t = (d[r - 1 + i] = d[r - 1 + i] || []); row.forEach((x, j) => { t[c - 1 + j] = strip(x); }); }); },
          setValue(v) { this.setValues([[v]]); }
        };
      }
    };
    return (sheets[name] = sh);
  }
  const bytes = b => Array.from(b, x => (x > 127 ? x - 256 : x)), buf = b => (typeof b === 'string' ? Buffer.from(b) : Buffer.from(b.map(x => x & 255)));
  const web = s => s.replace(/\+/g, '-').replace(/\//g, '_');
  let locked = false;
  const ctx = {
    console: { error() {} }, Math, JSON, Date,
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: n => sheets[n] || null, insertSheet: mk }), flush() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => (locked ? false : (locked = true)), releaseLock: () => { locked = false; } }) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ setMimeType: () => t }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 }, getUuid: () => crypto.randomUUID(),
      computeDigest: (a, s) => bytes(crypto.createHash('sha256').update(s).digest()),
      computeHmacSha256Signature: (s, k) => bytes(crypto.createHmac('sha256', k).update(s).digest()),
      base64Encode: b => buf(b).toString('base64'), base64EncodeWebSafe: b => web(buf(b).toString('base64')),
      base64DecodeWebSafe: s => bytes(Buffer.from(s, 'base64url')), newBlob: b => ({ getDataAsString: () => buf(b).toString('utf8') }),
      formatDate: d => new Date(d.getTime() + 9 * 36e5).toISOString().slice(0, 10)
    }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../gas/Code.gs'), 'utf8'), ctx);
  return { sheets, props, cache, mk, ctx, raw: b => ctx.doPost({ postData: { contents: b } }), call: (action, p) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ action, ...p }) } })) };
};
