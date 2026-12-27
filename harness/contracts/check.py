"""Validate the frozen R1 examples locally with Python jsonschema (Draft 2020-12)."""
import copy
import hashlib
import json
from pathlib import Path

from jsonschema import Draft202012Validator
from referencing import Registry, Resource

ROOT = Path(__file__).resolve().parent
EXAMPLES = ROOT / 'examples'
schemas = {f.name.split('.')[0]: json.loads(f.read_text()) for f in ROOT.glob('*.schema.json')}
registry = Registry().with_resources((s['$id'], Resource.from_contents(s)) for s in schemas.values())
validators = {}
for key, schema in schemas.items():
    Draft202012Validator.check_schema(schema)
    validators[key] = Draft202012Validator(schema, registry=registry)
for f in sorted(EXAMPLES.glob('*.json')):
    key = 'observation' if f.stem == 'execution' else f.stem
    row = json.loads(f.read_text())
    check = validators[key]
    check.validate(json.loads(json.dumps(row)))
    bad = copy.deepcopy(row)
    del bad['schemaVersion']
    if check.is_valid(bad):
        raise ValueError('missing version accepted')
    for ref in row.get('evidence', []):
        if hashlib.sha256((EXAMPLES / ref['path']).read_bytes()).hexdigest() != ref['sha256']:
            raise ValueError('stale evidence')
    if key == 'catalog':
        for item in row['capabilities']:
            validators['capability'].validate(item)
        bad = copy.deepcopy(row)
        bad['capabilities'][0]['source']['entry'] = '../outside.js'
        if check.is_valid(bad):
            raise ValueError('traversal accepted')
    print(f.name, 'OK')
