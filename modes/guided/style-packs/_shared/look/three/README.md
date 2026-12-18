# Three look host

Pass the template's imported Three namespace and scene to `createThreeLook(pack, { THREE, scene, content })`.
The host uses the same eight method names as the Canvas look. Camera, input projection, rules state and
render cadence remain with the template.

- A world descriptor carries a semantic `role`, a stable `id`, `at` and `size` as three-element arrays,
  optional Euler `rotation`, and a `form` or supplied `geometry`. Call the same method with the same ID to
  update the existing mesh. Pass a `parent` to attach it to a template-owned transform.
- Pass `capacity` when the ID represents an instance pool. You can update its bounded `instances` array or
  write directly to the returned Three instance buffers, as the traffic renderer does.
- Pass `recipe: true` to resolve the appearance for an existing batch without creating a mesh. A world
  background recipe supplies the sky and lights. A mesh recipe returns the selected geometry and material.
- Pass an existing DOM `element` to `surface`, `meter` or `hint`. The host returns the same element after
  setting look attributes. The template retains text, layout, ARIA and event handlers.
- `remove(id)` detaches a mesh. `dispose()` also releases the geometry, materials and gradient textures
  allocated in the look cache. Release caller-supplied Three resources in their owning scene.

The first native adapters use the bundled style manifests, shared content bindings, semantic presentation
samples and pack audio. `stageThreeLook` copies the selected adapter and its dependencies into the package.
