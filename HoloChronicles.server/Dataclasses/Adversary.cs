using HoloChronicles.Server.Services;

namespace HoloChronicles.Server.Dataclasses
{
    /// <summary>A droid or person who isn't a player's character: crafted droids and the people in a base.</summary>
    public class Adversary : DataItem
    {
        /// <summary>Minion, Rival or Nemesis.</summary>
        public string? Type { get; set; }
        public string? Category { get; set; }
        public int? Silhouette { get; set; }
        public List<RankedCharacteristic>? Characteristics { get; set; }
        public AdversaryAttributes? Attributes { get; set; }
        public List<RankedSkill>? Skills { get; set; }
        public List<RankedTalent>? Talents { get; set; }
        public List<NamedItem>? Abilities { get; set; }
        public List<OwnedItem>? Weapons { get; set; }
        public List<OwnedItem>? Gear { get; set; }
        public List<AdversaryWeapon>? SpecialWeapons { get; set; }
        /// <summary>Things without rules, such as work clothes.</summary>
        public List<NamedItem>? Items { get; set; }
    }

    public class AdversaryAttributes
    {
        public Ranks? WoundThreshold { get; set; }
        public Ranks? StrainThreshold { get; set; }
        public Ranks? SoakValue { get; set; }
        public Ranks? DefenseRanged { get; set; }
        public Ranks? DefenseMelee { get; set; }
        public Ranks? ForceRating { get; set; }
    }

    /// <summary>The sum of these is the value.</summary>
    public class Ranks
    {
        public int? StartingRanks { get; set; }
        public int? CharRanks { get; set; }
        public int? PurchasedRanks { get; set; }
    }

    public class RankedCharacteristic
    {
        public string? Key { get; set; }
        public string? Name { get; set; }
        public Ranks? Rank { get; set; }
    }

    public class RankedSkill
    {
        public string? Key { get; set; }
        public Ranks? Rank { get; set; }
    }

    public class RankedTalent
    {
        public string? Key { get; set; }
        public int? Ranks { get; set; }
    }

    /// <summary>A weapon or gear from the lists.</summary>
    public class OwnedItem
    {
        public string? ItemKey { get; set; }
        public int? Count { get; set; }
        public bool Equipped { get; set; }
        public bool Held { get; set; }
    }

    /// <summary>A weapon that isn't in the list of weapons.</summary>
    public class AdversaryWeapon
    {
        public string? Name { get; set; }
        public string? SkillKey { get; set; }
        public int? Damage { get; set; }
        public int? DamageAdd { get; set; }
        public int? Crit { get; set; }
        public string? RangeValue { get; set; }
        [FromXml("Descriptors")]
        public List<ItemMod>? Qualities { get; set; }
    }
}
