using System;

namespace GameAnything.RealSoil;

internal readonly record struct Nutrients(decimal N, decimal P, decimal K)
{
    internal static readonly Nutrients Fresh = new(60, 60, 60);

    internal Nutrients Change(Nutrients delta) => new(
        Math.Clamp(N + delta.N, 0, 100), Math.Clamp(P + delta.P, 0, 100), Math.Clamp(K + delta.K, 0, 100));

    internal Nutrients Scale(decimal factor) => new(N * factor, P * factor, K * factor);
}

internal readonly record struct Shortages(int N, int P, int K)
{
    internal bool DelaysGrowth(int day) => N > 0 && day % (N == 2 ? 3 : 5) == 0;

    internal int HarvestCount(int count) => P == 0 || count <= 1 ? count : 1 + (P == 1 ? (count - 1) / 2 : 0);

    internal int HarvestQuality(int quality) => K switch
    {
        2 => 0,
        1 => quality == 4 ? 2 : Math.Max(0, quality - 1),
        _ => quality,
    };
}

internal static class SoilModel
{
    internal const string Fiber = "771";
    internal const decimal CoverNitrogen = 9;
    internal static decimal Strength(int percent) => (percent is >= 50 and <= 150 ? percent : 100) / 100m;

    internal static Shortages Deficiencies(Nutrients soil, Nutrients draw) =>
        new(Level(soil.N, draw.N), Level(soil.P, draw.P), Level(soil.K, draw.K));

    private static int Level(decimal available, decimal needed) =>
        available < needed ? 2 : available < 2 * needed ? 1 : 0;

    internal static Nutrients Harvest(Nutrients soil, Nutrients draw, decimal fixedN) =>
        soil.Change(new Nutrients(fixedN - draw.N, -draw.P, -draw.K));

    internal static Nutrients Amendment(string fertilizer) => fertilizer switch
    {
        "(O)368" => new(11, 6, 14),
        "(O)369" => new(22, 12, 28),
        "(O)919" => new(33, 18, 42),
        _ => default,
    };

    internal static Nutrients WinterNight(Nutrients soil) => soil.Change(new Nutrients(0.25m, 0, 0));

    internal static Nutrients IncorporateCover(Nutrients soil) => soil.Change(new Nutrients(CoverNitrogen, 0, 0));
}
