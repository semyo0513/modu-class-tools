/** 로컬 확인용: node test/dev-server.js → http://localhost:8797 (서버 API도 메모리에서 흉내 낸다) */
const http = require('http'), fs = require('fs'), path = require('path'), g = require('./gas-mock.js')();
const root = path.join(__dirname, '..'), type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
http.createServer((q, s) => {
  if (q.method === 'POST') { let b = ''; q.on('data', d => (b += d)); q.on('end', () => { s.setHeader('Content-Type', 'application/json'); s.end(g.raw(b)); }); return; }
  const p = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.statusCode = 404; return s.end(); }
  s.setHeader('Content-Type', (type[path.extname(p)] || 'text/plain') + '; charset=utf-8'); s.setHeader('Cache-Control', 'no-store'); s.end(fs.readFileSync(p));
}).listen(8797, '127.0.0.1', () => console.log('http://localhost:8797'));
