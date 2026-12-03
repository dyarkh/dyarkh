const http = require('http');
const { URL } = require('url');
const { chromium } = require('playwright');

const PORT = process.env.PORT || 3000;
const DEFAULT_SITE = 'https://baxcha.co/';

let browser;
let page;
let busy = false;

async function ensureBrowser(startUrl = DEFAULT_SITE) {
  if (!browser) {
    browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
    });
  }
  if (!page || page.isClosed()) {
    page = await browser.newPage({
      viewport: { width: 1280, height: 800 },
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
    });
    await page.goto(startUrl, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
  }
  return page;
}

async function setPageCredentials(p, username, password, submit = false) {
  await p.evaluate(
    ({ username, password, submit }) => {
      const setNativeValue = (el, val) => {
        if (!el || typeof val !== 'string') return false;
        el.focus();
        const proto = Object.getPrototypeOf(el);
        const desc = Object.getOwnPropertyDescriptor(proto, 'value');
        if (desc && desc.set) {
          desc.set.call(el, val);
        } else {
          el.value = val;
        }
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      };

      const inputs = Array.from(document.querySelectorAll('input')).filter(
        (el) => el.offsetParent !== null && !el.disabled && el.type !== 'hidden'
      );

      const passInput = inputs.find((el) => el.type === 'password');
      let userInput = inputs.find(
        (el) =>
          el !== passInput &&
          (el.type === 'text' ||
            el.type === 'email' ||
            /user|login|email|name|account/i.test(el.name || '') ||
            /user|login|email|name|account/i.test(el.id || '') ||
            /user|login|email|name/i.test(el.placeholder || ''))
      );

      if (!userInput && passInput) {
        const idx = inputs.indexOf(passInput);
        if (idx > 0) userInput = inputs[idx - 1];
      }

      if (typeof username === 'string' && username.length > 0 && userInput) {
        setNativeValue(userInput, username);
      }

      if (typeof password === 'string' && password.length > 0 && passInput) {
        setNativeValue(passInput, password);
      }

      if (submit) {
        const form = (passInput && passInput.form) || (userInput && userInput.form);
        const submitBtn =
          (form && form.querySelector('button[type="submit"], input[type="submit"], button')) ||
          Array.from(document.querySelectorAll('button, input[type="submit"]')).find((b) =>
            /login|sign in|enter/i.test((b.innerText || b.value || '').trim())
          );

        if (submitBtn) {
          submitBtn.click();
        } else if (form) {
          form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        }
      }
    },
    { username, password, submit }
  );
}

function getClientHTML() {
  return `<!DOCTYPE html>
<html lang="ku" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0">
  <title>Real Browser - Baxcha</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, sans-serif; }
    body { display: flex; flex-direction: column; height: 100dvh; background: #0f172a; color: #fff; }
    .bar {
      display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 8px 10px;
      background: #1e293b; border-bottom: 1px solid #334155;
    }
    .auth-bar {
      display: flex; flex-direction: column; gap: 6px; padding: 8px 10px;
      background: #172033; border-bottom: 2px solid #38bdf8;
    }
    .auth-row {
      display: flex; align-items: center; gap: 6px;
    }
    .url-box, .auth-input {
      flex: 1; min-width: 120px; padding: 8px 12px; border-radius: 14px; border: 1px solid #475569;
      background: #0f172a; color: #38bdf8; font-size: 14px; direction: ltr; outline: none;
    }
    .auth-input { color: #f8fafc; border-color: #334155; }
    .auth-input:focus { border-color: #22c55e; }
    button {
      padding: 8px 12px; border-radius: 14px; border: none; font-weight: bold;
      cursor: pointer; font-size: 12px; background: #38bdf8; color: #0f172a; white-space: nowrap;
    }
    .home { background: #22c55e; }
    .warn { background: #f59e0b; }
    .status { font-size: 11px; color: #94a3b8; white-space: nowrap; }
    .stage {
      flex: 1; overflow: auto; display: flex; justify-content: center;
      align-items: flex-start; background: #020617; padding: 6px;
    }
    img#screen {
      max-width: 100%; height: auto; border: 1px solid #334155;
      cursor: crosshair; background: #fff;
    }
  </style>
</head>
<body>
  <div class="bar">
    <button class="home" type="button" onclick="goHome()">Baxcha</button>
    <input id="urlInput" class="url-box" type="text" value="${DEFAULT_SITE}" onkeydown="if(event.key==='Enter') goUrl()">
    <button type="button" onclick="goUrl()">بڕۆ</button>
    <span id="status" class="status">ئامادەیە</span>
  </div>

  <div class="auth-bar">
    <div class="auth-row">
      <input id="userInput" class="auth-input" type="text" placeholder="Username / Email" autocomplete="off" autocorrect="off" autocapitalize="off">
      <button type="button" onclick="sendField('user')">ناردنی User</button>
    </div>
    <div class="auth-row">
      <input id="passInput" class="auth-input" type="password" placeholder="Password" autocomplete="new-password">
      <button type="button" onclick="sendField('pass')">ناردنی Password</button>
      <button class="home" type="button" onclick="loginBoth()">Login</button>
      <button class="warn" type="button" onclick="sendKey('Backspace')">سڕینەوە</button>
    </div>
  </div>

  <div class="stage">
    <img id="screen" src="/screen.png" alt="Live Browser">
  </div>

  <script>
    const screenImg = document.getElementById('screen');
    const urlInput = document.getElementById('urlInput');
    const userInput = document.getElementById('userInput');
    const passInput = document.getElementById('passInput');
    const statusEl = document.getElementById('status');

    async function refreshView() {
      try {
        const res = await fetch('/state');
        const data = await res.json();
        if (data.url && document.activeElement !== urlInput) urlInput.value = data.url;
        statusEl.textContent = data.busy ? 'باردەکرێت...' : 'چالاکە';
        screenImg.src = '/screen.png?t=' + Date.now();
      } catch (e) {}
    }

    async function goUrl() {
      let u = urlInput.value.trim();
      if (!u) return;
      if (!/^https?:\\/\\//i.test(u)) u = 'https://' + u;
      statusEl.textContent = 'دەکرێتەوە...';
      await fetch('/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'goto', url: u })
      });
      refreshView();
    }

    function goHome() {
      urlInput.value = '${DEFAULT_SITE}';
      goUrl();
    }

    screenImg.addEventListener('click', async (e) => {
      const rect = screenImg.getBoundingClientRect();
      const natW = screenImg.naturalWidth || 1280;
      const natH = screenImg.naturalHeight || 800;
      const x = Math.round(((e.clientX - rect.left) / rect.width) * natW);
      const y = Math.round(((e.clientY - rect.top) / rect.height) * natH);
      statusEl.textContent = 'کلیک کرا...';
      await fetch('/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'click', x, y })
      });
      setTimeout(refreshView, 350);
    });

    async function sendField(which) {
      const username = which === 'user' ? userInput.value : '';
      const password = which === 'pass' ? passInput.value : '';
      if (!username && !password) return;
      statusEl.textContent = which === 'user' ? 'User دەنێردرێت...' : 'Password دەنێردرێت...';
      await fetch('/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'credentials', username, password, submit: false })
      });
      setTimeout(refreshView, 350);
    }

    async function loginBoth() {
      statusEl.textContent = 'چوونە ژوورەوە...';
      await fetch('/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'credentials',
          username: userInput.value,
          password: passInput.value,
          submit: true
        })
      });
      setTimeout(refreshView, 700);
    }

    async function sendKey(key) {
      await fetch('/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'key', key })
      });
      setTimeout(refreshView, 250);
    }

    setInterval(refreshView, 2000);
    refreshView();
  </script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  if (reqUrl.pathname === '/screen.png') {
    try {
      const p = await ensureBrowser();
      const buf = await p.screenshot({ type: 'png' });
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
      return res.end(buf);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end(err.message);
    }
  }

  if (reqUrl.pathname === '/state') {
    const currentUrl = page && !page.isClosed() ? page.url() : DEFAULT_SITE;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ url: currentUrl, busy }));
  }

  if (reqUrl.pathname === '/action' && req.method === 'POST') {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', async () => {
      busy = true;
      try {
        const action = JSON.parse(raw || '{}');
        const p = await ensureBrowser();

        if (action.type === 'goto' && action.url) {
          await p.goto(action.url, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
        } else if (action.type === 'click') {
          await p.mouse.click(action.x, action.y);
        } else if (action.type === 'credentials') {
          await setPageCredentials(p, action.username || '', action.password || '', Boolean(action.submit));
        } else if (action.type === 'key' && action.key) {
          await p.keyboard.press(action.key);
        }

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: err.message }));
      } finally {
        busy = false;
      }
    });
    return;
  }

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(getClientHTML());
});

server.listen(PORT, () => {
  console.log(`Real browser server running on port ${PORT}`);
});
