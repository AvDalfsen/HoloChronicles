using HoloChronicles.Server.Services;

namespace HoloChronicles.Server.Dataclasses
{
    public class SkillModifier
    {
        public string? Key { get; set; }
        public int? RankStart { get; set; }
        public int? RankLimit { get; set; }
        public int? RankAdd { get; set; }
        public bool? IsCareer { get; set; }
        public string? SkillType { get; set; }
    }

    public class TalentModifier
    {
        public string? Key { get; set; }
        public int? RankStart { get; set; }
        public int? RankAdd { get; set; }
        public int? RankLimit { get; set; }
    }

    /// <summary>Dice and symbols added to the checks with a skill, a type of skills or a characteristic.</summary>
    public class DieModifier
    {
        public string? SkillKey { get; set; }
        public string? SkillType { get; set; }
        public string? SkillChar { get; set; }
        public int? BoostCount { get; set; }
        public int? SetbackCount { get; set; }
        public int? AddSetbackCount { get; set; }
        public int? ForceCount { get; set; }
        public int? AdvantageCount { get; set; }
        public int? ThreatCount { get; set; }
        public int? SuccessCount { get; set; }
        public int? UpgradeAbilityCount { get; set; }
        public int? UpgradeDifficultyCount { get; set; }
        [FromXml("DecreaseDifficultyCount", "DecreaseDifficulty")]
        public int? DecreaseDifficultyCount { get; set; }
        public bool? ApplyOnce { get; set; }
    }

    /// <summary>
    /// A quality or modification of an item. It has a key from the item descriptors, a skill or a characteristic (with a
    /// count), or only a text.
    /// </summary>
    public class ItemMod
    {
        public string? Key { get; set; }
        public int? Count { get; set; }
        public string? MiscDesc { get; set; }
        public int? Index { get; set; }
        public string? DefZone { get; set; }
        public string? DefZoneValue { get; set; }
        public bool UseForceRating { get; set; }
        public bool SkillIsCareer { get; set; }
        public bool SkillIsRanked { get; set; }
        /// <summary>Replaces the quality if the weapon has it.</summary>
        public bool QualReplace { get; set; }
        /// <summary>Sets the count of the quality instead of adding to it.</summary>
        public bool QualSet { get; set; }
        public decimal? WeaponCountDamageMult { get; set; }
        /// <summary>The weapon modifier of the same attachment that this changes.</summary>
        public int? WeaponModifierIndex { get; set; }
        public int? CraftIncrement { get; set; }
        /// <summary>1 when missing.</summary>
        public int? CraftMultiplier { get; set; }
        public List<DieModifier>? DieModifiers { get; set; }
        public List<InnateSkill>? InnateSkills { get; set; }
    }

    /// <summary>Skill ranks that a vehicle or droid has by itself.</summary>
    public class InnateSkill
    {
        public string? SkillKey { get; set; }
        public int? SkillRank { get; set; }
        public int? AbilityRank { get; set; }
    }

    /// <summary>A change to the character's weapons, or an extra weapon when it has a name (UnarmedName).</summary>
    public class WeaponModifier
    {
        public string? UnarmedName { get; set; }
        public bool Unarmed { get; set; }
        public string? SkillKey { get; set; }
        public string? AllSkillKey { get; set; }
        public int? Damage { get; set; }
        public int? DamageAdd { get; set; }
        public int? Crit { get; set; }
        public int? CritSub { get; set; }
        public string? Range { get; set; }
        public string? RangeValue { get; set; }
        public string? Hands { get; set; }
        public string? Scale { get; set; }
        public bool NoMelee { get; set; }
        public List<ItemMod> Qualities { get; set; } = [];
        public List<ItemMod>? BaseMods { get; set; }
        public int? VehicleWeaponCount { get; set; }
        public VehicleWeaponProperties? VehicleWeaponProperties { get; set; }
    }
}
