import { readFileSync } from 'node:fs';

const paths = ['RealSoil.csproj', 'ModEntry.cs', 'SoilModel.cs', 'CropProfiles.cs', 'i18n/default.json', 'i18n/zh.json'];
const strength = { min: 50, max: 150 };
const keys = ['F6', 'F7', 'F8', 'F9'];

export function checkParams(params) {
  const problems = [];
  if (!Number.isInteger(params?.strength) || params.strength < strength.min || params.strength > strength.max) {
    problems.push('strength must be an integer from 50 to 150');
  }
  if (!keys.includes(params?.overlayKey)) problems.push('overlayKey must be F6, F7, F8 or F9');
  return problems;
}

export function content(params, locale) {
  const problems = checkParams(params);
  if (problems.length) throw new Error(problems.join('; '));
  return {
    description: locale === 'zh-CN' ? '每块农田都有自己的氮、磷、钾，分别影响生长、产量和星级。' : 'Tile-by-tile nitrogen, phosphorus and potassium affect growth, yield and crop quality.',
    sources: {
      ...Object.fromEntries(paths.map((name) => [name, readFileSync(new URL(name, import.meta.url), 'utf8')])),
      'config.json': JSON.stringify({ Strength: params.strength, OverlayKey: params.overlayKey }, null, 2) + '\n',
    },
  };
}
