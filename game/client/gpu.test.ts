import { describe, expect, it, vi } from 'vitest';
import { activeFps, activeGpu, classifyGpu, fpsText, gpuName, gpuWarning, noteFps, noteGpu, readGpu, watchFps } from './gpu';

describe('classifyGpu', () => {
  it.each([
    'ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'Intel(R) Iris(R) Xe Graphics',
    'Intel(R) Arc(TM) Graphics',
    'AMD Radeon(TM) Graphics',
    'AMD Radeon(TM) Vega 8 Graphics',
    'AMD Radeon(TM) RX Vega 10 Graphics',
    'AMD Radeon 860M',
    'AMD Radeon 780M',
  ])('calls %s integrated', (name) => expect(classifyGpu(name)).toBe('integrated'));

  it.each([
    'Google SwiftShader',
    'llvmpipe (LLVM 15.0.7, 256 bits)',
    'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)',
  ])('calls %s software', (name) => expect(classifyGpu(name)).toBe('software'));

  it.each([
    'ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Laptop GPU (0x000028E0) Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'NVIDIA GeForce GTX 860M',
    'AMD Radeon RX 6600',
    'AMD Radeon RX Vega 64',
    'AMD Radeon (TM) RX 580 Graphics',
    'ANGLE (AMD, AMD Radeon (TM) RX 580 Graphics (0x000067DF) Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'AMD Radeon RX 470',
    'AMD Radeon RX 480',
    'AMD Radeon RX 570',
    'AMD Radeon RX 590',
    'Intel(R) Arc(TM) A770 Graphics',
  ])('calls %s discrete', (name) => expect(classifyGpu(name)).toBe('discrete'));

  it('says nothing about a name it does not know', () => expect(classifyGpu('Apple M2')).toBe('unknown'));
});

describe('gpuName', () => {
  it('keeps only the adapter from an ANGLE string', () => {
    expect(gpuName('ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 (0x00002882) Direct3D11 vs_5_0 ps_5_0, D3D11)'))
      .toBe('NVIDIA GeForce RTX 4060');
  });
  it('leaves a plain name alone', () => expect(gpuName('Apple M2')).toBe('Apple M2'));
});

describe('gpuWarning', () => {
  const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';
  const linux = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36';
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36';
  const names = ['Intel(R) UHD Graphics', 'AMD Radeon(TM) Graphics', 'AMD Radeon 860M', 'AMD Radeon 780M', 'Google SwiftShader'];

  it.each(names)('gives %s the Windows steps on Windows', (name) => {
    for (const platform of [windows, 'Win32']) {
      expect(gpuWarning(name, platform)).toContain('Open Windows Settings');
      expect(gpuWarning(name, platform)).toContain('High performance');
    }
  });

  it.each([['Linux', linux], ['macOS', mac], ['Darwin', 'darwin'], ['an unknown platform', '']])(
    'keeps the advice OS neutral on %s',
    (_, platform) => {
      for (const name of names) {
        expect(gpuWarning(name, platform)).toContain('dedicated graphics card in your system or browser graphics settings');
        expect(gpuWarning(name, platform)).not.toContain('Windows');
      }
    },
  );

  it('reads the browser user agent when no platform is given', () => {
    vi.stubGlobal('navigator', { userAgent: windows });
    expect(gpuWarning('Intel(R) UHD Graphics')).toContain('Open Windows Settings');
    vi.stubGlobal('navigator', { userAgent: linux });
    expect(gpuWarning('Intel(R) UHD Graphics')).not.toContain('Windows');
    vi.stubGlobal('navigator', undefined);
    expect(gpuWarning('Intel(R) UHD Graphics')).not.toContain('Windows');
    vi.unstubAllGlobals();
  });

  it('stays quiet otherwise', () => {
    for (const platform of [windows, linux, mac]) {
      expect(gpuWarning('NVIDIA GeForce RTX 4060', platform)).toBe('');
      expect(gpuWarning('AMD Radeon (TM) RX 580 Graphics', platform)).toBe('');
      expect(gpuWarning('AMD Radeon RX 470', platform)).toBe('');
      expect(gpuWarning('Apple M2', platform)).toBe('');
    }
  });
});

describe('readGpu', () => {
  const context = (debug: boolean) => ({
    RENDERER: 1,
    getExtension: () => (debug ? { UNMASKED_RENDERER_WEBGL: 2 } : null),
    getParameter: (p: number) => (p === 2 ? 'Unmasked card' : 'Masked card'),
  });
  it('asks for the unmasked name', () => expect(readGpu(context(true))).toBe('Unmasked card'));
  it('falls back to the plain renderer name', () => expect(readGpu(context(false))).toBe('Masked card'));

  const refuse = () => { throw new Error('blocked'); };
  it.each(['getExtension', 'getParameter'] as const)('gives up quietly when %s throws', (method) => {
    const gl = { ...context(true), [method]: refuse };
    expect(readGpu(gl)).toBeNull();
    expect(() => noteGpu(gl)).not.toThrow();
    expect(activeGpu()).toBe('');
  });
});

describe('the frame rate beside the adapter', () => {
  it('holds the last rate the render loop noted', () => {
    noteFps(58.6);
    expect(activeFps()).toBe(58.6);
    expect(fpsText(activeFps())).toBe('59 FPS');
  });

  it('says nothing before the first frame', () => expect(fpsText(0)).toBe(''));
});

describe('watching the frame rate in an open panel', () => {
  it('redraws while the panel is up and stops once it is gone', () => {
    vi.useFakeTimers();
    const node = { isConnected: true, textContent: '' };
    noteFps(60);
    watchFps(node);
    expect(node.textContent).toBe(' · 60 FPS');
    noteFps(30);
    vi.advanceTimersByTime(500);
    expect(node.textContent).toBe(' · 30 FPS');
    node.isConnected = false;
    vi.advanceTimersByTime(500);
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });

  it('stops the old watch when there is nothing to show', () => {
    vi.useFakeTimers();
    watchFps({ isConnected: true, textContent: '' });
    watchFps(null);
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });
});
