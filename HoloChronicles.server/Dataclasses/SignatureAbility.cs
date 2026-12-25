using HoloChronicles.Server.Services;

namespace HoloChronicles.Server.Dataclasses
{
    public class SignatureAbility : DataItem
    {
        public List<string>? Careers { get; set; }
        /// <summary>The columns where a talent at the bottom of the specialization's tree must connect to this ability.</summary>
        public List<bool>? MatchingNodes { get; set; }
        public List<AbilityRow> AbilityRows { get; set; } = [];
    }

    public class SignatureAbilityNode : DataItem
    {
        /// <summary>The name of the signature ability, not its key.</summary>
        [FromXml("SigAbility")]
        public string? SignatureAbility { get; set; }
        public List<DieModifier>? DieModifiers { get; set; }
    }
}
