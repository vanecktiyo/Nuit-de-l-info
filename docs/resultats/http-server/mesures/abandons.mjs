// Mesure des fichiers laissés ouverts par http-server quand le client coupe un téléchargement (H5).
//
//   node docs/resultats/http-server/mesures/abandons.mjs --avant <arbre> --apres <arbre>
//        --donnees <dossier servi> --chemin /grand.bin [--abandons 50]
//
// Chaque version tourne dans son propre processus. Le serveur compte les descripteurs ouverts par
// fs.open et pas encore fermés par fs.close (c'est ce qu'utilise fs.createReadStream). Le client lance
// N téléchargements l'un après l'autre et coupe chacun dès le premier paquet reçu, puis demande le
// compte au serveur. Sortie : JSON sur stdout.
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { request } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const host = '127.0.0.1';

async function worker({ dossier, donnees }) {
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
    ouverts.delete(fd);
    return close.call(fs, fd, rappel);
  };
  process.noDeprecation = true;
  const httpServer = require(path.join(dossier, 'lib/http-server.js'));
  const server = httpServer.createServer({ root: donnees }).server;
  server.listen(0, host);
  await once(server, 'listening');
  process.on('message', () => process.send({ descripteursOuverts: ouverts.size, rssOctets: process.memoryUsage.rss() }));
  process.send({ port: server.address().port });
}

function couper(port, chemin) {
  return new Promise((resolve, reject) => {
    const req = request({ host, port, path: chemin, agent: false }, (res) => {
      if (res.statusCode !== 200) reject(new Error(`${chemin} : HTTP ${res.statusCode}`));
      res.once('data', () => {
        req.destroy();
        resolve();
      });
    });
    req.once('error', (err) => (req.destroyed ? resolve() : reject(err)));
    req.end();
  });
}

async function mesurer(dossier, { donnees, chemin, abandons }) {
  const enfant = fork(fileURLToPath(import.meta.url), ['--worker', JSON.stringify({ dossier, donnees })], { stdio: ['ignore', 2, 2, 'ipc'] });
  try {
    const [{ port }] = await once(enfant, 'message');
    const compter = async () => {
      enfant.send('compte');
      return (await once(enfant, 'message'))[0];
    };
    const debut = await compter();
    for (let i = 0; i < abandons; i++) await couper(port, chemin);
    await new Promise((r) => setTimeout(r, 1000)); // laisse le serveur traiter les fermetures
    const fin = await compter();
    return {
      dossier: path.relative(process.cwd(), dossier).split(path.sep).join('/'),
      abandons,
      descripteursOuvertsAvant: debut.descripteursOuverts,
      descripteursOuvertsApres: fin.descripteursOuverts,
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
  } });
  const options = { donnees: path.resolve(o.donnees), chemin: o.chemin, abandons: Number(o.abandons) };
  const resultat = {
    date: new Date().toISOString(),
    node: process.version,
    scenario: { chemin: o.chemin, abandons: options.abandons },
    avant: await mesurer(path.resolve(o.avant), options),
    apres: await mesurer(path.resolve(o.apres), options),
  };
  console.log(JSON.stringify(resultat, null, 2));
}
