using HoloChronicles.Server.Services;

namespace HoloChronicles.Server.Dataclasses
{
    public class Specialization : DataItem
    {
        public List<string> CareerSkills { get; set; } = [];
        public List<TalentRow>? TalentRows { get; set; }
        public bool? Universal { get; set; }
        public Attributes? Attributes { get; set; }
        public Attributes? Requirements { get; set; }
        [FromXml("AddlCareerSkills", Repeated = true)]
        public List<AddlCareerSkills>? AddlCareerSkills { get; set; }
    }

    public class TalentRow
    {
        public int? Cost { get; set; }
        public List<string>? Talents { get; set; }
        public List<Direction> Directions { get; set; } = [];
    }

    /// <summary>The lines from a talent or ability to the ones around it.</summary>
    public class Direction
    {
        public bool Down { get; set; }
        public bool Up { get; set; }
        public bool Right { get; set; }
        public bool Left { get; set; }
    }

    public class AddlCareerSkills
    {
        public int? SkillCount { get; set; }
        public bool? ChooseByType { get; set; }
        public string? TypeValue { get; set; }
    }
}
