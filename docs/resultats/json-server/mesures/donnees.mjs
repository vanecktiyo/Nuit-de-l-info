// Génère les bases de mesure json-server (déterministes) pour tools/bench/mesure.mjs.
//
//   node docs/resultats/json-server/mesures/donnees.mjs <dossier de sortie>
//
// Écrit db-<taille>.json : <n> articles, 10 commentaires par article en moyenne (clé étrangère
// postId tirée au hasard), 50 auteurs. Tailles : petit (100 articles), moyen (1 000), grand (3 000).
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const sortie = path.resolve(process.argv[2] ?? 'cibles/mesures/json-server');
mkdirSync(sortie, { recursive: true });

// Générateur pseudo-aléatoire déterministe (mulberry32).
function alea(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

for (const [taille, articles] of [['petit', 100], ['moyen', 1000], ['grand', 3000]]) {
  const r = alea(articles);
  const db = {
    posts: Array.from({ length: articles }, (_, i) => ({ id: i + 1, title: `article ${i + 1}`, userId: 1 + Math.floor(r() * 50) })),
    comments: Array.from({ length: articles * 10 }, (_, i) => ({ id: i + 1, postId: 1 + Math.floor(r() * articles), body: `commentaire ${i + 1}` })),
    users: Array.from({ length: 50 }, (_, i) => ({ id: i + 1, name: `auteur ${i + 1}` })),
  };
  const fichier = path.join(sortie, `db-${taille}.json`);
  writeFileSync(fichier, JSON.stringify(db));
  console.log(`${fichier} : ${db.posts.length} articles, ${db.comments.length} commentaires`);
}
