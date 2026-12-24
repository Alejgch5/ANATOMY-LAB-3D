import { afterEach, describe, expect, it, vi } from 'vitest';

import { canCompileWasm } from '../src/adapters/gltf';

describe('canCompileWasm', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sí, donde WebAssembly compila (el caso normal)', () => {
    expect(canCompileWasm()).toBe(true);
  });

  it('no, si la página lo prohíbe (CSP sin wasm-unsafe-eval): Draco usará JavaScript', () => {
    vi.spyOn(WebAssembly, 'Module').mockImplementation(() => {
      throw new WebAssembly.CompileError('Refused to compile WebAssembly (CSP)');
    });
    expect(canCompileWasm()).toBe(false);
  });
});
