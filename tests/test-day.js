// Runs the TEST DAY through the engine inside matrix.html, prints the matrix and the acceptance checks.
// Usage: node tests/test-day.js
'use strict';
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'matrix.html'), 'utf8');
const code = html.split('/* ===== ENGINE START ===== */')[1].split('/* ===== ENGINE END ===== */')[0];
const Engine = new Function('module', code + '\nreturn Engine;')(undefined);

const input = {
  dayType: 'saturday', centreOpen: '06:00', centreClose: '20:30', mpWindows: '06:30-13:00, 17:30-19:30',
  tpWindows: '08:15-18:00', woSessions: '', parties: '14:00, 15:00, 16:00', partyLen: '60',
  mpPartyClose: '13:00', mpReopen: '17:30', partyM: '3', leaversInto20: false,
  staffText: 'DM, 06:00, 20:30\nL1, 06:00, 16:00\nL2, 08:15, 16:15\nL3, 09:30, 16:00\nL4, 13:00, 18:00\nL5, 14:00, 20:30\nL6, 14:00, 20:30'
};

const res = Engine.run(input);
const { ctx, labels, flags } = res;
const T = Engine.parseTime, isPool = Engine.isPool;
console.log(Engine.textMatrix(ctx, labels, flags));

// ---------- helpers ----------
const ids = ctx.people.map(p => p.id);
const P = id => ids.indexOf(id);
const L = (id, t) => labels[P(id)][t];
const slotAt = hhmm => ctx.slots.findIndex(s => s.start === T(hhmm));
const range = (a, b) => ctx.slots.map((s, i) => i).filter(i => ctx.slots[i].start >= T(a) && ctx.slots[i].start < T(b));
const holder = (t, lab) => ids.filter(id => L(id, t) === lab);
const onPool = (id, t) => isPool(L(id, t));
const lgs = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6'];
const results = [];
const check = (name, ok, detail) => results.push({ name, ok, detail });

// a
check('a. zero uncovered and zero 90-minute breaches', !flags.uncovered.length && !flags.breaches.length);

// b: 06:30-08:00 alternates L1, DM, L1 on M1
const b = ['06:30', '07:00', '07:30'].map(h => holder(slotAt(h), 'M1').join('/'));
check('b. 06:30-08:00 M1 alternates L1, DM, L1', b.join(',') === 'L1,DM,L1', b.join(','));

// c: 08:00-08:30 M1 and T1 by L1 and the DM only; L2's first cell is 08:30; nobody over 90
{
  const t = slotAt('08:00');
  const who = ids.filter(id => onPool(id, t)).sort().join(',');
  const l2first = Engine.fmt(ctx.slots[ctx.people[P('L2')].first].start);
  check('c. 08:00-08:30 M1+T1 by L1 and DM only; L2 first cell 08:30; nobody over 90',
    holder(t, 'M1').length === 1 && holder(t, 'T1').length === 1 && who === 'DM,L1' && l2first === '08:30' && !flags.breaches.length,
    `on: ${who}; L2 first ${l2first}`);
}

// d: 09:30-13:00 L1-L3 cycle MP -> TP -> off, DM off grid
const d = range('09:30', '13:00');
let dCycle = 0;
d.forEach((t, k) => {
  if (k === 0) return;
  const prevM = holder(d[k - 1], 'M1')[0], prevT = holder(d[k - 1], 'T1')[0];
  if (L(prevM, t) === 'T1' && !onPool(prevT, t)) dCycle++;
});
const dOk = d.every(t => !onPool('DM', t) && holder(t, 'M1').length === 1 && holder(t, 'T1').length === 1 &&
  ['L1', 'L2', 'L3'].filter(id => !onPool(id, t)).length === 1);
check('d. 09:30-13:00 L1-L3 cycle, DM off grid', dOk && dCycle === d.length - 1, `cycle steps ${dCycle}/${d.length - 1}`);

// e: 13:00-14:00 T1 every slot, others ISU
const e = range('13:00', '14:00');
check('e. 13:00-14:00 T1 covered, others on ISU', e.every(t => holder(t, 'T1').length === 1 &&
  ctx.req[t].present.filter(i => !ctx.people[i].dm).every(i => labels[i][t] === 'T1' || labels[i][t] === 'ISU')));

// f: 14:00-16:00 four positions, two lifeguards off, nobody four back to back
const f = range('14:00', '16:00');
let fMaxRun = 0;
lgs.forEach(id => { let r = 0; f.forEach(t => { r = onPool(id, t) ? r + 1 : 0; fMaxRun = Math.max(fMaxRun, r); }); });
check('f. 14:00-16:00 M1-M3+T1, two off, nobody 4 back to back',
  f.every(t => ctx.slots[t].len === 20 && ['M1', 'M2', 'M3', 'T1'].every(l => holder(t, l).length === 1) &&
    lgs.filter(id => !onPool(id, t)).length === 2 && !onPool('DM', t)) && fMaxRun <= 3);

// g: 16:00-17:00 L4, L5, L6, DM hold the four positions; L1-L3 gone
const g = range('16:00', '17:00');
check('g. 16:00-17:00 L4, L5, L6, DM on all four positions', g.every(t =>
  ['L4', 'L5', 'L6', 'DM'].every(id => onPool(id, t)) && ['L1', 'L2', 'L3'].every(id => L(id, t) == null)));

// h: 17:00-17:30 T1 covered, MP closed, others ISD
const h = slotAt('17:00');
check('h. 17:00-17:30 T1 covered, MP closed, lifeguards on ISD', holder(h, 'T1').length === 1 &&
  !ids.some(id => /^M/.test(L(id, h) || '')) &&
  ctx.req[h].present.filter(i => !ctx.people[i].dm).every(i => labels[i][h] === 'T1' || labels[i][h] === 'ISD'),
  'T1=' + holder(h, 'T1'));

// i: 17:30 M1 and T1 by L4-L6; L4 EOST where possible
const i = slotAt('17:30');
check('i. 17:30 M1+T1 by L4-L6, L4 EOST where possible', holder(i, 'M1').length === 1 && holder(i, 'T1').length === 1 &&
  holder(i, 'M1').concat(holder(i, 'T1')).every(id => ['L4', 'L5', 'L6'].includes(id)), 'L4=' + L('L4', i));

// j: 18:00-19:30 L5/L6 alternate on M1, DM off; EOST last cell where possible
const j = range('18:00', '19:30');
const jSeq = j.map(t => holder(t, 'M1').join('/'));
check('j. 18:00-19:30 L5/L6 alternate on M1, DM off; EOST last cell', jSeq.every((x, k) => ['L5', 'L6'].includes(x) && (k === 0 || x !== jSeq[k - 1])) &&
  j.every(t => !onPool('DM', t)) && L('L5', ctx.people[P('L5')].last) === 'EOST' && L('L6', ctx.people[P('L6')].last) === 'EOST',
  'M1: ' + jSeq.join(','));

// k: no same position twice in a row, except the T1 holder in a nobody-off slot and a (WO) lifeguard
//    on T1 in a W/O session; any other repeat is listed in the flags
const reps = [];
ids.forEach((id, pi) => ctx.slots.forEach((s, t) => {
  const l = L(id, t);
  if (!t || !isPool(l) || l !== L(id, t - 1)) return;
  if (l === 'T1' && ctx.req[t].nobodyOff) return;
  if (l === 'T1' && ctx.people[pi].wo && ctx.req[t].wo && ctx.req[t - 1].wo) return;
  reps.push(id);
}));
check('k. no same position twice in a row except T1 holder (nobody off) / (WO) on T1; others flagged',
  reps.every(id => flags.samePos.some(x => x.startsWith(id + ' '))), `${reps.length} other repeats, ${flags.samePos.length} flagged`);

// l: in any nobody-off slot, no pool exchange unless a DM with no position covers it (flagged);
//    the T1 holder never exceeds 90 minutes
{
  const bad = [];
  let swaps = 0;
  ctx.slots.forEach((s, t) => {
    if (!t || !ctx.req[t].nobodyOff) return;
    const mt = ids.filter(id => /^M/.test(L(id, t - 1) || '') && L(id, t) === 'T1');
    const tm = ids.filter(id => L(id, t - 1) === 'T1' && /^M/.test(L(id, t) || ''));
    if (!mt.length || !tm.length) return;
    const idle = ctx.people.some((p, i) => p.dm && p.present[t] && !isPool(labels[i][t]) && labels[i][t] !== 'break');
    if (idle && flags.swaps.some(x => x.includes('at ' + Engine.fmt(s.start)))) swaps++; else bad.push(Engine.fmt(s.start));
  });
  let t1Max = 0;
  ids.forEach(id => { let run = 0; ctx.slots.forEach((s, t) => { run = onPool(id, t) ? run + s.len : 0; if (L(id, t) === 'T1') t1Max = Math.max(t1Max, run); }); });
  check('l. nobody-off slots: no pool exchange unless DM covers (flagged); T1 holder <= 90', !bad.length && t1Max <= 90,
    `${swaps} DM-covered swaps, bad: ${bad.join(' ') || 'none'}; T1 holder max run ${t1Max} min`);
}

// m: no lifeguard run over 60 outside the party window (DM may take up to 2 extra slots to avoid one)
const over = [];
ctx.people.forEach((p, pi) => {
  if (p.dm) return;
  let run = 0;
  ctx.slots.forEach((s, t) => {
    if (!isPool(labels[pi][t])) { run = 0; return; }
    if (!s.party && run >= 60) over.push(p.id + '@' + Engine.fmt(s.start));
    run += s.len;
  });
});
check('m. no run over 60 outside the party window', over.length === 0, over.join(' '));

// n: cells outside a shift can be edited and are counted
{
  const L2 = labels.map(r => r.slice());
  const pi = P('L1'), before = flags.perPerson[pi].poolside;
  ['16:00', '16:20', '16:40', '17:00', '17:30'].forEach(hh => { L2[pi][slotAt(hh)] = 'M1'; });
  const f2 = Engine.analyse(ctx, L2);
  const added = f2.perPerson[pi].poolside - before;
  check('n. cells outside a shift are editable and counted', added === 120 && f2.extra.some(x => x.startsWith('L1 ')) &&
    f2.breaches.some(x => x.startsWith('L1 ')), `+${added} min poolside, extra-hours flag, breach detected`);
}

// o: MP accepts two windows and covers both
{
  const segs = JSON.stringify(ctx.mpSegs);
  const mpSlots = ctx.slots.map((s, t) => t).filter(t => (ctx.slots[t].start >= T('06:30') && ctx.slots[t].start < T('13:00')) ||
    (ctx.slots[t].start >= T('17:30') && ctx.slots[t].start < T('19:30')));
  check('o. MP "06:30-13:00, 17:30-19:30" = two windows, both covered', segs === JSON.stringify([[390, 780], [1050, 1170]]) &&
    mpSlots.every(t => holder(t, 'M1').length === 1), segs);
}

// p: weekday W/O session, one (WO) lifeguard + two others + DM
{
  const wIn = { dayType: 'weekday', centreOpen: '15:00', centreClose: '21:00', mpWindows: '15:00-21:00', tpWindows: '15:00-20:00',
    woSessions: '18:00-19:30', staffText: 'DM, 15:00, 21:00\nW1 (WO), 15:00, 21:00\nA1, 15:00, 21:00\nA2, 15:00, 21:00' };
  const w = Engine.run(wIn);
  const wi = w.ctx.people.findIndex(p => p.id === 'W1');
  const woSlots = w.ctx.req.map((r, t) => t).filter(t => w.ctx.req[t].wo);
  let run = 0, maxR = 0;
  w.ctx.slots.forEach((s, t) => { run = isPool(w.labels[wi][t]) ? run + s.len : 0; maxR = Math.max(maxR, run); });
  check('p. W/O: (WO) lifeguard holds T1 for the session, runs <= 90, nothing uncovered',
    woSlots.length > 0 && woSlots.every(t => w.labels[wi][t] === 'T1') && maxR <= 90 && !w.flags.uncovered.length && !w.flags.wo.length,
    `W1 longest run ${maxR} min`);
}

// q: editing a shift time updates flags without changing any other cell
{
  const L2 = labels.map(r => r.slice()), before = JSON.stringify(L2);
  const c2 = Engine.build(input);
  const pi = P('L2');
  const f1 = JSON.stringify(Engine.analyse(c2, L2));
  Engine.setShift(c2, pi, T('08:15'), T('15:30'));
  const f2 = Engine.analyse(c2, L2);
  check('q. editing a shift updates flags, no cell changes', JSON.stringify(L2) === before && JSON.stringify(f2) !== f1 &&
    f2.extra.some(x => x.startsWith('L2 ')), 'L2 08:15-16:15 -> 08:15-15:30');
}

// r: first cell at or after the listed start; 14:10 in the party window -> 14:20; TP 08:15 -> T1 at 08:00
{
  const late = ctx.people.filter(p => ctx.slots[p.first].start < p.start).map(p => p.id);
  const c2 = Engine.build(input);
  const k = c2.people.findIndex(p => p.id === 'L5');
  Engine.setShift(c2, k, T('14:10'), T('20:30'));
  const first1410 = Engine.fmt(c2.slots[c2.people[k].first].start);
  const t1at0800 = holder(slotAt('08:00'), 'T1').length === 1 && ctx.req[slotAt('08:00')].tReq === 1;
  check('r. first cells at/after start; 14:10 -> 14:20; TP 08:15 gives T1 at 08:00', !late.length && first1410 === '14:20' && t1at0800,
    `early: ${late.join(',') || 'none'}; 14:10 start -> ${first1410}`);
}

(async () => {
  // s, t: browser checks (headless Chromium via Playwright, if available)
  let pw = null;
  for (const m of ['playwright', '/opt/node22/lib/node_modules/playwright']) { try { pw = require(m); break; } catch (e) { /* try next */ } }
  if (!pw) {
    check('s. printed output = title, key and matrix only', false, 'SKIPPED: playwright not installed');
    check('t. no network requests or external resources', false, 'SKIPPED: playwright not installed');
  } else {
    const browser = await pw.chromium.launch();
    const page = await browser.newPage();
    const fileUrl = 'file://' + path.join(__dirname, '..', 'matrix.html');
    const requests = [];
    page.on('request', r => { if (r.url() !== fileUrl) requests.push(r.url()); });
    await page.goto(fileUrl);
    await page.waitForSelector('table.matrix');
    await page.emulateMedia({ media: 'print' });
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    const shown = await page.evaluate(() => {
      const vis = el => el && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
      const out = [];
      document.querySelectorAll('body *').forEach(el => {
        if (!vis(el) || el.closest('#printTitle, #key, table.matrix')) return;
        if (el.querySelector('#printTitle, #key, table.matrix')) return;  // containers of the printed parts
        if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') return;
        out.push(el.tagName + (el.id ? '#' + el.id : '') + (el.className ? '.' + el.className : ''));
      });
      const btnInTable = Array.from(document.querySelectorAll('table.matrix button')).filter(vis).length;
      return { extra: out, btnInTable, title: document.getElementById('printTitle').innerText,
               key: vis(document.getElementById('key')), table: vis(document.querySelector('table.matrix')) };
    });
    const pdf = await page.pdf({ landscape: true, format: 'A4' });
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
    check('s. printed output = title, key and matrix only', !shown.extra.length && !shown.btnInTable && shown.title === 'Saturday' &&
      shown.key && shown.table && pages === 1,
      `title "${shown.title}", other visible: ${shown.extra.join(',') || 'none'}, buttons in matrix: ${shown.btnInTable}, pages: ${pages}`);
    const externalRefs = (html.match(/(?:src|href)\s*=\s*["'](?!#)[^"']+|url\(\s*["']?(?!data:)[^)"']+|https?:\/\/[^\s"'<>)]+/gi) || []);
    check('t. no network requests or external resources', !requests.length && !externalRefs.length,
      `requests: ${requests.join(', ') || 'none'}; external references in file: ${externalRefs.join(', ') || 'none'}`);
    await browser.close();
  }

  console.log('');
  results.forEach(r => console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? '  [' + r.detail + ']' : ''}`));
  process.exitCode = results.some(r => !r.ok) ? 1 : 0;
})();
