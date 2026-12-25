// Pages for site work and paper: quotation, slab check, site changes, meter readings, and the sheets that can be printed or saved as PDF.
import { tr, named, dot, lang } from './lang.js';
import * as C from './core.js';
import * as H from './house.js';
import * as Bill from './bill.js';
import * as Site from './site.js';
import { board, plate, key, live } from './board.js';
import { pipeName } from './pipe.js';
import { planSvg, esc } from './draw.js';
import { shrink } from './photo.js';
const DOCS = ['quote', 'work', 'hand'];
export function desk({ S, $, house, list, rooms, plan, std, keep, render, top, toast, boss, busy, rates, setRates, print }) {
  const day = (t = Date.now()) => new Date(t).toLocaleDateString(lang() === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric' }), title = id => esc(plan().V.get(id)?.title || tr("Whole house", "पूरा घर"));
  const allOk = () => { const used = new Set([...plan().rooms.values()].flatMap(q => q.points.map(p => p.key))); return [...used].every(k => std()[k].ok); };
  const sw = id => rooms.get(id)?.sw || [], floors = () => [...new Set(list().map(r => r.floor))].sort(), hname = () => esc(named(house().name) || tr("House", "घर")), saveHouse = () => keep('h:' + house().id);
  const quote = () => (house().quote ??= Bill.newQuote()), bill = () => Bill.rows(plan(), rooms), money = () => Bill.price(bill(), rates(), quote());
  const field = (k, t, v, o = '') => `<label class="f">${t}<input id="dk-${k}" data-c="dkf" data-k="${k}" value="${esc(v || '')}" ${o}></label>`, NUM = 'type="number" inputmode="decimal" min="0" step="any"';

  /* ---------- buying list ---------- */
  const buy = (groups = Object.keys(Bill.GROUPS).filter(g => g !== 'lab')) => { const b = bill(); return groups.map(g => { const a = b.filter(r => r.g === g); return a.length ? `<h3 class="bh">${Bill.GROUPS[g]}</h3><dl class="bill">${a.map(r => `<dt>${esc(r.label)}${r.hint ? `<small>${esc(r.hint)}</small>` : ''}</dt><dd>${esc(Bill.amount(r))}</dd>`).join('')}</dl>` : ''; }).join(''); };

  /* ---------- quotation ---------- */
  function quotePage() {
    const q = quote(), p = money(), w = rates().who;
    const row = l => `<tr><td>${esc(l.label)}<small>${esc(Bill.amount(l))}${l.unit === 'm' && l.k !== l.q ? `, ${esc(l.hint || '')}` : ''}</small></td><td><input id="rt-${l.id}" class="${l.rate ? '' : 'none'}" data-c="dkrate" data-k="${l.id}" ${NUM} value="${l.rate || ''}" aria-label="${tr("Rate of {0}, {1}", "{0} का रेट, {1}", esc(l.label), l.per)}"><small>${l.per}</small></td><td data-sum="${l.id}">${l.rate ? Bill.rupees(l.sum) : '-'}</td></tr>`;
    return `<h2>${tr("Prices and quotation", "रेट और कोटेशन")}</h2><p>${tr("Enter your own rates once. They stay on this phone for every house and are never sent to workers.", "अपने रेट एक बार लिखें। ये इसी फ़ोन में हर घर के लिए सेव रहते हैं और कारीगरों को कभी नहीं भेजे जाते।")}</p>
    <div class="side"><section><div class="row">${[['mat', tr("With materials", "सामान के साथ")], ['lab', tr("Labour only", "सिर्फ़ मज़दूरी")]].map(([k, t]) => `<button data-a="dkmode" data-v="${k}" aria-pressed="${q.mat === (k === 'mat')}">${t}</button>`).join('')}</div>
    ${q.mat ? `<label class="check"><input id="dk-fit" type="checkbox" data-c="dkfit" ${q.fit ? 'checked' : ''}><span>${tr("I also supply the lights, fans and devices", "लाइट, पंखे और उपकरण भी मैं दूँगा")}</span></label>` : ''}
    ${Object.entries(Bill.GROUPS).map(([g, n]) => { const a = p.lines.filter(l => l.g === g); return a.length ? `<h3 class="bh">${n}</h3><table class="rates"><tbody>${a.map(row).join('')}</tbody></table>` : ''; }).join('')}
    <h3 class="bh">${tr("Other work", "अन्य काम")}</h3>${q.extra.map((e, i) => `<div class="more"><label class="f">${tr("Work", "काम")}<input id="ex-t${i}" data-c="dkex" data-k="t" data-w="${i}" maxlength="80" value="${esc(e.t)}"></label><label class="f">${tr("Amount, ₹", "रकम, ₹")}<input id="ex-r${i}" data-c="dkex" data-k="r" data-w="${i}" ${NUM} value="${e.r || ''}"></label><button class="bad" data-a="dkexno" data-v="${i}">${tr("Remove", "हटाएँ")}</button></div>`).join('')}<div class="row"><button data-a="dkexadd">${tr("+ Add a line", "+ लाइन जोड़ें")}</button></div></section>
    <section><div class="card" id="total">${totals(p)}</div><div class="card"><h3>${tr("Customer", "ग्राहक")}</h3>${field('client', tr("Name", "नाम"), q.client, 'maxlength="80"')}${field('place', tr("Address", "पता"), q.place, 'maxlength="120"')}<div class="form pairs">${field('off', tr("Discount, ₹", "छूट, ₹"), q.off, NUM)}${field('gst', tr("GST, %", "जीएसटी, %"), q.gst, NUM + ' max="28"')}</div>${field('note', tr("Terms or note", "शर्त या नोट"), q.note, 'maxlength="400"')}</div>
    <div class="card"><h3>${tr("Your details", "आपकी जानकारी")}</h3><p><small>${tr("Printed on the quotation and the handover file.", "कोटेशन और हैंडओवर फ़ाइल पर छपेगी।")}</small></p>${field('who.name', tr("Name or shop", "नाम या दुकान"), w.name, 'maxlength="80"')}${field('who.phone', tr("Phone", "फ़ोन"), w.phone, 'maxlength="80" inputmode="tel"')}${field('who.place', tr("Address", "पता"), w.place, 'maxlength="80"')}${field('who.lic', tr("Licence number, if any", "लाइसेंस नंबर, अगर हो"), w.lic, 'maxlength="80"')}</div></section></div>`;
  }
  const totals = p => `<h3>${tr("Total", "कुल")}</h3><p class="big">${Bill.rupees(p.total)}</p>${p.missing ? `<p class="lock">${tr("Without a rate: {0}. These are not in the total.", "जिनका रेट नहीं लिखा: {0}। ये कुल में शामिल नहीं हैं।", p.missing)}</p>` : `<p>${tr("Every line has a rate.", "हर लाइन का रेट लिखा है।")}</p>`}<div class="row"><button class="main" data-a="dkdoc" data-v="quote">${tr("View quotation", "कोटेशन देखें")}</button></div>`;
  function quoteDoc() {
    const q = quote(), p = money(), out = l => `<tr><td>${esc(l.label)}</td><td>${l.g === 'extra' ? '' : esc(Bill.amount(l))}</td><td>${l.rate ? Bill.rupees(l.sum) : tr("rate to be confirmed", "रेट बाद में")}</td></tr>`;
    return `${head(tr("Quotation", "कोटेशन"))}<p>${q.client ? `<b>${esc(q.client)}</b><br>` : ''}${esc(q.place)}</p><p>${tr("Electrical work for {0}: {1} rooms, {2} circuits, connected load {3} kW.", "{0} का बिजली का काम: {1} कमरे, {2} सर्किट, कुल लोड {3} kW।", hname(), list().length, plan().circuits.length, (plan().supply.watt / 1000).toFixed(1))} ${q.mat ? tr("Materials and labour.", "सामान और मज़दूरी।") + (q.fit ? '' : ' ' + tr("Lights, fans and devices are bought by the owner.", "लाइट, पंखे और उपकरण मालिक ख़रीदेंगे।")) : tr("Labour only. Materials are bought by the owner.", "सिर्फ़ मज़दूरी। सामान मालिक ख़रीदेंगे।")}</p>
    ${Object.entries(Bill.GROUPS).map(([g, n]) => { const a = p.lines.filter(l => l.g === g); return a.length ? `<h3>${n}</h3><table>${a.map(out).join('')}</table>` : ''; }).join('')}${p.extra.length ? `<h3>${tr("Other work", "अन्य काम")}</h3><table>${p.extra.map(out).join('')}</table>` : ''}
    <table class="sum">${p.off || p.tax ? `<tr><td>${tr("Sum", "जोड़")}</td><td>${Bill.rupees(p.sub)}</td></tr>` : ''}${p.off ? `<tr><td>${tr("Discount", "छूट")}</td><td>- ${Bill.rupees(p.off)}</td></tr>` : ''}${p.tax ? `<tr><td>${tr("GST {0}%", "जीएसटी {0}%", q.gst)}</td><td>${Bill.rupees(p.tax)}</td></tr>` : ''}<tr class="all"><td>${tr("Total", "कुल")}</td><td>${Bill.rupees(p.total)}</td></tr></table>
    ${p.missing ? `<p><b>${tr("{0} lines have no rate yet and are not in the total.", "{0} लाइनों का रेट अभी तय नहीं है और वे कुल में शामिल नहीं हैं।", p.missing)}</b></p>` : ''}${q.note ? `<p>${esc(q.note)}</p>` : ''}<p><small>${tr("Quantities come from the plan and may change with the work on site.", "मात्रा नक्शे से निकाली गई है और साइट के काम के अनुसार बदल सकती है।")}</small></p>${signs(tr("Electrician", "इलेक्ट्रीशियन"), tr("Customer", "ग्राहक"))}`;
  }

  /* ---------- slab ---------- */
  function slabPage() {
    const f = S.floor, h = house(), s = Site.slab(h, plan(), f), name = H.floorName(f);
    return `${floors().length > 1 ? `<div class="row">${floors().map(x => `<button data-a="dkfloor" data-v="${x}" aria-pressed="${x === f}">${H.floorName(x)}</button>`).join('')}</div>` : ''}
    <div class="gate ${s.cast ? 'go' : ''}"><h2>${s.old ? tr("This slab was already cast", "यह छत पहले ही ढल चुकी है") : s.ok !== null ? tr("Approved. The slab can be cast", "मंज़ूरी मिल गई। छत ढाली जा सकती है") : tr("Do not cast the slab yet", "अभी छत न ढालें")}</h2>
    ${s.cast ? '' : `<ul>${s.left.length ? `<li>${tr("Checks remaining: {0}", "बाकी जाँच: {0}", s.left.length)}</li>` : ''}${s.photos.length ? '' : `<li>${tr("Add at least one photo of the conduits", "पाइप की कम से कम एक फ़ोटो दें")}</li>`}${s.ready ? `<li>${tr("Supervisor approval pending", "सुपरवाइज़र की मंज़ूरी बाकी है")}</li>` : ''}</ul>`}
    ${boss() ? `<div class="row">${s.cast ? `<button data-a="dkslabno">${tr("Withdraw", "वापस लें")}</button>` : `<button class="main" data-a="dkslabok" ${s.ready ? '' : 'disabled'}>${tr("Approve casting", "ढलाई की मंज़ूरी दें")}</button><button data-a="dkslabold">${tr("Slab is already cast", "छत पहले से ढली है")}</button>`}</div>` : ''}</div>
    ${s.moved.length ? `<p class="issue error"><b>${tr("Changed after the slab was approved:", "छत की मंज़ूरी के बाद बदला गया:")}</b> ${s.moved.map(p => `${title(p.room)}, ${esc(p.label)}`).join('; ')}${dot()} ${tr("Move it back on the plan, or run it below the ceiling.", "इसे नक्शे में वापस रखें, या छत के नीचे से लाइन दें।")}</p>` : ''}
    <div class="two"><section><h2 style="margin-top:22px">${tr("Boxes in the slab of {0}: {1}", "{0} की छत में बॉक्स: {1}", name, s.pts.length)}</h2><div class="plan">${planSvg(plan(), { floor: f, lines: true, boards: true, px: 520 })}</div>
    <table class="tab">${s.pts.map(p => `<tr><td>${title(p.room)}<br><b>${esc(p.label)}</b></td><td>${esc(p.where)}</td></tr>`).join('')}${s.riser.map(r => `<tr><td>${title(r.a)}<br><b>${tr("Sleeve for the main cable", "मेन केबल के लिए पाइप")}</b></td><td>${tr("{0}, up to {1}", "{0}, ऊपर {1} तक", C.WALLS[r.from.wall], title(r.b))}</td></tr>`).join('')}</table>${s.pts.length ? '' : `<p>${tr("No lights or fans are planned on this ceiling.", "इस छत पर कोई लाइट या पंखा नहीं है।")}</p>`}</section>
    <section><h2 style="margin-top:22px">${tr("Check before casting", "ढलाई से पहले जाँचें")}</h2>${Object.entries(Site.SLAB).map(([k, t]) => `<label class="check" style="color:inherit"><input type="checkbox" id="sl-${k}" data-c="dkslab" data-k="${k}" ${s.on[k] ? 'checked' : ''} ${s.cast ? 'disabled' : ''}><span>${t}</span></label>`).join('')}
    <h3>${tr("Photos of the conduits", "पाइप की फ़ोटो")}</h3><p><small>${tr("Take them from above, before the concrete. Later they show where it is safe to drill.", "कंक्रीट से पहले ऊपर से लें। बाद में पता रहेगा कि कहाँ ड्रिल करना सुरक्षित है।")}</small></p><div class="grid">${s.photos.map((p, i) => `<div class="card proof"><img alt="${tr("Slab photo {0}", "छत की फ़ोटो {0}", i + 1)}" src="${p}">${s.cast ? '' : `<button data-a="dkslabdel" data-v="${i}">${tr("Remove", "हटाएँ")}</button>`}</div>`).join('')}</div>${s.photos.length < 8 && !s.cast ? `<label class="btn ${s.photos.length ? '' : 'main'}">${tr("Add photo", "फ़ोटो दें")}<input id="slabp" type="file" accept="image/*" data-c="dkslabphoto"></label>` : ''}</section></div>`;
  }

  /* ---------- changes on site ---------- */
  const noteRow = (n, act = true) => `<div class="note ${n.ok ? 'ok' : ''}"><div><b>${title(n.room)}</b><p>${esc(n.t)}</p><small>${n.by === 'lead' ? tr("Supervisor", "सुपरवाइज़र") : tr("Worker", "कारीगर")}${n.at ? ', ' + day(n.at) : ''}${n.ok ? ', ' + tr("reviewed", "देख लिया") : ''}</small>${act ? `<div class="row">${boss() ? `<button data-a="dknoteok" data-v="${n.id}" aria-pressed="${n.ok}">${n.ok ? tr("Reviewed ✓", "देख लिया ✓") : tr("Mark as reviewed", "देख लिया, टिक करें")}</button>${n.room && plan().V.get(n.room) ? `<button data-a="goroom" data-v="${n.room}">${tr("Open room", "कमरा खोलें")}</button>` : ''}` : ''}${boss() || !n.ok ? `<button class="bad" data-a="dknotedel" data-v="${n.id}">${S.sure === n.id ? tr("Confirm delete", "हटाना पक्का करें") : tr("Delete", "हटाएँ")}</button>` : ''}</div>` : ''}</div>${n.photo ? `<img alt="${tr("Photo of the change", "बदलाव की फ़ोटो")}" src="${n.photo}">` : ''}</div>`;
  function notesPage() {
    const a = [...house().notes].sort((x, y) => x.ok - y.ok || y.at - x.at), d = S.draft ??= { room: S.id || '', t: '', photo: null };
    return `<h2>${tr("Changes made on site", "साइट पर किए गए बदलाव")}</h2><p>${tr("Write down anything that was built differently from the plan. The supervisor reviews it and corrects the plan.", "जो काम नक्शे से अलग हुआ है, उसे यहाँ लिखें। सुपरवाइज़र उसे देखकर नक्शा ठीक करेंगे।")}</p>
    <div class="side"><section>${a.map(n => noteRow(n)).join('') || `<p>${tr("No changes recorded yet.", "अभी कोई बदलाव नहीं लिखा गया।")}</p>`}</section><section class="card"><h3>${tr("Add a change", "बदलाव लिखें")}</h3>
    <label class="f">${tr("Room", "कमरा")}<select id="nt-room" data-c="dknote" data-k="room"><option value="">${tr("Whole house", "पूरा घर")}</option>${list().map(r => `<option value="${r.id}" ${r.id === d.room ? 'selected' : ''}>${title(r.id)}</option>`).join('')}</select></label>
    <label class="f">${tr("What was changed?", "क्या बदला गया?")}<textarea id="nt-t" data-c="dknote" data-k="t" rows="3" maxlength="300" placeholder="${tr("Example: conduit moved 1 ft to the left because of a beam", "जैसे: बीम की वजह से पाइप 1 फ़ुट बाईं तरफ़ डाला")}">${esc(d.t)}</textarea></label>
    ${d.photo ? `<img class="shot" alt="${tr("Photo of the change", "बदलाव की फ़ोटो")}" src="${d.photo}">` : ''}<div class="row"><label class="btn">${d.photo ? tr("Change photo", "फ़ोटो बदलें") : tr("Add photo", "फ़ोटो दें")}<input id="nt-p" type="file" accept="image/*" data-c="dknotephoto"></label><button class="main" data-a="dknoteadd">${tr("Save change", "बदलाव सेव करें")}</button></div></section></div>`;
  }

  /* ---------- readings ---------- */
  const verdict = r => (r.v === undefined ? '' : r.bad ? `<span class="lock">${tr("Out of limit", "सीमा से बाहर")}</span>` : `<span class="fine">${tr("Good", "सही")}</span>`);
  function readPage() {
    const x = Site.readings(house(), plan());
    return `<h2>${tr("Meter readings: {0} / {1}", "मीटर की रीडिंग: {0} / {1}", x.done, x.all.length)}</h2><p>${tr("Switch the supply off and disconnect all appliances before the insulation test. A qualified electrician takes these readings with an insulation tester, an RCCB tester and an earth tester.", "इंसुलेशन टेस्ट से पहले सप्लाई बंद करें और सभी उपकरण हटा दें। योग्य इलेक्ट्रीशियन यह रीडिंग इंसुलेशन टेस्टर, RCCB टेस्टर और अर्थ टेस्टर से लें।")}</p><div class="needs">${Object.entries(Site.READ).map(([t, d]) => `<section><h3>${d.label}</h3><p><small>${tr("Should be {0}.", "होना चाहिए: {0}।", d.need)}</small></p><table class="rates"><tbody>${x.all.filter(r => r.t === t).map((r, i) => `<tr><td>${esc(r.label)}</td><td><input id="rd-${t}${i}" data-c="dkread" data-k="${esc(r.k)}" ${NUM} value="${r.v ?? ''}" aria-label="${esc(d.label)}, ${esc(r.label)}"></td><td>${verdict(r)}</td></tr>`).join('')}</tbody></table></section>`).join('')}</div>
    <p><small>${tr("These are the usual limits. Follow the limits and the forms of the local electricity company where they differ.", "ये सामान्य सीमाएँ हैं। जहाँ स्थानीय बिजली कंपनी की सीमा या फ़ॉर्म अलग हो, वहाँ उसे मानें।")}</small></p>`;
  }

  /* ---------- printed sheets ---------- */
  const head = t => { const w = rates().who; return `<div class="top"><div><h2>${t}</h2><p>${hname()}<br>${day()}</p></div>${w.name || w.phone ? `<p class="who"><b>${esc(w.name)}</b>${[w.phone, w.place, w.lic && tr("Licence: {0}", "लाइसेंस: {0}", w.lic)].filter(Boolean).map(x => '<br>' + esc(x)).join('')}</p>` : ''}</div>`; }, signs = (a, b) => `<div class="signs"><span>${a}</span><span>${b}</span></div>`;
  const boards = () => [...plan().rooms.values()].filter(q => q.points.some(p => p.id === 'board' && p.placed)).map(q => { const b = board(q.points, sw(q.view.id)), on = live(q.points); return `<div class="bd"><h4>${esc(q.view.title)}</h4>${plate(b)}${key(b)}${on.length ? `<p><small>${tr("Always on, no switch: {0}.", "हमेशा चालू, स्विच नहीं: {0}।", on.map(p => esc(p.label)).join(', '))}</small></p>` : ''}</div>`; }).join('');
  const plans = () => floors().map(f => `<div class="keep"><h4>${H.floorName(f)}</h4><div class="plan">${planSvg(plan(), { floor: f, lines: true, px: 700 })}</div></div>`).join('');
  const circuits = ok => plan().boxes.map(b => `<h4>${esc(b.name)}, ${title(b.room)}</h4><table><tr><th>${tr("Circuit", "सर्किट")}</th><th>${tr("Feeds", "कहाँ जाता है")}</th>${ok ? `<th>MCB</th><th>${tr("Wire", "तार")}</th>` : ''}<th>RCCB</th></tr>${b.circuits.map(c => `<tr><td><b>${c.id}</b></td><td>${esc(c.name)}</td>${ok ? `<td>${c.mcb}A</td><td>${tr("{0} sq mm", "{0} sq mm", c.wire)}</td>` : ''}<td>${c.rccb}</td></tr>`).join('')}</table>`).join('');
  const names = g => (g.kind === 'board' ? g.runs.map(id => plan().rooms.get(g.room).points.find(p => p.id === id)?.label || id) : g.runs).map(esc).join(', ');
  const pipes = id => { const a = plan().pipes.list.filter(g => g.kind === 'board' && g.room === id); return a.length ? `<p><b>${tr("Conduits from the board:", "बोर्ड से निकलने वाले पाइप:")}</b></p><ul>${a.map(g => `<li>${pipeName(g.size)}: ${names(g)}</li>`).join('')}</ul>` : ''; };
  function workDoc() {
    const ok = allOk() || boss();
    return `${head(tr("Worker sheet", "कारीगर की शीट"))}${allOk() ? '' : `<p><b>${ok ? tr("Some values are not approved yet. Approve them before giving out this sheet.", "कुछ मान अभी मंज़ूर नहीं हैं। शीट देने से पहले उन्हें मंज़ूर करें।") : tr("Heights and wire sizes appear after the supervisor's approval.", "ऊँचाई और तार का नाप सुपरवाइज़र की मंज़ूरी के बाद दिखेगा।")}</b></p>`}${plans()}
    ${[...plan().rooms.values()].map(q => `<h3>${esc(q.view.title)} <small>${C.ftIn(q.view.L)} x ${C.ftIn(q.view.W)}</small></h3><table><tr><th></th><th>${tr("Point", "पॉइंट")}</th><th>${tr("Position", "जगह")}</th>${ok ? `<th>${tr("Height", "ऊँचाई")}</th><th>${tr("Wire", "तार")}</th>` : ''}</tr>${q.points.filter(p => p.placed).map(p => `<tr><td class="box"></td><td>${esc(p.label)}${p.circuit ? ` <small>${p.circuit}</small>` : ''}</td><td>${esc(C.whereText(q.view, p))}</td>${ok ? `<td>${p.surface === 'ceiling' ? tr("Ceiling", "छत") : C.ftIn(p.v)}</td><td>${std()[p.key].wire ? tr("{0} sq mm", "{0} sq mm", std()[p.key].wire) : ''}</td>` : ''}</tr>`).join('')}</table>${pipes(q.view.id)}`).join('')}
    <h3>${tr("Switchboards", "स्विच बोर्ड")}</h3><div class="bds">${boards()}</div>`;
  }
  function handDoc() {
    const h = house(), P = plan(), g = H.houseProgress(h, P, std(), rooms), s = P.supply, x = Site.readings(h, P), shots = [...P.rooms.values()].flatMap(q => rooms.get(q.view.id).walls.map((w, i) => (w.proof ? [`${q.view.title}, ${H.wallTitle(q.view, i)}`, w.proof] : null)).filter(Boolean)), slabs = floors().flatMap(f => (h.slab[f]?.photos || []).map(p => [tr("Slab of {0}", "{0} की छत", H.floorName(f)), p]));
    return `${head(tr("Handover file", "हैंडओवर फ़ाइल"))}<p><b>${g.signed ? tr("All work and tests are complete.", "सारा काम और सभी जाँच पूरी हैं।") : tr("Not complete yet. Do not switch on the supply.", "अभी काम पूरा नहीं है। बिजली चालू न करें।")}</b></p>${g.signed ? '' : `<ul>${g.reasons.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`}
    <table><tr><td>${tr("Connection", "कनेक्शन")}</td><td>${s.phase === 3 ? tr("3 phase", "3 फ़ेज़") : tr("1 phase", "1 फ़ेज़")}</td></tr><tr><td>${tr("Main switch", "मेन स्विच")}</td><td>${s.mcb}A</td></tr><tr><td>${tr("Total connected load", "कुल जुड़ा हुआ लोड")}</td><td>${(s.watt / 1000).toFixed(1)} kW</td></tr></table>
    <h3>${tr("If the power goes off", "बिजली चली जाए तो")}</h3><ol><li>${tr("Look at the DB. If one MCB is down, unplug the last appliance used on that circuit and switch the MCB on again.", "DB देखें। अगर एक MCB नीचे है, तो उस सर्किट पर चलाया गया आख़िरी उपकरण निकालें और MCB फिर चालू करें।")}</li><li>${tr("If an RCCB is down, switch off all its MCBs, switch on the RCCB, then the MCBs one at a time. The one that trips it has the fault.", "अगर RCCB नीचे है, तो उसके सभी MCB बंद करें, RCCB चालू करें, फिर एक-एक MCB चालू करें। जिससे RCCB गिरे, ख़राबी उसी में है।")}</li><li>${tr("If it trips again, leave it off and call an electrician.", "दोबारा गिरे तो उसे बंद रहने दें और इलेक्ट्रीशियन को बुलाएँ।")}</li></ol><p>${tr("Press the test button of every RCCB once in three months. The supply must go off at once.", "हर तीन महीने में एक बार हर RCCB का टेस्ट बटन दबाएँ। बिजली तुरंत बंद होनी चाहिए।")}</p>
    <h3>${tr("Circuits", "सर्किट")}</h3>${circuits(true)}<h3>${tr("Switchboards", "स्विच बोर्ड")}</h3><div class="bds">${boards()}</div><h3>${tr("Where the wires run", "तार कहाँ से गए हैं")}</h3><p>${tr("Do not drill on these lines, or straight above or below a switch or socket.", "इन रेखाओं पर, या किसी स्विच या सॉकेट के सीधे ऊपर-नीचे ड्रिल न करें।")}</p>${plans()}
    <h3>${tr("Tests", "जाँच")}</h3><table>${Object.entries(H.TESTS).map(([k, t]) => `<tr><td>${t}</td><td>${h.tests[k] ? '✓' : tr("not done", "बाकी")}</td></tr>`).join('')}</table><table>${x.all.map(r => `<tr><td>${esc(r.label)}</td><td>${Site.READ[r.t].label}</td><td>${r.v === undefined ? tr("not recorded", "नहीं लिखी") : `<b>${r.v}</b> ${r.bad ? tr("Out of limit", "सीमा से बाहर") : ''}`}</td></tr>`).join('')}</table>
    ${h.notes.length ? `<h3>${tr("Changes made on site", "साइट पर किए गए बदलाव")}</h3>${h.notes.map(n => noteRow(n, false)).join('')}` : ''}${shots.length + slabs.length ? `<h3>${tr("Photos before plaster and concrete", "प्लास्टर और कंक्रीट से पहले की फ़ोटो")}</h3><div class="shots">${[...slabs, ...shots].map(([t, p]) => `<figure><img alt="" src="${p}"><figcaption>${esc(t)}</figcaption></figure>`).join('')}</div>` : ''}
    ${signs(tr("Electrician", "इलेक्ट्रीशियन"), tr("Owner", "मालिक"))}<p><small>${tr("This is a record of the work. It does not replace the completion form of the electricity company.", "यह काम का रिकॉर्ड है। यह बिजली कंपनी के कंप्लीशन फ़ॉर्म की जगह नहीं लेता।")}</small></p>`;
  }
  const paper = () => { if (!boss() && S.doc !== 'work') S.doc = 'work'; return `<div class="row noprint"><button class="main" data-a="dkprint">${tr("Print or save as PDF", "प्रिंट करें या PDF बनाएँ")}</button></div><article class="sheet">${{ quote: quoteDoc, work: workDoc, hand: handDoc }[S.doc]()}</article>`; };

  /* ---------- links from the other pages ---------- */
  const link = (page, t, sub, v) => `<div class="near"><b>${t}<br><small>${sub}</small></b><button data-a="${v ? 'dkdoc' : 'dk'}" data-v="${v || page}">${tr("Open", "खोलें")}</button></div>`;
  function links() {
    const h = house(), open = h.notes.filter(n => !n.ok).length, wait = floors().filter(f => !Site.slab(h, plan(), f).cast), moved = floors().some(f => Site.slab(h, plan(), f).moved.length), x = Site.readings(h, plan());
    return `<h2 style="margin-top:26px">${tr("Site work", "साइट का काम")}</h2>${link('slab', tr("Check before the slab is cast", "छत ढलने से पहले की जाँच"), moved ? tr("A point was moved after approval", "मंज़ूरी के बाद एक पॉइंट खिसकाया गया") : wait.length ? tr("Pending: {0}", "बाकी: {0}", wait.map(H.floorName).join(', ')) : tr("Done", "पूरी हुई"))}${link('notes', tr("Changes made on site", "साइट पर किए गए बदलाव"), open ? tr("To review: {0}", "देखने बाकी: {0}", open) : tr("Nothing to review", "कुछ बाकी नहीं"))}${link('read', tr("Meter readings", "मीटर की रीडिंग"), x.bad.length ? tr("Out of limit: {0}", "सीमा से बाहर: {0}", x.bad.length) : tr("Recorded: {0} / {1}", "लिखी गई: {0} / {1}", x.done, x.all.length))}
    <h2 style="margin-top:26px">${tr("Papers", "काग़ज़ात")}</h2>${boss() ? link('quote', tr("Prices and quotation", "रेट और कोटेशन"), tr("Hidden from workers", "कारीगरों से छिपा हुआ")) : ''}${link('', tr("Worker sheet", "कारीगर की शीट"), tr("Points, positions and switchboards", "पॉइंट, जगह और स्विच बोर्ड"), 'work')}${boss() ? link('', tr("Handover file for the owner", "मालिक के लिए हैंडओवर फ़ाइल"), tr("Circuits, switches, tests and photos", "सर्किट, स्विच, जाँच और फ़ोटो"), 'hand') : ''}`;
  }

  /* ---------- actions ---------- */
  const PAGES = ['quote', 'slab', 'notes', 'read', 'paper'], show = p => { if (S.view !== 'desk') S.back = { view: S.view, tab: S.tab, id: S.id }; S.view = 'desk'; S.desk = PAGES.includes(p) ? p : 'slab'; S.draft = null; top(); };
  function act(a, v) {
    const h = house(), sure = S.sure; S.sure = null;
    if (['dkslabok', 'dkslabno', 'dkslabold', 'dknoteok', 'dkmode', 'dkexadd', 'dkexno', 'dkswap'].includes(a) && !boss()) return;
    switch (a) {
      case 'dk': return show(v);
      case 'dkdoc': S.doc = DOCS.includes(v) ? v : 'work'; return show('paper');
      case 'dkprint': return print(`${named(h.name) || tr("House", "घर")} ${{ quote: tr("Quotation", "कोटेशन"), work: tr("Worker sheet", "कारीगर की शीट"), hand: tr("Handover file", "हैंडओवर फ़ाइल") }[S.doc]}`);
      case 'dkfloor': S.floor = +v; return render();
      case 'dkslabok': { const s = Site.slab(h, plan(), S.floor); if (!s.ready) return; Site.edit(h, S.floor).ok = Site.slabSign(plan(), S.floor); saveHouse(); return render(); }
      case 'dkslabold': Site.edit(h, S.floor).old = true; saveHouse(); return render();
      case 'dkslabno': Object.assign(Site.edit(h, S.floor), { ok: null, old: false }); saveHouse(); return render();
      case 'dkslabdel': Site.edit(h, S.floor).photos.splice(+v, 1); saveHouse(); return render();
      case 'dknoteadd': { const d = S.draft, t = ($('#nt-t').value || '').trim(); if (!t && !d.photo) return toast(tr("Write what was changed, or add a photo.", "क्या बदला गया यह लिखें, या फ़ोटो दें।")); if (h.notes.length >= 60) return toast(tr("This house already has 60 notes. Delete old ones first.", "इस घर में 60 नोट हो चुके हैं। पहले पुराने हटाएँ।")); h.notes.push({ id: C.newId(), room: d.room, t: t.slice(0, 300), by: S.role, photo: d.photo, ok: false, at: Date.now() }); S.draft = null; saveHouse(); return render(); }
      case 'dknoteok': { const n = h.notes.find(n => n.id === v); n.ok = !n.ok; saveHouse(); return render(); }
      case 'dknotedel': if (sure !== v) { S.sure = v; return render(); } h.notes = h.notes.filter(n => n.id !== v); saveHouse(); return render();
      case 'dkmode': quote().mat = v === 'mat'; saveHouse(); return render();
      case 'dkexadd': if (quote().extra.length < 20) quote().extra.push({ id: C.newId(), t: '', r: 0 }); saveHouse(); return render();
      case 'dkexno': quote().extra.splice(+v, 1); saveHouse(); return render();
      case 'dkswap': { const q = plan().rooms.get(S.id), r = rooms.get(S.id), ids = board(q.points, sw(S.id)).sw.map(s => s.id), i = ids.indexOf(v); if (i < 1) return; [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]]; r.sw = ids; keep('r:' + r.id); return render(); }
    }
  }
  const photo = (file, use) => file && busy('', async () => { use(await shrink(file, 1000, .72)); });
  function change(t) {
    const h = house(), k = t.dataset.k, v = t.value.trim(), n = Math.max(0, +v || 0), lead = ['dkf', 'dkrate', 'dkfit', 'dkex'].includes(t.dataset.c); if (lead && !boss()) return;
    const sums = () => { const p = money(); $('#total').innerHTML = totals(p); for (const l of p.lines) { const c = document.querySelector(`[data-sum="${l.id}"]`); if (c) c.textContent = l.rate ? Bill.rupees(l.sum) : '-'; } };
    switch (t.dataset.c) {
      case 'dkf': { if (k.startsWith('who.')) { rates().who[k.slice(4)] = v; setRates(); return; } const q = quote(); q[k] = ['gst', 'off'].includes(k) ? Math.min(n, k === 'gst' ? 28 : 1e8) : v; if (k === 'gst') t.value = q.gst || ''; saveHouse(); return sums(); }
      case 'dkrate': if (n) rates().r[k] = Math.min(n, 1e6); else delete rates().r[k]; t.classList.toggle('none', !n); setRates(); return sums();
      case 'dkfit': quote().fit = t.checked; saveHouse(); return render();
      case 'dkex': quote().extra[t.dataset.w][k] = k === 'r' ? Math.min(n, 1e8) : v; saveHouse(); return sums();
      case 'dkslab': { const s = Site.edit(h, S.floor); if (t.checked) s.on[k] = true; else delete s.on[k]; saveHouse(); return render(); }
      case 'dkslabphoto': return photo(t.files[0], p => { Site.edit(h, S.floor).photos.push(p); saveHouse(); });
      case 'dknote': S.draft[k] = t.value; return;
      case 'dknotephoto': S.draft.t = $('#nt-t').value; return photo(t.files[0], p => { S.draft.photo = p; });
      case 'dkread': if (v === '' || !Number.isFinite(+v)) delete h.read[k]; else h.read[k] = [Math.min(1e5, n), Date.now()]; saveHouse(); return render();
    }
  }
  const boardCard = q => { const b = board(q.points, sw(q.view.id)), on = live(q.points); return `<div class="bd"><h3>${tr("Switches on this board", "इस बोर्ड के स्विच")}</h3>${plate(b)}${key(b, boss())}${on.length ? `<p><small>${tr("Always on, no switch: {0}.", "हमेशा चालू, स्विच नहीं: {0}।", on.map(p => esc(p.label)).join(', '))}</small></p>` : ''}${pipes(q.view.id)}</div>`; };
  const html = () => { if (S.desk === 'quote' && !boss()) S.desk = 'slab'; return { quote: quotePage, slab: slabPage, notes: notesPage, read: readPage, paper }[S.desk](); };
  const name = () => ({ quote: tr("Quotation", "कोटेशन"), slab: tr("Slab check", "छत की जाँच"), notes: tr("Site changes", "साइट के बदलाव"), read: tr("Meter readings", "मीटर की रीडिंग"), paper: { quote: tr("Quotation", "कोटेशन"), work: tr("Worker sheet", "कारीगर की शीट"), hand: tr("Handover file", "हैंडओवर फ़ाइल") }[S.doc] })[S.desk];
  const back = () => { if (S.desk === 'paper' && S.doc === 'quote' && boss()) { S.desk = 'quote'; return top(); } Object.assign(S, S.back || { view: 'house', tab: 3 }); S.back = null; top(); };
  return { html, act, change, links, buy, boardCard, name, back, noteRow };
}
