import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (full.endsWith('.ts')) {
      results.push(full);
    }
  }
  return results;
}

describe('Pure Domain Architecture Boundary', () => {
  it('ensures src/domain has zero imports from three or DOM globals', () => {
    const domainDir = join(process.cwd(), 'src', 'domain');
    const files = collectTsFiles(domainDir);
    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const content = readFileSync(file, 'utf-8');
      expect(content, `${file} must not import three`).not.toMatch(/from\s+['"]three/);
      expect(content, `${file} must not reference window`).not.toMatch(/\bwindow\b/);
      expect(content, `${file} must not reference document`).not.toMatch(/\bdocument\b/);
    }
  });
});
