import { expect, it } from 'vitest';
import { outsideRoute } from './open';

it('desde afuera solo se abren las pantallas permitidas', () => {
  expect(outsideRoute('gasto')).toBe('#/gasto');
  for (const bad of ['respaldo', '../gasto', 'gasto?x=1', '', undefined, 3]) expect(outsideRoute(bad)).toBeNull();
});
