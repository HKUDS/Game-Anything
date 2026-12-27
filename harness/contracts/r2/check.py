"""Check independent R2 documents and malformed examples."""
import json
from pathlib import Path
from jsonschema import Draft202012Validator, FormatChecker

ROOT = Path(__file__).resolve().parent
for name in ('gameplay-intent', 'mechanic', 'composition', 'play-trace', 'improvement', 'lesson'):
    schema = json.loads((ROOT.parent / (name + '.schema.json')).read_text())
    Draft202012Validator.check_schema(schema)
    validator = Draft202012Validator(schema, format_checker=FormatChecker())
    row = json.loads((ROOT / (name + '.json')).read_text())
    validator.validate(row)
    for field in schema['required']:
        if validator.is_valid({k: v for k, v in row.items() if k != field}):
            raise ValueError(f'{name}: missing {field} accepted')
    if validator.is_valid(dict(row, schemaVersion=1)):
        raise ValueError('wrong version accepted')
    if name == 'mechanic':
        for field, value in [('entry', '../escape'), ('entry', 'a/../b'), ('fileDigest', 'bad')]:
            source = dict(row['identity']['source'], **{field: value})
            if validator.is_valid(dict(row, identity=dict(row['identity'], source=source))):
                raise ValueError('malformed identity accepted')
    print(name, 'OK')
