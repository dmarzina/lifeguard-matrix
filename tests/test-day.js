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
// Matrices printed: the batch-4 weekday test; set ALL=1 to also print the TEST DAY and test 2.
const SHOW_ALL = !!process.env.ALL;
if (SHOW_ALL) { console.log('TEST DAY'); console.log(Engine.textMatrix(ctx, labels, flags)); }

// TEST 2: the TEST DAY with L2 08:15-17:00 and L3 09:30-16:30 (parties 14:00, 15:00, 16:00)
const input2 = Object.assign({}, input, {
  staffText: 'DM, 06:00, 20:30\nL1, 06:00, 16:00\nL2, 08:15, 17:00\nL3, 09:30, 16:30\nL4, 13:00, 18:00\nL5, 14:00, 20:30\nL6, 14:00, 20:30'
});
const res2 = Engine.run(input2);
if (SHOW_ALL) { console.log('\nTEST 2: L2 08:15-17:00, L3 09:30-16:30'); console.log(Engine.textMatrix(res2.ctx, res2.labels, res2.flags)); }

// TEST 3 (batch 4): weekday, TP 12:00-13:00 and 15:30-20:30, W/O 19:30-20:30, two (WO) lifeguards
const input3 = { dayType: 'monday', centreOpen: '05:00', centreClose: '22:30', mpWindows: '05:15-21:30',
  tpWindows: '12:00-13:00, 15:30-20:30', woSessions: '19:30-20:30',
  staffText: 'DM, 06:00, 20:30\nL1, 05:00, 14:00\nL2, 09:00, 17:00\nL3, 14:00, 22:30\nL4 (WO), 17:00, 22:00\nL5 (WO), 18:00, 21:30' };
const res3 = Engine.run(input3);
if (SHOW_ALL) { console.log('\nTEST 3: weekday, W/O 19:30-20:30'); console.log(Engine.textMatrix(res3.ctx, res3.labels, res3.flags)); }

// TEST 4 (batch 5): Tuesday, both styles
const input4 = { dayType: 'tuesday', centreOpen: '05:00', centreClose: '22:30', mpWindows: '05:15-21:30',
  tpWindows: '7:30-9:30, 10:30-13:00, 14:30-15:00', woSessions: '',
  staffText: 'DM, 05:00, 22:30\nL1, 05:00, 14:00\nL2, 08:00, 13:30\nL3, 14:00, 22:30\nL4, 14:00, 17:30\nL5, 16:00, 21:00' };
const both4 = Engine.runBoth(input4);
if (SHOW_ALL) ['smooth', 'lean'].forEach(st => {
  const r = both4[st];
  console.log('\nTEST 4 (Tuesday): ' + r.style);
  console.log(Engine.textMatrix(r.ctx, r.labels, r.flags));
});

// TEST 5 (batch 6): understaffed weekday -> shortage and cover options
const input5 = { dayType: 'wednesday', centreOpen: '05:00', centreClose: '22:30', mpWindows: '05:15-21:30', tpWindows: '12:00-21:30',
  woSessions: '', staffText: 'DM, 06:00, 20:30\nL1, 05:00, 14:00\nL2, 14:00, 22:30' };
const cov = Engine.coverOptions(input5, { minLen: 120, maxCovers: 3, timeLimit: 2000 });
const shiftsOf = x => x.covers.map((c, i) => 'COVER ' + (i + 1) + ' ' + Engine.fmt(c.start) + '-' + Engine.fmt(c.end)).join(', ');
if (SHOW_ALL) { console.log('\nTEST 5 (understaffed weekday)\nShortage:'); cov.shortage.items.forEach(x => console.log('  ' + x)); }
const applied = {};
[['A', false], ['B', true]].forEach(([k, em]) => {
  const x = cov[k];
  if (SHOW_ALL) console.log(`\nUnderstaffed weekday + Option ${k} (${em ? 'emergency' : 'normal'} DM rules): ${shiftsOf(x)}`);
  applied[k] = Engine.run(Engine.withCovers(Object.assign({}, input5, { emergencyDM: em }), x.covers.map(c => [c.start, c.end])));
  if (SHOW_ALL) console.log(Engine.textMatrix(applied[k].ctx, applied[k].labels, applied[k].flags));
});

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

// i: 17:30 M1 and T1 by L4-L6 (L4 finishes before the last pool close, so no EOST)
const i = slotAt('17:30');
check('i. 17:30 M1+T1 by L4-L6', holder(i, 'M1').length === 1 && holder(i, 'T1').length === 1 &&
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
  if (l === 'T1' && Engine.nobodyOffAt(ctx, labels, t)) return;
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
    if (!t || !Engine.nobodyOffAt(ctx, labels, t)) return;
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

// u: test 2: nobody on the same pool > 60 min unless flagged; 16:00-17:00 has 1 to 3 DM slots
{
  const c2 = res2.ctx, L2 = res2.labels, f2 = res2.flags;
  const unflagged = [];
  c2.people.forEach((p, pi) => {
    let pool = null, run = 0;
    c2.slots.forEach((s, t) => {
      const l = L2[pi][t], pl = l === 'T1' ? 'T' : (/^M\d$/.test(l || '') ? 'M' : null);
      run = pl && pl === pool ? run + s.len : (pl ? s.len : 0);
      pool = pl;
      if (run > 60 && !f2.samePool.some(x => x.startsWith(p.id + ' '))) unflagged.push(p.id + '@' + Engine.fmt(s.start));
    });
  });
  const dmi = c2.people.findIndex(p => p.dm);
  const win = c2.slots.map((s, t) => t).filter(t => c2.slots[t].start >= T('16:00') && c2.slots[t].start < T('17:00'));
  const dmSlots = win.filter(t => isPool(L2[dmi][t])).length;
  check('u. test 2: no same pool > 60 min unless flagged; 16:00-17:00 has 1-3 DM slots',
    !unflagged.length && dmSlots >= 1 && dmSlots <= 3 && !f2.uncovered.length && !f2.breaches.length,
    `unflagged: ${unflagged.join(' ') || 'none'}; DM slots 16:00-17:00: ${dmSlots}; flagged runs: ${f2.samePool.length}`);
}

// v: ISU and ISD never exceed 60 min; the rest of a longer gap is blank
{
  const longIn = Object.assign({}, input, { mpWindows: '06:30-19:30', mpPartyClose: '12:30', mpReopen: '18:30' });
  const lr = Engine.run(longIn);
  const problems = [];
  [[res.ctx, res.labels, 'test 1'], [res2.ctx, res2.labels, 'test 2'], [lr.ctx, lr.labels, 'long gaps']].forEach(([c, Ls, name]) => {
    Ls.forEach((row, pi) => {
      let run = 0, task = null;
      c.slots.forEach((s, t) => {
        const l = row[t];
        if (l === 'ISU' || l === 'ISD') { run = l === task ? run + s.len : s.len; task = l; if (run > 60) problems.push(name + ' ' + c.people[pi].id + ' ' + l + ' > 60'); }
        else { run = 0; task = null; }
      });
    });
  });
  // in the long-gap day: 13:30-14:00 (after 60 min of ISU) and 18:00-18:30 (after 60 min of ISD) are blank for non-T1 lifeguards
  const blankAt = hh => { const t = lr.ctx.slots.findIndex(s => s.start === T(hh));
    return lr.ctx.req[t].present.filter(i => !lr.ctx.people[i].dm && lr.labels[i][t] !== 'T1').every(i => lr.labels[i][t] === ''); };
  const isuAt = hh => { const t = lr.ctx.slots.findIndex(s => s.start === T(hh)); return lr.ctx.req[t].task; };
  check('v. ISU and ISD never exceed 60 min; rest of a longer gap blank', !problems.length && isuAt('12:30') === 'ISU' &&
    isuAt('13:00') === 'ISU' && blankAt('13:30') && isuAt('17:00') === 'ISD' && isuAt('17:30') === 'ISD' && blankAt('18:00'),
    `long gaps: ISU 12:30-13:30, 13:30 blank; ISD 17:00-18:00, 18:00 blank; problems: ${problems.join(', ') || 'none'}`);
}

// w: EOST only in the last cell of closers (shift ends at or after the last pool close); none for others or the DM
function eostProblems(c, Ls, f) {
  const out = [];
  c.people.forEach((p, pi) => Ls[pi].forEach((l, t) => {
    if (l === 'EOST' && !(p.closer && t === p.last)) out.push(p.id + '@' + Engine.fmt(c.slots[t].start));
  }));
  c.people.forEach((p, pi) => {
    if (p.closer && Ls[pi][p.last] !== 'EOST' && !f.noEost.some(x => x.startsWith(p.id + ' '))) out.push(p.id + ' closer without EOST, not flagged');
  });
  return out;
}
{
  const pr = eostProblems(ctx, labels, flags).concat(eostProblems(res2.ctx, res2.labels, res2.flags));
  const closers = ctx.people.filter(p => p.closer).map(p => p.id).join(',');
  check('w. EOST only in closers\' last cell; none for early finishers or the DM', !pr.length && closers === 'L5,L6',
    `last pool close ${Engine.fmt(ctx.lastClose)}; closers ${closers}; problems: ${pr.join(' ') || 'none'}`);
}

// x (engine part): weekday, closer finishing 22:30 gets EOST in their last cell
const wkIn = { dayType: 'monday', centreOpen: '05:00', centreClose: '22:30', mpWindows: '05:15-21:30', tpWindows: '',
  staffText: 'DM, 05:00, 22:30\nA1, 05:00, 13:30\nA2, 05:00, 13:30\nA3, 13:30, 22:30\nA4, 13:30, 22:30' };
const wk = Engine.run(wkIn);
const wkCloser = wk.ctx.people.filter(p => p.closer);
const xEngine = wkCloser.length === 2 && wkCloser.every(p => wk.labels[wk.ctx.people.indexOf(p)][p.last] === 'EOST') &&
  !eostProblems(wk.ctx, wk.labels, wk.flags).length && !wk.flags.uncovered.length;

// y: the DM takes at most one slot between 12:00 and 13:00
{
  const c3 = res3.ctx, dmi = c3.people.findIndex(p => p.dm);
  const win = c3.slots.map((s, t) => t).filter(t => c3.slots[t].start >= T('12:00') && c3.slots[t].start < T('13:00'));
  const n = win.filter(t => isPool(res3.labels[dmi][t])).length;
  check('y. DM takes at most one slot 12:00-13:00', n <= 1 && !res3.flags.uncovered.length && !res3.flags.breaches.length, `DM slots: ${n}`);
}
// z: the W/O session parses with no error; a (WO) person holds T1 for all of 19:30-20:30
{
  const c3 = res3.ctx;
  const win = c3.slots.map((s, t) => t).filter(t => c3.slots[t].start >= T('19:30') && c3.slots[t].start < T('20:30'));
  const holders = win.map(t => { const i = c3.people.findIndex((p, k) => res3.labels[k][t] === 'T1'); return i < 0 ? 'none' : c3.people[i].id + (c3.people[i].wo ? '(WO)' : ''); });
  const bad = Engine.run(Object.assign({}, input3, { woSessions: '19:30' }));
  check('z. W/O parses with no error; (WO) person on T1 all of 19:30-20:30', !res3.errors.length && win.every(t => c3.req[t].wo) &&
    holders.every(h => h.endsWith('(WO)')) && !res3.flags.wo.length && bad.ctx.woError && !bad.ctx.woWins.length,
    `T1: ${holders.join(', ')}; bad entry "19:30" -> hint, no W/O session`);
}

// Batch 5 checks on both styles
{
  const at = (r, id, hh) => { const t = r.ctx.slots.findIndex(s => s.start === T(hh)); const i = r.ctx.people.findIndex(p => p.id === id); return r.labels[i][t]; };
  const styles = ['smooth', 'lean'].map(st => both4[st]);
  // aa: T1 only inside 07:30-09:30, 10:30-13:00, 14:30-15:00 (both styles)
  const inTP = s => (s.start >= T('07:30') && s.start < T('09:30')) || (s.start >= T('10:30') && s.start < T('13:00')) || (s.start >= T('14:30') && s.start < T('15:00'));
  const aaBad = [];
  styles.forEach(r => r.labels.forEach((row, i) => row.forEach((l, t) => { if (l === 'T1' && !inTP(r.ctx.slots[t])) aaBad.push(r.ctx.people[i].id + '@' + Engine.fmt(r.ctx.slots[t].start)); })));
  const tpCovered = styles.every(r => r.ctx.slots.every((s, t) => !inTP(s) || r.labels.some(row => row[t] === 'T1')));
  check('aa. T1 only in 07:30-09:30, 10:30-13:00, 14:30-15:00 (both styles)', !aaBad.length && tpCovered && styles.every(r => !r.errors.length),
    `outside: ${aaBad.join(' ') || 'none'}; every TP slot covered: ${tpCovered}`);
  // bb: L4 on a position at 14:30, DM off at 14:30 (both styles)
  check('bb. L4 on a position at 14:30, DM off at 14:30 (both styles)', styles.every(r => isPool(at(r, 'L4', '14:30')) && !isPool(at(r, 'DM', '14:30'))),
    styles.map(r => r.style.split(' ')[0] + ': L4=' + at(r, 'L4', '14:30') + ' DM=' + (at(r, 'DM', '14:30') || '-')).join('; '));
  // cc: L1's last cell (13:30) is M1, DM off at 13:30 (both styles)
  check('cc. L1 last cell 13:30 is M1, DM off at 13:30 (both styles)', styles.every(r => at(r, 'L1', '13:30') === 'M1' && !isPool(at(r, 'DM', '13:30')) &&
    r.ctx.slots[r.ctx.people.find(p => p.id === 'L1').last].start === T('13:30')),
    styles.map(r => r.style.split(' ')[0] + ': L1=' + at(r, 'L1', '13:30') + ' DM=' + (at(r, 'DM', '13:30') || '-')).join('; '));
  // dd: Smooth has no same-position doubles unless listed in the flags
  const sm = both4.smooth, dd = [];
  sm.labels.forEach((row, i) => row.forEach((l, t) => {
    if (!t || !isPool(l) || l !== row[t - 1]) return;
    if (l === 'T1' && Engine.nobodyOffAt(sm.ctx, sm.labels, t)) return;   // T1 holder stays while nobody is off (k)
    if (!sm.flags.samePos.some(x => x.startsWith(sm.ctx.people[i].id + ' '))) dd.push(sm.ctx.people[i].id + '@' + Engine.fmt(sm.ctx.slots[t].start));
  }));
  check('dd. Smooth: no same-position doubles unless flagged', !dd.length, `unflagged: ${dd.join(' ') || 'none'}; flagged: ${sm.flags.samePos.length}`);
  // ee (engine part): each summary matches its matrix, recomputed here independently
  const recount = r => {
    let dm = 0, tri = 0, dbl = 0, longest = 0; const idle = [];
    r.ctx.people.forEach((p, i) => {
      const row = r.labels[i]; let run = 0, id = 0, mx = 0;
      row.forEach((l, t) => {
        if (isPool(l)) { if (p.dm) dm++; run += r.ctx.slots[t].len; longest = Math.max(longest, run);
          if (t && row[t - 1] === l) dbl++;
          const pool = x => x === 'T1' ? 'T' : 'M';
          if (t > 1 && isPool(row[t - 1]) && isPool(row[t - 2]) && pool(row[t - 2]) === pool(l) && pool(row[t - 1]) !== pool(l)) tri++;
        } else run = 0;
        if (!p.dm && p.present[t] && l === '' && r.ctx.req[t].total) { id += r.ctx.slots[t].len; mx = Math.max(mx, id); } else id = 0;
      });
      if (!p.dm) idle.push(p.id + ' ' + mx);
    });
    return { dm, tri, dbl, longest, idle: idle.join(', ') };
  };
  global.eeEngine = styles.map(r => { const c = recount(r), sm2 = r.flags.summary;
    return c.dm === sm2.dmSlots && c.tri === sm2.triples && c.dbl === sm2.doubles && c.longest === sm2.longestRun &&
      r.flags.summary.text.endsWith('longest idle: ' + c.idle); }).every(Boolean);
  global.eeText = styles.map(r => r.style.split(' ')[0] + ': ' + r.flags.summary.text).join(' | ');
}

// Lowest cover hours found (normal rules should be near 9.5 h: one cover about 12:00-21:30)
{
  const fmtRuns = x => x.dmRuns.map(r => Engine.fmt(r.start) + '-' + Engine.fmt(r.end) + ' (' + r.min + ')').join(', ');
  if (SHOW_ALL) console.log(`\nUnderstaffed weekday: lowest cover hours found: A ${cov.A.hours} h (${shiftsOf(cov.A)}), B ${cov.B.hours} h (${shiftsOf(cov.B)}); search ${cov.ms} ms${cov.timedOut ? ' (time limit hit)' : ''}`);
  if (SHOW_ALL) console.log(`Option B DM runs: ${fmtRuns(cov.B)}`);
  if (cov.A.hours > 11) {
    const probe = Engine.run(Engine.withCovers(input5, [[T('12:00'), T('21:30')]]));
    console.log('Above 11 h. A single cover 12:00-21:30 is blocked by: ' + (probe.flags.breaches.concat(probe.flags.uncovered).join('; ') || 'nothing (search missed it)'));
  }
}

// TEST 6 (batch 9): cover option menu. COVER_DAY can be replaced by any day with a shortage.
const COVER_DAY = input5;
function optionTable(minLen) {
  const o = Engine.coverOptions(COVER_DAY, { minLen, maxCovers: 3, timeLimit: 2000 });
  const sh = x => x.o.covers.map((c, i) => 'COVER ' + (i + 1) + ' ' + Engine.fmt(c.start) + '-' + Engine.fmt(c.end)).join(', ') || 'none';
  console.log(`\nCOVER OPTIONS (minimum cover shift ${minLen} min; hours uncovered before cover ${o.hoursUncoveredBefore} h; search ${o.ms} ms${o.timedOut ? ', time limit hit' : ''})`);
  console.log('  No cover (DM only): ' + (o.none.items.join('; ') || 'nothing uncovered'));
  o.options.forEach(x => {
    console.log(`  ${x.label}: ${sh(x)} | ${x.o.hours} h | ${x.o.people} people | DM ${x.o.dmTotal} min, longest ${x.o.dmLongest} | longest lifeguard run ${x.o.lgLongest} | ${x.tradeoff}`);
    x.o.covers.forEach((c, i) => console.log(`      COVER ${i + 1} ${Engine.fmt(c.start)}-${Engine.fmt(c.end)} why: ${x.o.why[i]}`));
    console.log(`      hours check: ${x.o.hoursCheck}`);
  });
  if (o.severalNeeded) console.log(`  Several cover people needed: at least ${o.minPeople}`);
  console.log('  Merged: ' + (o.merged.join('; ') || 'none'));
  return o;
}
const menu = optionTable(120);
{
  const minH = menu.options.find(x => x.key === 'normal');
  check('ss. no option has more hours than fewest-hours (normal) unless its trade-off says why',
    menu.options.every(x => x.o.hours <= menu.A.hours || /more hours/.test(x.tradeoff)), `fewest normal: ${menu.A.hours} h`);
  check('tt. emergency option hours <= normal option hours', menu.B.hours <= menu.A.hours, `normal ${menu.A.hours} h, emergency ${menu.B.hours} h`);
  const bad = menu.options.filter(x => {
    const r = Engine.run(Engine.withCovers(Object.assign({}, COVER_DAY, { emergencyDM: x.o.emergencyDM }), x.o.covers.map(c => [c.start, c.end])));
    return r.flags.uncovered.length || r.flags.breaches.length;
  }).map(x => x.label);
  check('uu. every listed option clears every uncovered slot and 90-minute breach when applied', !bad.length && menu.options.length > 0,
    `${menu.options.length} options; failing: ${bad.join(', ') || 'none'}`);
  const menu60 = optionTable(60);
  check('vv. minimum cover shift 60: re-run, hours printed above', menu60.options.length > 0 && menu60.A.hours <= menu.A.hours,
    `normal ${menu60.A.hours} h, emergency ${menu60.B.hours} h (was ${menu.A.hours} / ${menu.B.hours} at 120)`);
}

// ww-zz: baseline-first cover, pruning
function coverChecks(day, o) {
  const issues = { ww: [], xx: [], yy: [] };
  o.options.forEach(x => {
    const inX = Object.assign({}, day, { emergencyDM: x.o.emergencyDM, dmHeavy: x.o.dmHeavy });
    const wins = Engine.problemWindows(Engine.run(inX));          // what the no-cover baseline cannot handle
    // ww: needed spans inside the baseline's problem windows; anything beyond is shown padding
    x.o.neededSpans.forEach(c => { if (!wins.some(w => w[0] <= c[0] && c[1] <= w[1])) issues.ww.push(x.label + ' ' + Engine.fmt(c[0]) + '-' + Engine.fmt(c[1])); });
    const pad = x.o.hours - x.o.neededSpans.reduce((h, c) => h + (c[1] - c[0]), 0) / 60;
    if (pad > 0 && !/bought .* to cover .* needed/.test(x.o.hoursCheck)) issues.ww.push(x.label + ' padding not shown');
    // xx: removing any cover shift breaks something
    x.o.covers.forEach((c, i) => {
      const others = x.o.covers.filter((_, k) => k !== i).map(cv => [cv.start, cv.end]);
      const r = Engine.run(Engine.withCovers(inX, others));
      if (!r.flags.uncovered.length && !r.flags.breaches.length) issues.xx.push(x.label + ' COVER ' + (i + 1));
    });
    if (x.o.emergencyDM && x.o.hours > o.A.hours) issues.yy.push(x.label + ' ' + x.o.hours + ' h');
  });
  return issues;
}
{
  const dmAllDay = Object.assign({}, input5, { staffText: 'DM, 05:00, 22:30\nL1, 05:00, 14:00\nL2, 14:00, 22:30' });
  const oz = Engine.coverOptions(dmAllDay, { minLen: 120, maxCovers: 3, timeLimit: 2000 });
  const c1 = coverChecks(COVER_DAY, menu), c2 = coverChecks(dmAllDay, oz);
  check('ww. no cover shift over a stretch the no-cover baseline covers (apart from shown padding)', !c1.ww.length && !c2.ww.length, c1.ww.concat(c2.ww).join(', ') || 'none');
  check('xx. removing any cover shift from any option causes an uncovered slot or breach', !c1.xx.length && !c2.xx.length, c1.xx.concat(c2.xx).join(', ') || 'every shift is needed');
  check('yy. emergency options: cover hours <= normal-rules option', !c1.yy.length && !c2.yy.length,
    `understaffed: normal ${menu.A.hours} h, emergency ${menu.B.hours} h; DM all day: normal ${oz.A.hours} h, emergency ${oz.B.hours} h`);
  const morning = oz.options.filter(x => x.o.covers.some(c => c.start < T('12:00'))).map(x => x.label);
  check('zz. weekday with DM all day: no cover in the morning', !morning.length,
    oz.options.map(x => x.label.split(' (')[0] + ': ' + x.o.covers.map(c => Engine.fmt(c.start) + '-' + Engine.fmt(c.end)).join(', ')).join('; '));
}

// ff-kk: cover options
{
  const dmRuns = r => {   // DM runs (minutes) and the off minutes before each next run
    const out = []; r.ctx.people.forEach((p, i) => { if (!p.dm) return;
      let run = 0, off = -1;
      r.labels[i].forEach((l, t) => {
        if (isPool(l)) { if (!run) out.push({ offBefore: off }); run += r.ctx.slots[t].len; out[out.length - 1].len = run; off = -1; }
        else { if (run || off >= 0) off = (off < 0 ? 0 : off) + r.ctx.slots[t].len; run = 0; }
      });
    }); return out; };
  const clean = r => !r.flags.uncovered.length && !r.flags.breaches.length;
  check('ff. applying either option: zero uncovered, zero 90-minute breaches', clean(applied.A) && clean(applied.B),
    `A: ${applied.A.flags.uncovered.length} uncovered / ${applied.A.flags.breaches.length} breaches; B: ${applied.B.flags.uncovered.length} / ${applied.B.flags.breaches.length}`);
  const sumH = x => x.covers.reduce((h, c) => h + (c.end - c.start), 0) / 60;
  check('gg. extra hours shown = sum of cover shift lengths', cov.A.hours === sumH(cov.A) && cov.B.hours === sumH(cov.B), `A ${cov.A.hours} h, B ${cov.B.hours} h`);
  check('hh. Option B uses no more extra hours than Option A', cov.B.hours <= cov.A.hours, `A ${cov.A.hours} h, B ${cov.B.hours} h`);
  const runsB = dmRuns(applied.B);
  check('ii. Option B: DM runs <= 120 min, at least one slot off before each next run', runsB.every(x => x.len <= 120 && (x.offBefore < 0 || x.offBefore >= 20)),
    `DM runs: ${runsB.map(x => x.len).join(', ') || 'none'}`);
  // jj: emergency mode off: no DM run longer than 90 (base day, Option A, and every earlier test day)
  const runsOff = [cov.A.result, applied.A, res, res2, res3, both4.smooth, both4.lean].map(dmRuns).flat();
  check('jj. emergency off: no DM run over 90 min', runsOff.every(x => x.len <= 90), `longest DM run ${Math.max(...runsOff.map(x => x.len))} min`);
  // kk (engine part): Tuesday test has no shortage and the matrix is unchanged by the cover step
  const cov4 = Engine.coverOptions(input4, {});
  global.kkEngine = !cov4.needed && JSON.stringify(Engine.run(input4).labels) === JSON.stringify(both4.smooth.labels);
  global.kkTime = cov.ms;
}

// ll-nn: clean relief chains
{
  const runs = [['TEST DAY', res], ['Option A', applied.A], ['Option B', applied.B]];
  const loops = r => {   // closed loops of moves (positions exchanged), per slot change
    const out = [];
    for (let t = 1; t < r.ctx.slots.length; t++) {
      const next = {}, who = {};
      r.ctx.people.forEach((p, i) => { const a = r.labels[i][t - 1], b = r.labels[i][t];
        if (isPool(a) && isPool(b) && a !== b) { next[a] = b; who[a] = p.id; } });
      Object.keys(next).forEach(q => { let x = q, n = 0; while (next[x] && n < 9) { x = next[x]; n++; if (x === q) { out.push({ t, n, hasT: q === 'T1' || JSON.stringify(next).includes('"T1"') }); break; } } });
    }
    return out;
  };
  const llBad = [];
  runs.forEach(([name, r]) => {
    loops(r).forEach(L => { if (!Engine.nobodyOffAt(r.ctx, r.labels, L.t)) llBad.push(name + ' ' + Engine.fmt(r.ctx.slots[L.t].start)); });
    if (r.flags.uncovered.length) llBad.push(name + ' empty position');
  });
  check('ll. every slot change with someone off is a valid chain, no empty position', !llBad.length, `problems: ${llBad.join(', ') || 'none'}`);

  const win = range('16:00', '17:00'), t1 = win.map(t => holder(t, 'T1')[0]);
  const mHolders = ids.filter(id => /^M/.test(L(id, win[0]) || ''));
  const rot = mHolders.every(id => win.every((t, k) => !k || (/^M/.test(L(id, t) || '') && L(id, t) !== L(id, win[k - 1]))));
  const nr = flags.noRelief.filter(x => /16:00-17:00/.test(x));
  check('mm. 16:00-17:00: T1 holder unchanged, M positions rotate, one "No relief available" line', new Set(t1).size === 1 && rot && nr.length === 1 &&
    flags.noRelief.filter(x => /1[67]:\d\d/.test(x)).length === 1,
    `T1 ${t1.join(',')}; M: ${mHolders.map(id => id + ' ' + win.map(t => L(id, t)).join('>')).join('; ')}; flags: ${flags.noRelief.join(' | ')}`);

  check('nn. validation list empty on both tests', runs.every(([n, r]) => !r.flags.chain.length),
    runs.map(([n, r]) => n + ': ' + (r.flags.chain.length ? r.flags.chain.join('; ') : 'empty')).join(' | '));
}

(async () => {
  // s, t: browser checks (headless Chromium via Playwright, if available)
  let pw = null;
  for (const m of ['playwright', '/opt/node22/lib/node_modules/playwright']) { try { pw = require(m); break; } catch (e) { /* try next */ } }
  if (!pw) {
    check('s. printed output = title, key and matrix only', false, 'SKIPPED: playwright not installed');
    check('t. no network requests or external resources', false, 'SKIPPED: playwright not installed');
    check('x. weekday closer EOST; presets save/restore without staff', false, 'SKIPPED: playwright not installed');
    check('ee. each tab\'s summary line matches its matrix', false, 'SKIPPED: playwright not installed');
    check('kk. no shortage: Cover needed says nothing needed', false, 'SKIPPED: playwright not installed');
  } else {
    const browser = await pw.chromium.launch();
    const page = await browser.newPage();
    const fileUrl = 'file://' + path.join(__dirname, '..', 'matrix.html');
    const requests = [];
    page.on('request', r => { if (r.url() !== fileUrl) requests.push(r.url()); });
    await page.goto(fileUrl);
    // start state: today's day selected, staff box empty, no matrix yet
    const start = await page.evaluate(() => ({ day: document.getElementById('dayType').value, staff: document.getElementById('staffText').value,
      table: !!document.querySelector('table.matrix') }));
    const today = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][new Date().getDay()];

    // x (browser part): save Monday times, switch days, come back, reset; staff never stored
    await page.selectOption('#dayType', 'monday');
    await page.fill('#staffText', 'ZZ, 09:00, 17:00');
    await page.fill('#centreOpen', '05:30');
    await page.fill('#mpWindows', '05:45-21:00');
    await page.click('#saveDefaults');
    await page.selectOption('#dayType', 'tuesday');
    const tue = await page.inputValue('#centreOpen');
    await page.selectOption('#dayType', 'monday');
    const monSaved = [await page.inputValue('#centreOpen'), await page.inputValue('#mpWindows')];
    const stored = await page.evaluate(() => Object.keys(localStorage).map(k => k + '=' + localStorage.getItem(k)).join(' | '));
    await page.click('#resetDefaults');
    const monReset = [await page.inputValue('#centreOpen'), await page.inputValue('#mpWindows')];
    const xBrowser = tue === '05:00' && monSaved.join() === '05:30,05:45-21:00' && monReset.join() === '05:00,05:15-21:30' &&
      !/ZZ|09:00|17:00|staff/i.test(stored);
    check('x. weekday closer EOST; presets save/restore without staff', xEngine && xBrowser,
      `closers ${wkCloser.map(p => p.id + ' last=' + wk.labels[wk.ctx.people.indexOf(p)][p.last]).join(', ')}; saved Mon ${monSaved.join(' ')}, ` +
      `Tue ${tue}, after reset ${monReset.join(' ')}; stored: ${stored || 'nothing'}`);

    // ee (browser part): enter the Tuesday test, check both tabs' summary lines against the shown matrix
    await page.selectOption('#dayType', 'tuesday');
    for (const [k, v] of Object.entries({ centreOpen: '05:00', centreClose: '22:30', mpWindows: '05:15-21:30', tpWindows: '7:30-9:30, 10:30-13:00, 14:30-15:00', woSessions: '' })) await page.fill('#' + k, v);
    await page.fill('#staffText', input4.staffText);
    await page.click('#buildBtn');
    await page.waitForSelector('table.matrix');
    const tabCheck = [];
    for (const st of ['smooth', 'lean']) {
      await page.click('#tabs .tab[data-style="' + st + '"]');
      const shown = await page.evaluate(() => {
        const rows = Array.from(document.querySelectorAll('table.matrix tbody tr')).filter(tr => !tr.classList.contains('unc'));
        return { summary: document.getElementById('summary').textContent,
                 dm: rows.filter(tr => tr.querySelector('input.fdm').checked).map(tr => Array.from(tr.querySelectorAll('td.cell')).filter(td => /^(M\d|T1)/.test(td.textContent)).length).reduce((a, b) => a + b, 0) };
      });
      const expected = both4[st].flags.summary.text;
      tabCheck.push(shown.summary === expected && new RegExp('DM slots ' + shown.dm + ' ').test(shown.summary));
    }
    check('ee. each tab\'s summary line matches its matrix', global.eeEngine && tabCheck.every(Boolean), global.eeText);
    await page.click('#tabs .tab[data-style="smooth"]');
    const panel = await page.textContent('#coverPanel');
    const cellsShown = await page.$$eval('td.cell[data-p]', tds => tds.map(td => td.textContent).join('|'));
    const cellsExpected = both4.smooth.labels.map((row, i) => row.map((l, t) => l && !both4.smooth.ctx.people[i].present[t] ? l + '+' : (l || ''))).flat().join('|');
    check('kk. no shortage (Tuesday): Cover needed says nothing needed, matrix unchanged', global.kkEngine && /Nothing needed/.test(panel) && cellsShown === cellsExpected,
      `panel: "${panel.replace(/\s+/g, ' ').trim()}"; cover search on test 5 took ${global.kkTime} ms`);

    // s: load the example day (wait for its rebuild), then print
    await page.click('#loadExample');
    await page.waitForFunction(() => document.getElementById('printTitle').textContent === 'Saturday' && document.querySelector('table.matrix'));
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
    check('   start state: today\'s day, empty staff box, no matrix', start.day === today && start.staff === '' && !start.table,
      `day ${start.day}, staff "${start.staff}", matrix ${start.table}`);
    await browser.close();
  }

  console.log('');
  results.forEach(r => console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? '  [' + r.detail + ']' : ''}`));
  process.exitCode = results.some(r => !r.ok) ? 1 : 0;
})();
