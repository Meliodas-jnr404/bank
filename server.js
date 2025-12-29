const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = 4000;
const DATA_DIR = path.join(__dirname, 'data');
const ACCOUNTS_PATH = path.join(DATA_DIR, 'accounts.json');
const PUBLIC_DIR = __dirname;
const tokens = new Map(); // token -> used boolean

function ensureData() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
  if (!fs.existsSync(ACCOUNTS_PATH)) {
    const initial = {
      checking: 12430.55,
      savings: 9842.21,
      business: 2307.36,
    };
    fs.writeFileSync(ACCOUNTS_PATH, JSON.stringify(initial, null, 2));
  }
}

function readAccounts() {
  ensureData();
  try {
    const raw = fs.readFileSync(ACCOUNTS_PATH, 'utf8');
    return JSON.parse(raw);
  } catch (e) {
    return { checking: 0, savings: 0, business: 0 };
  }
}

function writeAccounts(accounts) {
  ensureData();
  fs.writeFileSync(ACCOUNTS_PATH, JSON.stringify(accounts, null, 2));
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(data));
}

function sendFile(res, filePath, contentType = 'text/html') {
  try {
    const buf = fs.readFileSync(filePath);
    res.writeHead(200, {
      'Content-Type': contentType,
      'Access-Control-Allow-Origin': '*',
    });
    res.end(buf);
  } catch (e) {
    res.writeHead(404, {
      'Content-Type': 'text/plain',
      'Access-Control-Allow-Origin': '*',
    });
    res.end('Not found');
  }
}

function parseBody(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      try {
        resolve(JSON.parse(body || '{}'));
      } catch {
        resolve({});
      }
    });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    return res.end();
  }

  // Static assets (serve frontend from backend origin)
  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    return sendFile(res, path.join(PUBLIC_DIR, 'index.html'), 'text/html');
  }
  if (req.method === 'GET' && url.pathname === '/styles.css') {
    return sendFile(res, path.join(PUBLIC_DIR, 'styles.css'), 'text/css');
  }
  if (req.method === 'GET' && url.pathname === '/app.js') {
    return sendFile(res, path.join(PUBLIC_DIR, 'app.js'), 'application/javascript');
  }

  if (req.method === 'GET' && url.pathname === '/api/accounts') {
    const accounts = readAccounts();
    const total = accounts.checking + accounts.savings + accounts.business;
    return sendJson(res, 200, { accounts, total });
  }

  if (req.method === 'POST' && url.pathname === '/api/transfer') {
    const body = await parseBody(req);
    const from = body.from;
    const to = body.to;
    const amount = Number(body.amount);
    if (!from || !to || !Number.isFinite(amount) || amount <= 0) {
      return sendJson(res, 400, { error: 'Invalid payload' });
    }
    const accounts = readAccounts();
    if (!(from in accounts)) {
      return sendJson(res, 400, { error: 'Unknown source account' });
    }
    if (accounts[from] < amount) {
      return sendJson(res, 400, { error: 'Insufficient funds' });
    }
    accounts[from] = +(accounts[from] - amount).toFixed(2);
    if (to !== 'external') {
      if (!(to in accounts)) {
        return sendJson(res, 400, { error: 'Unknown destination account' });
      }
      accounts[to] = +(accounts[to] + amount).toFixed(2);
    }
    writeAccounts(accounts);
    const total = accounts.checking + accounts.savings + accounts.business;
    return sendJson(res, 200, {
      accounts,
      total,
      transaction: { type: 'transfer', from, to, amount, at: Date.now() },
    });
  }

  // One-time share link generator
  if (req.method === 'POST' && url.pathname === '/api/share') {
    const token = crypto.randomBytes(16).toString('hex');
    tokens.set(token, false);
    return sendJson(res, 200, { token, path: `/share/${token}` });
  }

  // One-time share link consumer
  if (req.method === 'GET' && url.pathname.startsWith('/share/')) {
    const token = url.pathname.split('/').pop();
    if (!tokens.has(token)) {
      return sendJson(res, 404, { error: 'Invalid link' });
    }
    const used = tokens.get(token);
    if (used) {
      return sendJson(res, 410, { error: 'Link already used' });
    }
    tokens.set(token, true);
    return sendFile(res, path.join(PUBLIC_DIR, 'index.html'), 'text/html');
  }

  sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, () => {
  console.log(`Backend listening on http://127.0.0.1:${PORT}`);
});
