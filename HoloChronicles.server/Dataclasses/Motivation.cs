namespace HoloChronicles.Server.Dataclasses
{
    public class Motivation : DataItem
    {
        public List<string> SpecificMotivations { get; set; } = [];
    }

    public class SpecificMotivation : DataItem
    {
        /// <summary>The name of the motivation it belongs to, not its key.</summary>
        public string? Motivation { get; set; }
    }
}
