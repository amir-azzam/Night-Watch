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
  it('points integrated and software GPUs at High performance', () => {
    expect(gpuWarning('Intel(R) UHD Graphics')).toContain('High performance');
    expect(gpuWarning('Google SwiftShader')).toContain('High performance');
  });
  it('stays quiet otherwise', () => {
    expect(gpuWarning('NVIDIA GeForce RTX 4060')).toBe('');
    expect(gpuWarning('Apple M2')).toBe('');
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
