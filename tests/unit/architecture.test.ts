import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();

function listTsFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listTsFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

describe('ST-* static & architecture guards', () => {
  it('ST-01: src/domain/** stays completely pure (no Next, Supabase, React, DOM or infra imports)', () => {
    const files = listTsFiles(path.join(ROOT, 'src/domain'));
    expect(files.length).toBeGreaterThan(0);
    const forbiddenImports = [
      /from\s+['"]next(\/[^'"]*)?['"]/,
      /from\s+['"]@supabase\//,
      /from\s+['"]react(-dom)?(\/[^'"]*)?['"]/,
      /from\s+['"]idb-keyval['"]/,
      /from\s+['"]web-push['"]/,
      /from\s+['"]@\/(server|lib|app|components)\//,
    ];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const rx of forbiddenImports) {
        expect(content, `${file} matched forbidden import ${rx}`).not.toMatch(rx);
      }
      expect(content, `${file} references window`).not.toMatch(/\bwindow\./);
      expect(content, `${file} references document`).not.toMatch(/\bdocument\./);
    }
  });

  it('ST-02: src/domain/** never calls Date.now() or new Date() without arguments', () => {
    const files = listTsFiles(path.join(ROOT, 'src/domain'));
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content, `${file} calls Date.now()`).not.toMatch(/\bDate\.now\s*\(/);
      expect(content, `${file} calls new Date()`).not.toMatch(/\bnew\s+Date\s*\(\s*\)/);
    }
  });

  it('ST-04: src/app/** never exports runtime = "edge"', () => {
    const files = listTsFiles(path.join(ROOT, 'src/app'));
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content, `${file} uses deprecated edge runtime`).not.toMatch(
        /export\s+const\s+runtime\s*=\s*['"]edge['"]/
      );
    }
  });

  it('ST-05: 0006_library_seed.sql stays byte-for-byte in sync with TS library & sports', () => {
    const output = execFileSync(
      process.execPath,
      [path.join(ROOT, 'node_modules/tsx/dist/cli.mjs'), path.join(ROOT, 'scripts/gen-exercise-seed.ts'), '--check'],
      { encoding: 'utf8' }
    );
    expect(output).toContain('in sync');
  });
});
