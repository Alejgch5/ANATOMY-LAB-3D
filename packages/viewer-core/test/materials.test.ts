import { BoxGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, Plane, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { MaterialStates } from '../src/materials';

const standard = (mesh: Mesh) => mesh.material as MeshStandardMaterial;

describe('MaterialStates', () => {
  it('clona el material de cada malla y deja intacto el original', () => {
    const shared = new MeshStandardMaterial({ color: '#808080' });
    const a = new Mesh(new BoxGeometry(), shared);
    const b = new Mesh(new BoxGeometry(), shared);
    const states = new MaterialStates();
    states.register('A', [a]);
    states.register('B', [b]);
    expect(a.material).not.toBe(shared);
    expect(a.material).not.toBe(b.material);
    states.setHighlight('A', { color: '#ff0000', intensity: 0.5 });
    states.apply();
    expect(standard(a).emissive.getHexString()).toBe('ff0000');
    expect(standard(a).emissiveIntensity).toBe(0.5);
    expect(standard(b).emissive.getHexString()).toBe('000000');
    expect(shared.emissive.getHexString()).toBe('000000');
    expect(states.getHighlight('A')).toEqual({ color: '#ff0000', intensity: 0.5 });
    states.setHighlight('A', null);
    states.apply(['A']);
    expect(standard(a).emissive.getHexString()).toBe('000000');
    expect(standard(a).emissiveIntensity).toBe(1);
    expect(states.getHighlight('A')).toBeNull();
  });

  it('la opacidad activa la transparencia y desactiva la escritura de profundidad', () => {
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    const states = new MaterialStates();
    states.register('A', [mesh]);
    const material = standard(mesh);
    const version = material.version;
    states.setOpacity('A', 0.4);
    states.apply();
    expect(material.opacity).toBeCloseTo(0.4);
    expect(material.transparent).toBe(true);
    expect(material.depthWrite).toBe(false);
    expect(material.version).toBeGreaterThan(version); // cambia el programa del shader
    states.setOpacity('A', 3);
    states.apply();
    expect(material.opacity).toBe(1);
    expect(material.transparent).toBe(false);
    expect(material.depthWrite).toBe(true);
  });

  it('sin color emisivo, el resaltado mezcla el color base', () => {
    const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial({ color: '#000000' }));
    const states = new MaterialStates();
    states.register('A', [mesh]);
    states.setHighlight('A', { color: '#ffffff', intensity: 1 });
    states.apply();
    const material = mesh.material;
    expect(material.color.r).toBeCloseTo(0.5);
    states.setHighlight('A', null);
    states.apply();
    expect(material.color.r).toBe(0);
  });

  it('aplica planos de corte y la opacidad del contexto', () => {
    const structure = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    const context = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    const states = new MaterialStates();
    states.register('A', [structure]);
    states.registerContext([context]);
    states.registerContext([context]); // registrar de nuevo no vuelve a clonar
    const plane = new Plane(new Vector3(1, 0, 0), 0);
    states.setPlanes([plane]);
    states.setContextOpacity(0.5);
    states.apply();
    expect(standard(structure).clippingPlanes).toEqual([plane]);
    expect(standard(context).clippingPlanes).toEqual([plane]);
    expect(standard(context).opacity).toBeCloseTo(0.5);
    states.setPlanes([]);
    states.apply(['A']); // solo la estructura A
    expect(standard(structure).clippingPlanes).toBeNull();
    expect(standard(context).clippingPlanes).toEqual([plane]);
  });

  it('admite varios materiales por malla y respeta la transparencia de origen', () => {
    const glass = new MeshStandardMaterial({ transparent: true, opacity: 0.5 });
    const mesh = new Mesh(new BoxGeometry(), [new MeshStandardMaterial(), glass]);
    const states = new MaterialStates();
    states.register('A', [mesh]);
    states.register('A', [mesh]);
    states.apply();
    const [first, second] = mesh.material;
    expect(first?.transparent).toBe(false);
    expect(second?.transparent).toBe(true);
    expect(second?.opacity).toBeCloseTo(0.5);
    states.setOpacity('A', 0.5);
    states.apply();
    expect(second?.opacity).toBeCloseTo(0.25);
  });

  it('reset devuelve los materiales originales y libera las copias', () => {
    const original = new MeshStandardMaterial();
    const mesh = new Mesh(new BoxGeometry(), original);
    const states = new MaterialStates();
    states.register('A', [mesh]);
    const dispose = vi.spyOn(standard(mesh), 'dispose');
    states.reset();
    expect(mesh.material).toBe(original);
    expect(dispose).toHaveBeenCalled();
    states.reset();
    states.apply();
    expect(mesh.material).toBe(original);
  });
});
