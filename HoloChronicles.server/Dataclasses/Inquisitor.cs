using HoloChronicles.Server.Services;

namespace HoloChronicles.Server.Dataclasses
{
    /// <summary>The parts of OggDude's Inquisitor builder.</summary>
    public class InquisitorAbility : DataItem
    {
        public string? LightsaberCharKey { get; set; }
        public bool ForcePower { get; set; }
    }

    public class InquisitorEquipment : DataItem
    {
        public string? Type { get; set; }
    }

    public class InquisitorPackage : DataItem
    {
        [FromXml("InquisitorSkills")]
        public List<InquisitorSkill>? Skills { get; set; }
    }

    public class InquisitorSkill
    {
        public string? SkillKey { get; set; }
        public int? Rank { get; set; }
    }

    public class InquisitorTalent : DataItem
    {
        public string? TalentKey { get; set; }
        public int? Rank { get; set; }
    }
}
