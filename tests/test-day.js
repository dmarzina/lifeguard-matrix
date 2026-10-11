// Runs the TEST DAY through the engine inside matrix.html and checks the acceptance checks.
// Usage: node tests/test-day.js
'use strict';
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'matrix.html'), 'utf8');
const code = html.split('/* ===== ENGINE START ===== */')[1].split('/* ===== ENGINE END ===== */')[0];
const Engine = new Function('module', code + '\nreturn Engine;')(undefined);

const input = {
  dayType: 'saturday', centreOpen: '06:00', centreClose: '20:30', mpOpen: '06:30', mpClose: '19:30',
  tpWindows: '08:15-18:00', woSessions: '', parties: '14:00, 15:00, 16:00', partyLen: '60',
  mpPartyClose: '13:00', mpReopen: '17:30', partyM: '3', leaversInto20: false,
  staffText: 'DM, 06:00, 20:30\nL1, 06:00, 16:00\nL2, 08:15, 16:15\nL3, 09:30, 16:00\nL4, 13:00, 18:00\nL5, 14:00, 20:30\nL6, 14:00, 20:30'
};

const res = Engine.run(input);
const { ctx, labels, flags } = res;
const fmt = Engine.fmt, T = Engine.parseTime, isPool = Engine.isPool;

console.log(Engine.textMatrix(ctx, labels, flags));
console.log('\nBuilt in ' + res.ms + ' ms. Input errors: ' + (res.errors.length ? res.errors.join('; ') : 'none'));
console.log('\nFlags:');
console.log('  Uncovered:', flags.uncovered.length ? flags.uncovered : 'none');
console.log('  Breaches :', flags.breaches.length ? flags.breaches : 'none');
console.log('  W/O      :', flags.wo.length ? flags.wo : 'none');
console.log('  DM       :', flags.dm.length ? '\n    ' + flags.dm.join('\n    ') : 'off grid');
console.log('  Handover :', flags.handover.length ? flags.handover : 'none');
console.log('  Breaks   :', flags.breaks.length ? flags.breaks : 'all ok');
console.log('  No EOST  :', flags.noEost.length ? flags.noEost : 'none');
console.log('  Per person:', flags.perPerson.map(p => `${p.id} ${p.poolside}min ${p.triples} triples`).join(', '));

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
function check(name, ok, detail) { results.push({ name, ok, detail }); }

// a
check('a. zero uncovered and zero 90-minute breaches', !flags.uncovered.length && !flags.breaches.length,
  flags.uncovered.concat(flags.breaches).join('; '));

// b (revised): 06:30, 07:00, 07:30 on M1 = L1, DM, L1
const b = ['06:30', '07:00', '07:30'].map(h => holder(slotAt(h), 'M1').join('/'));
check('b. 06:30-08:00 M1 alternates L1, DM, L1', b.join(',') === 'L1,DM,L1', b.join(','));

// c: 08:00-09:30 M1 and T1 covered by L1, L2, DM; DM slots = minimum (1); nobody over 90
const c = range('08:00', '09:30');
const cCovered = c.every(t => holder(t, 'M1').length === 1 && holder(t, 'T1').length === 1);
const cDm = c.filter(t => onPool('DM', t)).length;
const cWho = c.every(t => ids.filter(id => onPool(id, t)).every(id => ['L1', 'L2', 'DM'].includes(id)));
check('c. 08:00-09:30 M1+T1 by L1/L2/DM, DM in 1 slot (minimum)', cCovered && cWho && cDm === 1 && !flags.breaches.length,
  `DM slots=${cDm}; ` + c.map(t => fmt(ctx.slots[t].start) + ' M1=' + holder(t, 'M1') + ' T1=' + holder(t, 'T1')).join(', '));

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
check('d. 09:30-13:00 L1-L3 cycle, DM off grid', dOk && dCycle === d.length - 1,
  `cycle steps MP->TP->off: ${dCycle}/${d.length - 1}`);

// e: 13:00-14:00 T1 every slot, others ISU
const e = range('13:00', '14:00');
const eOk = e.every(t => holder(t, 'T1').length === 1 &&
  ctx.req[t].present.filter(i => !ctx.people[i].dm).every(i => labels[i][t] === 'T1' || labels[i][t] === 'ISU'));
check('e. 13:00-14:00 T1 covered, others on ISU', eOk, e.map(t => 'T1=' + holder(t, 'T1')).join(', '));

// f: 14:00-16:00 four positions in 20-min slots, six lifeguards, two off each slot, nobody four back to back
const f = range('14:00', '16:00');
const fPos = f.every(t => ctx.slots[t].len === 20 && ['M1', 'M2', 'M3', 'T1'].every(l => holder(t, l).length === 1));
const fOff = f.every(t => lgs.filter(id => !onPool(id, t)).length === 2 && !onPool('DM', t));
let fMaxRun = 0;
lgs.forEach(id => { let r = 0; f.forEach(t => { r = onPool(id, t) ? r + 1 : 0; fMaxRun = Math.max(fMaxRun, r); }); });
let fPairs = 0, fSingles = 0;
lgs.forEach(id => { let r = 0; f.concat([-1]).forEach(t => { if (t >= 0 && !onPool(id, t)) r++; else { if (r === 1) fSingles++; if (r >= 2) fPairs++; r = 0; } }); });
check('f. 14:00-16:00 M1-M3+T1, two lifeguards off, nobody 4 back to back', fPos && fOff && fMaxRun <= 3,
  `longest run in 14:00-16:00 = ${fMaxRun} slots; off blocks: ${fPairs} of 2+ slots, ${fSingles} single`);

// g (revised): 16:00-17:00 L4, L5, L6, DM hold the four positions; leavers gone at 16:00
const g = range('16:00', '17:00');
const gOk = g.every(t => ['L4', 'L5', 'L6', 'DM'].every(id => onPool(id, t)) && ['L1', 'L2', 'L3'].every(id => L(id, t) == null));
check('g. 16:00-17:00 L4, L5, L6, DM on all four positions; L1-L3 ended 16:00', gOk);

// h: 17:00-17:30 T1 covered, MP closed, ISD by the rest
const h = slotAt('17:00');
const hOk = holder(h, 'T1').length === 1 && !ids.some(id => /^M/.test(L(id, h) || '')) &&
  ctx.req[h].present.filter(i => !ctx.people[i].dm).every(i => labels[i][h] === 'T1' || labels[i][h] === 'ISD');
check('h. 17:00-17:30 T1 covered, MP closed, others ISD', hOk, 'T1=' + holder(h, 'T1'));

// i (revised): 17:30 M1 and T1 by L4-L6; L4 EOST where possible
const i = slotAt('17:30');
const iOk = holder(i, 'M1').length === 1 && holder(i, 'T1').length === 1 &&
  holder(i, 'M1').concat(holder(i, 'T1')).every(id => ['L4', 'L5', 'L6'].includes(id));
check('i. 17:30 M1+T1 by L4-L6, L4 EOST if possible', iOk, `M1=${holder(i, 'M1')} T1=${holder(i, 'T1')} L4=${L('L4', i)}`);

// j (revised): 18:00-19:30 MP only, L5 and L6 alternate on, DM off grid; EOST last cell where possible
const j = range('18:00', '19:30');
const jSeq = j.map(t => holder(t, 'M1').join('/'));
const jAlt = jSeq.every((x, k) => ['L5', 'L6'].includes(x) && (k === 0 || x !== jSeq[k - 1]));
const jOk = jAlt && j.every(t => !onPool('DM', t) && !holder(t, 'T1').length);
check('j. 18:00-19:30 L5/L6 alternate on M1, DM off; EOST last cell', jOk,
  `M1: ${jSeq.join(',')}; L5 last=${L('L5', ctx.people[P('L5')].last)}, L6 last=${L('L6', ctx.people[P('L6')].last)}`);

// zero uncovered / breaches is already (a); EOST where possible is listed in flags
check('speed under 1 s', res.ms < 1000, res.ms + ' ms');

// determinism
const again = Engine.run(input);
check('deterministic (same input -> same output)', JSON.stringify(again.labels) === JSON.stringify(labels));

console.log('\nAcceptance checks:');
results.forEach(r => console.log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? '  [' + r.detail + ']' : ''}`));
const failed = results.filter(r => !r.ok).length;
console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exitCode = failed ? 1 : 0;
