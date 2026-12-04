// GMSB (Gamemaster Soundboard): Ein Mensch leitet. Die App liefert Klang (Taste oder Stichwort) und auf Wunsch die Mechanik.
import { connect, $, esc, toast } from './net.js';
import { AudioEngine } from './audio.js';
import { mountSoundboard } from './soundcore.js';

const code = location.pathname.split('/').pop().toUpperCase();
const token = localStorage.getItem(`tg_host_${code}`);
if (!token) { document.body.innerHTML = '<main class="wrap"><h1>Kein Zugang</h1><p>Diese Runde wurde auf einem anderen Gerät eröffnet. <a href="/">Neue Runde</a></p></main>'; throw new Error('kein Host'); }

const audio = new AudioEngine();
let state = null;
let lastJson = '';
let lootDraft = [];

// ---------- Verbindung ----------
const net = connect({
  code, token,
  onStatus: (s, err) => { $('#net').textContent = s; $('#net').className = `pill ${s === 'online' ? 'on' : 'off'}`; if (err) toast(err, 'error'); },
  onState: (s) => { const j = JSON.stringify(s); if (j === lastJson) return; lastJson = j; state = s; render(); },
  onMessage: (m) => { if (m.type === 'cue') board.playCue(m.cue); },
});
// Klang-Kern: Soundboard, eigene Klänge, Klang auf Zuruf
const board = mountSoundboard({
  audio,
  onPlay: (kind, id, source, word) => net.send('gmCue', { kind, id, source, word }),
  onHeard: (text, final, hits) => { if (final && state?.recording?.on) net.send('gmSpeech', { text, cues: hits }); },
});

const act = async (action, payload) => {
  const r = await net.send(action, payload);
  if (!r.ok && r.error) toast(r.error, 'error');
  return r;
};

// ---------- Mitschnitt ----------
function drawRec() {
  const r = state.recording;
  $('#recPill').classList.toggle('hidden', !r.on);
  if (r.on) {
    $('#rec').innerHTML = `<p><span class="pill off">● läuft</span> seit ${new Date(r.since).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</p>
      <p class="muted small">Gespeichert wird, was die Erkennung von dir versteht, und welche Klänge laufen. Alle Handys zeigen den Hinweis.</p>
      <button class="danger" id="btnRecStop">Mitschnitt beenden</button>`;
    $('#btnRecStop').onclick = () => act('recording', { on: false });
  } else {
    $('#rec').innerHTML = `<p class="muted small">Aus. Nichts von dem, was am Tisch gesagt wird, wird gespeichert. Nur zum Verbessern des Spiels und nur, wenn alle zustimmen.</p>
      <label class="row small"><input type="checkbox" id="recConsent" style="width:auto"> Alle am Tisch wissen Bescheid und sind einverstanden.</label>
      <input id="recNote" placeholder="Notiz, z. B. Testtisch Shenanigans" maxlength="200" style="margin:.3rem 0">
      <button id="btnRecStart">Mitschnitt starten</button>`;
    $('#btnRecStart').onclick = () => {
      if (!$('#recConsent').checked) return toast('Erst alle fragen und das Häkchen setzen.', 'error');
      act('recording', { on: true, consent: true, note: $('#recNote').value });
    };
  }
}

// ---------- Handys & Mechanik ----------
fetch(`/api/sessions/${code}/qr`).then((r) => r.json()).then((q) => { $('#qr').innerHTML = q.svg; $('#url').textContent = q.url; });
$('#code').textContent = code;
$('#btnCreation').onclick = () => act('creation');
$('#btnStart').onclick = () => act('start');
$('#btnEnd').onclick = () => { if (confirm('Abend wirklich beenden?')) act('end'); };
$('#btnRest').onclick = () => act('rest');
$('#btnCheck').onclick = () => {
  const playerId = $('#ckWho').value;
  if (!playerId) return toast('Erst eine Figur wählen', 'error');
  act('check', { playerId, stat: $('#ckStat').value, dc: Number($('#ckDc').value) || 12, reason: $('#ckWhy').value.trim() || 'Probe' });
  $('#ckWhy').value = '';
};
$('#btnLootAdd').onclick = () => {
  const itemId = $('#lootItem').value;
  const qty = Math.max(1, Number($('#lootQty').value) || 1);
  if (!itemId || lootDraft.length >= 8) return;
  lootDraft.push({ itemId, qty });
  drawLootDraft();
};
function drawLootDraft() {
  const name = (id) => state?.catalog?.find((i) => i.id === id)?.name || id;
  $('#lootDraft').innerHTML = lootDraft.map((l, i) => `<span class="pill">${esc(name(l.itemId))}${l.qty > 1 ? ` ×${l.qty}` : ''} <a href="#" data-rm="${i}">×</a></span>`).join(' ');
}
$('#lootDraft').onclick = (e) => { const i = e.target.dataset.rm; if (i !== undefined) { e.preventDefault(); lootDraft.splice(Number(i), 1); drawLootDraft(); } };
$('#btnLoot').onclick = async () => {
  const items = lootDraft.length ? lootDraft : [{ itemId: $('#lootItem').value, qty: Number($('#lootQty').value) || 1 }];
  if ((await act('gmLoot', { items, label: $('#lootLabel').value.trim() })).ok) { lootDraft = []; drawLootDraft(); $('#lootLabel').value = ''; }
};
const lp = (sign) => () => {
  const playerId = $('#lpWho').value;
  if (!playerId) return toast('Erst eine Figur wählen', 'error');
  act('gmLp', { playerId, delta: sign * (Number($('#lpAmt').value) || 0) });
};
$('#btnHurt').onclick = lp(-1);
$('#btnHeal').onclick = lp(1);

function keepSelect(sel, html) { const v = sel.value; sel.innerHTML = html; if ([...sel.options].some((o) => o.value === v)) sel.value = v; }

function render() {
  const s = state;
  $('#clock').textContent = s.phase === 'playing' ? `${s.clock.elapsedMin} Min` : { lobby: 'Lobby', creation: 'Figuren', ended: 'Ende' }[s.phase] || s.phase;
  drawRec();
  const playing = s.phase === 'playing';
  $('#lobby').classList.toggle('hidden', s.phase === 'ended');
  $('#btnCreation').classList.toggle('hidden', s.phase !== 'lobby');
  $('#btnStart').classList.toggle('hidden', !['lobby', 'creation'].includes(s.phase));
  $('#btnEnd').classList.toggle('hidden', !playing);
  $('#mech').classList.toggle('hidden', !playing);

  $('#players').innerHTML = s.players.map((p) => {
    const c = s.characters.find((x) => x.playerId === p.id);
    const bar = c ? `<div class="lp"><i style="width:${(100 * c.lp) / c.lpMax}%"></i></div><small>${c.down ? 'AM BODEN' : `${c.lp}/${c.lpMax} LP`}</small>` : '<small class="muted">erstellt die Figur …</small>';
    return `<div style="margin:.4rem 0"><div class="row"><b>${esc(c?.name || p.name)}</b><small class="muted">${esc(p.name)}${c?.concept ? ` · ${esc(c.concept)}` : ''}</small><span class="pill ${p.connected ? 'on' : 'off'}">${p.connected ? 'da' : 'weg'}</span></div>${bar}</div>`;
  }).join('') || '<p class="muted small">Noch niemand mit Handy.</p>';

  const who = `<option value="">Figur …</option>${s.characters.map((c) => `<option value="${c.playerId}">${esc(c.name)}</option>`).join('')}`;
  keepSelect($('#ckWho'), who);
  keepSelect($('#lpWho'), who);
  keepSelect($('#ckStat'), s.stats.map((st) => `<option value="${st.key}">${esc(st.label)}</option>`).join(''));
  if (s.catalog && !$('#lootItem').options.length) $('#lootItem').innerHTML = s.catalog.map((i) => `<option value="${i.id}">${esc(i.name)}</option>`).join('');

  $('#checkCard').classList.toggle('hidden', !s.pendingCheck);
  if (s.pendingCheck) { const c = s.pendingCheck; $('#check').innerHTML = `${esc(c.characterName)} · ${esc(c.statLabel)} ${c.statValue} gegen ${c.dc}<br><small>${esc(c.reason)}</small>`; }
  $('#loot').innerHTML = s.loot.length ? `Liegt bereit: ${s.loot.map((l) => `${esc(l.name)}${l.qty > 1 ? ` ×${l.qty}` : ''}`).join(', ')}` : '';

  const feed = $('#feed');
  const atBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 40;
  feed.innerHTML = s.feed.map((f) => `<div class="line ${f.kind}"><b>${esc(f.who)}</b>${esc(f.text)}</div>`).join('') || '<p class="muted small">Hier erscheinen Würfe, Funde und was die Handys schreiben.</p>';
  if (atBottom) feed.scrollTop = feed.scrollHeight;
}
