import { readFileSync } from 'node:fs';
import { paramProblems } from '../../../../../../cli/lib/mod/commands.mjs';

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const { parameters } = JSON.parse(read('template.json'));
export const checkParams = (params) => paramProblems(parameters, params);

export function content({ strength, hud, stopLine, passengers, looseCargo }, locale) {
  const wetNote = locale === 'zh-CN'
    ? '柏油路 wet grip 数据推算为 0.90，实际雨天效果待验证。'
    : '0.90 inferred from stock tarmac wet-grip data. Verify on your host.';
  return {
    'fxmanifest.lua': "fx_version 'cerulean'\ngame 'gta5'\nclient_script 'grip_config.lua'\nclient_script 'grip_model.lua'\nclient_script 'real_grip.lua'\n",
    'grip_config.lua': `GARealGripConfig = {
  strength = ${strength}, -- 50 to 100, 100 uses the full surface and slip effect
  hud = ${hud === 'on'},
  stopLine = ${stopLine === 'on'},
  passengers = ${passengers === 'on'},
  looseCargo = ${looseCargo === 'on'},
  vanillaWetFactor = 0.90, -- ${wetNote}
  stopKeyLabel = '${locale === 'zh-CN' ? '显示预计停车线' : 'Show projected stop line'}',
}
`,
    'grip_model.lua': read('grip_model.lua'),
    'real_grip.lua': read('real_grip.lua'),
  };
}
