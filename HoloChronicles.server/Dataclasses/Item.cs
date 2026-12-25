namespace HoloChronicles.Server.Dataclasses
{
    /// <summary>What armor, weapons, gear and vehicles have in common.</summary>
    public abstract class Item : DataItem
    {
        public string? Type { get; set; }
        public List<string>? Categories { get; set; }
        public int? Price { get; set; }
        public int? Rarity { get; set; }
        public bool Restricted { get; set; }
        public int? Encumbrance { get; set; }
        /// <summary>Hard points for attachments.</summary>
        public int? HP { get; set; }
        public List<ItemMod>? BaseMods { get; set; }
        public List<WeaponModifier>? WeaponModifiers { get; set; }
        public List<string>? BuiltInAttachments { get; set; }
        public bool UniqueItem { get; set; }
        /// <summary>Multiplies the price of attachments. 1 when missing.</summary>
        public decimal? AttachCostMult { get; set; }
        public List<EraPrice>? EraPricing { get; set; }
    }

    /// <summary>Other prices in a certain era.</summary>
    public class EraPrice
    {
        public string? Name { get; set; }
        public int? Price { get; set; }
        public int? Rarity { get; set; }
        public bool Restricted { get; set; }
    }

    public class Armor : Item
    {
        public int? Defense { get; set; }
        public int? Soak { get; set; }
    }

    public class Gear : Item
    {
        public string? Short { get; set; }
        public string? AdvImportPath { get; set; }
    }

    public class Weapon : Item
    {
        public string? SkillKey { get; set; }
        public int? Damage { get; set; }
        /// <summary>Added to the character's Brawn, for melee weapons.</summary>
        public int? DamageAdd { get; set; }
        public int? Crit { get; set; }
        public string? Range { get; set; }
        private string? rangeValue;
        /// <summary>Two weapons only have the older Range.</summary>
        public string? RangeValue
        {
            get => rangeValue ?? (Range == null ? null : "wr" + Range);
            set => rangeValue = value;
        }
        public string? Hands { get; set; }
        public string? Scale { get; set; }
        public bool NoMelee { get; set; }
        public bool Ordnance { get; set; }
        public List<ItemMod> Qualities { get; set; } = [];
        /// <summary>The silhouettes of the vehicles that can carry this weapon.</summary>
        public int? SizeLow { get; set; }
        public int? SizeHigh { get; set; }
        public bool VehicleNoReplace { get; set; }
    }
}
