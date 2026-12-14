local grip = { g = 9.80665, dry = 0.70, wet = 0.50, soaked = 0.30, reaction = 1.1, onset = 0.85 }
local sqrt, min, max = math.sqrt, math.min, math.max
function grip.surface(wheel, rain)
  if rain >= 0.65 or wheel == 173 or wheel == 125 then return grip.soaked end -- PUDDLE, WATER
  if (wheel >= 18 and wheel <= 24) or (wheel >= 31 and wheel <= 48) then
    if rain > 0 or wheel == 20 or wheel == 24 then return 0.35 end
    return 0.45
  end
  if rain > 0 then return grip.wet end
  return grip.dry
end

function grip.coefficient(wheels, rain, strength)
  local difference = 0
  for _, material in ipairs(wheels) do difference = difference + (grip.surface(material, rain) - grip.dry) end
  local mean = #wheels > 0 and difference / #wheels or grip.surface(0, rain) - grip.dry
  return grip.dry + mean * strength
end

-- Subtract world-space velocities first so changing heading cannot create acceleration.
function grip.acceleration(vx, vy, px, py, dt, fx, fy)
  local length = sqrt(fx * fx + fy * fy)
  if dt <= 0 or length < 0.001 then return 0, 0 end
  local ax, ay = (vx - px) / dt, (vy - py) / dt
  return (ax * fx + ay * fy) / length, (ax * fy - ay * fx) / length
end

function grip.circle(longitudinal, lateral, mu, strength)
  local demand = sqrt(longitudinal * longitudinal + lateral * lateral)
  local used = demand / (mu * grip.g)
  local slip = min(1, max(0, (used - grip.onset) / (1 - grip.onset)))
  return used, mu * (1 - 0.12 * slip * strength), demand / grip.g
end

function grip.tractionScale(cap, vanillaFactor)
  return min(1, (cap / grip.dry) / vanillaFactor)
end

function grip.brakeScale(mu, measuredMu, currentScale)
  return max(0.5, min(2, currentScale * mu / measuredMu))
end

function grip.stopDistance(speed, mu, reacting)
  return (reacting and speed * grip.reaction or 0) + speed * speed / (2 * mu * grip.g)
end

function grip.cargoVelocity(longitudinal, lateral, vx, vy, dt)
  local static = 0.50 * grip.g
  local demand = sqrt(lateral * lateral + longitudinal * longitudinal)
  if vx == 0 and vy == 0 and demand <= static then return 0, 0 end
  local x, y = vx - lateral * dt, vy - longitudinal * dt
  local speed = sqrt(x * x + y * y)
  local drag = static * 0.75 * dt
  if speed <= drag then return 0, 0 end
  local scale = 1 - drag / speed
  return x * scale, y * scale
end

GARealGripModel = grip
return grip
