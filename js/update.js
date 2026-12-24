// The Android app's "Update available" window. The phone part (android/.../Update.java) fetches and installs; this part decides and shows.
import { tr } from './lang.js';
import * as store from './store.js';
const DAY = 864e5, phone = window.BijliPhone?.check ? window.BijliPhone : null;
export const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 4; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
// The version file comes from the internet, so every field is checked before it is used.
export function readFeed(text) {
  let f; try { f = JSON.parse(text); } catch { return null; }
  if (!f || !/^\d{1,4}(\.\d{1,4}){1,3}$/.test(f.version) || !/^[0-9a-f]{64}$/.test(f.sha256) || !Number.isInteger(f.size) || f.size < 1e4 || f.size > 2e8) return null;
  const list = l => (Array.isArray(f.notes?.[l]) ? f.notes[l] : []).filter(s => typeof s === 'string').slice(0, 6).map(s => s.slice(0, 160));
  return { version: f.version, sha256: f.sha256, size: f.size, notes: { en: list('en'), hi: list('hi') } };
}
let box, feed, asked = false, last = 0, loading = false;
const mine = () => phone.version(), look = byHand => { asked = byHand; last = Date.now(); phone.check(); };
export const line = () => (phone ? `<p class="ver">${tr("Version {0}", "वर्ज़न {0}", mine())} <button data-a="newver">${tr("Check for updates", "अपडेट जाँचें")}</button></p>` : '');
export const byHand = () => phone && look(true);
export const back = () => { if (!box?.open) return false; if (!loading) later(); return true; };       // the phone's back button
function later() { store.put('later', { v: feed.version, t: Date.now() }); box.close(); }
function show(state, pct = 0) {
  if (!box) { box = document.body.appendChild(document.createElement('dialog')); box.id = 'upd'; box.addEventListener('cancel', e => { e.preventDefault(); if (!loading) later(); }); box.addEventListener('click', e => { const a = e.target.dataset?.u; if (a === 'later') later(); if (a === 'go') { show('load'); phone.update(feed.version, feed.sha256, feed.size); } }); }
  const again = loading && state === 'load' && box.querySelector('progress'); loading = state === 'load';
  if (again) { again.value = pct; box.querySelector('output').textContent = pct + '%'; return; }
  box.replaceChildren(); box.setAttribute('aria-labelledby', 'updh');
  const add = (tag, text, set = {}) => Object.assign(box.appendChild(document.createElement(tag)), { textContent: text }, set);       // text only, never HTML
  add('h2', tr("Update available", "नया अपडेट उपलब्ध है"), { id: 'updh' });
  add('p', tr("Version {0} is ready ({1} MB). You have version {2}.", "वर्ज़न {0} तैयार है ({1} MB)। आपके पास वर्ज़न {2} है।", feed.version, Math.max(.1, feed.size / 1e6).toFixed(1), mine()));
  if (state === 'load') { add('progress', '', { max: 100, value: pct }); add('output', pct + '%'); add('p', tr("The phone will ask you to confirm: select Update. The first time, it also asks you to allow installs from Bijli Guide in Settings.", "फ़ोन पुष्टि माँगेगा: अपडेट चुनें। पहली बार सेटिंग्स में बिजली गाइड से इंस्टॉल की अनुमति भी देनी होगी।")); }
  else {
    const n = feed.notes[document.documentElement.lang === 'hi' ? 'hi' : 'en']; if (n.length) { const u = add('ul', ''); for (const t of n) u.appendChild(document.createElement('li')).textContent = t; }
    if (state === 'failed') add('p', tr("The update could not be installed. Check the internet connection and try again.", "अपडेट इंस्टॉल नहीं हुआ। इंटरनेट जाँचें और दोबारा कोशिश करें।"), { className: 'bad' });
    else add('p', tr("Your houses stay saved on this phone.", "आपके घर इसी फ़ोन में सेव रहेंगे।"));
    const r = add('div', '', { className: 'row' }); for (const [u, t, c] of [['go', state === 'failed' ? tr("Try again", "दोबारा कोशिश करें") : tr("Update now", "अभी अपडेट करें"), 'main'], ['later', tr("Later", "बाद में"), '']]) Object.assign(r.appendChild(document.createElement('button')), { textContent: t, className: c }).dataset.u = u;
  }
  if (!box.open) box.showModal();
}
export function start(toast, wait) {
  if (!phone) return;
  window.bijliUpdate = (what, x) => {
    if (what === 'load') return show('load', x);
    if (what === 'failed') return show('failed');
    if (what === 'stopped') return show('ask');
    const f = what === 'feed' ? readFeed(x) : null, hand = asked; asked = false;
    if (f && newer(f.version, mine())) { if (loading || (!hand && wait?.v === f.version && Date.now() - wait.t < DAY)) return; feed = f; return show('ask'); }
    if (hand) toast(f ? tr("You have the latest version.", "आपके पास सबसे नया वर्ज़न है।") : tr("Could not check for updates. Check the internet connection.", "अपडेट की जाँच नहीं हो पाई। इंटरनेट जाँचें।"));
  };
  look(false); document.addEventListener('visibilitychange', () => { if (!document.hidden && !loading && !box?.open && Date.now() - last > DAY / 4) look(false); });
}
