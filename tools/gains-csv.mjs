// Construit docs/resultats/gains.csv (entrée de tools/rentabilite.mjs) à partir des mesures JSON.
//
//   node tools/gains-csv.mjs
//
// Lit docs/resultats/<projet>/mesures/resultats.json (écrits par lancer.mjs) et écrit une ligne par
// correction, charge et métrique : temps_mur (ms par requête, médiane) et pic_rss (Mo, médiane).
// Seules les corrections proposées sont gardées (tri-collator, sans gain, ne l'est pas). Le nom de
// la correction dit quelle version a été mesurée : à régénérer après chaque nouvelle mesure.
import { readFileSync, writeFileSync } from 'node:fs';

const versions = {
  'json-server': { 'embed-index': 'embed-index (v1)', 'expand-index': 'expand-index (v1)', 'suppression-cascade': 'suppression-cascade (v1)',
    'relations-index': 'relations-index (v2)' },
  'http-server': { 'prefixe-encodage': 'prefixe-encodage (avant le lot)', 'date-formateur': 'date-formateur (v1)',
    'encodage-et-flux': 'encodage-et-flux', },
};
const tailles = { petit: 'base petite', moyen: 'base moyenne', grand: 'base grande' };

const champ = (valeur) => (/[",\n]/.test(valeur) ? `"${valeur.replaceAll('"', '""')}"` : valeur);
const lignes = [['cible', 'correction', 'charge', 'metrique', 'unite', 'avant', 'apres']];
for (const projet of Object.keys(versions)) {
  const { resultats } = JSON.parse(readFileSync(`docs/resultats/${projet}/mesures/resultats.json`, 'utf8'));
  for (const r of resultats) {
    const correction = versions[projet][r.correction];
    if (!correction) continue;
    let charge = `${r.methode ?? 'GET'} ${r.chemin}`;
    if (r.entete) charge += ` (${r.entete})`;
    if (r.taille) charge += ` (${tailles[r.taille] ?? r.taille})`;
    const base = [`cibles/${projet}`, correction, charge];
    lignes.push([...base, 'temps_mur', 'ms', r.avant.ms_par_requete.toFixed(3), r.apres.ms_par_requete.toFixed(3)]);
    lignes.push([...base, 'pic_rss', 'Mo', String(r.avant.pic_rss_mo), String(r.apres.pic_rss_mo)]);
  }
}
writeFileSync('docs/resultats/gains.csv', `${lignes.map((l) => l.map(champ).join(',')).join('\n')}\n`);
console.log(`docs/resultats/gains.csv : ${lignes.length - 1} lignes`);
