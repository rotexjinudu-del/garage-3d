export const PAINTS = [
  {
    id: 'matte-black',
    name: 'Matte Black',
    swatch: '#23252c',
    hex: '#1a1b20',
    roughness: 0.54,
    metalness: 0.42,
    env: 1.25
  },
  {
    id: 'jet-black',
    name: 'Jet Black Metallic',
    swatch: '#0b0c10',
    hex: '#0c0d11',
    roughness: 0.14,
    metalness: 0.65,
    env: 1.65
  },
  {
    id: 'chalk',
    name: 'Chalk',
    swatch: '#d6dae0',
    hex: '#cfd4db',
    roughness: 0.20,
    metalness: 0.22,
    env: 1.35
  },
  {
    id: 'gt-silver',
    name: 'GT Silver',
    swatch: '#9ea5b0',
    hex: '#9da4af',
    roughness: 0.22,
    metalness: 0.84,
    env: 1.55
  },
  {
    id: 'carmine',
    name: 'Carmine Red',
    swatch: '#b51422',
    hex: '#96111d',
    roughness: 0.16,
    metalness: 0.55,
    env: 1.55
  },
  {
    id: 'gentian',
    name: 'Gentian Blue',
    swatch: '#1c3f8a',
    hex: '#132d66',
    roughness: 0.16,
    metalness: 0.66,
    env: 1.60
  },
  {
    id: 'racing-green',
    name: 'British Racing Green',
    swatch: '#144d35',
    hex: '#0e3a28',
    roughness: 0.17,
    metalness: 0.58,
    env: 1.55
  }
];

export function getPaintById(id) {
  return PAINTS.find((p) => p.id === id) || PAINTS[0];
}
