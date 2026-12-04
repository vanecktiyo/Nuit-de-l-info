// Mesure avant/après des corrections http-server avec le harnais de Codex (tools/bench/mesure.mjs).
//
//   node docs/resultats/http-server/mesures/lancer.mjs [--repetitions 3] [--correction <nom>]...
//
// Prérequis : copies `cibles/http-server-avant` (commit épinglé) et `cibles/http-server-apres-<patch>`
// (arbres gardés par tools/verifier-correction.mjs, seulement pour les corrections acceptées),
// dossier généré par donnees.mjs dans `cibles/mesures/http-server`. `--correction` limite la mesure
// aux corrections nommées. Chaque mesure est répétée ; on garde la médiane. Écrit
// resultats.json (toutes les mesures) et resultats.md (tableau) à côté de ce script.
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const ici = path.dirname(fileURLToPath(import.meta.url));
const { values: opts } = parseArgs({
  options: { repetitions: { type: 'string', default: '3' }, correction: { type: 'string', multiple: true } },
});
const repetitions = Number(opts.repetitions);

const tousLesScenarios = [
  { correction: 'prefixe-encodage', chemin: '/grand.txt', requetes: 10, chauffe: 1 },
  { correction: 'prefixe-encodage', chemin: '/grand.txt', methode: 'HEAD', requetes: 30, chauffe: 3 },
  { correction: 'prefixe-encodage', chemin: '/grand.txt', entete: 'Range: bytes=0-99', statut: 206, requetes: 30, chauffe: 3 },
  { correction: 'prefixe-encodage', chemin: '/petit.html', requetes: 30, chauffe: 3 },
  { correction: 'tri-collator', chemin: '/noms/', requetes: 10, chauffe: 2 },
  { correction: 'date-formateur', chemin: '/noms/', requetes: 10, chauffe: 2 },
];
const connues = new Set(tousLesScenarios.map((s) => s.correction));
for (const nom of opts.correction ?? []) {
  if (!connues.has(nom)) throw new Error(`correction inconnue : ${nom}`);
}
const scenarios = tousLesScenarios.filter((s) => !opts.correction || opts.correction.includes(s.correction));
for (const nom of new Set(scenarios.map((s) => s.correction))) {
  if (!existsSync(`cibles/http-server-apres-${nom}`)) throw new Error(`arbre « après » absent : cibles/http-server-apres-${nom} (correction refusée ou non vérifiée ?)`);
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
  for (let i = 0; i < repetitions; i++) {
    const args = [
      'tools/bench/mesure.mjs', '--projet', 'http-server',
      '--avant', 'cibles/http-server-avant', '--apres', `cibles/http-server-apres-${s.correction}`,
      '--donnees', 'cibles/mesures/http-server', '--chemin', s.chemin, '--methode', s.methode ?? 'GET',
      '--requetes', String(s.requetes), '--chauffe', String(s.chauffe), '--statut', String(s.statut ?? 200),
    ];
    if (s.entete) args.push('--entete', s.entete);
    mesures.push(JSON.parse(execFileSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })));
  }
  const synthese = (cote) => ({
    ms_par_requete: mediane(mesures.map((m) => m[cote].dureeMs / m[cote].requetesHttp)),
    pic_rss_mo: mo(mediane(mesures.map((m) => m[cote].picRssDepuisDemarrageOctets))),
    octets: mesures[0][cote].octetsDeReponse,
  });
  const resultat = { ...s, mesures: mesures.length, avant: synthese('avant'), apres: synthese('apres') };
  resultat.facteur = resultat.avant.ms_par_requete / resultat.apres.ms_par_requete;
  resultats.push({ ...resultat, brut: mesures.map((m) => ({ avant: m.avant, apres: m.apres })) });
  console.log(`${s.correction} ${s.methode ?? 'GET'} ${s.chemin}${s.entete ? ` (${s.entete})` : ''} : ${resultat.avant.ms_par_requete.toFixed(2)} ms -> ${resultat.apres.ms_par_requete.toFixed(2)} ms par requête (x${resultat.facteur.toFixed(2)}), pic RSS ${resultat.avant.pic_rss_mo} -> ${resultat.apres.pic_rss_mo} Mo`);
}

const relatif = (p) => path.relative(process.cwd(), p).split(path.sep).join('/');
writeFileSync(path.join(ici, 'resultats.json'), `${JSON.stringify({ date: new Date().toISOString(), node: process.version, repetitions, resultats }, (cle, valeur) => (cle === 'dossier' ? relatif(valeur) : valeur), 2)}\n`);
const lignes = resultats.map((r) => `| ${r.correction} | ${r.methode ?? 'GET'} ${r.chemin}${r.entete ? ` (${r.entete})` : ''} | ${r.mesures} × ${r.requetes} | ${r.avant.ms_par_requete.toFixed(2)} | ${r.apres.ms_par_requete.toFixed(2)} | ×${r.facteur.toFixed(2)} | ${r.avant.pic_rss_mo} → ${r.apres.pic_rss_mo} | ${r.avant.octets === r.apres.octets ? 'identiques' : `${r.avant.octets} / ${r.apres.octets}`} |`);
writeFileSync(path.join(ici, 'resultats.md'), [
  '| Correction | Requête | Mesures × requêtes | Avant (ms/requête) | Après (ms/requête) | Facteur | Pic RSS (Mo) | Octets de réponse |',
  '|---|---|---|---|---|---|---|---|',
  ...lignes, '',
].join('\n'));
