import { tr, two, lazy, lang, setLang, dot, named } from './lang.js';
import * as C from './core.js';
import * as H from './house.js';
import * as Scan from './scan.js';
import { KNOW, COLORS, boardParts } from './know.js';
import { planSvg, wallSvg, foundSvg, esc } from './draw.js';
import { shrink, flatten, toBlob, withGrid } from './photo.js';
import * as store from './store.js';
import * as update from './update.js';
import { maker, STEPS as MAKE } from './make.js';

const $ = s => document.querySelector(s), app = $('#app');
const inch = m => Math.round(m / .0254), size = r => `${C.ftIn(r.L)} x ${C.ftIn(r.W)}`;
const rooms = new Map(), houses = new Map();
const S = { view: 'home', hid: null, id: null, tab: 0, floor: 0, step: 2, wall: 0, role: 'lead', sel: null, mark: null, crop: null, hot: null, plus: null, wires: true, flat: false, busy: '', sure: null, queue: [], auto: true, live: null, what: 'board', mk: 0 };
let std = C.newStandard(), HP = null, q = null, done = {}, scene = null, sceneBad = false, shop = null, ai = null, save = null;
const house = () => houses.get(S.hid), room = () => rooms.get(S.id), list = (h = house()) => (h ? h.order.map(id => rooms.get(id)).filter(Boolean) : []);
const boss = () => S.role === 'lead', locked = () => Object.keys(C.STD).some(k => used(k) && !std[k].ok), used = k => HP && [...HP.rooms.values()].some(x => x.points.some(p => p.key === k));

/* ---------- saving ---------- */
let timer, dirty = new Set();
function keep(...ks) { for (const k of ks.length ? ks : ['r:' + S.id]) dirty.add(k); clearTimeout(timer); timer = setTimeout(flush, 250); }
async function flush() {
  const ks = [...dirty]; dirty.clear();
  for (const k of ks) { const v = k === 'std' ? std : k[0] === 'h' ? houses.get(k.slice(2)) : rooms.get(k.slice(2)); if (v && !(await store.put(k, v))) toast(tr("Not saved. The device may be low on storage. Save the house to a file.", "सेव नहीं हुआ। फ़ोन में जगह कम हो सकती है। घर को फ़ाइल में सेव करें।")); }
}
addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => document.hidden && flush());
const place = () => { try { sessionStorage.bijli = JSON.stringify({ view: S.view, hid: S.hid, id: S.id, tab: S.tab, floor: S.floor, step: S.step, mk: S.mk, wall: S.wall, role: S.role }); } catch {} };
let tt; function toast(t) { $('#toast').textContent = t; clearTimeout(tt); tt = setTimeout(() => { $('#toast').textContent = ''; }, 5000); }
const touch = () => { HP = null; };
function talk(l) { setLang(l); document.documentElement.lang = lang(); window.BijliPhone?.lang?.(lang()); shop = null; touch(); if (scene) scene.key = ''; }
function replan() {
  if (!house()) { HP = q = null; done = {}; return; }
  HP ??= H.planHouse(house(), list(), std); q = HP.rooms.get(S.id) || null;
  done = q ? Object.fromEntries(q.points.filter(p => C.isDone(room(), p, std)).map(p => [p.id, true])) : {};
  if (q && !q.points.some(p => p.id === S.sel)) S.sel = null; if (!HP.circuits.some(c => c.id === S.hot)) S.hot = null;
}

/* ---------- frame ---------- */
const TABS = lazy([two("Plan", "नक्शा"), two("3D view", "3D घर"), two("Main DB", "मेन DB"), two("Progress", "प्रगति")]), STEPS = lazy([two("Room", "कमरा"), two("Walls", "दीवारें"), two("3D guide", "3D गाइड"), two("Checks", "जाँच")]);
const roles = cls => (S.view === 'make' || (cls && S.view === 'home') ? '' : `<span class="row pick ${cls}" role="group" aria-label="${tr("View as", "किस रूप में देखें")}"><button data-a="role" data-v="lead" aria-pressed="${boss()}">${tr("Supervisor", "सुपरवाइज़र")}</button><button data-a="role" data-v="team" aria-pressed="${!boss()}">${tr("Worker", "कारीगर")}</button></span>`);
function render() {
  const id = document.activeElement?.id; if (!house() && ['house', 'room', 'make'].includes(S.view)) S.view = 'home'; if (S.view === 'room' && !room()) S.view = 'house';
  if (!boss()) { S.tab = Math.max(1, S.tab); S.step = Math.max(2, S.step); }
  if (S.view === 'make' && !boss()) S.view = 'home';
  if (S.view === 'make') replan(); if (S.view === 'house' || S.view === 'room') { replan(); const f = list().map(r => r.floor); if (f.length && !f.includes(S.floor)) S.floor = Math.max(...f.filter(x => x < S.floor), 0); }
  const nav = (names, cur, a, from) => `<nav aria-label="${tr("Sections", "भाग")}">${names.map((s, i) => (i < from ? '' : `<button data-a="${a}" data-v="${i}" ${cur === i ? 'aria-current="step"' : ''}>${s}</button>`)).join('')}</nav>`;
  const title = { home: tr("Bijli Guide", "बिजली गाइड"), house: named(house()?.name) || tr("House", "घर"), make: named(house()?.name) || tr("New house", "नया घर"), room: q?.view.title, std: tr("Standards", "मानक"), know: tr("Reference guide", "जानकारी") }[S.view];
  app.innerHTML = `<header>${S.view === 'home' ? '' : `<button data-a="up">${S.view === 'room' ? tr("House", "घर") : S.view === 'house' || S.view === 'make' ? tr("All houses", "सभी घर") : tr("Back", "वापस")}</button>`}<h1>${esc(title)}</h1>
  ${roles('roomy')}<button class="${S.view === 'home' ? '' : 'roomy'}" data-a="lang" lang="${lang() === 'hi' ? 'en' : 'hi'}">${lang() === 'hi' ? 'English' : 'हिन्दी'}</button></header>
  ${S.view === 'make' ? `<nav class="mk" aria-label="${tr("New house", "नया घर")}">${MAKE.map((s, i) => `<button data-a="mk" data-v="${i}" ${S.mk === i ? 'aria-current="step"' : ''} ${i > house().step ? 'disabled' : ''}>${i + 1}. ${s}</button>`).join('')}</nav>` : S.view === 'house' ? nav(TABS, S.tab, 'tab', boss() ? 0 : 1) : S.view === 'room' ? nav(STEPS, S.step, 'step', boss() ? 0 : 2) : ''}
  <main>${S.view === 'home' ? home() : S.view === 'make' ? mk.html() : S.view === 'std' ? standard() : S.view === 'know' ? know() : S.view === 'house' ? [naksha, ghar3d, mainbox, kaam][S.tab]() : [setup, S.crop ? crop : room().walls[S.wall].found ? review : walls, guide, check][S.step]()}</main>`;
  if (S.view === 'home' || (S.view === 'make' && mk.has3d()) || (S.view === 'house' && S.tab === 1) || (S.view === 'room' && S.step === 2 && !S.flat)) show3d();
  const chip = $('.chips [aria-pressed=true]'), tab = $('nav [aria-current]'); for (const e of [chip, tab]) if (e) e.parentNode.scrollLeft = e.offsetLeft - e.parentNode.offsetLeft - (e.parentNode.clientWidth - e.offsetWidth) / 2;
  if (id) document.getElementById(id)?.focus({ preventScroll: true });
  place();
}
const bar = g => `<div class="bar"><i style="width:${g.total ? g.done / g.total * 100 : 0}%"></i></div>`;
const wide = () => Math.min(app.clientWidth || 380, 1440) * (innerWidth > 820 ? .58 : .92);

/* ---------- home ---------- */
function home() {
  const ok = Object.values(std).filter(s => s.ok).length, n = Object.keys(std).length;
  return `<section class="hero"><div><h2>${tr("Complete electrical planning for a house", "पूरे घर की वायरिंग की योजना")}</h2><p>${tr("Enter the plot size, choose the rooms and place the appliances. The app plans every light, fan, switch, socket and wire route.", "प्लॉट का नाप दें, कमरे चुनें और सामान रखें। ऐप हर लाइट, पंखे, स्विच, सॉकेट और तार के रास्ते की योजना बनाएगा।")}</p>
  <div class="row">${boss() ? tr("<button class=\"main\" data-a=\"mknew\">Plan a new house</button>", "<button class=\"main\" data-a=\"mknew\">नया घर बनाएँ</button>") : ''}<button data-a="demo">${tr("View sample house", "नमूना घर देखें")}</button></div></div><div id="three"></div></section>
  <div class="as"><b>${tr("View as", "किस रूप में देखें")}</b>${roles('')}</div>
  ${houses.size ? `<h2>${tr("Houses", "घर")}</h2><div class="grid">${[...houses.values()].map(h => { const rs = list(h), p = H.planHouse(h, rs, std), g = H.houseProgress(h, p, std, rooms); if (h.step < 6) return `<article class="card"><h3>${esc(named(h.name) || tr("New house", "नया घर"))}</h3><p>${rs.length ? tr("Rooms: {0}", "कमरे: {0}", rs.length) : tr("Layout not created yet", "नक्शा बाकी है")}</p>${bar({ done: h.step, total: 6 })}<p>${tr("Next step: {0}", "अगला चरण: {0}", MAKE[Math.min(5, h.step)])}</p><div class="row">${boss() ? `<button class="main" data-a="open" data-v="${h.id}">${tr("Continue", "आगे बढ़ें")}</button><button class="${S.sure === h.id ? 'bad' : ''}" data-a="delhouse" data-v="${h.id}">${S.sure === h.id ? tr("Confirm delete", "हटाना पक्का करें") : tr("Delete", "हटाएँ")}</button>` : tr("<small>The supervisor is still planning this house</small>", "<small>सुपरवाइज़र अभी इस घर की योजना बना रहे हैं</small>")}</div></article>`; return `<article class="card"><h3>${esc(named(h.name) || tr("House", "घर"))}</h3><p>${tr("Rooms: {0}, circuits: {1}", "कमरे: {0}, सर्किट: {1}", rs.length, p.circuits.length)}</p>${bar(g)}<p>${g.signed ? tr("House complete", "पूरा घर तैयार") : tr("Points completed: {0} / {1}", "पूरे हुए पॉइंट: {0} / {1}", g.done, g.total)}</p><div class="row"><button class="main" data-a="open" data-v="${h.id}">${tr("Open", "खोलें")}</button>${boss() ? `<button class="${S.sure === h.id ? 'bad' : ''}" data-a="delhouse" data-v="${h.id}">${S.sure === h.id ? tr("Confirm delete", "हटाना पक्का करें") : tr("Delete", "हटाएँ")}</button>` : ''}</div></article>`; }).join('')}</div>` : ''}
  ${boss() ? `<details class="quick"><summary>${tr("Start from a ready-made plan", "तैयार नक्शे से शुरू करें")}</summary><p>${tr("Choose the closest plan, then change the rooms.", "सबसे मिलता-जुलता नक्शा चुनें, फिर कमरे बदलें।")}</p><div class="row">${Object.entries(H.TEMPLATES).map(([k, t]) => `<button data-a="new" data-v="${k}">${t.label}</button>`).join('')}<button data-a="new" data-v="">${tr("Blank plan", "खाली नक्शा")}</button></div></details>` : ''}
  <div class="row"><label class="btn">${tr("Open from file", "फ़ाइल से खोलें")}<input id="import" type="file" accept=".json,application/json" data-c="import"></label></div>
  <div class="grid"><section class="card"><h3>${tr("Standards: {0} / {1} approved", "मानक: {0} / {1} मंज़ूर", ok, n)}</h3><p>${boss() ? tr("Check and approve the heights, wire sizes and MCB ratings. Workers see them only after approval.", "ऊँचाई, तार और MCB जाँचकर मंज़ूर करें। मंज़ूरी के बाद ही ये कारीगरों को दिखेंगे।") : tr("These values are approved by the supervisor.", "ये मान सुपरवाइज़र मंज़ूर करते हैं।")}</p>${boss() ? tr("<button data-a=\"std\">Open standards</button>", "<button data-a=\"std\">मानक खोलें</button>") : ''}</section>
  <section class="card"><h3>${tr("Reference guide", "जानकारी")}</h3><p>${tr("What each item is, the materials required, how to install it and what to check before plastering.", "हर चीज़ क्या है, कौन सा सामान लगेगा, कैसे लगाना है और प्लास्टर से पहले क्या जाँचना है।")}</p><button data-a="know">${tr("Open guide", "जानकारी खोलें")}</button></section></div>
  ${update.line()}<p><small>${tr("All data is stored only on this device. {0}Switching between Supervisor and Worker is not protected by a password.", "सारा डेटा सिर्फ़ इसी डिवाइस में सेव होता है। {0}सुपरवाइज़र और कारीगर के बीच बदलने पर पासवर्ड नहीं है।", window.claude ? tr("Photos are sent to Claude for recognition; you can turn this off. ", "पहचान के लिए फ़ोटो Claude को भेजी जाती है; इसे बंद किया जा सकता है। ") : '')}</small></p>`;
}

/* ---------- house: floor plan ---------- */
const floors = () => [...new Set(list().map(r => r.floor))].sort();
const floorRow = add => { const f = floors(); return f.length > 1 || add ? `<div class="row">${f.length > 1 ? f.map(x => `<button data-a="floor" data-v="${x}" aria-pressed="${S.floor === x}">${H.floorName(x)}</button>`).join('') : ''}${add && f.length && f.at(-1) < 3 ? tr("<button data-a=\"addfloor\">+ Add floor</button>", "<button data-a=\"addfloor\">+ मंज़िल जोड़ें</button>") : ''}</div>` : ''; };
const types = a => Object.entries(C.ROOMS).map(([k, t]) => `<button data-a="${a}" data-v="${k}">${t}</button>`).join('');
const issueList = (items, go) => { const seen = new Set(), loose = new Set(items.filter(i => i.loose).map(i => i.room)); return items.filter(i => !(loose.has(i.room) && i.follows)).filter(i => { const k = i.room + i.text; return !seen.has(k) && seen.add(k); }).sort((a, b) => (a.level !== 'error') - (b.level !== 'error')).map(i => `<p class="issue ${i.level}">${go ? `<b>${esc(HP.V.get(i.room)?.title || '')}:</b> ` : ''}${esc(i.text)}${go ? `<button data-a="fix" data-v="${i.room}|${i.id || ''}">${tr("View", "देखें")}</button>` : i.id && q?.points.some(p => p.id === i.id && p.placed) ? `<button data-a="sel" data-v="${i.id}">${tr("View", "देखें")}</button>` : ''}</p>`).join(''); };
const ftin = (k, m, t) => { const n = inch(m); return `<label class="f">${tr("{0} (ft)", "{0} (फ़ुट)", t)}<input id="${k}f" data-c="dim" data-k="${k}" type="number" inputmode="numeric" min="2" max="49" value="${Math.floor(n / 12)}"></label><label class="f">${tr("{0} (inch)", "{0} (इंच)", t)}<input id="${k}i" data-c="dim" data-k="${k}" type="number" inputmode="numeric" min="0" max="11" value="${n % 12}"></label>`; };
function spare(r) { return [0, 1, 2, 3].filter(s => [[1.6, 1.6], [2.2, 1.1]].some(([L, W]) => H.placeBeside(list(), r, s, { id: 'x', L, W }))); }
function naksha(make = false) {
  const rs = list(), r = rs.find(x => x.id === S.id && x.floor === S.floor), v = r && HP.V.get(r.id);
  const name = `<label class="f" style="max-width:420px">${tr("House name", "घर का नाम")}<input id="hname" data-c="hname" maxlength="60" placeholder="${tr("Example: Sharma residence", "जैसे: शर्मा निवास")}" value="${esc(named(house().name))}"></label>`;
  if (!rs.filter(x => !make || x.floor === S.floor).length && !make) return `${name}<h2 style="margin-top:24px">${tr("Which room does the main door open into?", "मुख्य दरवाज़ा किस कमरे में खुलता है?")}</h2><p>${tr("This will be the first room. The others are attached to it.", "यह पहला कमरा होगा। बाकी कमरे इसके साथ जुड़ते जाएँगे।")}</p><div class="row">${types('first')}</div>`;
  const near = v ? [...new Map(v.sides.flatMap(s => s).map(s => [s.room, s])).values()] : [], joined = id => HP.links.some(l => (l.a === r.id && l.b === id) || (l.b === r.id && l.a === id));
  return `<div class="side"><section>${floorRow(!make)}<div class="plan" id="plan">${planSvg(HP, { floor: S.floor, sel: r?.id, plus: r ? spare(r) : [], px: wide(), plot: house().plot, grips: !!r, boards: !make })}</div>
  ${make ? '' : tr("<p class=\"key pk\"><span>Switchboard</span><span>Main DB</span></p>", "<p class=\"key pk\"><span>स्विच बोर्ड</span><span>मेन DB</span></p>")}<p><small>${tr("Select a room, then drag it to move it. It snaps to rooms nearby. Use + to add a room on that side.", "कमरा चुनें, फिर खींचकर खिसकाएँ। पास लाने पर वह अपने आप जुड़ जाएगा। किसी तरफ़ नया कमरा जोड़ने के लिए + दबाएँ।")}</small></p></section>
  <section>${S.plus !== null && r ? `<div class="card"><h3>${tr("Choose a room to add {1} {0}", "{0} के {1} कौन सा कमरा जोड़ना है?", esc(v.title), [tr("above", "ऊपर"), tr("to the right of", "दाईं तरफ़"), tr("below", "नीचे"), tr("to the left of", "बाईं तरफ़")][S.plus])}</h3><div class="row">${types('attach')}</div><button data-a="plusno">${tr("Cancel", "रद्द करें")}</button></div>` : r ? `<div class="card"><h2>${esc(v.title)}</h2>
  <label class="f">${tr("Name", "नाम")}<input id="name" data-c="name" maxlength="60" value="${esc(named(r.name))}" placeholder="${C.ROOMS[r.type]}"></label>
  <div class="form">${ftin('L', r.L, tr("Left to right", "बाएँ से दाएँ"))}${ftin('W', r.W, tr("Top to bottom", "ऊपर से नीचे"))}</div>
  ${make ? `<label class="f" style="max-width:240px;margin-bottom:12px">${tr("Room type", "कमरे का प्रकार")}<select id="rtype" data-c="rtype">${Object.entries(C.ROOMS).map(([k, t]) => `<option value="${k}" ${k === r.type ? 'selected' : ''}>${t}</option>`).join('')}</select></label>` : ''}<div class="row">${make ? '' : tr("<button class=\"main\" data-a=\"room\" data-v=\"1\">Walls and photos</button><button data-a=\"room\" data-v=\"2\">3D guide</button>", "<button class=\"main\" data-a=\"room\" data-v=\"1\">दीवारें और फ़ोटो</button><button data-a=\"room\" data-v=\"2\">3D गाइड</button>")}<button data-a="turn">${tr("Rotate", "घुमाएँ")}</button><button class="bad" data-a="delroom" data-v="${r.id}">${S.sure === r.id ? tr("Confirm delete", "हटाना पक्का करें") : tr("Delete", "हटाएँ")}</button></div>
  <h3 style="margin:18px 0 6px">${tr("Adjoining rooms", "साथ के कमरे")}</h3>${near.map(s => `<div class="near"><b>${esc(s.name)}</b>${joined(s.room) ? `<button data-a="split" data-v="${s.room}">${tr("Remove door", "दरवाज़ा हटाएँ")}</button>` : `<button data-a="join" data-v="${s.room}|door">${tr("Add door", "दरवाज़ा लगाएँ")}</button><button data-a="join" data-v="${s.room}|arch">${tr("Open passage", "खुला रास्ता")}</button>`}</div>`).join('') || tr("<p>None. Drag this room next to another one.</p>", "<p>कोई नहीं। इसे खींचकर दूसरे कमरे से सटाएँ।</p>")}
  <div class="near"><b>${tr("Outside", "बाहर")}</b><button data-a="outdoor">${tr("Add outside door", "बाहर का दरवाज़ा लगाएँ")}</button></div></div>` : `<div class="card">${name}<p>${tr("Select a room on the plan to edit it.", "बदलने के लिए नक्शे में कमरा चुनें।")}</p></div>`}
  ${make || !house().plot ? '' : tr("<div class=\"row\"><button data-a=\"reopen\" data-v=\"4\">Add or remove items</button><button data-a=\"reopen\" data-v=\"0\">Change plot and rooms</button></div>", "<div class=\"row\"><button data-a=\"reopen\" data-v=\"4\">सामान जोड़ें या हटाएँ</button><button data-a=\"reopen\" data-v=\"0\">प्लॉट और कमरे बदलें</button></div>")}${issueList((make ? HP.notes : HP.issues).filter(i => (r ? i.room === r.id : true)), true)}</section></div>`;
}

/* ---------- house: 3D, main box, progress ---------- */
function ghar3d() {
  const c = HP.circuits.find(x => x.id === S.hot), here = HP.circuits.filter(x => x.floor === S.floor);
  return `<div class="guide"><section>${floorRow()}<div id="three"></div><p class="key hk"><span>${tr("Main DB circuits", "मेन DB के सर्किट")}</span><span>${tr("Selected circuit", "चुना हुआ सर्किट")}</span></p><p><small>${tr("Select a room name to open its guide. Drag to rotate, pinch to zoom.", "कमरे का नाम चुनने पर उसका गाइड खुलेगा। घुमाने के लिए खींचें, ज़ूम करने के लिए दो उँगलियाँ इस्तेमाल करें।")}</small></p></section>
  <section><h2>${tr("Circuit routes", "सर्किट के रास्ते")}</h2><p>${tr("Select a circuit to see its full route.", "पूरा रास्ता देखने के लिए सर्किट चुनें।")}</p>${circuitList(here)}${c ? tr("<button data-a=\"hot\" data-v=\"\">Show all circuits</button>", "<button data-a=\"hot\" data-v=\"\">सभी सर्किट दिखाएँ</button>") : ''}</section></div>`;
}
const safe = () => boss() || !locked();
const circuitList = cs => `<ul class="list cir">${cs.map(c => `<li><button data-a="hot" data-v="${c.id}" aria-pressed="${S.hot === c.id}"><em>${c.id}</em><span>${esc(c.name)}</span><em>${safe() ? c.mcb + 'A' : ''}</em>${safe() ? `<small>${tr("{0} sq mm, {1} W, {2} m{3}", "{0} sq mm, {1} W, {2} मीटर{3}", c.wire, c.watt, Math.round(c.len), HP.supply.phase === 3 ? tr(", phase {0}", ", फ़ेज़ {0}", 'RYB'[c.phase]) : '')}</small>` : ''}</button></li>`).join('')}</ul>`;
function mainbox() {
  const s = HP.supply, h = house(), c = HP.circuits.find(x => x.id === S.hot), lock = tr("<p class=\"lock\">MCB and wire details appear after the supervisor's approval. Do not start work on the main DB until then.</p>", "<p class=\"lock\">MCB और तार की जानकारी सुपरवाइज़र की मंज़ूरी के बाद दिखेगी। तब तक मेन DB का काम शुरू न करें।</p>");
  if (!safe()) return `<h2>${tr("Main DB", "मेन DB")}</h2>${lock}`;
  const face = b => { const ways = b.circuits.length + Math.max(2, Math.ceil(b.circuits.length * .2)), main = b.sub || s; return `<h3 style="margin-top:22px">${tr("{0}, in {1}", "{0}, {1} में", esc(b.name), esc(HP.V.get(b.room).title))}</h3>${b.sub ? `<p>${tr("Fed from the ground floor DB by a {0} sq mm cable, about {1} m long, through a {2}A MCB.", "ग्राउंड फ़्लोर के DB से {0} sq mm का तार, लगभग {1} मीटर, {2}A MCB से होकर।", b.sub.wire, Math.round(b.sub.len), b.sub.mcb)}</p>` : ''}
  <div class="dbx"><div class="ms wide">${main.mcb}A<small>${tr("Main switch", "मेन स्विच")}</small></div>${[...new Set(b.circuits.map(x => x.rccb))].sort().map(n => `<div class="rc wide">30 mA<small>${tr("RCCB {0}", "RCCB {0}", n)}</small></div>${b.circuits.filter(x => x.rccb === n).map(x => `<button data-a="hot" data-v="${x.id}" aria-pressed="${S.hot === x.id}" aria-label="${x.id}, ${esc(x.name)}">${x.id}<small>${x.mcb}A</small></button>`).join('')}`).join('')}${Array.from({ length: ways - b.circuits.length }, () => tr("<div class=\"em\">Spare</div>", "<div class=\"em\">खाली</div>")).join('')}</div>`; };
  const near = c && (() => { const t = HP.V.get(c.room), via = HP.rooms.get(c.room).via.map(id => HP.V.get(id).title); return `<section class="card"><h3>${c.id}: ${esc(c.name)}</h3><dl><dt>${tr("MCB", "MCB")}</dt><dd>${c.mcb}A</dd><dt>${tr("Wire", "तार")}</dt><dd>${tr("{0} sq mm", "{0} sq mm", c.wire)}</dd><dt>${tr("Load", "लोड")}</dt><dd>${c.watt} W, ${(c.watt / 230).toFixed(1)}A</dd><dt>${tr("Length", "लंबाई")}</dt><dd>${tr("{0} m", "{0} मीटर", Math.round(c.len))}</dd><dt>${tr("Voltage drop", "वोल्टेज में गिरावट")}</dt><dd>${c.drop.toFixed(1)}%</dd><dt>${tr("RCCB", "RCCB")}</dt><dd>${c.rccb}</dd>${s.phase === 3 ? `<dt>${tr("Phase", "फ़ेज़")}</dt><dd>${'RYB'[c.phase]}</dd>` : ''}${h.inverter ? `<dt>${tr("Inverter backup", "इन्वर्टर पर")}</dt><dd>${c.backup ? tr("Yes", "हाँ") : tr("No", "नहीं")}</dd>` : ''}</dl><p><b>${tr("Route:", "रास्ता:")}</b> ${tr("Main DB, {0}", "मेन DB, {0}", via.map(esc).join(', ') || esc(t.title))}</p><p><b>${tr("Supplies:", "इस पर:")}</b> ${c.pts.map(p => esc(HP.V.get(p.room).title + ' ' + HP.rooms.get(p.room).points.find(x => x.id === p.id).label)).join(', ')}</p><button data-a="see" data-v="${c.id}">${tr("View route in 3D", "रास्ता 3D में देखें")}</button></section>`; })();
  const hubs = f => [...HP.V.values()].filter(v => v.floor === f && ['hall', 'dining', 'passage', 'stairs', 'study', 'bedroom'].includes(v.type)), m = HP.materials;
  return `<div class="side"><section><h2>${tr("Main DB", "मेन DB")}</h2>${locked() ? tr("<p class=\"issue\">This is based on initial values that are not approved yet. <button data-a=\"std\">Review</button></p>", "<p class=\"issue\">यह शुरुआती मानों पर आधारित है, जो अभी मंज़ूर नहीं हैं।<button data-a=\"std\">जाँचें</button></p>") : ''}
  <div class="stat"><div><b>${tr("{0} kW", "{0} kW", (s.watt / 1000).toFixed(1))}</b>${tr("total connected load", "कुल जुड़ा हुआ लोड")}</div><div><b>${tr("{0} kW", "{0} kW", (s.demand / 1000).toFixed(1))}</b>${tr("estimated actual demand", "अनुमानित वास्तविक माँग")}</div><div><b>${s.phase === 3 ? tr("3 phase", "3 फ़ेज़") : tr("1 phase", "1 फ़ेज़")}</b>${tr("connection", "कनेक्शन")}</div><div><b>${s.mcb}A</b>${tr("main switch, {0} sq mm", "मेन स्विच, {0} sq mm", s.wire)}</div></div>
  ${HP.boxes.map(face).join('')}<p><small>${tr("Each RCCB protects a separate section, so that one fault does not cut the supply to the whole house. Spare ways are kept for future use. The estimate assumes 70% of lights, 40% of small sockets, all ACs, the largest heavy appliance, and 40% of the others. Confirm the actual load with the electricity company and a qualified electrician.", "हर RCCB अलग हिस्से की सुरक्षा करता है, ताकि एक ख़राबी से पूरे घर की बिजली न जाए। खाली जगह आगे के काम के लिए है। अनुमान: लाइट 70%, छोटे सॉकेट 40%, सभी AC, सबसे बड़ा एक भारी उपकरण और बाकी 40%। असली लोड बिजली कंपनी और योग्य इलेक्ट्रीशियन से पक्का करें।")}</small></p></section>
  <section>${near || tr("<section class=\"card\"><p style=\"margin:0\">Select any MCB to see its details.</p></section>", "<section class=\"card\"><p style=\"margin:0\">पूरी जानकारी देखने के लिए कोई भी MCB चुनें।</p></section>")}
  ${boss() ? `<section class="card drop"><h3>${tr("Settings", "सेटिंग")}</h3><div class="row"><label class="f">${tr("Connection", "कनेक्शन")}<select id="phase" data-c="phase">${[[0, tr("Choose automatically from the load", "लोड के अनुसार अपने आप चुनें")], [1, tr("1 phase", "1 फ़ेज़")], [3, tr("3 phase", "3 फ़ेज़")]].map(([v, t]) => `<option value="${v}" ${h.phase === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
  ${HP.boxes.map(b => `<label class="f" style="margin:10px 0">${tr("Location of {0}", "{0} किस कमरे में?", esc(b.name))}<select id="box${b.floor}" data-c="box" data-k="${b.floor}">${hubs(b.floor).map(v => `<option value="${v.id}" ${v.id === b.room ? 'selected' : ''}>${esc(v.title)}</option>`).join('')}</select></label>`).join('')}
  <label class="check"><input id="inv" type="checkbox" data-c="inv" ${h.inverter ? 'checked' : ''}><span>${tr("Inverter backup for lights, fans and small sockets", "लाइट, पंखे और छोटे सॉकेट इन्वर्टर पर चलाएँ")}</span></label></section>` : ''}
  <section><h2 style="margin-top:24px">${tr("Materials for the whole house", "पूरे घर का सामान")}</h2><dl>${goods(m)}</dl><p><small>${tr("Wire quantities include phase, neutral, earth and 10% extra. Check against site measurements before buying.", "तार में फ़ेज़, न्यूट्रल, अर्थ और 10% अतिरिक्त शामिल है। ख़रीदने से पहले साइट के नाप से मिलाएँ।")}</small></p></section></section></div>`;
}
const goods = m => `${Object.entries(m.wire).map(([k, v]) => `<dt>${tr("Wire {0} sq mm", "तार {0} sq mm", k)}</dt><dd>${tr("{0} m", "{0} मीटर", v)}</dd>`).join('')}<dt>${tr("Conduit", "पाइप")}</dt><dd>${tr("{0} m", "{0} मीटर", m.pipe)}</dd>${Object.entries(m.mcb).map(([k, v]) => `<dt>${tr("MCB {0}A", "MCB {0}A", k)}</dt><dd>${v}</dd>`).join('')}${Object.entries(m.items).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}`;
function kaam() {
  const h = house(), g = H.houseProgress(h, HP, std, rooms);
  return `<div class="gate ${g.signed ? 'go' : ''}"><h2>${g.signed ? tr("Complete. The supply can be switched on", "घर तैयार है। बिजली चालू की जा सकती है") : g.ready ? tr("Work complete. Supervisor approval pending", "काम पूरा है। सुपरवाइज़र की मंज़ूरी बाकी है") : tr("Do not switch on the supply yet", "अभी बिजली चालू न करें")}</h2>${g.reasons.length ? `<ul>${g.reasons.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}${boss() ? `<div class="row">${g.signed ? tr("<button data-a=\"hunsign\">Withdraw approval</button>", "<button data-a=\"hunsign\">मंज़ूरी वापस लें</button>") : `<button class="main" data-a="hsign" ${g.ready ? '' : 'disabled'}>${tr("Approve the whole house", "पूरे घर को मंज़ूरी दें")}</button>`}</div>` : ''}</div>
  <div class="two"><section><h2 style="margin-top:22px">${tr("Points completed: {0} / {1}", "पूरे हुए पॉइंट: {0} / {1}", g.done, g.total)}</h2>${g.rows.map(r => `<div class="near"><b>${esc(r.title)}<br><small>${r.signed ? tr("Approved for plastering", "प्लास्टर की मंज़ूरी मिल गई") : `${tr("Points: {0} / {1}, {2}", "पॉइंट: {0} / {1}, {2}", r.done, r.total, r.noProof.length ? tr("photos remaining: {0}", "बाकी फ़ोटो: {0}", r.noProof.length) : tr("all photos added", "सभी फ़ोटो पूरी"))}`}</small></b><button data-a="goroom" data-v="${r.id}">${tr("Open", "खोलें")}</button></div>`).join('')}</section>
  <section><h2 style="margin-top:22px">${tr("Final tests", "अंतिम जाँच")}</h2><p>${tr("After plastering and fitting, before the supply is switched on. To be done by a qualified electrician with a meter.", "प्लास्टर और फ़िटिंग के बाद, बिजली चालू करने से पहले। यह जाँच योग्य इलेक्ट्रीशियन मीटर से करें।")}</p>${Object.entries(H.TESTS).map(([k, t]) => `<label class="check" style="color:inherit"><input type="checkbox" id="t-${k}" data-c="test" data-k="${k}" ${h.tests[k] ? 'checked' : ''}><span>${t}</span></label>`).join('')}</section></div>
  ${issueList(HP.issues, true)}<div class="row"><button data-a="report">${window.BijliPhone ? tr("Share report", "रिपोर्ट भेजें") : tr("Copy report", "रिपोर्ट कॉपी करें")}</button>${save ? tr("<button data-a=\"export\">Save house to file</button>", "<button data-a=\"export\">घर को फ़ाइल में सेव करें</button>") : ''}</div>`;
}

/* ---------- one room ---------- */
const mini = () => `<div class="plan mini">${planSvg(HP, { floor: room().floor, sel: S.id, only: S.id, letters: true, px: 330 })}</div>`;
function setup() {
  const r = room();
  return `<div class="side"><section><h2>${tr("Room details", "कमरे की जानकारी")}</h2><div class="row">${Object.entries(C.ROOMS).map(([k, v]) => `<button data-a="type" data-v="${k}" aria-pressed="${r.type === k}">${v}</button>`).join('')}</div>
  <label class="f" style="max-width:420px">${tr("Name", "नाम")}<input id="name" data-c="name" maxlength="60" placeholder="${C.ROOMS[r.type]}" value="${esc(named(r.name))}"></label>
  <div class="form">${ftin('L', r.L, tr("Walls A and C", "दीवार A और C"))}${ftin('W', r.W, tr("Walls B and D", "दीवार B और D"))}${ftin('H', r.H, tr("Height", "ऊँचाई"))}</div>
  ${C.AC_ROOMS.includes(r.type) ? `<label class="f" style="max-width:260px">${tr("AC", "AC")}<select id="ac" data-c="ac">${[[0, tr("None", "नहीं लगेगा")], [1, tr("1 ton", "1 टन")], [1.5, tr("1.5 ton", "1.5 टन")], [2, tr("2 ton", "2 टन")]].map(([v, t]) => `<option value="${v}" ${r.ac === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>` : ''}
  ${r.type === 'bathroom' ? `<div class="row"><button data-a="geyser" aria-pressed="${r.geyser}">${tr("Geyser: {0}", "गीज़र: {0}", r.geyser ? tr("Yes", "हाँ") : tr("No", "नहीं"))}</button></div>` : ''}
  <div class="row"><button class="main" data-a="step" data-v="1">${tr("Next: wall photos", "आगे: दीवारों की फ़ोटो")}</button></div></section><section><h3>${tr("Wall positions", "कौन सी दीवार किस तरफ़ है")}</h3>${mini()}${[0, 1, 2, 3].map(w => `<p>${esc(H.wallTitle(q.view, w))}</p>`).join('')}</section></div>`;
}
const wallTabs = r => `<div class="thumbs" role="group" aria-label="${tr("Walls", "दीवारें")}">${C.WALLS.map((w, i) => `<button data-a="wall" data-v="${i}" aria-pressed="${S.wall === i}">${r.walls[i].flat ? `<img alt="" src="${r.walls[i].flat}">` : `<span>${q.view.marks.filter(m => m.wall === i).map(m => C.MARKS[m.type].label).join(', ') || tr("No photo", "फ़ोटो नहीं")}</span>`}${w}${r.walls[i].found ? tr(" (review)", " (जाँचें)") : ''}</button>`).join('')}</div>`;
const AINOTE = () => (ai ? `<label class="check"><input id="auto" type="checkbox" data-c="auto" ${S.auto ? 'checked' : ''}><span>${tr("Detect corners, doors, windows, items and existing boards automatically from photos. Photos are sent to Claude. Nothing is added to the plan without your approval.", "फ़ोटो से कोने, दरवाज़े, खिड़कियाँ, सामान और पुराने बोर्ड अपने आप पहचानें। फ़ोटो Claude को भेजी जाती है। आपकी मंज़ूरी के बिना नक्शे में कुछ नहीं जुड़ेगा।")}</span></label>` : '');
const busyNote = () => (S.busy ? `<p class="issue" role="status">${esc(S.busy)}</p>` : '');
function walls() {
  const r = room(), w = S.wall, d = r.walls[w], m = r.marks.find(x => x.id === S.mark && x.wall === w), order = { door: 0, arch: 0, window: 0 }, ks = C.marksFor(r.type), btn = k => `<button data-a="add" data-v="${k}">+ ${C.MARKS[k].label}</button>`, extra = k => C.MARKS[k].old || k === 'damp' || k === 'pillar';
  return `<div class="side"><section><h2>${esc(H.wallTitle(q.view, w))}</h2>${wallTabs(r)}${busyNote()}
  ${r.walls.some(x => x.photo) ? '' : `<section class="card drop"><h3>${tr("Add photos of all four walls", "चारों दीवारों की फ़ोटो एक साथ दें")}</h3><p>${tr("Select them in this order: A, B, C, D. Stand directly in front of each wall, hold the phone straight and include all four corners. Keep the light on.", "इस क्रम में चुनें: A, B, C, D। हर दीवार के ठीक सामने खड़े हों, फ़ोन सीधा रखें और चारों कोने दिखाएँ। लाइट जलाकर रखें।")}</p><label class="btn main">${tr("Select photos", "फ़ोटो चुनें")}<input id="photos" type="file" accept="image/*" multiple data-c="photos"></label></section>`}
  <div class="row"><label class="btn">${d.photo ? tr("Change photo", "फ़ोटो बदलें") : tr("Add a photo of this wall only", "सिर्फ़ इस दीवार की फ़ोटो")}<input id="photo" type="file" accept="image/*" data-c="photo"></label>
  ${d.photo ? `<button data-a="crop">${tr("Adjust corners", "कोने ठीक करें")}</button>${ai ? `<button data-a="ai" ${S.busy ? 'disabled' : ''}>${tr("Detect again", "दोबारा पहचानें")}</button>` : ''}<button data-a="nophoto">${tr("Remove photo", "फ़ोटो हटाएँ")}</button>` : ''}</div>${AINOTE()}
  <div class="wall" id="wall" style="max-width:${Math.round(C.wallLen(r, w) / r.H * 58)}vh">${wallSvg(r, q.view, w, { edit: true, mark: S.mark })}</div>
  <div class="row"><button class="main" data-a="next">${w < 3 ? tr("Next: {0}", "आगे: {0}", C.WALLS[w + 1]) : tr("View 3D guide", "3D गाइड देखें")}</button>${w < 3 ? tr("<button data-a=\"step\" data-v=\"2\">Skip to 3D</button>", "<button data-a=\"step\" data-v=\"2\">सीधे 3D देखें</button>") : ''}</div></section>
  <section>${mini()}<div id="markform">${markForm(m)}</div><h3>${tr("Items on this wall", "इस दीवार पर क्या है?")}</h3><div class="row">${ks.filter(k => !extra(k)).sort((a, b) => (order[a] ?? 1) - (order[b] ?? 1)).map(btn).join('')}</div><h3>${tr("Existing work or defects", "पुराना काम या ख़राबी")}</h3><div class="row">${ks.filter(extra).map(btn).join('')}</div></section></div>`;
}
function markForm(m) {
  if (!m) return tr("<p>Drag a marker to position it. Drag the round marker to resize it. Items with a dashed outline belong to another room and are edited there.</p>", "<p>निशान खींचकर सही जगह रखें। आकार बदलने के लिए गोल निशान खींचें। टूटी रेखा वाले निशान दूसरे कमरे के हैं और वहीं से बदलते हैं।</p>");
  const f = (k, t) => `<label class="f">${tr("{0} (inch)", "{0} (इंच)", t)}<input id="m${k}" data-c="mark" data-k="${k}" type="number" inputmode="numeric" min="0" value="${inch(m[k])}"></label>`;
  return `<section class="card" style="margin-bottom:16px"><h3>${C.MARKS[m.type].label}</h3><div class="form">${f('x', tr("Distance from left corner", "बाएँ कोने से दूरी"))}${f('w', tr("Width", "चौड़ाई"))}${f('h', tr("Height", "ऊँचाई"))}${C.isWay(m) ? '' : f('y', tr("Height above floor", "फ़र्श से ऊँचाई"))}</div>
  ${m.type === 'door' ? `<div class="row"><span>${tr("Hinge side", "कब्ज़ा किस तरफ़?")}</span><button data-a="hinge" data-v="left" aria-pressed="${m.hinge !== 'right'}">${tr("Left", "बाएँ")}</button><button data-a="hinge" data-v="right" aria-pressed="${m.hinge === 'right'}">${tr("Right", "दाएँ")}</button></div>` : ''}
  <button class="bad" data-a="unmark">${tr("Remove", "हटाएँ")}</button></section>`;
}
function crop() {
  const d = room().walls[S.wall], c = S.crop;
  return `<h2>${tr("{0}: mark the four corners", "{0}: चारों कोने लगाएँ", C.WALLS[S.wall])}</h2>${S.why ? `<p class="issue">${esc(S.why)}</p>` : ''}<p>${tr("Drag each marker to a corner of the wall: the ceiling at the top, the floor at the bottom. If furniture hides a corner, estimate it along the floor line.", "हर निशान खींचकर दीवार के कोने पर रखें: ऊपर छत, नीचे फ़र्श। सामान के पीछे छिपा कोना फ़र्श की रेखा पर अंदाज़े से रखें।")}</p>
  <div class="row"><button class="main" data-a="cropok" ${S.busy ? 'disabled' : ''}>${tr("Confirm corners", "कोने सही हैं")}</button><button data-a="cropno">${tr("Back", "वापस")}</button></div>${busyNote()}
  <div class="crop" id="crop"><img alt="${tr("Photo of {0}", "{0} की फ़ोटो", C.WALLS[S.wall])}" src="${d.photo}"><svg viewBox="0 0 1 1" preserveAspectRatio="none"><polygon fill="#c4581a22" stroke="#c4581a" stroke-width="3" vector-effect="non-scaling-stroke" points="${c.join(' ')}"/></svg>
  ${[tr("Top left", "ऊपर बायाँ"), tr("Top right", "ऊपर दायाँ"), tr("Bottom right", "नीचे दायाँ"), tr("Bottom left", "नीचे बायाँ")].map((t, i) => `<button type="button" id="c${i}" data-corner="${i}" aria-label="${tr("{0} corner, use the arrow keys to move it", "{0} कोना, ऐरो कुंजियों से खिसकाएँ", t)}" style="left:${c[i][0] * 100}%;top:${c[i][1] * 100}%"></button>`).join('')}<div id="loupe" hidden></div></div>`;
}
// Nothing from the photo enters the plan until it is ticked here.
function review() {
  const r = room(), f = r.walls[S.wall].found, n = f.items.filter(i => i.on).length, sure = i => (i.sure >= 80 ? tr("Clear", "साफ़ दिखा") : i.sure >= 60 ? tr("Likely", "संभावित") : tr("Uncertain", "पक्का नहीं"));
  return `<div class="side"><section><h2>${tr("{0}: items found in the photo", "{0}: फ़ोटो में मिली चीज़ें", C.WALLS[S.wall])}</h2>${wallTabs(r)}<div class="wall" style="max-width:${Math.round(C.wallLen(r, S.wall) / r.H * 64)}vh">${foundSvg(r, S.wall, f.items)}</div></section>
  <section>${f.warn ? `<p class="issue error">${esc(f.warn)}</p>` : ''}<p>${f.items.length ? tr("Keep the tick on correct items and clear it on the others. Change the name if it is wrong.", "सही चीज़ों पर टिक रखें, ग़लत से हटाएँ। नाम ग़लत हो तो बदलें।") : tr("Nothing was clearly recognised. Add items by hand, or adjust the corners and try again.", "कुछ साफ़ नहीं पहचाना गया। हाथ से जोड़ें, या कोने ठीक करके दोबारा कोशिश करें।")}</p>
  ${f.items.map((i, x) => `<div class="found"><input type="checkbox" id="f${x}" data-c="fon" data-k="${x}" aria-label="${tr("Add item {0}", "चीज़ {0} जोड़ें", x + 1)}" ${i.on ? 'checked' : ''} ${i.same ? 'disabled' : ''}><label class="f"><span hidden>${tr("Item", "चीज़")}</span><select id="ft${x}" data-c="ftype" data-k="${x}" aria-label="${tr("Item {0}: type", "चीज़ {0}: प्रकार", x + 1)}" ${i.same ? 'disabled' : ''}>${C.marksFor(r.type).map(k => `<option value="${k}" ${k === i.mark.type ? 'selected' : ''}>${x + 1}. ${C.MARKS[k].label}</option>`).join('')}</select></label><b>${sure(i)}</b><p>${tr("{0}{1}{2} x {3}, {4} from the left corner", "{0}{1}{2} x {3}, बाएँ कोने से {4}", i.same === 'plan' ? tr("Already on the plan. ", "नक्शे में पहले से है। ") : i.same ? tr("Already marked. ", "पहले से मार्क है। ") : '', i.saw ? `${esc(i.saw)}${dot()} ` : '', C.ftIn(i.mark.w), C.ftIn(i.mark.h), C.ftIn(i.mark.x))}</p>${i.doubts.length ? `<p class="lock">${esc(i.doubts.join(', '))}</p>` : ''}</div>`).join('')}
  <div class="row"><button class="main" data-a="accept">${n ? tr("Add {0} to the plan", "नक्शे में जोड़ें: {0}", n) : tr("Continue", "आगे बढ़ें")}</button><button data-a="crop">${tr("Adjust corners", "कोने ठीक करें")}</button><button data-a="reject">${tr("Add nothing", "कुछ न जोड़ें")}</button></div></section></div>`;
}
function values(p) {
  if (p.key === 'db') return `<dl><dt>${tr("Height", "ऊँचाई")}</dt><dd>${C.fmt(p.v)}</dd></dl>`;
  const s = std[p.key], shared = C.STD[p.key].feed === 'board', ok = s.ok && (!shared || std.board.ok), c = HP.circuits.find(x => x.id === p.circuit);
  if (!boss() && !ok) return tr("<p class=\"lock\">Supervisor approval of the height, wire and MCB is pending. Do not start work yet.</p>", "<p class=\"lock\">ऊँचाई, तार और MCB पर सुपरवाइज़र की मंज़ूरी बाकी है। अभी काम शुरू न करें।</p>");
  return `<dl><dt>${tr("Height", "ऊँचाई")}</dt><dd>${p.surface === 'ceiling' ? tr("Ceiling", "छत") : C.fmt(p.v)}</dd><dt>${tr("Wire", "तार")}</dt><dd>${tr("{0} sq mm", "{0} sq mm", s.wire)}</dd><dt>${tr("MCB", "MCB")}</dt><dd>${C.mcbOf(std, p.key)}A ${shared ? tr("(switchboard circuit)", "(बोर्ड का सर्किट)") : tr("(dedicated circuit)", "(अलग सर्किट)")}</dd>${c ? `<dt>${tr("Circuit", "सर्किट")}</dt><dd><button data-a="line" data-v="${c.id}">${tr("{0}, {1} m", "{0}, {1} मीटर", c.id, Math.round(c.len))}</button></dd>` : ''}</dl>${ok ? '' : tr("<p class=\"lock\">This is an initial value and is not approved yet. <button data-a=\"std\">Review</button></p>", "<p class=\"lock\">यह शुरुआती मान है, अभी मंज़ूर नहीं है।<button data-a=\"std\">जाँचें</button></p>")}`;
}
const ul = (a, t = 'ul') => `<${t}>${a.map(x => `<li>${esc(x)}</li>`).join('')}</${t}>`;
function facts(key, p) {
  const k = KNOW[key], bp = p?.id === 'board' && boardParts(q.points), via = p && q.via.map(id => HP.V.get(id).title);
  return `${p?.why ? `<details open><summary>${tr("Why here?", "यहाँ क्यों?")}</summary><p>${esc(p.why)}</p></details>` : ''}
  <details><summary>${tr("Materials required", "ज़रूरी सामान")}</summary>${bp ? `<p>${tr("{2} modules are required: switches {0}, regulators {1}, sockets 1. Use {4} of {3} modules.", "{2} मॉड्यूल चाहिए: स्विच {0}, रेगुलेटर {1}, सॉकेट 1। {3} मॉड्यूल का {4} लें।", bp.sw, bp.reg, bp.modules, bp.box, bp.two ? tr("two boxes", "दो बॉक्स") : tr("one box", "एक बॉक्स"))}</p>` : ''}${ul(k.bring)}</details>
  <details><summary>${tr("How to install", "कैसे लगाना है")}</summary>${ul(k.how, 'ol')}<p class="wires">${COLORS.map(([c, n, t]) => `<span><i style="background:${c}"></i>${n}: ${t}</span>`).join('')}</p></details>
  ${p && via.length ? `<details><summary>${tr("Wire route", "तार कहाँ से आता है")}</summary><p>${C.STD[key].feed === 'board' ? tr("From the switchboard of this room. Switchboard circuit: Main DB, {0}.", "इस कमरे के स्विच बोर्ड से। बोर्ड का सर्किट: मेन DB, {0}।", via.map(esc).join(', ')) : tr("Direct from the main DB: {0}.", "सीधे मेन DB से: {0}।", via.map(esc).join(', '))}</p></details>` : ''}
  <details><summary>${tr("Check before plastering", "प्लास्टर से पहले जाँचें")}</summary>${ul(k.check)}</details><details><summary>${tr("Mistake to avoid", "इस ग़लती से बचें")}</summary><p>${esc(C.STD[key].bad)}</p></details><p><small>${tr("This is general guidance. Confirm the measurements and fitting with a qualified electrician.", "यह सामान्य तरीका है। नाप और फ़िटिंग योग्य इलेक्ट्रीशियन से पक्की करें।")}</small></p>`;
}
function guide() {
  const r = room(), v = q.view, g = C.progress(r, q, std), i = q.points.findIndex(p => p.id === S.sel), p = q.points[i], lock = p && (!std[p.key].ok || !std.board.ok);
  return `<div class="guide"><section><div class="row" style="margin-top:0"><button data-a="flat" data-v="0" aria-pressed="${!S.flat}">${tr("3D room", "3D कमरा")}</button><button data-a="flat" data-v="1" aria-pressed="${S.flat}">${tr("Single wall", "एक दीवार")}</button><button data-a="wires" aria-pressed="${S.wires}">${tr("Show conduits", "पाइप दिखाएँ")}</button>${S.flat ? '' : tr("<button data-a=\"over\">Full room</button>", "<button data-a=\"over\">पूरा कमरा</button>")}</div>
  ${S.flat ? `<h3>${esc(H.wallTitle(v, S.wall))}</h3>${wallTabs(r)}<div class="wall" id="wall" style="max-width:${Math.round(C.wallLen(r, S.wall) / r.H * 64)}vh">${wallSvg(r, v, S.wall, { points: true, plan: q, sel: S.sel, done, wires: S.wires })}</div>${boss() ? `<p id="why" role="status">${tr("Drag a point to change its position.", "जगह बदलने के लिए पॉइंट को खींचें।")}</p><div class="row"><label class="f">${tr("Additional point on this wall", "इस दीवार पर अतिरिक्त पॉइंट")}<select id="extra">${Object.keys(C.STD).filter(k => !['board', 'fan', 'db', 'sw2'].includes(k)).map(k => `<option value="${k}">${C.STD[k].label}</option>`).join('')}</select></label><button data-a="extra" style="align-self:end">${tr("Add", "जोड़ें")}</button></div>` : ''}` : '<div id="three"></div>'}
  ${S.wires ? tr("<p class=\"key\"><span>Switchboard conduits</span><span>Circuits from the main DB</span><span>Circuits of other rooms</span></p>", "<p class=\"key\"><span>स्विच बोर्ड के पाइप</span><span>मेन DB से आने वाले सर्किट</span><span>दूसरे कमरों के सर्किट</span></p>") : ''}
  <p><small>${tr("Drag to rotate, pinch to zoom. Check old walls with a wire detector before breaking them.", "घुमाने के लिए खींचें, ज़ूम करने के लिए दो उँगलियाँ इस्तेमाल करें। पुरानी दीवार तोड़ने से पहले वायर डिटेक्टर से जाँचें।")}</small></p></section>
  <section>${p ? `<div class="card"><p style="margin:0">${i + 1} / ${q.points.length}</p><h2>${esc(p.label)}</h2><p>${esc(KNOW[p.key].what)}</p><p><b>${esc(C.whereText(v, p))}</b></p>${values(p)}${facts(p.key, p)}
  <div class="row"><button class="${done[p.id] ? '' : 'main'}" data-a="tick" data-v="${p.id}" aria-pressed="${!!done[p.id]}" ${!p.placed || (lock && !boss()) ? 'disabled' : ''}>${done[p.id] ? tr("Completed ✓", "पूरा हुआ ✓") : tr("Mark as completed", "पूरा हुआ, टिक करें")}</button></div>
  <div class="row"><button data-a="go" data-v="-1">${tr("Previous", "पिछला")}</button><button data-a="go" data-v="1">${tr("Next", "अगला")}</button></div>
  ${boss() ? `<div class="row">${p.moved ? `<button data-a="back" data-v="${p.id}">${tr("Restore position", "पुरानी जगह")}</button>` : p.surface === 'wall' && p.placed && !S.flat ? tr("<button data-a=\"flat\" data-v=\"1\">Change position</button>", "<button data-a=\"flat\" data-v=\"1\">जगह बदलें</button>") : ''}${p.key === 'db' ? '' : `<button class="bad" data-a="skip" data-v="${p.id}">${tr("Not required in this room", "इस कमरे में नहीं चाहिए")}</button>`}</div>` : ''}</div>`
    : `<div class="card"><h2>${tr("Completed: {0} / {1}", "पूरे हुए: {0} / {1}", g.done, g.total)}</h2><p>${tr("The guide shows each point in the correct order.", "गाइड हर पॉइंट सही क्रम में एक-एक करके दिखाता है।")}</p><button class="main" data-a="go" data-v="1">${tr("Start guide", "गाइड शुरू करें")}</button></div>`}
  ${roomIssues()}<ul class="list">${q.points.map(x => `<li><button data-a="sel" data-v="${x.id}" aria-pressed="${x.id === S.sel}"><span class="tick ${done[x.id] ? 'y' : ''}">${done[x.id] ? '✓' : ''}</span>${esc(x.label)}</button></li>`).join('')}</ul>
  ${boss() && Object.keys(r.skip).length ? `<button data-a="unskip">${tr("Restore removed points ({0})", "हटाए हुए पॉइंट वापस लाएँ ({0})", Object.keys(r.skip).length)}</button>` : ''}</section></div>`;
}
const roomIssues = () => issueList(HP.issues.filter(i => i.room === S.id));
function check() {
  const r = room(), g = C.progress(r, q, std), old = Scan.oldReport(q.view, std);
  return `<div class="gate ${g.signed ? 'go' : ''}"><h2>${g.signed ? tr("Approved. Plastering can start", "मंज़ूरी मिल गई। अब प्लास्टर किया जा सकता है") : g.ready ? tr("Work complete. Supervisor approval pending", "काम पूरा है। सुपरवाइज़र की मंज़ूरी बाकी है") : tr("Do not plaster yet", "अभी प्लास्टर न करें")}</h2>
  ${g.reasons.length ? `<ul>${g.reasons.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : tr("<p>All points, photos and values are complete.</p>", "<p>सभी पॉइंट, फ़ोटो और मान पूरे हैं।</p>")}
  ${boss() ? `<div class="row">${g.signed ? tr("<button data-a=\"unsign\">Withdraw approval</button>", "<button data-a=\"unsign\">मंज़ूरी वापस लें</button>") : `<button class="main" data-a="sign" ${g.ready ? '' : 'disabled'}>${tr("Approve for plastering", "प्लास्टर की मंज़ूरी दें")}</button>`}${g.locked.length ? tr("<button data-a=\"std\">Approve values</button>", "<button data-a=\"std\">मान मंज़ूर करें</button>") : ''}</div>` : ''}</div>
  ${roomIssues()}
  ${old.length ? `<h2 style="margin-top:28px">${tr("Existing work found", "पुराना काम जो मिला")}</h2>${old.map(o => `<p class="issue"><b>${tr("{0}, {1}, {2} above the floor:", "{0}, {1}, फ़र्श से {2}:", o.label, C.WALLS[o.wall], C.ftIn(o.h))}</b> ${esc(o.text)}</p>`).join('')}` : ''}
  <h2 style="margin-top:28px">${tr("Photos before plastering", "प्लास्टर से पहले की फ़ोटो")}</h2><p>${tr("Conduits and wires must be visible. The photos record where the wires run inside the walls.", "पाइप और तार दिखने चाहिए। इससे बाद में पता रहेगा कि दीवार के अंदर तार कहाँ हैं।")}</p>
  <div class="grid">${g.walls.map(w => `<div class="card proof"><h3>${esc(H.wallTitle(q.view, w))}</h3>${r.walls[w].proof ? `<img alt="${tr("{0}, before plastering", "{0}, प्लास्टर से पहले", C.WALLS[w])}" src="${r.walls[w].proof}">` : tr("<p>Photo pending</p>", "<p>फ़ोटो बाकी है</p>")}<label class="btn ${r.walls[w].proof ? '' : 'main'}">${r.walls[w].proof ? tr("Change photo", "फ़ोटो बदलें") : tr("Add photo", "फ़ोटो दें")}<input id="proof${w}" type="file" accept="image/*" data-c="proof" data-w="${w}"></label></div>`).join('') || tr("<p>Mark the door first.</p>", "<p>पहले दरवाज़ा मार्क करें।</p>")}</div>
  <div class="two"><section><h2>${tr("Checklist: {0} / {1}", "चेकलिस्ट: {0} / {1}", g.done, g.total)}</h2>${bar(g)}<ul class="list">${q.points.map(x => `<li><button data-a="look" data-v="${x.id}"><span class="tick ${done[x.id] ? 'y' : ''}">${done[x.id] ? '✓' : ''}</span>${esc(x.label)}</button></li>`).join('')}</ul></section>
  <section><h2>${tr("Materials for this room", "इस कमरे का सामान")}</h2>${boss() || !g.locked.length ? `<dl>${goods(q.materials)}</dl><p><small>${tr("This does not include the circuits up to the main DB. See Main DB for the whole house.", "इसमें मेन DB तक का तार शामिल नहीं है। पूरे घर का हिसाब मेन DB में है।")}</small></p>` : tr("<p class=\"lock\">Shown after the supervisor's approval.</p>", "<p class=\"lock\">सुपरवाइज़र की मंज़ूरी के बाद दिखेगा।</p>")}</section></div>`;
}

/* ---------- standard and knowledge ---------- */
function standard() {
  return `<h2>${tr("Your standards", "आपके मानक")}</h2><p>${tr("These are initial values and are not verified against any code. Check each one with a qualified electrician and local regulations before approving it. Changing a value withdraws its approval.", "ये शुरुआती मान हैं और किसी कोड से सत्यापित नहीं हैं। हर मान योग्य इलेक्ट्रीशियन और स्थानीय नियमों से मिलाकर मंज़ूर करें। मान बदलने पर मंज़ूरी हट जाती है।")}</p>
  <div class="grid">${Object.entries(C.STD).map(([k, d]) => { const s = std[k], bad = C.checkStandard(std, k); return `<section class="card"><h3>${d.label}</h3><div class="form">${d.h === null ? '' : `<label class="f">${tr("Height (inch)", "ऊँचाई (इंच)")}<input id="h-${k}" data-c="std" data-k="${k}" data-f="h" type="number" inputmode="numeric" min="4" max="137" value="${inch(s.h)}"></label>`}
  ${d.wire ? `<label class="f">${tr("Wire (sq mm)", "तार (sq mm)")}<select id="w-${k}" data-c="std" data-k="${k}" data-f="wire">${Object.keys(C.CAPACITY).sort((a, b) => a - b).map(v => `<option ${+v === s.wire ? 'selected' : ''}>${v}</option>`).join('')}</select></label>` : ''}
  ${d.feed === 'main' ? `<label class="f">${tr("MCB (A)", "MCB (A)")}<select id="b-${k}" data-c="std" data-k="${k}" data-f="mcb">${C.MCBS.map(v => `<option ${v === s.mcb ? 'selected' : ''}>${v}</option>`).join('')}</select></label>` : d.feed === 'board' ? `<p>${tr("MCB: on the switchboard circuit, {0}A", "MCB: बोर्ड का सर्किट, {0}A", std.board.mcb)}</p>` : ''}</div>
  <div id="e-${k}">${stdFoot(k, s, bad)}</div></section>`; }).join('')}</div>`;
}
const stdFoot = (k, s = std[k], bad = C.checkStandard(std, k)) => `${bad.map(t => `<p class="lock">${esc(t)}</p>`).join('')}<button data-a="ok" data-v="${k}" aria-pressed="${s.ok}" ${bad.length ? 'disabled' : ''}>${s.ok ? tr("Approved ✓", "मंज़ूर ✓") : tr("Approve", "मंज़ूर करें")}</button>`;
function know() {
  const k = S.what, d = C.STD[k], s = std[k], ok = s.ok || boss();
  return `<div class="side"><section class="card"><h2>${d.label}</h2><p>${esc(KNOW[k].what)}</p><p><b>${tr("Position:", "जगह:")}</b> ${esc(d.tip)}</p>${ok ? `<dl>${d.h === null ? '' : `<dt>${tr("Height", "ऊँचाई")}</dt><dd>${C.fmt(s.h)}</dd>`}${s.wire ? `<dt>${tr("Wire", "तार")}</dt><dd>${tr("{0} sq mm", "{0} sq mm", s.wire)}</dd>` : ''}${C.mcbOf(std, k) ? `<dt>${tr("MCB", "MCB")}</dt><dd>${C.mcbOf(std, k)}A</dd>` : ''}</dl>` : ''}${s.ok ? '' : tr("<p class=\"lock\">These values are not approved yet.</p>", "<p class=\"lock\">ये मान अभी मंज़ूर नहीं हैं।</p>")}${facts(k).replaceAll('<details>', '<details open>')}</section>
  <section><ul class="list" style="margin-top:0">${Object.entries(C.STD).map(([x, t]) => `<li><button data-a="what" data-v="${x}" aria-pressed="${x === k}">${t.label}</button></li>`).join('')}</ul></section></div>`;
}

/* ---------- 3D ---------- */
async function show3d() {
  const paint = () => {
    const slot = $('#three'); if (!slot || !scene) return; slot.replaceChildren(scene.el);
    if (S.view === 'home') { shop ??= (({ h, rooms: rs }) => [...H.planHouse(h, rs, std).rooms.values()])(H.fromTemplate('bhk2')); scene.set(shop, { house: true }); }
    else if (S.view === 'make') mk.paint(scene);
    else if (S.view === 'house') scene.set([...HP.rooms.values()].filter(x => x.view.floor === S.floor), { house: true, hot: S.hot });
    else scene.set([q], { wires: S.wires, sel: S.sel, done, measure: boss() || !C.progress(room(), q, std).locked.length });
    scene.size();
  };
  if (scene) return paint();
  if (!sceneBad) { $('#three').innerHTML = tr("<div class=\"three wait\"><p>Loading 3D view...</p></div>", "<div class=\"three wait\"><p>3D लोड हो रहा है...</p></div>");
    try { const { View3D } = await import('./scene.js'); scene ??= new View3D(picked); return paint(); } catch (e) { console.error(e); sceneBad = true; } }
  if ($('#three')) $('#three').innerHTML = tr("<p class=\"issue error\">The 3D view did not open on this device. \"Single wall\" and the plan work without it.</p>", "<p class=\"issue error\">इस डिवाइस पर 3D नहीं खुला। \"एक दीवार\" और नक्शा बिना 3D के भी चलते हैं।</p>");
}
function picked(id, rid) {
  if (S.view === 'make') { if (rid && S.mk === 3) { S.id = rid; mk.act('mk', 4); } return; }
  if (S.view !== 'house') return pick(id); if (!rid) return;
  if (id === 'db') { S.tab = 2; return render(); }
  go(rid, 2); if (id) pick(id);
}

/* ---------- actions ---------- */
const changed = (...ks) => { touch(); keep('r:' + S.id, ...ks); render(); }, top = () => { render(); scrollTo(0, 0); };
function open(id) { const h = houses.get(id), r0 = list(h); if (h.step < 6) { if (!boss()) return toast(tr("The supervisor is still planning this house.", "सुपरवाइज़र अभी इस घर की योजना बना रहे हैं।")); Object.assign(S, { view: 'make', hid: id, id: null, floor: 0 }); touch(); return mk.act('mk', h.step); } Object.assign(S, { view: 'house', hid: id, id: null, tab: boss() ? 0 : 1, floor: r0[0]?.floor || 0, sel: null, hot: null, plus: null, crop: null, mark: null }); touch(); top(); }
function go(id, step) { Object.assign(S, { view: 'room', id, step, sel: null, mark: null, crop: null, queue: [], wall: 0, flat: false, floor: rooms.get(id).floor }); top(); }
function pick(id) { S.sel = id; const p = q.points.find(x => x.id === id); if (p?.surface === 'wall' && p.placed) S.wall = p.wall; render(); if (!S.flat && p?.placed) scene?.focus(id); }
function enter({ h, rooms: rs }) { for (const r of rs) rooms.set(r.id, r); houses.set(h.id, h); keep('h:' + h.id, ...rs.map(r => 'r:' + r.id)); open(h.id); }
function addRoom(type, side = null) {
  const h = house(), rs = list(), base = side === null ? null : room(), [L, W] = H.SIZE[type], r = C.newRoom({ type, L, W, H: base?.H || 3, floor: base?.floor ?? S.floor, ac: ['bedroom', 'hall'].includes(type) ? 1.5 : 0 });
  if (base) {
    let at = H.placeBeside(rs, base, side, r); if (!at) { [r.L, r.W] = [W, L]; at = H.placeBeside(rs, base, side, r); } if (!at) { [r.L, r.W] = [Math.min(L, 1.6), Math.min(W, 1.6)]; at = H.placeBeside(rs, base, side, r); }
    if (!at) return toast(tr("There is no space on this side. Move or reduce the other room first.", "इस तरफ़ जगह नहीं है। पहले दूसरे कमरे को खिसकाएँ या छोटा करें।"));
    Object.assign(r, at); if (!h.plot || h.step === 6) H.joinRooms([...rs, r], base, r, [type, base.type].includes('passage') && !C.OUTSIDE.includes(type) && type !== 'bedroom' && base.type !== 'bedroom' ? 'arch' : 'door'); keep('r:' + base.id);
  }
  rooms.set(r.id, r); h.order.push(r.id); S.id = r.id; S.plus = null; touch(); replan(); if (!base) { H.outerDoor(HP.V.get(r.id), r); }
  mk.settle(); changed('h:' + h.id);
}
async function drop1(id) { rooms.delete(id); dirty.delete('r:' + id); await store.del('r:' + id).catch(() => {}); }
async function act(a, v) {
  const r = room(), h = house(), sure = S.sure; S.sure = null; if (/^mk/.test(a)) return mk.act(a, v);
  if (S.view === 'make' && (['turn', 'join', 'split', 'outdoor', 'attach'].includes(a) || (a === 'delroom' && sure === v))) mk.snap();
  switch (a) {
    case 'up': S.crop = null; if (S.view === 'room') { S.view = 'house'; } else if (S.view === 'house' || S.view === 'make') S.view = 'home'; else S.view = S.from || 'home'; return top();
    case 'newver': return update.byHand();
    case 'lang': toast(''); talk(lang() === 'hi' ? 'en' : 'hi'); store.put('lang', lang()); return render();
    case 'role': S.role = v; S.crop = null; S.plus = null; if (v === 'team' && S.view === 'std') S.view = S.from || 'home'; return render();
    case 'new': return enter(v ? { ...H.fromTemplate(v) } : { h: H.newHouse(), rooms: [] });
    case 'demo': { const old = [...houses.values()].find(o => o.name === 'Sample 2 BHK'); if (old) { Object.assign(S, { view: 'house', hid: old.id, id: null, tab: 1, floor: 0 }); return top(); } const t = H.fromTemplate('bhk2'); t.h.name = 'Sample 2 BHK'; enter(t); S.tab = 1; return render(); }
    case 'open': return open(v);
    case 'delhouse': { if (sure !== v) { S.sure = v; return render(); } for (const id of houses.get(v).order) await drop1(id); houses.delete(v); dirty.delete('h:' + v); await store.del('h:' + v).catch(() => {}); if (S.hid === v) S.hid = S.id = null; return render(); }
    case 'reopen': S.view = 'make'; return mk.act('mk', +v);
    case 'std': case 'know': if (S.view !== 'std' && S.view !== 'know') S.from = S.view; S.view = a; return top();
    case 'what': S.what = v; return top();
    /* house */
    case 'tab': S.tab = +v; S.plus = null; return top();
    case 'floor': S.floor = +v; S.id = null; S.plus = null; S.hot = null; return render();
    case 'addfloor': { const f = floors().at(-1) + 1, below = list().find(x => x.floor === f - 1 && x.type === 'stairs'); if (!below) return toast(tr("Add a staircase on the ground floor first. The new floor starts above it.", "पहले नीचे सीढ़ी जोड़ें। नई मंज़िल उसी के ऊपर से शुरू होगी।")); const n = C.newRoom({ type: 'stairs', x: below.x, z: below.z, L: below.L, W: below.W, H: below.H, floor: f }); rooms.set(n.id, n); h.order.push(n.id); S.floor = f; S.id = n.id; changed('h:' + h.id); return toast(tr("Upper staircase added. Use + to add a passage or a room.", "ऊपर की सीढ़ी जुड़ गई। + दबाकर गलियारा या कमरा जोड़ें।")); }
    case 'first': return addRoom(v);
    case 'plus': S.plus = +v; return render();
    case 'plusno': S.plus = null; return render();
    case 'attach': return addRoom(v, S.plus);
    case 'room': return go(S.id, +v);
    case 'goroom': return go(v, boss() ? 3 : 2);
    case 'fix': { const [id, p] = v.split('|'), x = HP.rooms.get(id), pt = x.points.find(y => y.id === p); if (pt?.placed) { go(id, 2); return pick(p); } if (S.view === 'house' && S.tab === 0 && S.id === id) return go(id, 1); if (S.view === 'make') { Object.assign(S, { floor: x.view.floor, id }); return top(); } if (boss()) { Object.assign(S, { view: 'house', tab: 0, floor: x.view.floor, id, plus: null }); return top(); } return go(id, 2); }
    case 'turn': { const t = structuredClone(r); H.rotate(t); if (H.clashes(list(), t).length) return toast(tr("Rotated, it would overlap another room. Make space first.", "घुमाने पर यह दूसरे कमरे से टकराएगा। पहले जगह बनाएँ।")); H.rotate(r); mk.settle(); return changed(); }
    case 'delroom': if (sure !== v) { S.sure = v; return render(); } h.order = h.order.filter(x => x !== v); await drop1(v); S.id = null; mk.settle(); touch(); keep('h:' + h.id); return render();
    case 'join': { const [id, t] = v.split('|'); mk.apart(r.id, id, false); if (!H.joinRooms(list(), r, rooms.get(id), t)) return toast(tr("There is no space for a door in the shared wall.", "बीच की दीवार पर दरवाज़े की जगह नहीं है।")); return changed('r:' + id); }
    case 'split': mk.apart(r.id, v, true); keep('h:' + h.id); H.splitRooms(HP.links, r, rooms.get(v)); return changed('r:' + v);
    case 'outdoor': if (!H.outerDoor(HP.V.get(r.id), r)) return toast(tr("No wall of this room has free space facing outside.", "इस कमरे की कोई दीवार बाहर की तरफ़ खाली नहीं है।")); return changed();
    case 'hot': S.hot = v && S.hot !== v ? v : null; return render();
    case 'see': S.tab = 1; S.hot = v; S.floor = HP.circuits.find(c => c.id === v).floor; return top();
    case 'line': S.view = 'house'; S.tab = 2; S.hot = v; return top();
    case 'hsign': h.signed = H.houseStamp(HP, std); keep('h:' + h.id); return render();
    case 'hunsign': h.signed = null; keep('h:' + h.id); return render();
    /* room */
    case 'step': S.step = +v; S.crop = null; return top();
    case 'type': r.type = v; r.marks = r.marks.filter(m => C.marksFor(v).includes(m.type)); r.moved = {}; r.skip = {}; r.done = {}; if (C.AC_ROOMS.includes(v) && !['bedroom', 'hall'].includes(v)) r.ac = 0; return changed();
    case 'geyser': r.geyser = !r.geyser; return changed();
    case 'wall': S.wall = +v; S.mark = null; S.crop = null; return render();
    case 'next': if (S.wall < 3) { S.wall++; S.mark = null; } else S.step = 2; return top();
    case 'add': {
      const d = C.MARKS[v], len = C.wallLen(r, S.wall), here = q.view.marks.filter(m => m.wall === S.wall), w = Math.min(d.w, len);
      let x = Math.max(0, (len - w) / 2);                     // first gap that is free of other marks
      for (let t = 0; t <= len - w; t += .1) if (!here.some(m => t < m.x + m.w && m.x < t + w && d.y < m.y + m.h && m.y < d.y + d.h)) { x = t; break; }
      const m = C.cleanMark(r, { type: v, wall: S.wall, x }); r.marks.push(m); S.mark = m.id; return changed();
    }
    case 'unmark': r.marks = r.marks.filter(m => m.id !== S.mark); S.mark = null; return changed();
    case 'hinge': r.marks.find(m => m.id === S.mark).hinge = v; return changed();
    case 'crop': S.queue = []; S.why = ''; r.walls[S.wall].found = null; S.crop = (r.walls[S.wall].corners || EDGE).map(p => [...p]); return render();
    case 'cropno': S.crop = null; S.queue = []; return render();
    case 'cropok': return straighten(r, S.wall, S.crop);
    case 'nophoto': Object.assign(r.walls[S.wall], { photo: null, flat: null, corners: null, found: null }); return changed();
    case 'ai': return again(r, S.wall);
    case 'accept': { const f = r.walls[S.wall].found; r.marks.push(...f.items.filter(i => i.on && !i.same).map(i => i.mark)); return nextFound(r); }
    case 'reject': return nextFound(r);
    case 'flat': S.flat = v === '1'; return render();
    case 'wires': S.wires = !S.wires; return render();
    case 'over': S.sel = null; render(); return scene?.overview();
    case 'sel': return S.step === 2 ? pick(v) : act('look', v);
    case 'look': S.step = 2; S.flat = false; top(); return pick(v);
    case 'go': { const n = q.points.length, i = q.points.findIndex(p => p.id === S.sel); return n ? pick(q.points[i < 0 ? 0 : (i + +v + n) % n].id) : undefined; }
    case 'tick': if (done[v]) delete r.done[v]; else r.done[v] = C.doneKey(q.points.find(p => p.id === v), std); keep(); return render();
    case 'back': delete r.moved[v]; return changed();
    case 'skip': if (r.extras.some(e => e.id === v)) r.extras = r.extras.filter(e => e.id !== v); else r.skip[v] = true; delete r.done[v]; delete r.moved[v]; S.sel = null; return changed();
    case 'unskip': r.skip = {}; return changed();
    case 'extra': { const key = $('#extra').value, at = C.freeSpot(q.view, key, S.wall, [...q.view.guests, ...q.points], std); if (!at) return toast(tr("There is no suitable position for this point on this wall.", "इस दीवार पर इस पॉइंट के लिए सही जगह नहीं है।")); const e = { id: 'x' + C.newId(), key, ...at }; r.extras.push(e); S.sel = e.id; return changed(); }
    case 'sign': r.signed = C.stamp(r, q, std); keep(); return render();
    case 'unsign': r.signed = null; keep(); return render();
    case 'ok': std[v].ok = !std[v].ok && !C.checkStandard(std, v).length; touch(); keep('std'); return render();
    case 'report': if (window.BijliPhone) return BijliPhone.share(report()); return navigator.clipboard.writeText(report()).then(() => toast(tr("Report copied. You can paste it into a message.", "रिपोर्ट कॉपी हो गई। अब इसे मैसेज में पेस्ट कर सकते हैं।")), () => toast(tr("Not copied. Try again.", "कॉपी नहीं हुई। दोबारा कोशिश करें।")));
    case 'export': { const name = (named(h.name) || 'house').replace(/[^\p{L}\p{M}\p{N}_ -]/gu, '').trim() || 'house'; return save(name + '.json', JSON.stringify({ app: 'bijli-guide', house: h, rooms: list(), std })).catch(() => toast(tr("The file was not saved.", "फ़ाइल सेव नहीं हुई।"))); }
  }
}
function report() {
  const h = house(), g = H.houseProgress(h, HP, std, rooms), s = HP.supply, ok = safe();
  return [named(h.name) || tr("House", "घर"), g.signed ? tr("House complete", "पूरा घर तैयार") : tr("Do not switch on the supply yet", "अभी बिजली चालू न करें"), tr("Points completed: {0} / {1}", "पूरे हुए पॉइंट: {0} / {1}", g.done, g.total), ...(ok ? ['', tr("Main switch {0}A, {1} phase{2}", "मेन स्विच {0}A, {1} फ़ेज़{2}", s.mcb, s.phase, locked() ? tr(" (values not approved yet)", " (मान अभी मंज़ूर नहीं हैं)") : ''), ...HP.circuits.map(c => tr("{0} {1}: {2}A, {3} sq mm, {4} m", "{0} {1}: {2}A, {3} sq mm, {4} मीटर", c.id, c.name, c.mcb, c.wire, Math.round(c.len)))] : []), ...[...HP.rooms.values()].flatMap(x => ['', `${x.view.title} (${size(x.view)})`, ...x.points.map(p => `${C.isDone(rooms.get(x.view.id), p, std) ? '[x]' : '[ ]'} ${p.label}: ${C.whereText(x.view, p)}`)]), '', ...g.reasons.map(t => '- ' + t)].join('\n');
}

/* ---------- photos ---------- */
async function busy(text, fn) { S.busy = text; render(); try { await fn(); } catch (e) { console.warn(e); toast(e.message || tr("That did not work. Try again.", "यह नहीं हो सका। दोबारा कोशिश करें।")); } S.busy = ''; render(); }
const say = t => { S.busy = t; render(); }, EDGE = [[.1, .1], [.9, .1], [.9, .9], [.1, .9]];
const nextCrop = () => { const n = S.queue.shift(); S.crop = n ? (n.corners || EDGE).map(p => [...p]) : null; S.why = n?.why || ''; if (n) { S.wall = n.w; S.mark = null; } };
const toFound = r => { const w = [0, 1, 2, 3].find(x => r.walls[x].found); if (w !== undefined && !S.crop) S.wall = w; };
function nextFound(r) { r.walls[S.wall].found = null; S.mark = null; toFound(r); changed(); }
async function ask(text, url) {
  try { return await ai.json(text, { images: [toBlob(url)], modelTier: 'complex' }); }
  catch (e) { if (e?.code === 'not_granted') { ai = null; throw new Error(tr("Automatic detection is off. Place the corners and markers by hand.", "अपने आप पहचानना बंद है। कोने और निशान हाथ से लगाएँ।")); } throw new Error(e?.code === 'rate_limited' ? tr("Too many photos were processed. Wait a while, then select \"Detect again\".", "बहुत सारी फ़ोटो हो गईं। थोड़ी देर बाद \"दोबारा पहचानें\" दबाएँ।") : tr("The photo was not recognised. Place the markers by hand or try again.", "फ़ोटो नहीं पहचानी गई। निशान हाथ से लगाएँ या दोबारा कोशिश करें।")); }
}
const fixFlat = async (r, w, c) => { r.walls[w].flat = await flatten(r.walls[w].photo, c, C.wallLen(r, w) / r.H); r.walls[w].corners = c; keep('r:' + r.id); };
// Second look: what is on the straightened wall.
async function look(r, w) {
  replan(); const v = HP.rooms.get(r.id).view, items = Scan.readItems(v, w, await ask(Scan.askItems(v, w), await withGrid(r.walls[w].flat)));
  r.walls[w].found = { items, warn: Scan.sizeCheck(v, w, items) };
}
// First look: where the wall is. Unsure corners go to the person before anything is measured from them.
async function scan(r, w) {
  const c = Scan.readCorners(await ask(Scan.askCorners(r.type), r.walls[w].photo));
  if (!c.ok || c.unsure > 1) { S.queue.push({ w, corners: c.corners, why: c.why || tr("Some corners are hidden. Check and adjust them.", "कुछ कोने छिपे हुए हैं। उन्हें जाँचकर ठीक करें।") }); return; }
  await fixFlat(r, w, c.corners); await look(r, w);
}
const straighten = (r, w, c) => { if (!C.goodCorners(c)) return toast(tr("The corners are not valid. Place all four markers on the corners of the wall.", "कोने सही नहीं हैं। चारों निशान दीवार के कोनों पर रखें।")); return busy(tr("Straightening the photo...", "फ़ोटो सीधी हो रही है..."), async () => { await fixFlat(r, w, c); if (ai && S.auto) { say(tr("Detecting items on the wall...", "दीवार की चीज़ें पहचानी जा रही हैं...")); try { await look(r, w); } catch (e) { toast(e.message); } } nextCrop(); toFound(r); }); };
const again = (r, w) => busy(tr("Checking the photo again...", "फ़ोटो दोबारा देखी जा रही है..."), async () => { S.queue = []; if (r.walls[w].flat) await look(r, w); else { await scan(r, w); nextCrop(); } });
// One photo goes to the open wall; several fill the walls that have none, in order.
const addPhotos = (r, files) => busy(tr("Opening the photo...", "फ़ोटो खुल रही है..."), async () => {
  const to = files.length === 1 ? [S.wall] : [0, 1, 2, 3].filter(w => !r.walls[w].photo).slice(0, files.length), left = []; let why = '';
  for (const [i, w] of to.entries()) { try { const photo = await shrink(files[i]); Object.assign(r.walls[w], { photo, flat: null, corners: null, found: null }); left.push(w); } catch (e) { why = e.message; } }
  keep('r:' + r.id); S.queue = [];
  for (const [i, w] of left.entries()) {
    if (!ai || !S.auto) { S.queue.push({ w }); continue; }
    say(tr("Processing the photo of {0} ({1} / {2})...", "{0} की फ़ोटो देखी जा रही है ({1} / {2})...", C.WALLS[w], i + 1, left.length));
    try { await scan(r, w); } catch (e) { why = e.message; if (!r.walls[w].flat) S.queue.push({ w }); }
  }
  nextCrop(); toFound(r); if (why) toast(why); else if (files.length > to.length) toast(tr("Only the first four wall photos were used.", "सिर्फ़ पहली चार दीवारों की फ़ोटो ली गईं।"));
});

/* ---------- inputs ---------- */
let dragged = false;
app.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (b) { if (!b.disabled) act(b.dataset.a, b.dataset.v); return; }
  const g = e.target.closest('#plan [data-room]'); if (g && !dragged && S.id !== g.dataset.room) { S.id = g.dataset.room; S.plus = null; S.sure = null; render(); }
});
app.addEventListener('change', async e => {
  const t = e.target, r = room(), h = house(), k = t.dataset.k, file = t.files?.[0], n = +t.value;
  switch (t.dataset.c) {
    case 'hname': h.name = t.value.trim(); $('h1').textContent = h.name || tr("House", "घर"); return keep('h:' + h.id);
    case 'plotdim': case 'side': case 'want': case 'item': case 'swap': case 'ton': case 'tip': return mk.change(t);
    case 'rtype': mk.snap(); r.type = t.value; r.marks = r.marks.filter(m => C.marksFor(r.type).includes(m.type)); if (!C.AC_ROOMS.includes(r.type)) r.ac = 0; mk.settle(); return changed();
    case 'name': if (S.view === 'make') mk.snap(); r.name = t.value.trim(); mk.settle(); return changed();
    case 'ac': r.ac = n; return changed();
    case 'phase': h.phase = n; touch(); keep('h:' + h.id); return render();
    case 'inv': h.inverter = t.checked; touch(); keep('h:' + h.id); return render();
    case 'box': { const old = rooms.get(HP.boxes.find(b => b.floor === +k).room); delete old.moved.db; h.box[k] = t.value; touch(); keep('h:' + h.id, 'r:' + old.id); return render(); }
    case 'test': if (t.checked) h.tests[k] = true; else delete h.tests[k]; keep('h:' + h.id); return render();
    case 'dim': {
      const m = (+$(`#${k}f`).value * 12 + +$(`#${k}i`).value) * .0254, [lo, hi] = k === 'H' ? [2.1, 5] : [.8, 15];
      if (!(m >= lo && m <= hi)) toast(tr("Enter a size between {0} and {1}.", "नाप {0} से {1} के बीच होना चाहिए।", C.ftIn(lo), C.ftIn(hi)));
      if (S.view === 'make') mk.snap(); const v = Math.min(hi, Math.max(lo, m || lo)); if (k === 'H') { r.H = v; r.marks.forEach(x => C.fitMark(r, x)); } else { H.resize(list(), r, k, v); keep(...list().map(x => 'r:' + x.id)); mk.settle(); }
      for (const w of r.walls) if (w.photo && w.corners) w.flat = await flatten(w.photo, w.corners, C.wallLen(r, r.walls.indexOf(w)) / r.H).catch(() => w.flat);
      return changed();
    }
    case 'mark': { const m = r.marks.find(x => x.id === S.mark); if (t.value === '' || !Number.isFinite(n)) return; m[k] = n * .0254; C.fitMark(r, m); return changed(); }
    case 'fon': r.walls[S.wall].found.items[k].on = t.checked; return render();
    case 'ftype': { const i = r.walls[S.wall].found.items[k]; i.mark = C.cleanMark(r, { ...i.mark, type: t.value }); i.on = true; i.doubts = []; return render(); }
    case 'std': { const f = t.dataset.f; std[k][f] = f === 'h' ? Math.min(3.5, Math.max(.1, n * .0254 || C.STD[k].h)) : n; std[k].ok = false; for (const x in std) if (C.checkStandard(std, x).length) std[x].ok = false; if (f === 'h') t.value = inch(std[k].h); for (const x in std) $('#e-' + x).innerHTML = stdFoot(x); touch(); shop = null; return keep('std'); }
    case 'auto': S.auto = t.checked; return;
    case 'photo': case 'photos': return t.files.length ? addPhotos(r, [...t.files]) : undefined;
    case 'proof': { if (!file) return; const w = +t.dataset.w; return busy('', async () => { r.walls[w].proof = await shrink(file, 1000, .75); keep('r:' + r.id); }); }
    case 'import': if (!file) return; try {
      const x = JSON.parse(await file.text()); if (x.app !== 'bijli-guide') throw 0;
      const rs = (Array.isArray(x.rooms) ? x.rooms.slice(0, 60) : [x.room]).map(C.cleanRoom).filter(Boolean), nh = H.cleanHouse(x.house) || H.newHouse({ name: rs[0]?.name || '' }); if (!rs.length) throw 0;
      const ids = new Map(rs.map(y => [y.id, rooms.has(y.id) ? C.newId() : y.id])); if (houses.has(nh.id)) { nh.id = C.newId(); nh.name = (nh.name + tr(" (copy)", " (कॉपी)")).slice(0, 60); }
      nh.order = (x.house ? nh.order : rs.map(y => y.id)).filter(i => ids.has(i)).map(i => ids.get(i)); for (const f in nh.box) nh.box[f] = ids.get(nh.box[f]) || ''; rs.forEach(y => { y.id = ids.get(y.id); });
      if (!Object.values(std).some(s => s.ok) && Object.values(x.std || {}).some(s => s?.ok)) { std = C.cleanStandard(x.std); keep('std'); toast(tr("The file also contained approved values. Please review them.", "फ़ाइल के साथ मंज़ूर किए हुए मान भी आए हैं। एक बार जाँच लें।")); }
      enter({ h: nh, rooms: rs });
    } catch { toast(tr("This is not a Bijli Guide file.", "यह बिजली गाइड की फ़ाइल नहीं है।")); t.value = ''; }
  }
});

/* ---------- dragging ---------- */
let drag = null;
const rows = ['house', 'make'];
const local = (box, k = 1) => ev => { const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(box.firstElementChild.getScreenCTM().inverse()); return [p.x / 100, k ? room().H - p.y / 100 : p.y / 100]; };
app.addEventListener('pointerdown', e => {
  dragged = false; if (S.view === 'make' && mk.down(e)) return; const c = e.target.closest('[data-corner]');
  if (c) { drag = { kind: 'corner', i: +c.dataset.corner, box: $('#crop') }; c.setPointerCapture(e.pointerId); return; }
  const ed = e.target.closest('#plan [data-edge]'); if (ed && boss()) { const box = $('#plan'), at = local(box, 0), r = room(); box.setPointerCapture(e.pointerId); drag = { kind: 'edge', i: +ed.dataset.edge, box, at, was: { x: r.x, z: r.z, L: r.L, W: r.W }, x: e.clientX, y: e.clientY }; return; }
  const g0 = e.target.closest('#plan [data-room]');
  if (g0) { if (!boss() || g0.dataset.room !== S.id || !rows.includes(S.view)) return; const box = $('#plan'), at = local(box, 0), [x, z] = at(e), r = room(); box.setPointerCapture(e.pointerId); drag = { kind: 'room', box, at, dx: r.x - x, dz: r.z - z, x0: r.x, z0: r.z, x: e.clientX, y: e.clientY }; return; }
  const box = e.target.closest('#wall'), g = e.target.closest('[data-size],[data-mark],[data-drag]'); if (!box || !g) return;
  const at = local(box), [u, v] = at(e), d = g.dataset; box.setPointerCapture(e.pointerId);
  if (d.drag) { S.sel = d.drag; const p = q.points.find(x => x.id === d.drag); drag = { kind: 'point', p, box, at, du: p.u - u, dv: p.v - v, x: e.clientX, y: e.clientY }; return; }
  const m = room().marks.find(x => x.id === (d.size || d.mark)); S.mark = m.id; drag = { kind: d.size ? 'size' : 'mark', m, box, at, du: m.x - u, dv: m.y - v }; box.innerHTML = wallSvg(room(), q.view, S.wall, { edit: true, mark: S.mark });
});
app.addEventListener('pointermove', e => {
  if (S.view === 'make' && mk.move(e)) return; if (!drag) return; const r = room();
  if (drag.kind === 'corner') { const b = drag.box.getBoundingClientRect(); return setCorner(drag.i, (e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height, true); }
  if (['room', 'edge', 'point'].includes(drag.kind) && (!boss() || (!drag.live && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6))) return;
  drag.live = true; const [u, v] = drag.at(e), m = drag.m;
  if (drag.kind === 'edge') { const t = stretch(r, drag.was, drag.i, drag.i % 2 ? u : v); drag.to = t; const el = drag.box.querySelector('.rm.on'); if (el) { for (const [k, n] of [['x', t.x - .075], ['y', t.z - .075], ['width', t.L + .15], ['height', t.W + .15]]) el.setAttribute(k, n * 100); el.style.stroke = H.clashes(list(), { ...r, ...t }).length ? '#b8321f' : ''; } const n = drag.box.querySelector('#live') || drag.box.appendChild(Object.assign(document.createElement('output'), { id: 'live' })); n.textContent = `${C.ftIn(t.L)} x ${C.ftIn(t.W)}`; return; }
  if (drag.kind === 'room') {      // only the outline moves; the house is planned again on release
    const t = H.snap(list(), r, u + drag.dx, v + drag.dz); for (const [k, i, n] of [['x', 0, r.L], ['z', 1, r.W]]) { const raw = i ? v + drag.dz : u + drag.dx, near = (house().plot?.pts || []).flatMap(p => [p[i] + H.GAP, p[i] - H.GAP - n]).sort((a, b) => Math.abs(a - raw) - Math.abs(b - raw))[0]; if (near !== undefined && Math.abs(near - raw) < .3 && Math.abs(near - raw) <= Math.abs(t[k] - raw) + (t[k] === raw ? 1 : 0)) t[k] = near; } drag.to = t; const el = drag.box.querySelector('.rm.on'); if (el) { el.parentNode.append(el); el.style.transform = `translate(${(t.x - drag.x0) * 100}px,${(t.z - drag.z0) * 100}px)`; el.style.stroke = H.clashes(list(), { ...r, ...t }).length ? '#b8321f' : ''; } return;
  }
  if (drag.kind === 'point') {
    const at = { u: Math.min(C.wallLen(r, S.wall) - .05, Math.max(.05, u + drag.du)), v: Math.min(r.H - .05, Math.max(.05, v + drag.dv)) }, bad = drag.p.host ? null : C.spotProblem(q.view, drag.p.key, S.wall, at.u, at.v, [...q.view.guests, ...q.points].filter(x => x !== drag.p));
    drag.to = at; drag.box.innerHTML = wallSvg(r, q.view, S.wall, { points: true, plan: q, sel: S.sel, done, wires: S.wires, live: { id: drag.p.id, ...at, bad } }); const w = $('#why'); if (w) { w.textContent = bad || tr("{0} above the floor, {1} from the left corner", "फ़र्श से {0}, बाएँ कोने से {1}", C.ftIn(at.v), C.ftIn(at.u)); w.className = bad ? 'lock' : ''; } return;
  }
  if (drag.kind === 'mark') { m.x = u + drag.du; if (!C.isWay(m)) m.y = v + drag.dv; } else { m.w = Math.max(.1, Math.min(u, C.wallLen(r, S.wall)) - m.x); m.h = Math.max(.08, Math.min(v, r.H) - m.y); }
  C.fitMark(r, m); drag.box.innerHTML = wallSvg(r, q.view, S.wall, { edit: true, mark: S.mark });
});
// One wall of a room pulled to a new place: it lines up with other rooms and the plot, else sits on whole inches.
function stretch(r, was, i, at) {
  const g = H.GAP, far = i % 2 ? 'L' : 'W', pos = i % 2 ? 'x' : 'z', low = i === 0 || i === 3, lines = [...list().filter(o => o.id !== r.id && o.floor === r.floor).flatMap(o => (low ? [o[pos], o[pos] + o[far] + g] : [o[pos] + o[far], o[pos] - g])), ...(house().plot?.pts || []).map(p => p[i % 2 ? 0 : 1] + (low ? g : -g))];
  const hit = lines.sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0]; let v = hit !== undefined && Math.abs(hit - at) < .2 ? hit : at; const end = was[pos] + was[far], lo = r.type === 'passage' ? .8 : .9; if (v === at) v = low ? end - Math.round((end - at) / .0254) * .0254 : was[pos] + Math.round((at - was[pos]) / .0254) * .0254;
  v = low ? Math.min(end - lo, Math.max(end - 15, v)) : Math.max(was[pos] + lo, Math.min(was[pos] + 15, v)); return { ...was, ...(low ? { [pos]: v, [far]: end - v } : { [far]: v - was[pos] }) };
}
const drop = () => {
  if (S.view === 'make' && mk.up()) return;
  if (!drag) return; const d = drag, r = room(); drag = null; dragged = !!d.live;
  if (d.kind === 'corner') { $('#loupe').hidden = true; return; }
  if (d.kind === 'edge') { if (!d.to) return render(); if (H.clashes(list(), { ...r, ...d.to }).length) { toast(tr("Another room is already here.", "यहाँ दूसरा कमरा है।")); return render(); } if (S.view === 'make') mk.snap(); H.reshape(r, d.to); mk.settle(); return changed(); }
  if (d.kind === 'room') { if (!d.to) return; if (H.clashes(list(), { ...r, ...d.to }).length) { toast(tr("Another room is already here.", "यहाँ दूसरा कमरा है।")); return render(); } if (S.view === 'make') mk.snap(); Object.assign(r, d.to); mk.settle(); return changed(); }
  if (d.kind === 'point') { if (!d.to) return render(); const x = r.extras.find(y => y.id === d.p.id), at = { surface: 'wall', wall: S.wall, ...d.to }; if (x) Object.assign(x, at); else r.moved[d.p.id] = at; return changed(); }
  changed();
};
app.addEventListener('pointerup', drop); app.addEventListener('pointercancel', drop);
// Phones ignore touch-action on shapes inside a drawing, so the page would scroll and cancel the drag. Hold the page still while something is being dragged.
app.addEventListener('touchmove', e => { if ((drag || mk.busyDrag()) && e.cancelable) e.preventDefault(); }, { passive: false });
function setCorner(i, x, y, zoom) {
  const p = S.crop, c = v => Math.min(1, Math.max(0, v)); p[i] = [c(x), c(y)]; const b = $('#c' + i), box = $('#crop'), l = $('#loupe'), im = box.querySelector('img');
  b.style.left = p[i][0] * 100 + '%'; b.style.top = p[i][1] * 100 + '%'; box.querySelector('polygon').setAttribute('points', p.join(' '));
  if (zoom) { l.hidden = false; const z = 3, w = im.clientWidth * z, h = im.clientHeight * z; l.style.cssText = `${p[i][0] < .5 ? 'right' : 'left'}:8px;background-image:url(${im.src});background-size:${w}px ${h}px;background-position:${57 - p[i][0] * w}px ${57 - p[i][1] * h}px`; }
}
app.addEventListener('keydown', e => {
  const g = e.target.closest?.('g[data-a]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); return act(g.dataset.a, g.dataset.v); }
  const i = e.target.dataset?.corner, d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (i === undefined || !d) return;
  e.preventDefault(); const k = e.shiftKey ? .02 : .003; setCorner(+i, S.crop[i][0] + d[0] * k, S.crop[i][1] + d[1] * k);
});

const mk = maker({ S, $, rooms, houses, house, room, list, wide, touch, keep, toast, render, top, busy, busyNote, drop1, naksha, plan: () => HP, std: () => std });

/* ---------- start ---------- */
talk(/^hi\b/.test(navigator.language) ? 'hi' : 'en');
let wait; for (const [k, v] of await store.all()) { if (k === 'lang') talk(v); else if (k === 'later') wait = v; else if (k === 'std') std = C.cleanStandard(v); else if (String(k).startsWith('r:')) { const r = C.cleanRoom(v); if (r) rooms.set(r.id, r); } else if (String(k).startsWith('h:')) { const h = H.cleanHouse(v); if (h) houses.set(h.id, h); } }
for (const h of houses.values()) h.order = h.order.filter(id => rooms.has(id));
{ const owned = new Set([...houses.values()].flatMap(h => h.order)); for (const r of rooms.values()) if (!owned.has(r.id)) { const h = H.newHouse({ name: r.name || C.ROOMS[r.type], order: [r.id] }); houses.set(h.id, h); keep('h:' + h.id); } }      // rooms saved by the earlier one-room version
try { const p = JSON.parse(sessionStorage.bijli); Object.assign(S, { view: ['home', 'house', 'room', 'make', 'std', 'know'].includes(p.view) ? p.view : 'home', hid: houses.has(p.hid) ? p.hid : null, id: rooms.has(p.id) ? p.id : null, tab: Math.min(3, p.tab | 0), floor: p.floor | 0, step: Math.min(3, p.step | 0), wall: Math.min(3, p.wall | 0), mk: Math.min(5, p.mk | 0), role: p.role === 'team' ? 'team' : 'lead' }); if (S.id && !house()?.order.includes(S.id)) S.id = null; } catch {}
if (!window.claude) save = async (name, data) => { const a = Object.assign(document.createElement('a'), { download: name, href: URL.createObjectURL(new Blob([data], { type: 'application/json' })) }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); };
if (window.BijliPhone) save = async (name, data) => BijliPhone.save(name, data);       // the Android app opens the phone's own save screen
window.bijliBack = () => update.back() || S.view !== 'home' && (act('up'), true);                 // the phone's back button
if (!window.claude && !window.BijliPhone && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
render(); update.start(toast, wait); if (!store.saved) toast(tr("This browser cannot save data. Copy the report before closing.", "इस ब्राउज़र में डेटा सेव नहीं होगा। बंद करने से पहले रिपोर्ट कॉपी कर लें।"));
if (window.claude?.use) {
  claude.use('sample').then(async s => { if (s && (await s.limits()).images) { ai = s; if (S.view === 'room' && S.step === 1 && !drag) render(); } }).catch(() => {});
  claude.use('downloads').then(d => { if (d) { save = (filename, data) => d.save({ filename, data }); if (S.view === 'house' && S.tab === 3) render(); } }).catch(() => {});
}
