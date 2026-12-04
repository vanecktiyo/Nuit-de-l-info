// Mesure des fichiers laissés ouverts par http-server quand le client coupe un téléchargement (H5).
//
//   node docs/resultats/http-server/mesures/abandons.mjs --avant <arbre> --apres <arbre>
//        --donnees <dossier servi> --chemin /grand.bin [--abandons 50] [--range bytes=0-]
//        [--retard-stat <ms>]
//
// Chaque version tourne dans son propre processus. Le serveur compte les descripteurs ouverts par
// fs.open dont la fermeture par fs.close n'a pas encore réussi (c'est ce qu'utilise
// fs.createReadStream). Le client lance N téléchargements l'un après l'autre et coupe chacun dès le
// premier paquet reçu, puis demande le compte au serveur, 1 s puis 5 s après le dernier abandon.
// --range : la requête demande une plage (réponse 206). --retard-stat : les rappels de fs.stat sont
// retardés de <ms> côté serveur et le client coupe avant la réponse, pendant ce stat (revue adverse
// de Codex). Sortie : JSON sur stdout.
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { request } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const host = '127.0.0.1';

async function worker({ dossier, donnees, retardStat }) {
  const require = createRequire(import.meta.url);
  const fs = require('fs');
  const ouverts = new Set();
  const { open, close } = fs;
  fs.open = function (...args) {
    const rappel = args.pop();
    return open.call(fs, ...args, (err, fd) => {
      if (!err) ouverts.add(fd);
      rappel(err, fd);
    });
  };
  fs.close = function (fd, rappel) {
    return close.call(fs, fd, (err) => {
      if (!err) ouverts.delete(fd);
      if (rappel) rappel(err);
    });
  };
  if (retardStat) {
    const { stat } = fs;
    fs.stat = function (...args) {
      const rappel = args.pop();
      return stat.call(fs, ...args, (...resultat) => setTimeout(() => rappel(...resultat), retardStat));
    };
  }
  process.noDeprecation = true;
  const httpServer = require(path.join(dossier, 'lib/http-server.js'));
  const server = httpServer.createServer({ root: donnees }).server;
  server.listen(0, host);
  await once(server, 'listening');
  process.on('message', () => process.send({ descripteursOuverts: ouverts.size, rssOctets: process.memoryUsage.rss() }));
  process.send({ port: server.address().port });
}

function couper(port, { chemin, range, retardStat }) {
  return new Promise((resolve, reject) => {
    const headers = range ? { range } : {};
    const attendu = range ? 206 : 200;
    const req = request({ host, port, path: chemin, agent: false, headers }, (res) => {
      if (res.statusCode !== attendu) reject(new Error(`${chemin} : HTTP ${res.statusCode}`));
      res.once('data', () => {
        req.destroy();
        resolve();
      });
    });
    req.once('error', (err) => (req.destroyed ? resolve() : reject(err)));
    req.end();
    if (retardStat) {
      // Coupe pendant le stat retardé, avant toute réponse ; attend la fin du stat côté serveur.
      setTimeout(() => {
        req.destroy();
        setTimeout(resolve, retardStat);
      }, retardStat / 3);
    }
  });
}

async function mesurer(dossier, { donnees, chemin, abandons, range, retardStat }) {
  const enfant = fork(fileURLToPath(import.meta.url), ['--worker', JSON.stringify({ dossier, donnees, retardStat })], { stdio: ['ignore', 2, 2, 'ipc'] });
  try {
    const [{ port }] = await once(enfant, 'message');
    const compter = async () => {
      enfant.send('compte');
      return (await once(enfant, 'message'))[0];
    };
    const debut = await compter();
    for (let i = 0; i < abandons; i++) await couper(port, { chemin, range, retardStat });
    await new Promise((r) => setTimeout(r, 1000)); // laisse le serveur traiter les fermetures
    const fin = await compter();
    await new Promise((r) => setTimeout(r, 4000));
    const fin5s = await compter();
    return {
      dossier: path.relative(process.cwd(), dossier).split(path.sep).join('/'),
      abandons,
      descripteursOuvertsAvant: debut.descripteursOuverts,
      descripteursOuvertsApres: fin.descripteursOuverts,
      descripteursOuvertsApres5s: fin5s.descripteursOuverts,
      rssDebutOctets: debut.rssOctets,
      rssFinOctets: fin.rssOctets,
    };
  } finally {
    enfant.kill();
  }
}

if (process.argv[2] === '--worker') {
  await worker(JSON.parse(process.argv[3]));
} else {
  const { values: o } = parseArgs({ options: {
    avant: { type: 'string' }, apres: { type: 'string' }, donnees: { type: 'string' },
    chemin: { type: 'string' }, abandons: { type: 'string', default: '50' },
    range: { type: 'string' }, 'retard-stat': { type: 'string' },
  } });
  const options = {
    donnees: path.resolve(o.donnees), chemin: o.chemin, abandons: Number(o.abandons),
    range: o.range, retardStat: o['retard-stat'] ? Number(o['retard-stat']) : 0,
  };
  const resultat = {
    date: new Date().toISOString(),
    node: process.version,
    scenario: { chemin: o.chemin, abandons: options.abandons, range: options.range ?? null, retardStatMs: options.retardStat },
    avant: await mesurer(path.resolve(o.avant), options),
    apres: await mesurer(path.resolve(o.apres), options),
  };
  console.log(JSON.stringify(resultat, null, 2));
}
