import { tr, two, lazy, dot, named } from './lang.js';
// All app logic with no screen code, so it can be tested on its own.
// Units are metres. Walls 0..3 go clockwise; u runs left to right as seen from inside, v runs up from the floor.

/* ---------- formatting ---------- */
export const FT = 0.3048;
export const ftIn = m => {
  let inch = Math.round(m / 0.0254);
  const f = Math.floor(inch / 12); inch -= f * 12;
  return !f ? tr("{0} in", "{0} इंच", inch) : inch ? tr("{0} ft {1} in", "{0} फ़ुट {1} इंच", f, inch) : tr("{0} ft", "{0} फ़ुट", f);
};
// Short form for drawings: 11′10″
export const ftDraw = m => { const i = Math.round(m / .0254), f = Math.floor(i / 12); return i % 12 || !f ? (f ? f + '′' : '') + (i % 12) + '″' : f + '′'; };
export const fmt = m => tr("{0} ({1} cm)", "{0} ({1} सेमी)", ftIn(m), Math.round(m * 100));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const r3 = x => Math.round(x * 1000) / 1000;

/* ---------- photo geometry ---------- */
// Homography taking the unit square (0,0)(1,0)(1,1)(0,1) to four image corners TL,TR,BR,BL.
export function homography(q) {
  const src = [[0, 0], [1, 0], [1, 1], [0, 1]], A = [];
  src.forEach(([x, y], i) => {
    const [X, Y] = q[i];
    A.push([x, y, 1, 0, 0, 0, -x * X, -y * X, X], [0, 0, 0, x, y, 1, -x * Y, -y * Y, Y]);
  });
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-9) return null;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r++) if (r !== c) {
      const k = A[r][c] / A[c][c];
      for (let j = c; j < 9; j++) A[r][j] -= k * A[c][j];
    }
  }
  return [...A.map((row, i) => row[8] / row[i]), 1];
}
export const project = (h, x, y) => {
  const w = h[6] * x + h[7] * y + h[8];
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
};
export function invert(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return null;
  return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map(v => v / det);
}
// Corners must form a proper, not too thin, clockwise four-sided shape.
export function goodCorners(q) {
  if (!Array.isArray(q) || q.length !== 4 || !q.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) return false;
  let area = 0;
  for (let i = 0; i < 4; i++) {
    const [a, b, c] = [q[i], q[(i + 1) % 4], q[(i + 2) % 4]];
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) <= 0) return false;
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area / 2 > 0.02;               // corners are 0..1 of the photo
}

/* ---------- room geometry ---------- */
export const WALLS = lazy([two("Wall A", "दीवार A"), two("Wall B", "दीवार B"), two("Wall C", "दीवार C"), two("Wall D", "दीवार D")]);
export const wallLen = (r, w) => (w % 2 ? r.W : r.L);
export const perimeter = r => 2 * (r.L + r.W);
const wallStart = (r, w) => [0, r.L, r.L + r.W, 2 * r.L + r.W][w];
export const toS = (r, w, u) => wallStart(r, w) + u;
export function fromS(r, s) {
  const P = perimeter(r); s = ((s % P) + P) % P;
  for (let w = 3; w >= 0; w--) if (s >= wallStart(r, w) - 1e-9) return { wall: w, u: clamp(s - wallStart(r, w), 0, wallLen(r, w)) };
}
export const NORMAL = [[0, 0, 1], [-1, 0, 0], [0, 0, -1], [1, 0, 0]];
export function toWorld(r, w, u, v, off = 0) {
  const p = [[u, v, 0], [r.L, v, u], [r.L - u, v, r.W], [0, v, r.W - u]][w];
  return p.map((c, i) => c + NORMAL[w][i] * off);
}

/* ---------- what can be marked on a wall ---------- */
export const MARKS = lazy({
  door: { label: two("Door", "दरवाज़ा"), w: .9, h: 2.1, y: 0 },
  arch: { label: two("Open passage", "खुला रास्ता"), w: 1.1, h: 2.1, y: 0 },
  window: { label: two("Window", "खिड़की"), w: 1.2, h: 1.2, y: .9 },
  bed: { label: two("Bed", "बेड"), w: 1.6, h: 1, y: 0, depth: 2, rooms: ['bedroom'] },
  wardrobe: { label: two("Wardrobe", "अलमारी"), w: 1.5, h: 2.1, y: 0, depth: .6, rooms: ['bedroom', 'hall', 'study', 'store'] },
  desk: { label: two("Table", "टेबल"), w: 1.2, h: .75, y: 0, depth: .6, free: true, rooms: ['bedroom', 'study', 'hall'] },
  sofa: { label: two("Sofa", "सोफ़ा"), w: 1.9, h: .8, y: 0, depth: .85, free: true, rooms: ['hall', 'study'] },
  tv: { label: two("TV", "टीवी"), w: 1.1, h: .65, y: .9, depth: .08, rooms: ['bedroom', 'hall', 'dining'] },
  counter: { label: two("Kitchen counter", "किचन स्लैब"), w: 2, h: .85, y: 0, depth: .6, rooms: ['kitchen'] },
  sink: { label: two("Sink / basin", "सिंक / बेसिन"), w: .6, h: .2, y: .75, depth: .45, rooms: ['kitchen', 'bathroom', 'dining', 'balcony'] },
  hob: { label: two("Gas stove", "गैस चूल्हा"), w: .7, h: .12, y: .86, depth: .5, rooms: ['kitchen'] },
  fridge: { label: two("Refrigerator", "फ़्रिज"), w: .7, h: 1.7, y: 0, depth: .7, rooms: ['kitchen', 'hall', 'dining'] },
  washer: { label: two("Washing machine", "वॉशिंग मशीन"), w: .62, h: .9, y: 0, depth: .6, rooms: ['bathroom', 'balcony', 'kitchen', 'store'] },
  shower: { label: two("Shower / tap", "शावर / नल"), w: .9, h: 2.1, y: 0, depth: .9, rooms: ['bathroom'] },
  wc: { label: two("Toilet seat", "टॉयलेट सीट"), w: .4, h: .8, y: 0, depth: .65, rooms: ['bathroom'] },
  micro: { label: two("Oven / microwave", "ओवन / माइक्रोवेव"), w: .5, h: .3, y: .87, depth: .4, rooms: ['kitchen'] },
  dtable: { label: two("Dining table", "डाइनिंग टेबल"), w: 1.4, h: .75, y: 0, depth: .85, free: true, rooms: ['dining', 'hall', 'kitchen'] },
  cooler: { label: two("Air cooler", "कूलर"), w: .6, h: 1.1, y: 0, depth: .5, free: true, rooms: ['bedroom', 'hall', 'study', 'dining'] },
  mandir: { label: two("Prayer unit", "मंदिर"), w: .9, h: 1.3, y: 0, depth: .45, rooms: ['pooja', 'hall', 'dining', 'passage'] },
  motor: { label: two("Water pump", "पानी की मोटर"), w: .5, h: .35, y: 0, depth: .35, rooms: ['balcony', 'store', 'stairs', 'passage', 'bathroom'] },
  pillar: { label: two("Pillar", "पिलर"), w: .3, h: 3, y: 0, depth: .12 },
  damp: { label: two("Damp area", "सीलन"), w: .6, h: .6, y: .3 },
  oldboard: { label: two("Existing switchboard", "पुराना स्विच बोर्ड"), w: .25, h: .15, y: 1.25, old: true },
  oldsock: { label: two("Existing socket", "पुराना सॉकेट"), w: .15, h: .1, y: .3, old: true },
  oldpoint: { label: two("Existing light point", "पुराना लाइट पॉइंट"), w: .15, h: .1, y: 2.2, old: true },
  oldheavy: { label: two("Existing AC/geyser point", "पुराना AC/गीज़र पॉइंट"), w: .15, h: .1, y: 2.1, old: true },
});
export const isHole = m => m.type === 'door' || m.type === 'arch' || m.type === 'window';
export const depthOf = m => m.d || MARKS[m.type].depth || 0;
// Stands away from the wall, so the wall behind it is free.
export const isFar = m => (m.off || 0) > .15;
export const isItem = m => !!MARKS[m.type].depth && m.type !== 'pillar';
export const isWay = m => m.type === 'door' || m.type === 'arch';
export const ROOMS = lazy({ bedroom: two("Bedroom", "बेडरूम"), kitchen: two("Kitchen", "किचन"), bathroom: two("Bathroom", "बाथरूम"), hall: two("Living room", "हॉल"), dining: two("Dining room", "डाइनिंग रूम"), study: two("Study / office", "स्टडी / ऑफ़िस"), passage: two("Passage", "गलियारा"), stairs: two("Staircase", "सीढ़ी"), balcony: two("Balcony", "बालकनी"), store: two("Store room", "स्टोर रूम"), pooja: two("Prayer room", "पूजा घर") });
export const OUTSIDE = ['bathroom', 'balcony', 'store'];          // their switches sit outside, beside the door
export const SMALL = ['bathroom', 'balcony', 'store', 'pooja', 'passage', 'stairs'];
export const AC_ROOMS = ['bedroom', 'hall', 'study', 'dining'];
// The way in: the door towards the main entrance, worked out by the house plan; alone, the first door.
export const doorOf = r => r.marks.find(m => m.id === r.doorId && isWay(m)) || r.marks.find(m => m.type === 'door') || r.marks.find(m => m.type === 'arch');
export const marksFor = type => Object.keys(MARKS).filter(k => !MARKS[k].rooms || MARKS[k].rooms.includes(type));
// Keep a mark on its wall; doors always stand on the floor.
export function fitMark(r, m) {
  const len = wallLen(r, m.wall);
  m.w = r3(clamp(m.w, .1, len)); m.h = r3(clamp(m.h, .08, r.H));
  if (m.d) m.d = r3(clamp(m.d, .2, 3));
  if (m.off) { m.off = r3(clamp(m.off, 0, Math.max(0, wallLen(r, m.wall + 1) - depthOf(m)))); if (!MARKS[m.type].free || m.off < .08) delete m.off; }
  m.x = r3(clamp(m.x, 0, len - m.w)); m.y = isWay(m) || m.type === 'pillar' ? 0 : r3(clamp(m.y, 0, r.H - m.h));
  return m;
}

/* ---------- furniture on the floor plan ---------- */
// Where a plan point of the room lies as seen from one wall: u along it, off away from it.
export const toWall = (r, w, x, z) => [{ u: x, off: z }, { u: z, off: r.L - x }, { u: r.L - x, off: r.W - z }, { u: r.W - z, off: x }][w];
export function foot(r, m) {
  const a = toWorld(r, m.wall, m.x, 0, m.off || 0), b = toWorld(r, m.wall, m.x + m.w, 0, (m.off || 0) + depthOf(m));
  return { x: Math.min(a[0], b[0]), z: Math.min(a[2], b[2]), L: Math.abs(a[0] - b[0]), W: Math.abs(a[2] - b[2]) };
}
const cover = (a, b, k = .03) => a.x < b.x + b.L - k && b.x < a.x + a.L - k && a.z < b.z + b.W - k && b.z < a.z + a.W - k;
const ONSLAB = ['sink', 'hob', 'micro'];
// Why an item should not stand there, or null.
export function itemProblem(r, m) {
  const f = foot(r, m), low = m.y < 1.9;
  if (f.x < -.02 || f.z < -.02 || f.x + f.L > r.L + .02 || f.z + f.W > r.W + .02) return tr("Does not fit in the room. Reduce its size", "कमरे में नहीं आ रहा है। आकार छोटा करें");
  for (const o of r.marks) {
    if (o.id === m.id) continue;
    if (isWay(o)) { if (low && cover(f, foot(r, { ...o, off: 0, d: .5 }))) return tr("Blocks the door", "दरवाज़े के रास्ते में है"); }
    else if (o.type === 'window') { if (o.wall === m.wall && !isFar(m) && m.x < o.x + o.w - .03 && o.x < m.x + m.w - .03 && m.y + m.h > o.y + .3 && m.y < o.y + o.h) return tr("Covers the window", "खिड़की को ढक रहा है"); }
    else if (isItem(o) && cover(f, foot(r, o)) && m.y < o.y + o.h && o.y < m.y + m.h && !(ONSLAB.includes(m.type) && o.type === 'counter') && !(ONSLAB.includes(o.type) && m.type === 'counter')) return tr("Overlaps: {0}", "{0} से टकरा रहा है", MARKS[o.type].label);
  }
  return null;
}

/* ---------- the standard: starting values only, locked until approved ---------- */
// feed 'board' = runs from the switch board and shares its MCB; 'main' = own line and own MCB.
export const STD = lazy({
  db:      { label: two("Main DB", "मेन DB"), h: 1.6, feed: 'supply', watt: 0, tip: two("The distribution board. Near the main door, in a dry and open place. Its cover must open fully.", "डिस्ट्रीब्यूशन बोर्ड। मुख्य दरवाज़े के पास, सूखी और खुली जगह पर। ढक्कन पूरा खुलना चाहिए।"), bad: two("Installing it near a bathroom, inside a wardrobe or in a closed space under the stairs.", "बाथरूम के पास, अलमारी के अंदर या सीढ़ी के नीचे बंद जगह में लगाना।") },
  board:   { label: two("Switchboard", "स्विच बोर्ड"), h: 1.35, wire: 2.5, mcb: 10, feed: 'main', watt: 0, tip: two("On the handle side of the door, within easy reach on entering.", "दरवाज़े के हैंडल की तरफ़, ताकि अंदर आते ही हाथ पहुँचे।"), bad: two("Installing it on the hinge side, where the open door hides it.", "कब्ज़े की तरफ़ लगाना। दरवाज़ा खुलते ही बोर्ड छिप जाता है।") },
  fan:     { label: two("Ceiling fan", "पंखा"), h: null, wire: 1.5, feed: 'board', watt: 75, tip: two("At the centre of the ceiling. The hook box must be firmly fixed.", "छत के बीच में। हुक बॉक्स मज़बूत होना चाहिए।"), bad: two("Leaving out the regulator wire.", "रेगुलेटर का तार छोड़ देना।") },
  light:   { label: two("Light", "लाइट"), h: 2.3, wire: 1.5, feed: 'board', watt: 20, tip: two("High on the wall, where it lights the whole room.", "दीवार पर ऊपर, जहाँ से पूरे कमरे में रोशनी जाए।"), bad: two("Placing the point behind a wardrobe or an AC.", "अलमारी या AC के पीछे पॉइंट देना।") },
  bedsock: { label: two("Bedside socket", "बेड के पास सॉकेट"), h: .6, wire: 1.5, feed: 'board', watt: 100, tip: two("Beside the bed, for phone charging and a light switch.", "बेड के बगल में, फ़ोन चार्ज करने और लाइट के स्विच के लिए।"), bad: two("Placing it where the bed hides it.", "ऐसी जगह देना जो बेड के पीछे छिप जाए।") },
  sock6:   { label: two("6A socket", "6A सॉकेट"), h: .3, wire: 1.5, feed: 'board', watt: 100, tip: two("For small appliances. An earth wire is mandatory.", "छोटे उपकरणों के लिए। अर्थ का तार अनिवार्य है।"), bad: two("Leaving out the earth wire.", "अर्थ का तार छोड़ देना।") },
  tv:      { label: two("TV point", "टीवी पॉइंट"), h: 1.2, wire: 1.5, feed: 'board', watt: 150, tip: two("Behind the TV, so that no wires show. Cable and internet need a separate conduit.", "टीवी के पीछे, ताकि तार न दिखें। केबल और इंटरनेट का पाइप अलग रखें।"), bad: two("Leaving out the conduit for cable or internet.", "केबल या इंटरनेट का पाइप छोड़ देना।") },
  ac:      { label: two("AC point", "AC पॉइंट"), h: 2.2, wire: 4, mcb: 20, feed: 'main', watt: 0, tip: two("A dedicated circuit, direct from the main DB.", "अलग सर्किट, सीधे मेन DB से।"), bad: two("Connecting it to the lighting circuit.", "लाइट के सर्किट से जोड़ देना।") },
  sock16:  { label: two("16A socket", "16A सॉकेट"), h: 1.15, wire: 2.5, mcb: 16, feed: 'main', watt: 2000, tip: two("For heavy appliances such as a mixer or an oven. Above the counter, away from water.", "मिक्सर और ओवन जैसे भारी उपकरणों के लिए। स्लैब के ऊपर, पानी से दूर।"), bad: two("Placing it right next to the sink or the stove.", "सिंक या चूल्हे के बिल्कुल पास लगाना।") },
  fridge:  { label: two("Refrigerator socket", "फ़्रिज का सॉकेट"), h: 1.2, wire: 2.5, mcb: 16, feed: 'main', watt: 300, tip: two("Beside the refrigerator, so that the plug can be reached.", "फ़्रिज के बगल में, ताकि प्लग निकाला जा सके।"), bad: two("Placing it directly behind the refrigerator.", "फ़्रिज के ठीक पीछे देना।") },
  chimney: { label: two("Chimney point", "चिमनी पॉइंट"), h: 2, wire: 1.5, feed: 'board', watt: 250, tip: two("Above the stove.", "चूल्हे के ऊपर।"), bad: two("Placing it too low, where it is exposed to heat.", "बहुत नीचे देना, जहाँ गर्मी लगती है।") },
  exhaust: { label: two("Exhaust fan", "एग्ज़ॉस्ट फ़ैन"), h: 2.25, wire: 1.5, feed: 'board', watt: 40, tip: two("High on an outside wall.", "बाहरी दीवार पर, ऊपर।"), bad: two("Placing it on a wall with another room behind it.", "ऐसी दीवार पर देना जिसके पीछे दूसरा कमरा हो।") },
  geyser:  { label: two("Geyser point", "गीज़र पॉइंट"), h: 2, wire: 4, mcb: 20, feed: 'main', watt: 2000, tip: two("A dedicated circuit, away from the bathing area. A 30 mA RCCB is mandatory.", "अलग सर्किट, नहाने की जगह से दूर। 30 mA RCCB अनिवार्य है।"), bad: two("Placing it near the shower.", "शावर के पास लगाना।") },
  mirror:  { label: two("Mirror light", "शीशे की लाइट"), h: 1.95, wire: 1.5, feed: 'board', watt: 15, tip: two("Above the basin, with a splash-proof fitting.", "बेसिन के ऊपर, पानी से सुरक्षित फ़िटिंग के साथ।"), bad: two("Using an ordinary open fitting.", "साधारण खुली फ़िटिंग लगाना।") },
  washer:  { label: two("Washing machine point", "वॉशिंग मशीन पॉइंट"), h: 1.1, wire: 2.5, mcb: 16, feed: 'main', watt: 2000, tip: two("Beside the machine, above and away from the tap. A dedicated circuit.", "मशीन के बगल में, नल से ऊपर और दूर। अलग सर्किट।"), bad: two("Placing the socket directly under the tap.", "नल के ठीक नीचे सॉकेट देना।") },
  ro:      { label: two("Water purifier point", "RO पॉइंट"), h: 1.6, wire: 1.5, feed: 'board', watt: 60, tip: two("Above and to one side of the sink, clear of dripping water.", "सिंक के बगल में ऊपर, ताकि उस पर पानी न टपके।"), bad: two("Placing it directly above the sink.", "सिंक के ठीक ऊपर देना।") },
  wifi:    { label: two("Internet / cable point", "इंटरनेट / केबल पॉइंट"), h: .3, wire: 1.5, feed: 'board', watt: 30, tip: two("Near the TV. Keep internet and cable conduits separate from power conduits.", "टीवी के पास। इंटरनेट और केबल का पाइप बिजली के पाइप से अलग रखें।"), bad: two("Running the internet cable through a power conduit.", "इंटरनेट का तार बिजली के पाइप में डालना।") },
  bell:    { label: two("Doorbell", "डोरबेल"), h: 2.35, wire: 1.5, feed: 'board', watt: 10, tip: two("Bell indoors above the door. Push button outside on the handle side, at 4 ft.", "घंटी अंदर, दरवाज़े के ऊपर। बटन बाहर, हैंडल की तरफ़, 4 फ़ुट पर।"), bad: two("Leaving out the conduit for the outside button.", "बाहर के बटन का पाइप छोड़ देना।") },
  sw2:     { label: two("Second switch (two-way)", "दूसरा स्विच (टू-वे)"), h: 1.35, wire: 1.5, feed: 'board', watt: 0, tip: two("Controls one light from two places. Two extra wires run between the switches.", "एक लाइट दो जगह से चलती है। दोनों स्विच के बीच दो अतिरिक्त तार लगते हैं।"), bad: two("Running only two wires. Two-way switching needs three.", "सिर्फ़ दो तार डालना। टू-वे में तीन तार चाहिए।") },
  motor:   { label: two("Water pump point", "मोटर पॉइंट"), h: 1.2, wire: 2.5, mcb: 16, feed: 'main', watt: 1100, tip: two("Near the pump and above the floor. A dedicated circuit with a starter.", "मोटर के पास, ज़मीन से ऊपर। अलग सर्किट और स्टार्टर के साथ।"), bad: two("Placing an open socket near a wet floor.", "गीली ज़मीन के पास खुला सॉकेट देना।") },
  outsock: { label: two("Outdoor socket", "बाहर का सॉकेट"), h: 1.1, wire: 1.5, feed: 'board', watt: 100, tip: two("A weatherproof fitting with a cover.", "ढक्कन वाली, पानी से सुरक्षित फ़िटिंग।"), bad: two("Using an ordinary open socket in the rain.", "साधारण खुला सॉकेट बारिश वाली जगह लगाना।") },
  inverter:{ label: two("Inverter point", "इन्वर्टर पॉइंट"), h: .5, wire: 2.5, mcb: 16, feed: 'main', watt: 0, tip: two("Near the main DB, in a ventilated place. Keep the inverter neutral separate.", "मेन DB के पास, हवादार जगह पर। इन्वर्टर का न्यूट्रल अलग रखें।"), bad: two("Joining the inverter neutral to the neutral of the house.", "इन्वर्टर का न्यूट्रल घर के न्यूट्रल से जोड़ देना।") },
});
export const AC_WATT = { 1: 1200, 1.5: 1800, 2: 2400 };
// Two wires in conduit, the stricter of the maker tables looked at. Used only to catch unsafe pairs.
export const CAPACITY = { 1: 11, 1.5: 13, 2.5: 18, 4: 24, 6: 31 };
export const MCBS = [6, 10, 16, 20, 25, 32];
const WET = .6;                          // keep this far from shower, sink and hob
export const newStandard = () => Object.fromEntries(Object.entries(STD).map(([k, s]) => [k, { h: s.h, wire: s.wire ?? null, mcb: s.mcb ?? null, ok: false }]));
export const wattOf = (r, key) => (key === 'ac' ? AC_WATT[r?.ac] || 1800 : STD[key].watt);
export const mcbOf = (std, key) => (STD[key].feed === 'board' ? std.board.mcb : std[key].mcb);
export function checkStandard(std, key) {
  const s = std[key], out = [], cap = CAPACITY[s.wire], mcb = mcbOf(std, key);
  if (key === 'db') return s.h >= 1 && s.h <= 2 ? out : [tr("The main DB must be 1 to 2 metres above the floor.", "मेन DB फ़र्श से 1 से 2 मीटर की ऊँचाई पर होना चाहिए।")];
  if (!cap) out.push(tr("This wire size is not valid.", "तार का साइज़ सही नहीं है।"));
  else if (mcb > cap) out.push(tr("A {0}A MCB is too large for this wire. A {1} sq mm wire is rated for {2}A here and could overheat and catch fire.", "{0}A का MCB इस तार के लिए बड़ा है। यहाँ {1} sq mm तार की सीमा {2}A है। तार गर्म होकर जल सकता है।", mcb, s.wire, cap));
  if (STD[key].h !== null && !(s.h >= .1 && s.h <= 3.5)) out.push(tr("This height is not valid.", "ऊँचाई सही नहीं है।"));
  if (STD[key].feed === 'main' && wattOf({ ac: 2 }, key) / 230 > mcb) out.push(tr("The MCB is too small and will trip repeatedly.", "MCB छोटा है, बार-बार ट्रिप होगा।"));
  if (key === 'board') for (const k in STD) if (STD[k].feed === 'board' && CAPACITY[std[k].wire] < s.mcb) { out.push(tr("The wire for \"{0}\" is too thin for this MCB.", "\"{0}\" का तार इस MCB के लिए पतला है।", STD[k].label)); break; }
  return out;
}

/* ---------- placing the points ---------- */
const HALF = { db: [.22, .24], board: [.15, .1], ac: [.46, .1], tv: [.1, .08], light: [.56, .05], mirror: [.27, .06], geyser: [.2, .1], exhaust: [.15, .15], inverter: [.2, .12] };
const halfOf = (r, key) => (key === 'light' && (SMALL.includes(r.type) || r.type === 'kitchen') ? [.13, .07] : HALF[key] || [.075, .06]);
const EXEMPT = { tv: ['tv'], chimney: ['hob'], mirror: ['sink'] };
// Why a spot is not allowed, or null when it is fine. In a house, r also carries what lies behind each wall.
export function spotProblem(r, key, wall, u, v, others = []) {
  const [hw, hh] = halfOf(r, key), len = wallLen(r, wall), over = (x, y, w, h, k) => u + hw > x - k && u - hw < x + w + k && v + hh > y - k && v - hh < y + h + k;
  if (u < hw + .05 || u > len - hw - .05) return tr("Too close to the corner", "कोने के बहुत पास है");
  if (v < hh + .05 || v > r.H - hh) return tr("Extends beyond the wall", "दीवार से बाहर जा रहा है");
  for (const m of r.marks) {
    if (m.wall !== wall || MARKS[m.type].old || isFar(m) || EXEMPT[key]?.includes(m.type)) continue;
    if (over(m.x, m.y, m.w, m.h, .03)) return m.type === 'pillar' ? tr("Falls on a pillar. Do not cut the RCC", "पिलर पर आ रहा है। RCC न काटें") : m.type === 'damp' ? tr("Falls on a damp area", "सीलन वाली जगह पर है") : tr("Overlaps: {0}", "{0} के ऊपर आ रहा है", MARKS[m.type].label);
  }
  if (!(key === 'board' && r.type === 'bathroom')) for (const m of r.marks) {        // a bathroom's board sits outside it
    if (!['shower', 'sink', 'hob'].includes(m.type) || EXEMPT[key]?.includes(m.type)) continue;
    // measured around the room, so a socket just past the corner is caught too
    const d = around(r, wall, u, m), dv = Math.max(m.y - v, 0, v - (m.type === 'shower' ? Math.max(2.25, m.y + m.h) : m.y + m.h));
    if (Math.hypot(d, dv) < WET - 1e-6) return tr("Must be at least {1} away from: {0}", "{0} से कम से कम {1} दूर होना चाहिए", MARKS[m.type].label, ftIn(WET));
  }
  for (const m of r.voids || []) if (m.wall === wall && over(m.x, m.y, m.w, m.h, 0)) return tr("This is an opening, not a wall", "यहाँ दीवार नहीं, खुली जगह है");
  for (const m of r.behind || []) if (m.wall === wall && over(m.x, m.y, m.w, m.h, .05)) return tr("Behind this wall: {0}. A water pipe could be cut", "इस दीवार के पीछे {0} है। पानी का पाइप कट सकता है", m.text);
  const own = boxOf(r, key); for (const b of r.backs || []) if (b.wall === wall && Math.abs(b.u - u) < own.hw + b.hw - 1e-6 && Math.abs(b.v - v) < own.hh + b.hh - 1e-6) return tr("Directly behind this is another box: {0}. The wall would be cut right through", "ठीक पीछे {0} है। दीवार आर-पार कट जाएगी", b.text);
  for (const o of others) if (o.placed && !o.host && o.surface === 'wall' && o.wall === wall && Math.abs(o.u - u) < hw + halfOf(r, o.key)[0] + .05 && Math.abs(o.v - v) < hh + halfOf(r, o.key)[1] + .05) return tr("Overlaps: {0}", "{0} से टकरा रहा है", o.label);
  return null;
}
export const boxOf = (r, key) => { const [hw, hh] = halfOf(r, key); return { hw: Math.min(hw, .16), hh: Math.min(hh, .24) }; };
function around(r, wall, u, m) {
  const P = perimeter(r), a = toS(r, wall, u), b = toS(r, m.wall, m.x), c = b + m.w;
  return Math.min(...[-P, 0, P].map(k => Math.max(b - a - k, 0, a + k - c)));
}
export const fanCount = r => clamp(Math.round(r.L * r.W / 14), 1, 4);
export const isOuter = (r, w, u) => !r.outer || r.outer[w].some(([a, b]) => u >= a - 1e-6 && u <= b + 1e-6);
const name = r => r.title || named(r.name) || ROOMS[r.type];

// Board: handle side of the way in first, going round the corner if needed, then the hinge side.
export function boardSpot(r, std, others = [], way = doorOf(r), key = 'board') {
  if (!way) return null;
  const dir = way.hinge === 'right' ? -1 : 1, v = Math.min(std[key].h, r.H - .2), l = toS(r, way.wall, way.x), rt = l + way.w;
  // Within an arm's reach on either side first; further along only if both are taken.
  for (const [side, d0, d1] of [[dir, .2, .8], [-dir, .2, .8], [dir, .8, 1.6], [-dir, .8, 1.6]]) for (let d = d0; d < d1; d += .05) {
    const { wall, u } = fromS(r, side > 0 ? rt + d : l - d);
    if (r.type === 'bathroom' && wall !== way.wall) break;
    if (!spotProblem(r, key, wall, r3(u), v, others)) return { wall, u: r3(u), v, d, handle: side === dir, turned: wall !== way.wall };
  }
  return null;
}

// Every point carries "why": the reason it was put there.
export function makePoints(r, std) {
  const pts = [], skip = r.skip || {}, moved = r.moved || {}, guests = r.guests || [], T = r.type;
  const first = t => r.marks.find(m => m.type === t), mid = m => m.x + m.w / 2, all = () => [...guests, ...pts];
  const H = key => Math.min(std[key].h, r.H - .2);
  const add = (id, key, spot, why, extra) => {
    if (skip[id]) return;
    const p = { id, key, label: STD[key].label, surface: 'wall', placed: !!spot, ...spot, why, ...extra };
    if (moved[id] && !p.host) Object.assign(p, moved[id], { placed: true, moved: true, why: tr("You chose this position.", "यह जगह आपने चुनी है।") });
    pts.push(p);
  };
  // Nearest allowed spot to a wished place, trying the walls in order.
  const near = (key, wishes, ok = () => true) => {
    const v = H(key);
    for (const [wall, want] of wishes) {
      const len = wallLen(r, wall);
      for (let d = 0; d < len; d += .05) for (const u of (d ? [want - d, want + d] : [want]).map(r3))
        if (ok(wall, u) && !spotProblem(r, key, wall, u, v, all())) return { wall, u, v };
    }
    return null;
  };
  // Beside the fridge, else just round the corner, so its own wire still reaches.
  const fridgeSpot = fr => { const len = wallLen(r, fr.wall), mid = toS(r, fr.wall, fr.x + fr.w / 2), ring = perimeter(r), close = (w, u) => { const d = Math.abs(toS(r, w, u) - mid); return Math.min(d, ring - d) < 1.4; }, next = (fr.wall + 1) % 4, last = (fr.wall + 3) % 4, list = [[fr.wall, fr.x + fr.w + .15], ...(len - fr.x - fr.w < .6 ? [[next, .7]] : []), ...(fr.x < .6 ? [[last, wallLen(r, last) - .7]] : [])]; return near('fridge', list, close) || near('fridge', list); };
  const hasWindow = w => (r.marks.some(m => m.type === 'window' && m.wall === w) ? 1 : 0);
  const outer = w => (r.outer ? Math.max(0, ...r.outer[w].map(([a, b]) => b - a)) : 0), outside = (w, u) => isOuter(r, w, u), inside = (w, u) => !r.outer || !isOuter(r, w, u);
  const centre = w => [w, wallLen(r, w) / 2];
  const centreOut = w => { const s = r.outer && [...r.outer[w]].sort((a, b) => b[1] - b[0] - a[1] + a[0])[0]; return s ? [w, (s[0] + s[1]) / 2] : centre(w); };
  const byLen = [0, 1, 2, 3].sort((a, b) => wallLen(r, b) - wallLen(r, a) || a - b);
  const byOut = list => [...list].sort((a, b) => (outer(b) > 1 ? 2 : 0) + hasWindow(b) - (outer(a) > 1 ? 2 : 0) - hasWindow(a));
  const quiet = () => [...byLen].sort((a, b) => all().filter(p => p.wall === a).length - all().filter(p => p.wall === b).length);
  // Spread the general sockets round the room: far from the other sockets first (2.5 m is far enough), then the middle of a wall.
  const spread = (key = 'sock6', ok = () => true) => {
    const v = H(key), ring = perimeter(r), taken = pts.filter(p => p.placed && ['sock6', 'bedsock', 'tv'].includes(p.key)).map(p => toS(r, p.wall, p.u));
    let best = null, top = -Infinity;
    for (const w of byLen) for (let u = .1, len = wallLen(r, w); u < len; u += .1) {
      const at = toS(r, w, u), gap = Math.min(2.5, ...taken.map(t => Math.min(Math.abs(at - t), ring - Math.abs(at - t))));
      const score = gap - Math.abs(u - len / 2) / len * .2;
      if (score > top + 1e-9 && ok(w, r3(u)) && !spotProblem(r, key, w, r3(u), v, all())) { top = score; best = { wall: w, u: r3(u), v }; }
    }
    return best;
  };
  const far = tr("Spaced away from the other sockets, so that every part of the room has one and no extension leads are needed.", "बाकी सॉकेट से दूर, ताकि कमरे के हर हिस्से में एक सॉकेट मिले और एक्सटेंशन न लगाना पड़े।");

  if (r.db) add('db', 'db', r.db, r.main === false ? tr("A separate board for this floor, so that its supply can be switched off here.", "इस मंज़िल का अलग बोर्ड, ताकि यहाँ की बिजली यहीं से बंद हो सके।") : tr("Near the main door, so that the supply can be cut off at once in case of fire or electric shock.", "मुख्य दरवाज़े के पास, ताकि आग या करंट लगने पर बिजली तुरंत बंद की जा सके।"));
  const way = doorOf(r), out = OUTSIDE.includes(T);
  if (r.host) add('board', 'board', r.host, tr("Outside {0}, on the wall of {1}. {2}", "{0} के बाहर, {1} की दीवार पर। {2}", name(r), r.host.roomName, T === 'bathroom' ? tr("The switch is not touched with wet hands.", "गीले हाथ से स्विच छूना नहीं पड़ता।") : tr("The light can be switched on before entering.", "अंदर जाने से पहले लाइट जलाई जा सकती है।")), { outside: true, label: tr("Switchboard: {0}", "{0} का बोर्ड", name(r)) });
  else if (!(T === 'stairs' && !way)) {
    const b = boardSpot(r, std, all(), way);
    add('board', 'board', b, !b ? '' : `${b.handle ? (way.type === 'arch' ? tr("Right beside the opening, within easy reach on entering.", "रास्ते के बिल्कुल पास, अंदर आते ही हाथ पहुँचता है।") : tr("On the handle side, so that the open door does not hide the board.", "हैंडल की तरफ़, ताकि दरवाज़ा खुलने पर बोर्ड न छिपे।")) : tr("There is no space on the handle side, so it is placed on the other side.", "हैंडल की तरफ़ जगह नहीं है, इसलिए दूसरी तरफ़ रखा है।")}${b.turned ? tr(" The door is in a corner, so the board is on the adjoining wall.", " दरवाज़ा कोने में है, इसलिए बोर्ड अगली दीवार पर है।") : ''}`, { outside: out });
  }

  if (AC_ROOMS.includes(T)) {
    const n = fanCount(r), long = r.L >= r.W;
    for (let i = 0; i < n; i++) {
      const t = (i + .5) / n;
      add('fan' + (i + 1), 'fan', { surface: 'ceiling', x: r3(long ? r.L * t : r.L / 2), z: r3(long ? r.W / 2 : r.W * t), v: r.H }, n > 1 ? tr("The room is {0} sq ft, more than one fan can serve. {1} fans, evenly spaced.", "कमरा {0} वर्ग फ़ुट का है, एक पंखा काफ़ी नहीं होगा। इसलिए {1} पंखे, बराबर दूरी पर।", Math.round(r.L * r.W * 10.764), n) : tr("At the centre of the ceiling, for even airflow on all sides.", "छत के बीच में, ताकि हवा चारों तरफ़ बराबर जाए।"), n > 1 ? { label: tr("Ceiling fan {0}", "पंखा {0}", i + 1) } : {});
    }
  }
  const bed = first('bed'), tv = first('tv'), desk = first('desk'), cool = first('cooler'), god = first('mandir'), pump = first('motor');
  const beside = (key, m, gap = .12) => near(key, [[m.wall, m.x + m.w + gap], [m.wall, m.x - gap]]);
  if (tv) add('tv', 'tv', near('tv', [[tv.wall, mid(tv)]]), tr("Directly behind the TV, so that no wires show.", "टीवी के ठीक पीछे, ताकि तार बाहर न दिखें।"));
  if (tv && T !== 'dining') add('wifi', 'wifi', near('wifi', [.35, -.35, .8, -.8].map(k => [tv.wall, mid(tv) + k])), tr("Near the TV, where the router and set-top box are kept.", "टीवी के पास, जहाँ राउटर और सेट-टॉप बॉक्स रहते हैं।"));
  if (bed) {
    add('bedL', 'bedsock', near('bedsock', [[bed.wall, bed.x - .15]]), tr("To the left of the bed, within reach when lying down.", "बेड के बाईं तरफ़, लेटकर भी हाथ पहुँचता है।"), { label: tr("Bedside socket (left)", "बेड के पास सॉकेट (बायाँ)") });
    add('bedR', 'bedsock', near('bedsock', [[bed.wall, bed.x + bed.w + .15]]), tr("To the right of the bed, within reach when lying down.", "बेड के दाईं तरफ़, लेटकर भी हाथ पहुँचता है।"), { label: tr("Bedside socket (right)", "बेड के पास सॉकेट (दायाँ)") });
  }
  if (desk) add('desk', 'sock6', near('sock6', [[desk.wall, desk.x + desk.w + .12], [desk.wall, desk.x - .12]]), tr("Beside the table, for a computer and a lamp.", "टेबल के बगल में, कंप्यूटर और लैंप के लिए।"), { label: tr("Table socket", "टेबल का सॉकेट") });
  if (cool) add('cooler', 'sock6', beside('sock6', cool), tr("Beside the cooler. Earthing is mandatory, because a cooler holds water.", "कूलर के बगल में। अर्थ अनिवार्य है, क्योंकि कूलर में पानी होता है।"), { label: tr("Air cooler socket", "कूलर का सॉकेट") });
  if (god) add('mandir', 'sock6', beside('sock6', god), tr("Beside the prayer unit, for decorative lights and lamps.", "मंदिर के बगल में, झालर और दीये की लाइट के लिए।"), { label: tr("Prayer unit socket", "मंदिर का सॉकेट") });
  if (pump) add('motor', 'motor', beside('motor', pump), tr("Near the pump but above the floor, clear of water.", "मोटर के पास, पर ज़मीन से ऊपर, ताकि पानी न लगे।"));
  if (AC_ROOMS.includes(T) && r.ac) {
    const sides = byOut(bed ? [(bed.wall + 1) % 4, (bed.wall + 3) % 4, (bed.wall + 2) % 4, bed.wall] : byLen);
    const good = r.outer && near('ac', sides.filter(w => outer(w) > 1).map(centreOut), outside), at = good || near('ac', sides.map(centre));
    add('ac', 'ac', at, good ? tr("On an outside wall, so that the pipe to the outdoor unit runs straight out.{0}", "बाहरी दीवार पर, ताकि आउटडोर यूनिट का पाइप सीधा बाहर जाए।{0}", bed && at.wall !== bed.wall ? tr(" The air does not blow directly on the head of the bed.", " हवा सीधे सोने वाले के सिर पर नहीं लगेगी।") : '') : r.outer ? tr("There is no space on an outside wall. The pipe to the outdoor unit will be longer.", "बाहरी दीवार पर जगह नहीं मिली। आउटडोर यूनिट का पाइप लंबा होगा।") : tr("On the window wall, to keep the pipe to the outdoor unit short.", "खिड़की वाली दीवार पर, ताकि आउटडोर यूनिट का पाइप छोटा रहे।"));
  }
  if (T === 'bedroom') {
    add('light1', 'light', near('light', (bed ? [(bed.wall + 2) % 4, (bed.wall + 1) % 4, (bed.wall + 3) % 4, bed.wall] : byLen).map(centre)), bed ? tr("Placed to avoid glare in the eyes when lying in bed.", "ऐसी जगह, जहाँ से लेटने पर रोशनी आँखों में न चुभे।") : tr("At the middle of the long wall, lighting the whole room.", "लंबी दीवार के बीच में, ताकि पूरे कमरे में रोशनी हो।"));
    add('sock1', 'sock6', spread(), far);
  }
  if (T === 'hall') {
    const why = tr("Two lights on opposite walls, so that no corner is dark.", "आमने-सामने दो लाइट, ताकि किसी कोने में अंधेरा न रहे।");
    add('light1', 'light', near('light', [byLen[0], byLen[2], byLen[3]].map(centre)), why, { label: tr("Light 1", "लाइट 1") });
    add('light2', 'light', near('light', [byLen[1], byLen[3], byLen[2]].map(centre)), why, { label: tr("Light 2", "लाइट 2") });
    for (let i = 1; i <= 3; i++) add('sock' + i, 'sock6', spread(), far, { label: tr("6A socket {0}", "6A सॉकेट {0}", i) });
  }
  if (T === 'study' || T === 'dining') {
    add('light1', 'light', near('light', byLen.map(centre)), tr("At the middle of the long wall, lighting the whole room.", "लंबी दीवार के बीच में, ताकि पूरे कमरे में रोशनी हो।"));
    const n = T === 'study' && !desk ? 2 : 1; for (let i = 1; i <= n; i++) add('sock' + i, 'sock6', spread(), far, n > 1 ? { label: tr("6A socket {0}", "6A सॉकेट {0}", i) } : {});
  }
  if (r.mainDoor) { const d = r.marks.find(m => m.id === r.mainDoor); if (d) add('bell', 'bell', near('bell', [[d.wall, mid(d)]]), tr("Above the main door, where the bell is heard throughout the house.", "मुख्य दरवाज़े के ऊपर, ताकि घंटी पूरे घर में सुनाई दे।")); }
  if (T === 'passage' || T === 'stairs') {
    const n = clamp(Math.ceil(Math.max(r.L, r.W) / 4), 1, 4), w = byLen[0], ways = r.marks.filter(isWay), len = wallLen(r, w);
    for (let i = 0; i < n; i++) add('light' + (i + 1), 'light', near('light', [[w, len * (i + .5) / n], [(w + 2) % 4, len * (i + .5) / n], ...byLen.map(centre)]), n > 1 ? tr("Evenly spaced, so that no part is dark.", "बराबर दूरी पर, ताकि बीच में अंधेरा न रहे।") : tr("At the centre, lighting the full length.", "बीच में, ताकि पूरे रास्ते में रोशनी हो।"), n > 1 ? { label: tr("Light {0}", "लाइट {0}", i + 1) } : {});
    const end = ways.filter(m => m !== way).sort((a, b) => ringGap(b) - ringGap(a))[0];
    if (end && T === 'passage' && Math.max(r.L, r.W) < 2.5) void 0;                    // short passage: one switch reaches
    else if (end) { const b = boardSpot(r, std, all(), end, 'sw2'); add('sw2', 'sw2', b, tr("At the far end of the passage, so that the light works from both ends.", "गलियारे के दूसरे सिरे पर, ताकि लाइट दोनों तरफ़ से जले और बुझे।")); }
    else if (T === 'stairs' && way) add('sw2', 'sw2', near('sw2', [centre((way.wall + 2) % 4)]), tr("At the other end of the stairs, so that the light works from both floors.", "सीढ़ी के दूसरे सिरे पर, ताकि लाइट ऊपर और नीचे दोनों जगह से चले।"));
    if (T === 'passage') add('sock1', 'sock6', spread(), tr("For a vacuum cleaner or a night light.", "सफ़ाई की मशीन या रात की लाइट के लिए।"));
  }
  function ringGap(m) { const a = toS(r, m.wall, mid(m)), b = way ? toS(r, way.wall, mid(way)) : 0, d = Math.abs(a - b); return Math.min(d, perimeter(r) - d); }
  if (T === 'balcony') {
    const w = way ? [way.wall, ...byLen] : byLen;
    add('light1', 'light', near('light', w.map(centre), inside) || near('light', w.map(centre)), tr("On the house wall, sheltered from rain.", "घर की दीवार पर, बारिश से सुरक्षित।"));
    add('out1', 'outsock', near('outsock', w.map(centre), inside) || near('outsock', w.map(centre)), tr("On the house wall, away from rain.", "घर की दीवार पर, बारिश से दूर।"));
  }
  if (T === 'store' || T === 'pooja') {
    add('light1', 'light', near('light', byLen.map(centre)), tr("On the long wall, clear of shadows from stored items.", "लंबी दीवार पर, ताकि सामान की छाया न पड़े।"));
    if (T === 'pooja' && !god) add('sock1', 'sock6', spread(), tr("For decorative lights and lamps.", "झालर और दीये की लाइट के लिए।"));
  }
  const sink = first('sink');
  if (T === 'kitchen') {
    const hob = first('hob'), slab = r.marks.filter(m => m.type === 'counter');
    if (hob) add('chimney', 'chimney', near('chimney', [[hob.wall, mid(hob)]]), tr("Directly above the stove, hidden behind the chimney.", "चूल्हे के ठीक ऊपर, चिमनी के पीछे छिपा हुआ।"));
    const base = slab.length ? slab : [hob, sink].filter(Boolean);
    const wish = f => [...base.map(m => [m.wall, m.x + m.w * f]), ...byLen.map(w => [w, wallLen(r, w) * f])];
    const why = tr("Above the counter, away from both the sink and the stove.", "स्लैब के ऊपर, सिंक और चूल्हे दोनों से दूर।");
    const oven = first('micro');
    add('k1', 'sock16', near('sock16', [...(oven ? [[oven.wall, oven.x + oven.w + .12], [oven.wall, oven.x - .12]] : []), ...wish(.2)]), oven ? tr("Beside the oven, above the counter.", "ओवन के बगल में, स्लैब के ऊपर।") : why, { label: oven ? tr("Oven socket (16A)", "ओवन का सॉकेट (16A)") : tr("16A socket 1", "16A सॉकेट 1") });
    add('k2', 'sock16', near('sock16', [...wish(.8).slice(0, base.length).reverse(), ...wish(.8).slice(base.length)]), why, { label: tr("16A socket 2", "16A सॉकेट 2") });
    if (sink) add('ro', 'ro', near('ro', [[sink.wall, sink.x - .4], [sink.wall, sink.x + sink.w + .4]]), tr("Beside the sink, which keeps the water pipe short and the socket dry.", "सिंक के बगल में, ताकि RO का पाइप छोटा रहे और सॉकेट सूखा रहे।"));
  }
  const fr = first('fridge'), wm = first('washer');
  if (fr) add('fridge', 'fridge', fridgeSpot(fr), tr("Beside the refrigerator. The plug can be removed without moving it.", "फ़्रिज के बगल में। फ़्रिज हटाए बिना प्लग निकाला जा सकता है।"));
  if (wm) add('washer', 'washer', near('washer', [[wm.wall, wm.x + wm.w / 2]]), tr("Near the machine, but away from the tap and the sink.", "मशीन के पास, पर नल और सिंक से दूर।"));
  if (T === 'bathroom') {
    const sh = first('shower');
    if (r.geyser) add('geyser', 'geyser', near('geyser', (sh ? [(sh.wall + 2) % 4, (sh.wall + 1) % 4, (sh.wall + 3) % 4, sh.wall] : byLen).map(centre)), tr("On the wall farthest from the bathing area, near the ceiling, clear of splashes.", "नहाने की जगह से सबसे दूर वाली दीवार पर, छत के पास, जहाँ पानी के छींटे नहीं पहुँचते।"));
  }
  if ((T === 'bathroom' || T === 'dining') && sink) add('mirror', 'mirror', near('mirror', [[sink.wall, mid(sink)]]), tr("Directly above the basin, to light the face.", "बेसिन के ठीक ऊपर, ताकि चेहरे पर रोशनी आए।"));
  if (T === 'kitchen' || T === 'bathroom') {
    const list = byOut(byLen).map(w => { const win = r.marks.find(m => m.type === 'window' && m.wall === w); return win ? [w, win.x + win.w + .25] : centreOut(w); });
    const good = near('exhaust', list, r.outer ? outside : undefined);
    add('exhaust', 'exhaust', good || near('exhaust', list), good ? tr("High on an outside wall, so that steam and smoke go straight out.", "बाहरी दीवार पर ऊपर, ताकि भाप और धुआँ सीधा बाहर जाए।") : tr("This room has no outside wall. A duct is required.", "इस कमरे की कोई दीवार बाहर की तरफ़ नहीं है। डक्ट लगाना होगा।"));
    add('light1', 'light', near('light', quiet().map(centre)), tr("On a clear wall, so that no shadow falls on the work area.", "खाली दीवार पर, ताकि काम की जगह पर छाया न पड़े।"));
  }
  if (r.inverter) add('inv', 'inverter', near('inverter', [[r.db?.wall ?? 0, r.db?.u ?? 1], ...byLen.map(centre)]), tr("Near the main DB, to keep the thick cable short.", "मेन DB के पास, ताकि मोटा तार छोटा रहे।"));
  for (const e of r.extras || []) add(e.id, e.key, e.surface === 'ceiling' ? { surface: 'ceiling', x: e.x, z: e.z, v: r.H } : { wall: e.wall, u: e.u, v: e.v }, tr("You added this point.", "यह पॉइंट आपने जोड़ा है।"), { extra: true, label: STD[e.key].label + tr(" (additional)", " (अतिरिक्त)") });
  return pts;
}
// Where the main line comes in: above the door.
export function mainEntry(r) {
  const d = doorOf(r);
  return d ? { wall: d.wall, u: d.x + d.w / 2, v: r.H - .1 } : null;
}

/* ---------- wiring ---------- */
// Concealed wires go only straight up/down or straight across, never through a door or window.
export function obstacles(r) {
  return [...r.marks.filter(m => isHole(m) || m.type === 'shower'), ...(r.voids || [])].map(m => ({
    a: toS(r, m.wall, m.x) - .05, b: toS(r, m.wall, m.x + m.w) + .05, lo: m.y - .05, hi: (m.type === 'shower' ? Math.max(2.25, m.y + m.h) : m.y + m.h) + .05,
  }));
}
export function runHeight(r) {
  const top = Math.max(0, ...r.marks.filter(isHole).map(m => m.y + m.h));
  return Math.min(Math.max(r.H - .3, top + .1), r.H - .04);
}
export function crosses(r, seg, obs) {
  const P = perimeter(r), a = Math.min(seg.s, seg.s + seg.ds), b = Math.max(seg.s, seg.s + seg.ds), lo = Math.min(seg.v, seg.v + seg.dv), hi = Math.max(seg.v, seg.v + seg.dv), e = 1e-6;
  return obs.some(o => [-P, 0, P].some(k => b > o.a + k + e && a < o.b + k - e && hi > o.lo + e && lo < o.hi - e));
}
export function route(r, from, to) {
  const P = perimeter(r), obs = obstacles(r), run = runHeight(r), mod = s => ((s % P) + P) % P;
  const uniq = a => [...new Set(a.map(r3))].sort((x, y) => x - y);
  const a = { s: r3(mod(toS(r, from.wall, from.u))), v: r3(from.v) }, b = { s: r3(mod(toS(r, to.wall, to.u))), v: r3(to.v) };
  const S = uniq([a.s, b.s, ...obs.flatMap(o => [mod(o.a - .08), mod(o.b + .08)])]);
  const V = uniq([a.v, b.v, run, ...obs.flatMap(o => [o.lo - .08, o.hi + .08])].filter(v => v > .05 && v <= r.H + .001));
  const n = S.length, k = V.length, id = (i, j, d) => (i * k + j) * 3 + d;      // d: 0 start, 1 across, 2 up/down
  const dist = new Float64Array(n * k * 3).fill(Infinity), prev = new Map(), doneSet = new Uint8Array(n * k * 3);
  const start = id(S.indexOf(a.s), V.indexOf(a.v), 0), goal = [S.indexOf(b.s), V.indexOf(b.v)];
  dist[start] = 0;
  for (;;) {
    let cur = -1;
    for (let q = 0; q < dist.length; q++) if (!doneSet[q] && dist[q] < Infinity && (cur < 0 || dist[q] < dist[cur])) cur = q;
    if (cur < 0) return null;
    doneSet[cur] = 1;
    const d = cur % 3, j = ((cur - d) / 3) % k, i = ((cur - d) / 3 - j) / k;
    if (i === goal[0] && j === goal[1]) {
      const segs = [];
      for (let q = cur; prev.has(q); q = prev.get(q).q) segs.unshift(prev.get(q).seg);
      const out = [];
      for (const s of segs) {
        const l = out.at(-1);
        if (l && (l.ds ? Math.sign(l.ds) === Math.sign(s.ds) && s.ds : !s.ds && Math.sign(l.dv) === Math.sign(s.dv))) { l.ds += s.ds; l.dv += s.dv; } else out.push({ ...s });
      }
      return out;
    }
    const go = (i2, j2, d2, seg) => {
      if (crosses(r, seg, obs)) return;
      const len = Math.abs(seg.ds) + Math.abs(seg.dv);
      const c = dist[cur] + len * (seg.ds && Math.abs(seg.v - run) > .001 ? 3 : 1) + (d && d !== d2 ? .3 : 0), q = id(i2, j2, d2);
      if (c < dist[q] - 1e-9) { dist[q] = c; prev.set(q, { q: cur, seg }); }
    };
    if (n > 1) {
      const up = (i + 1) % n, dn = (i + n - 1) % n;
      go(up, j, 1, { s: S[i], v: V[j], ds: mod(S[up] - S[i]) || P, dv: 0 });
      go(dn, j, 1, { s: S[i], v: V[j], ds: -(mod(S[i] - S[dn]) || P), dv: 0 });
    }
    if (j + 1 < k) go(i, j + 1, 2, { s: S[i], v: V[j], ds: 0, dv: V[j + 1] - V[j] });
    if (j) go(i, j - 1, 2, { s: S[i], v: V[j], ds: 0, dv: V[j - 1] - V[j] });
  }
}
export const segLen = segs => segs.reduce((t, s) => t + Math.abs(s.ds) + Math.abs(s.dv), 0);
// Cut wall segments at the room corners: [{wall,u0,v0,u1,v1}]
export function onWalls(r, segs) {
  const out = [], P = perimeter(r), cuts = [0, r.L, r.L + r.W, 2 * r.L + r.W];
  for (const g of segs) {
    if (!g.ds) { const { wall, u } = fromS(r, g.s); out.push({ wall, u0: u, v0: g.v, u1: u, v1: g.v + g.dv }); continue; }
    const lo = Math.min(g.s, g.s + g.ds), hi = Math.max(g.s, g.s + g.ds);
    const at = [lo, ...[-P, 0, P].flatMap(k => cuts.map(c => c + k)).filter(c => c > lo + 1e-6 && c < hi - 1e-6).sort((x, y) => x - y), hi];
    for (let i = 0; i + 1 < at.length; i++) {
      const { wall } = fromS(r, (at[i] + at[i + 1]) / 2), base = toS(r, wall, 0), shift = Math.round(((at[i] + at[i + 1]) / 2 - base - wallLen(r, wall) / 2) / P) * P;
      out.push({ wall, u0: clamp(at[i] - base - shift, 0, wallLen(r, wall)), v0: g.v, u1: clamp(at[i + 1] - base - shift, 0, wallLen(r, wall)), v1: g.v });
    }
  }
  return out;
}
// One run per point: { id, from, wire, wallSegs, ceil:[[x,z],[x,z]]|null, length }
// at.entry: where lines from the main box reach this room; at.feed: where the board's own line comes from; at.board: where switched wires start.
export function makeRuns(r, pts, std, at = {}) {
  const main = at.entry || mainEntry(r), board = at.board || pts.find(p => p.id === 'board' && p.placed && !p.host), runs = [], failed = [];
  for (const p of pts) {
    if (!p.placed || p.key === 'db' || p.host) continue;
    const src = p.id === 'board' ? at.feed || main : STD[p.key].feed === 'main' ? main : board;
    if (!src) { failed.push(p.id); continue; }
    let best = null;
    if (p.surface === 'wall') { const segs = route(r, src, p); if (segs) best = { segs, ceil: null, length: segLen(segs) }; }
    else for (const [wall, u, d] of [[0, p.x, p.z], [1, p.z, r.L - p.x], [2, r.L - p.x, r.W - p.z], [3, r.W - p.z, p.x]]) {
      const segs = route(r, src, { wall, u, v: r.H });
      if (!segs) continue;
      const length = segLen(segs) + d, cost = length + segs.length * .3;
      if (!best || cost < best.cost) { const q = toWorld(r, wall, u, r.H); best = { segs, ceil: [[q[0], q[2]], [p.x, p.z]], length, cost }; }
    }
    if (best) runs.push({ id: p.id, from: p.id === 'board' || STD[p.key].feed === 'main' ? 'main' : 'board', wire: std[p.key].wire, wallSegs: onWalls(r, best.segs), ceil: best.ceil, length: best.length });
    else failed.push(p.id);
  }
  return { runs, failed };
}
// Overlapping stretches joined, so a shared pipe is counted and drawn once.
export function mergeSegs(segs) {
  const lines = new Map(), out = [];
  for (const s of segs) {
    const vert = Math.abs(s.u0 - s.u1) < 1e-6, at = r3(vert ? s.u0 : s.v0), key = `${s.wall}|${vert}|${at}`, a = vert ? s.v0 : s.u0, b = vert ? s.v1 : s.u1;
    if (!lines.has(key)) lines.set(key, { wall: s.wall, vert, at, parts: [] });
    lines.get(key).parts.push([Math.min(a, b), Math.max(a, b)]);
  }
  for (const { wall, vert, at, parts } of lines.values()) {
    parts.sort((x, y) => x[0] - y[0]);
    const join = []; for (const [a, b] of parts) { const l = join.at(-1); if (l && a <= l[1] + 1e-6) l[1] = Math.max(l[1], b); else join.push([a, b]); }
    for (const [a, b] of join) if (b - a > 1e-6) out.push(vert ? { wall, u0: at, v0: a, u1: at, v1: b } : { wall, u0: a, v0: at, u1: b, v1: at });
  }
  return out;
}
export function materials(r, pts, runs, std) {
  const wire = {};
  for (const g of runs) {
    wire[g.wire] = (wire[g.wire] || 0) + (g.length * 1.1 + .3) * 3;            // phase, neutral, earth + 10%
  }
  let pipe = runs.reduce((t, g) => t + (g.ceil ? Math.hypot(g.ceil[0][0] - g.ceil[1][0], g.ceil[0][1] - g.ceil[1][1]) : 0), 0);
  for (const s of mergeSegs(runs.flatMap(g => g.wallSegs))) pipe += Math.abs(s.u1 - s.u0) + Math.abs(s.v1 - s.v0);
  const items = {}, mcb = {};
  for (const p of pts) if (p.placed) {
    items[STD[p.key].label] = (items[STD[p.key].label] || 0) + 1;
    if (STD[p.key].feed === 'main' && std[p.key].mcb) mcb[std[p.key].mcb] = (mcb[std[p.key].mcb] || 0) + 1;
  }
  return { wire: Object.fromEntries(Object.entries(wire).map(([k, v]) => [k, Math.ceil(v)])), pipe: Math.ceil(pipe * 1.1), items, mcb };
}

/* ---------- checking ---------- */
export function findIssues(r, pts, std, failed = []) {
  const out = [], err = (text, id, follows) => out.push({ level: 'error', text, id, follows }), warn = (text, id) => out.push({ level: 'warn', text, id });
  const has = t => r.marks.some(m => m.type === t), way = doorOf(r), house = !!r.outer;
  if (!way) err(tr("Mark the door. The switchboard position depends on it.", "दरवाज़ा मार्क करें। स्विच बोर्ड की जगह उसी से तय होती है।"));
  if (r.type === 'bedroom' && !has('bed')) warn(tr("Mark the bed to place the bedside sockets.", "बेड मार्क करें, तभी बेड के सॉकेट लगेंगे।"));
  if (r.type === 'kitchen' && !has('counter')) warn(tr("Mark the kitchen counter to place the 16A sockets correctly.", "किचन स्लैब मार्क करें, तभी 16A सॉकेट सही जगह आएँगे।"));
  if (r.type === 'kitchen' && !has('sink')) warn(tr("Mark the sink to keep sockets away from water.", "सिंक मार्क करें, ताकि सॉकेट पानी से दूर रहें।"));
  if (r.type === 'kitchen' && !has('hob')) warn(tr("Mark the gas stove to place the chimney point.", "गैस चूल्हा मार्क करें, तभी चिमनी पॉइंट आएगा।"));
  if (r.type === 'bathroom' && !has('shower')) err(tr("Mark the shower position. Electrical points must be kept away from water.", "शावर की जगह मार्क करें। बिजली को पानी से दूर रखना ज़रूरी है।"));
  const solid = r.marks.filter(isHole);
  solid.forEach((a, i) => solid.slice(i + 1).forEach(b => {
    if (a.wall === b.wall && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) err(tr("{0}: these overlap: {1} and {2}.", "{0}: {1} और {2} एक-दूसरे पर आ रहे हैं।", WALLS[a.wall], MARKS[a.type].label, MARKS[b.type].label));
  }));
  if (has('damp')) warn(tr("Damp area found. Stop the source of water before wiring.", "सीलन मिली है। पहले पानी का रिसाव बंद करें, फिर वायरिंग करें।"));
  for (const p of pts) {
    if (p.host) continue;
    if (!p.placed) { if (p.id !== 'board' || way) err(tr("{0}: no suitable position found. Place it yourself or remove it from the list.", "{0}: सही जगह नहीं मिली। जगह ख़ुद चुनें या सूची से हटाएँ।", p.label), p.id, true); continue; }
    if (p.surface === 'wall') {
      const bad = spotProblem(r, p.key, p.wall, p.u, p.v, [...(r.guests || []), ...pts].filter(o => o !== p));
      if (bad) err(`${p.label}: ${bad}${dot()}`, p.id);
      if ((p.moved || p.extra) && STD[p.key].h !== null && Math.abs(p.v - Math.min(std[p.key].h, r.H - .2)) > .1) warn(tr("{0}: the height differs from the standard.", "{0}: ऊँचाई मानक से अलग है।", p.label), p.id);
      if (p.id === 'board' && way?.type === 'door' && p.wall === way.wall && (way.hinge === 'right' ? p.u > way.x + way.w : p.u < way.x) && Math.min(Math.abs(p.u - way.x), Math.abs(p.u - way.x - way.w)) < way.w) warn(tr("Switchboard: it is on the hinge side and may be hidden by the open door.", "स्विच बोर्ड: कब्ज़े की तरफ़ है, दरवाज़ा खुलने पर छिप सकता है।"), p.id);
      if (house && p.key === 'ac' && !isOuter(r, p.wall, p.u)) warn(tr("The AC is on an inside wall. The pipe to the outdoor unit will be longer.", "AC अंदर की दीवार पर है। आउटडोर यूनिट का पाइप लंबा होगा।"), p.id);
      if (house && p.key === 'exhaust' && !isOuter(r, p.wall, p.u)) warn(tr("There is another room behind the exhaust fan. Install a duct to the outside or change its position.", "एग्ज़ॉस्ट फ़ैन के पीछे दूसरा कमरा है। बाहर तक डक्ट लगाएँ या जगह बदलें।"), p.id);
      if (r.type === 'balcony' && house && isOuter(r, p.wall, p.u) && p.key !== 'db') warn(tr("{0}: exposed to rain.", "{0}: बारिश वाली तरफ़ है।", p.label), p.id);
    }
    if (failed.includes(p.id) && way) err(tr("{0}: no straight wire route found.", "{0}: तार का सीधा रास्ता नहीं मिला।", p.label), p.id);
  }
  for (const p of pts.filter(p => STD[p.key].feed === 'main' && p.key !== 'board' && p.placed)) if (wattOf(r, p.key) / 230 > std[p.key].mcb) err(tr("{0}: the MCB is too small for this load.", "{0}: इस लोड के लिए MCB छोटा है।", p.label), p.id);
  const load = pts.filter(p => p.placed && STD[p.key].feed === 'board').reduce((t, p) => t + wattOf(r, p.key), 0);
  if (!house && load / 230 > std.board.mcb) err(tr("The switchboard is overloaded. Move some points to a separate circuit.", "स्विच बोर्ड पर लोड ज़्यादा है। कुछ पॉइंट अलग सर्किट पर दें।"), 'board');
  for (const k of new Set(pts.map(p => p.key))) for (const t of checkStandard(std, k)) err(`${STD[k].label}: ${t}`);
  return out;
}
// What the found old wiring and the building itself mean for the new pipes.
export function wallWarnings(r, runs) {
  const out = [], cutBy = (m, pad) => runs.filter(g => g.wallSegs.some(s => s.wall === m.wall && Math.max(s.u0, s.u1) > m.x - pad && Math.min(s.u0, s.u1) < m.x + m.w + pad && Math.max(s.v0, s.v1) > m.y && Math.min(s.v0, s.v1) < m.y + m.h));
  for (const m of r.marks) {
    if (m.type === 'pillar' && cutBy(m, 0).length) out.push({ level: 'warn', text: tr("{0}: conduits crossing a pillar: {1}. Do not cut the pillar. Run them above the slab or within the plaster.", "{0}: पिलर से गुज़रने वाले पाइप: {1}। पिलर न काटें। पाइप स्लैब के ऊपर से या प्लास्टर के अंदर ले जाएँ।", WALLS[m.wall], cutBy(m, 0).length) });
    if (m.type === 'damp' && cutBy(m, 0).length) out.push({ level: 'warn', text: tr("{0}: a conduit crosses a damp area.", "{0}: पाइप सीलन वाली जगह से गुज़र रहा है।", WALLS[m.wall]) });
    if (MARKS[m.type].old) { const above = { ...m, y: m.y, h: r.H - m.y }; if (cutBy(above, .1).length) out.push({ level: 'warn', text: tr("{0}: there may be old wiring above this item: {1}. Switch off the supply and check with a detector before breaking the wall.", "{0}: {1} के ऊपर पुराना तार हो सकता है। तोड़ने से पहले बिजली बंद करें और डिटेक्टर से जाँचें।", WALLS[m.wall], MARKS[m.type].label) }); }
  }
  return out;
}
// Order in which the guide walks through the room.
const ORDER = ['db', 'board', 'sw2', 'fan', 'light', 'mirror', 'bell', 'exhaust', 'chimney', 'ac', 'geyser', 'sock16', 'fridge', 'washer', 'motor', 'ro', 'tv', 'wifi', 'bedsock', 'sock6', 'outsock', 'inverter'];
export const guideOrder = pts => [...pts].sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key));

export function planRoom(r, std) {
  const points = guideOrder(makePoints(r, std)), { runs, failed } = makeRuns(r, points, std);
  return { points, runs, issues: [...findIssues(r, points, std, failed), ...wallWarnings(r, runs)], materials: materials(r, points, runs, std) };
}
// A tick counts only for the exact spot and wire it was done with.
export const doneKey = (p, std) => [p.wall, p.u, p.v, p.x, p.z].map(n => (n === undefined ? '-' : r3(n))).join('_') + '_' + std[p.key].wire;
export const isDone = (r, p, std) => p.placed && r.done[p.id] === doneKey(p, std);
// A yes from the owner covers only the exact plan and values that were checked.
export const stamp = (r, plan, std) => JSON.stringify([r.L, r.W, r.H, r.ac, r.marks.map(m => [m.type, m.wall, m.x, m.y, m.w, m.h]), plan.points.map(p => [p.id, p.wall, p.u, p.v, p.x, p.z, std[p.key].wire, mcbOf(std, p.key), p.host && [p.host.room, p.host.wall, p.host.u]]), plan.entry && [plan.entry.wall, plan.entry.u], (plan.transit || []).map(t => t.wallSegs.map(s => [s.wall, r3(s.u0), r3(s.v0), r3(s.u1), r3(s.v1)])), r.walls.map(w => (w.proof ? w.proof.length + w.proof.slice(-24) : 0)), Object.entries(r.done).sort()]);
export function progress(r, plan, std) {
  const todo = plan.points, done = todo.filter(p => isDone(r, p, std));
  const walls = [...new Set([...[...plan.runs, ...(plan.transit || [])].flatMap(g => g.wallSegs.map(s => s.wall)), ...todo.filter(p => p.wall !== undefined && p.placed && !p.host).map(p => p.wall)])].sort();
  const locked = [...new Set(todo.map(p => p.key))].filter(k => !std[k].ok || !mcbSafe(k));
  const left = todo.filter(p => !isDone(r, p, std)), noProof = walls.filter(w => !r.walls[w].proof), errors = plan.issues.filter(i => i.level === 'error');
  const reasons = [];
  if (errors.length) reasons.push(tr("Errors to correct: {0}", "ठीक करने वाली ग़लतियाँ: {0}", errors.length));
  if (locked.length) reasons.push(tr("Standard values to approve: {0}", "मंज़ूर करने वाले मानक: {0}", locked.length));
  if (left.length) reasons.push(tr("Points remaining: {0} ({1})", "बाकी पॉइंट: {0} ({1})", left.length, left.map(p => p.label).join(', ')));
  if (noProof.length) reasons.push(tr("Photos remaining: {0}", "बाकी फ़ोटो: {0}", noProof.map(w => WALLS[w]).join(', ')));
  const ready = !reasons.length && todo.length > 0;
  return { done: done.length, total: todo.length, left, walls, noProof, locked, errors, reasons, ready, signed: ready && !!r.signed && r.signed === stamp(r, plan, std) };
  function mcbSafe(k) { return STD[k].feed !== 'board' || std.board.ok; }
}

/* ---------- saved data and AI answers are never trusted as they are ---------- */
const num = (x, a, b, d) => (Number.isFinite(+x) && x !== null && x !== '' ? clamp(+x, a, b) : d);
const img = s => (typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) ? s : null);
const sid = s => String(s).replace(/[^\w-]/g, '').slice(0, 40);
export const newId = () => Math.random().toString(36).slice(2, 10);
export function newRoom(o = {}) {
  return { id: newId(), name: '', type: 'bedroom', x: 0, z: 0, floor: 0, L: 12 * FT, W: 10 * FT, H: 10 * FT, ac: 1.5, geyser: true, asked: false, walls: [0, 1, 2, 3].map(() => ({ photo: null, flat: null, corners: null, proof: null, found: null })), marks: [], moved: {}, extras: [], skip: {}, done: {}, signed: null, ...o };
}
export function cleanMark(r, m) {
  if (!m || !Object.hasOwn(MARKS, m.type)) return null;
  const d = MARKS[m.type];
  return fitMark(r, { id: sid(m.id || newId()), type: m.type, wall: Math.round(num(m.wall, 0, 3, 0)), x: num(m.x, 0, 30, 0), y: num(m.y, 0, 10, d.y), w: num(m.w, .1, 30, d.w), h: num(m.h, .08, 10, d.h), ...(m.d ? { d: num(m.d, .2, 3, d.depth) } : {}), ...(m.off ? { off: num(m.off, 0, 15, 0) } : {}), ...(m.auto === true ? { auto: true } : {}), ...(isWay(m) ? { hinge: m.hinge === 'right' ? 'right' : 'left' } : {}) });
}
export function cleanRoom(x) {
  if (!x || typeof x !== 'object') return null;
  const r = newRoom({ id: sid(x.id || newId()), name: String(x.name ?? '').slice(0, 60), type: Object.hasOwn(ROOMS, x.type) ? x.type : 'bedroom', x: num(x.x, -100, 100, 0), z: num(x.z, -100, 100, 0), floor: Math.round(num(x.floor, 0, 3, 0)), L: num(x.L, .8, 15, 3.6), W: num(x.W, .8, 15, 3), H: num(x.H, 2.1, 5, 3), asked: x.asked === true, ac: [0, 1, 1.5, 2].includes(+x.ac) ? +x.ac : 0, geyser: !!x.geyser });
  if (Array.isArray(x.walls)) r.walls = r.walls.map((d, i) => { const w = x.walls[i] || {}; return { photo: img(w.photo), flat: img(w.flat), corners: goodCorners(w.corners) ? w.corners : null, proof: img(w.proof), found: null }; });
  if (Array.isArray(x.marks)) r.marks = x.marks.slice(0, 60).map(m => cleanMark(r, m)).filter(Boolean);
  const spot = p => (p?.surface === 'ceiling' ? { surface: 'ceiling', x: num(p.x, 0, r.L, 1), z: num(p.z, 0, r.W, 1), v: r.H } : (w => ({ surface: 'wall', wall: w, u: num(p?.u, 0, wallLen(r, w), 1), v: num(p?.v, 0, r.H, 1) }))(Math.round(num(p?.wall, 0, 3, 0))));
  for (const [k, p] of Object.entries(x.moved || {})) r.moved[sid(k)] = spot(p);
  if (Array.isArray(x.extras)) r.extras = x.extras.slice(0, 40).filter(e => e && Object.hasOwn(STD, e.key)).map(e => ({ id: sid(e.id || newId()), key: e.key, ...spot(e) }));
  for (const k in x.skip || {}) if (x.skip[k]) r.skip[sid(k)] = true;
  for (const [k, d] of Object.entries(x.done || {})) if (typeof d === 'string') r.done[sid(k)] = d.replace(/[^\w.-]/g, '').slice(0, 80);
  r.signed = typeof x.signed === 'string' ? x.signed : null;
  return r;
}
export function cleanStandard(x) {
  const s = newStandard();
  for (const k in s) if (x && x[k]) s[k] = { h: STD[k].h === null ? null : num(x[k].h, .1, 3.5, STD[k].h), wire: STD[k].wire === undefined ? null : CAPACITY[x[k].wire] ? +x[k].wire : STD[k].wire, mcb: STD[k].feed === 'main' ? (MCBS.includes(+x[k].mcb) ? +x[k].mcb : STD[k].mcb) : null, ok: x[k].ok === true };
  for (const k in s) if (checkStandard(s, k).length) s[k].ok = false;
  return s;
}
// First legal place for an extra point on a wall, starting from the middle.
export function freeSpot(r, key, wall, pts, std) {
  const len = wallLen(r, wall), v = Math.min(std[key].h, r.H - .2);
  for (let d = 0; d < len; d += .05) for (const u of [len / 2 + d, len / 2 - d].map(r3)) if (!spotProblem(r, key, wall, u, v, pts)) return { surface: 'wall', wall, u, v };
  return null;
}
const nearWay = (r, p) => r.marks.filter(m => isWay(m) && m.wall === p.wall).sort((a, b) => Math.abs(a.x + a.w / 2 - p.u) - Math.abs(b.x + b.w / 2 - p.u))[0];
// The edge a point is measured from: the door frame when close, else the nearer corner.
export function measureFrom(r, p) {
  const d = nearWay(r, p), len = wallLen(r, p.wall);
  if (d) { const e = Math.abs(p.u - d.x) < Math.abs(p.u - d.x - d.w) ? d.x : d.x + d.w; if (Math.abs(p.u - e) < 1.2 || p.outside) return e; }
  return p.u <= len / 2 ? 0 : len;
}
// Plain words for where a point sits, the way it is measured with a tape.
export function whereText(r, p) {
  if (!p.placed) return tr("Position not decided yet", "जगह अभी तय नहीं है");
  if (p.surface === 'ceiling') return fanCount(r) > 1 ? tr("On the ceiling, {0} from wall D and {1} from wall A", "छत पर, दीवार D से {0} और दीवार A से {1}", ftIn(p.x), ftIn(p.z)) : tr("At the exact centre of the ceiling", "छत के ठीक बीच में");
  const d = nearWay(r, p), len = wallLen(r, p.wall);
  const side = d ? Math.min(Math.abs(p.u - d.x), Math.abs(p.u - d.x - d.w)) : 9;
  if (p.host) return tr("Outside {0}, in {1}, {2} from the door edge", "{0} के बाहर, {1} में, दरवाज़े के किनारे से {2}", name(r), p.host.roomName, ftIn(p.host.d));
  if (p.outside) return tr("Outside {0}, {1} from the door edge", "{0} के बाहर, दरवाज़े के किनारे से {1}", name(r), ftIn(side));
  if (side < 1.2) return tr("{0}, {1} from the door edge", "{0}, दरवाज़े के किनारे से {1}", WALLS[p.wall], ftIn(side));
  return p.u <= len / 2 ? tr("{0}, {1} from the left corner", "{0}, बाएँ कोने से {1}", WALLS[p.wall], ftIn(p.u)) : tr("{0}, {1} from the right corner", "{0}, दाएँ कोने से {1}", WALLS[p.wall], ftIn(len - p.u));
}
