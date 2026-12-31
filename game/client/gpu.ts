export type GpuKind = 'integrated' | 'software' | 'discrete' | 'unknown';

const SOFTWARE = /swiftshader|llvmpipe|microsoft basic/i;
const DISCRETE = /\b(rtx|gtx)\b|\brx ?(\d{3,4}|vega (56|64))|\barc\b.*\b[ab]\d{3}m?\b/i;
const INTEGRATED = /intel|uhd|iris|radeon.*graphics|vega|860m|780m/i;

export function classifyGpu(name: string): GpuKind {
  if (SOFTWARE.test(name)) return 'software';
  if (DISCRETE.test(name)) return 'discrete';
  return INTEGRATED.test(name) ? 'integrated' : 'unknown';
}

/** Chromium wraps the adapter as "ANGLE (vendor, adapter, driver)". */
export function gpuName(raw: string) {
  const adapter = /^ANGLE \([^,]+, (.+), [^,]+\)$/.exec(raw)?.[1] ?? raw;
  return adapter.replace(/ \(0x[0-9a-f]+\)| Direct3D.*$/gi, '');
}

const WINDOWS = /windows|^win(32|64)$/i;
const WINDOWS_STEPS = 'Open Windows Settings, System, Display, Graphics, pick your browser, choose High performance, then restart the browser.';
const OTHER_STEPS = 'Switch your browser to the dedicated graphics card in your system or browser graphics settings, then restart the browser.';

export function gpuWarning(raw: string, platform = globalThis.navigator?.userAgent ?? '') {
  const steps = WINDOWS.test(platform) ? WINDOWS_STEPS : OTHER_STEPS;
  switch (classifyGpu(raw)) {
    case 'integrated': return `Integrated graphics in use. If this PC has a second graphics card: ${steps}`;
    case 'software': return `No graphics card in use. Turn on hardware acceleration in your browser settings. ${steps}`;
    default: return '';
  }
}

interface GpuContext {
  readonly RENDERER: number;
  getExtension(name: 'WEBGL_debug_renderer_info'): { UNMASKED_RENDERER_WEBGL: number } | null;
  getParameter(name: number): unknown;
}

export function readGpu(gl: GpuContext) {
  try {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
  } catch {
    return null;
  }
}

let active = '';
export const noteGpu = (gl: GpuContext) => { active = readGpu(gl) ?? ''; };
export const activeGpu = () => active;

let fps = 0;
export const noteFps = (rate: number) => { fps = rate; };
export const activeFps = () => fps;
export const fpsText = (rate: number) => (rate > 0 ? `${Math.round(rate)} FPS` : '');

let fpsTimer: ReturnType<typeof setInterval> | undefined;
export function watchFps(node: { textContent: string | null; readonly isConnected: boolean } | null) {
  clearInterval(fpsTimer);
  if (!node) return;
  const draw = () => {
    if (!node.isConnected) return clearInterval(fpsTimer);
    const rate = fpsText(fps);
    node.textContent = rate && ` · ${rate}`;
  };
  draw();
  fpsTimer = setInterval(draw, 500);
}
