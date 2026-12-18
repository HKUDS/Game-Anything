import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, inflateSync } from 'node:zlib';
import { decodeNbt, TARGET } from '../../../../../../cli/lib/mod/adapters/minecraft-java.mjs';

const SECTOR = 4096;
const decompression = { maxOutputLength: 16 * 1024 * 1024 };

function readChunk(region, slot) {
  const entry = region.readUInt32BE(slot * 4);
  if (!entry) return null;
  const start = (entry >>> 8) * SECTOR;
  const end = start + (entry & 255) * SECTOR;
  if (start < 2 * SECTOR || end > region.length || end <= start) throw new Error('invalid chunk sectors');
  const length = region.readUInt32BE(start);
  if (length < 1 || start + 4 + length > end) throw new Error('invalid chunk length');
  const type = region[start + 4];
  const bytes = region.subarray(start + 5, start + 4 + length);
  if (type === 1) return decodeNbt(gunzipSync(bytes, decompression));
  if (type === 2) return decodeNbt(inflateSync(bytes, decompression));
  if (type === 3) return decodeNbt(bytes);
  throw new Error(`unsupported region compression ${type}; use the default server deflate compression`);
}

function sectionReader({ palette, data }) {
  if (!palette?.length || palette.some((item) => typeof item.Name !== 'string')) throw new Error('invalid block-state palette');
  if (palette.length === 1) return () => palette[0].Name;
  const bits = Math.max(4, Math.ceil(Math.log2(palette.length)));
  const blocksPerLong = Math.floor(64 / bits);
  if (bits > 12 || data?.length !== Math.ceil(4096 / blocksPerLong)) throw new Error('invalid block-state storage length');
  const mask = (1n << BigInt(bits)) - 1n;
  const shifts = Array.from({ length: blocksPerLong }, (_, i) => BigInt(i * bits));
  return (index) => {
    const packed = data[Math.floor(index / blocksPerLong)];
    const state = palette[Number((packed >> shifts[index % blocksPerLong]) & mask)];
    if (!state) throw new Error('block-state index is outside the palette');
    return state.Name;
  };
}

/** Count block IDs in inclusive Overworld bounds in one Java 1.21.1 region. */
export function scanRegion(region, [minX, minY, minZ, maxX, maxY, maxZ]) {
  if (region.length < 2 * SECTOR) throw new Error('truncated region header');
  if (![minX, minY, minZ, maxX, maxY, maxZ].every(Number.isSafeInteger) ||
      minX > maxX || minY > maxY || minZ > maxZ || minY < -64 || maxY > 319) {
    throw new Error('expected ordered integer Overworld bounds with Y from -64 to 319');
  }
  const counts = new Map();
  let blocks = 0;
  let chunks = 0;
  for (let slot = 0; slot < 1024; ++slot) {
    const chunk = readChunk(region, slot);
    if (!chunk || chunk.Status !== 'minecraft:full') continue;
    const x0 = chunk.xPos * 16;
    const z0 = chunk.zPos * 16;
    if (!Number.isSafeInteger(x0) || !Number.isSafeInteger(z0)) throw new Error('invalid chunk coordinates');
    if (x0 > maxX || x0 + 15 < minX || z0 > maxZ || z0 + 15 < minZ) continue;
    if (chunk.DataVersion !== TARGET.dataVersion) throw new Error(`expected DataVersion ${TARGET.dataVersion}, found ${chunk.DataVersion}`);
    ++chunks;
    for (const section of chunk.sections) {
      const y0 = section.Y * 16;
      if (!section.block_states || y0 > maxY || y0 + 15 < minY) continue;
      const blockAt = sectionReader(section.block_states);
      for (let y = Math.max(0, minY - y0); y <= Math.min(15, maxY - y0); ++y) {
        for (let z = Math.max(0, minZ - z0); z <= Math.min(15, maxZ - z0); ++z) {
          for (let x = Math.max(0, minX - x0); x <= Math.min(15, maxX - x0); ++x) {
            const name = blockAt((y * 16 + z) * 16 + x);
            counts.set(name, (counts.get(name) ?? 0) + 1);
            ++blocks;
          }
        }
      }
    }
  }
  return { chunks, blocks, counts: Object.fromEntries([...counts].sort(([a], [b]) => a.localeCompare(b))) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [region, ...coords] = process.argv.slice(2);
  try {
    if (!region || coords.length !== 6) throw new Error('usage: node region-scan.mjs r.X.Z.mca minX minY minZ maxX maxY maxZ');
    console.log(JSON.stringify(scanRegion(readFileSync(region), coords.map(Number)), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
