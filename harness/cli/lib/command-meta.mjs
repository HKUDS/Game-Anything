import { workshopCommands } from './workshop/catalog.mjs';
import { commands as productionCommands } from './production/index.mjs';
import { commands as unrealCommands } from './project/unreal/request.mjs';
import { commands as unityCommands } from './project/unity/request.mjs';
import { commands as godotCommands } from './project/native/request.mjs';
import { UsageError } from '../../core/runtime.mjs';

// Flags ending in "=" take a value, and those ending in "*" take a value each time they repeat.
// The two optional-value flags keep the published "yes" spelling and also work as switches.
const diagnostic = 'json only= policy-concurrency=';
const review = 'host= model= run trusted-package builder= out= finish=';
const roles = 'host= model= run trusted-package phase= evidence=';
const judge = 'judge-plan= judge-host= judge-model= judge-ballots= judge-timeout= allow-same-judge-model out= json';
export const commands = {
  'design-game': ['[json]', 'Compile a data-only art and gameplay decision into an offline three-chapter game.', 'prompt check lines',
    'Print the designer contract with --prompt. Add --lines to both the prompt and the build for one key=value per line. Pass one JSON object as an argument or on stdin. Use --check to validate without writing. Example: ga design-game \'{"title":"Sky","subject":"glider","mode":"timing","body":"glider","scenery":"clouds"}\'. Runs a real browser check automatically.'],
  'refine-game': ['<json>', 'Change the generated game plan and play desktop recovery plus all three chapters on phone.', 'brief',
    'Use --brief for one browser contact sheet. Pass only changed fields, e.g. {"framing":"portrait","craft":"inlaid","shape":{"eyes":1.12}}. Merges shape and loft. Replaces parts. Keep game mode. Custom code outside the generated plan stays intact.'],
  'build-game': ['<json>', 'Create editable offline Three.js play in game/ from a short JSON plan.', 'play brief chapters',
    'From the project root run ga build-game \'{"subject":"owl","mode":"timing","layout":"arc","scenery":"clouds"}\'. For a smooth continuous body add "loft":{"width":3,"height":1,"length":4,"tail":0.7}. For jointed animals use shape and parts. Pick layout for route (trail/rise), timing (arc/duet), switch (orbit/bench/arc) or queue (bench/arc). The full use_part wrapper {"id":"three","game":{...}} also works. Use --chapters --brief for a single browser review with desktop loss, restart and all three phone chapters. Add --brief alone for the shorter contact sheet. Use --play to capture the opening, try loss and restart, check phone progression. Then ga refine-game with just changed fields edits and plays the three chapters. Existing game files are preserved.'],
  ...godotCommands,
  ...unityCommands,
  ...unrealCommands,
  ...productionCommands,
  ...workshopCommands,
  help: ['', 'Show commands and usage.', 'all'],
  kit: ['<dir> <name>', 'Add code2anything (procedural Canvas art, --scene config.json for a playable opening), scene (offline Three.js), object-storage or pointer-drag to a game. Preserve local edits.', 'scene= json'],
  where: ['[dir]', 'Print the installed harness directory, or use --timing with a game directory for observed stage intervals.', 'timing json'],
  start: ['<dir> "<request>"', 'Use --mode native|guided|auto and optional --model. Start a game from the person\'s exact words, or polish an existing game in a folder with ga.json.', 'mode= model= lang= again recipe= trusted-package informed polish-scope= polish-from= json',
    'Run npx --no-install ga next <dir> after each step. For polish, use --polish-scope specified|clarify and override the first affected stage with --polish-from concept|style|slice. Use --again for a second game on the same topic.'],
  next: ['<dir>', 'Check the current step of a game started with ga start and print what to do next. Use --all for the full current-stage checklist.', 'all json preview trusted-package informed delivered= classroom-export= classroom-link=',
    'For the classroom first play, use --classroom-export zip|html or --classroom-link <student-url> with the route described by ga export --help. After hand-over, use --delivered <package-relative JSON receipt> to record the verified file or link and current build.'],
  init: ['<dir>', 'Create a game from a template, or adopt one into a project after the owner picks a concept and the art route is recorded.',
    'id= title= engine= template= from= catalog= theme= pack= content= knowledge= title-zh= style= style-overrides= adopt realtime',
    'Use --from <local game directory> or --from <id> --catalog <local/HTTPS index> with --id <new-id> --title <new-title> to adapt a playable game while preserving its sources and licenses. Use --adopt to keep an existing project’s requirements. Use --adopt --template <name> --pack <compatible look> --content <package-relative JSON> with a version 1 content materializer and an installed browser. Use --knowledge with --template card-duel for a legacy authored fill. Existing --theme and --style none commands still work.'],
  styles: ['', 'List, check, compare or select style packs.', 'list serve check question deal match= lang= out= engine= gallery= json',
    'Gallery assets use cached pins or HTTPS when a pin is unavailable.'],
  reuse: ['<dir>', 'Find whole-game starting points and reviewed components together; choose mechanisms that change player decisions.',
    'query= list use= status catalog= observe= starter-source= evidence-dir= feedback json',
    'Use --list to inspect all choices, --use <component-id,...> to install selected code with its licenses, or --status to inspect provenance. A starting point uses ga init --from <id> --catalog <index>. --observe <JSON> runs live input witnesses and measures Chromium function coverage; an exact catalog source revision or --starter-source <original directory> also checks retained whole-game code. With the default offline index, a source checkout can match games/<id> by version and build digest. Use --observe @play to replay ga.json play.steps directly. --feedback exports current observations for source authors. Add --evidence-dir <external-directory> to --observe and --feedback for body-only packages. Imported, loaded or called code is not proof of a useful contribution.'],
  'starter card': ['<dir>', 'Inspect source files and write a starter card and adaptation guide beside the project.', 'json',
    'Paths, hashes and declared actions are clues for adaptation, not quality certification. Use ga verify <dir> --only starter to copy the body and check the copied browser entry.'],
  'style refresh': ['<dir>', 'Refresh a package’s installed style manifest.', ''],
  team: ['<dir>', 'Inspect the studio team or prepare a plan from a profile.', 'profile= plan lang= json'],
  serve: ['<dir>', 'Serve a frozen playable build at a persistent local address. Use --raw to serve a directory as-is.',
    'raw last-playable lang= json', 'Use --last-playable for the saved local preview, without replacing work in progress. Use --lang <shipped locale> to choose the opening language. --json includes url, access, locale and buildDigest. This device is the local address. A host can provide a private link using the adapter described in ga checkpoint --help.'],
  edit: ['<dir>', 'Open the local content editor.', ''],
  'content check': ['<dir>', 'Validate authored levels and content packs.', 'json'],
  checkpoint: ['<dir> style|greybox', 'Show the art and live first move or the two-minute playtest, and record the exact review verdict.',
    'target-set= still= art-capture= device= separate-device revision= verdict= note= owner-play= owner-device= shot* quality json',
    'Open the frozen player link on the declared device. For a guided flow, greybox --quality captures deferred art and motion evidence without an owner verdict. A host can set GA_CHECKPOINT_PREVIEW_ADAPTER to an absolute module path. Its openPreview receives one local origin, reviewPath and playPath when available, revision, device and stage. Forward both paths and their assets through the same private origin and return { origin, id, close? }, or return null if unavailable. Record actual owner play with --owner-play result|two-minutes and --owner-device for a separate device. Use --shot <image> for each revision screenshot.'],
  verify: ['<dir>', 'Check package safety, playability and requested capabilities. Portfolio adds catalogue requirements. A subset writes a separate report.',
    diagnostic + ' details path-shots profile= level= standalone-root= milestone= firstlook-provider= trusted-package evidence-dir= experience-device= experience-locale=',
    'Use --profile portfolio --level basic for community safety and playability without personal owner approval; auto and reviewed retain additional checks. Install the browser selected by ga doctor <dir>. Use --only audio to measure an authored qa/audio-route.json with Chromium and the Python audio meter.'],
  trust: ['<dir>', 'Approve reviewed local policies for verification, list their hashes or revoke an approval.',
    'policy= list revoke', 'Review the policy and its dependencies before granting access.'],
  validate: ['<dir>', 'Check launch, rendering, inputs and basic play.', diagnostic],
  playtest: ['<dir>', 'Measure outcomes, difficulty, rule fidelity and dominant strategies.', diagnostic],
  'playtest-summary': ['<session.json>', 'Summarize a first-play diagnostic session.', ''],
  'spec-check': ['<dir>', 'Check the requirements contract. --lint only reads the contract.', diagnostic + ' lint'],
  shots: ['<dir>', 'Capture a winning path or fallback losing run. --opening takes a first screen. --art drives the live art review cases in design/art-play.json.', 'opening art', 'Install the package’s browser.'],
  build: ['<dir>', 'Export a trusted local Godot or Unity project to game/web, retaining the previous build.', ''],
  'assets blender': ['<dir> <recipe>', 'Build an original model with Blender and import its GLB.', 'author= json'],
  'build-id': ['<dir>', 'Print playable identity for an evidence record.', ''],
  replay: ['<dir> <file>', 'Replay an evaluator-only browser or parity divergence file.', '', 'Install the package’s browser.'],
  online: ["<init|add|check|host|upgrade|undo> <dir>", "Create and host a browser game for friends.", "", "Run ga online --help."],
  environment: ["<init|check|pack|replay|serve> <dir>", "Author and replay locked local tasks.", "", "Run ga environment --help."],
  env: ['<dir>', 'Serve the environment over JSON Lines or loopback HTTP. --http 0 picks a port.', 'http=', '`Node.js` and headless game rules.'],
  arena: ['<dir>', 'Evaluate policies on fixed seeds or a named split. Policy file paths are relative to the shell.',
    'policies= checkpoints= seeds= n= split= scenario= difficulty= offset= trace= ladder= model-timeout='],
  window: ['<dir>', 'Find tasks within the 20–80% success window.', 'policy= opponent= n= split= scenario= serve-count= rating='],
  evolve: ['<dir>', 'Revise policies against disjoint training and selection tasks.',
    'champion= reviser= out= generations= n= train-n= difficulty= scenario= model-timeout= selection-offset= selection-split= checkpoints='],
  runcard: ['[<dir>]', 'Export the run card and evaluation evidence.',
    'out= policies= seeds= n= capability= difficulty= scenario= private split= evidence= window-policy= window-n='
    + ' making-host= making-model= making-turns= making-wall-minutes= making-input-tokens= making-output-tokens='
    + ' making-cost-usd= making-cost-source= making-generations= making-paid-calls='],
  wrap: ['<dir>', 'Probe an existing browser game or adapt it for agents.', 'out= adapter= probe'],
  record: ['<dir>', 'Record a played run and contact sheet.',
    'json seed= round= losing outcome= lang= refs= ceremony-step= ffmpeg= serial trusted-input tick-ms= audio-evidence= channel= evidence-dir=',
    'Use --outcome loss for a loss only or --losing for both endings. Use --lang for a shipped locale. Install the package’s browser. `ffmpeg` produces MP4.'],
  export: ['<dir>', 'Create a verified offline ZIP or single HTML file and a receipt.',
    'format= out= evidence-dir=',
    'Use --format zip|html --out <new file> --evidence-dir <dir>. Install Chromium (ZIP also needs zip and unzip). Include a package LICENSE or ga.json license.file. Author a version 1 offline-route.json in qa/ or the evidence directory. Use start (optional), first, finish and restart arrays of input witness gestures, firstState {source:"state",path:["turn"],equals:1}, result {target, text}, optional seed, afterRestart and restartFirst gestures, and per-locale overrides in locales. Click example: {"kind":"click","target":"#cast"}. The receipt is <output filename>.receipt.json in the evidence directory.'],
  pack: ['<dir>', 'Compose localized store covers and optionally capture a gameplay GIF.\nga pack <dir> [--gif <steps.mjs> --from s --to s]',
    'json gif= from= to= seed= lang= size= fps= skip-covers keyart no-run ref= registry-cover',
    'Prepare store/keyart-{16x9,3x4}.png. Outputs include store/cover-16x9.<locale>.webp, portrait covers and an optional GIF. Write the official cover with --registry-cover before release verification. Install the package’s browser before composing or recording.'],
  showcase: ['<plan.json>', 'Build a local storefront kit, or pass --game <dir> for a kit bound to the published launcher.', 'out= game= ffmpeg= browser-only',
    'Install `ffmpeg` for encoded video or pass --browser-only.'],
  doctor: ['[<dir>]', 'Check the current workspace, package browser and installed host entries.',
    'host= require-browser require-cli-reviewer json', 'Use --host <id> --require-cli-reviewer to require an automated reviewer.'],
  'registry check': ['[<root>]', 'Validate community or local preview listings.', 'registry= standalone-root= evidence-root= preview? json',
    'Stage a pinned standalone source with the community verifier before checking it.'],
  component: ['<action> [reference]', 'Manage offline GameHub components or opt into live AGX discovery.',
    'agx limit= offset= library= project= out= input= release= query= adapter= engine= platform= license= kind= source= budget= require= actor= reason= status= json',
    'find [query], mirror, sync, preview, submit, review, history, feedback, try, install or audit. Use --agx with find [query] [--offset N --limit N], install REF --out DIR or audit REF --project DIR for live web components. Supply the full id@version#digest from find to lock a copy. Writes to a new --out or an explicit --library only.'],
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
  'art cues': ['<plan>', 'Capture a live cue review or score current visual ballots.', 'ballots= owner='],
  'art studio': ['', 'List offline assets or use --group scenes and --scene ID --out NEW to export a scene.', 'group= scene= out= models tracks frames= fps= json'],
  'art recipes': ['', 'List the generated-art recipes (cast, props, backdrop, keyart …).', ''],
  'art bible': ['[<dir>]', 'Write or check the game’s art bible: its own look, specific and not a repeat.', ''],
  'art prompt': ['<dir> <recipe>', 'Build an image-generation prompt from the art bible and a recipe.', 'items= item= scene= zone= cols= rows= name='],
  'art gen': ['<dir>', 'Generate one image from a saved prompt with the person’s own key (for hosts without an image tool).', 'as= provider= yes?'],
  'art critique': ['<dir>', 'Ask MiniMax M4 for art direction or a critique of selected PNG screenshots (paid).', 'provider= image* prompt= yes? json'],
  'art assemble': ['<dir>', 'Bind planned assets and a scene to game slots. Recapture the scene and keep better framing and exposure.', 'json?'],
  'art process': ['<dir> <video>', 'Extract a PNG sprite sheet or compress a clip to MP4 with ffmpeg.', 'out= fps= frames= width='],
  'art plan': ['<dir>', 'Plan the assets for this game. Preview a fresh plan with --json without changing the saved plan.', 'json?'],
  'art tier': ['<dir>', 'Show which art, 3D and audio routes this machine can run: code only, open assets, local models or paid keys.', 'json?'],
  'art search': ['<dir> "<query>"', 'Search open-licence assets (images, textures, HDRIs, models, sounds) before generating anything.', 'kind= limit='],
  'art use': ['<dir> <id>', 'Download a searched asset, record it in the ledger and credit it in THIRD_PARTY_NOTICES.md.', 'out= kind='],
  'art family': ['[<dir>] [<id>]', 'List curated open asset families (whole CC0 packs drawn by one hand), or import one into a game with its ledger and credit.', 'only= list?'],
  'art make': ['<dir> <kind>', 'Cut out an image here; make images, video, 3D models, sound, voice or music with a local model or tool, or with an approved provider key. Video accepts happywan or seedance.', 'as= image= prompt= text= voice= seconds= rig= animations= provider= yes?'],
  'art add': ['<dir> <image>', 'Add a generated image: key and cut a sheet into sprites, record its prompt and link it to the key art.', 'as= provider= grid= names= fixed'],
  'art-shots': ['<dir>', 'Capture a fixed art-review shot set.', 'round= all'],
  'art-board': ['<dir>', 'Build the local art review board.', ''],
  'art-check': ['<dir>', 'Check asset provenance and visual evidence.', diagnostic],
  'blind-pack': ['<dir>', 'Prepare an isolated normal-play review.', 'out='],
  'blind-import': ['<pack> <dir>', 'Import the bound playtest and screenshots.', ''],
  judge: ['<dir>', 'Compare the current build with reference stills.', judge],
  'judge calibrate': ['', 'Prepare or score a reference calibration.', judge + ' judge-evidence-root='],
  publish: ['<dir>', 'Register a portfolio submission or use --preview for a local listing.',
    'registry= level= preview? standalone-root= evidence-root=', 'New community submissions default to --level basic; an existing listing keeps its level and required capabilities. Release evidence defaults to .ga-tmp/release-evidence/<id> beside registry.json.'],
  ...Object.fromEntries(['review', 'art-review', 'blind'].map((kind) => [`session ${kind}`,
    ['[<dir>]', 'Prepare or import an independent review.', review]])),
  'session role': ['<dir>', 'Prepare a studio role session.', roles],
  'project capabilities': ['', 'List installed plugins and creation tools. Filter routes with --brief. Include skills, commands and reuse modules with --all.', 'all brief= json'],
  'project bind': ['<dir>', 'Bind Web callbacks or native gameplay scripts (--brief, --source). Use --preview, --api <global>, --undo or --upgrade for a verified Web upgrade.', 'preview api= brief= source= input= expect= undo upgrade json'],
  'project serve': ['', 'Start selected local test services from --input recipe.json with --dir PRIVATE. Simulated payments only. With fleet, --play opens shared local test seats.', 'input= dir= port= supervisors= trade-limit= play play-port= json'],
  'project compose': ['', 'Preview --input recipe.json or --brief text. Inspect an existing game with --dir. Use --out for fresh editable bundles.', 'input= brief= dir= out= trusted-package informed json'],
  'project invoke': ['', 'Run --tool and --operation from --input. Use --out for a new bundle. Trusted art accepts --derive, --blend, --motion and --target, or --model and --low with --trusted-package.', 'tool= operation= input= dir= out= derive blend= motion= target= model= low= trusted-package json'],
  'project inspect': ['<dir>', 'Read project metadata without running scripts.', 'json'],
  'project plan': ['<dir>', 'Preview a registered --tool and --operation from --input.', 'tool= operation= input= out= json'],
  'world benchmark': ['<dir>', 'Measure a trusted baked archipelago offscreen on Apple Silicon. Requires the official Godot 4.7.2 universal editor. No visible fallback.', 'trusted-package out= json'],
  'world plan': ['<dir>', 'Preview a Harbor pier resize using --input and optional --out outside the project.', 'input= out= json'],
  'project apply': ['<dir>', 'Apply an unchanged local preview from --plan after closing the editor.', 'plan= json'],
  'project verify': ['<dir>', 'Recheck the saved files for --change without executing code.', 'change= json'],
  'project revert': ['<dir>', 'Restore --change if the target is unchanged.', 'change= json'],
  'project run': ['<dir>', 'Run a trusted native case in a copy. Use --change to pin the applied files.', 'case= change= trusted-package json'],
  'mod match': ['<request.json>', 'Find compatible mods for an owned game or a topic to design.', 'json',
    'Review the target, loader, content, install role and copied-save preflight before choosing a kit or ZIP.'],
  'mod init': ['<request.json> <dir>', 'Create a compatible workspace for an always-on enhancement mod.', 'template= id= json'],
  'mod remix': ['<request.json> <mod-folder-or-zip> <dir>', 'Combine an enhancement with a compatible mod the player already uses.',
    'template= id= json', 'Requires the `unzip` command for a ZIP.'],
  'mod plan': ['<dir>', 'Check the target, request, knowledge rules, plan and template parameters.', 'json'],
  'mod build': ['<dir>', 'Build a player ZIP or a source package for the tester.', 'compiled-dll= json',
    'For a tester-built assembly, put the returned source receipt beside the DLL as <dll>.source.json and run --compiled-dll <file>. Requires zip.'],
  'mod verify': ['<dir>', 'Check the current build and the evidence for its exact ZIP. Exit 1 while the independent host run is pending or fails.',
    'json', 'Run build again after changing build inputs. Requires unzip.'],
  'mod release': ['<dir>', 'Publish the current package or withdraw an exact ZIP that failed its host check.', 'preview? into= json',
    'Use --preview for an untested player ZIP. Publishing a tested ZIP requires the independent host review. A failed exact listing is withdrawn with exit 1.'],
};

for (const command of ['start','next','reuse','init']) commands[command][2] += ' offline revision=';
commands.next[2] += ' select-lesson=';
commands.next[3] += ' Use --select-lesson <id> to record a repair choice for the current failed route. Rebuild and run ga next to check it.';
for (const command of ['start','next']) commands[command][2] += ' catalog=';
for (const command of ['start','next','reuse']) {
  commands[command][2] += ' lesson-workspace= lesson-case= lesson-platform=';
  commands[command][3] += ' Read applicable local lessons with --lesson-workspace <directory> --lesson-case <id> --lesson-platform <device>.';
}
commands.reuse[2] += ' freeze-request start= adopt= experience-platform= inspect= source-root= derive= changes= as= params= compose= explore= compare= abandon= plan= entry= symbol=';
commands.reuse[3] += ' Use --start <id> for an optional executable start shown by ga next. Add --freeze-request to explicitly freeze an untouched single creation request verbatim. Explore before freezing with --explore <id> or --compare <id> --params <JSON containing initial and choices>. Use --symbol <name> for isolated extraction and --entry <path> for an ambiguous ID. Choose --adopt <ids> after freezing (--use retains legacy preselection), --abandon <id> to decline, or --plan <composition.json> to validate connections. With --observe, add --experience-platform desktop|phone|tablet and --evidence-dir <runs> to save paired-run evidence. Inspect --inspect <id> [--source-root <local-root>] [--params <JSON>]. After installation use --derive <id> --as <new-id> --changes <JSON-file> or --compose <id,id>.';
commands.verify[2] += ' quick';
commands.verify[3] += ' Use --quick for local diagnostics only. Full verification always reruns.';
commands.serve[2] += ' feedback';
commands.serve[3] += ' Add --feedback for a background diagnostic replay.';
commands.start[2] += ' discover opening= feedback';
commands.start[3] += ' Use --recipe <json> for explicit inputs or --recipe none to skip automatic production tools. No game entry by default. --opening ID or --opening spatial installs your choice. --feedback requests a diagnostic replay. --discover explicitly runs legacy matching.';
commands.next[2] += ' parts openings source= media feedback try= study= against= fork= back= prefer= because= discover experience-report= improvement-report=';
commands.next[3] += ' Request a diagnostic replay with --feedback. List local opening IDs with --openings, reviewed code with --parts, inspect an offered source archive as inert text with --source ID. List the current creation’s offered assets with --media --json for GameHub assets and sources. Play your own inputs with --try JSON (selectors, waits up to 10000 ms each, {"key":"ArrowLeft","hold":450} for sustained steering, key or click/stroke objects, or named arrays). Wrap inputs in {"routes":["#start"],"frames":true,"video":true} for step images and WebM. --try again replays the last inputs. Use --study bridge|glider|garden|starter-id to play a reference in isolation, optionally with --try JSON. Use --try again --against ID to replay a saved session, --fork ID for a separate editable copy, --back ID to recover a played game, or --prefer before|after --because TEXT to remember a comparison locally. Revisit candidates with --discover. Read detached observations with --experience-report <absolute-file> and --improvement-report <file>.';
commands.init[1] = 'Create or adopt a local game, a pinned source archive or a template. Existing staged projects retain their recorded decisions.';

const parents = new Set(['production', 'godot', 'unity', 'unreal', 'project', 'world', 'style', 'content', 'registry', 'assets', 'art', 'session', 'mod', 'starter']);
const minOptional = (usage) => usage.split(' ').filter((word) => word.startsWith('<') || word.includes('|')).length;
const maxPositionals = (usage) => usage.split(' ').filter(Boolean).length;

// ga help lists these first; everything else is grouped by the step that uses it.
const MAIN = ['start', 'next', 'serve', 'verify', 'doctor'];
const HELP_GROUPS = [
  ['Look and art', ['styles', 'style refresh', 'art cues', 'art bible', 'art tier', 'art studio', 'art plan', 'art assemble', 'art critique', 'art process', 'art family', 'art search', 'art use', 'art prompt', 'art gen', 'art add', 'art make', 'art recipes', 'assets lines', 'assets check', 'assets fetch', 'assets blender', 'assets import', 'assets gen', 'assets providers']],
  ['Game development', Object.keys(workshopCommands)],
  ['Build', ['init', 'kit', 'reuse', 'starter card', 'team', 'edit', 'content check', 'shots', 'record', 'build', 'build-id', 'where']],
  ['Check and review', ['checkpoint', 'validate', 'playtest', 'playtest-summary', 'spec-check', 'replay', 'art-shots', 'art-board', 'art-check', 'judge', 'judge calibrate', 'blind-pack', 'blind-import', 'session review', 'session art-review', 'session blind', 'trust']],
  ['Agents and training', ['env', 'arena', 'window', 'evolve', 'runcard', 'wrap']],
  ['Share and publish', ['export', 'pack', 'showcase', 'publish', 'hub', 'component', 'registry check']],
  ['Production tools', Object.keys(productionCommands)],
  ['Unreal Engine', Object.keys(unrealCommands)],
  ['Unity editor and runtime', Object.keys(unityCommands)],
  ['Godot editor and runtime', Object.keys(godotCommands)],
  ['Native projects', ['project capabilities', 'project compose', 'project serve', 'project bind', 'project invoke', 'project inspect', 'project plan', 'world plan', 'world benchmark', 'project apply', 'project verify', 'project revert', 'project run']],
  ['Mods for games you own', ['mod match', 'mod init', 'mod remix', 'mod plan', 'mod build', 'mod verify', 'mod release']],
];

export function renderHelp(key, roleIds = [], all = false) {
  if (!key || key === 'help') {
    if (all) {
      return ['ga <command> [--help]', '', ...Object.entries(commands)
        .filter(([name]) => name !== 'session role' && name !== 'help').map(([name]) => renderHelp(name, roleIds) + '\n'),
      `Studio roles: ${roleIds.join(', ')}`].join('\n');
    }
    const line = (name) => `  ${name} ${commands[name][0]}`.trimEnd().padEnd(34) + ` ${commands[name][1]}`;
    const listed = new Set(['help', 'session role', ...MAIN, ...HELP_GROUPS.flatMap(([, names]) => names)]);
    const rest = Object.keys(commands).filter((name) => !listed.has(name));
    return ['ga <command> [--help]', '',
      'Start here. Make a game from one request, then follow ga next until it says hand over:', ...MAIN.map(line), '',
      'You rarely type the rest: ga next names each one when its step needs it.',
      ...[...HELP_GROUPS, ...(rest.length ? [['Other', rest]] : [])].map(([title, names]) => `  ${title}: ${names.join(', ')}`), '',
      'ga <command> --help shows one command; ga help --all shows every command with its options.'].join('\n');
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
