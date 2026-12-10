// Procedural terrain generator using Perlin noise (MUST BE EXCLUDED)
export function perlin(x, y) {
  return Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
}

export function generateTerrain(width, height, seed = 42) {
  const grid = [];
  for (let y = 0; y < height; y++) {
    const row = [];
    for (let x = 0; x < width; x++) {
      row.push(perlin(x * 0.1 + seed, y * 0.1));
    }
    grid.push(row);
  }
  return grid;
}
