'use strict';
/* Bundle index.html, css and js into one self-contained HTML body fragment
 * (no doctype/html/head/body wrapper), for hosting as a single page.
 * Usage: node tools/build-artifact.js [out-file]   (default: dist/none-of-us-may-wake.html)
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = process.argv[2] || path.join(root, 'dist', 'none-of-us-may-wake.html');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function between(a, b) {
  const i = html.indexOf(a), j = html.indexOf(b);
  if (i < 0 || j < 0) throw new Error('Missing marker ' + a + ' or ' + b);
  return html.slice(i + a.length, j);
}

let page = between('<!-- artifact:start -->', '<!-- artifact:end-head -->') +
           between('<!-- artifact:body -->', '<!-- artifact:end -->');

page = page.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, href) =>
  '<style>\n' + fs.readFileSync(path.join(root, href), 'utf8') + '</style>');
// The bundle has no sibling files. Include the worker and its dependencies so it can start from a Blob.
const workerSources = ['engine', 'rules', 'combat', 'grants', 'revisions', 'expansions', 'catalog-relics', 'combos', 'occult', 'rites', 'minds', 'fieldwork', 'terrors', 'accessions', 'deduce', 'ai', 'search', 'content', 'run', 'horror-worker'];
const worker = workerSources.map(name => fs.readFileSync(path.join(root, 'js', name + '.js'), 'utf8')).join('\n');
const workerScript = '<script type="application/json" id="horror-worker-source">' +
  JSON.stringify(worker).replace(/</g, '\\u003c') + '</script>';
page = page.replace(/<script src="([^"]+)"><\/script>/g, (_, src) =>
  (src === 'js/ui.js' ? workerScript : '') + '<script>\n' + fs.readFileSync(path.join(root, src), 'utf8') + '</script>');

// The fragment declares its own encoding: opened from file:// with none, the browser guesses from the first bytes it
// reads (all ASCII for 40 KB) and now and then takes it for windows-1252, garbling every middle dot and arrow.
page = '<meta charset="utf-8">\n' + page.trim();

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, page + '\n');
console.log('Wrote ' + out + ' (' + Math.round(page.length / 1024) + ' KB)');
