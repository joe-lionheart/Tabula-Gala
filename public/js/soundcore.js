// Gemeinsamer Klang-Kern für GMSB (Spielleitung mit Server) und Sonora (eigenständige Web-App):
// Soundboard, eigene Klänge, Klang auf Zuruf (Stichworte), Liste „Erkannt“.
// Erwartet die Element-IDs aus gm.html / sonora/index.html.
import { $, esc, toast } from './net.js';
import { TableMic } from './voice.js';
import { DEFAULT_TRIGGERS, SFX_LABELS, matchCues, sanitizeTriggers } from './cues.js';

// onPlay(kind, id, source, word): nach jedem Klang (GMSB meldet ihn dem Server)
// onHeard(text, final, hits): nach jeder erkannten Äußerung (GMSB: Mitschnitt)
export function mountSoundboard({ audio, manifestUrl = '/audio/manifest.json', onPlay = () => {}, onHeard = () => {} }) {
let manifest = null;
let triggers = DEFAULT_TRIGGERS;
const lastFired = new Map();      // Sperrzeit je Klang
let currentBed = null;
const heard = [];                 // {t, word, kind, id, played}

const label = (kind, id) => (kind === 'bed' ? manifest?.beds[id]?.label || id : SFX_LABELS[id] || id);

// ---------- Klang ----------
async function playSound(kind, id, source = 'button', word) {
  await audio.init();
  $('#unlock').classList.add('hidden');
  if (kind === 'bed') { currentBed = id; audio.setBed(id); markBeds(); }
  else { audio.playSfx(id); flash(id); }
  onPlay(kind, id, source, word);
}
function playCue(cue) { // Klänge, die das Spiel selbst auslöst (Würfel, Fund, Rast)
  audio.playCue(cue);
  if (cue.bed !== undefined) { currentBed = cue.bed; markBeds(); }
}
function flash(id) {
  const b = document.querySelector(`#sfx [data-sfx="${id}"]`);
  if (!b) return;
  b.classList.add('flash'); setTimeout(() => b.classList.remove('flash'), 700);
}
function markBeds() { document.querySelectorAll('#beds button').forEach((b) => b.classList.toggle('active', b.dataset.bed === currentBed)); }

$('#unlock').onclick = async () => { await audio.init(); $('#unlock').classList.add('hidden'); };
$('#volBed').oninput = (e) => audio.ctx && audio.setVolume('bed', Number(e.target.value));
$('#volSfx').oninput = (e) => audio.ctx && audio.setVolume('sfx', Number(e.target.value));

// ---------- Eigene Klänge (bleiben in diesem Browser, IndexedDB) ----------
const DB = 'tg_custom_sounds';
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('sounds');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function idbDo(mode, fn) {
  const db = await idb();
  return new Promise((res, rej) => { const tx = db.transaction('sounds', mode); const st = tx.objectStore('sounds'); const out = fn(st); tx.oncomplete = () => res(out?.result ?? out); tx.onerror = () => rej(tx.error); });
}
async function loadCustomSounds() {
  try {
    const db = await idb();
    const keys = await new Promise((res) => { const r = db.transaction('sounds').objectStore('sounds').getAllKeys(); r.onsuccess = () => res(r.result); });
    for (const key of keys) {
      const blob = await new Promise((res) => { const r = db.transaction('sounds').objectStore('sounds').get(key); r.onsuccess = () => res(r.result); });
      const [kind, id] = String(key).split(':');
      if (blob) await audio.setCustom(kind, id, await blob.arrayBuffer());
    }
    drawBoard();
  } catch { /* ohne IndexedDB: nur Standardklänge */ }
}
let assignTarget = null;
$('#assign').onchange = (e) => $('#assignHint').classList.toggle('hidden', !e.target.checked);
$('#filePick').onchange = async (e) => {
  const f = e.target.files?.[0];
  const t = assignTarget; assignTarget = null; e.target.value = '';
  if (!t) return;
  const key = `${t.kind}:${t.id}`;
  if (!f) return;
  if (f.size > 25 * 1024 * 1024) return toast('Datei zu groß (höchstens 25 MB)', 'error');
  const ok = await audio.setCustom(t.kind, t.id, await f.arrayBuffer());
  if (!ok) return toast('Diese Datei kann der Browser nicht abspielen', 'error');
  await idbDo('readwrite', (st) => st.put(f, key));
  toast(`„${label(t.kind, t.id)}“ klingt jetzt nach ${f.name}`);
  drawBoard();
};
async function resetCustom(kind, id) {
  await audio.setCustom(kind, id, null);
  await idbDo('readwrite', (st) => st.delete(`${kind}:${id}`));
  drawBoard();
}

// ---------- Soundboard ----------
function drawBoard() {
  if (!manifest) return;
  const cls = (kind, id) => (audio.hasCustom(kind, id) ? 'custom' : '');
  $('#beds').innerHTML = Object.entries(manifest.beds).map(([id, b]) => `<button data-bed="${id}" class="${cls('bed', id)}">${esc(b.label)}</button>`).join('');
  $('#sfx').innerHTML = Object.keys(manifest.sfx).map((id) => `<button data-sfx="${id}" class="${cls('sfx', id)}">${esc(SFX_LABELS[id] || id)}</button>`).join('');
  markBeds();
}
function boardClick(kind) {
  return (e) => {
    const id = e.target.dataset[kind === 'bed' ? 'bed' : 'sfx'];
    if (!id) return;
    if ($('#assign').checked) {
      if (audio.hasCustom(kind, id) && confirm(`Eigenen Klang für „${label(kind, id)}“ entfernen?`)) return resetCustom(kind, id);
      assignTarget = { kind, id };
      return $('#filePick').click();
    }
    playSound(kind, id, 'button');
  };
}
$('#beds').onclick = boardClick('bed');
$('#sfx').onclick = boardClick('sfx');

// ---------- Stichworte ----------
function loadTriggers() {
  try {
    const saved = JSON.parse(localStorage.getItem('tg_triggers') || 'null');
    triggers = saved ? sanitizeTriggers(saved, { beds: Object.keys(manifest.beds), sfx: Object.keys(manifest.sfx) }) : DEFAULT_TRIGGERS;
  } catch { triggers = DEFAULT_TRIGGERS; }
}
function saveTriggers() { localStorage.setItem('tg_triggers', JSON.stringify(triggers)); drawTriggers(); }
function soundOptions(selected = '') {
  const beds = Object.keys(manifest.beds).map((id) => `<option value="bed:${id}" ${selected === `bed:${id}` ? 'selected' : ''}>Teppich: ${esc(label('bed', id))}</option>`);
  const sfx = Object.keys(manifest.sfx).map((id) => `<option value="sfx:${id}" ${selected === `sfx:${id}` ? 'selected' : ''}>${esc(label('sfx', id))}</option>`);
  return [...sfx, ...beds].join('');
}
function drawTriggers() {
  $('#triggers').innerHTML = triggers.map((t, i) => `<div class="trigger">
    <span class="snd pill ${t.bed ? 'gold' : ''}">${esc(label(t.bed ? 'bed' : 'sfx', t.bed || t.sfx))}</span>
    <input class="grow" data-i="${i}" value="${esc(t.words.join(', '))}">
    <button data-del="${i}" title="Löschen">×</button></div>`).join('');
}
$('#triggers').onchange = (e) => {
  const i = e.target.dataset.i;
  if (i === undefined) return;
  const words = e.target.value.split(',').map((w) => w.trim()).filter(Boolean);
  if (words.length) triggers[i].words = words; else triggers.splice(i, 1);
  saveTriggers();
};
$('#triggers').onclick = (e) => { const i = e.target.dataset.del; if (i !== undefined) { triggers.splice(Number(i), 1); saveTriggers(); } };
$('#btnAddTrigger').onclick = () => {
  const [kind, id] = $('#newSound').value.split(':');
  const words = $('#newWords').value.split(',').map((w) => w.trim()).filter(Boolean);
  if (!words.length) return;
  triggers.unshift(kind === 'bed' ? { bed: id, words } : { sfx: id, words });
  $('#newWords').value = '';
  saveTriggers();
};
$('#btnResetTriggers').onclick = () => { if (confirm('Alle eigenen Stichworte verwerfen?')) { localStorage.removeItem('tg_triggers'); triggers = DEFAULT_TRIGGERS; drawTriggers(); } };

// ---------- Zuhören ----------
function onSpeech(text, final) {
  const hits = matchCues(text, triggers, { last: lastFired });
  const auto = $('#auto').checked;
  for (const h of hits) {
    heard.unshift({ t: new Date(), word: h.word, kind: h.kind, id: h.id, played: auto });
    if (auto) playSound(h.kind, h.id, 'voice', h.word);
  }
  if (hits.length) drawHeard();
  onHeard(text, final, hits);
}
window.tgHear = (text) => onSpeech(text, true); // zum Ausprobieren ohne Mikro (Konsole) und für Tests
const mic = new TableMic({
  onFinal: (t) => { $('#interim').textContent = ''; if (t) onSpeech(t, true); },
  onInterim: (t) => { $('#interim').textContent = t; if (t) onSpeech(t, false); },
  onState: (s) => { $('#micState').textContent = s; $('#btnMic').textContent = `Zuhören: ${mic.wanted ? 'an' : 'aus'}`; },
});
$('#btnMic').onclick = async () => {
  if (!mic.supported) return toast('Spracherkennung braucht Chrome oder Edge. Die Tasten gehen immer.', 'error');
  await audio.init(); $('#unlock').classList.add('hidden');
  mic.wanted ? mic.stop() : mic.start();
};
function drawHeard() {
  heard.splice(12);
  $('#heard').innerHTML = heard.map((h, i) => `<div class="h"><small class="muted">${h.t.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</small>
    <span class="grow">»${esc(h.word)}« → ${esc(label(h.kind, h.id))}</span>
    <button data-play="${i}" title="${h.played ? 'Nochmal' : 'Abspielen'}">${h.played ? '↻' : '▶'}</button></div>`).join('') || '<p class="muted small">Noch nichts.</p>';
}
$('#heard').onclick = (e) => { const i = e.target.dataset.play; if (i === undefined) return; const h = heard[i]; h.played = true; playSound(h.kind, h.id, 'button'); drawHeard(); };

// ---------- Start ----------
const ready = fetch(manifestUrl).then((r) => r.json()).then((m) => {
  manifest = m;
  loadTriggers();
  drawBoard();
  drawTriggers();
  $('#newSound').innerHTML = soundOptions();
  loadCustomSounds();
  return m;
});

return { ready, playSound, playCue, label };
}
