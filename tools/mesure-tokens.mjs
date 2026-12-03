#!/usr/bin/env node
// Mesure le coût en tokens d'une analyse GreenSkill lancée en mode non interactif.
//
//   node tools/mesure-tokens.mjs <cible> [--sans-skill] [--runs 1] [--model sonnet]
//                                [--effort medium] [--budget 5] [--delai 30]
//                                [--exclure test,docs] [--sortie docs/resultats/tokens]
//                                [--essai] [--garder]
//
// --sans-skill : même analyse, mêmes options, mais sans le skill, avec un prompt neutre qui
// demande les mêmes champs que le rapport du skill (ligne de base de la comparaison).
// --exclure : noms de fichiers ou dossiers à ne pas copier, en plus des exclusions fixes.
//
// Évaluation à l'aveugle : l'analyse tourne dans un dossier temporaire qui ne contient que
// le skill et une copie de la cible, sans fichier de réponses (answer-key*), sans .git ni
// node_modules. `claude --restricted` confine les outils de fichiers à ce dossier : l'analyse
// ne peut lire ni les clés de réponses ni nos rapports précédents.
// --restricted ignore les skills de projet (.claude/skills) : le skill est donc chargé comme
// plugin (--plugin-dir), placé dans le dossier temporaire pour que ses références restent
// lisibles. Mêmes fichiers, mais la commande devient /greenskill:greenskill-analyser.
// Si le skill n'apparaît pas dans l'événement de démarrage, l'analyse est coupée avant
// tout appel au modèle.
//
// Sorties, par exécution, dans --sortie : <nom>.json (mesure), <nom>.md (rapport produit),
// <nom>.jsonl (transcription complète), et une ligne ajoutée à ../tokens.csv.
// --essai prépare le dossier temporaire et affiche la commande sans lancer claude (0 token).

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createWriteStream, existsSync } from 'node:fs';
import { appendFile, cp, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = path.join(RACINE, '.claude', 'skills', 'greenskill-analyser');
const PLUGIN = '.greenskill-plugin'; // dossier du plugin, dans le dossier temporaire
const COMMANDE = 'greenskill:greenskill-analyser'; // nom du skill une fois chargé en plugin
const EFFORTS = ['low', 'medium', 'high', 'xhigh']; // pas de `max` : décision AGENTS.md (quotas)
const GRAVITES = ['Critique', 'Élevée', 'Moyenne', 'Faible'];
const PROMPT_SANS_SKILL = (cible) => `Analyse le code de ${cible} : repère les structures qui `
  + 'surconsomment des ressources (CPU, mémoire, entrées/sorties, réseau, poids de page). '
  + 'Pour chaque problème, donne le fichier, la ligne, la gravité, le problème, la correction '
  + 'proposée et le gain attendu. Ne modifie aucun fichier.';

function arreter(message) {
  console.error(`mesure-tokens : ${message}`);
  process.exit(2);
}

const { values: opts, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    runs: { type: 'string', default: '1' },
    model: { type: 'string', default: 'sonnet' },
    effort: { type: 'string', default: 'medium' },
    budget: { type: 'string', default: '5' },
    delai: { type: 'string', default: '30' },
    sortie: { type: 'string', default: path.join(RACINE, 'docs', 'resultats', 'tokens') },
    exclure: { type: 'string', default: '' },
    'sans-skill': { type: 'boolean', default: false },
    essai: { type: 'boolean', default: false },
    garder: { type: 'boolean', default: false },
  },
});

const sansSkill = opts['sans-skill'];
const mode = sansSkill ? 'sans-skill' : 'avec-skill';
const exclusionsChoisies = opts.exclure.split(',').map((nom) => nom.trim()).filter(Boolean);
const EXCLUS = (nom) => /^answer-key/i.test(nom)
  || ['.git', 'node_modules', 'coverage', ...exclusionsChoisies].includes(nom);

if (positionals.length !== 1) arreter('indique une seule cible (dossier ou fichier).');
const runs = Number(opts.runs);
if (!Number.isInteger(runs) || runs < 1 || runs > 3) arreter('--runs doit valoir 1, 2 ou 3 (quotas).');
if (!EFFORTS.includes(opts.effort)) arreter(`--effort doit être l'un de : ${EFFORTS.join(', ')}.`);
const delaiMs = Number(opts.delai) * 60_000;
if (!(delaiMs > 0)) arreter('--delai doit être un nombre de minutes.');

const cible = path.resolve(positionals[0]);
if (!existsSync(cible)) arreter(`cible introuvable : ${cible}`);
const nomCible = path.basename(cible);
const cibleRelative = path.relative(RACINE, cible).split(path.sep).join('/') || nomCible;
const slug = cibleRelative.replace(/^\.\.\//, '').replace(/[^\w.-]+/g, '-');
const dossierSortie = path.resolve(opts.sortie);
const csv = path.join(path.dirname(dossierSortie), 'tokens.csv');

// Environnement propre : on retire tout ce qui relie le processus à une session Claude Code
// en cours (dont CLAUDE_EFFORT, qui imposerait l'effort de la session parente).
function environnementPropre() {
  const env = {};
  for (const [cle, valeur] of Object.entries(process.env)) {
    const lieeSession = /^CLAUDE/i.test(cle) && cle !== 'CLAUDE_CONFIG_DIR';
    if (!lieeSession && cle !== 'MCP_CONNECTION_NONBLOCKING') env[cle] = valeur;
  }
  return env;
}

async function preparerDossier() {
  const travail = await mkdtemp(path.join(tmpdir(), 'greenskill-mesure-'));
  if (!sansSkill) {
    const plugin = path.join(travail, PLUGIN);
    await mkdir(path.join(plugin, '.claude-plugin'), { recursive: true });
    await writeFile(path.join(plugin, '.claude-plugin', 'plugin.json'), '{ "name": "greenskill", "version": "0.0.0" }\n');
    await cp(SKILL, path.join(plugin, 'skills', 'greenskill-analyser'), { recursive: true });
  }
  const filtre = (source) => !EXCLUS(path.basename(source));
  await cp(cible, path.join(travail, nomCible), { recursive: true, filter: filtre });
  return travail;
}

// Empreinte du skill mesuré (contenu de tous ses fichiers), pour rattacher chaque mesure à une version.
async function empreinteSkill() {
  const hash = createHash('sha256');
  for (const fichier of (await listerFichiers(SKILL)).sort()) {
    hash.update(fichier).update(await readFile(path.join(SKILL, fichier)));
  }
  return hash.digest('hex').slice(0, 12);
}

async function listerFichiers(dossier, base = dossier) {
  const fichiers = [];
  for (const entree of await readdir(dossier, { withFileTypes: true })) {
    const chemin = path.join(dossier, entree.name);
    if (entree.isDirectory()) fichiers.push(...(await listerFichiers(chemin, base)));
    else fichiers.push(path.relative(base, chemin).split(path.sep).join('/'));
  }
  return fichiers;
}

function argumentsClaude(prompt, travail) {
  // Le prompt reste juste après -p : --tools est variadique et avalerait un argument placé après.
  return [
    '-p', prompt,
    '--output-format', 'stream-json', '--verbose',
    '--model', opts.model,
    '--effort', opts.effort,
    '--restricted', '--strict-mcp-config',
    ...(sansSkill ? [] : ['--plugin-dir', path.join(travail, PLUGIN)]),
    '--tools', sansSkill ? 'Read,Grep,Glob' : 'Read,Grep,Glob,Skill',
    '--no-session-persistence',
    '--max-budget-usd', opts.budget,
  ];
}

function horodatage() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

// Chemins touchés par les outils de l'analyse, pour vérifier qu'elle est restée dans la copie.
function cheminsOutil(nom, entree = {}) {
  if (nom === 'Read') return [entree.file_path];
  if (nom === 'Grep' || nom === 'Glob') return [entree.path ?? '.'];
  return [];
}

function horsCopie(chemin, travail) {
  const absolu = path.resolve(travail, chemin);
  const relatif = path.relative(travail, absolu);
  return relatif.startsWith('..') || path.isAbsolute(relatif);
}

// Indicateur rapide (le vrai score vient du verdict à l'aveugle) : lignes numérotées du tableau
// du skill, ou à défaut lignes de données de tous les tableaux (rapport libre sans skill).
function lireRapport(texte = '') {
  const toutes = texte.split(/\r?\n/);
  let lignes = toutes.filter((l) => /^\|\s*\d+\s*\|/.test(l));
  if (lignes.length === 0) {
    const separateur = (l) => /^\|[\s|:-]+\|?\s*$/.test(l);
    lignes = toutes.filter((l, i) => l.startsWith('|') && !separateur(l) && !separateur(toutes[i + 1] ?? ''));
  }
  const gravites = Object.fromEntries(GRAVITES.map((g) => [g, 0]));
  for (const ligne of lignes) {
    const cellules = ligne.split('|').map((c) => c.trim().replace(/\*/g, ''));
    const gravite = GRAVITES.find((g) => cellules.includes(g));
    if (gravite) gravites[gravite] += 1;
  }
  return { problemes: lignes.length, gravites };
}

function compterTokens(resultat) {
  // modelUsage couvre tous les modèles appelés pendant l'analyse ; usage, le modèle principal.
  const parModele = Object.values(resultat.modelUsage ?? {});
  if (parModele.length > 0) {
    const somme = (cle) => parModele.reduce((total, m) => total + (m[cle] ?? 0), 0);
    return {
      entree_neuve: somme('inputTokens'),
      creation_cache: somme('cacheCreationInputTokens'),
      lecture_cache: somme('cacheReadInputTokens'),
      sortie: somme('outputTokens'),
    };
  }
  const u = resultat.usage ?? {};
  return {
    entree_neuve: u.input_tokens ?? 0,
    creation_cache: u.cache_creation_input_tokens ?? 0,
    lecture_cache: u.cache_read_input_tokens ?? 0,
    sortie: u.output_tokens ?? 0,
  };
}

async function lancerAnalyse(travail, prompt, transcription) {
  const enfant = spawn('claude', argumentsClaude(prompt, travail), {
    cwd: travail,
    env: environnementPropre(),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  // Promesse créée tout de suite : 'close' peut arriver avant la fin de la lecture de stdout.
  const fin = new Promise((resolve) => enfant.on('close', (code, signal) => resolve(code ?? signal)));
  const journal = createWriteStream(transcription);
  const outils = [];
  let init = null;
  let resultat = null;
  let erreurs = '';
  enfant.stderr.on('data', (morceau) => { erreurs += morceau; });

  const minuterie = setTimeout(() => enfant.kill(), delaiMs);
  const lignes = readline.createInterface({ input: enfant.stdout });
  for await (const ligne of lignes) {
    journal.write(`${masquerChemins(ligne, travail)}\n`);
    let evenement;
    try { evenement = JSON.parse(ligne); } catch { continue; }
    if (evenement.type === 'system' && evenement.subtype === 'init') {
      init = evenement;
      const charge = (init.skills ?? []).includes(COMMANDE);
      if (charge === sansSkill) { // avec skill : il doit être chargé ; sans skill : il ne doit pas l'être
        erreurs += `skill ${COMMANDE} ${charge ? 'présent' : 'absent'} au démarrage (mode ${mode}) : analyse coupée avant l'appel au modèle\n`;
        enfant.kill();
        break;
      }
    }
    if (evenement.type === 'assistant') {
      for (const bloc of evenement.message?.content ?? []) {
        if (bloc.type === 'tool_use') outils.push({ nom: bloc.name, entree: bloc.input });
      }
    }
    if (evenement.type === 'result') resultat = evenement;
  }
  const code = await fin;
  clearTimeout(minuterie);
  await new Promise((resolve) => journal.end(resolve));
  return { code, init, resultat, outils, erreurs };
}

// La transcription est versionnée : on y remplace le chemin du dossier temporaire (qui contient
// le nom d'utilisateur) par <travail>, sous ses trois écritures possibles.
function masquerChemins(texte, travail) {
  const variantes = [JSON.stringify(travail).slice(1, -1), travail.split(path.sep).join('/'), travail];
  return variantes.reduce((resultat, variante) => resultat.split(variante).join('<travail>'), texte);
}

function mediane(valeurs) {
  const tri = [...valeurs].sort((a, b) => a - b);
  const milieu = Math.floor(tri.length / 2);
  return tri.length % 2 ? tri[milieu] : (tri[milieu - 1] + tri[milieu]) / 2;
}

async function main() {
  const estDossier = (await stat(cible)).isDirectory();
  const cibleAffichee = `${nomCible}${estDossier ? '/' : ''}`;
  const prompt = sansSkill ? PROMPT_SANS_SKILL(cibleAffichee) : `/${COMMANDE} ${cibleAffichee}`;
  const mesures = [];

  for (let run = 1; run <= runs; run += 1) {
    const travail = await preparerDossier();
    const copies = estDossier ? await listerFichiers(path.join(travail, nomCible)) : [nomCible];
    console.log(`\n[${run}/${runs}] ${cibleRelative} : ${copies.length} fichiers copiés dans ${travail}`);

    if (opts.essai) {
      console.log(`Commande (non lancée) : claude ${argumentsClaude(prompt, travail).map((a) => JSON.stringify(a)).join(' ')}`);
      console.log(`Fichiers copiés : ${copies.join(', ')}`);
      if (!opts.garder) await rm(travail, { recursive: true, force: true });
      continue;
    }

    await mkdir(dossierSortie, { recursive: true });
    const nom = `${slug}-${mode}-${horodatage()}-r${run}`;
    const base = path.join(dossierSortie, nom);
    const debut = Date.now();
    const { code, init, resultat, outils, erreurs } = await lancerAnalyse(travail, prompt, `${base}.jsonl`);

    if (!resultat) {
      console.error(`Aucun résultat (code ${code}). Dossier gardé : ${travail}\n${erreurs.slice(-2000)}`);
      process.exitCode = 1;
      break;
    }

    const tokens = compterTokens(resultat);
    tokens.total = tokens.entree_neuve + tokens.creation_cache + tokens.lecture_cache + tokens.sortie;
    const parOutil = {};
    for (const { nom: outil } of outils) parOutil[outil] = (parOutil[outil] ?? 0) + 1;
    const chemins = outils.flatMap(({ nom: outil, entree }) => cheminsOutil(outil, entree)).filter(Boolean);
    const lus = [...new Set(outils.filter((o) => o.nom === 'Read').map((o) => o.entree?.file_path).filter(Boolean))]
      .map((c) => path.relative(travail, path.resolve(travail, c)).split(path.sep).join('/'));
    const rapport = lireRapport(resultat.result);

    const mesure = {
      cible: cibleRelative,
      mode,
      date: new Date(debut).toISOString(),
      run,
      runs,
      parametres: {
        prompt, model: opts.model, effort: opts.effort, budget_usd: Number(opts.budget), exclusions: exclusionsChoisies,
      },
      fichiers_copies: copies.length,
      empreinte_skill: sansSkill ? null : await empreinteSkill(),
      claude_code: init?.claude_code_version ?? null,
      modeles: Object.keys(resultat.modelUsage ?? {}),
      outils_disponibles: init?.tools ?? null,
      tokens,
      cout_usd_equivalent_api: resultat.total_cost_usd ?? null,
      duree_ms: resultat.duration_ms ?? Date.now() - debut,
      duree_api_ms: resultat.duration_api_ms ?? null,
      tours: resultat.num_turns ?? null,
      statut: resultat.subtype ?? null,
      erreur: Boolean(resultat.is_error),
      appels_outils: parOutil,
      fichiers_lus: lus,
      acces_hors_copie: chemins.filter((c) => horsCopie(c, travail)),
      acces_cles_reponses: chemins.filter((c) => /answer-key/i.test(c)),
      rapport,
      usage_brut: resultat.usage ?? null,
      usage_par_modele: resultat.modelUsage ?? null,
      fichiers: { mesure: `${nom}.json`, rapport: `${nom}.md`, transcription: `${nom}.jsonl` },
    };

    await writeFile(`${base}.md`, resultat.result ?? '', 'utf8');
    await writeFile(`${base}.json`, `${JSON.stringify(mesure, null, 2)}\n`, 'utf8');
    if (!existsSync(csv)) {
      await writeFile(csv, 'date,cible,mode,run,modele,effort,entree_neuve,creation_cache,lecture_cache,sortie,total,cout_usd_equivalent_api,duree_ms,tours,problemes,hors_copie,fichier\n', 'utf8');
    }
    await appendFile(csv, [
      mesure.date, mesure.cible, mode, run, mesure.modeles.join('+') || opts.model, opts.effort,
      tokens.entree_neuve, tokens.creation_cache, tokens.lecture_cache, tokens.sortie, tokens.total,
      mesure.cout_usd_equivalent_api ?? '', mesure.duree_ms, mesure.tours ?? '', rapport.problemes,
      mesure.acces_hors_copie.length, `tokens/${nom}.json`,
    ].join(',') + '\n', 'utf8');

    console.log(`  tokens : ${tokens.entree_neuve} neufs + ${tokens.creation_cache} création cache + ${tokens.lecture_cache} lecture cache + ${tokens.sortie} sortie = ${tokens.total}`);
    console.log(`  coût équivalent API : ${mesure.cout_usd_equivalent_api} USD ; durée : ${(mesure.duree_ms / 1000).toFixed(0)} s ; tours : ${mesure.tours}`);
    console.log(`  rapport : ${rapport.problemes} problèmes ${JSON.stringify(rapport.gravites)} ; outils : ${JSON.stringify(parOutil)}`);
    if (mesure.acces_hors_copie.length || mesure.acces_cles_reponses.length) {
      console.log(`  ATTENTION accès hors copie / clés : ${JSON.stringify([...mesure.acces_hors_copie, ...mesure.acces_cles_reponses])}`);
    }
    console.log(`  écrit : ${path.relative(RACINE, base)}.{json,md,jsonl}`);
    mesures.push(mesure);

    if (mesure.erreur || code !== 0) {
      console.error(`  analyse en erreur (statut ${mesure.statut}, code ${code}) : arrêt des exécutions suivantes.`);
      process.exitCode = 1;
      if (!opts.garder) await rm(travail, { recursive: true, force: true });
      break;
    }
    if (!opts.garder) await rm(travail, { recursive: true, force: true });
  }

  if (mesures.length > 1) {
    const ligne = (titre, valeurs) => `| ${titre} | ${mediane(valeurs)} | ${Math.min(...valeurs)} | ${Math.max(...valeurs)} |`;
    console.log(`\n| ${cibleRelative} (${mesures.length} exécutions) | Médiane | Min | Max |\n|---|---|---|---|`);
    console.log(ligne('Tokens au total', mesures.map((m) => m.tokens.total)));
    console.log(ligne('Tokens neufs (entrée + création cache)', mesures.map((m) => m.tokens.entree_neuve + m.tokens.creation_cache)));
    console.log(ligne('Tokens de sortie', mesures.map((m) => m.tokens.sortie)));
    console.log(ligne('Coût équivalent API (USD)', mesures.map((m) => m.cout_usd_equivalent_api ?? 0)));
    console.log(ligne('Durée (s)', mesures.map((m) => Math.round(m.duree_ms / 1000))));
    console.log(ligne('Problèmes rapportés', mesures.map((m) => m.rapport.problemes)));
  }
}

await main();
