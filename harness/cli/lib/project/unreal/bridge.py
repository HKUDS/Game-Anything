"""Run only inside Unreal Editor, against a disposable project copy."""
import hashlib
import json
from pathlib import Path

import unreal as ue


def location(actor):
    """Return comparable coordinates without editor process IDs."""
    position = actor.get_actor_location()
    return [position.x, position.y, position.z]


def describe(actor):
    """Read stable selection identity and layer membership."""
    return dict(actor=actor.get_path_name(), label=actor.get_actor_label(),
                location=location(actor), layers=sorted(layer.get_path_name()
                for layer in actor.get_editor_property("data_layer_assets")))


def level(request, save):
    """Resolve loaded actors only and leave unselected transforms unchanged."""
    editor = ue.get_editor_subsystem(ue.LevelEditorSubsystem)
    if not editor.load_level(request["pkg"]):
        raise RuntimeError("Level could not be loaded")
    actors = {a.get_path_name(): a for a in
              ue.get_editor_subsystem(ue.EditorActorSubsystem).get_all_level_actors()}
    rows = {name: describe(actor) for name, actor in actors.items()}
    if request["action"] == "tree":
        return dict(actors=list(rows.values()), coverage="loaded-only")
    selected = {op["actor"] for op in request["ops"]}
    for name in selected:
        if name not in actors or not name.startswith(request["pkg"] + "."):
            return dict(conflict="Unloaded or out-of-scope actor: " + name)
        if save and not request.get("lockedSelectionChecked"):
            return dict(conflict="Actor and layer checkout required")
    edits = []
    generated = set()
    subsystem = ue.get_editor_subsystem(ue.EditorActorSubsystem)
    with ue.ScopedEditorTransaction("GA selection"):
        for op in request["ops"]:
            actor = actors[op["actor"]]
            before = describe(actor)
            if "copies" in op:
                copies = []
                for placement in op["copies"]:
                    label = placement["label"]
                    matches = [a for a in actors.values() if a.get_actor_label() == label]
                    if save:
                        if matches:
                            return dict(conflict="Actor label in use: " + label)
                        copy = subsystem.duplicate_actor(actor)
                        copy.set_actor_label(label)
                        copy.set_actor_location(ue.Vector(*placement["location"]), False, False)
                    else:
                        if len(matches) != 1:
                            raise RuntimeError("Missing or ambiguous saved duplicate")
                        copy = matches[0]
                    row = describe(copy)
                    if row["layers"] != before["layers"] or row["label"] != label or any(
                            abs(x-y) > 0.001 for x, y in zip(row["location"], placement["location"])):
                        raise RuntimeError("Duplicate changed data layer, label or transform")
                    copies.append(row)
                    generated.add(row["actor"])
                edits.append(dict(before=before, after=dict(original=describe(actor), copies=copies)))
                continue
            if save:
                actor.modify()
                actor.set_actor_location(ue.Vector(*op["location"]), False, False)
            after = describe(actor)
            if before["layers"] != after["layers"] or any(abs(x-y) > 0.001 for x, y in
                    zip(after["location"], op["location"])):
                raise RuntimeError("Transform or layer mismatch")
            edits.append(dict(before=before, after=after))
    if save and not editor.save_current_level():
        raise RuntimeError("Map save failed")
    rest = [rows[key] for key in sorted(rows) if key not in selected and key not in generated]
    return dict(edits=edits, others=hashlib.sha256(json.dumps(rest).encode()).hexdigest())


def asset(request, save):
    """Inspect or edit a scalar on an existing DataAsset."""
    obj = ue.EditorAssetLibrary.load_asset(request["pkg"])
    if not isinstance(obj, ue.DataAsset):
        raise ValueError("Expected DataAsset")
    if request["action"] == "resource":
        return dict(value=obj.get_editor_property(request["property"]))
    edits = []
    with ue.ScopedEditorTransaction("GA asset"):
        for op in request["ops"]:
            key = op["property"]
            before = obj.get_editor_property(key)
            if type(before) not in (bool, int, float, str):
                raise ValueError("Unsupported field")
            if save:
                obj.modify()
                obj.set_editor_property(key, op["value"])
            after = obj.get_editor_property(key)
            if after != op["value"]:
                raise ValueError("Property readback mismatch")
            edits.append(dict(property=key, before=before, after=after))
    if save and not ue.EditorAssetLibrary.save_loaded_asset(obj, False):
        raise RuntimeError("DataAsset save failed")
    return dict(edits=edits)


def execute(req):
    """Read editor registry, then dispatch a typed request."""
    registry = ue.AssetRegistryHelpers.get_asset_registry()
    registry.search_all_assets(True)
    if req["action"] == "deps":
        refs = registry.get_dependencies(req["pkg"], ue.AssetRegistryDependencyOptions(
            include_hard_package_references=True, include_soft_package_references=True))
        if refs is None:
            raise ValueError("Unknown registry package")
        return dict(dependencies=sorted(map(str, refs)))
    return (level if req["level"] else asset)(req, req["action"] == "plan")


request = json.loads(Path(__file__).with_name("request.json").read_text(encoding="utf-8"))
result = execute(request)
result.update(action=request["action"], pkg=request["pkg"])
Path(request["output"]).write_text(json.dumps(result, allow_nan=False), encoding="utf-8")
