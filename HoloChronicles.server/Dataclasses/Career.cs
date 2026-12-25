namespace HoloChronicles.Server.Dataclasses
{
    public class Career : DataItem
    {
        public List<string> CareerSkills { get; set; } = [];
        public List<string> Specializations { get; set; } = [];
        public int? ForceRating { get; set; }
        public int? FreeRanks { get; set; }
        public Attributes? Attributes { get; set; }
    }
}
