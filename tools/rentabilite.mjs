import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const dossier = new URL('../docs/resultats/', import.meta.url);
const cheminTokens = 'docs/resultats/tokens.csv';
const cheminGains = 'docs/resultats/gains.csv';
const formatNombre = new Intl.NumberFormat('fr-FR', { maximumSignificantDigits: 8 });

const aide = `Usage  node tools/rentabilite.mjs --charge <description> [--executions <nombre>] [--gains <chemin|->]

--charge       Libellé exact du scénario mesuré dans gains.csv.
--executions   Nombre de répétitions de ce scénario, à comparer au seuil.
--gains        CSV de gains à lire (par défaut ${cheminGains}, - pour l’entrée standard).

Colonnes requises pour gains.csv (une ligne par mesure avant/après)
cible,correction,charge,metrique,unite,avant,apres

cible reprend la valeur de tokens.csv, par exemple cibles/json-server.
avant et apres portent sur une exécution de la charge indiquée ou sur une mesure
du scénario (par exemple son pic RSS). temps_mur avec l’unité ms donne le seuil.
Les colonnes facultatives analyse et analyse_sans_skill identifient les analyses
par leur colonne fichier dans tokens.csv lorsqu’il y a plusieurs analyses par mode.`;

function lireCsv(chemin, nom, colonnesRequises) {
  let contenu;
  try {
    contenu = readFileSync(chemin, 'utf8').replace(/^\uFEFF/, '');
  } catch (erreur) {
    const raison = erreur.code === 'ENOENT' ? 'fichier introuvable' : erreur.message;
    throw new Error(`${nom} — ${raison}.`);
  }

  // Le séparateur fait partie de la lecture du champ pour permettre les retours à la ligne entre guillemets.
  const champ = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r\n|\r|\n|$)/y;
  let position = 0;
  let numero = 0;
  let entete;
  const lignes = [];

  while (position < contenu.length) {
    const source = `${nom}, enregistrement ${++numero}`;
    const valeurs = [];
    let separateur;
    do {
      champ.lastIndex = position;
      const resultat = champ.exec(contenu);
      if (!resultat) throw new Error(`${source} — champ CSV mal formé.`);
      const [, entreGuillemets, brut, fin] = resultat;
      valeurs.push((entreGuillemets?.replaceAll('""', '"') ?? brut).trim());
      separateur = fin;
      position = champ.lastIndex;
    } while (separateur === ',');

    if (valeurs.length === 1 && valeurs[0] === '') continue;
    if (!entete) {
      if (valeurs.includes('') || new Set(valeurs).size !== valeurs.length) {
        throw new Error(`${source} — noms de colonnes vides ou en double.`);
      }
      const manquantes = colonnesRequises.filter((colonne) => !valeurs.includes(colonne));
      if (manquantes.length) throw new Error(`${source} — colonnes manquantes (${manquantes.join(', ')}).`);
      entete = valeurs;
      continue;
    }

    if (valeurs.length !== entete.length) {
      throw new Error(`${source} — ${valeurs.length} champs, ${entete.length} attendus.`);
    }
    lignes.push({ ...Object.fromEntries(entete.map((colonne, index) => [colonne, valeurs[index]])), source });
  }

  if (!lignes.length) throw new Error(`${nom} — aucune donnée CSV.`);
  return lignes;
}

function requis(ligne, colonnes) {
  const vides = colonnes.filter((colonne) => !ligne[colonne]);
  if (vides.length) throw new Error(`${ligne.source} — valeurs manquantes (${vides.join(', ')}).`);
}

function nombre(ligne, colonne, entier = false) {
  const valeur = ligne[colonne];
  const resultat = Number(valeur);
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(valeur)
    || !Number.isFinite(resultat) || (entier && !Number.isSafeInteger(resultat))) {
    const type = entier ? 'un entier positif ou nul' : 'un nombre positif ou nul';
    throw new Error(`${ligne.source} — ${colonne} doit contenir ${type}.`);
  }
  return resultat;
}

function choisirAnalyse(candidats, mesures, cible, mode, colonne, facultative = false) {
  const fichiers = new Set(mesures.map((mesure) => mesure[colonne]).filter(Boolean));
  if (fichiers.size > 1) throw new Error(`${cible} — références contradictoires dans ${colonne}.`);
  const [fichier] = fichiers;
  const choix = fichier ? candidats.filter((analyse) => analyse.fichier === fichier) : candidats;
  if (!choix.length && (!facultative || fichier)) {
    throw new Error(`${cible} — analyse ${mode} introuvable${fichier ? ` (${fichier})` : ''}.`);
  }
  if (choix.length > 1) {
    throw new Error(`${cible} — plusieurs analyses ${mode}. Indiquer son fichier dans la colonne ${colonne} de gains.csv.`);
  }
  return choix[0];
}

function texte(valeur) {
  return valeur.replace(/[\r\n]+/g, ' ').replace(/[\\|`*_<>]/g, '\\$&');
}

function cout(analyse, partage) {
  return {
    tokens: analyse.total / partage,
    usd: analyse.cout_usd_equivalent_api / partage,
    ms: analyse.duree_ms / partage,
  };
}

function afficherCout({ tokens, usd, ms }) {
  return `${formatNombre.format(tokens)} tokens / ${formatNombre.format(usd)} USD / ${formatNombre.format(ms)} ms`;
}

function seuil(coutMs, gainMs, repetitions) {
  if (coutMs <= 0) return 'Aucun coût temporel à amortir';
  if (gainMs === undefined) return 'Indisponible (temps mural en ms absent)';
  if (gainMs <= 0) return 'Aucun (gain mural nul ou négatif)';
  const minimum = Math.ceil(coutMs / gainMs);
  if (!Number.isSafeInteger(minimum)) return 'Hors plage de calcul';
  const etat = repetitions === undefined ? '' : repetitions >= minimum ? ' (atteint)' : ' (à atteindre)';
  return `${minimum.toLocaleString('fr-FR')}${etat}`;
}

function rapport(tokens, gains, charge, repetitions) {
  const scenarios = new Set(gains.map((mesure) => mesure.charge));
  if (!scenarios.has(charge)) {
    throw new Error(`Charge « ${charge} » absente de gains.csv. Charges mesurées (${[...scenarios].join(' ; ')}).`);
  }

  const lignes = [];
  const sources = [];
  const analysesParCible = Map.groupBy(tokens, (analyse) => analyse.cible);
  for (const [cible, mesures] of Map.groupBy(gains, (mesure) => mesure.cible)) {
    const mesuresCharge = mesures.filter((mesure) => mesure.charge === charge);
    if (!mesuresCharge.length) continue;

    const analyses = analysesParCible.get(cible) ?? [];
    const avec = choisirAnalyse(analyses.filter((analyse) => analyse.mode === 'avec-skill'),
      mesures, cible, 'avec-skill', 'analyse');
    const comparables = analyses.filter((analyse) => analyse.mode === 'sans-skill'
      && analyse.modele === avec.modele && analyse.effort === avec.effort && analyse.run === avec.run);
    const sans = choisirAnalyse(comparables, mesures, cible, 'sans-skill', 'analyse_sans_skill', true);
    const partage = new Set(mesures.map((mesure) => mesure.correction)).size;
    const coutAvec = cout(avec, partage);
    const coutSans = sans && cout(sans, partage);
    const ecart = sans && cout({
      total: avec.total - sans.total,
      cout_usd_equivalent_api: avec.cout_usd_equivalent_api - sans.cout_usd_equivalent_api,
      duree_ms: avec.duree_ms - sans.duree_ms,
    }, partage);
    sources.push(`- **${texte(cible)}** — ${partage} correction(s). Avec skill ${texte(avec.fichier)}. Sans skill ${sans ? texte(sans.fichier) : 'indisponible à modèle, effort et run identiques'}.`);

    for (const [correction, mesuresCorrection] of Map.groupBy(mesuresCharge, (mesure) => mesure.correction)) {
      const metriques = new Map();
      for (const mesure of mesuresCorrection) {
        if (metriques.has(mesure.metrique)) {
          throw new Error(`${mesure.source} — mesure en double pour ${cible}, ${correction}, ${charge} et ${mesure.metrique}.`);
        }
        metriques.set(mesure.metrique, mesure);
      }

      const mesuresAffichees = mesuresCorrection.map(({ metrique, unite, avant, apres, gain }) =>
        `${texte(metrique)} (${texte(unite)}) ${formatNombre.format(avant)} → ${formatNombre.format(apres)} (gain ${formatNombre.format(gain)})`);
      const tempsMural = metriques.get('temps_mur');
      const gainMs = tempsMural?.unite === 'ms' ? tempsMural.gain : undefined;
      const cellules = [
        texte(cible), texte(correction), afficherCout(coutAvec),
        coutSans ? afficherCout(coutSans) : 'Indisponible',
        ecart ? afficherCout(ecart) : 'Indisponible', mesuresAffichees.join('<br>'),
        seuil(coutAvec.ms, gainMs, repetitions),
        ecart ? seuil(ecart.ms, gainMs, repetitions) : 'Indisponible',
      ];
      lignes.push(`| ${cellules.join(' | ')} |`);
    }
  }

  return [
    '# Rentabilité par correction',
    '',
    `Charge mesurée **${texte(charge)}**${repetitions === undefined ? '' : `, ${repetitions.toLocaleString('fr-FR')} exécutions du scénario`}.`,
    '',
    '| Cible | Correction | Avec skill | Sans skill | Écart avec − sans | Mesures avant → après | Seuil analyse (exécutions) | Seuil surcoût (exécutions) |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...lignes,
    '',
    '## Hypothèses',
    '',
    '- Le coût de chaque analyse est réparti à parts égales entre les corrections distinctes de sa cible dans le CSV, toutes charges confondues. Les USD en équivalent API proviennent du relevé de tokens.',
    '- Les gains affichés sont les écarts avant − après des mesures de la charge. Une valeur négative indique une régression.',
    '- Le seuil divise la durée murale attribuée (ms) par le gain mural mesuré par exécution (ms), puis arrondit à l’entier supérieur. Il suppose des exécutions du même scénario avec un gain constant.',
    '- Le seuil du surcoût utilise la différence des durées avec − sans skill. Les deux analyses doivent avoir le même modèle, le même effort et le même numéro de run.',
    '',
    ...sources,
  ].join('\n');
}

function main() {
  const { values } = parseArgs({
    options: {
      charge: { type: 'string' },
      executions: { type: 'string' },
      gains: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(aide);
    return;
  }

  const charge = values.charge?.trim();
  if (!charge) throw new Error('Indiquer une charge mesurée avec --charge <description>.');
  const repetitions = values.executions === undefined ? undefined : Number(values.executions);
  if (repetitions !== undefined && (!/^\d+$/.test(values.executions)
    || !Number.isSafeInteger(repetitions) || repetitions < 1)) {
    throw new Error('--executions doit contenir un entier strictement positif.');
  }
  if (values.gains === '') throw new Error('Indiquer un chemin ou - après --gains.');

  const colonnesTokens = ['cible', 'mode', 'run', 'modele', 'effort', 'total', 'cout_usd_equivalent_api', 'duree_ms', 'fichier'];
  const tokens = lireCsv(new URL('tokens.csv', dossier), cheminTokens, colonnesTokens).map((ligne) => {
    requis(ligne, ['cible', 'modele', 'effort', 'fichier']);
    if (!['avec-skill', 'sans-skill'].includes(ligne.mode)) {
      throw new Error(`${ligne.source} — mode attendu avec-skill ou sans-skill.`);
    }
    return {
      ...ligne,
      run: nombre(ligne, 'run', true),
      total: nombre(ligne, 'total', true),
      cout_usd_equivalent_api: nombre(ligne, 'cout_usd_equivalent_api'),
      duree_ms: nombre(ligne, 'duree_ms'),
    };
  });

  const entreeGains = values.gains === '-' ? 0 : values.gains ?? new URL('gains.csv', dossier);
  const nomGains = values.gains === '-' ? 'CSV de gains sur l’entrée standard' : values.gains ?? cheminGains;
  const champsGains = ['cible', 'correction', 'charge', 'metrique', 'unite'];
  const gains = lireCsv(entreeGains, nomGains, [...champsGains, 'avant', 'apres']).map((ligne) => {
    requis(ligne, champsGains);
    const avant = nombre(ligne, 'avant');
    const apres = nombre(ligne, 'apres');
    return { ...ligne, avant, apres, gain: avant - apres };
  });

  console.log(rapport(tokens, gains, charge, repetitions));
}

try {
  main();
} catch (erreur) {
  console.error(`Rentabilité — ${erreur.message}`);
  process.exitCode = 1;
}
