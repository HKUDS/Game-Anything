using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Reflection.Emit;
using HarmonyLib;
using Microsoft.Xna.Framework;
using StardewModdingAPI;
using StardewModdingAPI.Events;
using StardewValley;
using StardewValley.Characters;
using StardewValley.Locations;
using StardewValley.Menus;
using StardewValley.TerrainFeatures;
using StardewValley.Tools;

namespace GameAnything.RealSoil;

public sealed class ModEntry : Mod
{
    private const string TilePrefix = "GameAnything.RealSoil/v1/";
    private const string FixationKey = "GameAnything.RealSoil/bean-credit";
    private const int SpawnedWildCrop = 724519;
    private const string WinterDayKey = "GameAnything.RealSoil/winter-day";
    private static readonly CultureInfo Invariant = CultureInfo.InvariantCulture;
    private static decimal strength;
    private SButton overlayKey;
    private bool showOverlay;

    public override void Entry(IModHelper helper)
    {
        var config = helper.ReadConfig<ModConfig>();
        strength = SoilModel.Strength(config.Strength);
        overlayKey = config.OverlayKey is SButton.F6 or SButton.F7 or SButton.F8 or SButton.F9 ? config.OverlayKey : SButton.F7;

        var harmony = new Harmony(ModManifest.UniqueID);
        harmony.Patch(AccessTools.DeclaredMethod(typeof(Crop), nameof(Crop.harvest),
                new[] { typeof(int), typeof(int), typeof(HoeDirt), typeof(JunimoHarvester), typeof(bool) }),
            prefix: Patch(nameof(BeforeHarvest)), postfix: Patch(nameof(AfterHarvest)), transpiler: Patch(nameof(AdjustHarvest)));
        harmony.Patch(AccessTools.DeclaredMethod(typeof(Crop), nameof(Crop.newDay)),
            prefix: Patch(nameof(BeforeGrowth)), postfix: Patch(nameof(AfterGrowth)), transpiler: Patch(nameof(AdjustGrowth)));
        harmony.Patch(AccessTools.DeclaredMethod(typeof(Crop), nameof(Crop.hitWithHoe)),
            postfix: Patch(nameof(AfterCropHoed)));
        harmony.Patch(AccessTools.DeclaredMethod(typeof(HoeDirt), nameof(HoeDirt.plant)),
            postfix: Patch(nameof(AfterPlant)));
        harmony.Patch(AccessTools.DeclaredMethod(typeof(GiantCrop), nameof(GiantCrop.performToolAction)),
            postfix: Patch(nameof(AfterGiantHarvest)));

        helper.Events.GameLoop.DayEnding += RestWinterSoil;
        helper.Events.GameLoop.ReturnedToTitle += (_, _) => showOverlay = false;
        helper.Events.Input.ButtonPressed += ToggleOverlay;
        helper.Events.Display.RenderedWorld += DrawOverlay;
        helper.Events.Display.RenderedHud += DrawTooltip;
        Monitor.Log("Real Soil hooks ready for single-player fields.", LogLevel.Debug);
    }

    private static HarmonyMethod Patch(string name) => new(typeof(ModEntry), name);

    private static bool IsField(GameLocation? location) =>
        location != null && Context.IsWorldReady && !Context.IsMultiplayer
        && (ReferenceEquals(location, Game1.getFarm()) || location is IslandWest || location.IsGreenhouse);

    private static bool IsFieldSoil(HoeDirt? dirt) =>
        dirt != null && IsField(dirt.Location)
        && dirt.Location.terrainFeatures.TryGetValue(dirt.Tile, out var feature) && ReferenceEquals(feature, dirt);

    private static string TileKey(Vector2 tile) => FormattableString.Invariant($"{TilePrefix}{(int)tile.X},{(int)tile.Y}");

    private static Nutrients Read(GameLocation farm, Vector2 tile)
    {
        if (farm.modData.TryGetValue(TileKey(tile), out string raw))
        {
            var parts = raw.Split(',');
            if (parts.Length == 3 && decimal.TryParse(parts[0], NumberStyles.Number, Invariant, out decimal n)
                && decimal.TryParse(parts[1], NumberStyles.Number, Invariant, out decimal p)
                && decimal.TryParse(parts[2], NumberStyles.Number, Invariant, out decimal k)
                && n is >= 0 and <= 100 && p is >= 0 and <= 100 && k is >= 0 and <= 100)
                return new Nutrients(n, p, k);
        }
        return Nutrients.Fresh;
    }

    private static void Write(GameLocation farm, Vector2 tile, Nutrients soil) =>
        farm.modData[TileKey(tile)] = FormattableString.Invariant($"{soil.N},{soil.P},{soil.K}");

    private static CropProfile? Profile(Crop? crop) =>
        crop != null && !crop.dead.Value && !crop.forageCrop.Value
        && crop.indexOfHarvest.Value is string id && CropProfiles.ByHarvest.TryGetValue(id, out var row) ? row : null;

    private sealed record HarvestState(GameLocation Farm, Vector2 Tile, CropProfile Profile, int RegrowTimer);

    private static void BeforeHarvest(Crop __instance, HoeDirt soil, out HarvestState? __state)
    {
        __state = IsFieldSoil(soil) && Profile(__instance) is { } profile && !__instance.isWildSeedCrop()
            ? new HarvestState(soil.Location, soil.Tile, profile, __instance.dayOfCurrentPhase.Value)
            : null;
    }

    private static void AfterHarvest(Crop __instance, bool __result, HarvestState? __state)
    {
        // Vanilla returns false on successful regrowth harvests and resets the timer above zero.
        if (__state == null || (!__result && (__state.RegrowTimer > 0 || __instance.dayOfCurrentPhase.Value <= 0))) return;
        var (farm, tile, profile, _) = __state;
        bool fixN = profile.FixedN > 0 && !__instance.modData.ContainsKey(FixationKey);
        Debit(farm, tile, profile, fixN ? profile.FixedN : 0);
        if (fixN) __instance.modData[FixationKey] = "1";
    }

    private static void Debit(GameLocation farm, Vector2 tile, CropProfile profile, decimal fixedN = 0) =>
        Write(farm, tile, SoilModel.Harvest(Read(farm, tile), profile.Draw.Scale(strength), fixedN));

    private static IEnumerable<CodeInstruction> AdjustGrowth(IEnumerable<CodeInstruction> instructions, ILGenerator generator)
    {
        var code = instructions.ToList();
        var fullyGrown = AccessTools.Field(typeof(Crop), nameof(Crop.fullyGrown));
        var reads = Positions(code, i => code[i].opcode == OpCodes.Ldfld && Equals(code[i].operand, fullyGrown));
        if (reads.Length != 3 || reads.Any(i => i == 0 || code[i - 1].opcode != OpCodes.Ldarg_0))
            throw new InvalidOperationException("Real Soil could not locate crop growth and maintenance in Crop.newDay.");
        var maintenance = generator.DefineLabel();
        code[reads[1] - 1].labels.Add(maintenance);
        // Run after vanilla season and water checks. Keep its maintenance and drawing path.
        InsertBefore(code, reads[0] - 1, new(OpCodes.Ldarg_0),
            new(OpCodes.Call, AccessTools.Method(typeof(ModEntry), nameof(DelayGrowth))), new(OpCodes.Brtrue, maintenance));
        return code;
    }

    private static bool DelayGrowth(Crop crop)
    {
        var field = crop.currentLocation;
        var tile = crop.tilePosition;
        bool growing = crop.fullyGrown.Value ? crop.dayOfCurrentPhase.Value > 0 : crop.currentPhase.Value < crop.phaseDays.Count - 1;
        return growing && IsField(field) && Profile(crop) is { } row
            && field.terrainFeatures.TryGetValue(tile, out var feature) && feature is HoeDirt dirt
            && ReferenceEquals(dirt.crop, crop)
            && SoilModel.Deficiencies(Read(field, tile), row.Draw.Scale(strength)).DelaysGrowth(Game1.Date.TotalDays);
    }

    private static void BeforeGrowth(Crop __instance, out bool __state)
    {
        var field = __instance.currentLocation;
        var tile = __instance.tilePosition;
        __state = __instance.isWildSeedCrop() && IsField(field)
            && field.terrainFeatures.TryGetValue(tile, out var feature) && feature is HoeDirt dirt
            && ReferenceEquals(dirt.crop, __instance) && !field.objects.ContainsKey(tile);
    }

    private static void AfterGrowth(Crop __instance, bool __state)
    {
        if (!__state || Profile(__instance) is not { } row) return;
        var field = __instance.currentLocation;
        var tile = __instance.tilePosition;
        if (field.terrainFeatures.TryGetValue(tile, out var feature) && feature is HoeDirt dirt
            && dirt.crop == null && field.objects.TryGetValue(tile, out var forage) && forage.SpecialVariable == SpawnedWildCrop)
            Debit(field, tile, row);
    }

    private static IEnumerable<CodeInstruction> AdjustHarvest(IEnumerable<CodeInstruction> instructions)
    {
        var code = instructions.ToList();
        var qualityClamp = AccessTools.Method(typeof(MathHelper), nameof(MathHelper.Clamp),
            new[] { typeof(int), typeof(int), typeof(int) });
        var clamp = Positions(code, i => code[i].Calls(qualityClamp));
        var extras = Positions(code, i => i > 0 && i + 1 < code.Count && code[i].opcode == OpCodes.Ldc_I4_1
            && code[i + 1].opcode == OpCodes.Sub && code[i - 1].IsLdloc());
        if (clamp.Length != 1 || extras.Length != 1 || clamp[0] >= extras[0])
            throw new InvalidOperationException("Real Soil could not locate crop grade and extra-item count in Crop.harvest.");
        // Both results are already rolled. Keep vanilla RNG and the first item in every pick.
        InsertBefore(code, extras[0], new(OpCodes.Ldarg_0), new(OpCodes.Ldarg_3),
            new(OpCodes.Call, AccessTools.Method(typeof(ModEntry), nameof(AdjustCount))));
        InsertBefore(code, clamp[0] + 1, new(OpCodes.Ldarg_0), new(OpCodes.Ldarg_3),
            new(OpCodes.Call, AccessTools.Method(typeof(ModEntry), nameof(AdjustQuality))));
        return code;
    }

    private static int[] Positions(List<CodeInstruction> code, Func<int, bool> matches) =>
        Enumerable.Range(0, code.Count).Where(matches).ToArray();

    private static void InsertBefore(List<CodeInstruction> code, int index, params CodeInstruction[] added)
    {
        added[0].labels.AddRange(code[index].labels);
        code[index].labels.Clear();
        code.InsertRange(index, added);
    }

    private static Shortages CropShortages(Crop crop, HoeDirt dirt) =>
        IsFieldSoil(dirt) && Profile(crop) is { } profile
            ? SoilModel.Deficiencies(Read(dirt.Location, dirt.Tile), profile.Draw.Scale(strength))
            : default;

    private static int AdjustCount(int count, Crop crop, HoeDirt dirt) =>
        CropShortages(crop, dirt).HarvestCount(count);

    private static int AdjustQuality(int quality, Crop crop, HoeDirt dirt) =>
        CropShortages(crop, dirt) is { K: > 0 } shortage
            ? Math.Max(crop.GetData()?.HarvestMinQuality ?? 0, shortage.HarvestQuality(quality))
            : quality;

    private static void AfterPlant(HoeDirt __instance, bool isFertilizer, bool __result)
    {
        if (!__result || !isFertilizer || !IsFieldSoil(__instance)) return;
        var amendment = SoilModel.Amendment(ItemRegistry.QualifyItemId(__instance.fertilizer.Value) ?? "");
        if (amendment != default)
            Write(__instance.Location, __instance.Tile, Read(__instance.Location, __instance.Tile).Change(amendment));
    }

    private static void AfterGiantHarvest(GiantCrop __instance, bool __result)
    {
        var farm = __instance.Location;
        if (!__result || !IsField(farm)) return;
        var sourceItem = __instance.GetData()?.FromItemId;
        if (string.IsNullOrEmpty(sourceItem)) return;
        string cropId = sourceItem.StartsWith("(O)", StringComparison.Ordinal) ? sourceItem[3..] : sourceItem;
        if (!CropProfiles.ByHarvest.TryGetValue(cropId, out var row)) return;
        for (int y = 0; y < __instance.height.Value; y++)
            for (int x = 0; x < __instance.width.Value; x++)
                Debit(farm, __instance.Tile + new Vector2(x, y), row);
    }

    private static bool IsMatureCover(Crop? crop) =>
        crop != null && !crop.dead.Value && crop.indexOfHarvest.Value == SoilModel.Fiber
        && crop.currentPhase.Value >= crop.phaseDays.Count - 1;

    private static bool CanIncorporateCover(GameLocation farm, Crop? crop) =>
        ReferenceEquals(farm, Game1.getFarm()) && farm.GetSeason() == Season.Winter && IsMatureCover(crop);

    private static void AfterCropHoed(Crop __instance, HoeDirt dirt, ref bool __result)
    {
        if (__result || !IsFieldSoil(dirt) || !ReferenceEquals(dirt.crop, __instance)
            || !CanIncorporateCover(dirt.Location, __instance)) return;

        Write(dirt.Location, dirt.Tile, SoilModel.IncorporateCover(Read(dirt.Location, dirt.Tile)));
        // HoeDirt removes the incorporated crop through the native hoe path, without a harvest.
        __result = true;
    }

    private void RestWinterSoil(object? sender, DayEndingEventArgs e)
    {
        if (!Context.IsWorldReady || Context.IsMultiplayer) return;
        var farm = Game1.getFarm();
        if (farm.GetSeason() != Season.Winter) return;
        string today = Game1.Date.TotalDays.ToString(Invariant);
        if (farm.modData.TryGetValue(WinterDayKey, out string lastDay) && lastDay == today) return;

        // Keep the position even when the game removes the HoeDirt at season change.
        var tiles = new HashSet<Vector2>();
        foreach (var pair in farm.terrainFeatures.Pairs)
            if (pair.Value is HoeDirt) tiles.Add(pair.Key);
        foreach (string key in farm.modData.Keys)
        {
            if (!key.StartsWith(TilePrefix, StringComparison.Ordinal)) continue;
            var xy = key[TilePrefix.Length..].Split(',');
            if (xy.Length == 2 && int.TryParse(xy[0], NumberStyles.Integer, Invariant, out int x)
                && int.TryParse(xy[1], NumberStyles.Integer, Invariant, out int y))
                tiles.Add(new Vector2(x, y));
        }

        var occupied = new HashSet<Vector2>();
        foreach (var clump in farm.resourceClumps)
            for (int y = 0; y < clump.height.Value; y++)
                for (int x = 0; x < clump.width.Value; x++)
                    occupied.Add(clump.Tile + new Vector2(x, y));

        foreach (var tile in tiles)
        {
            if (occupied.Contains(tile)) continue;
            farm.terrainFeatures.TryGetValue(tile, out var feature);
            var crop = (feature as HoeDirt)?.crop;
            if (crop == null || crop.dead.Value || IsMatureCover(crop))
                Write(farm, tile, SoilModel.WinterNight(Read(farm, tile)));
        }
        farm.modData[WinterDayKey] = today;
    }

    private void ToggleOverlay(object? sender, ButtonPressedEventArgs e)
    {
        if (e.Button == overlayKey && Context.IsPlayerFree && IsField(Game1.currentLocation))
            showOverlay = !showOverlay;
    }

    private static readonly Color[] NutrientColors = { new(134, 171, 100), new(223, 163, 87), new(141, 116, 164) };

    private void DrawOverlay(object? sender, RenderedWorldEventArgs e)
    {
        var farm = Game1.currentLocation;
        if (!showOverlay || !Context.IsPlayerFree || !IsField(farm)) return;

        var view = Game1.viewport;
        int size = Game1.tileSize;
        for (int y = view.Y / size; y <= (view.Y + view.Height) / size; y++)
        {
            for (int x = view.X / size; x <= (view.X + view.Width) / size; x++)
            {
                var tile = new Vector2(x, y);
                if (!farm.terrainFeatures.TryGetValue(tile, out var feature) || feature is not HoeDirt) continue;
                var soil = Read(farm, tile);
                int left = x * size - view.X + 8;
                int top = y * size - view.Y + size - 10;
                DrawBar(0, soil.N);
                DrawBar(1, soil.P);
                DrawBar(2, soil.K);

                void DrawBar(int index, decimal points)
                {
                    int barX = left + 16 * index;
                    e.SpriteBatch.Draw(Game1.staminaRect, new Rectangle(barX, top, 14, 4), new Color(45, 32, 30) * 0.8f);
                    int width = (int)Math.Ceiling(points * 14 / 100);
                    if (width > 0)
                        e.SpriteBatch.Draw(Game1.staminaRect, new Rectangle(barX, top, width, 4), NutrientColors[index]);
                }
            }
        }
    }

    private void DrawTooltip(object? sender, RenderedHudEventArgs e)
    {
        var farm = Game1.currentLocation;
        if (!Context.IsPlayerFree || !IsField(farm) || (!showOverlay && Game1.player.CurrentTool is not Hoe)) return;
        var tile = Helper.Input.GetCursorPosition().Tile;
        if (!farm.terrainFeatures.TryGetValue(tile, out var feature) || feature is not HoeDirt dirt) return;

        var soil = Read(farm, tile);
        var shortage = dirt.crop is { } crop ? CropShortages(crop, dirt) : default;
        var hints = new List<string>(3);
        if (shortage.N > 0) hints.Add(Helper.Translation.Get("low-n"));
        if (dirt.crop is { } harvest && !harvest.isWildSeedCrop())
        {
            if (shortage.P > 0) hints.Add(Helper.Translation.Get("low-p"));
            if (shortage.K > 0) hints.Add(Helper.Translation.Get("low-k"));
        }
        string line = CanIncorporateCover(farm, dirt.crop)
            ? Helper.Translation.Get("winter-cover", new { n = Format(SoilModel.CoverNitrogen) })
            : hints.Count > 0 ? string.Join(" · ", hints)
            : Helper.Translation.Get("soil", new { n = Format(soil.N), p = Format(soil.P), k = Format(soil.K) });
        IClickableMenu.drawHoverText(e.SpriteBatch, line, Game1.smallFont);
    }

    private static string Format(decimal points) => points.ToString("0.##", Invariant);

    public sealed class ModConfig
    {
        public int Strength { get; set; } = 100;
        public SButton OverlayKey { get; set; } = SButton.F7;
    }
}
