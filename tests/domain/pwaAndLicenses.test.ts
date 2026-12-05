import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(process.cwd());

describe('Stage E-M2 & E-M3 Release Readiness (Licenses & PWA)', () => {
  it('provides THIRD_PARTY_LICENSES.md documenting Three.js MIT and procedural asset audit', () => {
    const licensePath = resolve(ROOT, 'THIRD_PARTY_LICENSES.md');
    expect(existsSync(licensePath)).toBe(true);
    const body = readFileSync(licensePath, 'utf-8');
    expect(body).toContain('three');
    expect(body).toContain('MIT License');
    expect(body).toContain('PixelTextures.ts');
    expect(body).toContain('SoundEffects.ts');
  });

  it('provides valid PWA manifest, offline Service Worker, and pixel-art app icons', () => {
    const manifestPath = resolve(ROOT, 'public/manifest.webmanifest');
    expect(existsSync(manifestPath)).toBe(true);
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as {
      short_name: string;
      display: string;
      orientation: string;
      icons: Array<{ src: string; sizes: string }>;
    };
    expect(manifest.short_name).toBe('Grimcast');
    expect(manifest.display).toBe('standalone');
    expect(manifest.orientation).toBe('landscape');
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);

    expect(existsSync(resolve(ROOT, 'public/sw.js'))).toBe(true);
    expect(existsSync(resolve(ROOT, 'public/favicon.svg'))).toBe(true);
    expect(existsSync(resolve(ROOT, 'public/icon-192.png'))).toBe(true);
    expect(existsSync(resolve(ROOT, 'public/icon-512.png'))).toBe(true);
    expect(existsSync(resolve(ROOT, 'public/apple-touch-icon.png'))).toBe(true);
  });
});
