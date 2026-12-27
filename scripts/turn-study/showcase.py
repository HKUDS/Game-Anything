"""Export only static game bodies and small metric summaries for local blind play."""
import json
import random
import shutil
import sys
from pathlib import Path
from summarize import summarize


def build(scores, out):
    """Group anonymous projects by brief and repetition."""
    study = summarize(scores)
    out.mkdir(parents=True, exist_ok=True)
    for name in ('index.html', 'serve.py'):
        shutil.copyfile(Path(__file__).with_name(name), out / name)
    matches = {}
    for label, row in study['runs'].items():
        arm, subject, rep = label.split('-')
        case = row['case']
        source = scores / case / 'project'
        entry = None
        if (source / 'game').is_dir() and 'build' in row:
            files = list((source / 'game').rglob('*'))
            if any(p.is_symlink() or not p.resolve().is_relative_to(source.resolve()) for p in files):
                raise ValueError('Unexpected link')
            target = out / case
            shutil.copytree(source / 'game', target / 'game', dirs_exist_ok=True)
            for name in ('LICENSE', 'LICENSE.md', 'LICENSE.txt', 'RUN.md'):
                f = source / name
                if f.is_file() and not f.is_symlink():
                    shutil.copyfile(f, target / name)
            entry = json.loads((source / 'ga.json').read_text())['entry']
            if not entry.startswith('game/') or '..' in Path(entry).parts:
                raise ValueError('Unexpected entry')
        scan = row.get('enumeration', {})
        data = dict(arm=arm, case=case, url=case+'/'+entry if entry else None,
                    score=row['score'], raw=row.get('diagnostic'), title=row.get('title'),
                    eligible=row['eligible'], wins=row.get('wins'), all=scan.get('wins'),
                    uncertain=bool(scan.get('unknown') or scan.get('disagreements')),
                    parent=bool(row.get('parent')), metrics=row.get('metrics', {}))
        matches.setdefault(subject+'-'+rep, []).append(data)
    for label, games in matches.items():
        games.sort(key=lambda g: g['case'])
        random.Random('compare-'+label).shuffle(games)
    (out / 'games.json').write_text(json.dumps(matches, ensure_ascii=False), encoding='utf-8')


if __name__ == '__main__':
    build(Path(sys.argv[1]), Path(sys.argv[2]))
