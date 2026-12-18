/*
 * Vérifie que deux versions de index.html contiennent exactement le même programme JavaScript
 * (même arbre syntaxique : seuls la mise en forme et les commentaires peuvent différer).
 * Utile pour une réorganisation du code qui ne doit rien changer au fonctionnement.
 *
 * Usage : node tests/meme-programme.js ancien/index.html nouveau/index.html
 * Nécessite : npm install acorn (dans tests/).
 */
const fs = require('fs');
const acorn = require('acorn');

const scripts = f => [...fs.readFileSync(f, 'utf8').matchAll(/<script>\n?([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n');
// && et || sont associatifs : a && (b && c) est équivalent à (a && b) && c
const chaine = (n, op) => (n && n.type === 'LogicalExpression' && n.operator === op ? [...chaine(n.left, op), ...chaine(n.right, op)] : [n]);
function normaliser(n) {
  if (n && n.type === 'LogicalExpression' && (n.operator === '&&' || n.operator === '||'))
    return { type: 'Chaine', op: n.operator, items: chaine(n, n.operator).map(normaliser) };
  if (Array.isArray(n)) return n.map(normaliser);
  if (!n || typeof n !== 'object') return n;
  const o = {};
  for (const k of Object.keys(n)) {
    if (['start', 'end', 'loc', 'range'].includes(k) || (k === 'raw' && n.type === 'Literal')) continue;
    o[k] = normaliser(n[k]);
  }
  if (n.type === 'Literal' && (n.value instanceof RegExp || typeof n.value === 'bigint')) o.value = String(n.value);
  return o;
}
const arbre = f => JSON.stringify(normaliser(acorn.parse(scripts(f), { ecmaVersion: 'latest' })));
const [a, b] = process.argv.slice(2).map(arbre);
if (a === b) {
  console.log('Même programme : identique.');
} else {
  let i = 0;
  while (a[i] === b[i]) i++;
  console.log('PROGRAMMES DIFFÉRENTS vers :\n', a.slice(Math.max(0, i - 200), i + 200), '\n---\n', b.slice(Math.max(0, i - 200), i + 200));
  process.exit(1);
}
