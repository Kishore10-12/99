// N9NETY Takeaway ordering server. No npm install needed (Node 18+).
const http = require('http'), fs = require('fs'), path = require('path');
const PORT = process.env.PORT || 3000, PIN = process.env.PIN || '1234';
const DATA = process.env.DATA_DIR || __dirname;
const DB = path.join(DATA, 'data.json'), UP = path.join(DATA, 'uploads'), PUB = path.join(__dirname, 'public');
fs.mkdirSync(UP, { recursive: true });

const seed = () => {
  let n = 0; const L = [];
  const a = (cat, name, pr, x = {}) => { const { vn, ...r } = x;
    L.push({ id: 'i' + ++n, cat, name, avail: true, photo: '', variants: pr.map((p, k) => ({ n: (vn || [''])[k], p })), ...r }); };
  const fl = (c) => ({ opt: { label: 'Flavour', choices: c } });
  a('Fries', 'Salted / Peri Peri Fries', [99], fl(['Salted', 'Peri Peri']));
  a('Fries', 'Cheese Blast Fries', [119]);
  a('Fries', 'Paneer Loaded Fries', [139]);
  a('Fries', 'Chicken Loaded Fries', [149]);
  a('Fries', 'Hot Fire / Korean Loaded Fries', [169], fl(['Hot Fire', 'Korean']));
  a('Burger', 'Veg Burger', [99]); a('Burger', 'Paneer Burger', [119]); a('Burger', 'Chicken Burger', [149]);
  a('Burger', 'Special Burger', [159], { opt: { label: 'Sauce', choices: ['N (Nation)', 'K (Korean)', 'B (Buffalo)'] } });
  a('Sandwich', 'Veg Corn Sandwich', [99]); a('Sandwich', 'Paneer Sandwich', [119]);
  a('Sandwich', 'Chicken Hot Dog', [129]); a('Sandwich', 'Chicken Sandwich', [149]);
  a('Wrap', 'Veg Corn Wrap', [99]); a('Wrap', 'Paneer Wrap', [119]);
  a('Wrap', 'Chicken Sausage Wrap', [129]); a('Wrap', 'Chicken Wrap', [149]);
  const mo = { vn: ['Momos', 'Platter'] };
  a('Momos', 'Veg Momos', [99, 149], mo); a('Momos', 'Paneer Momos', [119, 159], mo); a('Momos', 'Chicken Momos', [129, 169], mo);
  a('Crispy Chicken', 'Popcorn Chicken', [99]); a('Crispy Chicken', 'Chicken Fingers (4 pcs)', [129]);
  a('Crispy Chicken', 'Saucy Pops', [149]); a('Crispy Chicken', 'Wings', [149]); a('Crispy Chicken', 'Lollipop', [149]);
  const wf = { vn: ['Belgium', 'Red Velvet'] };
  a('Waffles', 'Classic Waffle', [99, 119], wf);
  a('Waffles', 'Nutella / Biscoff Waffle', [129, 139], { ...wf, ...fl(['Nutella', 'Biscoff']) });
  a('Waffles', 'Triple Chocolate Waffle', [129, 139], wf);
  const bo = { addon: { n: 'Add boba', p: 20 } };
  [['Milo', 99], ['Strawberry', 99], ['Oreo', 119], ['KitKat', 129], ['Biscoff', 149], ['Hazelnut Coffee', 149], ['Ferrero Rocher', 159]]
    .forEach(([s, p]) => a('Shakes', s + ' Shake', [p], bo));
  a('Mojito', 'Lemon Mojito', [99]); a('Mojito', 'Strawberry Mojito', [119]);
  a('Mojito', 'Blueberry Mojito', [119]); a('Mojito', 'Green Apple Mojito', [119]);
  return L;
};

let db = fs.existsSync(DB) ? JSON.parse(fs.readFileSync(DB)) : { menu: seed(), orders: [], seq: 100, day: '' };
const save = () => fs.writeFileSync(DB, JSON.stringify(db));
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const clients = new Set();
const push = (ev, d = {}) => clients.forEach(r => r.write(`event: ${ev}\ndata: ${JSON.stringify(d)}\n\n`));
const send = (res, c, o) => { res.writeHead(c, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const hits = {};

http.createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname, m = req.method;
  const body = () => new Promise(ok => { let d = '';
    req.on('data', c => { d += c; if (d.length > 8e6) req.destroy(); });
    req.on('end', () => { try { ok(d ? JSON.parse(d) : {}); } catch { ok({}); } }); });
  try {
    if (p === '/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
      res.write(':ok\n\n'); clients.add(res); req.on('close', () => clients.delete(res)); return;
    }
    if (p.startsWith('/api/')) {
      const pin = req.headers['x-pin'], isA = pin === PIN, isK = isA, r = p.slice(5).split('/');
      const bad = (c, e) => send(res, c, { error: e });
      if (r[0] === 'menu') return send(res, 200, db.menu);
      if (r[0] === 'auth') return isK ? send(res, 200, { role: isA ? 'a' : 'k' }) : bad(401, 'Wrong PIN');

      if (r[0] === 'order' && m === 'POST' && !r[1]) {
        const ip = req.socket.remoteAddress, now = Date.now();
        hits[ip] = (hits[ip] || []).filter(t => now - t < 6e4);
        if (hits[ip].length >= 8) return bad(429, 'Too many orders. Please wait a minute.');
        const b = await body();
        if (!['Dine-in', 'Takeaway'].includes(b.type) || !Array.isArray(b.items) || !b.items.length || b.items.length > 40) return bad(400, 'Invalid order');
        const items = [];
        for (const l of b.items) {
          const it = db.menu.find(x => x.id === l.id);
          if (!it) return bad(400, 'Unknown item');
          if (!it.avail) return bad(409, `${it.name} is not available right now. Please remove it.`);
          const v = it.variants[l.vi];
          if (!v || (it.opt && !it.opt.choices.includes(l.opt))) return bad(400, 'Invalid choice');
          const qty = Math.max(1, Math.min(20, parseInt(l.qty) || 1)), boba = !!(l.boba && it.addon);
          items.push({ name: it.name, qty, price: v.p + (boba ? it.addon.p : 0),
            detail: [v.n, it.opt && l.opt, boba && 'Boba'].filter(Boolean).join(', ') });
        }
        if (db.day !== today()) { db.day = today(); db.seq = 100; }
        const o = { id: Math.random().toString(36).slice(2, 10), number: ++db.seq, type: b.type, status: 'new', items,
          total: items.reduce((s, i) => s + i.price * i.qty, 0), notes: String(b.notes || '').slice(0, 200),
          name: String(b.name || '').slice(0, 40), day: today(), at: new Date().toISOString() };
        db.orders.push(o); save(); hits[ip].push(now); push('orders'); return send(res, 200, o);
      }
      if (r[0] === 'order' && m === 'GET') { const o = db.orders.find(x => x.id === r[1]); return o ? send(res, 200, o) : bad(404, 'Not found'); }
      if (r[0] === 'orders') return isK ? send(res, 200, db.orders.filter(o => o.day === today() && o.status !== 'done')) : bad(401, 'PIN required');
      if (r[0] === 'status' && m === 'POST') {
        if (!isK) return bad(401, 'PIN required');
        const b = await body(), o = db.orders.find(x => x.id === r[1]);
        if (!o || !['new', 'preparing', 'ready', 'done'].includes(b.status)) return bad(400, 'Invalid');
        o.status = b.status; save(); push('status', { id: o.id, status: o.status }); push('orders'); return send(res, 200, o);
      }
      if (r[0] === 'avail' && m === 'POST') {
        if (!isK) return bad(401, 'PIN required');
        const b = await body(), it = db.menu.find(x => x.id === r[1]);
        if (!it) return bad(404, 'Not found');
        it.avail = !!b.avail; save(); push('menu'); return send(res, 200, it);
      }
      if (r[0] === 'item' && m === 'POST') {
        if (!isA) return bad(401, 'Admin PIN required');
        const b = await body(), it = db.menu.find(x => x.id === r[1]);
        if (!it) return bad(404, 'Not found');
        if (b.name) it.name = String(b.name).slice(0, 60);
        if (Array.isArray(b.prices)) b.prices.forEach((p, k) => { if (it.variants[k] && p > 0) it.variants[k].p = +p; });
        save(); push('menu'); return send(res, 200, it);
      }
      if (r[0] === 'photo' && m === 'POST') {
        if (!isA) return bad(401, 'Admin PIN required');
        const b = await body(), it = db.menu.find(x => x.id === r[1]), mt = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(b.data || '');
        if (!it || !mt) return bad(400, 'Send a JPG, PNG or WebP image');
        const f = `${it.id}-${Date.now()}.${mt[1] === 'jpeg' ? 'jpg' : mt[1]}`;
        fs.writeFileSync(path.join(UP, f), Buffer.from(mt[2], 'base64'));
        it.photo = '/uploads/' + f; save(); push('menu'); return send(res, 200, it);
      }
      if (r[0] === 'stats') {
        if (!isA) return bad(401, 'Admin PIN required');
        const t = db.orders.filter(o => o.day === today());
        return send(res, 200, { orders: t.length, revenue: t.reduce((s, o) => s + o.total, 0) });
      }
      return bad(404, 'Not found');
    }
    const base = p.startsWith('/uploads/') ? UP : PUB, rel = p.startsWith('/uploads/') ? p.slice(9) : (p === '/' ? 'index.html' : p.slice(1));
    const f = path.normalize(path.join(base, rel));
    if (!f.startsWith(base) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
  } catch (e) { console.error(e); send(res, 500, { error: 'Server error' }); }
}).listen(PORT, () => console.log(`N9NETY running: http://localhost:${PORT}  (PIN ${PIN})`));
