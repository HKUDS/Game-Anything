const MAX_RANGE = 6;
const MIN_RANGE = 4;
const DAY_TICKS = 54000 + 32400;
const PERIOD = DAY_TICKS / 2;
const STEP_TICKS = 120;
const SAMPLES = PERIOD / STEP_TICKS;
const DAWN_MINUTES = 4 * 60 + 30;
const phaseClass = [0, 1, 2, 1, 0, 1, 2, 1]; // Full, waning gibbous, third quarter, waning crescent, new, waxing crescent, first quarter, waxing gibbous.
const highOffsets = phaseClass.map((_, phase) => ((1440 - DAWN_MINUTES) * 60 + phase * DAY_TICKS / 8) / STEP_TICKS % SAMPLES);
const SOLAR_TIDE = 0.46;
const phaseScale = [1, Math.hypot(1, SOLAR_TIDE) / (1 + SOLAR_TIDE), (1 - SOLAR_TIDE) / (1 + SOLAR_TIDE)];

function heightAtSample(profile, sample, springRange) {
  const wave = Math.cos(2 * Math.PI * sample / SAMPLES);
  const amplitude = springRange * phaseScale[profile];
  return Math.sign(wave) * Math.round(Math.abs(wave) * amplitude) || 0;
}

export function tideHeight(phase, ticks, springRange) {
  const sample = (Math.floor(ticks / STEP_TICKS) + SAMPLES - highOffsets[phase]) % SAMPLES;
  return heightAtSample(phaseClass[phase], sample, springRange);
}

export function checkParams({ springRange, beachFinds, logSteps }) {
  const problems = [];
  if (!Number.isInteger(springRange) || springRange < MIN_RANGE || springRange > MAX_RANGE) {
    problems.push(`springRange must be an integer from ${MIN_RANGE} to ${MAX_RANGE} tiles`);
  }
  for (const [key, value] of Object.entries({ beachFinds, logSteps })) {
    if (!['on', 'off'].includes(value)) problems.push(`${key} must be on or off`);
  }
  return problems;
}

function forecasts() {
  return Array.from({ length: MAX_RANGE - MIN_RANGE + 1 }, (_, range) => (
    phaseScale.map((_, profile) => Array.from({ length: SAMPLES }, (_, sample) =>
      String.fromCharCode(97 + MAX_RANGE + heightAtSample(profile, sample, MIN_RANGE + range))).join(''))
  )).flat().map((row) => `        "${row}"`).join(',\n');
}

export function content(params, locale, { baseName } = {}) {
  const name = baseName ?? 'GameAnythingTides';
  const title = locale === 'zh-CN' ? '潮汐' : 'Tides';
  const localization = (displayName, phases, config) => JSON.stringify({
    InfoDisplays: { OceanTide: { DisplayName: displayName, ...phases } },
    Configs: { TideConfig: config },
  }, null, 2);
  return {
    'build.txt': `displayName = ${title}\nauthor = Game-Anything\nversion = 0.1.1\nside = Both\n`,
    'description.txt': locale === 'zh-CN' ? '两侧海岸随月相涨落，退潮时可以走进浅滩。\n' : 'Both coasts rise and fall with the moon. Walk the shallows at low tide.\n',
    [`${name}.csproj`]: '<Project Sdk="Microsoft.NET.Sdk">\n  <Import Project="..\\tModLoader.targets" />\n  <PropertyGroup>\n    <TargetFramework>net8.0</TargetFramework>\n  </PropertyGroup>\n</Project>\n',
    ...(!baseName && { 'GameAnythingTides.cs': 'using Terraria.ModLoader;\nnamespace GameAnythingTides;\npublic class GameAnythingTides : Mod { }\n' }),
    [`Localization/OceanTides/en-US_Mods.${name}.hjson`]: localization('Tide forecast', {
      High: 'High tide', Ebb: 'Ebb tide', Low: 'Low tide', Flood: 'Flood tide', NextLow: '{0} · Next low {1}',
    }, {
      DisplayName: 'Tides', SpringRange: { Label: 'Spring tide (tiles from mean)' },
      BeachFinds: { Label: 'Low-tide beach finds' }, LogSteps: { Label: 'Log tide steps' },
    }),
    [`Localization/OceanTides/zh-Hans_Mods.${name}.hjson`]: localization('潮汐预报', {
      High: '高潮', Ebb: '退潮', Low: '低潮', Flood: '涨潮', NextLow: '{0} · 下次低潮 {1}',
    }, {
      DisplayName: '潮汐', SpringRange: { Label: '大潮振幅（格）' },
      BeachFinds: { Label: '低潮拾贝' }, LogSteps: { Label: '记录潮位变化' },
    }),
    'OceanTides.cs': `using System;
using System.Collections.Generic;
using System.ComponentModel;
using Microsoft.Xna.Framework;
using Terraria;
using Terraria.DataStructures;
using Terraria.ID;
using Terraria.Localization;
using Terraria.ModLoader;
using Terraria.ModLoader.Config;
using Terraria.ModLoader.IO;

namespace GameAnything.TerrariaTides;

public sealed class TideConfig : ModConfig {
    public override ConfigScope Mode => ConfigScope.ServerSide;
    [Range(${MIN_RANGE}, ${MAX_RANGE}), DefaultValue(${params.springRange})] public int SpringRange = ${params.springRange};
    [DefaultValue(${params.beachFinds === 'on'})] public bool BeachFinds = ${params.beachFinds === 'on'};
    [DefaultValue(${params.logSteps === 'on'})] public bool LogSteps = ${params.logSteps === 'on'};
}

internal static class TideModel {
    internal const int MaxRange = ${MAX_RANGE}, StepTicks = ${STEP_TICKS};
    private const int Samples = ${SAMPLES};
    private static readonly int[] PhaseClass = { ${phaseClass.join(', ')} };
    private static readonly int[] HighOffsets = { ${highOffsets.join(', ')} };
    private static readonly int[] FindRates = { ${phaseScale.map((scale) => Math.round(100 * scale)).join(', ')} };
    // One half-day per profile. Each letter stores an integer height relative to mean.
    private static readonly string[] Heights = {
${forecasts()}
    };
    private static int ClockSample => (int)((Main.time + (Main.dayTime ? 0 : Main.dayLength)) / StepTicks) % (2 * Samples);
    internal static int Sample => (ClockSample + Samples - HighOffsets[Main.moonPhase]) % Samples;
    internal static int Target(int range, int phase, int sample) =>
        Heights[(Math.Clamp(range, ${MIN_RANGE}, MaxRange) - ${MIN_RANGE}) * 3 + PhaseClass[phase]][sample] - 'a' - MaxRange;

    internal static int Target(int range) => Target(range, Main.moonPhase, Sample);
    internal static int Peak(int range) => Target(range, Main.moonPhase, 0);
    internal static string Forecast(int range) {
        int peak = Peak(range), height = Target(range);
        if (height == peak) return "High";
        if (height == -peak) return "Low";
        return Sample < Samples / 2 ? "Ebb" : "Flood";
    }

    private static int FirstLow(int phase) => (HighOffsets[phase] + Samples / 2) % Samples;
    internal static int LowBit => ClockSample < FirstLow(Main.moonPhase) + Samples / 2 ? 1 : 2;
    internal static int FindRate => FindRates[PhaseClass[Main.moonPhase]];

    internal static int NextLowMinutes(int phase, int clockSample) {
        int next = FirstLow(phase);
        while (next <= clockSample) next += Samples;
        // Terraria advances the moon phase at dawn.
        if (next >= 2 * Samples) next = FirstLow((phase + 1) % HighOffsets.Length);
        return (${DAWN_MINUTES} + next * StepTicks / 60) % 1440;
    }

    internal static string WatchTime(int minutes) {
        int hour = minutes / 60;
        string period = Language.GetTextValue(hour < 12 ? "GameUI.TimeAtMorning" : "GameUI.TimePastMorning");
        return $"{(hour + 11) % 12 + 1}:{minutes % 60:00} {period}";
    }

    internal static string NextLowTime => WatchTime(NextLowMinutes(Main.moonPhase, ClockSample));
}

public sealed class OceanTide : InfoDisplay {
    public override string Texture => "Terraria/Images/UI/InfoIcon_7";
    public override bool Active() => Main.LocalPlayer.ZoneBeach && !Main.remixWorld;
    public override string DisplayValue(ref Color displayColor, ref Color displayShadowColor) =>
        this.GetLocalization("NextLow").Format(
            this.GetLocalization(TideModel.Forecast(ModContent.GetInstance<TideConfig>().SpringRange)).Value,
            TideModel.NextLowTime);
}

public sealed class TideWorld : ModSystem {
    private const int Width = 380, Anchor = 40, CritterReach = 24;
    private readonly record struct Shore(int Mean, int Line, Point Find, int FindMoon, int UsedLows);
    private readonly Shore[] shores = new Shore[2];
    private static readonly Point[] Neighbors = { new(1, 0), new(-1, 0), new(0, 1), new(0, -1) };
    private int ticks;

    public override void OnWorldLoad() {
        Array.Clear(shores);
        ticks = 0;
    }

    public override void SaveWorldData(TagCompound tag) {
        for (int side = 0; side < shores.Length; side++) {
            var shore = shores[side];
            tag[$"shore{side}"] = new TagCompound {
                ["mean"] = shore.Mean, ["line"] = shore.Line, ["find"] = shore.Find,
                ["findMoon"] = shore.FindMoon, ["usedLows"] = shore.UsedLows
            };
        }
    }

    public override void LoadWorldData(TagCompound tag) {
        for (int side = 0; side < shores.Length; side++) {
            var saved = tag.GetCompound($"shore{side}");
            int mean = saved.GetInt("mean"), line = saved.GetInt("line");
            if (mean <= TideModel.MaxRange || mean >= Main.maxTilesY - TideModel.MaxRange - 1 ||
                Math.Abs((long)line - mean) > TideModel.MaxRange) continue;
            bool hasBudget = saved.ContainsKey("usedLows");
            int usedLows = hasBudget ? saved.GetInt("usedLows") : (saved.GetBool("deposited") ? TideModel.LowBit : 0);
            int findMoon = hasBudget ? saved.GetInt("findMoon") : Main.moonPhase;
            shores[side] = new Shore(mean, line, saved.Get<Point>("find"), findMoon, usedLows);
        }
    }

    public override void PostUpdateWorld() {
        if (Main.netMode == NetmodeID.MultiplayerClient || Main.remixWorld) return;
        if (++ticks < TideModel.StepTicks) return;
        ticks = 0;
        if (Liquid.panicMode || Liquid.numLiquid + LiquidBuffer.numLiquidBuffer > Liquid.maxLiquid / 3) return;
        var config = ModContent.GetInstance<TideConfig>();
        for (int side = 0; side < shores.Length; side++) UpdateShore(side, config);
    }

    private static int X(int side, int offset) => side == 0 ? offset : Main.maxTilesX - 1 - offset;
    private static bool Solid(Tile tile) => tile.HasTile && !tile.IsActuated &&
        Main.tileSolid[tile.TileType] && !Main.tileSolidTop[tile.TileType] && tile.TileType != TileID.Grate;
    private static bool IsWater(Tile tile) => tile.LiquidAmount > 0 && tile.LiquidType == LiquidID.Water;
    private static bool OtherLiquid(Tile tile) => tile.LiquidAmount > 0 && tile.LiquidType != LiquidID.Water;

    private static int FindMean(int side) {
        int run = 0, x = X(side, Anchor);
        for (int y = TideModel.MaxRange + 1; y <= Math.Min(WorldGen.oceanLevel, Main.maxTilesY - 2); y++) {
            Tile tile = Main.tile[x, y];
            run = !Solid(tile) && IsWater(tile) ? run + 1 : 0;
            if (run == 2 * TideModel.MaxRange + 1) return y - run + 1;
        }
        return 0;
    }

    private void UpdateShore(int side, TideConfig config) {
        var shore = shores[side];
        if (shore.Mean == 0) {
            int mean = FindMean(side);
            if (mean == 0) return;
            shore = shores[side] = new Shore(mean, mean, Point.Zero, Main.moonPhase, 0);
        }
        if (shore.FindMoon != Main.moonPhase)
            shore = shores[side] = shore with { FindMoon = Main.moonPhase, UsedLows = 0 };
        int height = TideModel.Target(config.SpringRange);
        int target = shore.Mean - height;
        int step = Math.Sign(target - shore.Line);
        if (step == 0) return;
        int next = shore.Line + step, row = Math.Min(next, shore.Line);
        bool rising = step < 0;
        var band = FindBand(side, row, shore.Mean + TideModel.MaxRange, rising);
        if (band == null) return;
        int changed = 0;
        int low = TideModel.LowBit;
        bool lookForFinds = config.BeachFinds && !rising && row >= shore.Mean &&
            height == -TideModel.Peak(config.SpringRange) && (shore.UsedLows & low) == 0;
        Point exposed = Point.Zero, second = Point.Zero;
        byte amount = rising ? byte.MaxValue : (byte)0;
        foreach (Point p in band) {
            if (p.Y != row) continue;
            int x = X(side, p.X);
            Tile tile = Main.tile[x, row];
            if (tile.LiquidAmount == amount) continue;
            if (rising) tile.LiquidType = LiquidID.Water;
            tile.LiquidAmount = amount;
            Liquid.AddWater(x, row);
            Liquid.AddWater(x, row + 1);
            if (Main.netMode == NetmodeID.Server) Liquid.NetSendLiquid(x, row);
            changed++;
            if (!lookForFinds || p.X < Anchor || tile.HasTile || Main.wallHouse[tile.WallType]) continue;
            Tile floor = Main.tile[x, row + 1];
            if (!Solid(floor) || floor.TileType != TileID.Sand) continue;
            if (p.X > exposed.X) {
                second = exposed;
                exposed = p;
            } else if (p.X > second.X) second = p;
        }
        shore = shore with { Line = next };
        if (rising && next <= shore.Mean) shore = shore with { Find = Point.Zero };
        if (exposed != Point.Zero)
            shore = shore with { Find = Deposit(side, exposed, second, target), UsedLows = shore.UsedLows | low };
        shores[side] = shore;
        if (config.LogSteps) Mod.Logger.Info($"Tide step coast={side} moon={Main.moonPhase} sample={TideModel.Sample} mean={shore.Mean} row={next} target={target} changed={changed}");
    }

    private static Point Deposit(int side, Point sand, Point second, int lowLine) {
        int x = X(side, sand.X), y = sand.Y, rate = TideModel.FindRate;
        bool Roll(int springChance) => Main.rand.Next(10000) < springChance * rate;
        var source = new EntitySource_Misc("Tides");
        if (Roll(100)) Item.NewItem(source, x * 16, y * 16, 16, 16, ItemID.Seashell);
        if (Roll(75)) Item.NewItem(source, (second == Point.Zero ? x : X(side, second.X)) * 16, y * 16, 16, 16, ItemID.Coral);
        Point buried = Roll(100) ? new Point(sand.X, y + 1) : Point.Zero;
        if (!Roll(65)) return buried;

        int npc = SpawnCritter(source, side, sand, lowLine);
        if (Main.netMode == NetmodeID.Server && npc < Main.maxNPCs) NetMessage.SendData(MessageID.SyncNPC, number: npc);
        return buried;
    }

    private static int SpawnCritter(IEntitySource source, int side, Point sand, int lowLine) {
        if (Main.rand.Next(2) == 0) {
            for (int offset = sand.X - 1; offset >= sand.X - CritterReach; offset--) {
                int wetX = X(side, offset);
                Tile shallow = Main.tile[wetX, lowLine], deeper = Main.tile[wetX, lowLine + 1];
                if (!Solid(shallow) && !Solid(deeper) && IsWater(shallow) && IsWater(deeper) &&
                    shallow.LiquidAmount == byte.MaxValue && deeper.LiquidAmount == byte.MaxValue)
                    return NPC.NewNPC(source, wetX * 16 + 8, (lowLine + 2) * 16, NPCID.Seahorse);
            }
        }
        int x = X(side, sand.X);
        Tile air = Main.tile[x, sand.Y - 1];
        return !air.HasTile && air.LiquidAmount == 0
            ? NPC.NewNPC(source, x * 16 + 8, (sand.Y + 1) * 16, NPCID.Seagull) : Main.maxNPCs;
    }

    // Walk from deep water below the proposed line. Reject uncertain escape paths before adding water.
    private static HashSet<Point> FindBand(int side, int row, int bottom, bool rising) {
        var seed = new Point(Anchor, bottom);
        if (!IsWater(Main.tile[X(side, Anchor), bottom])) return null;
        var band = new HashSet<Point>();
        var visited = new HashSet<Point>();
        var pending = new Queue<Point>();
        pending.Enqueue(seed);
        while (pending.TryDequeue(out Point p)) {
            if (p.X < 0 || p.X >= Width || p.Y < row || p.Y > bottom || !visited.Add(p)) continue;
            int x = X(side, p.X);
            Tile tile = Main.tile[x, p.Y];
            if (Solid(tile) || (!rising && !IsWater(tile))) continue;
            if (rising) {
                if (p.X == Width - 1 || OtherLiquid(tile) ||
                    (p.Y == row && OtherLiquid(Main.tile[x, row - 1]))) return null;
                if (tile.LiquidAmount < byte.MaxValue && Main.wallHouse[tile.WallType]) return null;
                Tile below = Main.tile[x, p.Y + 1];
                if (p.Y == bottom && !Solid(below) && (!IsWater(below) || below.LiquidAmount < byte.MaxValue))
                    return null;
            }
            band.Add(p);
            foreach (Point delta in Neighbors) pending.Enqueue(p + delta);
        }
        return band;
    }

    internal void Dig(int i, int j) {
        int side = i < Main.maxTilesX / 2 ? 0 : 1;
        var shore = shores[side];
        if (shore.Find == Point.Zero || shore.Find.Y != j || X(side, shore.Find.X) != i ||
            Main.tile[i, j - 1].LiquidAmount != 0) return;
        shores[side] = shore with { Find = Point.Zero };
        Item.NewItem(new EntitySource_TileBreak(i, j), i * 16, j * 16, 16, 16, ItemID.Starfish);
    }
}

public sealed class TideSand : GlobalTile {
    public override void Drop(int i, int j, int type) {
        if (type == TileID.Sand && !WorldGen.gen && Main.netMode != NetmodeID.MultiplayerClient &&
            ModContent.GetInstance<TideConfig>().BeachFinds) ModContent.GetInstance<TideWorld>().Dig(i, j);
    }
}
`,
  };
}
