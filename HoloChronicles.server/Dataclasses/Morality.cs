namespace HoloChronicles.Server.Dataclasses
{
    public class Morality : DataItem
    {
        public string? Type { get; set; }
        /// <summary>The weakness that belongs to this strength.</summary>
        public string? WeakKey { get; set; }
        public List<MoralityPair>? Pairs { get; set; }
    }

    /// <summary>The weakness that a certain book pairs with this strength.</summary>
    public class MoralityPair
    {
        public string? Name { get; set; }
        public string? WeakKey { get; set; }
    }
}
