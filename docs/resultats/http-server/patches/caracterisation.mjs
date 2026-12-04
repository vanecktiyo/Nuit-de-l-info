// Test de caractérisation des corrections http-server : encodage des fichiers texte et tri des dossiers.
//
//   node caracterisation.mjs <racine d'un arbre http-server>
//
// Crée un dossier temporaire au contenu et aux dates fixes, le sert avec `<racine>/lib/http-server`
// et écrit une sortie déterministe : statut, type, longueur et empreinte du corps de chaque réponse,
// ordre des entrées des pages de dossier. L'etag (qui contient l'inode) et le port ne sont pas écrits.
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Worker } from 'node:worker_threads';

// L'avertissement de dépréciation de `url.parse()` contient le numéro du processus : on le coupe.
process.noDeprecation = true;

const racine = path.resolve(process.argv[2] ?? '.');
const require = createRequire(path.join(racine, 'package.json'));
const httpServer = require(path.join(racine, 'lib', 'http-server'));

const empreinte = (donnees) => createHash('sha256').update(donnees).digest('hex').slice(0, 16);

// Contenu fixe.
const dossier = mkdtempSync(path.join(tmpdir(), 'greenskill-car-http-'));
const latin1 = (texte) => Buffer.from(texte, 'latin1');
const remplissage = (n) => `<!--${'x'.repeat(Math.max(0, n - 7))}-->`;
const fichiers = {
  'meta-debut.html': latin1('<html><head><meta charset="windows-1252"></head><body>caf\xe9</body></html>'),
  'meta-limite.html': latin1(`<html>${remplissage(1000)}<meta charset="iso-8859-2"><body>\xe9</body></html>`),
  'meta-limite-2.html': latin1(`<html>${remplissage(1013)}<meta http-equiv="Content-Type" content="text/html; charset=koi8-r"></html>`),
  'meta-loin.html': latin1(`<html>${remplissage(3000)}<meta charset="windows-1251"></html>`),
  'sans-meta.html': Buffer.from('<html><body>é è à</body></html>', 'utf8'),
  'bom-utf8.txt': Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('texte é', 'utf8')]),
  'bom-utf16le.txt': Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('texte é', 'utf16le')]),
  'bom-utf16be.txt': Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from('texte é', 'utf16le').swap16()]),
  'vide.txt': Buffer.alloc(0),
  'style.css': Buffer.from('body { color: #333; }\n'),
  'script.js': Buffer.from('console.log("é");\n'),
  'grand.json': Buffer.from(JSON.stringify(Array.from({ length: 40000 }, (_, i) => ({ i, nom: `élément ${i}` })))),
  'image.png': Buffer.from(Array.from({ length: 5000 }, (_, i) => (i * 37) % 256)),
};
// Variantes de plus de 1 Mio : au-delà de ce seuil, prefixe-encodage détecte l'encodage sur un préfixe.
const plusDe1Mio = Buffer.from(`<!--${'y'.repeat(1100 * 1024)}-->`);
for (const nom of ['meta-debut.html', 'meta-limite.html', 'meta-limite-2.html', 'meta-loin.html', 'sans-meta.html', 'bom-utf8.txt', 'bom-utf16le.txt', 'bom-utf16be.txt']) {
  fichiers[`grand-${nom}`] = Buffer.concat([fichiers[nom], plusDe1Mio]);
}
for (const [nom, contenu] of Object.entries(fichiers)) writeFileSync(path.join(dossier, nom), contenu);
mkdirSync(path.join(dossier, 'noms'));
for (const nom of ['b.txt', 'A.txt', 'é.txt', 'e.txt', 'Z.txt', '10.txt', '9.txt', '_x.txt', 'ä.txt', 'a.txt', 'B.TXT2', 'z']) {
  writeFileSync(path.join(dossier, 'noms', nom), nom);
}
for (const nom of ['Dossier', 'dossier2', 'Élan', 'elan', '_lib']) mkdirSync(path.join(dossier, 'noms', nom));
// Dates fixes (en-tête last-modified et colonne de date des pages de dossier).
const date = new Date('2026-01-15T10:20:30Z');
function dater(chemin) {
  for (const entree of readdirSync(chemin)) {
    const complet = path.join(chemin, entree);
    if (statSync(complet).isDirectory()) dater(complet);
    utimesSync(complet, date, date);
  }
}
dater(dossier);
utimesSync(dossier, date, date);

const serveur = httpServer.createServer({ root: dossier, cache: 3600 });
await new Promise((resolve) => serveur.listen(0, '127.0.0.1', resolve));
const hote = `127.0.0.1:${serveur.server.address().port}`;

async function requete(chemin, { methode = 'GET', entetes = {}, dossierListe = false } = {}) {
  const reponse = await fetch(`http://${hote}${chemin}`, { method: methode, headers: entetes });
  const corps = Buffer.from(await reponse.arrayBuffer());
  const h = (nom) => reponse.headers.get(nom);
  let ligne = `${methode} ${chemin}${Object.keys(entetes).length ? ` [${Object.keys(entetes).join(', ')}]` : ''} -> ${reponse.status}`;
  ligne += ` type=${h('content-type')} longueur=${h('content-length')}`;
  if (h('content-range')) ligne += ` plage=${h('content-range')}`;
  if (h('last-modified')) ligne += ` modifié=${h('last-modified')}`;
  if (dossierListe) {
    const html = corps.toString('utf8').replaceAll(hote, '<hôte>');
    const liens = [...html.matchAll(/<a href="([^"]*)">/g)].map((m) => m[1]);
    ligne += ` entrées=${liens.join(' ')} sha256=${empreinte(html)}`;
  } else {
    ligne += ` corps=${corps.length} o sha256=${empreinte(corps)}`;
  }
  console.log(ligne);
  return reponse;
}

for (const nom of Object.keys(fichiers)) await requete(`/${encodeURIComponent(nom)}`);
await requete('/meta-debut.html', { methode: 'HEAD' });
await requete('/grand.json', { methode: 'HEAD' });
await requete('/grand.json', { entetes: { range: 'bytes=100-199' } });
await requete('/meta-limite.html', { entetes: { range: 'bytes=1000-' } });
await requete('/grand-meta-limite.html', { methode: 'HEAD' });
await requete('/grand-meta-limite.html', { entetes: { range: 'bytes=1000-1100' } });
await requete('/grand.json', { entetes: { range: 'bytes=5000000-5000001' } });
const premiere = await fetch(`http://${hote}/meta-debut.html`);
await premiere.arrayBuffer();
await requete('/meta-debut.html', { entetes: { 'if-none-match': premiere.headers.get('etag') } });
await requete('/grand.json', { entetes: { 'if-modified-since': premiere.headers.get('last-modified') } });
await requete('/absent.txt');
await requete('/noms/', { dossierListe: true });
await requete('/', { dossierListe: true });

serveur.close();
rmSync(dossier, { recursive: true, force: true });

// Fuseau changé par le thread principal pendant qu'un Worker formate des dates (revue adverse de
// Codex) : le Worker a sa propre copie de process.env, mais le fuseau d'un formateur Intl neuf suit
// celui du processus. Chaque demande est traitée dans une tâche distincte du Worker.
const moduleDate = path.join(racine, 'lib', 'core', 'show-dir', 'last-modified-to-string.js');
const travailleur = new Worker(`
  const { parentPort, workerData } = require('node:worker_threads');
  const enChaine = require(workerData);
  const stat = { mtime: new Date('2025-02-01T01:00:00Z') };
  parentPort.on('message', () => parentPort.postMessage(enChaine(stat)));
`, { eval: true, workerData: moduleDate });
const demander = () => new Promise((resolve) => {
  travailleur.once('message', resolve);
  travailleur.postMessage('date');
});
const fuseauInitial = process.env.TZ;
console.log(`worker, fuseau initial : ${await demander()}`);
process.env.TZ = 'America/Los_Angeles';
console.log(`worker, après changement de fuseau du thread principal : ${await demander()}`);
if (fuseauInitial === undefined) delete process.env.TZ;
else process.env.TZ = fuseauInitial;
console.log(`worker, fuseau rétabli : ${await demander()}`);
await travailleur.terminate();
