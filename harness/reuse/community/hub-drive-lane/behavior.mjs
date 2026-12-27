const VMAX = 11;
const CAR_LEN = 1.5;
const MIN_GAP = 0.55;
const HEADWAY = 0.62;
export function driveLane(cars, stops, dt, light) {
  if (!(dt > 0 && dt <= .05)) throw RangeError('dt');
  const lane={cars:cars.map(c=>({...c})),stops:stops.map(u=>({u})),kind:'main'};
  const s={}, view={simT:0}, aspect=()=>light;
      for (let i = 0; i < lane.cars.length; i++) {
        const car = lane.cars[i];
        const lead = lane.cars[i - 1];
        let want = VMAX;
        if (lead) want = Math.min(want, Math.max(0, (lead.u - lead.len / 2 - (car.u + car.len / 2) - MIN_GAP) / HEADWAY));
        const stop = lane.stops.find((st) => st.u >= car.u + car.len / 2 - 0.05);
        car.braking = false;
        if (stop) {
          const group = lane.kind === 'main' ? 'main' : 'cross';
          const asp = aspect(s, stop.k, group, view.simT);
          const dist = stop.u - (car.u + car.len / 2);
          if (asp !== 'green' && !(asp === 'amber' && dist < car.v * 0.25)) {
            want = Math.min(want, Math.max(0, dist * 2.4));
            if (dist < 0.08) want = 0;
            car.braking = dist < 6;
          }
        }
        car.v = want < car.v ? want : Math.min(want, car.v + 16 * dt);
        car.u += car.v * dt;
  }
  return lane.cars;
}
