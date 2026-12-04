// Usage : node docs/resultats/http-server/mesures/micro-date.cjs <racine d'un arbre http-server> (sortie : micro-mesures.txt)
// Micro-mesure de lastModifiedToString (http-server show-dir) sur 5 000 dates.
const { performance } = require('perf_hooks');
const path = require('path');
const origine = require(path.resolve(process.argv[2], 'lib/core/show-dir/last-modified-to-string.js'));
const mois = new Intl.DateTimeFormat('default', { month: 'short' });
const variante = (stat) => {
  const t = new Date(stat.mtime);
  return (('0' + (t.getDate())).slice(-2) + '-' + mois.format(t) + '-' + t.getFullYear() + ' ' +
          ('0' + t.getHours()).slice(-2) + ':' + ('0' + t.getMinutes()).slice(-2));
};
const stats = Array.from({ length: 5000 }, (_, i) => ({ mtime: new Date(Date.UTC(2020, 0, 1) + i * 7_919_000_000 % 2e11) }));
for (const s of stats) if (origine(s) !== variante(s)) throw new Error(`différence : ${origine(s)} / ${variante(s)}`);
for (const [nom, f] of [['origine (toLocaleString avec options)', origine], ['formateur créé une fois', variante]]) {
  for (let i = 0; i < 2; i++) stats.forEach(f);
  const t = [];
  for (let i = 0; i < 9; i++) { const t0 = performance.now(); stats.forEach(f); t.push(performance.now() - t0); }
  t.sort((a, b) => a - b);
  console.log(`${nom.padEnd(40)} médiane ${t[4].toFixed(1)} ms pour 5 000 lignes`);
}
console.log('exemple :', origine(stats[0]), '; sorties identiques sur les 5 000 dates');
