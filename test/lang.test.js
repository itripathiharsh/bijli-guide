import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { setLang, named } from '../js/lang.js';
import * as C from '../js/core.js';
import * as H from '../js/house.js';
import { KNOW, COLORS } from '../js/know.js';

const dir = new URL('../js/', import.meta.url), pairs = [];
for (const f of readdirSync(dir)) for (const m of readFileSync(new URL(f, dir), 'utf8').matchAll(/\b(?:tr|two)\(("(?:[^"\\]|\\.)*"), ("(?:[^"\\]|\\.)*")/g)) pairs.push([f, JSON.parse(m[1]), JSON.parse(m[2])]);
const slots = s => [...new Set([...s.matchAll(/\{(\d)\}/g)].map(m => m[1]))].sort().join();
const plain = s => s.replace(/<[^>]*>/g, ' ').replace(/\{\d\}/g, ' ');

test('every text exists in both languages with the same values in it', () => {
  assert.ok(pairs.length > 800, String(pairs.length));
  for (const [f, en, hi] of pairs) { assert.equal(slots(en), slots(hi), f + ': ' + en); assert.ok(!/[\u0900-\u097f]/.test(en), en); assert.equal([...en.matchAll(/<[^>]*>/g)].join(), [...hi.matchAll(/<[^>]*>/g)].join(), en); }
});
test('no Hindi in English letters is left', () => {
  const old = /\b(nahi|hai|hain|karo|dabao|kamr[ae]|deewar|darwaz[ae]|khidki|aur|mein|taraf|upar|neeche|saaman|naksha|ghar|jodo|hatao|lagao|bhai|abhi|phir|dekho|kon[ae]|wapas|baaki|jaancho|sahi|paani|chulh[ae]|pankh[ae]|seedhi|manzil|jagah|naap|unchai|sadak|kaam|haan|yeh|yahan|kya|sirf|raasta|ke|ki|ka|se|kaali|hari|lal|pankha)\b/i;
  for (const [f, en, hi] of pairs) for (const s of [en, hi]) assert.ok(!old.test(plain(s)), f + ': ' + s);
  for (const f of readdirSync(dir)) for (const m of readFileSync(new URL(f, dir), 'utf8').matchAll(/'([a-z][a-z ]+)'/g)) assert.ok(!old.test(m[1]), f + ': ' + m[1]);
  for (const [f, en, hi] of pairs) for (const w of plain(hi).match(/[A-Za-z]{2,}/g) || []) assert.ok(/^(AC|MB|MCB|RCCB|RCC|DB|TV|RO|DP|IP|HDMI|JPG|PNG|BHK|OTG|Claude|LED|CCTV|SPD|LPG|PIN|PDF|sq|mm|cm|mA|kW)$/.test(w), f + ': "' + w + '" in ' + hi);
});
test('no half-built text reaches the screen', () => { for (const l of ['en', 'hi']) { setLang(l); assert.ok(!/object Object|undefined|\{\d\}/.test(JSON.stringify([KNOW, COLORS, C.STD, C.MARKS, C.ROOMS, H.TESTS, H.TEMPLATES]))); } setLang('en'); });
test('tables, names and room titles follow the language, and an approval survives the change', () => {
  const { h, rooms } = H.fromTemplate('duplex'), std = C.newStandard(), at = l => { setLang(l); const p = H.planHouse(h, rooms, std); return { p, s: H.houseStamp(p, std) }; };
  const en = at('en'), t = [...en.p.V.values()].map(v => v.title), hi = at('hi'), u = [...hi.p.V.values()].map(v => v.title);
  assert.ok(t.every(x => !/[\u0900-\u097f]/.test(x)), t.join()); assert.ok(u.every(x => /[\u0900-\u097f]/.test(x)), u.join()); assert.equal(en.s, hi.s);
  assert.match(C.WALLS[0], /दीवार/); assert.match(KNOW.fan.what, /हुक/); assert.equal(named('Dhulai balcony'), 'यूटिलिटी बालकनी'); assert.equal(named('Sharma residence'), 'Sharma residence');
  setLang('en'); assert.equal(C.WALLS[0], 'Wall A'); assert.equal(named('Naya ghar'), 'New house');
});
