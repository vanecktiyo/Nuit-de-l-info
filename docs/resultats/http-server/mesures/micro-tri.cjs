// Usage : node docs/resultats/http-server/mesures/micro-tri.cjs (sortie : micro-mesures.txt)
// Micro-mesure du tri de la page de dossier de http-server (5 000 entrées [nom, stat]).
const { performance } = require('perf_hooks');
const fs = require('fs');
const prefixes = ['a', 'B', 'é', 'E', 'z', 'Z', 'ä', '_', '1', '10', 'Œuvre', 'oeuvre'];
const stat = fs.statSync(__filename);
const base = Array.from({ length: 5000 }, (_, i) => [`${prefixes[i % prefixes.length]}-${(i * 7919) % 5000}.txt`, stat]);
const collator = new Intl.Collator();
const variantes = {
  'origine : localeCompare sur a.toString()': (l) => l.sort((a, b) => a.toString().localeCompare(b.toString())),
  'patch : collator.compare sur a.toString()': (l) => l.sort((a, b) => collator.compare(a.toString(), b.toString())),
  'clés une fois + localeCompare': (l) => l.map((e) => [e.toString(), e]).sort((a, b) => a[0].localeCompare(b[0])).map((p) => p[1]),
  'clés une fois + collator.compare': (l) => l.map((e) => [e.toString(), e]).sort((a, b) => collator.compare(a[0], b[0])).map((p) => p[1]),
};
const reference = JSON.stringify(variantes['origine : localeCompare sur a.toString()'](base.slice()).map((e) => e[0]));
for (const [nom, f] of Object.entries(variantes)) {
  if (JSON.stringify(f(base.slice()).map((e) => e[0])) !== reference) throw new Error(`ordre différent : ${nom}`);
  for (let i = 0; i < 3; i++) f(base.slice());
  const t = [];
  for (let i = 0; i < 15; i++) { const l = base.slice(); const t0 = performance.now(); f(l); t.push(performance.now() - t0); }
  t.sort((x, y) => x - y);
  console.log(`${nom.padEnd(44)} médiane ${t[7].toFixed(1)} ms`);
}
console.log('locale par défaut :', new Intl.Collator().resolvedOptions().locale, '; ordre identique pour les 4 variantes');
