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
const save = () => { fs.writeFileSync(DB, JSON.stringify(db)); mark(true, [today(), yday()]); };
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
// ---- Free cloud storage (Supabase) so menu, photos and orders survive Render restarts ----
const SBU = (process.env.SUPABASE_URL || '').replace(/\/+$/, ''), SBK = process.env.SUPABASE_KEY || '', SB = !!(SBU && SBK);
const sbHead = { apikey: SBK, 'content-type': 'application/json', ...(SBK.startsWith('eyJ') ? { authorization: 'Bearer ' + SBK } : {}) };
let ready = false, syncErr = '', dirtyMenu = false, timer = null, chain = Promise.resolve();
const dirtyDays = new Set();
const sb = async (qs, o = {}) => {
  const r = await fetch(`${SBU}/rest/v1/store${qs}`, { method: o.method || 'GET', headers: { ...sbHead, ...(o.headers || {}) }, body: o.body });
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${(await r.text()).slice(0, 160)}`);
  return r.json().catch(() => null);
};
const rget = async k => { const a = await sb('?select=v&k=eq.' + encodeURIComponent(k)); return a && a[0] ? a[0].v : null; };
const rput = async (k, v) => { if (ready) await sb('?on_conflict=k', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ k, v }) }); };
const rdel = async k => { if (ready) await sb('?k=eq.' + encodeURIComponent(k), { method: 'DELETE' }); };
const yday = () => new Date(Date.now() - 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const mark = (menu, days) => { if (!ready) return; if (menu) dirtyMenu = true; (days || []).forEach(d => dirtyDays.add(d)); clearTimeout(timer); timer = setTimeout(flush, 1500); };
const flush = () => { chain = chain.then(async () => {
  const dm = dirtyMenu, dd = [...dirtyDays]; dirtyMenu = false; dirtyDays.clear();
  try {
    if (dm) await rput('menu', { menu: db.menu, seq: db.seq, day: db.day });
    for (const d of dd) { const a = db.orders.filter(o => o.day === d); if (a.length) await rput('orders:' + d, a); }
    syncErr = '';
  } catch (e) { console.error(e.message); syncErr = e.message; dirtyMenu = dirtyMenu || dm; dd.forEach(d => dirtyDays.add(d)); clearTimeout(timer); timer = setTimeout(flush, 15000); }
}); };
const ordersFor = async d => { const m = db.orders.filter(o => o.day === d); if (m.length || !ready || d >= today()) return m; try { return (await rget('orders:' + d)) || []; } catch { return []; } };
const init = async () => {
  try {
    const m = await rget('menu');
    if (m) {
      db.menu = m.menu; db.seq = m.seq; db.day = m.day;
      for (const x of await sb('?select=k,v&k=like.photo%3A*')) fs.writeFileSync(path.join(UP, x.k.slice(6)), Buffer.from(x.v, 'base64'));
      db.orders = (await sb('?select=v&k=like.orders%3A*&order=k.desc&limit=14')).flatMap(x => x.v);
      fs.writeFileSync(DB, JSON.stringify(db)); ready = true;
    } else {
      ready = true; db.orders.forEach(o => dirtyDays.add(o.day));
      for (const f of fs.readdirSync(UP)) rput('photo:' + f, fs.readFileSync(path.join(UP, f)).toString('base64')).catch(console.error);
      mark(true, []);
    }
    syncErr = ''; console.log('Cloud storage connected');
  } catch (e) { ready = false; syncErr = e.message; console.error('Cloud storage FAILED:', e.message); }
};

const clients = new Set();
const push = (ev, d = {}) => clients.forEach(r => r.write(`event: ${ev}\ndata: ${JSON.stringify(d)}\n\n`));
const send = (res, c, o) => { res.writeHead(c, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const hits = {};

const report = (d, list) => {
  const os = (list || db.orders).filter(o => o.day === d), mp = {};
  os.forEach(o => o.items.forEach(i => { const k = i.name + '|' + i.detail + '|' + i.price;
    (mp[k] = mp[k] || { name: i.name, detail: i.detail, price: i.price, qty: 0 }).qty += i.qty; }));
  const rows = Object.values(mp).map(r => ({ ...r, amount: r.qty * r.price })).sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name));
  return { date: d, orders: os.length, dine: os.filter(o => o.type === 'Dine-in').length, take: os.filter(o => o.type === 'Takeaway').length,
    revenue: os.reduce((t, o) => t + o.total, 0), rows };
};
// Minimal dependency-free PDF writer (A4, Helvetica)
const pe = t => String(t).replace(/[^\x20-\x7e]/g, '?').replace(/[\\()]/g, '\\$&');
const makePdf = r => {
  const pages = []; let cur, y;
  const np = () => { cur = []; pages.push(cur); y = 800; };
  const tx = (x, t, sz = 10, b = false) => cur.push(`BT /${b ? 'F2' : 'F1'} ${sz} Tf ${x} ${y} Td (${pe(t)}) Tj ET`);
  const line = () => cur.push(`0.5 w 40 ${y + 11} m 555 ${y + 11} l S`);
  const row = (c, b) => { if (y < 60) np(); tx(40, c[0].slice(0, 52), 10, b); tx(330, c[1], 10, b); tx(385, c[2], 10, b); tx(465, c[3], 10, b); y -= 16; };
  np(); tx(40, 'N9NETY Takeaway - Daily Sales Report', 17, true); y -= 24;
  tx(40, 'Date: ' + r.date, 11); y -= 16;
  tx(40, `Orders: ${r.orders} (Dine-in ${r.dine}, Takeaway ${r.take})    Total sales: Rs. ${r.revenue}`, 11); y -= 30;
  row(['Dish', 'Qty', 'Price (Rs.)', 'Amount (Rs.)'], true); line(); y -= 4;
  r.rows.forEach(x => row([x.name + (x.detail ? ' (' + x.detail + ')' : ''), String(x.qty), String(x.price), String(x.amount)]));
  if (!r.rows.length) row(['No sales on this date', '', '', '']);
  y -= 4; line(); row(['Total', String(r.rows.reduce((t, x) => t + x.qty, 0)), '', String(r.revenue)], true);
  const n = pages.length, ob = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Kids[${pages.map((_, i) => `${6 + 2 * i} 0 R`).join(' ')}]/Count ${n}>>`,
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>'];
  pages.forEach((c, i) => { const st = c.join('\n');
    ob.push(`<</Length ${Buffer.byteLength(st)}>>\nstream\n${st}\nendstream`);
    ob.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>/Contents ${5 + 2 * i} 0 R>>`); });
  let out = '%PDF-1.4\n'; const off = [];
  ob.forEach((b, i) => { off.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${b}\nendobj\n`; });
  const xo = Buffer.byteLength(out);
  out += `xref\n0 ${ob.length + 1}\n0000000000 65535 f \n` + off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') +
    `trailer\n<</Size ${ob.length + 1}/Root 1 0 R>>\nstartxref\n${xo}\n%%EOF`;
  return Buffer.from(out, 'latin1');
};

const server = http.createServer(async (req, res) => {
  const U = new URL(req.url, 'http://x'), p = U.pathname, m = req.method;
  const body = () => new Promise(ok => { let d = '';
    req.on('data', c => { d += c; if (d.length > 3e7) req.destroy(); });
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
        if (!String(b.name || '').trim()) return bad(400, 'Please enter your name');
        const ph = String(b.phone || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
        if (!/^[6-9]\d{9}$/.test(ph)) return bad(400, 'Please enter a valid 10-digit mobile number');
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
          name: String(b.name).trim().slice(0, 40), phone: ph, day: today(), at: new Date().toISOString() };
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
      if (r[0] === 'photo' && r[2] === 'reset' && m === 'POST') {
        if (!isK) return bad(401, 'PIN required');
        const it = db.menu.find(x => x.id === r[1]); if (!it) return bad(404, 'Not found');
        if (it.photo) { fs.rm(path.join(UP, path.basename(it.photo)), () => {}); rdel('photo:' + path.basename(it.photo)).catch(console.error); }
        it.photo = ''; save(); push('menu'); return send(res, 200, it);
      }
      if (r[0] === 'dish' && m === 'POST') {
        if (!isK) return bad(401, 'PIN required');
        if (r[1] === 'add') {
          const b = await body(), name = String(b.name || '').trim().slice(0, 60), cat = String(b.cat || '').trim().slice(0, 30), price = Math.round(+b.price);
          if (!name || !cat || !(price > 0 && price < 100000)) return bad(400, 'Enter category, name and a valid price');
          const it = { id: 'i' + (Math.max(0, ...db.menu.map(x => parseInt(x.id.slice(1)) || 0)) + 1), cat, name, avail: true, photo: '', variants: [{ n: '', p: price }] };
          const k = db.menu.map(x => x.cat).lastIndexOf(cat);
          k < 0 ? db.menu.push(it) : db.menu.splice(k + 1, 0, it);
          save(); push('menu'); return send(res, 200, it);
        }
        if (r[1] === 'delete') {
          const i = db.menu.findIndex(x => x.id === r[2]); if (i < 0) return bad(404, 'Not found');
          db.menu.splice(i, 1); save(); push('menu'); return send(res, 200, { ok: true });
        }
      }
      if (r[0] === 'photo' && m === 'POST') {
        if (!isA) return bad(401, 'Admin PIN required');
        const b = await body(), it = db.menu.find(x => x.id === r[1]), mt = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(b.data || '');
        if (!it || !mt) return bad(400, 'Send a JPG, PNG or WebP image');
        const f = `${it.id}-${Date.now()}.${mt[1] === 'jpeg' ? 'jpg' : mt[1]}`;
        fs.writeFileSync(path.join(UP, f), Buffer.from(mt[2], 'base64'));
        try { await rput('photo:' + f, mt[2]); } catch (e) { console.error(e.message); return bad(502, 'Photo could not be saved to cloud storage. Check the Supabase settings.'); }
        it.photo = '/uploads/' + f; save(); push('menu'); return send(res, 200, it);
      }
      if (r[0] === 'report') {
        if (!isK) return bad(401, 'PIN required');
        const q = U.searchParams.get('date') || '', d = /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : today(), rp = report(d, await ordersFor(d));
        if (r[1] === 'pdf') { res.writeHead(200, { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="sales-${d}.pdf"` }); return res.end(makePdf(rp)); }
        return send(res, 200, rp);
      }
      if (r[0] === 'health') return send(res, 200, { persistent: ready || !!process.env.DATA_DIR, error: syncErr });
      if (r[0] === 'backup') {
        if (!isK) return bad(401, 'PIN required');
        const files = {}; fs.readdirSync(UP).forEach(f => files[f] = fs.readFileSync(path.join(UP, f)).toString('base64'));
        return send(res, 200, { db, files });
      }
      if (r[0] === 'restore' && m === 'POST') {
        if (!isK) return bad(401, 'PIN required');
        const b = await body();
        if (!b.db || !Array.isArray(b.db.menu) || !Array.isArray(b.db.orders)) return bad(400, 'Not a valid backup file');
        for (const [f, v] of Object.entries(b.files || {})) if (/^[\w.-]+$/.test(f)) fs.writeFileSync(path.join(UP, f), Buffer.from(v, 'base64'));
        for (const [f, v] of Object.entries(b.files || {})) if (/^[\w.-]+$/.test(f)) rput('photo:' + f, v).catch(console.error);
        db = b.db; db.orders.forEach(o => dirtyDays.add(o.day)); save(); push('menu'); push('orders'); return send(res, 200, { ok: true });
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
});
(async () => {
  for (let i = 0; SB && !ready && i < 4; i++) { await init(); if (!ready) await new Promise(r => setTimeout(r, 3000)); }
  server.listen(PORT, () => console.log(`N9NETY running: http://localhost:${PORT}  (PIN ${PIN})`));
})();
