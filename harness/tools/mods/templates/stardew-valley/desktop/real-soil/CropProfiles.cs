using System.Collections.Generic;

namespace GameAnything.RealSoil;

internal sealed record CropProfile(string SeedId, Nutrients Draw, string Evidence, decimal FixedN = 0);

internal static class CropProfiles
{
    // Keys are unqualified harvest IDs. Evidence keys and the yield or analogue for each row
    // are documented in knowledge.json. The four Wild Seeds rows describe their seasonal mixes.
    internal static readonly IReadOnlyDictionary<string, CropProfile> ByHarvest = new Dictionary<string, CropProfile>
    {
        ["24"] = new("472", new(5, 5, 14), "msu"),                  // Parsnip
        ["188"] = new("473", new(0, 4, 7), "bean", 4),             // Green Bean (20 lb N/acre residue credit)
        ["190"] = new("474", new(20, 8, 20), "msu"),               // Cauliflower
        ["192"] = new("475", new(18, 9, 32), "umass"),             // Potato
        ["248"] = new("476", new(8, 4, 9), "msu"),                 // Garlic
        ["250"] = new("477", new(10, 4, 12), "msu"),               // Kale
        ["252"] = new("478", new(7, 1, 14), "msu"),                // Rhubarb
        ["400"] = new("745", new(4, 2, 7), "strawberry"),           // Strawberry
        ["591"] = new("427", new(3, 2, 2), "flowers"),              // Tulip
        ["597"] = new("429", new(2, 1, 2), "flowers"),              // Blue Jazz
        ["271"] = new("273", new(11, 5, 3), "asean"),              // Unmilled Rice
        ["Carrot"] = new("CarrotSeeds", new(10, 5, 20), "msu"),
        ["16"] = new("495", new(3, 1, 5), "msu"),                  // Spring Seeds
        ["254"] = new("479", new(19, 3, 24), "umass"),             // Melon
        ["256"] = new("480", new(12, 2, 21), "msu"),               // Tomato
        ["258"] = new("481", new(3, 1, 4), "blueberry"),            // Blueberry
        ["260"] = new("482", new(6, 2, 9), "msu"),                 // Hot Pepper
        ["264"] = new("484", new(5, 1, 9), "msu"),                 // Radish
        ["266"] = new("485", new(20, 4, 19), "msu"),               // Red Cabbage
        ["268"] = new("486", new(5, 2, 10), "carambola"),           // Starfruit
        ["304"] = new("302", new(3, 1, 3), "hops"),                // Hops
        ["376"] = new("453", new(2, 1, 2), "flowers"),              // Poppy
        ["593"] = new("455", new(2, 1, 2), "flowers"),              // Summer Spangle
        ["SummerSquash"] = new("SummerSquashSeeds", new(6, 2, 11), "umass"),
        ["396"] = new("496", new(2, 1, 3), "blueberry"),           // Summer Seeds
        ["270"] = new("487", new(11, 2, 6), "umass"),              // Corn
        ["262"] = new("483", new(7, 5, 3), "montana"),             // Wheat
        ["421"] = new("431", new(6, 2, 1), "montana"),             // Sunflower
        ["433"] = new("433", new(4, 1, 3), "tropical"),             // Coffee Bean
        ["272"] = new("488", new(9, 3, 11), "msu"),                // Eggplant
        ["274"] = new("489", new(7, 3, 7), "msu"),                 // Artichoke
        ["276"] = new("490", new(16, 5, 27), "msu"),               // Pumpkin
        ["278"] = new("491", new(11, 3, 11), "msu"),               // Bok Choy
        ["280"] = new("492", new(11, 5, 25), "msu"),               // Yam
        ["282"] = new("493", new(3, 1, 6), "cranberry"),            // Cranberries
        ["284"] = new("494", new(7, 4, 16), "msu"),                // Beet
        ["300"] = new("299", new(5, 2, 1), "montana"),             // Amaranth
        ["398"] = new("301", new(3, 2, 8), "grape"),                // Grape
        ["417"] = new("347", new(4, 2, 7), "strawberry"),           // Sweet Gem Berry
        ["595"] = new("425", new(3, 2, 2), "flowers"),              // Fairy Rose
        ["Broccoli"] = new("BroccoliSeeds", new(4, 1, 11), "msu"),
        ["404"] = new("497", new(2, 1, 3), "forage"),               // Fall Seeds
        ["Powdermelon"] = new("PowdermelonSeeds", new(10, 1, 5), "msu"),
        ["412"] = new("498", new(3, 1, 4), "msu"),                 // Winter Seeds
        ["454"] = new("499", new(5, 3, 14), "grape"),               // Ancient Fruit
        ["90"] = new("802", new(2, 1, 4), "cactus"),                // Cactus Fruit
        ["830"] = new("831", new(12, 9, 20), "taro"),              // Taro Root
        ["832"] = new("833", new(2, 1, 6), "tropical"),             // Pineapple
        ["771"] = new("885", new(10, 4, 15), "montana"),           // Fiber
        ["889"] = new("890", new(8, 4, 13), "msu"),                // Qi Fruit
        ["815"] = new("251", new(6, 1, 3), "tropical"),             // Tea Leaves (bush classification)
    };
}
