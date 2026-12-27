import { requireThat } from './core/index.mjs';

const target = 'pier.tscn';
const dependencies = ['project.godot', 'port.tscn', 'walk.gd'];
const sizes = /^size = Vector3\(12, 0\.4, (\d+(?:\.\d+)?)\)$/gm;

function width(text) {
  const dimensions = Array.from(text.matchAll(sizes), m => Number(m[1]));
  const skeleton = text.replace(sizes, 'SIZE').replaceAll('\r\n', '\n');
  requireThat(dimensions.length === 2 && dimensions[0] === dimensions[1] &&
    Number.isFinite(dimensions[0]) && skeleton === template,
    'Expected the owned Pier scene with matching Deck and Floor. Preserve hand edits and review manually.', 4);
  return dimensions[0];
}

// Recognize only this generated scene format. Never rewrite arbitrary TSCN resources.
const template = `[gd_scene load_steps=3 format=3]

[sub_resource type="BoxMesh" id="Deck"]
SIZE

[sub_resource type="BoxShape3D" id="Floor"]
SIZE

[node name="Pier" type="StaticBody3D"]
metadata/owner_tool = "world.pier"

[node name="Deck" type="MeshInstance3D" parent="."]
mesh = SubResource("Deck")

[node name="Floor" type="CollisionShape3D" parent="."]
shape = SubResource("Floor")
`;

function preview(request, read) {
  requireThat(request.op === 'resizeDeck' && request.owner === 'world.pier' && request.key === 'Pier',
    'Unsupported Godot operation', 3);
  const parent = read('port.tscn');
  requireThat(read('project.godot').includes('run/main_scene="res://port.tscn"') &&
    parent.includes('[ext_resource type="PackedScene" path="res://pier.tscn" id="1"]') &&
    parent.includes('[node name="Pier" parent="." instance=ExtResource("1")]\nposition = Vector3(6, -0.2, 0)') &&
    parent.includes('[node name="lamp-7" type="OmniLight3D" parent="."]'),
    'Missing port entry, anchors, pier reference or protected lamp', 4);
  const before = width(read(target));
  return { target, dependencies, checks: ['reload-deck-and-floor', 'unchanged-dependencies'],
    diff: { references: dependencies, protected: request.protected,
      modified: before === request.widthM ? [] : ['Deck', 'Floor'].map(key =>
        ({ key, property: 'size.z', before, after: request.widthM })) } };
}

const matches = ({ entry, names }) => entry === 'res://port.tscn' &&
  [target, ...dependencies].every(name => names.includes(name));

export const pierEdit = {
  matches,
  preview,
  apply(bytes, request) {
    const text = bytes.toString();
    if (width(text) === request.widthM) return bytes;
    return Buffer.from(text.replace(sizes, 'size = Vector3(12, 0.4, ' + request.widthM + ')'));
  },
  saveReload: (bytes, request) => width(bytes.toString()) === request.widthM,
};

export const crossPier = {
  matches,
  files: [target, ...dependencies],
  args: ['--fixed-fps', '60', '--quit-after', '350', '--', '--cross-pier'],
  verify(stdout, read) {
    const marker = stdout?.match(/^GA_CROSS (.+)$/m);
    requireThat(marker, 'Native crossing failed', 5);
    const event = JSON.parse(marker[1]);
    requireThat(event.x > 13 && event.lamp && Math.abs(event.width - width(read(target).toString())) < 1e-5,
      'Unexpected traversal or deck geometry', 5);
    return event;
  },
};
