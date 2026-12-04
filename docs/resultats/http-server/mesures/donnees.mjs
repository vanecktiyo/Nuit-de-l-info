// Génère le dossier servi pour les mesures http-server (déterministe) pour tools/bench/mesure.mjs.
//
//   node docs/resultats/http-server/mesures/donnees.mjs <dossier de sortie>
//
// Écrit grand.txt (50 Mo de texte), petit.html (2 Ko), grand.bin (10 Mo binaires, pour les
// téléchargements interrompus : un fichier non texte passe par le flux de lecture) et noms/
// (5 000 fichiers aux noms variés : casse, accents, chiffres) pour l'affichage de dossier.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const sortie = path.resolve(process.argv[2] ?? 'cibles/mesures/http-server');
mkdirSync(path.join(sortie, 'noms'), { recursive: true });

const ligne = 'Le musée des réussites de l\'Humanité : 2006-2046, une ligne de journal de test.\n';
const grand = Buffer.from(ligne.repeat(Math.ceil((50 * 1024 * 1024) / Buffer.byteLength(ligne))));
writeFileSync(path.join(sortie, 'grand.txt'), grand.subarray(0, 50 * 1024 * 1024));
writeFileSync(path.join(sortie, 'petit.html'), `<html><head><meta charset="utf-8"></head><body>${'<p>é</p>'.repeat(200)}</body></html>`);
writeFileSync(path.join(sortie, 'grand.bin'), Buffer.from(Array.from({ length: 10 * 1024 * 1024 }, (_, i) => (i * 31) % 256)));

const prefixes = ['a', 'B', 'é', 'E', 'z', 'Z', 'ä', '_', '1', '10', 'Œuvre', 'oeuvre'];
for (let i = 0; i < 5000; i++) {
  writeFileSync(path.join(sortie, 'noms', `${prefixes[i % prefixes.length]}-${(i * 7919) % 5000}.txt`), String(i));
}
console.log(`${sortie} : grand.txt (50 Mo), petit.html, grand.bin (10 Mo), noms/ (5 000 fichiers)`);
