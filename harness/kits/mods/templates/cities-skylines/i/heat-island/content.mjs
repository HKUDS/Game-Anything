import { readFileSync } from 'node:fs';
import { paramProblems } from '../../../../../../cli/lib/mod/commands.mjs';

const template = JSON.parse(readFileSync(new URL('./template.json', import.meta.url), 'utf8'));
export const checkParams = (params) => paramProblems(template.parameters, params);

export const climateWindow = 30;
export const climateWarmup = 10;

// These expressions generate the actual host model. Tests evaluate the same expressions in JS.
const rules = {
  Surface: ['sun', 'paving', 'buildings', 'mass', 'industry', 'canopy', 'park', 'water', 'shade',
    'sun * (10 * Min(1, paving + buildings) * (1 - canopy) + 3.6 * Max(mass, industry) - 3.6 * Max(Max(canopy, park), Max(water, shade)))'],
  Sunlight: ['daylight', 'rain', '(0.35 + 0.65 * Max(0, daylight)) * (1 - rain * 0.6)'],
  Cooling: ['distance', 'reach', 'Max(0, 1 - distance / reach)'],
  PercentileIndex: ['count', 'Ceiling(count * 0.90) - 1'],
  HeatDay: ['peak', 'threshold', 'peak > threshold'],
  Exposure: ['excess', 'surface', 'excess + Max(-3.9, Min(3.9, surface * 0.35))'],
  Sickness: ['heatDay', 'exposure', 'senior', 'heatDay ? 0.001 * Max(0, Min(3.9, exposure - (senior ? 0 : 2))) : 0'],
  AirConditioning: ['heatDay', 'exposure', 'heatDay ? Max(0, Min(0.1, exposure * 0.027)) : 0'],
  HeatWave: ['active', 'excess', 'active ? Max(0, Min(4, excess)) : 0'],
};
const booleanArgs = new Set(['heatDay', 'senior', 'active']);
export const model = Object.fromEntries(Object.entries(rules).map(([name, definition]) => {
  const args = definition.slice(0, -1);
  const evaluate = new Function('Min', 'Max', 'Ceiling', ...args, `return ${definition.at(-1)};`);
  return [name, evaluate.bind(null, Math.min, Math.max, Math.ceil)];
}));
const hostModel = Object.entries(rules).map(([name, definition]) => {
  const args = definition.slice(0, -1).map((arg) => `${booleanArgs.has(arg) ? 'bool' : 'double'} ${arg}`).join(', ');
  const expression = definition.at(-1).replace(/\b(Min|Max|Ceiling)\(/g, 'Math.$1(');
  const result = name === 'HeatDay' ? 'bool' : name === 'PercentileIndex' ? 'int' : 'float';
  return `        internal static ${result} ${name}(${args}) { return (${result})(${expression}); }`;
}).join('\n');

export function hostCheckSpec(params, locale) {
  const zh = locale === 'zh-CN';
  const { effects, ...fields } = template.hostCheckSpec;
  const enabled = Object.entries(effects).flatMap(([key, names]) => params[key] === 'on' ? names : []);
  const effectNames = enabled.map((field) => zh
    ? { requested: '申请供电量', newCases: '新增病例' }[field]
    : { requested: 'requested power', newCases: 'new cases' }[field]).join(zh ? '、' : ' or ');
  const expect = zh
    ? `公园有效半径 ${params.parkReachMeters} 米。预热 ${climateWarmup} 个完整模拟日。地表温差和至少一项启用指标应下降${effectNames ? `（${effectNames}）` : '，当前无启用指标'}。`
    : `Park reach is ${params.parkReachMeters} m. Allow ${climateWarmup} completed simulation dates for warmup. Surface anomaly and at least one enabled effect should fall${effectNames ? ` (${effectNames})` : '. No native effects are enabled'}.`;
  const steps = { ...template.hostCheck[locale] };
  for (const id of fields.pairedCases) steps[id] += ' ' + expect;
  return { steps, measurements: { ...fields, warmup: climateWarmup, window: climateWindow, effects: enabled },
    testerNote: zh
      ? '可选诊断：用环境变量 GA_HEAT_DIAGNOSTICS_CELL 指定地块编号（0–18224），从继承该变量的进程启动游戏。地块号为行号 × 135 + 列号，每格 128 米，地图坐标从 x = −8640 米、z = −8640 米起算。日志以 [Heat QA] 开头，按完整模拟日输出。两份城市档使用同一格，跳过载入当天。'
      : 'Optional diagnostics: launch the game with GA_HEAT_DIAGNOSTICS_CELL set to one cell ID (0–18224). The cell is row × 135 + column on the 128 m grid starting at x = −8640 m and z = −8640 m. Read [Heat QA] lines in the player log. Match the same cell in both save branches and skip the partial date after loading.' };
}

export function checkPackage(files, root, { ignore = new Set() } = {}) {
  const entry = [...files].find(([name]) => name.startsWith(`${root}/Source/`) && name.endsWith('/HeatIsland.cs') && !ignore.has(name));
  if (!entry) return ['Heat Island source is missing'];
  const source = String(entry[1]).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  const hooks = [
    ['loading extension', /class HeatView : LoadingExtensionBase\b[\s\S]*?override void OnLevelLoaded\(LoadMode mode\)[\s\S]*?HeatField\.Live = new HeatField\(HeatSave\.TakeClimate\(\)\);[\s\S]*?overlay\.Attach\(/],
    ['simulation frame extension', /class HeatSimulation : ThreadingExtensionBase\b[\s\S]*?override void OnBeforeSimulationFrame\(\)[\s\S]*?Temperature\.GetValue\(WeatherManager\.instance\)[\s\S]*?climate\.Observe\(date, air\);[\s\S]*?field\.Refresh\(/],
    ['power callback', /if \(fetch != null\) DrawPower\(field, surface, buildings, slice,[^;]+;[\s\S]*?int delivered = fetch\(b\.m_position, amount, amount\);/],
    ['health callback', /if \(HeatField\.Health\) CheckResidents\(field, surface, buildings, slice, date, heatDay, excess\);[\s\S]*?citizens\[i\] = citizen;/],
    ['save callbacks', /class HeatSave : SerializableDataExtensionBase\b[\s\S]*?OnLoadData\(\)[\s\S]*?ClimateHistory\.Load\(serializableDataManager\.LoadData\(Key\)\)[\s\S]*?OnSaveData\(\)[\s\S]*?serializableDataManager\.SaveData\(Key, data\)/],
  ];
  return hooks.filter(([, pattern]) => !pattern.test(source)).map(([name]) => `Heat Island has no connected ${name}`);
}

export function content(params, locale, { baseName } = {}) {
  const zh = locale === 'zh-CN';
  return { 'Source/HeatIsland.cs': `using System;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using ColossalFramework.Math;
using ColossalFramework.UI;
using ICities;
using UnityEngine;

namespace GameAnything.HeatIsland
{
${baseName ? '' : `    public class HeatIslandMod : IUserMod
    {
        public string Name { get { return "${zh ? '城市热岛' : 'Heat Island'}"; } }
        public string Description { get { return "${zh ? '街区高温、中暑和空调用电' : 'Street-level heat, sickness and air-conditioning demand'}"; } }
    }
`}
    internal sealed class ClimateHistory
    {
        private const int Window = ${climateWindow}, Warmup = ${climateWarmup};
        private readonly List<float> peaks = new List<float>(Window);
        private bool previousHeatDay;
        internal int Date = -1;
        internal float Peak;
        internal float Threshold = float.PositiveInfinity;
        internal int WarmedDays { get { return peaks.Count; } }
        internal bool IsHeatDay { get { return HeatField.HeatDay(Peak, Threshold); } }
        internal bool IsHeatWave { get { return previousHeatDay && IsHeatDay; } }

        internal void Observe(int date, float air)
        {
            lock (peaks)
            {
                if (date == Date)
                {
                    Peak = Math.Max(Peak, air);
                    return;
                }
                // Record one peak per observed date. A clock reset starts a new baseline.
                previousHeatDay = date == Date + 1 && IsHeatDay;
                if (date < Date) peaks.Clear();
                else if (Date >= 0)
                {
                    if (peaks.Count == Window) peaks.RemoveAt(0);
                    peaks.Add(Peak);
                }
                Date = date;
                Peak = air;
                UpdateThreshold();
            }
        }

        private void UpdateThreshold()
        {
            Threshold = float.PositiveInfinity;
            if (peaks.Count < Warmup) return;
            float[] sorted = peaks.ToArray();
            Array.Sort(sorted);
            Threshold = sorted[HeatField.PercentileIndex(sorted.Length)];
        }

        internal byte[] Save()
        {
            lock (peaks)
            {
                if (Date < 0) return null;
                using (MemoryStream stream = new MemoryStream())
                using (BinaryWriter writer = new BinaryWriter(stream))
                {
                    writer.Write(Date);
                    writer.Write(Peak);
                    writer.Write(previousHeatDay);
                    foreach (float peak in peaks) writer.Write(peak);
                    return stream.ToArray();
                }
            }
        }

        internal static ClimateHistory Load(byte[] data)
        {
            const int header = sizeof(int) + sizeof(float) + sizeof(bool);
            if (data == null || data.Length < header || data.Length > header + Window * sizeof(float)
                || (data.Length - header) % sizeof(float) != 0) return new ClimateHistory();
            using (BinaryReader reader = new BinaryReader(new MemoryStream(data)))
            {
                ClimateHistory history = new ClimateHistory();
                history.Date = reader.ReadInt32();
                history.Peak = reader.ReadSingle();
                history.previousHeatDay = reader.ReadBoolean();
                if (history.Date < 0 || !ValidTemperature(history.Peak)) return new ClimateHistory();
                for (int offset = header; offset < data.Length; offset += sizeof(float))
                {
                    float peak = reader.ReadSingle();
                    if (!ValidTemperature(peak)) return new ClimateHistory();
                    history.peaks.Add(peak);
                }
                history.UpdateThreshold();
                return history;
            }
        }

        internal static bool ValidTemperature(float air)
        {
            return !float.IsNaN(air) && !float.IsInfinity(air);
        }
    }

    public class HeatSave : SerializableDataExtensionBase
    {
        private const string Key = "GameAnything.HeatIsland.Climate.v1";
        private static volatile ClimateHistory loaded;

        public override void OnLoadData()
        {
            loaded = ClimateHistory.Load(serializableDataManager.LoadData(Key));
        }

        public override void OnSaveData()
        {
            HeatField field = HeatField.Live;
            if (field == null) return;
            byte[] data = field.Climate.Save();
            if (data != null) serializableDataManager.SaveData(Key, data);
        }

        internal static ClimateHistory TakeClimate()
        {
            ClimateHistory climate = loaded;
            loaded = null;
            return climate ?? new ClimateHistory();
        }
    }

    internal sealed class HeatField
    {
        internal const int Side = 135, CellSize = 128, HalfMap = Side * CellSize / 2;
        internal const int CellCount = Side * Side;
        private const float CellArea = CellSize * CellSize;
        private const int ParkReach = ${params.parkReachMeters};
        internal const bool Waves = ${params.heatWaves === 'on'}, Health = ${params.heatSickness === 'on'}, Power = ${params.airConditioning === 'on'};
        internal static volatile HeatField Live;
        internal readonly ClimateHistory Climate;
        internal volatile SurfaceFrame Map;
        private int phase;
        internal sealed class SurfaceFrame
        {
            internal readonly float[] Anomalies;
            internal readonly bool HeatDay, HeatWave;
            internal SurfaceFrame(float[] anomalies, bool heatDay, bool heatWave)
            {
                Anomalies = anomalies;
                HeatDay = heatDay;
                HeatWave = heatWave;
            }
        }
        private struct Cover { internal float Roads, Buildings, Mass, Industry, Canopy, Parks, Water, Shade; }
        private readonly Cover[] cover = new Cover[CellCount];
        internal readonly int[] LastSicknessDate = new int[CitizenManager.instance.m_citizens.m_buffer.Length];

        internal HeatField(ClimateHistory climate) { Climate = climate; }

${hostModel}

        internal static int Cell(Vector3 p)
        {
            return Coordinate(p.z) * Side + Coordinate(p.x);
        }

        private static int Coordinate(float coordinate)
        {
            return Mathf.Clamp(Mathf.FloorToInt((coordinate + HalfMap) / CellSize), 0, Side - 1);
        }

        internal static float Roll(int id, int date)
        {
            unchecked
            {
                uint hash = (uint)id ^ ((uint)date * 0x9e3779b9u);
                hash ^= hash >> 16;
                hash *= 0x7feb352du;
                hash ^= hash >> 15;
                hash *= 0x846ca68bu;
                hash ^= hash >> 16;
                return (hash >> 8) / 16777216f;
            }
        }

        private void Park(Vector3 p, float strength)
        {
            int x0 = Coordinate(p.x - ParkReach), x1 = Coordinate(p.x + ParkReach);
            int z0 = Coordinate(p.z - ParkReach), z1 = Coordinate(p.z + ParkReach);
            for (int z = z0; z <= z1; z++)
            for (int x = x0; x <= x1; x++)
            {
                float dx = x * CellSize + CellSize * 0.5f - HalfMap - p.x;
                float dz = z * CellSize + CellSize * 0.5f - HalfMap - p.z;
                int cell = z * Side + x;
                cover[cell].Parks = Math.Max(cover[cell].Parks, strength * Cooling(Mathf.Sqrt(dx * dx + dz * dz), ParkReach));
            }
            int origin = Cell(p);
            cover[origin].Parks = Math.Max(cover[origin].Parks, strength);
        }

        private void ReadBuilding(Building b)
        {
            BuildingInfo info = b.Info;
            float footprint = info.m_cellWidth * info.m_cellLength * 64f;
            if (info.m_class.m_subService == ItemClass.SubService.BeautificationParks)
            {
                Park(b.m_position, Mathf.Clamp01(Mathf.Sqrt(footprint) / CellSize));
                return;
            }
            float height = info.m_generatedInfo.m_size.y;
            int cell = Cell(b.m_position);
            cover[cell].Buildings += footprint / CellArea;
            cover[cell].Mass += footprint / CellArea * Mathf.Clamp01(height / CellSize);
            if (info.m_class.m_service == ItemClass.Service.Industrial) cover[cell].Industry += footprint / CellArea;
            Vector3 shadow = b.m_position + Vector3.forward * Mathf.Min(height, CellSize);
            cover[Cell(shadow)].Shade += Mathf.Sqrt(footprint) * Mathf.Min(height, CellSize) / CellArea;
        }

        private void ReadRoad(NetSegment s, NetNode[] nodes)
        {
            NetInfo info = s.Info;
            if (info == null || !(info.m_netAI is RoadBaseAI) || info.m_netAI.IsUnderground()) return;
            Vector3 a = nodes[s.m_startNode].m_position, b = nodes[s.m_endNode].m_position;
            int samples = Math.Max(1, Mathf.CeilToInt(s.m_averageLength / (CellSize * 0.5f)));
            float area = 2 * info.m_halfWidth * s.m_averageLength / (samples * CellArea);
            for (int i = 0; i < samples; i++) cover[Cell(Vector3.Lerp(a, b, (i + 0.5f) / samples))].Roads += area;
        }

        internal static readonly Building.Flags ExcludedBuildings = Building.Flags.Deleted | Building.Flags.Collapsed | Building.Flags.BurnedDown;

        internal void Refresh(float hour, float rain, bool heatDay, bool heatWave)
        {
            int slice = phase++;
            Building[] buildings = BuildingManager.instance.m_buildings.m_buffer;
            NetManager network = NetManager.instance;
            NetSegment[] roads = network.m_segments.m_buffer;
            NetNode[] nodes = network.m_nodes.m_buffer;
            TreeInstance[] trees = TreeManager.instance.m_trees.m_buffer;
            for (int i = Math.Max(1, slice * buildings.Length / 256); i < (slice + 1) * buildings.Length / 256; i++)
            {
                Building b = buildings[i];
                if ((b.m_flags & (Building.Flags.Created | ExcludedBuildings)) == Building.Flags.Created && b.Info != null) ReadBuilding(b);
            }
            for (int i = Math.Max(1, slice * roads.Length / 256); i < (slice + 1) * roads.Length / 256; i++)
            {
                NetSegment s = roads[i];
                if ((s.m_flags & (NetSegment.Flags.Created | NetSegment.Flags.Deleted | NetSegment.Flags.Collapsed)) == NetSegment.Flags.Created) ReadRoad(s, nodes);
            }
            for (int i = Math.Max(1, slice * trees.Length / 256); i < (slice + 1) * trees.Length / 256; i++)
            {
                TreeInstance t = trees[i];
                if ((t.m_flags & 3) != 1 || t.Hidden || t.Info == null) continue;
                Vector3 size = t.Info.m_generatedInfo.m_size;
                cover[Cell(t.Position)].Canopy += Mathf.PI * size.x * size.z / (4 * CellArea);
            }
            TerrainManager terrain = TerrainManager.instance;
            for (int i = slice * CellCount / 256; i < (slice + 1) * CellCount / 256; i++)
            {
                Vector3 p = new Vector3((i % Side + 0.5f) * CellSize - HalfMap, 0, (i / Side + 0.5f) * CellSize - HalfMap);
                cover[i].Water = Mathf.Clamp01((terrain.SampleRawHeightSmoothWithWater(p, false, 0) - terrain.SampleDetailHeightSmooth(p)) / 2);
            }
            if (phase != 256) return;

            phase = 0;
            float sun = Sunlight(Mathf.Sin((hour - 6) * Mathf.PI / 12), rain);
            float[] map = new float[CellCount];
            for (int i = 0; i < map.Length; i++)
            {
                Cover c = cover[i];
                float water = c.Water;
                if (i % Side > 0) water = Mathf.Max(water, 0.35f * cover[i - 1].Water);
                if (i % Side < Side - 1) water = Mathf.Max(water, 0.35f * cover[i + 1].Water);
                if (i >= Side) water = Mathf.Max(water, 0.35f * cover[i - Side].Water);
                if (i < CellCount - Side) water = Mathf.Max(water, 0.35f * cover[i + Side].Water);
                map[i] = Surface(sun, c.Roads, c.Buildings, Mathf.Clamp01(c.Mass), Mathf.Clamp01(c.Industry),
                    Mathf.Clamp01(c.Canopy), c.Parks, water, Mathf.Clamp01(c.Shade));
            }
            Array.Clear(cover, 0, cover.Length);
            Map = new SurfaceFrame(map, heatDay, heatWave);
        }
    }

    // The observer samples the published overlay and the native callbacks without changing either.
    internal sealed class HeatDiagnostics
    {
        private readonly int cell;
        private double surfaceTotal, rainTotal;
        private int samples;
        private long requested, delivered, newCases;

        private HeatDiagnostics(int cell) { this.cell = cell; }

        internal static HeatDiagnostics Open()
        {
            int cell;
            string setting = Environment.GetEnvironmentVariable("GA_HEAT_DIAGNOSTICS_CELL");
            return int.TryParse(setting, out cell) && cell >= 0 && cell < HeatField.CellCount
                ? new HeatDiagnostics(cell) : null;
        }

        internal void Surface(float[] anomalies, float rain)
        {
            surfaceTotal += anomalies[cell];
            rainTotal += rain;
            samples++;
        }

        internal void Power(Vector3 position, int amount, int served)
        {
            if (HeatField.Cell(position) != cell) return;
            requested += amount;
            delivered += served;
        }

        internal void Sickness(Vector3 position)
        {
            if (HeatField.Cell(position) == cell) newCases++;
        }

        internal void EndDate(ClimateHistory climate)
        {
            if (samples > 0 && ClimateHistory.ValidTemperature(climate.Threshold))
            {
                Debug.Log(string.Format(System.Globalization.CultureInfo.InvariantCulture,
                    "[Heat QA] date={0} warmedDays={1} cell={2} peak={3:R} threshold={4:R} hot={5} rain={6:F3} surface={7:R} requested={8} delivered={9} newCases={10}",
                    climate.Date, climate.WarmedDays, cell, climate.Peak, climate.Threshold, climate.IsHeatDay,
                    rainTotal / samples, surfaceTotal / samples, requested, delivered, newCases));
            }
            surfaceTotal = rainTotal = 0;
            samples = 0;
            requested = delivered = newCases = 0;
        }
    }

    public class HeatSimulation : ThreadingExtensionBase
    {
        private static readonly FieldInfo Temperature = typeof(WeatherManager).GetField("m_currentTemperature", BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic);
        private delegate int Fetch(Vector3 position, int rate, int max);
        private static readonly MethodInfo FetchMethod = typeof(ElectricityManager).GetMethod("TryFetchElectricity", new[] { typeof(Vector3), typeof(int), typeof(int) });
        private HeatField previous;
        private Fetch fetch;
        private HeatDiagnostics diagnostics;

        public override void OnBeforeSimulationFrame()
        {
            HeatField field = HeatField.Live;
            SimulationManager sim = SimulationManager.instance;
            if (field == null || sim.SimulationPaused || sim.ForcedSimulationPaused) return;
            if (previous != field)
            {
                previous = field;
                diagnostics = HeatDiagnostics.Open();
                fetch = FetchMethod == null || !HeatField.Power ? null : (Fetch)Delegate.CreateDelegate(typeof(Fetch), ElectricityManager.instance, FetchMethod);
                if (Temperature == null || (HeatField.Power && fetch == null)) Debug.LogError("[Heat Island] Weather or electricity API unavailable.");
            }
            if (Temperature == null) return;
            int date = (int)(sim.m_currentGameTime.Ticks / TimeSpan.TicksPerDay);
            float air = (float)Temperature.GetValue(WeatherManager.instance);
            if (!ClimateHistory.ValidTemperature(air)) return;
            ClimateHistory climate = field.Climate;
            if (diagnostics != null && climate.Date >= 0 && climate.Date != date) diagnostics.EndDate(climate);
            climate.Observe(date, air);
            bool heatDay = climate.IsHeatDay;
            bool wave = HeatField.Waves && climate.IsHeatWave;
            float rain = WeatherManager.instance.m_currentRain;
            field.Refresh(sim.m_currentDayTimeHour, rain, heatDay, wave);
            if (field.Map == null) return;
            float[] surface = field.Map.Anomalies;
            if (diagnostics != null) diagnostics.Surface(surface, rain);
            if (!heatDay) return;
            float excess = air - climate.Threshold;
            excess += HeatField.HeatWave(wave, excess);
            int slice = (int)(sim.m_currentFrameIndex & 255u);
            Building[] buildings = BuildingManager.instance.m_buildings.m_buffer;
            if (fetch != null) DrawPower(field, surface, buildings, slice, sim.m_currentFrameIndex >> 8, heatDay, excess);
            if (HeatField.Health) CheckResidents(field, surface, buildings, slice, date, heatDay, excess);
        }

        private void DrawPower(HeatField field, float[] map, Building[] buildings, int slice, uint cycle, bool heatDay, float excess)
        {
            for (int i = Math.Max(1, slice * buildings.Length / 256); i < (slice + 1) * buildings.Length / 256; i++)
            {
                Building b = buildings[i];
                if ((b.m_flags & (Building.Flags.Active | HeatField.ExcludedBuildings)) != Building.Flags.Active || b.Info == null) continue;
                float share = HeatField.AirConditioning(heatDay, HeatField.Exposure(excess, map[HeatField.Cell(b.m_position)]));
                if (share <= 0) continue;
                int load = BaseLoad(b, i);
                int amount = Mathf.FloorToInt(load * share + HeatField.Roll(i, (int)cycle));
                if (amount == 0) continue;
                int delivered = fetch(b.m_position, amount, amount);
                if (diagnostics != null) diagnostics.Power(b.m_position, amount, delivered);
            }
        }

        private static int BaseLoad(Building b, int id)
        {
            BuildingAI ai = b.Info.m_buildingAI;
            ItemClass.Level level = (ItemClass.Level)b.m_level;
            Randomizer random = new Randomizer(id);
            int power, water, sewage, waste, income, mail;
            if (ai is ResidentialBuildingAI)
                ((ResidentialBuildingAI)ai).GetConsumptionRates(level, random, 100, out power, out water, out sewage, out waste, out income, out mail);
            else if (ai is CommercialBuildingAI)
                ((CommercialBuildingAI)ai).GetConsumptionRates(level, random, 100, out power, out water, out sewage, out waste, out income, out mail);
            else if (ai is OfficeBuildingAI)
                ((OfficeBuildingAI)ai).GetConsumptionRates(level, random, 100, out power, out water, out sewage, out waste, out income, out mail);
            else if (ai is IndustrialBuildingAI)
                ((IndustrialBuildingAI)ai).GetConsumptionRates(level, random, 100, out power, out water, out sewage, out waste, out income, out mail);
            else return 0;
            return Math.Max(0, power);
        }

        private void CheckResidents(HeatField field, float[] map, Building[] buildings, int slice, int date, bool heatDay, float excess)
        {
            Citizen[] citizens = CitizenManager.instance.m_citizens.m_buffer;
            for (int i = Math.Max(1, slice * citizens.Length / 256); i < (slice + 1) * citizens.Length / 256; i++)
            {
                Citizen citizen = citizens[i];
                if ((citizen.m_flags & Citizen.Flags.Created) == 0 || citizen.Dead || citizen.Sick ||
                    citizen.m_homeBuilding == 0 || field.LastSicknessDate[i] == date) continue;
                Building home = buildings[citizen.m_homeBuilding];
                if ((home.m_flags & (Building.Flags.Created | HeatField.ExcludedBuildings)) != Building.Flags.Created) continue;
                float exposure = HeatField.Exposure(excess, map[HeatField.Cell(home.m_position)]);
                bool senior = Citizen.GetAgeGroup(citizen.m_age) == Citizen.AgeGroup.Senior;
                float risk = HeatField.Sickness(heatDay, exposure, senior);
                if (risk <= 0 || HeatField.Roll(i, date) >= risk) continue;
                // Leave treatment, recovery and ambulance dispatch to the game's resident AI.
                citizen.Sick = true;
                citizens[i] = citizen;
                field.LastSicknessDate[i] = date;
                if (diagnostics != null) diagnostics.Sickness(home.m_position);
            }
        }
    }

    public class HeatView : LoadingExtensionBase
    {
        private HeatOverlay overlay;

        public override void OnLevelLoaded(LoadMode mode)
        {
            if (mode != LoadMode.NewGame && mode != LoadMode.LoadGame && mode != LoadMode.NewGameFromScenario) return;
            HeatField.Live = new HeatField(HeatSave.TakeClimate());
            overlay = new GameObject("Heat Island").AddComponent<HeatOverlay>();
            overlay.Attach(UIView.GetAView());
        }

        public override void OnLevelUnloading()
        {
            HeatField.Live = null;
            if (overlay != null) UnityEngine.Object.Destroy(overlay.gameObject);
            overlay = null;
        }
    }

    public class HeatOverlay : MonoBehaviour
    {
        private UIButton button;
        private UILabel legend;
        private Texture2D texture;
        private Material material;
        private readonly Mesh[] mesh = new Mesh[9];
        private const string Scale = "${zh ? '地表比空气' : 'Surface vs air'}   [color #6cbdff]−3.6 °C[/color]    [color #ffe097]0 °C[/color]    [color #ff8464]+13.6 °C[/color]";
        private HeatField.SurfaceFrame displayed;
        private bool open;

        public void Attach(UIView view)
        {
            button = (UIButton)view.AddUIComponent(typeof(UIButton));
            button.name = "HeatIslandToggle";
            button.text = "${zh ? '城市热岛' : 'Heat Island'}";
            button.normalBgSprite = "ButtonMenu";
            button.hoveredBgSprite = "ButtonMenuHovered";
            button.pressedBgSprite = "ButtonMenuPressed";
            button.size = new Vector2(112, 28);
            button.relativePosition = new Vector3(56, 12);
            button.eventClicked += (c, e) => { open = !open; legend.isVisible = open; };
            legend = (UILabel)view.AddUIComponent(typeof(UILabel));
            legend.backgroundSprite = "GenericPanel";
            legend.padding = new RectOffset(8, 8, 4, 4);
            legend.relativePosition = new Vector3(176, 12);
            legend.processMarkup = true;
            legend.text = Scale;
            legend.isVisible = false;
        }

        private void LateUpdate()
        {
            HeatField field = HeatField.Live;
            if (!open || field == null) return;
            HeatField.SurfaceFrame map = field.Map;
            if (map == null) return;
            if (InfoManager.instance.CurrentMode != InfoManager.InfoMode.None)
            {
                open = legend.isVisible = false;
                return;
            }
            if (material == null)
            {
                Shader shader = Shader.Find("Unlit/Transparent");
                if (shader == null) { open = legend.isVisible = false; Debug.LogError("[Heat Island] Overlay shader unavailable."); return; }
                material = new Material(shader);
                texture = new Texture2D(HeatField.Side, HeatField.Side, TextureFormat.RGBA32, false);
                texture.wrapMode = TextureWrapMode.Clamp;
                material.mainTexture = texture;
                for (int i = 0; i < mesh.Length; i++) mesh[i] = MakeMesh(i % 3, i / 3);
            }
            if (displayed != map)
            {
                displayed = map;
                string label = map.HeatWave ? "${zh ? '热浪' : 'Heat wave'}   " : map.HeatDay ? "${zh ? '高温日' : 'Heat day'}   " : "";
                legend.text = label + Scale;
                float[] anomalies = map.Anomalies;
                Color32[] pixels = new Color32[anomalies.Length];
                Color cold = new Color32(67, 150, 230, 184), warm = new Color32(250, 218, 123, 165), hot = new Color32(222, 58, 31, 215);
                for (int i = 0; i < anomalies.Length; i++)
                    pixels[i] = anomalies[i] < 0 ? Color.Lerp(cold, warm, 1 + anomalies[i] / 3.6f) : Color.Lerp(warm, hot, anomalies[i] / 13.6f);
                texture.SetPixels32(pixels);
                texture.Apply(false);
            }
            for (int i = 0; i < mesh.Length; i++) Graphics.DrawMesh(mesh[i], Matrix4x4.identity, material, 0);
        }

        private static Mesh MakeMesh(int tileX, int tileZ)
        {
            const int span = HeatField.Side * HeatField.CellSize / 3, step = 48, stride = span / step + 1;
            Vector3[] points = new Vector3[stride * stride];
            Vector2[] uv = new Vector2[points.Length];
            int[] tris = new int[(stride - 1) * (stride - 1) * 6];
            TerrainManager terrain = TerrainManager.instance;
            int triangle = 0;
            for (int z = 0; z < stride; z++)
            for (int x = 0; x < stride; x++)
            {
                int i = z * stride + x;
                float worldX = tileX * span + x * step, worldZ = tileZ * span + z * step;
                Vector3 p = new Vector3(worldX - HeatField.HalfMap, 0, worldZ - HeatField.HalfMap);
                p.y = terrain.SampleRawHeightSmoothWithWater(p, false, 0) + 2;
                points[i] = p;
                uv[i] = new Vector2(worldX / (3 * span), worldZ / (3 * span));
                if (x == stride - 1 || z == stride - 1) continue;
                tris[triangle++] = i; tris[triangle++] = i + stride; tris[triangle++] = i + 1;
                tris[triangle++] = i + 1; tris[triangle++] = i + stride; tris[triangle++] = i + stride + 1;
            }
            Mesh result = new Mesh();
            result.vertices = points;
            result.uv = uv;
            result.triangles = tris;
            return result;
        }

        private void OnDestroy()
        {
            if (button != null) Destroy(button.gameObject);
            if (legend != null) Destroy(legend.gameObject);
            for (int i = 0; i < mesh.Length; i++) if (mesh[i] != null) Destroy(mesh[i]);
            if (material != null) Destroy(material);
            if (texture != null) Destroy(texture);
        }
    }
}
` };
}
