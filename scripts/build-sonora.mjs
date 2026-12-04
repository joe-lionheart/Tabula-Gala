// Baut Sonora als statische Website nach dist/sonora (für Cloudflare Pages, GitHub Pages o. Ä.).
// Aufruf: node scripts/build-sonora.mjs
import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist', 'sonora');
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'js'), { recursive: true });
mkdirSync(join(out, 'css'), { recursive: true });

for (const f of ['audio.js', 'cues.js', 'voice.js', 'soundcore.js', 'net.js']) cpSync(join(root, 'public', 'js', f), join(out, 'js', f));
cpSync(join(root, 'sonora', 'sonora.js'), join(out, 'js', 'sonora.js'));
cpSync(join(root, 'sonora', 'index.html'), join(out, 'index.html'));
cpSync(join(root, 'public', 'css', 'app.css'), join(out, 'css', 'app.css'));
cpSync(join(root, 'public', 'audio'), join(out, 'audio'), { recursive: true });

// Klangliste, die der Spiel-Server sonst live liefert
const files = readdirSync(join(out, 'audio'), { recursive: true })
  .map((f) => String(f).replaceAll('\\', '/'))
  .filter((f) => /\.(ogg|mp3|wav|m4a|webm)$/i.test(f));
writeFileSync(join(out, 'audio', 'files.json'), JSON.stringify({ files }));
writeFileSync(join(out, '404.html'), '<!doctype html><meta charset="utf-8"><title>Nicht gefunden</title><p>Nicht gefunden. <a href="/">Zu Sonora</a></p>');
console.log(`Sonora gebaut: ${out} (${files.length} Klangdateien)`);
