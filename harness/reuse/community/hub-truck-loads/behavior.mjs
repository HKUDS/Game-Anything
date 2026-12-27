const BAY = 4;
const DEAD = 4;
function truckLoads(nodes, bays, truck, xf) {
    const loads = nodes.map((n) => (n.deck ? DEAD : 0));
    truck.axles.forEach((share, i) => {
      const x = xf - i * truck.spacing;
      if (x < 0 || x > bays * BAY) return;
      const w = truck.weight * share, p = x / BAY, k = Math.min(bays - 1, Math.floor(p)), f = p - k;
      loads[k] += w * (1 - f);
      loads[k + 1] += w * f;
    });
    return loads;
  }
export { truckLoads };
