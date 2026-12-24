// The two languages of the app. Every text is written once in English and once in Hindi, side by side, where it is used.
let cur = 'en';
export const lang = () => cur;
export const setLang = l => { cur = l === 'hi' ? 'hi' : 'en'; };
class Two { constructor(...a) { this.a = a; } }
const val = x => (x instanceof Two ? tr(...x.a) : x ?? '');
export const tr = (en, hi, ...a) => (cur === 'hi' ? hi : en).replace(/\{(\d)\}/g, (m, i) => val(a[i]));
export const two = (...a) => new Two(...a);
// Tables are built once, so their texts become getters that follow the chosen language.
export function lazy(o) {
  for (const k of Object.keys(o)) { const v = o[k]; if (v instanceof Two) Object.defineProperty(o, k, { get: () => tr(...v.a), enumerable: true, configurable: true }); else if (v && typeof v === 'object') lazy(v); }
  return o;
}
export const dot = () => (cur === 'hi' ? '।' : '.');
// Names the app gives by itself follow the language too. Names typed by the user are never touched. Third: wording of earlier versions.
const NAMES = [
  ['New house', 'नया घर', 'Naya ghar'], ['House', 'घर', 'Ghar'], ['Two-floor house', 'दो मंज़िला घर', '2 manzil ghar'],
  ['Attached bathroom', 'अटैच्ड बाथरूम'], ['Common bathroom', 'कॉमन बाथरूम'], ['Utility balcony', 'यूटिलिटी बालकनी', 'Dhulai balcony'],
  ['Ground floor bathroom', 'नीचे का बाथरूम', 'Neeche ka bathroom'], ['Ground floor bedroom', 'नीचे का बेडरूम', 'Neeche ka bedroom'],
  ['Upper bathroom', 'ऊपर का बाथरूम', 'Upar ka bathroom'], ['Upper staircase', 'ऊपर की सीढ़ी', 'Upar ki seedhi'], ['Staircase', 'सीढ़ी', 'Seedhi'], ['Balcony', 'बालकनी'],
  ...[1, 2, 3, 4, 5, 6].flatMap(n => [[`Bedroom ${n}`, `बेडरूम ${n}`], [`Upper bedroom ${n}`, `ऊपर का बेडरूम ${n}`, `Upar bedroom ${n}`]]),
];
const known = new Map(NAMES.flatMap(n => n.map(x => [x, n])));
export const named = s => { const n = known.get(s); return n ? n[cur === 'hi' ? 1 : 0] : s; };
