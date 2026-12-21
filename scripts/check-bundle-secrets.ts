import fs from 'node:fs';
import path from 'node:path';

function loadEnv(filename: string): Record<string, string> {
  const full = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(full)) return {};
  const map: Record<string, string> = {};
  for (const line of fs.readFileSync(full, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    map[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return map;
}

const staticDir = path.resolve(process.cwd(), '.next', 'static');
if (!fs.existsSync(staticDir)) {
  console.error('ST-06: .next/static not found. Run npm run build first.');
  process.exit(1);
}

const env = { ...loadEnv('.env.local'), ...process.env };
const forbiddenValues = [
  'SUPABASE_SECRET_KEY',
  'VAPID_PRIVATE_KEY',
  'CRON_SECRET',
  env.SUPABASE_SECRET_KEY ?? '',
  env.VAPID_PRIVATE_KEY ?? '',
  env.CRON_SECRET ?? '',
].filter((v) => v.length >= 8);

const secretRegexes = [
  /sb_secret_[A-Za-z0-9_-]{12,}/,
  /eyJhbGciOi[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/,
];

function walk(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else if (/\.(js|mjs|cjs|css|json|txt)$/i.test(entry.name)) files.push(full);
  }
  return files;
}

const hits: string[] = [];
for (const file of walk(staticDir)) {
  const content = fs.readFileSync(file, 'utf8');
  for (const secret of forbiddenValues) {
    if (content.includes(secret)) {
      hits.push(`${path.relative(process.cwd(), file)} contains forbidden pattern (${secret.slice(0, 6)}...)`);
    }
  }
  for (const rx of secretRegexes) {
    if (rx.test(content)) {
      hits.push(`${path.relative(process.cwd(), file)} matches forbidden key pattern ${rx}`);
    }
  }
}

if (hits.length > 0) {
  console.error('ST-06 FAILED:\n' + hits.join('\n'));
  process.exit(1);
}

console.log(`ST-06 PASSED: scanned ${walk(staticDir).length} files in .next/static with 0 secret leaks.`);
