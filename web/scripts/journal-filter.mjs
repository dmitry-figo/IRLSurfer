#!/usr/bin/env node
/**
 * Фильтр журнала консоли IRLSurfer: из 1000+ строк оставляет только значимое.
 *
 * Использование:
 *   node scripts/journal-filter.mjs <файл-журнала> [--max=45] [--lines] [--json]
 *   ... < journal.txt          (или из stdin)
 *   cat journal.txt | node scripts/journal-filter.mjs
 *
 * Флаги:
 *   --max=N   максимум строк деталей (по умолчанию 25)
 *   --lines   печатать строки-аномалии [g] по одной, а не блоками
 *   --json    вывести разобранную сводку как JSON (для дальнейшей обработки)
 *
 * Что делает:
 *  1) выбрасывает шум MediaPipe/wasm/Vite (gl_context, custom_dbg, стектрейсы,
 *     [vite], предупреждения WebGL);
 *  2) склеивает повторяющиеся подряд сообщения («... -> auto-pause» ×92);
 *  3) собирает ошибки/предупреждения, конфиг [cam]/[pose], все [ev] с проверками
 *     (|vel|>8 = баг, два события в одном кадре, нарушение кулдауна);
 *  4) по [g] считает сводку (max |dy|, |vel|, |dx|, rejWin, dt, pose, ширина)
 *     и печатает только аномальные кадры, сгруппированные в диапазоны.
 */

import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = {
  file: args.find((a) => !a.startsWith('--')) || null,
  max: Number((args.find((a) => a.startsWith("--max=")) || "").slice(6)) || 25,
  lines: args.includes('--lines'),
  json: args.includes('--json'),
};

const text = opt.file ? readFileSync(opt.file, 'utf8') : readFileSync(0, 'utf8');
const rawLines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);

/* ------------------------------------------------------------------ шум --- */

const NOISE = [
  /\[vite\]/,
  /gl_context\.cc/,
  /vision_wasm_internal\.wasm/,
  /^\s*(\$func|func\d|wasm_|@|[A-Za-z0-9_$]+ @ )/,
  /custom_(dbg|emscripten_dbgn)/,
  /^setGraph @/,
  /^WebGL: /,
  /^I1228 |^W1228 |^E1228 /,
  /^\s+at\s/,
  /INFO: Created TensorFlow Lite/,
  /^Aborted\(/,
  /@ VM\d+:/,
  /@ @mediapipe/,
  /Graph successfully started running/,
  /Module\.[A-Za-z_]+ @/,
];

/** Строка консоли Chrome: "main.ts:866 [g] valid=1 ..." -> "[g] valid=1 ..." */
function stripPrefix(line) {
  return line.replace(/^[^\s[]*\s+(?=\[)/, '').trim();
}

/* --------------------------------------------------------------- разбор --- */

function parseKV(s) {
  const out = {};
  for (const m of s.matchAll(/([A-Za-z_][A-Za-z0-9_]*)=(\S+)/g)) out[m[1]] = m[2];
  return out;
}

function num(v) {
  if (v === undefined) return NaN;
  const n = parseFloat(String(v).replace(/[[\]]/g, ''));
  return Number.isFinite(n) ? n : NaN;
}

const g = []; // { i, fields, raw }
const ev = []; // { i, gesture, fields, raw }
const other = []; // { i, text }
let noise = 0;

rawLines.forEach((raw, i) => {
  const line = stripPrefix(raw);
  if (NOISE.some((re) => re.test(raw) || re.test(line))) {
    noise++;
    return;
  }
  if (line.startsWith('[g]') && /valid=/.test(line)) {
    g.push({ i, text: line, f: parseKV(line) });
  } else if (line.startsWith('[ev]')) {
    const gesture = (line.split(/\s+/)[1] || '').trim();
    ev.push({ i, gesture, text: line, f: parseKV(line) });
  } else {
    other.push({ i, text: line });
  }
});

/* ------------------------------------------- склейка повторов (other/err) --- */

function signature(s) {
  return s
    .replace(/-?\d+(?:\.\d+)?/g, '#')
    .replace(/\s+/g, ' ')
    .trim();
}

function collapse(records) {
  const out = [];
  for (const r of records) {
    const sig = signature(r.text);
    const last = out[out.length - 1];
    if (last && last.sig === sig) {
      last.count++;
      last.last = r.text;
    } else {
      out.push({ sig, text: r.text, last: r.text, count: 1 });
    }
  }
  return out;
}

const isErrorLine = (s) =>
  /^(Uncaught|TypeError|ReferenceError|RangeError|Error:|Failed|ERROR|WARN)/i.test(s) ||
  /\b(failed|error|exception|declined|denied)\b/i.test(s) ||
  /CONTEXT_LOST/.test(s) ||
  /^\[(pose|dbg)\]/.test(s);
const isInfoLine = (s) => /^\[(cam|pose|dbg|tele)\]/.test(s) || /auto-pause/.test(s);

const errors = collapse(other.filter((o) => isErrorLine(o.text) && !isInfoLine(o.text)));
const infos = collapse(other.filter((o) => isInfoLine(o.text)));
const rest = collapse(other.filter((o) => !isErrorLine(o.text) && !isInfoLine(o.text)));

/* ------------------------------------------------------- [g]: аномалии --- */

const A = {
  lost: 'потеря позы (valid=0)',
  rej: 'отбраковка ширины',
  dy: '|dy| > 0.3',
  vel: '|vel| > 3',
  dx: '|dx| > 0.6',
  lane: 'lane != 0 (вне центра)',
  dt: 'dt вне 15..120 мс',
  width: 'lsw/base вне 0.7..1.4',
  vis: 'sVis < 0.5',
  slow: 'pose > 100 мс',
};

function gAnomalies(rec) {
  const f = rec.f;
  const reasons = [];
  const valid = num(f.valid);
  if (valid === 0) reasons.push('lost');
  const rej = num(f.rejWin ?? f.smRej);
  if (rej > 0) reasons.push('rej');
  const dy = num(f.dy);
  const vel = num(f.vel);
  const dx = num(f.dx);
  if (Math.abs(dy) > 0.3) reasons.push('dy');
  if (Math.abs(vel) > 3) reasons.push('vel');
  if (Math.abs(dx) > 0.6) reasons.push('dx');
  if (num(f.lane) !== 0) reasons.push('lane');
  const dt = num(f.dt);
  if (Number.isFinite(dt) && (dt > 120 || dt < 15)) reasons.push('dt');
  const lsw = num(f.lsw);
  const sw = typeof f.sw === 'string' ? f.sw.split('/').map(num) : [];
  if (Number.isFinite(lsw) && sw.length === 2 && sw[0] > 0) {
    const ratio = lsw / sw[0];
    if (ratio < 0.7 || ratio > 1.4) reasons.push('width');
  }
  const sVis = typeof f.sVis === 'string' ? f.sVis.split('/').map(num) : [];
  if (sVis.length === 2 && Math.min(...sVis) < 0.5) reasons.push('vis');
  const pose = num(f.pose);
  if (Number.isFinite(pose) && pose > 100) reasons.push('slow');
  return reasons;
}

const gIndexed = g.map((rec, k) => ({ ...rec, k, reasons: gAnomalies(rec) }));
const flagged = gIndexed.filter((r) => r.reasons.length > 0);

/** Группируем помеченные кадры в блоки: подряд идущие (зазор ≤ 2) с общей причиной. */
function blocksOf(list) {
  const blocks = [];
  for (const r of list) {
    const last = blocks[blocks.length - 1];
    const shared = last && r.reasons.find((x) => last.reasons.has(x));
    const near = last && r.k - last.kEnd <= 2;
    if (near && shared) {
      last.kEnd = r.k;
      last.count++;
      last.rows.push(r);
      r.reasons.forEach((x) => last.reasons.add(x));
    } else {
      blocks.push({
        kStart: r.k,
        kEnd: r.k,
        reasons: new Set(r.reasons),
        count: 1,
        rows: [r],
      });
    }
  }
  return blocks;
}

/** Окна аномалий: подряд идущие кадры (зазор ≤ 4 строки ≈ 1 с) до 20 строк (≈ 5 с). */
function windowsOf(list) {
  const wins = [];
  for (const r of list) {
    const w = wins[wins.length - 1];
    if (w && r.k - w.kEnd <= 4 && r.k - w.kStart < 20) {
      w.kEnd = r.k;
      w.rows.push(r);
      for (const x of r.reasons) w.reasons.set(x, (w.reasons.get(x) || 0) + 1);
    } else {
      const reasons = new Map();
      for (const x of r.reasons) reasons.set(x, 1);
      wins.push({ kStart: r.k, kEnd: r.k, rows: [r], reasons });
    }
  }
  return wins;
}

function maxOf(rows, pick) {
  let m = 0;
  for (const r of rows) {
    const v = Math.abs(pick(r.f));
    if (Number.isFinite(v) && v > m) m = v;
  }
  return m;
}

/** Секунды: [g] печатается ~4 раза в секунду, другой привязки ко времени нет. */const gSeconds = (k) => k / 4;

/* -------------------------------------------------------- сводка по [g] --- */

function quantile(arr, q) {
  if (arr.length === 0) return NaN;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}

const nums = (pick) => g.map((r) => Math.abs(pick(r.f))).filter(Number.isFinite);
const dyAll = nums((f) => num(f.dy));
const velAll = nums((f) => num(f.vel));
const dxAll = nums((f) => num(f.dx));
const dtAll = nums((f) => num(f.dt));
const poseAll = nums((f) => num(f.pose));
const rejAll = g.map((r) => num(r.f.rejWin ?? r.f.smRej)).filter(Number.isFinite);
const lostRows = g.filter((r) => num(r.f.valid) === 0).length;

const summary = {
  lines: rawLines.length,
  counts: { g: g.length, ev: ev.length, other: other.length, noise },
  events: {},
  g: {
    total: g.length,
    poseLost: lostRows,
    dyMax: Math.max(0, ...dyAll),
    dyP95: quantile(dyAll, 0.95) || 0,
    velMax: Math.max(0, ...velAll),
    velP95: quantile(velAll, 0.95) || 0,
    dxMax: Math.max(0, ...dxAll),
    dtP50: quantile(dtAll, 0.5),
    dtMax: Math.max(0, ...dtAll),
    rejRows: rejAll.filter((x) => x > 0).length,
    rejMax: Math.max(0, ...rejAll),
    poseP50: quantile(poseAll, 0.5),
    poseMax: Math.max(0, ...poseAll),
    anomalies: flagged.length,
  },
};

for (const e of ev) summary.events[e.gesture] = (summary.events[e.gesture] || 0) + 1;

/* ------------------------------------------------ проверки [ev] на баги --- */

const evFindings = [];
const byTime = new Map();
for (const e of ev) {
  const t = num(e.f.t);
  const vel = Math.abs(num(e.f.vel));
  if (Number.isFinite(vel) && vel > 8) {
    evFindings.push(`|vel|=${vel.toFixed(2)} > 8 (${e.gesture}) t=${e.f.t}`);
  }
  if (Number.isFinite(t)) {
    const key = t.toFixed(2);
    if (!byTime.has(key)) byTime.set(key, []);
    byTime.get(key).push(e.gesture);
  }
}
for (const [t, gs] of byTime) {
  if (gs.length > 1) evFindings.push(`два события в одном кадре t=${t}: ${gs.join(' + ')}`);
}
// кулдауны: JUMP/DUCK 0.5 с, LANE 0.5 с, HOVERBOARD 3 с
const COOLDOWN = { JUMP: 0.5, DUCK: 0.5, LANE_LEFT: 0.5, LANE_RIGHT: 0.5, HOVERBOARD: 3.0 };
const lastAt = {};
for (const e of ev) {
  const t = num(e.f.t);
  if (!Number.isFinite(t)) continue;
  const cd = COOLDOWN[e.gesture] ?? 0.5;
  if (lastAt[e.gesture] !== undefined && t - lastAt[e.gesture] < cd - 0.05) {
    evFindings.push(
      `кулдаун ${e.gesture} нарушен: ${(t - lastAt[e.gesture]).toFixed(2)} c < ${cd} (t=${t.toFixed(2)})`,
    );
  }
  lastAt[e.gesture] = t;
}

if (opt.json) {
  console.log(
    JSON.stringify(
      {
        summary,
        evFindings,
        blocks: windowsOf(flagged).map((b) => ({
          rows: b.rows.length,
          t: [gSeconds(b.kStart), gSeconds(b.kEnd)],
          reasons: Object.fromEntries(b.reasons),
        })),
        errors: errors.map((e) => ({ count: e.count, text: e.text })),
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

/* ----------------------------------------------------------- вывод --- */

const out = [];
const push = (s = '') => out.push(s);

push(`=== ЖУРНАЛ: ${opt.file || 'stdin'} · ${rawLines.length} строк ===`);
push(
  `[g]: ${g.length}  [ev]: ${ev.length}  прочее: ${other.length}  выброшено шума (wasm/vite/стектрейсы): ${noise}`,
);

if (errors.length) {
  push('');
  push(`--- ОШИБКИ / ПРЕДУПРЕЖДЕНИЯ (${errors.length} видов) ---`);
  for (const e of errors.slice(0, opt.max)) {
    push(`  ${e.count > 1 ? `${e.count}× ` : ''}${e.text.slice(0, 160)}`);
  }
}

if (infos.length) {
  push('');
  push('--- КОНФИГ / ЗАМЕТНЫЕ СООБЩЕНИЯ ---');
  for (const e of infos.slice(0, 12)) push(`  ${e.count > 1 ? `${e.count}× ` : ''}${e.text.slice(0, 160)}`);
}

push('');
if (ev.length === 0) {
  push('--- СОБЫТИЯ [ev]: нет ---');
} else {
  const t0 = num(ev[0].f.t);
  const t1 = num(ev[ev.length - 1].f.t);
  const span = Number.isFinite(t0) && Number.isFinite(t1) ? ` за ${(t1 - t0).toFixed(1)} s` : '';
  push(`--- СОБЫТИЯ [ev]: ${ev.length}${span} ---`);
  push(
    '  ' +
      Object.entries(summary.events)
        .map(([k, v]) => `${k}×${v}`)
        .join('  '),
  );
  if (evFindings.length) {
    push(`  ! ПОДОЗРИТЕЛЬНО (${evFindings.length}):`);
    for (const f of evFindings.slice(0, 12)) push(`    ! ${f}`);
  }
  // список событий: все, если немного; иначе по одному на тип
  const showAll = ev.length <= 25 || opt.lines;
  let lines = ev;
  if (!showAll) {
    const firstOfType = new Map();
    for (const e of ev) if (!firstOfType.has(e.gesture)) firstOfType.set(e.gesture, e);
    lines = [...firstOfType.values()];
  }
  push(showAll ? '  все:' : '  по одному на тип (первые):');
  const shown = lines.slice(0, opt.lines ? lines.length : opt.max);
  for (const e of shown) push(`    ${e.text.slice(0, 150)}`);
  if (lines.length > shown.length) push(`    … ещё ${lines.length - shown.length}`);
  if (!showAll) push(`    … всего ${ev.length} строк [ev], полный список — с флагом --lines`);
}

push('');
push('--- СВОДКА [g] ---');
push(
  `  valid=0 (потеря позы): ${summary.g.poseLost} строк   аномальных кадров: ${summary.g.anomalies}`,
);
push(
  `  |dy|: p95=${summary.g.dyP95.toFixed(2)} max=${summary.g.dyMax.toFixed(2)}   |vel|: p95=${summary.g.velP95.toFixed(2)} max=${summary.g.velMax.toFixed(2)}   |dx| max=${summary.g.dxMax.toFixed(2)}`,
);
push(
  `  dt: p50=${Number.isFinite(summary.g.dtP50) ? summary.g.dtP50.toFixed(0) : '—'} мс max=${summary.g.dtMax.toFixed(0)} мс   pose: p50=${Number.isFinite(summary.g.poseP50) ? summary.g.poseP50.toFixed(0) : '—'} мс max=${summary.g.poseMax.toFixed(0)} мс`,
);
push(`  отбраковок ширины: ${summary.g.rejRows} строк, max rejWin=${summary.g.rejMax}`);

const blocks = windowsOf(flagged);
push('');
if (blocks.length === 0) {
  push('--- АНОМАЛИИ [g]: нет ---');
} else {
  const totals = new Map();
  for (const r of flagged) for (const x of r.reasons) totals.set(x, (totals.get(x) || 0) + 1);
  push(`--- АНОМАЛИИ [g]: ${flagged.length} строк в ${blocks.length} окнах ---`);
  push(
    '  по причинам: ' +
      [...totals.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([r, n]) => `${A[r] || r} — ${n}`)
        .join(' · '),
  );
  const detail = opt.lines ? flagged : blocks;
  const cap = Math.max(1, opt.max);
  for (const item of detail.slice(0, cap)) {
    if (opt.lines) {
      push(
        `  ≈${gSeconds(item.k).toFixed(1)}s ${item.reasons.map((r) => A[r] || r).join(',')} :: ${item.text.slice(0, 130)}`,
      );
      continue;
    }
    const rows = item.rows;
    const mix = [...item.reasons.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([r, n]) => `${r}×${n}`)
      .join(' ');
    const peaks = [];
    const dyMax = maxOf(rows, (f) => num(f.dy));
    const velMax = maxOf(rows, (f) => num(f.vel));
    const dxMax = maxOf(rows, (f) => num(f.dx));
    if (dyMax > 0.3) peaks.push(`|dy|≤${dyMax.toFixed(2)}`);
    if (velMax > 3) peaks.push(`|vel|≤${velMax.toFixed(2)}`);
    if (dxMax > 0.6) peaks.push(`|dx|≤${dxMax.toFixed(2)}`);
    if (item.reasons.has('rej')) {
      peaks.push(`rejWin≤${Math.max(...rows.map((r) => num(r.f.rejWin ?? r.f.smRej) || 0))}`);
    }
    const dtMax = maxOf(rows, (f) => num(f.dt));
    if (item.reasons.has('dt')) peaks.push(`dt≤${dtMax.toFixed(0)}ms`);
    push(
      `  ≈${gSeconds(item.kStart).toFixed(1)}–${gSeconds(item.kEnd).toFixed(1)}s (${rows.length} строк) ${mix}${peaks.length ? ' · ' + peaks.join(' ') : ''}`,
    );
  }
  if (detail.length > cap) push(`  … ещё ${detail.length - cap}`);
}

if (rest.length) {
  push('');
  push(`--- ПРОЧЕЕ (${rest.length} видов) ---`);
  for (const e of rest.slice(0, 6)) push(`  ${e.count > 1 ? `${e.count}× ` : ''}${e.text.slice(0, 140)}`);
  if (rest.length > 6) push(`  … ещё ${rest.length - 6}`);
}

console.log(out.join('\n'));
