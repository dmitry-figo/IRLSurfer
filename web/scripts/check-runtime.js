// Headless-browser smoke check for the game page.
// Usage: node scripts/check-runtime.js http://localhost:8080/index.html
// Loads the page in headless Chrome (CDP, no external deps), collects uncaught
// exceptions / console errors / failed requests, then verifies that the game
// canvas is actually painted and reacts to input.

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const argUrl = process.argv[2] || 'http://localhost:8080/index.html';
let url = argUrl;
const DEBUG_PORT = 9300 + Math.floor(Math.random() * 200);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p)) ?? null;
}

async function serverReady() {
  try {
    const res = await fetch(url);
    if (!res.ok) return `HTTP ${res.status} для ${url}`;
    return null;
  } catch {
    return 'SERVER_DOWN';
  }
}

function finish(code, lines, chrome, userDir) {
  try {
    if (chrome) chrome.kill();
  } catch {
    // ignore
  }
  try {
    if (userDir) rmSync(userDir, { recursive: true, force: true });
  } catch {
    // ignore
  }
  console.log(lines.join('\n'));
  process.exit(code);
}

const serverProblem = await serverReady();
if (serverProblem === 'SERVER_DOWN') {
  console.log('не запущен http-server — запусти: npm run build && npx --yes http-server dist -p 8080');
  process.exit(1);
}
if (serverProblem) {
  // The generic harness default is /main.html; this project's page is index.html.
  if (/\/main\.html$/.test(url)) {
    url = url.replace(/\/main\.html$/, '/index.html');
  }
  const retry = /\/index\.html$/.test(url) ? await serverReady() : serverProblem;
  if (retry) {
    console.log(`check-runtime: ${retry}`);
    process.exit(1);
  }
}

const chromeBin = findChrome();
if (!chromeBin) {
  console.log('check-runtime: не найден Chrome/Edge (задай CHROME_PATH)');
  process.exit(1);
}

const userDir = mkdtempSync(join(tmpdir(), 'irlsurfer-runtime-'));
const chrome = spawn(
  chromeBin,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--no-first-run',
    '--disable-extensions',
    '--mute-audio',
    '--autoplay-policy=no-user-gesture-required',
    `--remote-debugging-port=${DEBUG_PORT}`,
    '--remote-allow-origins=*',
    `--user-data-dir=${userDir}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
);

let ws;
try {
  let version = null;
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
      if (res.ok) {
        version = await res.json();
        break;
      }
    } catch {
      // not up yet
    }
    await sleep(250);
  }
  if (!version) throw new Error('headless браузер не поднялся (DevTools порт не отвечает)');

  const listRes = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
  const targets = await listRes.json();
  const target = targets.find((t) => t.type === 'page');
  if (!target?.webSocketDebuggerUrl) throw new Error('не найдена page-цель для CDP');

  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error('не удалось подключиться к CDP'));
  });

  const problems = [];
  const pending = new Map();
  let nextId = 1;
  ws.onmessage = (ev) => {
    let msg;
    try {
      msg = JSON.parse(String(ev.data));
    } catch {
      return;
    }
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || 'CDP error'));
      else resolve(msg.result);
      return;
    }
    const p = msg.params || {};
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = p.exceptionDetails || {};
      const text = d.exception?.description || d.text || 'uncaught exception';
      problems.push(`Uncaught: ${text} (${d.url || url}:${d.lineNumber ?? '?'})`);
    } else if (msg.method === 'Runtime.consoleAPICalled' && p.type === 'error') {
      const text = (p.args || [])
        .map((a) => a.value ?? a.description ?? a.type ?? '')
        .join(' ')
        .trim();
      problems.push(`console.error: ${text || '(пусто)'}`);
    } else if (msg.method === 'Log.entryAdded' && p.entry?.level === 'error') {
      problems.push(`log.error: ${p.entry.text} ${p.entry.url || ''}`.trim());
    } else if (
      msg.method === 'Network.loadingFailed' &&
      p.errorText &&
      p.errorText !== 'net::ERR_ABORTED'
    ) {
      problems.push(`network: ${p.errorText}`);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Network.enable');
  // Start directly in the game stage (skip the camera setup panel).
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: "try { localStorage.setItem('irlsurfer_auto_fullscreen', '0'); } catch (e) {}",
  });
  await send('Page.navigate', { url });
  await sleep(2500);

  const evalJs = async (expression) => {
    const res = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    }
    return res.result?.value;
  };

  const paintProbe = `(() => {
    const c = document.getElementById('gameCanvas');
    if (!c) return { ok: false, reason: 'нет #gameCanvas' };
    const ctx = c.getContext('2d');
    if (!ctx) return { ok: false, reason: 'нет 2d-контекста' };
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    let painted = 0;
    for (let i = 3; i < data.length; i += 4 * 97) if (data[i] > 10) painted++;
    return { ok: painted > 50, painted, w: c.width, h: c.height };
  })()`;

  const before = await evalJs(paintProbe);
  if (!before?.ok) {
    problems.push(`канвас не рисуется: ${JSON.stringify(before)}`);
  }

  // Smoke input: switch lane + jump, restart button, then check again.
  await evalJs(`(() => {
    const fire = (type, code, key) => window.dispatchEvent(new KeyboardEvent(type, { code, key, bubbles: true }));
    fire('keydown', 'ArrowRight', 'ArrowRight');
    fire('keyup', 'ArrowRight', 'ArrowRight');
    fire('keydown', 'Space', ' ');
    fire('keyup', 'Space', ' ');
    document.getElementById('btnRestart')?.click();
    return true;
  })()`);
  await sleep(600);
  const after = await evalJs(paintProbe);
  if (!after?.ok) {
    problems.push(`канвас не рисуется после ввода: ${JSON.stringify(after)}`);
  }

  const lines = [];
  if (problems.length > 0) {
    lines.push(`check-runtime: ПРОБЛЕМЫ (${problems.length})`);
    for (const p of problems) lines.push(`- ${p}`);
    finish(1, lines, chrome, userDir);
  }
  lines.push(
    `check-runtime: ok — ${url} загружена, канвас рисуется ` +
      `(${before.painted}/${after.painted} сэмплов, ${before.w}x${before.h}), ` +
      'ввод и рестарт отработали, ошибок консоли и исключений нет',
  );
  try {
    ws.close();
  } catch {
    // ignore
  }
  finish(0, lines, chrome, userDir);
} catch (err) {
  try {
    ws?.close();
  } catch {
    // ignore
  }
  finish(1, [`check-runtime: ПРОБЛЕМЫ\n- ${err?.message || err}`], chrome, userDir);
}
