// Axes of the farm grid project to two diagonal tracks.
function drawFarm() {
  const point = (x, y, z = 0) => [410 + 39 * (x - y), 10 + 21 * (x + y) - z];
  let svg = '';
  const poly = (color, ...points) => {
    svg +=
      '<polygon fill="' + color + '" points="' + points.map((p) => point(...p)).join(' ') + '"/>';
  };
  function ground(x, y, w, d, color, z = 0) {
    poly(color, [x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]);
  }
  // Draw the two visible walls before the top face, in grid coordinates.
  function box(x, y, w, d, h, front, side, top, z = 0) {
    const a = x + w,
      b = y + d,
      t = z + h;
    poly(front, [x, b, z], [a, b, z], [a, b, t], [x, b, t]);
    poly(side, [a, y, z], [a, b, z], [a, b, t], [a, y, t]);
    ground(x, y, w, d, top, t);
  }
  // Anchor local SVG artwork at a projected grid point, keeping its shape upright.
  function stamp(x, y, content, z = 0, scale = 1) {
    svg +=
      '<g transform="translate(' + point(x, y, z) + ') scale(' + scale + ')">' + content + '</g>';
  }
  function tree(x, y, s) {
    stamp(
      x,
      y,
      '<ellipse rx="39" ry="15" cx="12" fill="#506c3638"/>' +
        '<path d="M0 0V-45" stroke="#78502f" stroke-width="10"/>' +
        '<path fill="#336c46" d="M-31-30Q-42-49-15-93Q0-119 16-92Q51-28 20-21Q-11-14-31-30"/>' +
        '<path fill="#549348" d="M-31-30Q-42-49-15-93Q0-119 10-92Q19-32-31-30"/>' +
        '<path fill="#87b84f" d="M-28-57Q-15-109 0-98Q-4-70-28-57"/>',
      0,
      s,
    );
  }
  // The barn and office share a footprint model with different doors and windows.
  function house(x, y, w, d, h, barn) {
    const a = x + w,
      b = y + d,
      m = y + d / 2,
      r = h + d * 11;
    ground(x + 0.3, y - 0.3, w + 0.6, d + 0.6, '#465b393d');
    box(x, y, w, d, h, barn ? '#d85c3e' : '#ffe6ad', barn ? '#aa3e31' : '#d69d63', '#ffe3bd');
    for (let i = 0; i < w; i += 0.25) ground(x + i, b, 0.025, 0.02, '#fff2dc', h);
    for (let i = 0; i <= w; i++)
      box(x + i, b, 0.055, 0.06, h, barn ? '#ed8760' : '#f6d4a0', '#bc7752', '#fff');
    for (const i of [0, w - 0.12]) box(x + i, b, 0.13, 0.09, h, '#fff1c9', '#dab787', '#fff');
    if (barn) {
      for (const i of [1, 3.55]) {
        box(x + i, b, 1.52, 0.1, 49, '#fff2ce', '#c68e65', '#fff');
        box(x + i + 0.1, b + 0.1, 1.32, 0.04, 43, '#743b32', '#652c29', '#71342d');
        stamp(
          x + i + 0.1,
          b + 0.15,
          '<path d="M0 0L51-15M0-43L51 28" stroke="#ffe8b9" stroke-width="4"/>',
        );
      }
    } else {
      box(x + 0.4, b, 0.76, 0.1, 46, '#35615f', '#143837', '#fff');
      for (const i of [1.65, 2.7]) {
        box(x + i, b, 0.8, 0.1, 31, '#fffbee', '#966642', '#fff', 18);
        box(x + i + 0.08, b + 0.12, 0.63, 0.03, 24, '#467680', '#285a64', '#fff', 21);
      }
    }
    poly(barn ? '#b74930' : '#f5cb91', [a, y, h], [a, m, r], [a, b, h]);
    stamp(a, m, '<circle r="10" fill="#fff3cd"/><circle r="7" fill="#35464a"/>', h + 9);
    const light = barn ? '#b43d2d' : '#3e6771',
      dark = barn ? '#802e25' : '#274756';
    poly(
      dark,
      [x - 0.25, m, r],
      [a + 0.25, m, r],
      [a + 0.25, y - 0.25, h - 5],
      [x - 0.25, y - 0.25, h - 5],
    );
    poly(
      light,
      [x - 0.25, m, r],
      [a + 0.25, m, r],
      [a + 0.25, b + 0.25, h - 5],
      [x - 0.25, b + 0.25, h - 5],
    );
    for (let i = x - 0.25; i < a + 0.25; i += 0.38)
      poly(
        '#ffffff26',
        [i, m, r],
        [i + 0.043, m, r],
        [i + 0.043, b + 0.25, h - 5],
        [i, b + 0.25, h - 5],
      );
    for (const [u, v, t] of [
      [m, b + 0.25, h - 5],
      [m, y - 0.25, h - 5],
    ]) {
      svg +=
        '<polyline points="' +
        [point(a + 0.25, v, t), point(a + 0.25, u, r), point(x - 0.25, u, r)].join(' ') +
        '" fill="none" stroke="#fff1ce" stroke-width="6"/>';
    }
    box(x - 0.25, b + 0.24, w + 0.5, 0.06, 6, '#ffe5bc', '#ddd', '#fff3cf', h - 10);
  }
  // Unit steps along either grid axis keep the rails aligned with the posts.
  function fence(x, y, n, dx, dy) {
    for (let i = 0; i < n; i++) {
      for (const z of [8, 19])
        box(x + i * dx, y + i * dy, dx + 0.06, dy + 0.06, 5, '#ffdea1', '#b37e4a', '#fff2c2', z);
    }
    for (let i = 0; i <= n; i++)
      box(x + i * dx, y + i * dy, 0.14, 0.14, 29, '#c38f51', '#92623a', '#ffe6ab');
  }
  ground(-20, -20, 60, 60, '#a8c96c');
  for (let i = -12; i < 28; i += 0.56) {
    ground(i, -13, 0.45, 13, '#e5bf61');
    ground(i, -13, 0.12, 13, '#fadb78');
    ground(i, 14, 0.32, 16, '#90b954');
  }
  for (let i = 0; i < 620; i++) {
    const x = ((i * 17.27) % 25) - 5,
      y = (i * 7.123) % 14;
    ground(x, y, 0.06 + (i % 3) * 0.045, 0.08, i % 4 ? '#95b95c' : '#d0df81');
  }
  ground(-6, 8.4, 14, 1.9, '#eed298');
  ground(4.5, 5.5, 21, 1.5, '#eed298');
  ground(13.45, 3, 2, 18, '#efd59c');
  ground(7.5, 4, 6, 2, '#eed298');
  for (let i = 0; i < 13; i++) tree(i * 1.36, 0.4, 0.7 + (i % 4) * 0.11);
  for (let i = 2; i < 14; i++) tree(-0.7, i, 0.68 + (i % 3) * 0.15);
  stamp(
    2,
    2,
    '<ellipse rx="52" ry="22" fill="#45623944"/>' +
      '<path fill="#94abb2" d="M-44 0V-92H44V0Q0 33-44 0"/>' +
      '<path fill="#d2dfd8" d="M-44 0V-92H6V16Q-24 16-44 0"/>' +
      '<path d="M-44-31Q0 0 44-31M-44-65Q0-34 44-65" fill="none" stroke="#607f87" stroke-width="4"/>' +
      '<path fill="#426675" d="M-49-91Q0-52 49-91L0-127Z"/>' +
      '<path fill="#668794" d="M-49-91Q-25-72 0-73V-127Z"/>',
  );
  house(1, 4, 6, 4, 75, true);
  house(9, 2, 4, 3, 62, false);
  tree(14.5, 2, 0.95);
  ground(7, 7.45, 6, 5, '#c99762');
  ground(7.1, 7.55, 5.8, 4.8, '#e5b97b');
  for (let i = 0; i < 64; i++)
    ground(7.2 + ((i * 1.91) % 5.5), 7.65 + ((i * 1.17) % 4.5), 0.15, 0.09, '#cf9d65');
  fence(7, 7.45, 6, 1, 0);
  fence(7, 7.45, 5, 0, 1);
  svg += '<g id="herd"></g>';
  fence(7, 12.45, 6, 1, 0);
  fence(13, 7.45, 5, 0, 1);
  for (let i = 0; i < 5; i++) {
    box(3 + (i % 3), 10.7 + Math.floor(i / 3), 0.94, 0.94, 30, '#f8cb54', '#ca8f36', '#ffe28c');
    for (const t of [0.2, 0.7])
      box(
        3 + (i % 3) + t,
        10.7 + Math.floor(i / 3),
        0.05,
        0.95,
        31,
        '#b67e39',
        '#b67e39',
        '#ce9945',
      );
  }
  for (const [x, y, s] of [
    [4, 13, 1.2],
    [6, 14, 0.9],
    [15.9, 9, 1.2],
    [16.4, 11, 0.85],
    [17, 12, 1.4],
    [14, 15, 1],
  ])
    tree(x, y, s);
  document.querySelector('#world').innerHTML = svg;
}
/** Reuse SVG nodes while a production cohort remains on the farm. */
function drawHerd(queue) {
  const animal = sheepFarm
    ? '<ellipse rx="23" ry="9" fill="#81573544"/>' +
      '<path d="M-13 0v-14M10 3V-9M16 0V-12" stroke="#483e39" stroke-width="4"/>' +
      '<path fill="#e1d7bc" d="M-20-17Q-24-3-12-5Q-4 2 3-4Q17 0 18-16Z"/>' +
      '<path fill="#fff9e7" d="M-20-13Q-26-22-17-25Q-16-33-7-31Q1-37 7-30Q17-33 19-23L12-10Q4-5-2-10Q-9-5-14-12Z"/>' +
      '<g fill="#534846">' +
      '<ellipse cx="17" cy="-17" rx="9" ry="11"/>' +
      '<ellipse cx="8" cy="-21" rx="6" ry="3"/>' +
      '<ellipse cx="24" cy="-22" rx="5" ry="3"/>' +
      '</g>' +
      '<ellipse cx="16" cy="-26" rx="9" ry="5" fill="#fff9e7"/>' +
      '<circle cx="17" cy="-18" r="1.7" fill="white"/>' +
      '<ellipse cx="22" cy="-11" rx="3" ry="2" fill="#352b29"/>'
    : '<ellipse rx="24" ry="10" fill="#81573544"/>' +
      '<path stroke="#ad594c" stroke-width="5" d="M-13 0v-10M9 4V-9M17 0V-12"/>' +
      '<ellipse cy="-14" rx="20" ry="13" fill="#ef8c79"/>' +
      '<ellipse cx="-3" cy="-18" rx="17" ry="10" fill="#ffb5a0"/>' +
      '<circle cx="13" cy="-13" r="12" fill="#ffa18c"/>' +
      '<path fill="#d76a62" d="M5-18L1-29L13-23M16-23L24-29L23-17"/>' +
      '<circle cx="14" cy="-15" r="2"/>' +
      '<ellipse cx="22" cy="-9" rx="6" ry="5" fill="#de7168"/>' +
      '<path stroke="#813932" d="M21-10v2m4-2v2"/>';
  const herd = document.querySelector('#herd');
  // A new simulation starts with a different production queue.
  if (herd.queue !== queue) {
    herd.replaceChildren();
    herd.queue = queue;
    herd.nextSlot = 0;
  }
  const live = new Set(queue.map((c) => c.born));
  const previous = new Set();
  for (const node of [...herd.children]) {
    const born = Number(node.dataset.born);
    if (!live.has(born)) {
      node.remove();
      continue;
    }
    previous.add(born);
  }

  // At most 16 of 18 places are needed over any full production cycle.
  // Reserve the others so new arrivals need not replace a sold animal in place.
  const delay = queue.length;
  // Successive differences distribute the available places evenly across birth months.
  const quota = (month) => Math.floor((16 * month) / delay);
  queue.forEach(({ born, own }) => {
    if (!own || previous.has(born)) return;
    const count = Math.min(Math.ceil(own / 55), quota(born + 1) - quota(born));
    for (let k = 0; k < count; k++) {
      const i = herd.nextSlot;
      herd.nextSlot = (i + 1) % 18;
      const j = (i * 7) % 18,
        x = 7.65 + (j % 6) * 0.91,
        y = 8.35 + Math.floor(j / 6) * 1.5 + 0.24 * Math.sin(i * 4);
      const node = document.createElementNS(herd.namespaceURI, 'g');
      node.dataset.born = born;
      node.dataset.slot = i;
      node.setAttribute(
        'transform',
        'translate(' +
          (410 + 39 * (x - y)) +
          ',' +
          (10 + 21 * (x + y)) +
          ') scale(' +
          (i % 3 ? 1 : -1) +
          ',1)',
      );
      node.innerHTML =
        '<g class="growth"><g class="animal" style="animation-delay:-' +
        i * 0.73 +
        's">' +
        animal +
        '</g></g>';
      if (delay === 1) node.firstElementChild.classList.add('singleMonth');
      herd.append(node);
    }
  });
  for (const node of herd.children) {
    const age = queue.at(-1).born - Number(node.dataset.born);
    // A one-month cohort has no intermediate frame. CSS animates its growth on arrival.
    const size = delay === 1 ? 1.09 : 0.56 + (0.53 * age) / (delay - 1);
    node.firstElementChild.style.transform = 'scale(' + size + ')';
  }
}
