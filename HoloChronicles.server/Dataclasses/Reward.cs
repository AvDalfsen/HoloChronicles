namespace HoloChronicles.Server.Dataclasses
{
    public class Reward : DataItem
    {
        public string? RewardTitle { get; set; }
        public List<OptionChoice> OptionChoices { get; set; } = [];
    }
}
