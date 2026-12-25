// The supervisor's PIN. It stops a worker from changing the plan by mistake or on the sly; it is not strong security, because the phone holds everything.
import { tr } from './lang.js';
const hash = (t, salt) => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let n = 0; n < 2000; n++) for (const c of salt + t + n) { const k = c.codePointAt(0); a = Math.imul(a ^ k, 2654435761); b = Math.imul(b ^ k, 1597334677); } return (a >>> 0).toString(16) + (b >>> 0).toString(16); };
const digits = n => Array.from(crypto.getRandomValues(new Uint32Array(n)), x => x % 10).join('');
export const make = (pin, code) => { const s = digits(12); return { s, p: hash(pin, s), c: hash(code, s) }; };
export const clean = x => (x && ['s', 'p', 'c'].every(k => typeof x[k] === 'string' && /^[0-9a-f]{4,20}$/.test(x[k])) ? { s: x.s, p: x.p, c: x.c } : null);
export const opens = (rec, t) => hash(t, rec.s) === (t.length === 4 ? rec.p : rec.c);
let box, wrong = 0, until = 0;
export const back = () => { if (!box?.open) return false; box.close(); return true; };
function show(title, body, fields, go, done) {
  if (!box) { box = document.body.appendChild(document.createElement('dialog')); box.id = 'pin'; }
  box.innerHTML = `<form><h2>${title}</h2>${body}${fields.map(([id, t]) => `<label class="f">${t}<input id="${id}" type="password" inputmode="numeric" autocomplete="off" maxlength="8"></label>`).join('')}<p class="lock" id="pinbad" role="alert"></p><div class="row"><button class="main" type="submit">${go}</button>${fields.length ? `<button type="button">${tr("Cancel", "रद्द करें")}</button>` : ''}</div></form>`;
  box.querySelector('[type=button]')?.addEventListener('click', () => box.close());
  box.querySelector('form').addEventListener('submit', e => { e.preventDefault(); const bad = done(...fields.map(([id]) => box.querySelector('#' + id).value.trim())); if (bad) { box.querySelector('#pinbad').textContent = bad; box.querySelectorAll('input').forEach(i => { i.value = ''; }); box.querySelector('input')?.focus(); } });
  if (!box.open) box.showModal(); box.querySelector('input')?.focus();
}
// Asks for a new PIN twice, then shows the spare code once.
export function create(save) {
  show(tr("Set a supervisor PIN", "सुपरवाइज़र PIN बनाएँ"), `<p>${tr("Workers can then open the plan and tick their work, but cannot change anything.", "इसके बाद कारीगर नक्शा देख सकेंगे और अपना काम टिक कर सकेंगे, पर कुछ बदल नहीं सकेंगे।")}</p>`, [['pin1', tr("New PIN, 4 digits", "नया PIN, 4 अंक")], ['pin2', tr("Same PIN again", "वही PIN दोबारा")]], tr("Save PIN", "PIN सेव करें"), (a, b) => {
    if (!/^\d{4}$/.test(a)) return tr("Enter exactly 4 digits.", "पूरे 4 अंक लिखें।"); if (a !== b) return tr("The two PINs are not the same.", "दोनों PIN एक जैसे नहीं हैं।");
    const code = digits(8); save(make(a, code));
    show(tr("Write down this spare code", "यह अतिरिक्त कोड लिख लें"), `<p class="code">${code.slice(0, 4)} ${code.slice(4)}</p><p>${tr("If you forget the PIN, this code opens the app. It is shown only once.", "PIN भूल जाने पर ऐप इसी कोड से खुलेगा। यह सिर्फ़ एक बार दिखता है।")}</p>`, [], tr("I have written it down", "मैंने लिख लिया"), () => { box.close(); });
  });
}
export function ask(rec, ok, why = '') {
  show(tr("Enter the supervisor PIN", "सुपरवाइज़र PIN डालें"), `<p>${why || tr("Forgot it? Enter the 8-digit spare code instead.", "भूल गए? उसकी जगह 8 अंकों का अतिरिक्त कोड डालें।")}</p>`, [['pin1', 'PIN']], tr("Continue", "आगे बढ़ें"), t => {
    const left = Math.ceil((until - Date.now()) / 1000); if (left > 0) return tr("Too many wrong attempts. Wait {0} seconds.", "बहुत बार ग़लत PIN डाला गया। {0} सेकंड रुकें।", left);
    t = t.replace(/\s/g, ''); if (/^(\d{4}|\d{8})$/.test(t) && opens(rec, t)) { wrong = 0; box.close(); ok(); return null; }
    if (++wrong >= 5) { wrong = 0; until = Date.now() + 60000; return tr("Too many wrong attempts. Wait {0} seconds.", "बहुत बार ग़लत PIN डाला गया। {0} सेकंड रुकें।", 60); }
    return tr("Wrong PIN.", "PIN ग़लत है।");
  });
}
