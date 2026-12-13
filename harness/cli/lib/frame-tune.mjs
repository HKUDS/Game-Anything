import sharp from 'sharp';

const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const round = (x) => Math.round(x * 1000) / 1000;

// Evaluate the visible part of the subject, so a bright sky or a dark letterbox can't
// dictate its exposure. Measure display-referred sRGB luma on a 0–255 scale.
async function measure(png, bounds) {
  const { data, info: { width, height } } = await sharp(png)
    .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#000' }).toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const x0 = Math.max(0, Math.floor((bounds?.left ?? 0) * width));
  const y0 = Math.max(0, Math.floor((bounds?.top ?? 0) * height));
  const x1 = Math.min(width, Math.ceil((bounds?.right ?? 1) * width));
  const y1 = Math.min(height, Math.ceil((bounds?.bottom ?? 1) * height));
  if (x1 <= x0 || y1 <= y0) return null;
  const hist = new Uint32Array(256);
  const samples = (x1 - x0) * (y1 - y0);
  for (let y = y0; y < y1; y++) {
    for (let i = (y * width + x0) * 3; i < (y * width + x1) * 3; i += 3) {
      hist[Math.round(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2])]++;
    }
  }
  for (let i = 1; i < 256; i++) hist[i] += hist[i - 1];
  const percentile = (p) => hist.findIndex((n) => n >= samples * p);
  return { p10: percentile(0.1), p50: percentile(0.5), p90: percentile(0.9), p98: percentile(0.98),
    blackShare: round(hist[4] / samples), whiteShare: round(1 - hist[249] / samples) };
}

/**
 * Suggest one conservative correction for a camera aimed at the viewport centre.
 * Bounds are projected BEFORE clipping to [0, 1]. The score belongs to the input
 * screenshot. Reproject and recapture after applying changes, retaining only gains.
 */
export async function tuneFrame(png, { exposure = 1, distance = 14, bounds = null } = {}) {
  if (![exposure, distance].every((n) => Number.isFinite(n) && n > 0)) {
    throw new Error('exposure and distance must be positive finite numbers');
  }
  const issues = [];
  let framingLoss = 0, lightLoss = 0, fill = null, margin = null;
  if (bounds !== null) {
    const { left, top, right, bottom } = bounds;
    if (![left, top, right, bottom].every(Number.isFinite) || left >= right || top >= bottom) {
      throw new Error('bounds must describe a nonempty normalized rectangle');
    }
    fill = Math.max(right - left, bottom - top);
    margin = Math.min(left, top, 1 - right, 1 - bottom);
    // Zoom about the optical centre. Constrain both edges, even on an off-axis subject.
    const extent = 1 - 2 * margin;
    if (margin < 0.04 - 1e-9) {
      issues.push('subject-clipped');
      framingLoss = 60 * clamp((0.04 - margin) / 0.54, 0, 1);
      distance = Math.min(32, distance * Math.min(1.4, extent / 0.84));
    } else if (fill < 0.75 - 1e-9) {
      issues.push('subject-small');
      framingLoss = 30 * (1 - fill / 0.75);
      distance = Math.max(11, distance * Math.min(1, Math.max(0.75, fill / 0.82, extent / 0.90)));
    }
  }

  const luma = await measure(png, bounds);
  if (!luma) {
    lightLoss = 40; // A completely invisible subject cannot beat a visible one.
  } else {
    const { p10, p50, p90, p98, whiteShare, blackShare } = luma;
    // Don't normalize the average to middle grey. A night scene with a readable
    // highlight or a bright scene with legible shadow detail should keep its grade.
    // A bright palette dimmed far below its authored exposure can still pass
    // the median check even when no highlights reach the top two thirds.
    const compressed = exposure < 0.5 ? 1 - p98 / 80 : 0;
    const dark = Math.max(0, compressed, Math.min(1 - p50 / 40, 1 - p90 / 64, 1 - p98 / 112));
    const bright = Math.max(0, Math.min((p50 - 210) / 45, (p10 - 155) / 100));
    if (dark > 0) {
      issues.push('underexposed');
      exposure *= 1 + Math.min(0.24, 0.05 + dark * 0.3);
      lightLoss = 32 * dark + 8 * blackShare;
    } else if (bright > 0) {
      issues.push('overexposed');
      exposure *= 1 - Math.min(0.2, 0.04 + bright * 0.25);
      lightLoss = 32 * bright + 8 * whiteShare;
    }
    if (blackShare === 1 || whiteShare === 1) issues.push('blank-frame');
  }
  const metrics = { ...luma, fill: fill === null ? null : round(fill), margin: margin === null ? null : round(margin) };
  return { exposure, distance, issues, metrics, score: round(100 - framingLoss - lightLoss) };
}
