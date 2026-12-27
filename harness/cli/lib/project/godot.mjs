// Default bundle. The adapter can also be installed without the Harbor tools.
import { actions } from './native/request.mjs';
import { createGodot } from './godot-adapter.mjs';
import { crossPier, pierEdit } from './harbor.mjs';

export { createGodot };
export const godot = createGodot({ edits: { 'world.pier': pierEdit }, cases: { 'cross-pier': crossPier } });
godot.manifest.commands = Object.keys(actions).map(name => 'godot ' + name);
