import { tr, two, lazy, dot, named } from './lang.js';
// A new house, step by step: plot, rooms, floor plan, the items on the plan, then the same in 3D, then what is missing.
import * as C from './core.js';
import * as H from './house.js';
import * as P from './shape.js';
import * as Y from './layout.js';
import * as A from './advise.js';
import { planSvg, plotSvg, esc } from './draw.js';
import * as Lamps from './lamps.js';
export const STEPS = lazy([two("Plot", "प्लॉट"), two("Rooms", "कमरे"), two("Layout", "नक्शा"), two("Items", "सामान"), '3D', two("Review", "सुझाव")]);
const FT = C.FT, ft = m => Math.round(m / FT * 2) / 2, inch = m => Math.round(m / .0254), sqft = a => Math.round(a / FT / FT), r3 = x => Math.round(x * 1000) / 1000;
const SETS = { '1 BHK': ['hall', 'kitchen', 'bedroom', 'bathroom'], '2 BHK': ['hall', 'kitchen', 'bedroom', 'bedroom', 'bathroom', 'bathroom', 'balcony'], '3 BHK': ['hall', 'kitchen', 'dining', 'passage', 'bedroom', 'bedroom', 'bedroom', 'bathroom', 'bathroom', 'balcony'] };
const FITS = C.MOVES;
// x: what the app lends us (state, current house and rooms, saving, drawing).
export function maker(x) {
  const { S } = x, E = { hid: null, corner: null, side: null, draw: false, past: [], item: null, three: false, seen: new Set() };
  const h = () => x.house(), rs = () => x.list(), r = () => x.room(), hp = () => x.plan(), view = () => hp().V.get(S.id);
  const mine = () => hp().rooms.get(S.id), point = id => (id ? mine().points.find(p => p.id === id && FITS.includes(p.key)) : null);
  // A point keeps the place a person gave it, also when it is one of their own additional points.
  const put = (id, at) => { const e = r().extras.find(o => o.id === id); if (e) Object.assign(e, at); else r().moved[id] = at; delete r().done[id]; };
  // Taking away one light, fan or device.
  const drop = p => { const q = r(); if (p.key === 'ac') q.ac = 0; else if (p.key === 'geyser') q.geyser = false; else if (C.PLUS[p.plus || p.id]) delete q.plus[p.plus || p.id]; else if (q.extras.some(e => e.id === p.id)) q.extras = q.extras.filter(e => e.id !== p.id); else q.skip[p.id] = true; delete q.moved[p.id]; delete q.done[p.id]; };
  const all = () => ['h:' + h().id, ...rs().map(q => 'r:' + q.id)], redo = () => { x.touch(); x.keep(...all()); x.render(); };
  const own = () => { if (E.hid !== S.hid) Object.assign(E, { hid: S.hid, corner: null, side: null, draw: false, past: [], item: null, three: false, seen: new Set() }); };
  const snap = () => { E.past.push(structuredClone({ h: h(), rooms: rs() })); if (E.past.length > 25) E.past.shift(); };
  const wantOf = (type, floor = 0) => ({ id: C.newId(), type, name: '', L: ft(H.SIZE[type][0]) * FT, W: ft(H.SIZE[type][1]) * FT, floor, near: '' });
  const titles = want => { const n = {}, i = {}; for (const w of want) if (!named(w.name)) n[w.type] = (n[w.type] || 0) + 1; return new Map(want.map(w => [w.id, named(w.name) || C.ROOMS[w.type] + (n[w.type] > 1 ? ` ${i[w.type] = (i[w.type] || 0) + 1}` : '')])); };
  const sync = () => { const was = new Map(h().want.map(w => [w.id, w])); if (rs().length) h().want = rs().map(q => ({ id: q.id, type: q.type, name: q.name, L: q.L, W: q.W, floor: q.floor, near: was.get(q.id)?.near || '' })); };
  const outside = () => rs().filter(q => !P.inside(h().plot.pts, q));
  const undo = () => (E.past.length ? tr("<button data-a=\"mkundo\">Undo</button>", "<button data-a=\"mkundo\">पिछला बदलाव हटाएँ</button>") : '');
  const floorTabs = () => (h().floors > 1 ? `<div class="row">${[...Array(h().floors).keys()].map(f => `<button data-a="mkfloor" data-v="${f}" aria-pressed="${S.floor === f}">${H.floorName(f)}</button>`).join('')}</div>` : '');
  const roomTabs = done => `<div class="chips" role="group" aria-label="${tr("Room", "कमरा")}">${rs().map(q => `<button data-a="mkroom" data-v="${q.id}" aria-pressed="${q.id === S.id}">${done(q) ? '✓ ' : ''}${esc(hp().V.get(q.id).title)}</button>`).join('')}</div>`;

  /* ---------- 1 plot ---------- */
  function plot() {
    const p = h().plot, b = P.box(p.pts), dim = (k, m, t) => { const n = inch(m); return `<label class="f">${tr("{0} (ft)", "{0} (फ़ुट)", t)}<input id="${k}f" data-c="plotdim" data-k="${k}" type="number" inputmode="numeric" min="8" max="300" value="${Math.floor(n / 12)}"></label><label class="f">${tr("(inch)", "(इंच)")}<input id="${k}i" data-c="plotdim" data-k="${k}" type="number" inputmode="numeric" min="0" max="11" value="${n % 12}"></label>`; };
    const s = E.side !== null && P.edge(p.pts, E.side);
    return `<div class="side"><section><h2>${E.draw ? tr("Draw the plot outline with your finger", "उँगली से प्लॉट की सीमा बनाएँ") : tr("Plot size and shape", "प्लॉट का नाप और आकार")}</h2><p>${E.draw ? tr("Draw the full outline in one stroke and finish where you started. Uneven lines are straightened automatically.", "एक ही बार में पूरी सीमा बनाएँ और वहीं ख़त्म करें जहाँ से शुरू किया था। टेढ़ी रेखाएँ अपने आप सीधी हो जाएँगी।") : tr("Drag a round marker to move a corner. Select a side to enter its exact length.", "कोना खिसकाने के लिए गोल निशान खींचें। सही लंबाई लिखने के लिए किसी भुजा को चुनें।")}</p>
    <div class="plan${E.draw ? ' inking' : ''}" id="plot">${plotSvg(p, { corner: E.corner, side: E.side, draw: E.draw, px: x.wide() })}</div>
    <div class="row"><button data-a="mkdraw" aria-pressed="${E.draw}">${E.draw ? tr("Cancel", "रद्द करें") : tr("Draw by hand", "हाथ से बनाएँ")}</button>${undo()}</div></section>
    <section>${s ? `<div class="card" style="margin-bottom:16px"><h3>${tr("Side {0}", "भुजा {0}", E.side + 1)}</h3><div class="form">${(() => { const n = inch(s.len); return `<label class="f">${tr("Length (ft)", "लंबाई (फ़ुट)")}<input id="Ef" data-c="side" type="number" inputmode="numeric" min="1" max="300" value="${Math.floor(n / 12)}"></label><label class="f">${tr("(inch)", "(इंच)")}<input id="Ei" data-c="side" type="number" inputmode="numeric" min="0" max="11" value="${n % 12}"></label>`; })()}</div><div class="row"><button data-a="mkcorner">${tr("Add a corner on this side", "इस भुजा पर नया कोना जोड़ें")}</button></div></div>`
      : E.corner !== null ? `<div class="card" style="margin-bottom:16px"><h3>${tr("Corner {0}", "कोना {0}", E.corner + 1)}</h3><p>${tr("Drag it to move it.", "खिसकाने के लिए खींचें।")}</p><button class="bad" data-a="mkuncorner" ${p.pts.length < 4 ? 'disabled' : ''}>${tr("Remove this corner", "यह कोना हटाएँ")}</button></div>` : ''}
    <h3>${tr("Dimensions", "नाप")}</h3><div class="form pairs">${dim('L', b.L, tr("Width", "चौड़ाई"))}${dim('W', b.W, tr("Depth", "गहराई"))}</div><p><b>${tr("{0} sq ft", "{0} वर्ग फ़ुट", sqft(P.area(p.pts)))}</b> ${tr("({0} sq yd)", "({0} गज)", (P.area(p.pts) / .83613).toFixed(0))}</p>
    <h3>${tr("Shape", "आकार")}</h3><div class="row">${Object.entries(P.SHAPES).map(([k, t]) => `<button data-a="mkshape" data-v="${k}"><svg class="ico" viewBox="-8 -8 116 116" aria-hidden="true"><path d="M${t.pts.map(q => q.map(n => n * 100).join(' ')).join('L')}Z"/></svg>${t.label}</button>`).join('')}</div>
    <h3>${tr("Which side faces the road?", "सड़क किस तरफ़ है?")}</h3><div class="row">${[[2, tr("Bottom", "नीचे")], [0, tr("Top", "ऊपर")], [3, tr("Left", "बाएँ")], [1, tr("Right", "दाएँ")]].map(([v, t]) => `<button data-a="mkfront" data-v="${v}" aria-pressed="${p.front === v}">${t}</button>`).join('')}</div><p><small>${tr("The main door will be placed on this side.", "मुख्य दरवाज़ा इसी तरफ़ रहेगा।")}</small></p>
    <h3>${tr("Number of floors", "मंज़िलों की संख्या")}</h3><div class="row">${[1, 2, 3, 4].map(n => `<button data-a="mkfloors" data-v="${n}" aria-pressed="${h().floors === n}">${n}</button>`).join('')}</div>
    <div class="row"><button class="main" data-a="mk" data-v="1">${tr("Next: rooms", "आगे: कमरे")}</button></div></section></div>`;
  }

  /* ---------- 2 rooms ---------- */
  function kamre() {
    const w = h().want, here = w.filter(q => q.floor === S.floor), T = titles(w), plotA = P.area(h().plot.pts), need = Y.needs(here), share = need / plotA, count = k => here.filter(q => q.type === k).length;
    return `<div class="side"><section><h2>${tr("Which rooms are required?", "कौन-कौन से कमरे चाहिए?")}</h2>${floorTabs()}
    ${here.length ? '' : `<p>${tr("Add rooms one at a time, or start with a standard set and change it:", "एक-एक करके कमरे जोड़ें, या तैयार सूची से शुरू करके बदलें:")}</p><div class="row">${Object.keys(SETS).map(k => `<button data-a="mkset" data-v="${k}">${k}</button>`).join('')}</div>`}
    <div class="count">${Object.entries(C.ROOMS).map(([k, t]) => `<div><b>${t}</b><button data-a="mkless" data-v="${k}" aria-label="${tr("Remove one: {0}", "एक कम करें: {0}", t)}" ${count(k) ? '' : 'disabled'}>−</button><output>${count(k)}</output><button data-a="mkmore" data-v="${k}" aria-label="${tr("Add one: {0}", "एक जोड़ें: {0}", t)}">+</button></div>`).join('')}</div></section>
    <section><div class="card"><h3>${tr("Rooms: {0}, {1} sq ft", "कमरे: {0}, {1} वर्ग फ़ुट", here.length, sqft(need))}</h3><div class="bar"><i style="width:${Math.min(100, share * 100)}%"></i></div><p class="${share > .92 ? 'lock' : ''}">${tr("The plot is {0} sq ft, including walls. {1}", "प्लॉट {0} वर्ग फ़ुट का है, दीवारों सहित। {1}", sqft(plotA), share > 1 ? tr("These rooms will not fit. Remove some or make them smaller.", "इतने कमरे इस प्लॉट में नहीं आएँगे। कुछ कम करें या छोटे करें।") : share > .85 ? tr("Space is tight. Some rooms may have to be smaller.", "जगह कम है, कुछ कमरे छोटे करने पड़ सकते हैं।") : tr("There is enough space.", "जगह पर्याप्त है।"))}</p></div>
    ${here.map(q => `<div class="want"><label class="f">${tr("Name", "नाम")}<input id="wn${q.id}" data-c="want" data-k="name" data-w="${q.id}" maxlength="60" value="${esc(named(q.name))}" placeholder="${esc(T.get(q.id))}"></label><label class="f">${tr("Length, ft", "लंबाई, फ़ुट")}<input id="wl${q.id}" data-c="want" data-k="L" data-w="${q.id}" type="number" inputmode="decimal" step="0.5" min="3" max="49" value="${ft(q.L)}" aria-label="${tr("{0}: length in ft", "{0}: लंबाई फ़ुट में", esc(T.get(q.id)))}"></label><i>x</i><label class="f">${tr("Width, ft", "चौड़ाई, फ़ुट")}<input id="ww${q.id}" data-c="want" data-k="W" data-w="${q.id}" type="number" inputmode="decimal" step="0.5" min="3" max="49" value="${ft(q.W)}" aria-label="${tr("{0}: width in ft", "{0}: चौड़ाई फ़ुट में", esc(T.get(q.id)))}"></label><button class="bad" data-a="mkdel" data-v="${q.id}" aria-label="${tr("Remove: {0}", "हटाएँ: {0}", esc(T.get(q.id)))}">${tr("Remove", "हटाएँ")}</button>
    ${['bathroom', 'balcony'].includes(q.type) ? `<label class="f near2">${tr("Attached to", "किस कमरे से जुड़ा?")}<select id="wr${q.id}" data-c="want" data-k="near" data-w="${q.id}"><option value="">${tr("Choose automatically", "अपने आप चुनें")}</option>${here.filter(o => ['bedroom', 'hall', 'passage', 'study', 'dining', 'kitchen'].includes(o.type)).map(o => `<option value="${o.id}" ${q.near === o.id ? 'selected' : ''}>${esc(T.get(o.id))}</option>`).join('')}</select></label>` : ''}</div>`).join('')}
    ${x.busyNote()}<div class="row"><button class="main" data-a="mkbuild" ${w.length && !S.busy ? '' : 'disabled'}>${tr("Create layout", "नक्शा बनाएँ")}</button>${undo()}</div>${h().floors > 1 ? tr("<p><small>A staircase is added to every floor, one directly above the other.</small></p>", "<p><small>हर मंज़िल पर सीढ़ी अपने आप जुड़ जाएगी, एक के ठीक ऊपर दूसरी।</small></p>") : ''}</section></div>`;
  }

  /* ---------- 3 floor plan, 5 the house in 3D ---------- */
  function naksha() {
    const out = outside();
    return `<h2>${tr("Proposed layout", "प्रस्तावित नक्शा")}</h2><p>${tr("Drag a room to move it. Drag its coloured edges to resize it. You can also try another layout.", "कमरा खिसकाने के लिए उसे खींचें। आकार बदलने के लिए रंगीन किनारा खींचें। चाहें तो दूसरा नक्शा भी देख सकते हैं।")}</p>
    ${out.length ? `<div class="issue error"><b>${out.map(q => esc(hp().V.get(q.id).title)).join(', ')}</b> ${out.length > 1 ? tr("are not inside the plot", "प्लॉट के अंदर नहीं हैं") : tr("is not inside the plot", "प्लॉट के अंदर नहीं है")}${dot()}<div class="row"><button data-a="mkplace">${tr("Find space for these", "इनके लिए जगह खोजें")}</button><button data-a="mkshrink">${tr("Reduce all rooms slightly to fit", "सभी कमरे थोड़े छोटे करके फ़िट करें")}</button><button data-a="mk" data-v="1">${tr("Change rooms", "कमरे बदलें")}</button></div></div>` : ''}${x.busyNote()}
    <div class="row"><button class="main" data-a="mk" data-v="3" ${rs().length ? '' : 'disabled'}>${tr("Confirm, next: items", "सही है, आगे: सामान")}</button><button data-a="mkagain" ${S.busy ? 'disabled' : ''}>${tr("Try another layout", "दूसरा नक्शा देखें")}</button>${undo()}</div>${x.naksha(true)}`;
  }
  const three = () => S.id ? saaman() : `<h2>${tr("3D view of the house", "घर का 3D रूप")}</h2><p>${tr("Tap a room name to go inside, add items and drag them into place. Drag anywhere else to rotate.", "कमरे के नाम पर टैप करके अंदर जाएँ, सामान जोड़ें और खींचकर रखें। घुमाने के लिए बाकी जगह खींचें।")}</p>${floorTabs()}<div id="three"></div><div class="row"><button class="main" data-a="mk" data-v="5">${tr("Next: review suggestions", "आगे: सुझाव देखें")}</button><button data-a="mk" data-v="2">${tr("Change layout", "नक्शा बदलें")}</button></div>`;

  /* ---------- 4 appliances ---------- */
  const flat = () => planSvg(hp(), { floor: r().floor, sel: S.id, only: S.id, letters: true, items: S.id, item: E.item, fits: FITS, boards: S.mk === 5 || S.lines, lines: S.lines, water: x.water(), px: x.wide() });
  const in3 = () => S.mk === 4 || E.three;
  const look = () => `<div class="row" style="margin-top:0">${S.mk === 4 ? `<button data-a="mkwhole">${tr("Whole house", "पूरा घर")}</button>` : `<button data-a="mk3d" data-v="0" aria-pressed="${!E.three}">${tr("Plan", "नक्शा")}</button><button data-a="mk3d" data-v="1" aria-pressed="${E.three}">${tr("3D", "3D")}</button>`}${in3() ? '' : x.layers()}${undo()}</div>${in3() ? `<div id="three"></div><p class="row" style="align-items:center"><button data-a="over">${tr("Full room", "पूरा कमरा")}</button><small>${tr("Drag an item to move it. Tap it to rotate or remove it. Tap a door to walk into the next room.", "सामान को खिसकाने के लिए खींचें। घुमाने या हटाने के लिए उस पर टैप करें। अगले कमरे में जाने के लिए दरवाज़े पर टैप करें।")}</small></p>` : `<div class="plan" id="plan">${flat()}</div>${x.legend()}`}`;
  function form() {
    const q = r(), g = point(E.item), f = A.FIXED[E.item] && E.item, m = q.marks.find(o => o.id === E.item), num = (k, t, v) => `<label class="f">${tr("{0} (inch)", "{0} (इंच)", t)}<input id="i${k}" data-c="item" data-k="${k}" type="number" inputmode="numeric" min="0" value="${inch(v)}"></label>`;
    if (f) return `<div class="card drop"><h3>${A.FIXED[f]}</h3>${f === 'ac' ? `<label class="f" style="max-width:200px">${tr("Capacity", "क्षमता")}<select id="ton" data-c="ton">${[1, 1.5, 2].map(t => `<option value="${t}" ${q.ac === t ? 'selected' : ''}>${tr("{0} ton", "{0} टन", t)}</option>`).join('')}</select></label>` : ''}<p>${tr("You can also drag it to another wall on the plan.", "नक्शे में इसे खींचकर दूसरी दीवार पर भी ले जा सकते हैं।")}</p><button class="bad" data-a="mkoff" data-v="${f}">${tr("Remove", "हटाएँ")}</button></div>`;
    if (g) return `<div class="card drop"><h3>${esc(g.label)}</h3><p>${tr("Drag it to another place on the plan. The wiring follows.", "नक्शे में इसे खींचकर दूसरी जगह रखें। वायरिंग अपने आप बदल जाएगी।")}</p>${Lamps.field(q, g)}<div class="row">${q.moved[g.id] ? `<button data-a="back" data-v="${g.id}">${tr("Restore position", "पुरानी जगह")}</button>` : ''}<button class="bad" data-a="mkoff">${tr("Remove", "हटाएँ")}</button></div></div>`;
    if (!m) return tr("<p>Select an item on the plan and drag it into place. Drag the round marker to resize it.</p>", "<p>नक्शे में सामान चुनें और खींचकर सही जगह रखें। आकार बदलने के लिए गोल निशान खींचें।</p>");
    const item = C.isItem(m), bad = item && C.itemProblem(view(), m);
    return `<div class="card drop"><h3>${C.MARKS[m.type].label}</h3>${bad ? `<p class="lock">${esc(bad)}</p>` : ''}<div class="form">${num('w', tr("Width", "चौड़ाई"), m.w)}${item ? num('d', tr("Depth", "गहराई"), C.depthOf(m)) : ''}${num('h', tr("Height", "ऊँचाई"), m.h)}${C.isWay(m) ? '' : num('y', tr("Height above floor", "फ़र्श से ऊँचाई"), m.y)}${num('x', tr("Distance from left corner", "बाएँ कोने से दूरी"), m.x)}</div>
    ${m.type === 'door' ? `<div class="row"><span>${tr("Hinge side", "कब्ज़ा किस तरफ़?")}</span><button data-a="mkhinge" data-v="left" aria-pressed="${m.hinge !== 'right'}">${tr("Left", "बाएँ")}</button><button data-a="mkhinge" data-v="right" aria-pressed="${m.hinge === 'right'}">${tr("Right", "दाएँ")}</button></div>` : ''}
    ${item ? `<label class="f" style="max-width:260px">${tr("Replace with", "इसकी जगह रखें")}<select id="swap" data-c="swap">${(C.MARKS[m.type].extra ? A.extras(q.type) : A.asks(q.type).filter(k => !A.FIXED[k])).map(k => `<option value="${k}" ${k === m.type ? 'selected' : ''}>${A.label(k)}</option>`).join('')}</select></label>` : ''}
    <div class="row">${item ? `<button data-a="mkturn">${tr("Rotate", "घुमाएँ")}</button><button data-a="mkone" data-v="${m.type}">${tr("Add another", "एक और जोड़ें")}</button>` : ''}<button class="bad" data-a="mkoff">${tr("Remove", "हटाएँ")}</button></div></div>`;
  }
  function saaman() {
    const set = A.matching(view()), more = () => { const list = A.extras(r().type); return list.length ? `<h3>${tr("Accessories", "सजावट और छोटा सामान")}</h3>${set.length ? `<div class="row"><button class="main" data-a="mkset2">${tr("Add a matching set", "मेल खाता सेट जोड़ें")}</button></div><p><small>${tr("Adds: {0}", "जुड़ेगा: {0}", [...new Set(set)].map(k => A.label(k)).join(', '))}</small></p>` : ''}<div class="row">${list.map(k => `<button data-a="mkitem" data-v="${k}" aria-pressed="${n(k) > 0}">${n(k) > 1 ? n(k) + ' ' : ''}${A.label(k)}</button>`).join('')}</div>` : ''; };
    const q = r(), next = follow(q), n = k => (k === 'ac' ? +!!q.ac : k === 'geyser' ? +q.geyser : q.marks.filter(m => m.type === k).length);
    return `<h2>${tr("{0}: select the items in this room", "{0}: इस कमरे का सामान चुनें", esc(view().title))}</h2>${roomTabs(o => o.asked)}<div class="side"><section>${look()}</section>
    <section><p>${tr("Selected items are placed automatically. You can then move them.", "चुना हुआ सामान अपने आप सही जगह रखा जाएगा। उसके बाद आप उसे खिसका सकते हैं।")}</p><div class="row">${A.asks(q.type).map(k => `<button data-a="mkitem" data-v="${k}" aria-pressed="${n(k) > 0}">${n(k) > 1 ? n(k) + ' ' : ''}${A.label(k)}</button>`).join('')}</div>${E.item && point(E.item) ? '' : form()}${more()}${Lamps.box(q, mine().points)}${E.item && point(E.item) ? form() : ''}
    <h3>${tr("Windows and doors", "खिड़कियाँ और दरवाज़े")}</h3><div class="row"><button data-a="mkwin">${tr("+ Window", "+ खिड़की")}</button><button data-a="outdoor">${tr("+ Outside door", "+ बाहर का दरवाज़ा")}</button></div>
    <div class="row"><button class="main" data-a="mknext">${S.mk === 4 && !next ? tr("Next: review suggestions", "आगे: सुझाव देखें") : next ? tr("Next: {0}", "आगे: {0}", esc(hp().V.get(next.id).title)) : tr("Next: view in 3D", "आगे: 3D में देखें")}</button></div></section></div>`;
  }

  /* ---------- 6 what is missing ---------- */
  function sujhav() {
    const q = r(), list = A.advise(view(), q, x.std(), A.houseLack(rs(), h())), i = rs().indexOf(q), next = rs()[i + 1];
    const row = a => `<label class="tip"><input type="checkbox" data-c="tip" data-k="${a.kind}" data-w="${a.id}" id="tip-${a.kind}-${a.id}" ${a.on ? 'checked' : ''} ${a.fixed ? 'disabled' : ''}><span><b>${esc(a.label)}</b>${a.on && !a.placed ? tr("<em class=\"lock\">No suitable position found. Move some items.</em>", "<em class=\"lock\">सही जगह नहीं मिली। सामान थोड़ा खिसकाएँ।</em>") : ''}<small>${esc(a.why || '')}</small></span></label>`;
    const miss = list.filter(a => a.kind === 'item' && a.level !== 'idea'), notes = list.filter(a => a.kind === 'note'), part = (t, a) => (a.length ? `<h3>${t}</h3>${a.map(row).join('')}` : '');
    return `<h2>${tr("{0}: recommended points", "{0}: सुझाए गए पॉइंट", esc(view().title))}</h2>${roomTabs(o => E.seen.has(o.id))}<div class="side"><section>${look()}${E.three ? '' : tr("<p class=\"key pk\"><span>Switchboard</span><span>Main DB</span></p>", "<p class=\"key pk\"><span>स्विच बोर्ड</span><span>मेन DB</span></p>")}</section>
    <section><p>${tr("Lights, fans, switches and sockets have been added. Clear the tick on anything that is not required.", "लाइट, पंखे, स्विच और सॉकेट जोड़ दिए गए हैं। जो नहीं चाहिए, उसका टिक हटा दें।")}</p>${Lamps.box(q, mine().points)}${point(E.item) ? form() : ''}${notes.map(a => `<p class="issue"><b>${esc(a.label)}.</b> ${esc(a.why)}</p>`).join('')}${part(tr("Missing information", "जानकारी बाकी है"), miss)}${part(tr("Required", "ज़रूरी"), list.filter(a => a.kind === 'point' && a.level === 'must'))}${part(tr("Recommended", "बेहतर होगा"), list.filter(a => a.kind === 'point' && a.level !== 'must'))}${part(tr("Ideas for this room", "इस कमरे के लिए और सुझाव"), list.filter(a => a.level === 'idea'))}
    <div class="row"><button class="main" data-a="mktipnext">${next ? tr("Confirm, next: {0}", "सही है, आगे: {0}", esc(hp().V.get(next.id).title)) : tr("Confirm and view the full house", "सही है, पूरा घर देखें")}</button>${next ? tr("<button data-a=\"mkdone\">Accept all remaining suggestions</button>", "<button data-a=\"mkdone\">बाकी सभी सुझाव स्वीकार करें</button>") : ''}</div><div class="row"><button data-a="need">${tr("House checklist", "घर की चेकलिस्ट")}</button></div></section></div>`;
  }

  /* ---------- actions ---------- */
  function step(n) {
    const c = h(); if (n === 1 && S.mk > 1) sync(); if (n >= 2 && !rs().length) n = 1; if (S.mk < 3 || n === 4) S.id = null; S.mk = n;       // coming from the layout: begin with the first room, not the one last touched
    c.step = Math.max(c.step, n); E.item = null; E.three = n >= 4; E.side = E.corner = null; E.draw = false;
    if (n < 3) { S.id = null; S.floor = Math.min(S.floor, c.floors - 1); } if ((n === 3 || n === 5) && !rs().some(q => q.id === S.id)) S.id = (rs().find(q => n === 3 && !q.asked) || rs()[0]).id; if (n === 3 || n === 5) S.floor = r().floor;
    x.keep('h:' + c.id); x.touch(); x.top();
  }
  // The room after this one; at the end of the list, one that was skipped.
  const follow = q => rs()[rs().indexOf(q) + 1] || (S.mk === 3 && rs().find(o => o !== q && !o.asked)) || null;
  const pick = id => { S.id = id; S.floor = r().floor; E.item = null; x.top(); };
  // Furniture that now stands in a doorway or in other furniture finds a new place.
  function tidyItems() { for (const q of rs()) for (const m of [...q.marks]) { if (!C.isItem(m)) continue; const v = H.views(h(), rs()).V.get(q.id); if (!C.itemProblem(v, m)) continue; const at = A.autoPlace({ ...v, marks: v.marks.filter(o => o.id !== m.id) }, m.type); if (at) { delete m.off; Object.assign(m, { wall: at.wall, x: at.x, w: at.w, ...(at.off ? { off: at.off, d: at.d } : {}) }); } } }
  function arrange({ hold = new Set(), shrink = false } = {}) {
    return x.busy(tr("Creating the layout...", "नक्शा बन रहा है..."), async () => {
      await new Promise(ok => setTimeout(ok, 40)); const old = new Map(rs().map(q => [q.id, q])), b = Y.build(h(), old, { hold, shrink });
      for (const id of old.keys()) if (!b.rooms.some(q => q.id === id)) await x.drop1(id); for (const q of b.rooms) x.rooms.set(q.id, q); tidyItems(); S.id = null; x.touch(); x.keep(...all()); step(2);
      if (b.scale < 1) x.toast(tr("All rooms were reduced by {0}%{1}", "सभी कमरे {0}% छोटे किए गए{1}", Math.round((1 - b.scale) * 100), b.left.length ? tr(", but some still do not fit. Remove some rooms.", ", फिर भी सब नहीं आए। कुछ कमरे कम करें।") : tr(" to fit the plot.", ", ताकि वे प्लॉट में आ जाएँ।"))); else if (b.left.length) x.toast(tr("Some rooms could not be placed. They are listed below.", "कुछ कमरों की जगह नहीं बनी। उनकी सूची नीचे है।"));
    });
  }
  const setPlot = pts => { const bad = P.plotProblem(pts); if (bad) { x.toast(bad + dot()); x.render(); return false; } snap(); h().plot.pts = pts; redo(); return true; };
  function addItem(k) {
    const q = r(); if (k === 'ac') { q.ac = 1.5; E.item = 'ac'; return true; } if (k === 'geyser') { q.geyser = true; E.item = 'geyser'; return true; }
    if (k === 'window') { const before = q.marks.length, only = new Set([q.id]), hid = q.marks.filter(m => m.type === 'window'); q.marks = q.marks.filter(m => m.type !== 'window'); Y.autoWindows(h(), rs(), only); let w = q.marks.find(m => m.type === 'window' && !hid.includes(m)); q.marks.push(...hid); if (w && hid.some(o => o.wall === w.wall && o.x < w.x + w.w && w.x < o.x + o.w)) { q.marks = q.marks.filter(m => m !== w); w = null; } if (!w) { const v = view(), s = v.outer.flatMap((a, wall) => a.map(([lo, hi]) => ({ wall, lo, hi }))); find: for (const { wall, lo, hi } of s) for (let u = lo + .1; u + .6 <= hi - .1; u += .1) if (!v.marks.some(m => m.wall === wall && u < m.x + m.w + .1 && m.x < u + .7)) { w = C.cleanMark(q, { type: 'window', wall, x: u, w: .6 }); q.marks.push(w); break find; } } if (!w) return false; delete w.auto; E.item = w.id; return q.marks.length > before; }
    const m = A.autoPlace(view(), k); if (!m) return false; q.marks.push(m); E.item = m.id; return true;
  }
  const noRoom = k => x.toast(k === 'curtain' ? tr("Curtains go on a window. Every window here has them, or there is no window.", "पर्दे खिड़की पर लगते हैं। यहाँ हर खिड़की पर पर्दे हैं, या खिड़की नहीं है।") : k === 'sidetable' && !r().marks.some(m => m.type === 'bed') ? tr("Add the bed first.", "पहले बेड जोड़ें।") : k === 'tvunit' && !r().marks.some(m => m.type === 'tv') ? tr("Add the TV first.", "पहले टीवी जोड़ें।") : tr("{0}: no free space found. Remove an item or make one smaller.", "{0}: खाली जगह नहीं मिली। कुछ सामान हटाएँ या छोटा करें।", k === 'window' ? tr("Window", "खिड़की") : A.label(k)));
  function finish() { snap(); const c = h(); c.step = 6; for (const q of rs()) for (const m of q.marks) delete m.auto; E.past = []; Object.assign(S, { view: 'house', tab: 1, id: null, floor: 0, sel: null, hot: null }); x.touch(); x.keep(...all()); x.top(); const n = hp().issues.filter(i => i.level === 'error').length; x.toast(n ? tr("The house is ready. Items that need attention: {0}. See \"Plan\".", "घर तैयार है। {0} चीज़ों पर ध्यान देने की ज़रूरत है, \"नक्शा\" में देखें।", n) : tr("The house is ready, with lights, fans, switches and complete wiring.", "घर तैयार है। लाइट, पंखे, स्विच और पूरी वायरिंग लग गई है।")); }
  async function act(a, v) {
    const c = h(), p = c?.plot, q = r(); own();
    switch (a) {
      case 'mknew': { const n = H.newHouse({ step: 0, plot: { pts: P.scaleTo(P.SHAPES.rect.pts, 30 * FT, 40 * FT), front: 2 } }); x.houses.set(n.id, n); x.keep('h:' + n.id); Object.assign(S, { view: 'make', hid: n.id, id: null, floor: 0, mk: 0 }); own(); x.touch(); return x.top(); }
      case 'mk': return step(+v);
      case 'mkundo': { const old = E.past.pop(); if (!old) return; const keep = new Set(old.rooms.map(o => o.id)); for (const o of rs()) if (!keep.has(o.id)) await x.drop1(o.id); x.houses.set(old.h.id, { ...old.h, step: c.step }); for (const o of old.rooms) x.rooms.set(o.id, o); if (!keep.has(S.id)) S.id = S.mk >= 3 && S.mk !== 4 ? old.rooms[0]?.id : null; E.item = E.side = E.corner = null; return redo(); }
      case 'mkfloor': S.floor = +v; S.id = null; return x.render();
      case 'mkroom': return pick(v);
      case 'mkdraw': E.draw = !E.draw; E.side = E.corner = null; return x.render();
      case 'mkshape': { const b = P.box(p.pts); E.side = E.corner = null; E.draw = false; return setPlot(P.scaleTo(P.SHAPES[v].pts, b.L, b.W).map(([X, Z]) => [r3(X + b.x), r3(Z + b.z)])); }
      case 'mkfront': snap(); p.front = +v; return redo();
      case 'mkfloors': snap(); c.floors = +v; for (const o of rs()) if (o.floor >= c.floors) { c.order = c.order.filter(i => i !== o.id); await x.drop1(o.id); } c.want = c.want.filter(w => w.floor < c.floors); return redo();
      case 'mkcorner': { const i = E.side; E.side = null; E.corner = i + 1; return setPlot(P.addCorner(p.pts, i)); }
      case 'mkuncorner': { const i = E.corner; E.corner = null; return setPlot(p.pts.filter((_, j) => j !== i)); }
      case 'mkset': snap(); c.want.push(...SETS[v].map(t => wantOf(t, S.floor))); return redo();
      case 'mkmore': snap(); c.want.push(wantOf(v, S.floor)); return redo();
      case 'mkless': { snap(); const last = c.want.findLast(w => w.type === v && w.floor === S.floor); c.want = c.want.filter(w => w !== last); return redo(); }
      case 'mkdel': snap(); c.want = c.want.filter(w => w.id !== v); return redo();
      case 'mkbuild': {
        const at = new Map(rs().map(o => [o.id, o])), same = c.want.filter(w => { const o = at.get(w.id); return o && o.type === w.type && o.floor === w.floor && Math.abs(o.L - w.L) < .02 && Math.abs(o.W - w.W) < .02; }); for (const w of same) at.get(w.id).name = w.name;
        if (at.size && same.length === c.want.length && at.size === c.want.length) { x.touch(); x.keep(...all()); return step(2); } snap(); return arrange({ hold: new Set(same.filter(w => P.inside(p.pts, at.get(w.id))).map(w => w.id)) });
      }
      case 'mkagain': snap(); sync(); c.seed++; return arrange();
      case 'mkplace': { snap(); sync(); const o = new Set(outside().map(z => z.id)); return arrange({ hold: new Set(rs().filter(z => !o.has(z.id)).map(z => z.id)) }); }
      case 'mkshrink': snap(); sync(); return arrange({ shrink: true });
      case 'mk3d': E.three = v === '1'; return x.render();
      case 'mkitem': { const has = v === 'ac' ? q.ac && 'ac' : v === 'geyser' ? q.geyser && 'geyser' : null; if (has) { E.item = has; return x.render(); } const own = q.marks.filter(m => m.type === v); if (own.length) { E.item = own[(own.findIndex(m => m.id === E.item) + 1) % own.length].id; return x.render(); } snap(); if (!addItem(v)) { E.past.pop(); return noRoom(v); } return redo(); }
      case 'mkone': case 'mkwin': { const k = a === 'mkwin' ? 'window' : v; snap(); if (!addItem(k)) { E.past.pop(); return noRoom(k); } return redo(); }
      case 'mkset2': return x.busy(tr("Placing the accessories...", "सामान रखा जा रहा है..."), async () => { await new Promise(ok => setTimeout(ok, 40)); snap(); let n = 0; const left = []; for (const k of A.matching(view())) { if (addItem(k)) { n++; x.touch(); x.replan(); } else left.push(A.label(k)); } E.item = null; if (!n) E.past.pop(); redo(); if (left.length) x.toast(tr("No free space for: {0}.", "इनके लिए जगह नहीं मिली: {0}।", left.join(', '))); });
      case 'mkturn': snap(); A.turn(q, q.marks.find(m => m.id === E.item)); return redo();
      case 'mkhinge': { snap(); const m = q.marks.find(o => o.id === E.item); m.hinge = v; delete m.auto; return redo(); }
      case 'mkoff': { const p = point(v || E.item); snap(); if (p) drop(p); else q.marks = q.marks.filter(m => m.id !== E.item); E.item = null; return redo(); }
      case 'mknext': { q.asked = true; x.keep('r:' + q.id); const n = follow(q); if (n) return pick(n.id); S.id = null; return step(S.mk + 1); }
      case 'mkwhole': S.id = E.item = null; return x.top();
      case 'mktipnext': { E.seen.add(q.id); const n = rs()[rs().indexOf(q) + 1]; return n ? pick(n.id) : finish(); }
      case 'mkdone': return finish();
    }
  }
  function change(t) {
    const c = h(), k = t.dataset.k, n = +t.value, q = r(); own();
    const feet = (a, b) => (+x.$(a).value * 12 + +x.$(b).value) * .0254;
    switch (t.dataset.c) {
      case 'plotdim': { const b = P.box(c.plot.pts), v = feet(`#${k}f`, `#${k}i`); if (!(v >= 2.4 && v <= 92)) { x.toast(tr("Enter a size between 8 ft and 300 ft.", "नाप 8 फ़ुट से 300 फ़ुट के बीच होना चाहिए।")); return x.render(); } return setPlot(P.scaleTo(c.plot.pts, k === 'L' ? v : b.L, k === 'W' ? v : b.W).map(([X, Z]) => [r3(X + b.x), r3(Z + b.z)])); }
      case 'side': { const v = feet('#Ef', '#Ei'); if (!(v >= .3 && v <= 92)) return x.render(); return setPlot(P.setEdge(c.plot.pts, E.side, v)); }
      case 'want': { const w = c.want.find(o => o.id === t.dataset.w); snap(); if (k === 'name') w.name = t.value.trim(); else if (k === 'near') w.near = t.value; else { w[k] = Math.min(15, Math.max(.9, (n || 3) * FT)); if (n < 3 || n > 49) x.toast(tr("Enter a room size between 3 ft and 49 ft.", "कमरे का नाप 3 फ़ुट से 49 फ़ुट के बीच होना चाहिए।")); } return redo(); }
      case 'item': { const m = q.marks.find(o => o.id === E.item); if (t.value === '' || !Number.isFinite(n)) return; snap(); m[k] = n * .0254; delete m.auto; C.fitMark(q, m); return redo(); }
      case 'swap': { const i = q.marks.findIndex(o => o.id === E.item), v = view(); snap(); const at = A.autoPlace({ ...v, marks: v.marks.filter(o => o.id !== E.item) }, t.value), m = q.marks[i], d = C.MARKS[t.value], f = C.foot(q, m), stay = C.fitMark(q, { ...m, type: t.value, w: d.w, h: d.h, y: d.y, d: undefined }); delete stay.d; A.moveTo(q, stay, f.x + f.L / 2, f.z + f.W / 2); if (!m.off) { stay.wall = m.wall; delete stay.off; stay.x = m.x + m.w / 2 - stay.w / 2; C.fitMark(q, stay); } q.marks[i] = C.itemProblem({ ...v, marks: v.marks.filter(o => o.id !== m.id) }, stay) && at ? { ...at, id: m.id } : stay; return redo(); }
      case 'ton': snap(); q.ac = n; return redo();
      case 'tip': { const id = t.dataset.w; snap(); if (k === 'point') { if (t.checked) delete q.skip[id]; else q.skip[id] = true; } else if (k === 'plus') { q.plus ??= {}; if (t.checked) q.plus[id] = true; else delete q.plus[id]; } else if (k === 'ton') q.ac = +id; else if (k === 'home') h().inverter = t.checked; else if (!addItem(id)) { E.past.pop(); noRoom(id); return x.render(); } E.item = null; return redo(); }
    }
  }

  /* ---------- dragging ---------- */
  let d = null; const svgAt = (box, e) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(box.firstElementChild.getScreenCTM().inverse()); return [p.x / 100, p.y / 100]; };
  const drawPlot = (pts, bad) => { const el = d.box; el.innerHTML = plotSvg({ ...h().plot, pts }, { corner: E.corner, side: E.side, px: x.wide() }); el.firstElementChild.setAttribute('viewBox', d.vb); el.classList.toggle('wrong', !!bad); };
  function down(e) {
    own(); const box = e.target.closest('#plot'), plan = e.target.closest('#plan');
    if (box) {
      const g = e.target.closest('[data-node],[data-side]'), vb = box.firstElementChild.getAttribute('viewBox');
      if (E.draw) d = { kind: 'ink', box, line: [svgAt(box, e)] };
      else if (g) { const c = g.dataset.node; E.corner = c !== undefined ? +c : null; E.side = c === undefined ? +g.dataset.side : null; d = { kind: c !== undefined ? 'node' : 'side', box, vb, pts: h().plot.pts, from: svgAt(box, e), x: e.clientX, y: e.clientY }; } else { if (E.corner !== null || E.side !== null) { E.corner = E.side = null; x.render(); } return true; }
      box.setPointerCapture(e.pointerId); return true;
    }
    if (!plan || S.mk < 3) return false; const g = e.target.closest('[data-grow],[data-item],[data-fit]'); if (!g) { if (E.item) { E.item = null; x.render(); } return true; }
    if (g.dataset.owner) { x.toast(tr("This door belongs to {0}. Move it from there.", "यह दरवाज़ा {0} का है, इसे वहीं से खिसकाएँ।", hp().V.get(g.dataset.owner).title)); return true; }
    const at = svgAt(plan, e), v = view(), base = { box: plan, x: e.clientX, y: e.clientY, vb: plan.firstElementChild.getAttribute('viewBox') }; plan.setPointerCapture(e.pointerId);
    if (g.dataset.fit) { E.item = g.dataset.fit; d = { ...base, kind: 'fit', p: point(E.item) }; return true; }
    const m = r().marks.find(o => o.id === (g.dataset.grow || g.dataset.item)); E.item = m.id; const f = C.foot(r(), m); d = { ...base, kind: g.dataset.grow ? 'grow' : 'item', m, was: { ...m }, dx: v.x + f.x + f.L / 2 - at[0], dz: v.z + f.z + f.W / 2 - at[1] }; return true;
  }
  const redraw = () => { d.box.innerHTML = flat(); d.box.firstElementChild.setAttribute('viewBox', d.vb); };
  function move(e) {
    if (!d) return false; const [X, Z] = svgAt(d.box, e); if (!d.live && d.kind !== 'ink' && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return true;
    if (d.kind === 'ink') { d.line.push([X, Z]); d.box.querySelector('#ink').setAttribute('d', 'M' + d.line.map(p => p.map(n => Math.round(n * 100)).join(' ')).join('L')); return true; }
    if (d.kind === 'node' || d.kind === 'side') { d.live = true; d.to = d.kind === 'node' ? P.dragCorner(d.pts, E.corner, X, Z) : P.pushEdge(d.pts, E.side, ...[X - d.from[0], Z - d.from[1]]); drawPlot(d.to, P.plotProblem(d.to)); return true; }
    const q = r(), v = view(), rx = X - v.x, rz = Z - v.z;
    if (!d.live) { snap(); d.live = true; }
    if (d.kind === 'fit') { const P0 = mine(); d.to = C.dropAt(P0.view, d.p, rx, rz, [...P0.view.guests, ...P0.points]); Object.assign(d.p, d.to.at); redraw(); d.box.classList.toggle('wrong', !!d.to.bad); return true; }
    const m = d.m; delete m.auto;
    if (d.kind === 'grow') { const t = C.toWall(q, m.wall, rx, rz), step = n => Math.round(n / .0254) * .0254; m.w = Math.max(.25, step(Math.min(t.u, C.wallLen(q, m.wall)) - m.x)); if (C.isItem(m)) m.d = Math.max(.2, step(t.off - (m.off || 0))); C.fitMark(q, m); }
    else if (C.isWay(m)) { m.x = C.toWall(q, m.wall, rx + d.dx, rz + d.dz).u - m.w / 2; C.fitMark(q, m); }
    else A.moveTo(q, m, rx + d.dx, rz + d.dz);
    const shown = v.marks.find(o => o.id === m.id); if (shown && shown !== m) { delete shown.off; delete shown.d; Object.assign(shown, m); } redraw(); return true;
  }
  function up() {
    if (!d) return false; const o = d; d = null;
    if (o.kind === 'ink') { const b = P.box(h().plot.pts), pts = P.tidy(o.line, b.L, b.W); if (!pts) { x.toast(tr("The shape was not recognised. Draw the full outline in one stroke.", "आकार पहचाना नहीं गया। एक ही बार में पूरी सीमा बनाएँ।")); x.render(); return true; } E.draw = false; setPlot(pts.map(([X, Z]) => [r3(X + b.x), r3(Z + b.z)])); return true; }
    if (o.kind === 'node' || o.kind === 'side') { if (o.to) setPlot(o.to); else x.render(); return true; }
    if (o.kind === 'fit') { if (!o.live) { x.render(); return true; } if (o.to.bad) { x.toast(tr("{0}. Moved back.", "{0}। वापस रख दिया गया।", o.to.bad)); E.past.pop(); } else put(o.p.id, o.to.at); redo(); return true; }
    if (o.live) redo(); else x.render(); return true;
  }
  /* ---------- the same in 3D: hold an item and carry it ---------- */
  let c3 = null;
  const mover = {
    picked: () => !!E.item, tap: id => { E.item = id; x.render(); }, act: k => act(k),
    move(id, X, Z) {
      const q = r(), v = view(); if (c3?.id !== id) { snap(); c3 = { id, was: structuredClone(q.marks.find(o => o.id === id) || null) }; E.item = id; } const m = q.marks.find(o => o.id === id);
      if (!m) { const P0 = mine(), t = C.dropAt(P0.view, P0.points.find(o => o.id === id), X, Z, [...P0.view.guests, ...P0.points]); c3.p = t.at; c3.bad = t.bad; return { p: t.at, bad: t.bad }; }
      delete m.auto; A.moveTo(q, m, X, Z); const shown = v.marks.find(o => o.id === id); if (shown && shown !== m) { delete shown.off; delete shown.d; Object.assign(shown, m); } c3.bad = C.itemProblem(v, m); return { m, bad: c3.bad };
    },
    end(id) {
      const o = c3; c3 = null; if (!o) return; const q = r();
      if (o.bad) { x.toast(tr("{0}. Moved back.", "{0}। वापस रख दिया गया।", o.bad)); E.past.pop(); if (o.was) { const i = q.marks.findIndex(m => m.id === id); q.marks[i] = o.was; } } else if (o.p) put(id, o.p);
      redo();
    },
  };
  const bare = q => ({ ...q, points: q.points.filter(p => FITS.includes(p.key)), runs: [], transit: [], view: { ...q.view, guests: [] }, guests: [] });
  return {
    choose: id => { if (point(id)) mover.tap(id); },
    // The room as this step shows it, and a jump into a room from the 3D view.
    shown: q => (S.mk === 5 ? q : bare(q)), visit: (id, three = true) => { S.id = id; S.floor = r().floor; E.item = null; E.three = three; x.top(); },
    html: () => { own(); return [plot, kamre, naksha, saaman, three, sujhav][S.mk](); }, act, change, down, move, up, snap, busyDrag: () => !!d,
    flat: () => { E.three = false; },
    has3d: () => S.mk === 4 || (S.mk > 2 && E.three),
    paint: scene => { const P0 = hp().rooms; const o = { wires: false, measure: false, mover, item: E.item }; if (S.mk === 4 && !S.id) scene.set([...P0.values()].filter(q => q.view.floor === S.floor).map(bare), { house: true }); else scene.set([S.mk === 5 ? P0.get(S.id) : bare(P0.get(S.id))], o); },
    // After a room moved or changed size: doors and windows that were placed for the person follow it.
    settle: () => { if (h()?.plot) { if (h().step < 6) { sync(); Y.again(h(), rs()); } x.touch(); x.keep(...all()); } },
    apart: (a, b, yes) => { const k = Y.pair(a, b); h().apart = h().apart.filter(o => o !== k); if (yes) h().apart.push(k); },
  };
}
