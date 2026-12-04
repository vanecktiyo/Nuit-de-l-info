// Test de caractérisation des corrections json-server : `_embed`, `_expand` et suppression en cascade.
//
//   node caracterisation.mjs <racine d'un arbre json-server>
//
// Sert des bases en mémoire avec le routeur de `<racine>/src/server`, envoie des requêtes fixes et
// écrit une sortie déterministe : statut et corps de chaque réponse (empreinte SHA-256 pour les grosses
// réponses), puis l'état de la base. Même sortie avant et après correction = comportement inchangé
// sur ces cas. Les réponses 500 ne sont écrites que par leur statut (la pile d'appels contient des
// chemins qui diffèrent d'un arbre à l'autre).
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';

process.env.NODE_ENV = 'test'; // express n'écrit pas les erreurs 500 sur la sortie d'erreur
// Le routeur json-server écrit la pile d'appels des erreurs : on n'en garde que la première ligne
// (type et message), sans les chemins de fichiers propres à chaque arbre.
console.error = (...args) => console.log(`[erreur] ${String(args[0]).split('\n')[0]}`);

const racine = path.resolve(process.argv[2] ?? '.');
const require = createRequire(path.join(racine, 'package.json'));
const jsonServer = require(path.join(racine, 'src', 'server'));

function empreinte(texte) {
  return createHash('sha256').update(texte).digest('hex').slice(0, 16);
}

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

async function scenario(titre, donnees, requetes, { options, idProperty } = {}) {
  const app = jsonServer.create();
  const router = jsonServer.router(donnees, options);
  if (idProperty) router.db._.id = idProperty;
  app.use(router);
  const serveur = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${serveur.address().port}`;
  console.log(`## ${titre}`);
  for (const [methode, url] of requetes) {
    const reponse = await fetch(base + url, { method: methode });
    const corps = await reponse.text();
    let ligne = `${methode} ${url} -> ${reponse.status}`;
    if (reponse.status < 500) {
      const total = reponse.headers.get('x-total-count');
      if (total) ligne += ` total=${total}`;
      const compact = corps.replace(/\s+/g, ' ');
      ligne += compact.length > 600 ? ` ${compact.length} car. sha256=${empreinte(compact)}` : ` ${compact}`;
    }
    console.log(ligne);
  }
  let etat;
  try {
    etat = JSON.stringify(router.db.getState());
  } catch (erreur) {
    etat = `illisible (${erreur.message})`;
  }
  console.log(`base finale : ${etat.length > 600 ? `${etat.length} car. sha256=${empreinte(etat)}` : etat}`);
  await new Promise((resolve) => serveur.close(resolve));
}

// Petite base avec les cas limites : ids en double, ids chaîne, clés étrangères chaîne, absentes ou orphelines.
const limites = () => ({
  posts: [
    { id: 1, title: 'a', userId: 1 },
    { id: 2, title: 'b', userId: 2 },
    { id: '3', title: 'c', userId: '1' },
    { id: 4, title: 'd' },
    { id: 2, title: 'doublon', userId: 2 },
    { title: 'sans id', userId: 9 },
  ],
  comments: [
    { id: 1, postId: 1, body: 'x' },
    { id: 2, postId: '1', body: 'chaîne' },
    { id: 3, postId: 2, body: 'y' },
    { id: 4, postId: 3, body: 'z' },
    { id: 5, body: 'sans postId' },
    { id: 6, postId: 99, body: 'orphelin' },
    { id: 7, postId: 2, body: 'y2' },
    { id: 8, postId: null, body: 'nul' },
  ],
  users: [{ id: 1, name: 'u1' }, { id: 2, name: 'u2' }, { id: 2, name: 'u2 bis' }],
  likes: [{ id: 1, postId: 1 }, { id: 2, postId: 4 }],
  profile: { name: 'typicode' },
});

const lecturesLimites = [
  ['GET', '/posts?_embed=comments'],
  ['GET', '/posts?_embed=comments&_embed=likes'],
  ['GET', '/posts?_embed=nope'],
  ['GET', '/posts?_embed=profile'],
  ['GET', '/posts?_embed=comments&_page=2&_limit=2'],
  ['GET', '/posts?_embed=comments&_sort=title&_order=desc'],
  ['GET', '/posts?_embed=comments&_start=1&_end=3'],
  ['GET', '/posts?_embed=comments&title=a'],
  ['GET', '/posts/1?_embed=comments'],
  ['GET', '/posts/3?_embed=comments&_embed=likes'],
  ['GET', '/comments?_expand=post&id=1&id=2&id=3&id=4&id=6&id=7'],
  ['GET', '/comments?_expand=post'],
  ['GET', '/comments?_expand=post&_expand=nope&id=1&id=3'],
  ['GET', '/comments/4?_expand=post'],
  ['GET', '/posts?_expand=user&id=1&id=2&id=3'],
  ['GET', '/posts?_expand=user'],
  ['GET', '/posts?_embed=comments&_expand=user&id=1&id=2'],
];

// Grande base pseudo-aléatoire : 400 articles, 4 000 commentaires, 50 auteurs, 300 mentions.
function grande() {
  const r = alea(20261204);
  const posts = Array.from({ length: 400 }, (_, i) => ({
    id: i % 37 === 0 ? String(i + 1) : i + 1,
    title: `article ${i + 1}`,
    userId: 1 + Math.floor(r() * 55),
  }));
  const comments = Array.from({ length: 4000 }, (_, i) => ({
    id: i + 1,
    postId: r() < 0.05 ? String(1 + Math.floor(r() * 420)) : 1 + Math.floor(r() * 420),
    body: `commentaire ${i + 1}`,
  }));
  const users = Array.from({ length: 50 }, (_, i) => ({ id: i + 1, name: `auteur ${i + 1}` }));
  const likes = Array.from({ length: 300 }, (_, i) => ({ id: i + 1, postId: 1 + Math.floor(r() * 400) }));
  return { posts, comments, users, likes };
}

await scenario('cas limites : lectures', limites(), lecturesLimites);
await scenario('cas limites : suppressions en cascade', limites(), [
  ['DELETE', '/posts/1'],
  ['GET', '/db'],
  ['DELETE', '/users/2'],
  ['GET', '/db'],
]);
await scenario('cas limites : suppression sans orphelin bloquant', {
  posts: [{ id: 1 }, { id: '2' }, { id: 3 }],
  comments: [{ id: 1, postId: 1 }, { id: 2, postId: '2' }, { id: 3, postId: 2 }, { id: 4, postId: 3 }],
  likes: [{ id: 1, commentId: 4 }, { id: 2, commentId: 1 }],
}, [
  ['DELETE', '/posts/1'],
  ['GET', '/db'],
  ['DELETE', '/comments/4'],
  ['GET', '/db'],
]);
await scenario('id nul dans la table référencée', {
  users: [{ id: null, name: 'nul' }, { id: 1, name: 'u1' }],
  posts: [{ id: 1, userId: 1 }, { id: 2, userId: 2 }],
  comments: [{ id: 1, postId: 1 }],
}, [
  ['GET', '/posts?_expand=user'],
  ['DELETE', '/comments/1'],
  ['GET', '/db'],
]);
await scenario('suffixe de clé étrangère personnalisé', {
  posts: [{ id: 1, title: 'a' }, { id: 2, title: 'b' }],
  comments: [{ id: 1, post_id: 1 }, { id: 2, post_id: 2 }, { id: 3, post_id: '1' }],
}, [
  ['GET', '/posts?_embed=comments'],
  ['GET', '/comments?_expand=post'],
  ['DELETE', '/posts/1'],
  ['GET', '/db'],
], { options: { foreignKeySuffix: '_id' } });
await scenario('propriété d\'identifiant personnalisée', {
  posts: [{ uid: 'p1', title: 'a' }, { uid: 'p2', title: 'b' }],
  comments: [{ uid: 'c1', postId: 'p1' }, { uid: 'c2', postId: 'p2' }, { uid: 'c3', postId: 'p9' }],
}, [
  ['GET', '/comments?_expand=post'],
  ['GET', '/posts?_embed=comments'],
  ['DELETE', '/posts/p1'],
  ['GET', '/db'],
], { idProperty: 'uid' });
// Accesseurs : l'API en mémoire accepte un objet JavaScript, dont les propriétés peuvent être des
// accesseurs (revue adverse de Codex). Les index ne doivent ni lire ces accesseurs plus souvent, ni
// dans un autre ordre, ni lire ceux que le code d'origine ne lisait pas.
const accesseur = (lire, enumerable = true) => ({ get: lire, enumerable, configurable: true });
function avecAccesseur(objet, cle, descripteur) {
  return Object.defineProperty(objet, cle, descripteur);
}
function baseAccesseurVariable() {
  let lectures = 0;
  return {
    posts: [1, 2, 3, 4, 5].map((id) => ({ id, title: `p${id}` })),
    comments: [
      avecAccesseur({ id: 1, body: 'clé variable' }, 'postId', accesseur(() => 1 + (lectures++ % 5))),
      { id: 2, postId: 3, body: 'fixe' },
    ],
  };
}
await scenario('accesseur de clé étrangère qui change à chaque lecture (_embed)', baseAccesseurVariable(), [
  ['GET', '/posts?_embed=comments'],
]);
const interdit = () => { throw new Error('lecture interdite'); };
await scenario('accesseur d\'id qui lève, après le document cherché (_expand)', {
  posts: [{ id: 1, title: 'p1' }, ...[2, 3, 4, 5].map((n) => avecAccesseur({ title: `p${n}` }, 'id', accesseur(interdit)))],
  comments: [1, 2, 3, 4, 5].map((id) => ({ id, postId: 1 })),
}, [
  ['GET', '/comments?_expand=post'],
]);
await scenario('accesseur d\'id non énumérable qui lève, dans la table référencée (suppression)', {
  posts: [{ id: 1 }, { id: 2 }],
  users: [{ id: 1, name: 'u1' }, avecAccesseur({ name: 'u2' }, 'id', accesseur(interdit, false))],
  comments: [{ id: 1, postId: 1 }, { id: 2, postId: 2, userId: 1 }],
}, [
  ['DELETE', '/posts/1'],
  ['GET', '/comments'],
]);

await scenario('grande base pseudo-aléatoire', grande(), [
  ['GET', '/posts?_embed=comments'],
  ['GET', '/posts?_embed=comments&_embed=likes&_expand=user'],
  ['GET', '/comments?_expand=post'],
  ['GET', '/posts?_embed=comments&_page=3&_limit=25'],
  ['DELETE', '/posts/7'],
  ['DELETE', '/posts/123'],
  ['DELETE', '/users/12'],
  ['GET', '/db'],
]);
