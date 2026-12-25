using System.Text.Json.Serialization;

namespace HoloChronicles.Server.Dataclasses
{
    public class Species : DataItem
    {
        public StartingChars? StartingChars { get; set; }
        public Attributes? StartingAttrs { get; set; }
        public List<SkillModifier> SkillModifiers { get; set; } = [];
        public List<TalentModifier> TalentModifiers { get; set; } = [];
        public List<OptionChoice> OptionChoices { get; set; } = [];
        public List<SubSpecies> SubSpeciesList { get; set; } = [];
        public List<WeaponModifier> WeaponModifiers { get; set; } = [];
        public bool? NoForceAbilities { get; set; }
        public int? CyberneticsAdjust { get; set; }
    }

    /// <summary>Only the values that differ from the species are present.</summary>
    public class SubSpecies : NamedItem
    {
        public StartingChars? StartingChars { get; set; }
        public Attributes? StartingAttrs { get; set; }
        public List<SkillModifier>? SkillModifiers { get; set; }
        public List<TalentModifier>? TalentModifiers { get; set; }
        public List<OptionChoice>? OptionChoices { get; set; }
        public List<WeaponModifier>? WeaponModifiers { get; set; }
        public int? CyberneticsAdjust { get; set; }
    }

    public class StartingChars
    {
        public int? Brawn { get; set; }
        public int? Agility { get; set; }
        public int? Intellect { get; set; }
        public int? Cunning { get; set; }
        public int? Willpower { get; set; }
        public int? Presence { get; set; }
    }

    public class OptionChoice
    {
        public string? Key { get; set; }
        public string? Name { get; set; }
        public List<Option>? Options { get; set; }
    }

    public class Option : NamedItem
    {
        public List<SkillModifier>? SkillModifiers { get; set; }
        public List<DieModifier>? DieModifiers { get; set; }
        public List<SkillTraining>? StartingSkillTraining { get; set; }
        public List<TalentModifier>? TalentModifiers { get; set; }
        public bool SelectCraftImprovement { get; set; }
        [JsonIgnore]
        public Attributes? StartingAttributes { get; set; }
        public int? Experience => StartingAttributes?.Experience;
    }

    public class SkillTraining
    {
        public int? SkillCount { get; set; }
        public Requirement? Requirement { get; set; }
    }
}
