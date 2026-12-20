import { describe, expect, it } from 'vitest';
import { embedConfig, parseCommand, toOrigin } from '../../src/explorers/embed/EmbedBridge';
import { DESIGN_ASPECT, portraitFov } from '../../src/explorers/worlds/stage';

describe('embed bridge config', () => {
  it('stays off on a normal page', () => {
    expect(embedConfig('', false, '')).toEqual({ enabled: false, hostOrigin: null });
  });
  it('turns on in an iframe and talks only to the referrer origin', () => {
    expect(embedConfig('', true, 'https://amnad.app/kids/play?x=1')).toEqual({ enabled: true, hostOrigin: 'https://amnad.app' });
  });
  it('prefers an explicit host and never falls back to a wildcard', () => {
    expect(embedConfig('?embed=1&host=https://a.example', false, 'https://b.example/')).toEqual({ enabled: true, hostOrigin: 'https://a.example' });
    expect(embedConfig('?embed=1', false, '').hostOrigin).toBeNull();
    expect(embedConfig('?embed=1&host=*', false, '').hostOrigin).toBeNull();
  });
  it('can be switched off inside a frame', () => {
    expect(embedConfig('?embed=0', true, 'https://x.example').enabled).toBe(false);
  });
  it('rejects odd origins', () => {
    expect(toOrigin('javascript:alert(1)')).toBeNull();
    expect(toOrigin('data:text/html,hi')).toBeNull();
    expect(toOrigin('capacitor://localhost')).toBe('capacitor://localhost');
  });
});

describe('embed commands', () => {
  it('accepts only known, well-formed commands', () => {
    expect(parseCommand({ type: 'lew:set-language', language: 'ms' })).toEqual({ type: 'lew:set-language', language: 'ms' });
    expect(parseCommand({ type: 'lew:set-language', language: 'fr' })).toBeNull();
    expect(parseCommand({ type: 'lew:set-muted', muted: 'yes' })).toBeNull();
    expect(parseCommand({ type: 'lew:set-muted', muted: true })).toEqual({ type: 'lew:set-muted', muted: true });
    expect(parseCommand({ type: 'lew:open-url', url: 'https://x' })).toBeNull();
    expect(parseCommand('lew:get-state')).toBeNull();
  });
});

describe('portrait camera framing', () => {
  it('keeps the vertical fov on landscape screens', () => {
    expect(portraitFov(0.78, 16 / 9)).toEqual({ mode: 'vertical', fov: 0.78 });
  });
  it('locks the 4:3 horizontal width on upright screens', () => {
    const f = portraitFov(0.78, 390 / 844);
    expect(f.mode).toBe('horizontal');
    const hAt43 = 2 * Math.atan(Math.tan(0.39) * DESIGN_ASPECT);
    expect(f.fov).toBeCloseTo(hAt43, 6);
  });
});

describe('Blender character files', () => {
  it('each character is one JSON file whose packed geometry covers every mesh', async () => {
    const { readFileSync } = await import('node:fs');
    for (const id of ['biscuit', 'pepper', 'poppy', 'hoot', 'bunbun', 'dottie']) {
      const m = JSON.parse(readFileSync(`public/models/${id}.json`, 'utf8'));
      const bytes = Buffer.from(m.data, 'base64').length;
      expect(m.bin).toBeUndefined();
      expect(m.triangles).toBeGreaterThan(10000);
      for (const n of m.nodes) {
        if (!n.mesh) continue;
        const { vertexCount: vc, indexCount: ic, offset, index32 } = n.mesh;
        expect(offset % 4).toBe(0);
        expect(offset + vc * 19 + ic * (index32 ? 4 : 2)).toBeLessThanOrEqual(bytes);
      }
    }
  });
});
