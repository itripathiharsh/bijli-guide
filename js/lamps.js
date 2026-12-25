// The "Lights and fans" box of a room: how many, which kind, how many watts. Used while planning and in the finished house.
import { tr, dot } from './lang.js';
import * as C from './core.js';
const EXTRA = ['footl', 'cove'];
const options = (list, now) => [...new Set([...list, now])].sort((a, b) => a - b).map(w => `<option value="${w}" ${w === now ? 'selected' : ''}>${w} W</option>`).join('');
// Watts the main lights give now, and whether that is enough for the room.
export function level(r, points) {
  const on = points.filter(p => C.isMainLight(p.id) && p.placed), now = on.reduce((t, p) => t + C.wattsOf(r, p), 0), need = C.lightWatts(r);
  return { now, need, on: on.length, low: now < need * .7, high: now > need * 1.8 && on.length > 1 };
}
export function box(r, points) {
  const n = C.present(r, 'light').length, f = C.present(r, 'fan').length, kind = C.lampOf(r), w = r.lit?.w || C.STD[kind].watt, want = C.lightNeed(r), fans = C.fanNeed(r), s = level(r, points), lost = points.filter(p => !p.placed && (C.isMainLight(p.id) || C.isMainFan(p.id))).length, own = Object.keys(r.moved).some(id => C.isMainLight(id));
  const row = (k, t, c, max) => `<div><b>${t}</b><button data-a="lamp" data-v="${k}:-1" aria-label="${tr("Remove one: {0}", "एक कम करें: {0}", t)}" ${c ? '' : 'disabled'}>−</button><output>${c}</output><button data-a="lamp" data-v="${k}:1" aria-label="${tr("Add one: {0}", "एक जोड़ें: {0}", t)}" ${c < max ? '' : 'disabled'}>+</button></div>`;
  const all = C.makePoints({ ...r, plus: { ...r.plus, footl: true, cove: true } }, C.newStandard()), extra = EXTRA.filter(k => r.plus?.[k] || all.some(p => p.id === k && p.placed));
  return `<div class="card lamps"><h3>${tr("Lights and fans", "लाइट और पंखे")}</h3><div class="count">${row('light', tr("Main lights", "मुख्य लाइट"), n, C.MAXLIGHTS)}${f || C.FANROOMS.includes(r.type) ? row('fan', tr("Fans", "पंखे"), f, C.MAXFANS) : ''}</div>
  <p><b>${tr("Suggested: {0} lights of {1} W", "सुझाव: {1} W की {0} लाइट", want, w)}</b>${fans ? tr(", {0} fans", ", {0} पंखे", fans) : ''}${dot()} ${tr("This room of {0} sq ft needs about {1} W of LED light. It has {2} W now.", "{0} वर्ग फ़ुट के इस कमरे को लगभग {1} W की LED रोशनी चाहिए। अभी {2} W है।", Math.round(r.L * r.W * 10.764), s.need, s.now)}${s.low ? ` <span class="lock">${tr("It will be dark.", "रोशनी कम रहेगी।")}</span>` : s.high ? ` ${tr("It will be very bright.", "रोशनी बहुत तेज़ रहेगी।")}` : ''}</p>
  ${lost ? `<p class="lock">${tr("Without a free place: {0}. Choose fewer, or another kind.", "इनके लिए जगह नहीं मिली: {0}। संख्या कम करें या दूसरी तरह की लाइट चुनें।", lost)}</p>` : ''}
  <div class="row">${n !== want || (fans && f !== fans) ? `<button data-a="lamp" data-v="auto">${tr("Use the suggestion", "सुझाव लागू करें")}</button>` : ''}${own ? `<button data-a="lamp" data-v="even">${tr("Space evenly again", "फिर से बराबर दूरी पर रखें")}</button>` : ''}</div>
  <div class="form pairs"><label class="f">${tr("Kind of light", "लाइट का प्रकार")}<select id="lampkind" data-c="lamp" data-k="kind">${C.LAMPS.map(k => `<option value="${k}" ${k === kind ? 'selected' : ''}>${k === 'light' ? tr("Wall light", "दीवार की लाइट") : C.STD[k].label}</option>`).join('')}</select></label><label class="f">${tr("Size of each", "हर लाइट का वॉट")}<select id="lampw" data-c="lamp" data-k="w">${options(C.SIZES[kind], w)}</select></label></div>
  ${extra.length ? `<div class="row">${extra.map(k => `<button data-a="lamp" data-v="plus:${k}" aria-pressed="${!!r.plus?.[k]}">${C.PLUS[k].label}</button>`).join('')}</div>` : ''}</div>`;
}
// The size of one light, fan or exhaust fan.
export const field = (r, p) => (C.SIZES[p.key] ? `<label class="f" style="max-width:200px">${tr("Size of this one", "सिर्फ़ इसका वॉट")}<select id="onew" data-c="lamp" data-k="one" data-w="${p.id}">${options(C.SIZES[p.key], C.wattsOf(r, p))}</select></label>` : '');
// Both return a message when nothing could be changed.
export function act(r, v) {
  const [k, n] = v.split(':');
  if (k === 'auto') { C.setAuto(r); if (C.fanNeed(r)) { r.fans = null; for (const id of Object.keys(r.skip)) if (C.isMainFan(id)) delete r.skip[id]; } return null; }
  if (k === 'even') { for (const id of Object.keys(r.moved)) if (C.isMainLight(id)) delete r.moved[id]; return null; }
  if (k === 'plus') { r.plus ??= {}; if (r.plus[n]) delete r.plus[n]; else r.plus[n] = true; for (const o of [r.skip, r.moved]) for (const id of Object.keys(o)) if (id.replace(/\d+$/, '') === n) delete o[id]; return null; }
  return C.step(r, k, +n) ? null : tr("This is the limit for one room.", "एक कमरे के लिए यही सीमा है।");
}
export function change(r, k, value, id) {
  if (k === 'kind') { if (C.LAMPS.includes(value)) C.setLamp(r, value); return; }
  const w = Math.round(+value); if (!(w >= 1 && w <= 200)) return;
  if (k === 'w') { const kind = C.lampOf(r); r.lit = { n: r.lit?.n ?? C.lightCount(r), kind, ...(w === C.STD[kind].watt ? {} : { w }) }; for (const i of Object.keys(r.watts)) if (C.isMainLight(i)) delete r.watts[i]; return; }
  r.watts[id] = w;
}
