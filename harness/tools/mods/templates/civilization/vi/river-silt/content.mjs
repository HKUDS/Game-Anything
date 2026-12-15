import { createHash } from 'node:crypto';
import { gatheringStorm, riverSiltActions } from '../../../../../../cli/lib/mod/adapters/civilization-vi.mjs';

const MAX_LOSS = 2;
const LOSS = 'GA_RIVER_SILT_LOSS';
const PREFIX = 'GA_RIVER_SILT';
const PROJECT = 'PROJECT_GA_RIVER_SILT_RECOVERY';
const NOTICE = 'NOTIFICATION_GA_RIVER_SILT_EROSION';
const NAME = 'LOC_GA_RIVER_SILT_RECOVERY';
const DESCRIPTION = 'LOC_GA_RIVER_SILT_RECOVERY_DESCRIPTION';
const MESSAGE = 'LOC_GA_RIVER_SILT_EROSION';

export function checkParams(params) {
  const problems = [];
  for (const [key, min, max] of [['turnsPerLossStep', 1, 4], ['recoveryTurns', 4, 12], ['turnsPerErosionStep', 4, 16]]) {
    const value = params?.[key];
    if (!Number.isInteger(value) || value < min || value > max) {
      problems.push(`${key} must be an integer from ${min} to ${max}`);
    }
  }
  if (typeof params?.deltaErosion !== 'boolean') problems.push('deltaErosion must be a boolean');
  return problems;
}

function gameplay({ turnsPerLossStep, recoveryTurns, turnsPerErosionStep, deltaErosion }) {
  return `local stepTurns, maxLoss = ${turnsPerLossStep}, ${MAX_LOSS}
local recoveryTurns, erosionTurns = ${recoveryTurns}, ${turnsPerErosionStep}
local deltaErosion = ${deltaErosion}
local lossKey, clockKey, legacyRecoveryKey = "${LOSS}", "${PREFIX}_CLOCK", "${PREFIX}_RECOVERY"
local recoveryKeys = { "${PREFIX}_RECOVERY_UNTIL_1", "${PREFIX}_RECOVERY_UNTIL_2" }
local project = GameInfo.Projects["${PROJECT}"].Index
local dam, coast = GameInfo.Districts["DISTRICT_DAM"].Index, GameInfo.Terrains["TERRAIN_COAST"].Index
local direction, flow = DirectionTypes, FlowDirectionTypes

-- Each shared edge is stored on its west, northwest or northeast bank.
-- These three flows run clockwise around that bank, from the previous corner to the next.
local storedEdges = {
  { direction.DIRECTION_EAST, "GetRiverEFlowDirection", flow.FLOWDIRECTION_SOUTH, flow.FLOWDIRECTION_NORTH },
  { direction.DIRECTION_SOUTHEAST, "GetRiverSEFlowDirection", flow.FLOWDIRECTION_SOUTHWEST, flow.FLOWDIRECTION_NORTHEAST },
  { direction.DIRECTION_SOUTHWEST, "GetRiverSWFlowDirection", flow.FLOWDIRECTION_NORTHWEST, flow.FLOWDIRECTION_SOUTHEAST },
}

local function adjacent(plot, d)
  return Map.GetAdjacentPlot(plot:GetX(), plot:GetY(), d % direction.NUM_DIRECTION_TYPES)
end

local function corner(a, b, third, side)
  if not third then return a .. ":" .. b .. ":edge:" .. side end
  local ids = { a, b, third:GetIndex() }
  table.sort(ids)
  return table.concat(ids, ":")
end

local function directedEdge(a, b, from, to)
  local bank = Map.GetPlotByIndex(from)
  if not bank then return end
  for _, spec in ipairs(storedEdges) do
    local d, getter, clockwise, counterclockwise = spec[1], spec[2], spec[3], spec[4]
    local other = adjacent(bank, d)
    if other and other:GetIndex() == to then
      local value = bank[getter](bank)
      if value ~= clockwise and value ~= counterclockwise then return end
      local before, after = adjacent(bank, d - 1), adjacent(bank, d + 1)
      if value == counterclockwise then before, after = after, before end
      return { a = a, b = b, start = corner(a, b, before, "start"),
        finish = corner(a, b, after, "finish"), nextBank = after }
    end
  end
end

local function downstream(river, damIndex)
  local outgoing, incident, damEdges = {}, {}, {}
  for _, pair in ipairs(river.Edges) do
    local a, b = pair[1], pair[2]
    local edge = directedEdge(a, b, a, b) or directedEdge(a, b, b, a)
    if not edge then return end
    outgoing[edge.start] = outgoing[edge.start] == nil and edge or false
    incident[a], incident[b] = (incident[a] or 0) + 1, (incident[b] or 0) + 1
    if a == damIndex or b == damIndex then damEdges[edge] = true end
  end

  -- Begin after the last edge beside the Dam. Skip ambiguous Dam placements.
  local exit
  for edge in pairs(damEdges) do
    local nextEdge = outgoing[edge.finish]
    if nextEdge == false then return end
    if not damEdges[nextEdge] then
      if exit then return end
      exit = edge
    end
  end
  if not exit then return end

  local seen, reached = {}, {}
  local last, edge = nil, outgoing[exit.finish]
  while edge do
    if seen[edge] or damEdges[edge] then return end
    seen[edge], last = true, edge
    reached[edge.a], reached[edge.b] = (reached[edge.a] or 0) + 1, (reached[edge.b] or 0) + 1
    edge = outgoing[edge.finish]
  end
  -- A bank touching a non-descendant edge could straddle the Dam or a tributary.
  for index, count in pairs(reached) do
    if count ~= incident[index] then reached[index] = nil end
  end
  return reached, edge == nil and last or nil
end

local function addRecovery(plot, expires)
  for _, key in ipairs(recoveryKeys) do
    if (plot:GetProperty(key) or 0) == 0 then
      plot:SetProperty(key, expires)
      return true
    end
  end
end

local function advance(plot, turn)
  local currentLoss = plot:GetProperty(lossKey) or 0
  local loss, active = currentLoss, 0
  -- Give recovered steps from older saves one full interval before they wear off.
  local legacy = plot:GetProperty(legacyRecoveryKey) or 0
  if legacy > 0 then
    for _ = 1, legacy do addRecovery(plot, turn + recoveryTurns) end
    plot:SetProperty(legacyRecoveryKey, 0)
  end
  for _, key in ipairs(recoveryKeys) do
    local expires = plot:GetProperty(key) or 0
    if expires > turn then
      active = active + 1
    elseif expires > 0 then
      plot:SetProperty(key, 0)
      loss = loss + 1
    end
  end
  -- Recovery masks accrued loss. Exposure can still add a step up to the usual cap.
  if loss + active < maxLoss then
    local clock = (plot:GetProperty(clockKey) or 0) + 1
    if clock >= stepTurns then
      loss, clock = loss + 1, 0
    end
    plot:SetProperty(clockKey, clock)
  end
  if loss ~= currentLoss then plot:SetProperty(lossKey, loss) end
end

local function recover(playerID, cityID, projectID, _, _, _, cancelled)
  if cancelled or projectID ~= project then return end
  local expires = Game.GetCurrentGameTurn() + recoveryTurns
  for index = 0, Map.GetPlotCount() - 1 do
    local plot = Map.GetPlotByIndex(index)
    local loss = plot:GetProperty(lossKey) or 0
    if loss > 0 and plot:GetOwner() == playerID and not plot:IsWater() then
      local city = Cities.GetPlotPurchaseCity(index)
      if city and city:GetID() == cityID and addRecovery(plot, expires) then
        plot:SetProperty(lossKey, loss - 1)
      end
    end
  end
end

local function sea(plot)
  return plot and plot:IsWater() and not plot:IsLake()
end

local function emptyLand(plot)
  return not plot:IsWater() and plot:IsFlatlands() and not plot:IsImpassable()
    and not plot:IsOwned() and not plot:IsCity() and not plot:IsUnit() and not plot:IsRoute()
    and plot:GetFeatureType() < 0 and plot:GetResourceType() < 0 and plot:GetImprovementType() < 0
    and plot:GetDistrictType() < 0 and plot:GetWonderType() < 0
end

local function erode(reached, mouth, riverID, mouths)
  local a, b = Map.GetPlotByIndex(mouth.a), Map.GetPlotByIndex(mouth.b)
  if not (sea(a) or sea(b) or sea(mouth.nextBank)) then return end
  if mouth.b < mouth.a then a, b = b, a end
  local key = "${PREFIX}_EROSION_" .. riverID .. "_" .. mouth.finish
  if mouths[key] then return end
  mouths[key] = true
  local elapsed = math.min(erosionTurns, (Game.GetProperty(key) or 0) + 1)
  Game.SetProperty(key, elapsed)
  if elapsed < erosionTurns then return end
  for _, plot in ipairs({ a, b }) do
    if reached[plot:GetIndex()] and emptyLand(plot) then
      TerrainBuilder.SetTerrainType(plot, coast)
      if not plot:IsWater() or plot:GetTerrainType() ~= coast then return end
      if (plot:GetProperty(lossKey) or 0) > 0 then plot:SetProperty(lossKey, 0) end
      Game.SetProperty(key, 0)
      local x, y = plot:GetX(), plot:GetY()
      for _, playerID in ipairs(PlayerManager.GetAliveMajorIDs()) do
        if Players[playerID]:IsHuman() and PlayersVisibility[playerID]:IsRevealed(x, y) then
          NotificationManager.SendNotification(playerID, GameInfo.Types["${NOTICE}"].Hash, "${MESSAGE}", "", x, y)
        end
      end
      return
    end
  end
end

local function applyDam(plot, river, turn, advanced, mouths)
  if not river or not river.Edges then return end
  local reached, mouth = downstream(river, plot:GetIndex())
  if not reached then return end
  for _, bankIndex in ipairs(RiverManager.GetFloodplainPlots(river.TypeID) or {}) do
    local bank = Map.GetPlotByIndex(bankIndex)
    if reached[bankIndex] and not advanced[bankIndex] and not bank:IsWater() then
      advance(bank, turn)
      advanced[bankIndex] = true
    end
  end
  if deltaErosion and mouth then erode(reached, mouth, river.TypeID, mouths) end
end

local function turnBegin()
  local turn = Game.GetCurrentGameTurn()
  local turnKey = "${PREFIX}_LAST_TURN"
  if Game.GetProperty(turnKey) == turn then return end
  Game.SetProperty(turnKey, turn)
  local rivers, advanced, mouths = nil, {}, {}
  for index = 0, Map.GetPlotCount() - 1 do
    local plot = Map.GetPlotByIndex(index)
    if plot:GetDistrictType() == dam then
      local x, y = plot:GetX(), plot:GetY()
      local district = CityManager.GetDistrictAt(x, y)
      if district and district:IsComplete() and not district:IsPillaged() then
        if not rivers then
          rivers = {}
          for i = 0, RiverManager.GetNumRivers() - 1 do
            local river = RiverManager.GetRiverByIndex(i, "edges")
            rivers[river.TypeID] = river
          end
        end
        applyDam(plot, rivers[RiverManager.GetRiverForFloodplain(x, y)], turn, advanced, mouths)
      end
    end
  end
end

GameEvents.OnGameTurnStarted.Add(turnBegin)
Events.CityProjectCompleted.Add(recover)
`;
}

function database() {
  const statements = [];
  for (let level = 1; level <= MAX_LOSS; level++) {
    const id = `${LOSS}_${level}`;
    const attach = `${id}_ATTACH`;
    statements.push(`
INSERT INTO Requirements (RequirementId, RequirementType) VALUES ('${id}', 'REQUIREMENT_PLOT_PROPERTY_MATCHES');
INSERT INTO RequirementArguments (RequirementId, Name, Value) VALUES
  ('${id}', 'PropertyName', '${LOSS}'), ('${id}', 'PropertyMinimum', ${level});
INSERT INTO RequirementSets (RequirementSetId, RequirementSetType) VALUES ('${id}', 'REQUIREMENTSET_TEST_ALL');
INSERT INTO RequirementSetRequirements (RequirementSetId, RequirementId) VALUES ('${id}', '${id}');
INSERT INTO Modifiers (ModifierId, ModifierType, SubjectRequirementSetId) VALUES
  ('${id}', 'MODIFIER_PLAYER_ADJUST_PLOT_YIELD', '${id}'),
  ('${attach}', 'MODIFIER_ALL_PLAYERS_ATTACH_MODIFIER', NULL);
INSERT INTO ModifierArguments (ModifierId, Name, Value) VALUES
  ('${id}', 'Amount', -1), ('${id}', 'YieldType', 'YIELD_FOOD'), ('${attach}', 'ModifierId', '${id}');
INSERT INTO GameModifiers (ModifierId) VALUES ('${attach}');`);
  }
  return `
INSERT INTO Types (Type, Kind) VALUES ('${PROJECT}', 'KIND_PROJECT'), ('${NOTICE}', 'KIND_NOTIFICATION');
INSERT INTO Projects (ProjectType, Name, ShortName, Description, Cost, PrereqTech, AdvisorType)
  SELECT '${PROJECT}', '${NAME}', '${NAME}', '${DESCRIPTION}', Cost, 'TECH_BUTTRESS', AdvisorType
  FROM Projects WHERE ProjectType = 'PROJECT_ENHANCE_DISTRICT_INDUSTRIAL_ZONE';
INSERT INTO Notifications (NotificationType, Message, SeverityType, ExpiresEndOfTurn, Icon)
  VALUES ('${NOTICE}', '${MESSAGE}', 'MID', 0, 'ICON_NOTIFICATION_GENERIC');
${statements.join('\n')}
`;
}

function localizedText({ recoveryTurns }) {
  const locales = {
    en_US: ['Soil Recovery', `Restore 1 lost Food on each affected plot in this city for ${recoveryTurns} turns.`, 'Erosion at the river mouth turned this tile into Coast.'],
    zh_Hans_CN: ['土壤修复', `让本城每块受影响的地块恢复 1 点食物，持续 ${recoveryTurns} 回合。`, '河口侵蚀，这块地已变成海岸。'],
  };
  const tags = [NAME, DESCRIPTION, MESSAGE];
  const rows = Object.entries(locales).flatMap(([language, lines]) =>
    lines.map((line, i) => `    <Row Tag="${tags[i]}" Language="${language}"><Text>${line}</Text></Row>`));
  return `<GameData>\n  <LocalizedText>\n${rows.join('\n')}\n  </LocalizedText>\n</GameData>\n`;
}

export function content(params, locale) {
  const hash = createHash('sha256').update('game-anything:river-silt').digest('hex');
  const guid = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
  const zh = locale === 'zh-CN';
  const name = zh ? '河流泥沙' : 'River Silt';
  const description = zh ? '大坝拦下泥沙，下游农田逐渐减产。' : 'Dams trap silt and downstream floodplains gradually lose Food.';
  const entries = Object.entries(riverSiltActions).map(([kind, file]) =>
    `    <${kind} id="${PREFIX}_${kind}"><File>${file}</File></${kind}>`).join('\n');
  const files = Object.values(riverSiltActions).map((file) => `    <File>${file}</File>`).join('\n');
  return {
    'GameAnythingRiverSilt.modinfo': `<?xml version="1.0" encoding="utf-8"?>
<Mod id="${guid}" version="1">
  <Properties>
    <Name>${name}</Name>
    <Teaser>${description}</Teaser>
    <Description>${description}</Description>
    <AffectsSavedGames>1</AffectsSavedGames>
    <CompatibleVersions>2.0</CompatibleVersions>
  </Properties>
  <Dependencies>
    <Mod id="${gatheringStorm}" title="Expansion: Gathering Storm"/>
  </Dependencies>
  <InGameActions>
${entries}
  </InGameActions>
  <Files>
${files}
  </Files>
</Mod>
`,
    'RiverSilt.sql': database(),
    'RiverSiltText.xml': localizedText(params),
    'RiverSiltIcons.sql': `INSERT INTO IconDefinitions (Name, Atlas, "Index")
  SELECT 'ICON_${PROJECT}', Atlas, "Index" FROM IconDefinitions
  WHERE Name = 'ICON_PROJECT_ENHANCE_DISTRICT_INDUSTRIAL_ZONE';\n`,
    'RiverSilt.lua': gameplay(params),
  };
}
