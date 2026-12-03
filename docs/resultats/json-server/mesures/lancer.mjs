// Mesure avant/après des corrections json-server avec le harnais de Codex (tools/bench/mesure.mjs).
//
//   node docs/resultats/json-server/mesures/lancer.mjs [--repetitions 3]
//
// Prérequis : copies `cibles/json-server-avant` (commit épinglé) et `cibles/json-server-apres-<patch>`
// (arbres gardés par tools/verifier-correction.mjs), données générées par donnees.mjs dans
// `cibles/mesures/json-server`. Chaque mesure est répétée ; on garde la médiane. Écrit
// resultats.json (toutes les mesures) et resultats.md (tableau) à côté de ce script.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const ici = path.dirname(fileURLToPath(import.meta.url));
const { values: opts } = parseArgs({ options: { repetitions: { type: 'string', default: '3' } } });
const repetitions = Number(opts.repetitions);

const donnees = (taille) => `cibles/mesures/json-server/db-${taille}.json`;
const scenarios = [];
for (const [taille, requetes, chauffe] of [['petit', 30, 3], ['moyen', 10, 2], ['grand', 3, 1]]) {
  scenarios.push({ correction: 'embed-index', chemin: '/posts?_embed=comments', taille, requetes, chauffe });
  scenarios.push({ correction: 'expand-index', chemin: '/comments?_expand=post', taille, requetes, chauffe });
  scenarios.push({ correction: 'suppression-cascade', chemin: '/posts/1', methode: 'DELETE', taille, requetes: 1, chauffe: 0 });
}

const mediane = (valeurs) => {
  const triees = [...valeurs].sort((a, b) => a - b);
  const milieu = Math.floor(triees.length / 2);
  return triees.length % 2 ? triees[milieu] : (triees[milieu - 1] + triees[milieu]) / 2;
};
const mo = (octets) => Math.round(octets / 1024 / 1024);

const resultats = [];
for (const s of scenarios) {
  const mesures = [];
  for (let i = 0; i < (s.methode === 'DELETE' ? repetitions + 2 : repetitions); i++) {
    const sortie = execFileSync(process.execPath, [
      'tools/bench/mesure.mjs', '--projet', 'json-server',
      '--avant', 'cibles/json-server-avant', '--apres', `cibles/json-server-apres-${s.correction}`,
      '--donnees', donnees(s.taille), '--chemin', s.chemin, '--methode', s.methode ?? 'GET',
      '--requetes', String(s.requetes), '--chauffe', String(s.chauffe),
    ], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    mesures.push(JSON.parse(sortie));
  }
  const synthese = (cote) => ({
    ms_par_requete: mediane(mesures.map((m) => m[cote].dureeMs / m[cote].requetesHttp)),
    pic_rss_mo: mo(mediane(mesures.map((m) => m[cote].picRssDepuisDemarrageOctets))),
    octets: mesures[0][cote].octetsDeReponse,
  });
  const resultat = { ...s, mesures: mesures.length, avant: synthese('avant'), apres: synthese('apres') };
  resultat.facteur = resultat.avant.ms_par_requete / resultat.apres.ms_par_requete;
  resultats.push({ ...resultat, brut: mesures.map((m) => ({ avant: m.avant, apres: m.apres })) });
  console.log(`${s.correction} ${s.taille} : ${resultat.avant.ms_par_requete.toFixed(1)} ms -> ${resultat.apres.ms_par_requete.toFixed(1)} ms par requête (x${resultat.facteur.toFixed(1)})`);
}

const relatif = (p) => path.relative(process.cwd(), p).split(path.sep).join('/');
writeFileSync(path.join(ici, 'resultats.json'), `${JSON.stringify({ date: new Date().toISOString(), node: process.version, repetitions, resultats }, (cle, valeur) => (cle === 'dossier' ? relatif(valeur) : valeur), 2)}\n`);
const lignes = resultats.map((r) => `| ${r.correction} | ${r.methode ?? 'GET'} ${r.chemin} | ${r.taille} | ${r.mesures} × ${r.requetes} | ${r.avant.ms_par_requete.toFixed(1)} | ${r.apres.ms_par_requete.toFixed(1)} | ×${r.facteur.toFixed(1)} | ${r.avant.pic_rss_mo} → ${r.apres.pic_rss_mo} | ${r.avant.octets === r.apres.octets ? 'identiques' : `${r.avant.octets} / ${r.apres.octets}`} |`);
writeFileSync(path.join(ici, 'resultats.md'), [
  '| Correction | Requête | Base | Mesures × requêtes | Avant (ms/requête) | Après (ms/requête) | Facteur | Pic RSS (Mo) | Octets de réponse |',
  '|---|---|---|---|---|---|---|---|---|',
  ...lignes, '',
].join('\n'));
