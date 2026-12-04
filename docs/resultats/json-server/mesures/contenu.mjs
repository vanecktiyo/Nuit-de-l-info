// Empreinte du contenu d'une réponse json-server, pour comparer avant et après correction.
//
//   node contenu.mjs <racine d'un arbre json-server> <base.json> <méthode> <chemin>
//
// Sert la base (adaptateur mémoire, comme tools/bench/mesure.mjs) avec le routeur de l'arbre, envoie
// une requête et écrit le statut, l'empreinte SHA-256 du corps et celle de la base après la requête.
// Un processus par arbre : les arbres partagent node_modules (et donc lodash, que json-server étend).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const [racine, base, methode, chemin] = process.argv.slice(2);
const require = createRequire(path.join(path.resolve(racine), 'package.json'));
const jsonServer = require(path.join(path.resolve(racine), 'src', 'server'));
const empreinte = (texte) => createHash('sha256').update(texte).digest('hex').slice(0, 16);

const app = jsonServer.create();
const router = jsonServer.router(JSON.parse(readFileSync(base, 'utf8')));
app.use(router);
const serveur = await new Promise((resolve) => {
  const s = app.listen(0, '127.0.0.1', () => resolve(s));
});
const reponse = await fetch(`http://127.0.0.1:${serveur.address().port}${chemin}`, { method: methode });
const corps = await reponse.text();
console.log(`${reponse.status} corps=${corps.length}:${empreinte(corps)} base=${empreinte(JSON.stringify(router.db.getState()))}`);
serveur.close();
