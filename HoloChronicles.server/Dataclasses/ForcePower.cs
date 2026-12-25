using HoloChronicles.Server.Services;

namespace HoloChronicles.Server.Dataclasses
{
    public class ForcePower : DataItem
    {
        public int MinForceRating { get; set; } = 1;
        public List<AbilityRow> AbilityRows { get; set; } = [];
    }

    /// <summary>A row in the tree of a Force power or signature ability. The lists have an entry for each of its columns.</summary>
    public class AbilityRow
    {
        public int? Index { get; set; }
        /// <summary>Keys of Force abilities or signature ability nodes.</summary>
        public List<string>? Abilities { get; set; }
        public List<Direction>? Directions { get; set; }
        /// <summary>The width of each ability in columns. 0 means that the column belongs to the ability on its left.</summary>
        [FromXml("AbilitySpan")]
        public List<int>? AbilitySpans { get; set; }
        public List<int>? Costs { get; set; }
    }

    public class ForceAbility : DataItem
    {
        /// <summary>The name of the Force power, not its key.</summary>
        public string? Power { get; set; }
        public List<DieModifier>? DieModifiers { get; set; }
        public List<WeaponModifier>? WeaponModifiers { get; set; }
    }
}
