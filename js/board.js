// The switch map: which module of a switchboard does what, in order. Guide, printed sheets and shopping list all read it from here.
import { tr } from './lang.js';
import { STD } from './core.js';
const ONE = ['light', 'hang', 'fan', 'strip', 'mirror', 'exhaust', 'chimney', 'gate', 'bell', 'outsock'], MANY = { panel: 2, spot: 4, foot: 9 }, RANK = ['light', 'panel', 'spot', 'hang', 'fan', 'strip', 'mirror', 'foot', 'exhaust', 'chimney', 'outsock', 'gate', 'bell'];
export const BOXES = [3, 4, 6, 8, 12, 16, 18], COLS = { 3: 3, 4: 4, 6: 6, 8: 8, 12: 6, 16: 8, 18: 6 };
const name = p => p.label || STD[p.key].label;
// points: those of one room. order: ids in the order the supervisor chose, if any.
export function switches(points, order = []) {
  const on = points.filter(p => p.placed && RANK.includes(p.key)).sort((a, b) => RANK.indexOf(a.key) - RANK.indexOf(b.key)), list = [], two = points.some(p => p.placed && p.key === 'sw2');
  for (const k of RANK) { const a = on.filter(p => p.key === k), n = MANY[k] || 1; for (let i = 0; i < a.length; i += n) { const g = a.slice(i, i + n), more = g.length > 1; list.push({ id: g[0].id ?? k + i, key: k, of: g.map(p => p.id), fan: k === 'fan', label: more ? (a.length > n ? tr("{0} {1} to {2}", "{0} {1} से {2}", STD[k].label, i + 1, i + g.length) : tr("{0}, all {1}", "{0}, सभी {1}", STD[k].label, g.length)) : name(g[0]) }); } }
  if (two) { const l = list.find(s => ['light', 'panel', 'spot', 'hang'].includes(s.key)); if (l) l.two = true; }
  const at = s => { const i = order.indexOf(s.id); return i < 0 ? 99 : i; }; if (order.length) list.sort((a, b) => at(a) - at(b)); list.forEach((s, i) => { s.n = i + 1; }); return list;
}
// Always live: these have no switch on the board.
export const live = points => points.filter(p => p.placed && ['smoke', 'gas', 'cam', 'ap', 'level'].includes(p.key));
export function board(points, order) {
  const sw = switches(points, order), mods = []; for (const s of sw) { mods.push({ t: 'sw', w: 1, s }); if (s.fan) mods.push({ t: 'reg', w: 2, s }); } mods.push({ t: 'sock', w: 2 }, { t: 'sw6', w: 1 });
  const plates = [[]]; let n = 0; for (const m of mods) { if (n + m.w > 18) { plates.push([]); n = 0; } plates.at(-1).push(m); n += m.w; }
  const modules = mods.reduce((t, m) => t + m.w, 0), size = p => BOXES.find(b => b >= p.reduce((t, m) => t + m.w, 0));
  return { sw, modules, reg: sw.filter(s => s.fan).length, plates: plates.map(p => ({ size: size(p), mods: p })) };
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const cell = m => (m.t === 'sw' ? `<b>${m.s.n}</b>` : m.t === 'reg' ? `<b>${m.s.n}</b><small>${tr("Speed", "स्पीड")}</small>` : m.t === 'sock' ? '<small>6A</small>' : `<small>${tr("On", "चालू")}</small>`);
export const plate = b => b.plates.map(p => `<div class="plate" style="--c:${COLS[p.size]}" role="img" aria-label="${esc(b.sw.map(s => `${s.n}: ${s.label}`).join(', '))}">${p.mods.map(m => `<span class="${m.t}" style="grid-column:span ${m.w}">${cell(m)}</span>`).join('')}</div>`).join('');
// edit: with buttons that move a switch one place earlier.
export const key = (b, edit) => `<ol class="swl">${b.sw.map((s, i) => `<li><b>${s.n}</b><span>${esc(s.label)}${s.fan ? ` <small>${tr("with speed regulator", "स्पीड रेगुलेटर के साथ")}</small>` : ''}${s.two ? ` <small>${tr("two-way switch", "टू-वे स्विच")}</small>` : ''}</span>${edit && i ? `<button data-a="dkswap" data-v="${esc(s.id)}" aria-label="${tr("Move up: {0}", "ऊपर करें: {0}", esc(s.label))}">↑</button>` : ''}</li>`).join('')}</ol>`;
