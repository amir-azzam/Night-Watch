import { InstancedMesh, Matrix4, Scene } from 'three';
import { expect, it } from 'vitest';
import { ENEMY_TYPES } from '../../shared/types';
import { Horde } from './horde';

it('keeps a point-blank attacker detailed when a single Brute batch saturates', () => {
  const scene = new Scene(), horde = new Horde(scene, () => {});
  const hero = { x: 0, y: 0, ls: 0 };
  const brutes = Array.from({ length: 175 }, (_, i) => ({
    id: i + 1, x: 85 + i % 30, y: 0, kind: ENEMY_TYPES.indexOf('brute'), extra: 100, flags: 0, owner: 0,
  }));
  horde.update(brutes, [hero], [], hero, 1 / 60);
  const attacker = { ...brutes[0], id: 176, kind: ENEMY_TYPES.indexOf('shambler'), x: 13 };
  horde.update([...brutes, attacker], [hero], [], hero, 1 / 60);

  const matrix = new Matrix4();
  let submitted = 0, attackerTriangles = 0, triangles = 0;
  for (const mesh of scene.children) {
    if (!(mesh instanceof InstancedMesh) || !mesh.geometry.hasAttribute('rig')) continue;
    const size = mesh.geometry.attributes.position.count / 3;
    submitted += mesh.count;
    triangles += size * mesh.count;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      if (Math.round(matrix.elements[12] * 100) === attacker.x) attackerTriangles = size;
    }
  }
  expect.soft(attackerTriangles).toBeGreaterThan(2000);
  expect.soft(submitted).toBe(176);
  expect(triangles).toBeLessThanOrEqual(600_000);
});
