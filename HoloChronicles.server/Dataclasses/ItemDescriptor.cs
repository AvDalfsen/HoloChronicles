namespace HoloChronicles.Server.Dataclasses
{
    /// <summary>What the key of an ItemMod means: a quality such as Pierce, or a modification such as extra damage.</summary>
    public class ItemDescriptor : DataItem
    {
        public string? Type { get; set; }
        public string? ModDesc { get; set; }
        public string? QualDesc { get; set; }
        public bool IsQuality { get; set; }
        public bool IsActiveQuality { get; set; }
        public bool IsBoolean { get; set; }
        public bool IsBase { get; set; }
        public bool ForCrafting { get; set; }
        public bool ChooseDefZone { get; set; }
        public bool ChooseVehicleWeapon { get; set; }
        public bool ChooseExistingVehicleWeapon { get; set; }
        public bool ChooseActiveQuality { get; set; }
        public bool ChooseItemsForStorage { get; set; }
        public ItemsForStorage? ItemsForStorage { get; set; }
        public List<WeaponUpgrade>? WeaponUpgrades { get; set; }
    }

    public class ItemsForStorage
    {
        public int? EncLimit { get; set; }
        public int? AddlEnc { get; set; }
        public List<string>? TypeLimit { get; set; }
        public List<string>? SkillLimit { get; set; }
    }

    public class WeaponUpgrade
    {
        public string? WeapKey { get; set; }
        public string? AttachKey { get; set; }
        public int? ReplacementIndex { get; set; }
        public VehicleWeaponProperties? Properties { get; set; }
    }
}
