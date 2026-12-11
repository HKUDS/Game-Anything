import { UsageError } from './runtime.mjs';

// Flags ending in "=" take a value, and those ending in "*" take a value each time they repeat.
// The two optional-value flags keep the published "yes" spelling and also work as switches.
const diagnostic = 'json only= policy-concurrency=';
const review = 'host= model= run trusted-package builder= out= finish=';
const roles = 'host= model= run trusted-package phase= evidence=';
const judge = 'judge-plan= judge-host= judge-model= judge-ballots= judge-timeout= allow-same-judge-model out= json';
export const commands = {
  help: ['', 'Show commands and usage.', 'all'],
  where: ['', 'Print the installed harness directory.', ''],
  init: ['<dir>', 'Create a game from a template, or add a template to a game with an approved style. Use --style none for project art with engine starters and supported genre templates. Some genres require a pack. Omit --style to use the genre theme.',
    'id= title= engine= template= theme= title-zh= style= style-overrides= adopt realtime'],
  styles: ['', 'List, check, compare or select style packs.', 'list serve check question deal match= lang= out= engine= gallery= json',
    'Gallery assets use cached pins or HTTPS when a pin is unavailable.'],
  'style refresh': ['<dir>', 'Refresh a package’s installed style manifest.', ''],
  team: ['<dir>', 'Inspect the studio team or prepare a plan from a profile.', 'profile= plan lang= json'],
  serve: ['<dir>', 'Print a local play URL with an in-game ZIP export button. Use --raw to serve a directory without loading a game manifest.',
    'raw', '`Node.js` and the package files. Browse the printed URL locally.'],
  edit: ['<dir>', 'Open the local content editor.', ''],
  'content check': ['<dir>', 'Validate authored levels and content packs.', 'json'],
  checkpoint: ['<dir> style|greybox', 'Show the style mock-up or the two-minute playtest and record the exact review verdict.',
    'target-set= still= revision= verdict= note= json'],
  verify: ['<dir>', 'Run six player-facing checks and spec. Portfolio adds catalogue requirements. A subset writes a separate report.',
    diagnostic + ' details path-shots profile= level= standalone-root= milestone= firstlook-provider= trusted-package evidence-dir=',
    'Install the browser selected by ga doctor <dir>. A portfolio listing also needs play-first acceptance.'],
  trust: ['<dir>', 'Approve reviewed local policies for verification, list their hashes or revoke an approval.',
    'policy= list revoke', 'Review the policy and its dependencies before granting access.'],
  validate: ['<dir>', 'Check launch, rendering, inputs and basic play.', diagnostic],
  playtest: ['<dir>', 'Measure outcomes, difficulty, rule fidelity and dominant strategies.', diagnostic],
  'playtest-summary': ['<session.json>', 'Summarize a first-play diagnostic session.', ''],
  'spec-check': ['<dir>', 'Check the requirements contract. --lint only reads the contract.', diagnostic + ' lint'],
  shots: ['<dir>', 'Capture a winning path or a fallback losing run.', '', 'Install the package’s browser.'],
  'build-id': ['<dir>', 'Print playable identity for an evidence record.', ''],
  replay: ['<dir> <file>', 'Replay an evaluator-only browser or parity divergence file.', '', 'Install the package’s browser.'],
  env: ['<dir>', 'Serve the environment over JSON Lines or loopback HTTP. --http 0 picks a port.', 'http=', '`Node.js` and headless game rules.'],
  arena: ['<dir>', 'Evaluate policies on fixed seeds or a named split. Policy file paths are relative to the shell.',
    'policies= checkpoints= seeds= n= split= scenario= difficulty= offset= trace= ladder= model-timeout='],
  window: ['<dir>', 'Find tasks within the 20–80% success window.', 'policy= opponent= n= split= scenario= serve-count= rating='],
  evolve: ['<dir>', 'Revise policies against disjoint training and selection tasks.',
    'champion= reviser= out= generations= n= train-n= difficulty= scenario= model-timeout= selection-offset= selection-split= checkpoints='],
  runcard: ['[<dir>]', 'Export the run card and evaluation evidence.',
    'out= policies= seeds= n= capability= difficulty= scenario= private split= evidence= window-policy= window-n='],
  wrap: ['<dir>', 'Probe an existing browser game or adapt it for agents.', 'out= adapter= probe'],
  record: ['<dir>', 'Record a played run and contact sheet.',
    'json seed= round= losing refs= ceremony-step= ffmpeg= serial trusted-input tick-ms= audio-evidence= channel= evidence-dir=',
    'Install the package’s browser. `ffmpeg` produces MP4.'],
  pack: ['<dir>', 'Compose localized store covers and optionally capture a gameplay GIF.\nga pack <dir> [--gif <steps.mjs> --from s --to s]',
    'json gif= from= to= seed= lang= size= fps= skip-covers keyart no-run ref= registry-cover',
    'Prepare store/keyart-{16x9,3x4}.png. Outputs include store/cover-16x9.<locale>.webp, portrait covers and an optional GIF. Install the package’s browser before composing or recording.'],
  export: ['[<dir>]', 'Export a playable ZIP. With --share, deploy to Netlify and print a public play URL with a ZIP download button.',
    'out= share json',
    'Defaults to the current game and writes <game-id>.zip in the current directory. Requires zip, unzip and Playwright Chromium. For --share, set NETLIFY_SITE_ID and NETLIFY_AUTH_TOKEN. Rerun --share with the same output path to retry sharing an identical build.'],
  showcase: ['<plan.json>', 'Build a storefront page and media.', 'out= game= ffmpeg= browser-only',
    'Install `ffmpeg` for encoded video or pass --browser-only.'],
  doctor: ['[<dir>]', 'Check the current workspace, package browser and installed host entries.', 'host= require-browser json'],
  'registry check': ['[<root>]', 'Validate community or local preview listings.', 'registry= standalone-root= evidence-root= preview? json',
    'Stage a pinned standalone source with the community verifier before checking it.'],
  hub: ['', 'Serve the workspace catalogue and isolated game origins.', 'root= standalone-root= preview-registry=',
    'Local preview uses loopback. Stage pinned standalone sources before listing them.'],
  'assets lines': ['', 'Show code, open and generated asset availability.', ''],
  'assets check': ['[<dir>]', 'Check provenance for every shipped asset.', ''],
  'assets fetch': ['<url> [<dir>]', 'Download an open-licence asset and record its provenance.', 'license= author= out= kind= source-url=',
    'Requires HTTPS access to the source and its licence and author.'],
  'assets import': ['<dir> <source>', 'Convert local art, a model or audio with provenance.',
    'kind= recipe= grid= name= license= author= source-url= source-kind= rights-holder= authorization-evidence= scope= from-gen anchor derived-from= provider= prompt= terms-url= at= json',
    'Audio conversion requires `ffmpeg`.'],
  'assets gen': ['[<dir>]', 'Generate one opted-in asset with a configured provider.', 'provider= prompt= out= kind= derived-from= image= param* yes?',
    'Pass provider settings as --param name=value; ga assets providers lists each provider, its key and its parameters.'],
  'assets providers': ['', 'List the generation providers, the media each makes, its key and its parameters.', 'json',
    'Add a provider by putting its file in a GA_PROVIDER_PATH folder.'],
  'art recipes': ['', 'List the generated-art recipes (cast, props, backdrop, keyart …).', ''],
  'art bible': ['[<dir>]', 'Write or check the game’s art bible: its own look, specific and not a repeat.', ''],
  'art prompt': ['<dir> <recipe>', 'Build an image-generation prompt from the art bible and a recipe.', 'items= item= scene= zone= cols= rows= name='],
  'art gen': ['<dir>', 'Generate one image from a saved prompt with the person’s own key (for hosts without an image tool).', 'as= provider= yes?'],
  'art tier': ['<dir>', 'Show which art, 3D and audio routes this machine can run: code only, open assets, local models or paid keys.', 'json?'],
  'art search': ['<dir> "<query>"', 'Search open-licence assets (images, textures, HDRIs, models, sounds) before generating anything.', 'kind= limit='],
  'art use': ['<dir> <id>', 'Download a searched asset, record it in the ledger and credit it in THIRD_PARTY_NOTICES.md.', 'out= kind='],
  'art make': ['<dir> <kind>', 'Cut out an image here; make images, 3D models, sound, voice or music with a local model or tool, or with the person’s own Meshy, Tripo or ElevenLabs key.', 'as= image= prompt= text= voice= seconds= rig= animations= provider= yes?'],
  'art add': ['<dir> <image>', 'Add a generated image: key and cut a sheet into sprites, record its prompt and link it to the key art.', 'as= provider= grid= names='],
  'art-shots': ['<dir>', 'Capture a fixed art-review shot set.', 'round= all'],
  'art-board': ['<dir>', 'Build the local art review board.', ''],
  'art-check': ['<dir>', 'Check asset provenance and visual evidence.', diagnostic],
  'blind-pack': ['<dir>', 'Prepare an isolated normal-play review.', 'out='],
  'blind-import': ['<pack> <dir>', 'Import the bound playtest and screenshots.', ''],
  judge: ['<dir>', 'Compare the current build with reference stills.', judge],
  'judge calibrate': ['', 'Prepare or score a reference calibration.', judge + ' judge-evidence-root='],
  publish: ['<dir>', 'Register a portfolio submission or use --preview for a local listing.',
    'registry= level= preview? standalone-root= evidence-root=', 'Release evidence defaults to .ga-tmp/release-evidence/<id> beside registry.json.'],
  ...Object.fromEntries(['review', 'art-review', 'blind'].map((kind) => [`session ${kind}`,
    ['[<dir>]', 'Prepare or import an independent review.', review]])),
  'session role': ['<dir>', 'Prepare a studio role session.', roles],
  'mod match': ['<request.json>', 'Find always-on enhancements for a game the player owns.', 'json'],
  'mod init': ['<request.json> <dir>', 'Create a workspace for an always-on enhancement mod.', 'template= id= json'],
  'mod remix': ['<request.json> <mod-folder-or-zip> <dir>', 'Combine an enhancement with a mod the player already uses.', 'template= id= json', 'Requires the `unzip` command for a ZIP.'],
  'mod plan': ['<dir>', 'Check the request, knowledge rules, plan and template parameters.', 'json'],
  'mod build': ['<dir>', 'Build the package for the plan.', 'compiled-dll= json', 'Use --compiled-dll <file> to package a tester-built Stardew Valley assembly. Requires the `zip` command.'],
  'mod verify': ['<dir>', 'Check the latest package and its in-game record. Exit 1 until a run in the real game passes.', 'json',
    'Requires the `unzip` command.'],
  'mod release': ['<dir>', 'Copy the latest package into mod-releases/ for GameHub downloads.', 'preview? into= json',
    'Without --preview the in-game run must have passed. --preview lists a build still awaiting that run as untested.'],
};

const parents = new Set(['style', 'content', 'registry', 'assets', 'art', 'session', 'mod']);
const minOptional = (usage) => usage.split(' ').filter((word) => word.startsWith('<') || word.includes('|')).length;
const maxPositionals = (usage) => usage.split(' ').filter(Boolean).length;

export function renderHelp(key, roleIds = [], all = false) {
  if (!key || key === 'help') {
    return ['ga <command> [--help]', '', ...Object.entries(commands)
      .filter(([name]) => name !== 'session role' && (!all || name !== 'help')).map(([name, [usage, description]]) => all
        ? renderHelp(name, roleIds) + '\n' : `  ${name} ${usage}   ${description}`),
      '', `Studio roles: ${roleIds.join(', ')}`, 'Use ga <command> --help for flags and prerequisites.'].join('\n');
  }
  if (parents.has(key)) {
    const actions = Object.keys(commands).filter((name) => name.startsWith(key + ' '))
      .map((name) => name.slice(key.length + 1)).filter((name) => name !== 'role');
    if (key === 'session') actions.push(...roleIds);
    return `ga ${key} <${actions.join('|')}> --help`;
  }
  const [usage, description, flags, prerequisites] = commands[key];
  const options = flags.split(' ').filter(Boolean).map((flag) => '--' + flag.replace(/=$/, ' <value>').replace(/\*$/, ' <value> (repeatable)').replace(/\?$/, ' [yes]'));
  return [`ga ${key} ${usage}`.trimEnd(), description,
    options.length && `Options: ${options.join(', ')}`, prerequisites].filter(Boolean).join('\n');
}

export function readCommand(argv, roleIds = []) {
  const [command, ...rest] = argv;
  if (!command || ['--help', '-h'].includes(command)) return { help: renderHelp(null, roleIds) };
  const nested = parents.has(command) || (command === 'judge' && rest[0] === 'calibrate');
  const action = nested ? rest[0] : null;
  if (parents.has(command) && (!action || ['--help', '-h'].includes(action))) {
    if (action) return { help: renderHelp(command, roleIds) };
    throw new UsageError(renderHelp(command, roleIds));
  }
  const key = command === 'session' && roleIds.includes(action) ? 'session role' : nested ? `${command} ${action}` : command;
  const [usage, , flags] = commands[key] ?? [];
  if (!Object.hasOwn(commands, key) || (key === 'session role' && !roleIds.includes(action))) {
    throw new UsageError(nested ? `unknown ${command} operation "${action}"` : `unknown command "${command}"`);
  }
  const tokens = nested ? rest.slice(1) : rest;
  if (tokens.includes('--help') || tokens.includes('-h')) return { help: renderHelp(key, roleIds).replace('session role', `session ${action}`) };
  const args = { _: [command, ...(action ? [action] : [])] };
  const allowed = new Map(flags.split(' ').filter(Boolean).map((flag) => [flag.replace(/[=?*]$/, ''), flag.at(-1)]));
  const positionals = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (!token.startsWith('-')) {
      positionals.push(token);
      continue;
    }
    const [rawFlag, inline] = token.split(/=(.*)/s);
    const flag = rawFlag.slice(2);
    if (rawFlag === '--legacy') throw new UsageError('--legacy has been removed. Use ga verify <dir> or add --profile portfolio for catalogue verification.');
    if (!rawFlag.startsWith('--') || !allowed.has(flag)) throw new UsageError(`unknown flag "${rawFlag}" for ga ${key}`);
    const mode = allowed.get(flag);
    if (mode === '=' || mode === '*') {
      if (inline === undefined && (!tokens[i + 1] || tokens[i + 1].startsWith('--'))) throw new UsageError(`${rawFlag} requires a value`);
      const value = inline ?? tokens[++i];
      if (!value) throw new UsageError(`${rawFlag} requires a value`);
      args[flag] = mode === '*' ? [...(args[flag] ?? []), value] : value;
    } else if (mode === '?') {
      if (inline !== undefined && inline !== 'yes') throw new UsageError(`${rawFlag} expects yes`);
      if (inline === undefined && tokens[i + 1] === 'yes') i++;
      args[flag] = true;
    } else {
      if (inline !== undefined) throw new UsageError(`${rawFlag} does not take a value`);
      args[flag] = true;
    }
  }
  const max = maxPositionals(usage);
  if (positionals.length > max) throw new UsageError(`unexpected argument "${positionals[max]}" for ga ${key}`);
  if (positionals.length < minOptional(usage)) throw new UsageError(renderHelp(key, roleIds));
  if (command === 'checkpoint' && !['style', 'target', 'greybox'].includes(positionals[1])) {
    throw new UsageError(`unknown checkpoint operation "${positionals[1]}"`);
  }
  args._.push(...positionals);
  if (args.realtime) args.engine = 'realtime';
  return { args };
}
