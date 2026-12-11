// The template supplies geometry in logical pixels and calls the painters in layer order.
export const methods = Object.freeze(['background', 'entity', 'tile', 'link', 'surface', 'meter', 'hint', 'effect']);

export function role(paint, states = []) {
  return { paint, states };
}

export function coverage(pack, requested) {
  const missing = requested.flatMap(({ method, role, states = [] }) => {
    const roles = pack[method]?.roles;
    const declared = roles && Object.hasOwn(roles, role) && roles[role];
    if (typeof declared?.paint !== 'function') return [{ method, role, states }];
    const absent = states.filter((state) => !declared.states.includes(state));
    return absent.length ? [{ method, role, states: absent }] : [];
  });
  return { covered: requested.length - missing.length, total: requested.length, missing };
}

const overlayMethods = new Set(['surface', 'meter', 'hint']);
const lookPacks = new WeakMap();

// Inspect the same assembled pack that the host actually dispatches to.
export function registerLook(look, pack) {
  lookPacks.set(look, pack);
}

export function packForLook(look) {
  return lookPacks.get(look);
}

function projected(descriptor, project) {
  if (descriptor.space !== 'world') return descriptor;
  if (!project) throw new Error('World look descriptors need a host projection');
  const { at, points, path, anchors, box, bounds, footprint, area } = descriptor;
  const rect = (r) => ({ ...r, ...project(r) });
  const convert = (p) => {
    if (!Array.isArray(p)) return project(p);
    const { x, y } = project({ x: p[0], y: p[1], z: p[2] });
    return [x, y];
  };
  return { ...descriptor, space: 'screen', at: at && project(at), points: points?.map(convert), path: path?.map(convert),
    anchors: anchors && Object.fromEntries(Object.entries(anchors).map(([name, anchor]) => [name, project(anchor)])),
    box: box && rect(box), bounds: bounds && rect(bounds),
    footprint: footprint && rect(footprint), area: area && rect(area) };
}

export function createLook(pack, { content } = {}) {
  let host;
  let board;
  let boardKey;
  let foreground;
  const resolution = pack.resolution ?? 1;
  const look = {};
  registerLook(look, pack);
  for (const method of methods) {
    const { fallback, roles } = pack[method];
    look[method] = (descriptor) => {
      const specific = Object.hasOwn(roles, descriptor.role);
      const paint = specific ? roles[descriptor.role].paint : fallback;
      const { contentRole } = descriptor;
      if (contentRole !== undefined && !content) throw new Error(`Missing content binding for role "${contentRole}"`);
      const binding = contentRole === undefined ? content?.get(descriptor.role) : content.require(contentRole);
      if (overlayMethods.has(method) && descriptor.element) {
        const { dataset } = descriptor.element;
        dataset.look = method;
        dataset.lookRole = descriptor.role;
        dataset.lookVariant = descriptor.variant ?? '';
        dataset.lookState = descriptor.state ?? '';
        if (specific) delete dataset.lookFallback;
        else dataset.lookFallback = '';
        return descriptor.element;
      }
      if (!host) throw new Error(`Call look.${method} inside a look frame or supply an overlay element`);
      const { ctx, project } = host;
      ctx.save();
      try {
        const d = projected(binding ? { ...descriptor, content: binding } : descriptor, project);
        if (!specific && method === 'entity' && typeof d.size === 'object') {
          return paint(host, { ...d, size: Math.min(d.size.width / 100, d.size.height / 72) });
        }
        return paint(host, d);
      }
      finally { ctx.restore(); }
    };
  }
  look.frame = (output, frame, key, fixed, dynamic) => {
    const { w, h } = frame.viewport;
    if (w <= 0 || h <= 0) return;
    const width = Math.ceil(w * resolution);
    const height = Math.ceil(h * resolution);
    const next = JSON.stringify([w, h, key]);
    const canvas = () => output.canvas.ownerDocument.createElement('canvas');
    const draw = (ctx, layers) => {
      host = { ...frame, ctx, time: frame.reducedMotion ? 0 : frame.time };
      ctx.setTransform(resolution, 0, 0, resolution, 0, 0);
      try { layers(); }
      finally { host = undefined; }
    };
    if (boardKey !== next) {
      board ??= canvas();
      board.width = width;
      board.height = height;
      draw(board.getContext('2d', { alpha: false }), fixed);
      boardKey = next;
    }
    if (resolution === 1) {
      output.drawImage(board, 0, 0, w, h);
      host = { ...frame, ctx: output, time: frame.reducedMotion ? 0 : frame.time };
      try { dynamic(); }
      finally { host = undefined; }
    } else {
      foreground ??= canvas();
      if (foreground.width !== width || foreground.height !== height) {
        foreground.width = width;
        foreground.height = height;
      }
      const ctx = foreground.getContext('2d', { alpha: false });
      ctx.resetTransform();
      ctx.drawImage(board, 0, 0);
      draw(ctx, dynamic);
      output.save();
      output.imageSmoothingEnabled = false;
      output.drawImage(foreground, 0, 0, w, h);
      output.restore();
    }
  };
  return look;
}
