namespace HoloChronicles.Server.Dataclasses
{
    /// <summary>Changes to a character's attributes, by a career, specialization, species, talent or reward.</summary>
    public class Attributes
    {
        public int? WoundThreshold { get; set; }
        public int? StrainThreshold { get; set; }
        public int? DefenseRanged { get; set; }
        public int? DefenseMelee { get; set; }
        public int? SoakValue { get; set; }
        public int? Experience { get; set; }
        public int? ForceRating { get; set; }
        public int? EncumbranceBonus { get; set; }
        public Requirement? Requirement { get; set; }
    }

    /// <summary>When a change applies, or which skills can be chosen for it.</summary>
    public class Requirement
    {
        public bool? WearingArmor { get; set; }
        public int? SoakAtLeast { get; set; }
        public bool? WieldingMelee { get; set; }
        public bool? WieldingBrawl { get; set; }
        public bool? WieldingLightsaber { get; set; }
        public bool? Career { get; set; }
        public bool? Specialization { get; set; }
        public bool? NonCareer { get; set; }
        public bool? FromSkillType { get; set; }
        public string? SkillType { get; set; }
        public int? MinForceRating { get; set; }
    }
}
