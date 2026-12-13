# Generation providers

Each file here is one provider for `ga assets gen`. Add a file to add a vendor and delete it to remove one. A folder listed in `GA_PROVIDER_PATH` (separated like `PATH`) adds providers without changing the harness. `ga assets providers` lists what is loaded.

`index.mjs` and `media.mjs` are the registry, not providers. Files starting with `_` are skipped.

## Contract

A provider file `<id>.mjs` default-exports one object:

| Field | Meaning |
| --- | --- |
| `id` | Lowercase letters, digits and dashes. The file name is `<id>.mjs`. Ids are unique across all folders. |
| `name` | Display name. |
| `media` | One of the kinds in `media.mjs`: `image`, `mesh`, `audio` or `video`. The kind fixes the manifest kinds and file types the provider may write, and how the output is checked. |
| `env` | The variable that holds the person's own key, such as `VENDOR_API_KEY`. |
| `termsUrl` | The `https` address of the vendor terms. It is written into each asset's provenance. |
| `keyUrl` | Optional. Where the person creates a key. |
| `inputs` | Optional. `['prompt']` by default; add `'image'` to accept `--image`. |
| `params` | Optional. Settings passed as `--param name=value`. Each has a `type` (`string`, `integer`, `number` or `enum`), and may have `min`, `max`, `values` (for `enum`), `default` and `help`. Values are typed and checked before any paid call. |
| `configured(env)` | Optional check for required settings in addition to the key. Return a boolean. |
| `settings(env)` | Optional projection of non-secret configuration passed to `generate` as `settings`. |
| `generate(request)` | Makes one file. |

`generate` receives `{ prompt, kind, params, reference, style, key, fetch, log, settings }`:

- `reference` is the `--image` file as `{ file, label }`, or `null`.
- `style` is the set's hero as `{ path, prompt, image }`, or `null` for the hero itself. `image` is the hero's file when the hero is an image. Use it so every file in the set shares one look.
- `key` is the value of `env`. Send it only to the vendor's API.
- `fetch` is the fetch to use, so tests can script the vendor.

It returns `{ body, prompt, provenance, summary }`:

- `body` is a `Buffer` holding the file, at most 64 MiB.
- `prompt` is the prompt as sent, recorded in the manifest.
- `provenance` holds extra fields for `source` in the manifest, such as `model` or a task id.
- `summary` is an optional short line for the console.

The registry does the rest for every provider: it requires `--yes` for the paid call, keeps the set on one generated hero (`--derived-from`), checks the bytes against the media kind, writes the file, and records the licence, terms page and any input image's rights in `game/assets/manifest.json`.

## Adding a media kind

Add a row to `MEDIA` in `media.mjs` with its manifest `kinds`, `defaultKind`, file `extensions` and a `describe(body)` that checks the bytes and returns the fields to record. Capability reports and `ga assets providers` pick it up from there.
