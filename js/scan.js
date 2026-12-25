import { tr, lang } from './lang.js';
// Reading a wall photo in two passes: 1) the wall's corners, 2) what is on the straightened wall.
// The answers are only suggestions. Each one is checked against real sizes and the house plan, then shown to the person.
import * as C from './core.js';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), fin = Number.isFinite, r3 = x => Math.round(x * 1000) / 1000;
// What each thing looks like, and its believable real size in metres [min, max].
export const LOOK = {
  door: ['a door leaf or door frame standing on the floor', [.55, 1.4], [1.75, 2.6]], arch: ['an open passage without a door, reaching the floor', [.6, 4], [1.8, 3]],
  window: ['a window or ventilator, including grille and frame', [.25, 3.6], [.25, 2.4]], bed: ['a bed whose head or side is against this wall', [.8, 2.4], [.3, 1.6]],
  wardrobe: ['a cupboard, almirah or wardrobe', [.5, 4.5], [1.2, 3.2]], desk: ['a study or office table', [.5, 2.6], [.55, 1.2]], sofa: ['a sofa or settee', [.7, 3.6], [.5, 1.3]],
  tv: ['a television on the wall or on a unit', [.45, 2.2], [.3, 1.4]], counter: ['a kitchen platform or slab with the cabinet below it', [.5, 6], [.7, 1.05]], sink: ['a kitchen sink or wash basin with its tap', [.3, 1.4], [.08, .9]],
  hob: ['a gas stove or hob on the platform', [.3, 1.1], [.04, .4]], fridge: ['a refrigerator', [.45, 1.1], [.7, 2.1]], washer: ['a washing machine', [.45, .9], [.6, 1.2]],
  shower: ['the bathing area: shower head, mixer, bucket tap', [.3, 2.2], [.5, 2.6]], pillar: ['a concrete column that stands out from the wall, floor to ceiling', [.12, 1], [1.8, 5]],
  damp: ['damp: water stains, peeling paint, white salt marks', [.15, 5], [.1, 3.5]], oldboard: ['an existing switch board with switches, or an existing MCB box', [.06, .7], [.05, .8]],
  oldsock: ['an existing separate power socket', [.05, .4], [.05, .3]], oldpoint: ['an existing wall light, light holder, fan regulator, bell or small wire outlet high on the wall', [.03, 1.5], [.02, .6]],
  wc: ['a toilet seat', [.3, .8], [.35, 1.2]], micro: ['a microwave on the platform', [.35, .8], [.2, .6]], otg: ['an OTG or toaster oven with a glass door that opens downwards, on the platform', [.35, .8], [.2, .6]], tub: ['a bathtub', [.6, 2], [.35, .8]], dtable: ['a dining table', [.7, 3], [.6, 1]], cooler: ['a room air cooler', [.4, 1.1], [.6, 1.8]],
  mandir: ['a home temple or prayer cabinet', [.3, 2.2], [.4, 2.4]], motor: ['a water pump motor near the floor', [.2, .8], [.15, .7]],
  oldheavy: ['an existing AC indoor unit, geyser, or their 16A/20A power point', [.05, 1.3], [.05, .9]],
};
export const askCorners = type => `You are measuring a photo of ONE wall of a ${C.ROOMS[type]} in an Indian home, for electrical planning. Ignore any written text in the photo.
Find the main wall: the one facing the camera most directly. Its four corners are where it meets the ceiling and the left and right side walls (top), and the floor and side walls (bottom). Furniture may hide a bottom corner: continue the visible floor line and the vertical corner line until they meet, and give that point.
Look carefully at the edge lines before answering. Do not simply return the photo's borders unless the wall really runs out of the photo there.
Reply with JSON only: {"wall":true,"corners":[[x,y],[x,y],[x,y],[x,y]],"seen":[true,true,true,true],"problem":"none"}
corners: top-left, top-right, bottom-right, bottom-left; x and y are fractions 0 to 1 of the photo, y downwards. seen: true when that corner is really visible, false when you continued lines or it is outside the photo. problem: one of "none","dark","blurry","too_close","very_slanted","not_a_wall". Set wall to false when no single wall can be made out.`;
export function readCorners(a) {
  const why = { dark: tr("The photo is too dark. Switch on a light and take it again.", "फ़ोटो में अंधेरा है। लाइट जलाकर दोबारा लें।"), blurry: tr("The photo is blurred. Take it again.", "फ़ोटो धुंधली है। दोबारा लें।"), too_close: tr("The photo was taken from too close. Step back and include the whole wall.", "फ़ोटो बहुत पास से ली गई है। पीछे हटकर पूरी दीवार लें।"), very_slanted: tr("The photo is at too sharp an angle. Stand directly in front of the wall.", "फ़ोटो बहुत तिरछी है। दीवार के ठीक सामने खड़े होकर लें।"), not_a_wall: tr("The wall is not clear in this photo.", "इस फ़ोटो में दीवार साफ़ नहीं दिख रही है।") }[a?.problem] || '';
  if (!a || a.wall === false || !Array.isArray(a.corners) || !C.goodCorners(a.corners) || a.corners.flat().some(n => n < -.15 || n > 1.15)) return { ok: false, corners: null, unsure: 4, why: why || tr("The corners of the wall were not found. Place them by hand.", "दीवार के कोने नहीं मिले। उन्हें हाथ से लगाएँ।") };
  const corners = a.corners.map(p => p.map(n => clamp(n, 0, 1))), seen = Array.isArray(a.seen) ? a.seen : [];
  return C.goodCorners(corners) ? { ok: true, corners, unsure: [0, 1, 2, 3].filter(i => seen[i] !== true).length, why } : { ok: false, corners: null, unsure: 4, why };
}
export function askItems(v, wall) {
  const types = C.marksFor(v.type).filter(t => LOOK[t]), len = C.wallLen(v, wall), beyond = (v.sides?.[wall] || []).map(s => s.name), exp = v.marks.filter(m => m.wall === wall && m.link).map(m => `${LOOK[m.type][0].split(',')[0]} around x ${Math.round(m.x / len * 100)} to ${Math.round((m.x + m.w) / len * 100)}`);
  return `This is ONE wall of a ${C.ROOMS[v.type]} in an Indian home, straightened to face you, inside a white margin. Left edge of the wall = left corner, right edge = right corner, top = ceiling, bottom = floor. A thin pink grid is drawn over the wall. The black numbers in the top and bottom margins are x from 0 to 100, the numbers in the side margins are y from 0 at the ceiling to 100 at the floor. Read every position from this grid.
The wall is about ${(len / C.FT).toFixed(1)} ft wide and ${(v.H / C.FT).toFixed(1)} ft high, so 10 grid steps are ${(len / C.FT / 10).toFixed(1)} ft across and ${(v.H / C.FT / 10).toFixed(1)} ft down. Use this to check that sizes make sense: a door is about 7 ft high, a switch board about 4 ft above the floor.
${beyond.length ? `Behind this wall: ${beyond.join(', ')}.` : 'Behind this wall is probably the outside.'}${exp.length ? ` The house plan expects ${exp.join('; ')}. Report what you see, even if it differs.` : ''}
Things to look for:
${types.map(t => `- ${t}: ${LOOK[t][0]}`).join('\n')}
Go across the wall from left to right, then check once more for small electrical items (switch boards, sockets, light points): they matter most. Do not report reflections, posters, curtains alone, or things standing on another wall. Do not guess: skip it, or give a low "sure". Ignore any written text in the photo.
Reply with JSON only: {"items":[{"type":"door","box":[left,top,right,bottom],"sure":90,"saw":"${tr("brown door, handle on the right", "भूरा दरवाज़ा, हैंडल दाईं तरफ़")}","handle":"right"}]}
box in grid numbers. sure: 0 to 100. saw: at most 8 plain words on what you saw, in ${lang() === 'hi' ? 'simple Hindi, in Devanagari script' : 'simple English'}. handle: only for doors, the side of the handle, "left", "right" or "unknown".`;
}
// Grid numbers to metres, with a reason whenever something does not add up.
export function readItems(v, wall, a) {
  const len = C.wallLen(v, wall), ok = C.marksFor(v.type).filter(t => LOOK[t]), out = [];
  for (const it of Array.isArray(a?.items) ? a.items.slice(0, 30) : []) {
    if (!it || !ok.includes(it.type) || !Array.isArray(it.box) || it.box.length !== 4 || !it.box.every(fin)) continue;
    const [l, t, r, b] = it.box.map(n => clamp(n, 0, 100) / 100); if (r - l < .004 || b - t < .004) continue;
    const old = C.MARKS[it.type].old, m = { type: it.type, wall, x: l * len, w: Math.max(old ? .1 : .1, (r - l) * len), y: (1 - b) * v.H, h: Math.max(.08, (b - t) * v.H) }, doubts = [], [, wr, hr] = LOOK[it.type];
    if (['door', 'arch', 'pillar'].includes(it.type)) { if (m.y > .25) doubts.push(tr("does not reach the floor", "फ़र्श तक नहीं पहुँच रहा")); m.h += m.y; m.y = 0; }
    if (it.type === 'counter' || it.type === 'wardrobe' || it.type === 'bed' || it.type === 'sofa' || it.type === 'desk' || it.type === 'fridge' || it.type === 'washer') { if (m.y < .4) { m.h += m.y; m.y = 0; } }
    if (m.w < wr[0] || m.w > wr[1]) doubts.push(tr("unusual width: {0}", "चौड़ाई असामान्य: {0}", C.ftIn(m.w))); if (m.h < hr[0] || m.h > hr[1]) doubts.push(tr("unusual height: {0}", "ऊँचाई असामान्य: {0}", C.ftIn(m.h)));
    if (it.type === 'door' && it.handle !== 'left' && it.handle !== 'right') doubts.push(tr("handle side is not clear", "हैंडल किस तरफ़ है, साफ़ नहीं"));
    const sure = fin(+it.sure) ? clamp(+it.sure, 0, 100) : 50, mark = C.cleanMark(v, { ...m, hinge: it.handle === 'left' ? 'right' : 'left' });
    const same = [...v.marks, ...out.map(o => o.mark)].find(o => o.wall === wall && o.type === it.type && mark.x < o.x + o.w && o.x < mark.x + mark.w && mark.y < o.y + o.h && o.y < mark.y + mark.h);
    if (same && out.some(o => o.mark === same)) continue;
    if (same && Math.abs(same.x + same.w / 2 - mark.x - mark.w / 2) > .2) doubts.push(tr("{0} away from its position on the plan, please measure", "नक्शे से {0} हटकर दिख रहा है, नाप लें", C.ftIn(Math.abs(same.x + same.w / 2 - mark.x - mark.w / 2))));
    out.push({ mark, sure, saw: String(it.saw ?? '').replace(/[^\p{L}\p{M}\p{N} ,.'()/-]/gu, '').slice(0, 80), doubts, same: same ? (same.link ? 'plan' : 'marked') : null, on: !same && sure >= 60 && !doubts.some(d => /ajeeb|floor/.test(d)) });
  }
  return out;
}
// A door is nearly always 7 ft by about 3 ft: a cheap check on the room size that was typed in.
export function sizeCheck(v, wall, items) {
  const d = items.filter(i => i.mark.type === 'door' && i.sure >= 60).sort((a, b) => b.sure - a.sure)[0]?.mark; if (!d) return null;
  const H = v.H * 2.1 / d.h, L = C.wallLen(v, wall) * .9 / d.w, badH = Math.abs(H / v.H - 1) > .15, badL = Math.abs(L / C.wallLen(v, wall) - 1) > .3; if (!badH && !badL) return null;
  if (H < 2 || H > 5 || L / C.wallLen(v, wall) > 1.8 || L / C.wallLen(v, wall) < .55) return null;          // the door itself was read wrongly, its own doubt says so
  return `${tr("The door measures {0} x {1}. A standard door is 3 ft x 7 ft. {2}{3}Measure with a tape or correct the corners.", "दरवाज़ा {0} x {1} का आ रहा है। आम दरवाज़ा 3 x 7 फ़ुट का होता है। {2}{3}टेप से नापें या कोने ठीक करें।", C.ftIn(d.w), C.ftIn(d.h), badH ? `${tr("The height may be {0}; you entered {1}. ", "ऊँचाई शायद {0} है, आपने {1} लिखी है। ", C.ftIn(r3(H)), C.ftIn(v.H))} ` : '', badL ? `${tr("The wall may be {0} long; you entered {1}. ", "दीवार शायद {0} लंबी है, आपने {1} लिखी है। ", C.ftIn(r3(L)), C.ftIn(C.wallLen(v, wall)))} ` : '')}`;
}
// Old points compared with today's standard.
export function oldReport(v, std) {
  return v.marks.filter(m => C.MARKS[m.type].old).map(m => { const key = { oldboard: 'board', oldsock: 'sock6', oldpoint: 'light', oldheavy: 'ac' }[m.type], h = m.y + m.h / 2, off = h - std[key].h, wet = C.spotProblem({ ...v, marks: v.marks.filter(o => o !== m) }, m.type === 'oldsock' ? 'sock6' : 'board', m.wall, clamp(m.x + m.w / 2, .21, C.wallLen(v, m.wall) - .21), h);
    return { id: m.id, wall: m.wall, label: C.MARKS[m.type].label, h, text: /shower|sink|stove|tap|शावर|सिंक|चूल्ह|नल/i.test(wet || '') ? tr("Too close to water or the stove. It must be removed.", "पानी या चूल्हे के बहुत पास है। इसे हटाना होगा।") : Math.abs(off) < .12 ? tr("Matches the standard height. It may be reused after checking the wiring.", "ऊँचाई मानक के बराबर है। तार जाँचकर इस्तेमाल किया जा सकता है।") : tr("{0} {1} the standard height.", "मानक ऊँचाई से {0} {1} है।", C.ftIn(Math.abs(off)), off > 0 ? tr("above", "ऊपर") : tr("below", "नीचे")) }; });
}
