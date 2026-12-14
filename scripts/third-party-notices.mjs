import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = 'THIRD_PARTY_NOTICES.md';
const read = (file) => readFileSync(join(root, file), 'utf8');
const json = (file) => JSON.parse(read(file));

// The catalogue keeps the upstream texts verbatim. The synth library staging step also uses
// these bytes to create the standalone game's original notice files.
const tone = [
  [
    "Tone.js 15.1.22",
    "MIT",
    "LICENSE.md",
    `MIT License

Copyright (c) 2014-2020 Yotam Mann

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`
  ],
  [
    "Tone.js bundled banner",
    "Included component notices",
    "Tone.js.LICENSE.txt",
    `/**
 * Tone.js
 * @author Yotam Mann
 * @license http://opensource.org/licenses/MIT MIT License
 * @copyright 2014-2024 Yotam Mann
 */
`
  ],
  [
    "automation-events 7.0.4",
    "MIT",
    "automation-events.LICENSE",
    `MIT License

Copyright (c) 2024 Christoph Guttandin

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`
  ],
  [
    "Babel Runtime 7.26.10",
    "MIT",
    "babel-runtime.LICENSE",
    `MIT License

Copyright (c) 2014-present Sebastian McKenzie and other contributors

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
`
  ],
  [
    "standardized-audio-context 25.3.70",
    "MIT",
    "standardized-audio-context.LICENSE",
    `MIT License

Copyright (c) 2024 Christoph Guttandin

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`
  ],
  [
    "tslib 2.6.2",
    "Microsoft permission terms",
    "tslib.LICENSE.txt",
    `Copyright (c) Microsoft Corporation.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY
AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR
OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.`
  ],
  [
    "tslib copyright notice",
    "Microsoft copyright notice",
    "tslib.CopyrightNotice.txt",
    `/******************************************************************************
Copyright (c) Microsoft Corporation.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY
AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR
OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.
***************************************************************************** */

`
  ]
];

export const inkLicense = `MIT License

Copyright (c) 2017 inkle Ltd.  
Copyright (c) 2017 inkjs contributors (see AUTHORS)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;
const instrumentSerifLicense = `Copyright 2022 The Instrument Serif Project Authors (https://github.com/Instrument/instrument-serif) InstrumentSerif-Italic.ttf: Copyright 2022 The Instrument Serif Project Authors (https://github.com/Instrument/instrument-serif)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
`;
const gltfLicense = `The MIT License (MIT)

Copyright (c) 2024 Don McCurdy

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;

export const toneNoticeFiles = Object.freeze(Object.fromEntries(
  tone.map(([, , file, body]) => [file, body]),
));

function verifiedRead(file, sha256) {
  const content = read(file);
  if (createHash('sha256').update(content).digest('hex') !== sha256) {
    throw new Error(`Notice checksum mismatch: ${file}`);
  }
  return content;
}

const starter = 'modes/guided/starters/3d/game';
const scene = 'modes/guided/starters/scene/game';
const kaykit = 'modes/guided/starters/notices/kaykit.md';

const audio = 'modes/guided/skills/ga-audio/packs';

const kaykitSkeletons = `
	KayKit Character Pack : Skeletons (1.0)

	Created/distributed by Kay Lousberg (www.kaylousberg.com)
	Creation date: 02/02/2024 09:00

			------------------------------

	License: (Creative Commons Zero, CC0)
	http://creativecommons.org/publicdomain/zero/1.0/

	This content is free to use in personal, educational and commercial projects.

	Support me by crediting Kay Lousberg, www.kaylousberg.com (this is not mandatory)

			------------------------------

	This characters here thanks to all the wonderful people who support KayKit on Patreon and those who buy our EXTRA or SOURCE packs on itch.io.

	And a big, special thank you to my Super Supporters:

	- Brian McBarron
	- Silva
	- Eric Allamby
	- Joseph Preston
	- Kyle Maynard
	- Alexander Würfl
	- Danielle



			------------------------------


	Patreon:  http://patreon.com/kaylousberg

	Follow on Twitter for updates:
	http://twitter.com/KayLousberg`;

function bundledNotices() {
  const phaser = read(`${scene}/THIRD-PARTY-NOTICES.md`);
  const sections = phaser.split(/^## /m).slice(1);
  const terms = new Map([
    ['Phaser 4.2.1', 'MIT'],
    ['EventEmitter3 5.0.4', 'MIT'],
    ['Earcut 2.2.4', 'ISC'],
    ['Simplify.js', 'BSD-2-Clause'],
    ['Matter.js', 'MIT'],
    ['Topological sort used by Matter.js', 'MIT'],
    ['PSRD noise', 'MIT'],
    ['Other source credits', 'Permission stated in the bundle sources'],
  ]);
  const phaserNotices = sections.map((section) => {
    const end = section.indexOf('\n');
    const name = section.slice(0, end);
    if (!terms.has(name)) throw new Error(`Unexpected phaser notice: ${name}`);
    return [name, terms.get(name), section.slice(end + 1)];
  });
  if (new Set(phaserNotices.map(([name]) => name)).size !== terms.size) {
    throw new Error('Missing phaser component notice');
  }

  const textFor = (file, name) => {
    const sections = read(file).split(/^## /m).slice(1);
    const section = sections.find((part) => part.startsWith(name + '\n'));
    if (!section) throw new Error(`Missing notice for ${name} in ${file}`);
    return section.slice(name.length + 1);
  };
  const packages = json('npm-shrinkwrap.json').packages;
  const gltf = ['core', 'extensions', 'functions'].map((name) => {
    const { version, license } = packages[`node_modules/@gltf-transform/${name}`];
    if (version !== '4.5.1' || license !== 'MIT') throw new Error(`Update the model optimization notice for ${name}`);
    return `@gltf-transform/${name} ${version}`;
  });
  return [
    ['three.js r187 and its add-ons', 'MIT', textFor(`${starter}/THIRD-PARTY-NOTICES.md`, 'three.js r187')],
    ['Earcut 3.0.2 in three.js', 'ISC', textFor(`${starter}/THIRD-PARTY-NOTICES.md`, 'Earcut 3.0.2')],
    ...phaserNotices,
    ...tone.map(([name, term, , body]) => [name, term, body]),
    ['inkjs 2.4.0', 'MIT', inkLicense],
    [gltf.join(', '), 'MIT', gltfLicense],
    ['Instrument Serif', 'OFL-1.1', instrumentSerifLicense],
    ['KayKit Adventurers', 'CC0-1.0', textFor(`${starter}/THIRD-PARTY-NOTICES.md`, 'KayKit Adventurers')],
    ['KayKit Skeletons', 'CC0-1.0', kaykitSkeletons],
    ['KayKit Furniture Bits', 'CC0-1.0', textFor(kaykit, 'KayKit Furniture Bits')],
    ['KayKit Restaurant Bits', 'CC0-1.0', textFor(kaykit, 'KayKit Restaurant Bits')],
  ];
}

function assetNotices() {
  const notices = new Map();
  const append = (name, term, body) => {
    const key = `${name}\n${term}\n${body}`;
    notices.set(key, [name, term, body]);
  };
  const directories = readdirSync(join(root, 'modes/guided/style-packs'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('_'))
    .map((entry) => entry.name)
    .sort();
  for (const directory of directories) {
    const pack = json(`modes/guided/style-packs/${directory}/pack.json`);
    const byPath = new Map(pack.assets.map((asset) => [asset.path, asset]));
    for (const asset of pack.assets) {
      if (!asset.licensePath) continue;
      const { sha256 } = byPath.get(asset.licensePath);
      const body = verifiedRead(`modes/guided/style-packs/_pinned/${sha256}`, sha256);
      const slug = new URL(asset.sourceUrl).pathname.split('/').filter(Boolean);
      const name = asset.kind === 'font' ? slug[1] : `Kenney ${slug.at(-1)}`;
      append(name, asset.license, body);
    }
  }
  for (const [name, pack] of Object.entries(json(`${audio}/sources.json`).families).sort()) {
    const { path, sha256 } = pack.licenseFile;
    append(`Kenney ${name}`, pack.license, verifiedRead(`${audio}/${path}`, sha256));
  }
  return [...notices.values()];
}

function generate() {
  const notices = [...bundledNotices(), ...assetNotices()];
  const entries = notices.map(([name, term, body]) => {
    if (!body.trim()) throw new Error(`Empty notice: ${name}`);
    return [`## ${name}`, '', term, '', '````text', body.trimEnd().replace(/^\n+/, ''), '````', ''].join('\n');
  });
  return [
    '# Third-party notices',
    '',
    'Generated by `node scripts/third-party-notices.mjs`. Game-Anything is covered by its [project licence](LICENSE).',
    'The components below retain their respective terms. License text accompanies a component when copied to a standalone game.',
    '',
    ...entries,
  ].join('\n');
}

function main(args) {
  const check = args.length === 1 && args[0] === '--check';
  if (args.length && !check) throw new Error('Usage: node scripts/third-party-notices.mjs [--check]');
  const generated = generate();
  if (check) {
    if (read(output) !== generated) {
      throw new Error(`${output} is stale. Run node scripts/third-party-notices.mjs.`);
    }
    console.log(`${output} is up to date.`);
  } else {
    writeFileSync(join(root, output), generated);
    console.log(`Wrote ${output}.`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
