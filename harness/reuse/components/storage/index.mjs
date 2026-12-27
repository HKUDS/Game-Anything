/** Stores unique objects in bounded locations. Units are chosen by the caller. */
export function create({ containers, items = [] }) {
  const places = new Map();
  const objects = new Map();
  const id = value => typeof value === 'string' && value.length > 0;
  for (const row of containers) {
    if (!id(row.id) || places.has(row.id) || !Number.isFinite(row.capacity) || row.capacity < 0) {
      throw new Error('Container IDs must be unique and capacities finite and nonnegative');
    }
    places.set(row.id, { id: row.id, capacity: row.capacity });
  }
  const used = location => [...objects.values()].filter(o => o.location === location).reduce((n, o) => n + o.size, 0);
  for (const row of items) {
    const size = row.size ?? 1;
    if (!id(row.id) || objects.has(row.id) || !places.has(row.location) || !Number.isFinite(size) || size <= 0) {
      throw new Error('Items need unique IDs, an existing location and a positive finite size');
    }
    if (used(row.location) + size > places.get(row.location).capacity) throw new Error('Initial contents exceed capacity');
    objects.set(row.id, { id: row.id, location: row.location, size });
  }
  const snapshot = () => ({
    containers: [...places.values()].map(p => ({ ...p, used: used(p.id) })),
    items: [...objects.values()].map(o => ({ ...o })),
  });
  return {
    snapshot,
    move(itemId, destination) {
      const item = objects.get(itemId), place = places.get(destination);
      if (!item || !place) return { changed: false, reason: 'unknown' };
      if (item.location === destination) return { changed: false, reason: 'same' };
      if (used(destination) + item.size > place.capacity) return { changed: false, reason: 'full' };
      const from = item.location;
      item.location = destination;
      return { changed: true, item: itemId, from, to: destination };
    },
  };
}

/** Moves divisible quantities between reservoirs without creating or losing them. */
export function createReservoirs(containers) {
  const places = new Map();
  for (const row of containers) {
    const amount = row.amount ?? 0;
    if (typeof row.id !== 'string' || !row.id || places.has(row.id) ||
        !Number.isFinite(row.capacity) || row.capacity < 0 ||
        !Number.isFinite(amount) || amount < 0 || amount > row.capacity) {
      throw new Error('Reservoirs need unique IDs and finite amounts within capacity');
    }
    places.set(row.id, { id: row.id, capacity: row.capacity, amount });
  }
  return {
    snapshot: () => [...places.values()].map(p => ({ ...p })),
    transfer(from, to, requested = Infinity) {
      if (!(requested >= 0) || (requested !== Infinity && !Number.isFinite(requested))) {
        throw new Error('Transfer amount must be nonnegative');
      }
      const source = places.get(from), destination = places.get(to);
      if (!source || !destination || source === destination) return { changed: false, moved: 0 };
      const moved = Math.min(requested, source.amount, destination.capacity - destination.amount);
      source.amount -= moved;
      destination.amount += moved;
      return { changed: moved > 0, moved };
    },
  };
}
