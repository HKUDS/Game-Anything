local grip, config = GARealGripModel, GARealGripConfig
assert(type(config.strength) == 'number' and config.strength >= 50 and config.strength <= 100, 'Real Grip: strength must be 50–100')
assert(type(config.vanillaWetFactor) == 'number' and config.vanillaWetFactor > 0 and config.vanillaWetFactor <= 1,
  'Real Grip: vanillaWetFactor must be greater than 0 and at most 1')
local strength = config.strength / 100
local abs, min, max, sqrt = math.abs, math.min, math.max, math.sqrt
local handling, peak, slide, brake = 'CHandlingData', 'fTractionCurveMax', 'fTractionCurveMin', 'fBrakeForce'
local box = GetHashKey('prop_cs_cardbox_01')
local state, held
local pickup, brakeScalesByModel = {}, {}
for _, name in ipairs({ 'bison', 'bison2', 'bison3', 'bobcatxl', 'caracara2', 'contender', 'dloader', 'everon',
    'everon2', 'guardian', 'kamacho', 'rebel', 'rebel2', 'riata', 'sadler', 'sadler2', 'sandking', 'sandking2', 'yosemite', 'yosemite3' }) do
  pickup[GetHashKey(name)] = true
end

local function setHandling(s, field, value)
  local previous = s.written[field]
  local original = s.original[field]
  if value == (previous or original) then return end
  if value == original then
    s.written[field] = nil
    -- A separate handling resource may have overwritten our value.
    if abs(GetVehicleHandlingFloat(s.vehicle, handling, field) - previous) >= 0.0001 then return end
  else
    s.written[field] = value
  end
  SetVehicleHandlingFloat(s.vehicle, handling, field, value)
end

local function clearVehicle()
  if not state then return end
  if DoesEntityExist(state.vehicle) then
    for field in pairs(state.written) do setHandling(state, field, state.original[field]) end
  end
  if state.cargo then
    if state.cargo.object then DeleteEntity(state.cargo.object) end
    SetModelAsNoLongerNeeded(box)
  end
  state = nil
end

local function attachCargo(vehicle, cargo)
  AttachEntityToEntity(cargo.object, vehicle, -1, cargo.x, cargo.y, cargo.z, 0.0, 0.0, 0.0,
    false, false, false, false, 2, true)
end

local function updateCargo(s, longitudinal, lateral, dt)
  local cargo = s.cargo
  if not cargo then return end
  if not cargo.object then
    if not HasModelLoaded(box) then return end
    local pos = GetEntityCoords(s.vehicle)
    local object = CreateObjectNoOffset(box, pos.x, pos.y, pos.z, false, false, false)
    if object == 0 then return end
    cargo.object = object
    attachCargo(s.vehicle, cargo)
  end
  cargo.vx, cargo.vy = grip.cargoVelocity(longitudinal, lateral, cargo.vx, cargo.vy, dt)
  local nextX, nextY = cargo.x + cargo.vx * dt, cargo.y + cargo.vy * dt
  local x, y = max(-cargo.side, min(cargo.side, nextX)), max(cargo.rear, min(cargo.front, nextY))
  if x ~= nextX then cargo.vx = 0 end
  if y ~= nextY then cargo.vy = 0 end
  if x == cargo.x and y == cargo.y then return end
  cargo.x, cargo.y = x, y
  attachCargo(s.vehicle, cargo)
end

local function enterVehicle(vehicle, model)
  local original = {}
  for _, field in ipairs({ peak, slide, brake }) do original[field] = GetVehicleHandlingFloat(vehicle, handling, field) end
  brakeScalesByModel[model] = brakeScalesByModel[model] or {}
  local s = { vehicle = vehicle, original = original, written = {}, brakeScales = brakeScalesByModel[model],
    used = 0, along = 0, side = 0, nextReact = 0 }
  if config.looseCargo and (pickup[model] or GetVehicleClass(vehicle) == 12) then
    local low, high = GetModelDimensions(model)
    s.cargo = { x = 0, y = low.y * 0.65, z = low.z + (high.z - low.z) * 0.47, vx = 0, vy = 0,
      side = high.x * 0.38, rear = low.y * 0.84, front = low.y * 0.44 }
    RequestModel(box)
  end
  return s
end

local function updateVehicle(s, v, now)
  local vehicle = s.vehicle
  local dt = s.time and (now - s.time) / 1000 or 0
  local grounded = not IsEntityInAir(vehicle) and not IsEntityInWater(vehicle)
  if grounded then
    local wheels = {}
    for i = 1, GetVehicleNumberOfWheels(vehicle) do wheels[i] = GetVehicleWheelSurfaceMaterial(vehicle, i - 1) end
    local rain = GetRainLevel()
    local mu = grip.coefficient(wheels, rain, strength)
    local along, side = 0, 0
    if s.grounded and dt > 0 and dt <= 0.25 then
      local f = GetEntityForwardVector(vehicle)
      along, side = grip.acceleration(v.x, v.y, s.velocity.x, s.velocity.y, dt, f.x, f.y)
      local weight = 1 - math.exp(-dt / 0.10)
      along, side = s.along + (along - s.along) * weight, s.side + (side - s.side) * weight
      updateCargo(s, along, side, dt)
    end
    local used, cap, loading = grip.circle(along, side, mu, strength)
    s.along, s.side, s.used, s.mu = along, side, used, mu
    local baseline = s.original[peak]
    if s.original[slide] > 0 and s.original[slide] < baseline then
      local scale = grip.tractionScale(cap, rain > 0 and config.vanillaWetFactor or 1)
      setHandling(s, peak, baseline * scale)
      setHandling(s, slide, s.original[slide] * scale)
    end
    if config.passengers and loading >= 0.40 and now >= s.nextReact then
      for seat = 0, GetVehicleMaxNumberOfPassengers(vehicle) - 1 do
        local ped = GetPedInVehicleSeat(vehicle, seat)
        if ped ~= 0 and not IsPedAPlayer(ped) then PlayPedAmbientSpeechNative(ped, 'GENERIC_SHOCKED_HIGH', 'SPEECH_PARAMS_FORCE') end
      end
      s.nextReact = now + 2500
    end
  else
    s.along, s.side, s.used = 0, 0, 0
  end
  s.time, s.velocity, s.grounded = now, v, grounded
end

local function recordStop(s, v, forward, speed, pedal, scale)
  local vehicle, run = s.vehicle, s.stop
  if IsControlPressed(0, 71) or HasEntityCollidedWithAnything(vehicle) then s.stop = nil; return end
  if not s.brakeHeld and speed * 3.6 >= 30 then
    run = { pos = GetEntityCoords(vehicle), x = v.x / speed, y = v.y / speed, speed = speed, mu = s.mu,
      full = true, peak = 0, scale = scale }
    s.stop = run
  end
  if not run then return end
  local pos = GetEntityCoords(vehicle)
  local dx, dy = pos.x - run.pos.x, pos.y - run.pos.y
  local distance = dx * run.x + dy * run.y
  local heading = (forward.x * run.x + forward.y * run.y) / sqrt(forward.x ^ 2 + forward.y ^ 2)
  if abs(s.mu - run.mu) > 0.000001 or heading < math.cos(math.rad(5)) or abs(dx * run.y - dy * run.x) > 0.75 then
    s.stop = nil
    return
  end
  run.full = run.full and pedal >= 0.95
  run.peak = max(run.peak, -s.along)
  if speed > 0.10 then return end
  local predicted = grip.stopDistance(run.speed, run.mu)
  print(('[Real Grip] start_kmh=%.1f mu=%.3f predicted_m=%.2f measured_m=%.2f peak_mps2=%.2f brake_scale=%.3f full_pedal=%s')
    :format(run.speed * 3.6, run.mu, predicted, distance, run.peak, run.scale, tostring(run.full)))
  if run.full and distance > 0 and run.scale > 0 and abs(pos.z - run.pos.z) <= 0.15 + 0.02 * distance then
    local measuredMu = run.mu * predicted / distance
    s.brakeScales[run.mu] = grip.brakeScale(run.mu, measuredMu, run.scale)
  end
  s.stop = nil
end

local function updateBrake(s, v, pedal)
  local baseline = s.original[brake]
  if pedal <= 0 then
    s.stop, s.brakeHeld = nil, false
    setHandling(s, brake, baseline)
    return
  end
  local speed = sqrt(v.x * v.x + v.y * v.y)
  local forward = GetEntityForwardVector(s.vehicle)
  -- At rest the brake input also commands reverse. Only tune forward braking.
  local movingForward = speed > 0.10 and v.x * forward.x + v.y * forward.y > 0
  local scale = baseline > 0 and (s.brakeScales[s.mu] or 1) or 0
  if movingForward then setHandling(s, brake, baseline * scale) else setHandling(s, brake, baseline) end
  if movingForward or (s.stop and speed <= 0.10) then recordStop(s, v, forward, speed, pedal, scale) else s.stop = nil end
  s.brakeHeld = true
end

local function drawCircle(s)
  local x, y, radius = 0.936, 0.87, 0.025
  local ratio = GetAspectRatio(false)
  for i = 0, 15 do
    local angle = i * math.pi / 8
    DrawRect(x + math.cos(angle) * radius / ratio, y + math.sin(angle) * radius,
      0.003 / ratio, 0.003, 220, 224, 228, 125)
  end
  local scale = radius / (s.mu * grip.g * max(1, s.used))
  local red, green, blue = 235, 239, 245
  if s.used >= grip.onset then red, green, blue = 245, 168, 81 end
  DrawRect(x + s.side * scale / ratio, y - s.along * scale, 0.008 / ratio, 0.008, red, green, blue, 215)
end

local function drawStop(s, v, reacting)
  local speed = sqrt(v.x * v.x + v.y * v.y)
  if speed < 2 then return end
  local pos = GetEntityCoords(s.vehicle)
  local time = grip.stopDistance(speed, s.mu, reacting) / speed
  local x, y = pos.x + v.x * time, pos.y + v.y * time
  local found, z = GetGroundZFor_3dCoord(x, y, pos.z + 4.0, false)
  if found and abs(z - pos.z) < 4 then
    DrawMarker(1, x, y, z + 0.035, 0.0, 0.0, 0.0, 0.0, 0.0, GetHeadingFromVector_2d(v.x, v.y),
      2.6, 0.16, 0.03, 221, 230, 236, 92, false, false, 2, false, nil, nil, false)
  end
end

if config.stopLine then
  RegisterCommand('+ga_real_grip_stop', function() held = true end, false)
  RegisterCommand('-ga_real_grip_stop', function() held = false end, false)
  RegisterKeyMapping('+ga_real_grip_stop', config.stopKeyLabel, 'keyboard', 'F7')
end

AddEventHandler('onClientResourceStop', function(resource)
  if resource == GetCurrentResourceName() then clearVehicle() end
end)
CreateThread(function()
  while true do
    local ped = PlayerPedId()
    local vehicle = GetVehiclePedIsIn(ped, false)
    local model = vehicle ~= 0 and GetEntityModel(vehicle)
    if vehicle ~= 0 and GetPedInVehicleSeat(vehicle, -1) == ped and IsThisModelACar(model) then
      if not state or state.vehicle ~= vehicle then clearVehicle(); state = enterVehicle(vehicle, model) end
      local now, velocity = GetGameTimer(), GetEntityVelocity(vehicle)
      if not state.time or now - state.time >= 50 then updateVehicle(state, velocity, now) end
      local driving = state.grounded and not IsPauseMenuActive()
      local handbrake = IsControlPressed(0, 76)
      local pedal = driving and not handbrake and GetControlNormal(0, 72) or 0
      updateBrake(state, velocity, pedal)
      if driving then
        if config.hud then drawCircle(state) end
        if config.stopLine and not handbrake and (held or pedal > 0) then drawStop(state, velocity, pedal <= 0) end
      end
    else
      clearVehicle()
    end
    Wait(state and 0 or 150)
  end
end)
