import { fork } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { Agent, request } from 'node:http'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const require = createRequire(import.meta.url)
const timeoutMs = 30_000
const host = '127.0.0.1'
const usage = `Usage : node tools/bench/mesure.mjs --projet json-server|http-server
  --avant <dossier du projet> --apres <dossier corrigé>
  --donnees <base JSON ou dossier à servir> --chemin <chemin HTTP avec sa query>
  [--methode GET|HEAD|DELETE] [--requetes 30] [--chauffe 3] [--statut 200]
  [--entete 'Nom: valeur'] (répétable)

JSON sur stdout. Les deux serveurs tournent successivement sur la boucle locale.
DELETE mesure une seule requête sans chauffe et recharge la base en mémoire pour chaque version.`

function parseOptions() {
  const { values } = parseArgs({ options: {
    projet: { type: 'string' },
    avant: { type: 'string' },
    apres: { type: 'string' },
    donnees: { type: 'string' },
    chemin: { type: 'string' },
    methode: { type: 'string', default: 'GET' },
    requetes: { type: 'string' },
    chauffe: { type: 'string' },
    statut: { type: 'string', default: '200' },
    entete: { type: 'string', multiple: true, default: [] },
    help: { type: 'boolean', short: 'h' },
  } })
  if (values.help) return null

  const { projet, avant, apres, donnees, chemin, methode } = values
  if (!['json-server', 'http-server'].includes(projet) || !avant || !apres || !donnees || !chemin?.startsWith('/')) {
    throw new Error('Indiquer le projet, les deux dossiers, les données et un chemin HTTP commençant par /.')
  }
  if (!['GET', 'HEAD', 'DELETE'].includes(methode)) {
    throw new Error('Méthode attendue : GET, HEAD ou DELETE.')
  }
  const deletion = methode === 'DELETE'
  const requetes = Number(values.requetes ?? (deletion ? 1 : 30))
  const chauffe = Number(values.chauffe ?? (deletion ? 0 : 3))
  const statut = Number(values.statut)
  if (!Number.isSafeInteger(requetes) || requetes < 1 || !Number.isSafeInteger(chauffe) || chauffe < 0) {
    throw new Error('Le nombre de requêtes doit être un entier positif et la chauffe un entier positif ou nul.')
  }
  if (!Number.isInteger(statut) || statut < 200 || statut > 599) {
    throw new Error('Le statut attendu doit être un entier entre 200 et 599.')
  }
  if (deletion && (projet !== 'json-server' || requetes !== 1 || chauffe !== 0)) {
    throw new Error('DELETE est réservé à json-server avec une seule requête et sans chauffe.')
  }

  // Le listing de http-server reproduit l’hôte dans son HTML.
  const entetes = { host }
  for (const header of values.entete) {
    const separator = header.indexOf(':')
    if (separator <= 0) throw new Error(`En-tête invalide : ${header}`)
    entetes[header.slice(0, separator).trim().toLowerCase()] = header.slice(separator + 1).trim()
  }
  return { projet, avant: resolve(avant), apres: resolve(apres), donnees: resolve(donnees), chemin, methode, requetes, chauffe, statut, entetes }
}

async function worker({ projet, dossier, donnees }) {
  let server
  if (projet === 'json-server') {
    const jsonServer = require(join(dossier, 'src/server/index.js'))
    const app = jsonServer.create()
    app.use(jsonServer.defaults({ logger: false, bodyParser: true }))
    app.use(jsonServer.router(JSON.parse(readFileSync(donnees, 'utf8'))))
    server = app.listen(0, host)
  } else {
    const httpServer = require(join(dossier, 'lib/http-server.js'))
    server = httpServer.createServer({ root: donnees }).server
    server.listen(0, host)
  }
  await once(server, 'listening')
  process.on('message', () => {
    process.send({
      rssOctets: process.memoryUsage.rss(),
      picRssDepuisDemarrageOctets: process.resourceUsage().maxRSS * 1024,
    })
  })
  process.send({ port: server.address().port })
}

function receive(child, message) {
  return new Promise((resolveReply, reject) => {
    if (!child.connected) {
      reject(new Error('Le serveur de mesure s’est arrêté.'))
      return
    }
    const timer = setTimeout(() => finish(new Error('Le serveur de mesure ne répond pas.')), timeoutMs)
    const disconnected = () => finish(new Error('Le serveur de mesure s’est arrêté.'))
    const received = (reply) => finish(reply.error && new Error(reply.error), reply)
    function finish(error, reply) {
      clearTimeout(timer)
      child.off('message', received)
      child.off('disconnect', disconnected)
      child.off('error', finish)
      if (error) reject(error)
      else resolveReply(reply)
    }
    child.once('message', received)
    child.once('disconnect', disconnected)
    child.once('error', finish)
    if (message) child.send(message, (error) => { if (error) finish(error) })
  })
}

function sendRequest(port, agent, { chemin, methode, entetes, statut }) {
  return new Promise((resolveResponse, reject) => {
    const req = request({ host, port, path: chemin, method: methode, headers: entetes, agent, signal: AbortSignal.timeout(timeoutMs) }, (res) => {
      let octets = 0
      res.on('data', (chunk) => { octets += chunk.length })
      res.once('error', reject)
      res.once('end', () => {
        if (res.statusCode !== statut) reject(new Error(`${methode} ${chemin} : HTTP ${res.statusCode}, attendu ${statut}.`))
        else resolveResponse(octets)
      })
    })
    req.once('error', reject)
    req.end()
  })
}

async function measure(dossier, options) {
  const { projet, donnees, chauffe, requetes } = options
  const child = fork(fileURLToPath(import.meta.url), ['--worker', JSON.stringify({ projet, dossier, donnees })], {
    execArgv: [],
    stdio: ['ignore', 2, 2, 'ipc'],
  })
  const closed = once(child, 'close').catch(() => {})
  const agent = new Agent({ keepAlive: true })
  try {
    const { port } = await receive(child)
    for (let i = 0; i < chauffe; i++) await sendRequest(port, agent, options)
    const initial = await receive(child, 'memoire')
    let octets = 0
    const start = performance.now()
    for (let i = 0; i < requetes; i++) octets += await sendRequest(port, agent, options)
    const dureeMs = performance.now() - start
    const final = await receive(child, 'memoire')
    return {
      dossier,
      dureeMs,
      requetesHttp: requetes,
      octetsDeReponse: octets,
      rssDebutOctets: initial.rssOctets,
      rssFinOctets: final.rssOctets,
      picRssDepuisDemarrageOctets: final.picRssDepuisDemarrageOctets,
    }
  } finally {
    agent.destroy()
    child.kill()
    await closed
  }
}

async function main() {
  const options = parseOptions()
  if (!options) {
    console.log(usage)
    return
  }
  const { avant, apres, ...scenario } = options
  console.log(JSON.stringify({ scenario, avant: await measure(avant, options), apres: await measure(apres, options) }, null, 2))
}

if (process.send && process.argv[2] === '--worker') {
  try {
    await worker(JSON.parse(process.argv[3]))
  } catch (error) {
    process.send({ error: error.message }, () => process.disconnect())
    process.exitCode = 1
  }
} else {
  try {
    await main()
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
