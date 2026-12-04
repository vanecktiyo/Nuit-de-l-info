#!/usr/bin/env node
// Vérifie qu'une correction ne change pas le comportement avant de l'accepter.
//
//   node tools/verifier-correction.mjs --projet cibles/<projet> --patch <fichier.patch>
//        --tests "npm test" [--caracterisation <script.mjs>] [--couvert-par <fichier de test>]
//        [--apres <dossier>]
//
// 1. Le projet doit être un dépôt git propre (commit épinglé) : c'est l'arbre « avant ».
// 2. Le patch est appliqué dans un worktree séparé (arbre « après »), qui partage les
//    node_modules du projet : l'original n'est jamais modifié.
// 3. Exigence de vérifiabilité : il faut un test de caractérisation (--caracterisation) ou le nom
//    d'un test existant qui couvre un fichier modifié (--couvert-par). Sinon : refus.
// 4. Tests du projet avant et après : même code de sortie, pas moins de tests réussis, pas plus
//    d'échecs. Caractérisation : `node <script> <racine>` doit écrire la même sortie avant et après.
// 5. Verdict écrit dans <patch>.verification.json. Refus = worktree supprimé (retour arrière) et
//    code de sortie 1 ; acceptation = worktree gardé pour les mesures avant/après, code 0.

import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { lstat, readFile, symlink, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { parseArgs } from 'node:util';

const executer = promisify(execFile);

const { values: opts } = parseArgs({
  options: {
    projet: { type: 'string' },
    patch: { type: 'string' },
    tests: { type: 'string' },
    caracterisation: { type: 'string' },
    'couvert-par': { type: 'string' },
    apres: { type: 'string' },
  },
});

function arreter(message) {
  console.error(`verifier-correction : ${message}`);
  process.exit(2);
}

if (!opts.projet || !opts.patch || !opts.tests) arreter('--projet, --patch et --tests sont obligatoires.');
const projet = path.resolve(opts.projet);
const patch = path.resolve(opts.patch);
if (!existsSync(path.join(projet, '.git'))) arreter(`${projet} n'est pas un dépôt git.`);
if (!existsSync(patch)) arreter(`patch introuvable : ${patch}`);
const nomPatch = path.basename(patch, path.extname(patch));
const apres = path.resolve(opts.apres ?? `${projet}-apres-${nomPatch}`);

const git = (args, cwd = projet) => executer('git', args, { cwd, maxBuffer: 64 * 1024 * 1024 });

// Lance une commande dans un shell (la commande de test vient du package.json : `npm test`…).
function lancer(commande, cwd) {
  return new Promise((resolve) => {
    const debut = Date.now();
    const enfant = spawn(commande, { cwd, shell: true, env: { ...process.env, CI: '1', FORCE_COLOR: '0' } });
    let sortie = '';
    enfant.stdout.on('data', (d) => { sortie += d; });
    enfant.stderr.on('data', (d) => { sortie += d; });
    enfant.on('close', (code) => resolve({ code, duree_ms: Date.now() - debut, sortie }));
  });
}

// Compte réussis / échoués dans les formats courants (node:test, TAP, mocha, jest, vitest, ava).
function compterTests(sortie) {
  const nombre = (motifs) => {
    for (const motif of motifs) {
      const trouve = [...sortie.matchAll(motif)].pop();
      if (trouve) return Number(trouve[1]);
    }
    return null;
  };
  // node:test écrit « # pass 3 » (TAP) ou « ℹ pass 3 » (rapporteur spec de Node 24).
  return {
    reussis: nombre([/^[#ℹ]\s*pass\s+(\d+)/gim, /(\d+)\s+passing/gi, /Tests:.*?(\d+)\s+passed/gi, /(\d+)\s+(?:tests?\s+)?passed/gi]),
    echoues: nombre([/^[#ℹ]\s*fail\s+(\d+)/gim, /(\d+)\s+failing/gi, /Tests:.*?(\d+)\s+failed/gi, /(\d+)\s+(?:tests?\s+)?failed/gi]),
  };
}

async function fichiersModifies() {
  const texte = await readFile(patch, 'utf8');
  return [...texte.matchAll(/^\+\+\+ b\/(.+)$/gm)].map((m) => m[1].trim());
}

async function main() {
  const verdict = {
    date: new Date().toISOString(),
    projet: path.relative(process.cwd(), projet).split(path.sep).join('/'),
    patch: path.basename(patch),
    commandes: { tests: opts.tests, caracterisation: opts.caracterisation ?? null, couvert_par: opts['couvert-par'] ?? null },
    raisons: [],
  };
  const refuser = (raison) => verdict.raisons.push(raison);

  const { stdout: etat } = await git(['status', '--porcelain', '--untracked-files=no']);
  if (etat.trim()) arreter('le projet a des modifications non commitées : l\'arbre « avant » doit être le commit épinglé.');
  verdict.commit_avant = (await git(['rev-parse', 'HEAD'])).stdout.trim();
  const modifies = await fichiersModifies();
  verdict.fichiers_modifies = modifies;
  if (modifies.length === 0) arreter('aucun fichier modifié trouvé dans le patch (format git diff attendu).');

  // 3. Le comportement doit pouvoir être vérifié.
  if (!opts.caracterisation && !opts['couvert-par']) {
    refuser('comportement non vérifiable : ni test de caractérisation ni test existant désigné');
  }
  if (opts['couvert-par']) {
    const fichierTest = path.resolve(projet, opts['couvert-par']);
    const contenu = existsSync(fichierTest) ? await readFile(fichierTest, 'utf8') : null;
    const references = modifies.filter((f) => contenu?.includes(path.basename(f, path.extname(f))));
    if (!contenu) refuser(`test désigné introuvable : ${opts['couvert-par']}`);
    else if (references.length === 0) refuser(`le test ${opts['couvert-par']} ne mentionne aucun fichier modifié`);
  }

  // 2. Arbre « après » : worktree au même commit, patch appliqué, node_modules partagés.
  await git(['apply', '--check', patch]).catch((e) => arreter(`le patch ne s'applique pas : ${e.stderr}`));
  if (verdict.raisons.length === 0) {
    if (existsSync(apres)) arreter(`le dossier « après » existe déjà : ${apres}`);
    await git(['worktree', 'add', '--detach', apres, 'HEAD']);
    await git(['apply', patch], apres);
    if (existsSync(path.join(projet, 'node_modules'))) {
      await symlink(path.join(projet, 'node_modules'), path.join(apres, 'node_modules'), 'junction');
    }
    verdict.arbre_apres = path.relative(process.cwd(), apres).split(path.sep).join('/');
  }

  // 4. Tests avant / après.
  if (verdict.raisons.length === 0) {
    const testsAvant = await lancer(opts.tests, projet);
    const testsApres = await lancer(opts.tests, apres);
    verdict.tests = {
      avant: { code: testsAvant.code, duree_ms: testsAvant.duree_ms, ...compterTests(testsAvant.sortie) },
      apres: { code: testsApres.code, duree_ms: testsApres.duree_ms, ...compterTests(testsApres.sortie) },
    };
    const { avant: a, apres: b } = verdict.tests;
    if (a.code !== b.code) refuser(`code de sortie des tests différent (avant ${a.code}, après ${b.code})`);
    if (a.reussis !== null && (b.reussis ?? -1) < a.reussis) refuser(`moins de tests réussis (avant ${a.reussis}, après ${b.reussis})`);
    if (a.echoues !== null && (b.echoues ?? 0) > a.echoues) refuser(`plus de tests en échec (avant ${a.echoues}, après ${b.echoues})`);
    if (a.reussis === null && a.code !== 0) refuser('tests en échec avant correction et résultat illisible : impossible de comparer');
    if (b.code !== a.code || (b.reussis ?? 0) < (a.reussis ?? 0)) verdict.extrait_tests_apres = testsApres.sortie.slice(-3000);
  }

  // Caractérisation : même sortie avant et après.
  if (verdict.raisons.length === 0 && opts.caracterisation) {
    const script = path.resolve(opts.caracterisation);
    const avant = await lancer(`node "${script}" "${projet}"`, projet);
    const apresCar = await lancer(`node "${script}" "${apres}"`, apres);
    verdict.caracterisation = {
      avant: { code: avant.code, octets: avant.sortie.length },
      apres: { code: apresCar.code, octets: apresCar.sortie.length },
      identique: avant.code === 0 && apresCar.code === 0 && avant.sortie.trim() === apresCar.sortie.trim(),
    };
    if (avant.code !== 0) refuser(`le test de caractérisation échoue sur le code d'origine (code ${avant.code})`);
    else if (!verdict.caracterisation.identique) {
      refuser('sortie de caractérisation différente : comportement modifié');
      verdict.caracterisation.extrait_avant = avant.sortie.slice(0, 1500);
      verdict.caracterisation.extrait_apres = apresCar.sortie.slice(0, 1500);
    }
  }

  // 5. Verdict ; un refus supprime l'arbre « après » (retour arrière).
  verdict.verdict = verdict.raisons.length === 0 ? 'acceptée' : 'refusée';
  if (verdict.verdict === 'refusée' && verdict.arbre_apres) {
    // Retirer d'abord la jonction node_modules : `unlink` retire le lien sans toucher la cible (`rm`
    // sans `recursive` la refuse sous Node 24), alors que `git worktree remove` peut la suivre et vider
    // les node_modules du projet. Si la jonction reste, l'arbre est gardé.
    const jonction = path.join(apres, 'node_modules');
    const estLien = await lstat(jonction).then((s) => s.isSymbolicLink(), () => false);
    if (estLien) await unlink(jonction).catch(() => {});
    if (existsSync(jonction) && estLien) {
      console.error(`jonction non retirée, arbre « après » gardé : ${apres}`);
    } else {
      await git(['worktree', 'remove', '--force', apres]).catch(() => {});
      verdict.arbre_apres = null;
    }
  }
  await writeFile(`${patch}.verification.json`, `${JSON.stringify(verdict, null, 2)}\n`, 'utf8');

  console.log(`Correction ${verdict.patch} : ${verdict.verdict.toUpperCase()}`);
  if (verdict.tests) console.log(`  tests avant : ${JSON.stringify(verdict.tests.avant)}\n  tests après : ${JSON.stringify(verdict.tests.apres)}`);
  if (verdict.caracterisation) console.log(`  caractérisation identique : ${verdict.caracterisation.identique}`);
  for (const raison of verdict.raisons) console.log(`  refus : ${raison}`);
  if (verdict.arbre_apres) console.log(`  arbre « après » gardé pour les mesures : ${verdict.arbre_apres}`);
  console.log(`  verdict écrit : ${path.basename(patch)}.verification.json`);
  process.exitCode = verdict.verdict === 'acceptée' ? 0 : 1;
}

await main();
