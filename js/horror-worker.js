'use strict';
// Pages stamps the game scripts with the commit. Load the worker's dependencies from the same version.
if (!self.FD) {
  const version = new URL(self.location.href).search;
  importScripts(...['engine', 'rules', 'combat', 'grants', 'revisions', 'expansions', 'catalog-relics', 'combos', 'occult', 'rites', 'minds', 'fieldwork', 'terrors', 'accessions', 'deduce', 'ai', 'search', 'content', 'run'].map(name => name + '.js' + version));
}

self.onmessage = ({ data }) => {
  self.postMessage(FD.Run.enemyDecision(data));
};
