// What `build-web.mjs --slim` keeps: everything offline-manifest.json lists (core, shell, games), the entry files, and
// store/slim-include.json (files the island requests on its default path that the offline manifest does not name).
// Why the include list exists (v25.19, Codex licence-replacements-v1/SLIM-WEBVIEW-V41.md): 21 files returned 404 in a slim
// WebView. Pages publishes all of them; the offline manifest misses them because their address is built at run time
// (a base URL plus a name, or a template string) or because tools/offline-shell.mjs keeps design/ and assets/ art and fonts
// out of the shell scan and no hand-written game list names them. The slim filter trusted the manifest alone.
// Changing the manifest would change what the live site caches on a phone, so the store tooling carries its own list.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SLIM_INCLUDE_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../slim-include.json');
export const SLIM_ENTRY_FILES = Object.freeze(['index.html', 'manifest.webmanifest', 'release.json', 'release.mjs', 'offline-manifest.json', 'credits.html']);

export function readSlimInclude(file = SLIM_INCLUDE_FILE) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!Array.isArray(data.files)) throw new Error('slim-include.json: "files" must be a list');
  for (const rel of data.files) if (typeof rel !== 'string' || !rel || rel.startsWith('/') || rel.split('/').includes('..')) throw new Error(`slim-include.json: bad path ${rel}`);
  return data.files.slice();
}

/** The set of island-relative paths slim keeps (before licence notices, which build-web adds by folder). */
export function slimKeep(manifest, include = []) {
  return new Set([...(manifest.core || []), ...(manifest.shell || []), ...Object.values(manifest.games || {}).flat(), ...SLIM_ENTRY_FILES, ...include].filter(Boolean));
}

/** Include-list paths that are not in the staged island folder (a renamed or unpublished file): the build fails on any. */
export function missingIncludes(root, include) {
  return include.filter((rel) => { try { return !fs.statSync(path.join(root, rel)).isFile(); } catch { return true; } });
}
