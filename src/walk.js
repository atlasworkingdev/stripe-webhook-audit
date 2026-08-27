import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';

const IGNORED_DIRS = new Set([
  'node_modules', '.git', '.next', '.nuxt', '.svelte-kit', '.vercel', '.netlify',
  'dist', 'build', 'out', 'coverage', '.turbo', '.cache', 'vendor', '.venv', 'venv', '__pycache__',
]);

const SOURCE_EXTENSIONS = new Set([
  '.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts', '.vue', '.svelte', '.astro', '.py',
]);

const MAX_FILE_SIZE = 1024 * 1024; // 1 MB

/**
 * Recursively collects source files under `root`.
 * Returns [{ path, relPath, content }].
 */
export function collectSourceFiles(root) {
  const files = [];
  const stack = [root];

  while (stack.length > 0) {
    const dir = stack.pop();
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) stack.push(fullPath);
        continue;
      }
      if (!entry.isFile() || !SOURCE_EXTENSIONS.has(extname(entry.name))) continue;

      try {
        if (statSync(fullPath).size > MAX_FILE_SIZE) continue;
        files.push({
          path: fullPath,
          relPath: relative(root, fullPath).split('\\').join('/'),
          content: readFileSync(fullPath, 'utf8'),
        });
      } catch {
        // unreadable file: skip it
      }
    }
  }

  return files.sort((a, b) => a.relPath.localeCompare(b.relPath));
}
