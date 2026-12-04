// Sonora: eigenständige Web-App, nur Klang. Kein Server, kein Konto, keine KI.
// Teilt den Klang-Kern mit der Spielleiter-Version (GMSB) im Spiel.
import { AudioEngine } from './audio.js';
import { mountSoundboard } from './soundcore.js';

const audio = new AudioEngine({ base: 'audio/' });
mountSoundboard({ audio, manifestUrl: 'audio/manifest.json' });
