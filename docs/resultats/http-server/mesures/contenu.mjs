// Empreinte du contenu d'une réponse http-server, pour comparer avant et après correction.
//
//   node contenu.mjs <racine d'un arbre http-server> <dossier servi> <méthode> <chemin> [<en-tête: valeur>]
//
// Sert le dossier avec `createServer({ root })` de l'arbre (comme tools/bench/mesure.mjs), envoie une
// requête et écrit le statut, les en-têtes de contenu et l'empreinte SHA-256 du corps.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';

process.noDeprecation = true;
const [racine, donnees, methode, chemin, entete] = process.argv.slice(2);
const require = createRequire(path.join(path.resolve(racine), 'package.json'));
const httpServer = require(path.join(path.resolve(racine), 'lib', 'http-server'));
const empreinte = (donnees) => createHash('sha256').update(donnees).digest('hex').slice(0, 16);

const serveur = httpServer.createServer({ root: path.resolve(donnees) }).server;
await new Promise((resolve) => serveur.listen(0, '127.0.0.1', resolve));
const headers = {};
if (entete) {
  const i = entete.indexOf(':');
  headers[entete.slice(0, i).trim()] = entete.slice(i + 1).trim();
}
const reponse = await fetch(`http://127.0.0.1:${serveur.address().port}${chemin}`, { method: methode, headers });
const corps = Buffer.from(await reponse.arrayBuffer());
const h = (nom) => reponse.headers.get(nom);
console.log(`${reponse.status} type=${h('content-type')} longueur=${h('content-length')} plage=${h('content-range')} corps=${corps.length}:${empreinte(corps)}`);
serveur.close();
