"""Summarize fixed paired runs. Runs, not routes, are the experimental units."""
import json
import sys
from pathlib import Path
from statistics import mean


def read(path):
    """Read an experiment artifact."""
    return json.loads(path.read_text(encoding='utf-8'))


def summarize(root):
    """Collect each assigned case, including zero scores and missing treatments."""
    rows = {}
    for score_file in sorted(root.glob('*/score.json')):
        folder = score_file.parent
        meta = read(folder / 'meta.json')
        score = read(score_file)
        name = meta['run']
        if name in rows:
            raise ValueError('Duplicate run ' + name)
        row = {**meta, **score}
        full = folder / 'all.json'
        if full.is_file():
            scan = read(full)
            if len(scan['results']) != 729:
                raise ValueError('Incomplete route enumeration')
            row['enumeration'] = scan['summary']
            row['repeatWins'] = [k for k, v in scan['results'].items()
                                 if len(set(k)) == 1 and v['outcome'] == 'win']
        rows[name] = row
    pairs = []
    for label in sorted(k[2:] for k in rows if k.startswith('A-')):
        if not all(f'{arm}-{label}' in rows for arm in 'ABC'):
            continue
        a, b, c = [rows[f'{arm}-{label}'] for arm in 'ABC']
        if any(len({r[key] for r in [a, b, c]}) != 1 for key in ('topic', 'config')):
            raise ValueError('Prompt or host mismatch ' + label)
        if b['package'] != c['package']:
            raise ValueError('B and C code mismatch')
        pairs.append({'pair': label, 'B-A': b['score'] - a['score'],
                      'C-B': c['score'] - b['score'], 'C-A': c['score'] - a['score']})
    deltas = {k: mean(p[k] for p in pairs) for k in ['B-A', 'C-B', 'C-A']} if pairs else {}
    return {'runs': rows, 'paired': pairs, 'mean_delta': deltas}


if __name__ == '__main__':
    print(json.dumps(summarize(Path(sys.argv[1])), ensure_ascii=False, indent=2))
