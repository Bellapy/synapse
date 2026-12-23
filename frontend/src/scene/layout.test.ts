import { describe, expect, it } from 'vitest';
import { placeNodes } from './layout';

const nodes = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
const edges = [{ source: 'a', target: 'b' }, { source: 'a', target: 'c' }];

describe('placeNodes', () => {
  it('coloca a primeira ideia no centro', () => {
    expect(placeNodes(new Map(), nodes, edges).get('a')).toMatchObject({ x: 0.5, y: 0.5, z: 0 });
  });

  it('não move quem já estava no mapa e brota as novas perto da origem', () => {
    const first = placeNodes(new Map(), nodes, edges);
    const grown = placeNodes(first, [...nodes, { id: 'd' }], [...edges, { source: 'b', target: 'd' }]);
    expect(grown.get('b')).toEqual(first.get('b'));
    expect(grown.get('d')?.parent).toBe('b');
  });

  it('esquece ideias que saíram do mapa', () => {
    const first = placeNodes(new Map(), nodes, edges);
    expect(placeNodes(first, [{ id: 'z' }], []).get('z')).toMatchObject({ x: 0.5, y: 0.5 });
  });
});
