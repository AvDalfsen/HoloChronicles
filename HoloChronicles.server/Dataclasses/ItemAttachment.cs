using HoloChronicles.Server.Services;

namespace HoloChronicles.Server.Dataclasses
{
    /// <summary>An attachment for an item, with the items it fits on and the modifications it can get.</summary>
    public class ItemAttachment : DataItem
    {
        public string? Type { get; set; }
        public List<string>? ItemLimit { get; set; }
        public List<string>? SkillLimit { get; set; }
        public List<string>? TypeLimit { get; set; }
        public List<string>? CategoryLimit { get; set; }
        public int? Price { get; set; }
        public int? Rarity { get; set; }
        public bool Restricted { get; set; }
        public int? HP { get; set; }
        public int? Encumbrance { get; set; }
        public List<ItemMod>? BaseMods { get; set; }
        public List<ItemMod>? AddedMods { get; set; }
        public List<WeaponModifier>? WeaponModifiers { get; set; }
        public bool UseModPrice { get; set; }
        public int? ModPrice { get; set; }
        public bool PriceSizeMult { get; set; }
        public bool PricePassMult { get; set; }
        public string? PriceWeponCatMult { get; set; }
        public bool IsCrystal { get; set; }
        public bool JuryRigged { get; set; }
        public bool Hidden { get; set; }
        public bool MustBeStarship { get; set; }
        public bool MustHaveHyperdrive { get; set; }
        public int? MinEncumCap { get; set; }
        public int? MinSize { get; set; }
        public int? MaxSize { get; set; }
        public int? MinEnc { get; set; }
        public int? MaxEnc { get; set; }
        public int? MinSoak { get; set; }
        public int? MaxSoak { get; set; }
        public bool ForceMinSoak { get; set; }
        public bool ForceMaxSoak { get; set; }
        public int? MinDefense { get; set; }
        public int? MaxDefense { get; set; }
        public bool ForceMinDefense { get; set; }
        public bool ForceMaxDefense { get; set; }
        [FromXml("ExcludedMods", "ExcludeMods")]
        public List<string>? ExcludedMods { get; set; }
        public List<EraPrice>? EraPricing { get; set; }
    }
}
