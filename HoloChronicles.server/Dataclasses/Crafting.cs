using HoloChronicles.Server.Services;

namespace HoloChronicles.Server.Dataclasses
{
    /// <summary>Something that a character can make. It has one of the profiles, an attachment or a droid as its result.</summary>
    public class CraftTemplate : DataItem
    {
        public string? TempType { get; set; }
        public List<string>? CheckSkills { get; set; }
        [FromXml("CheckDifficulty")]
        public List<int>? CheckDifficulties { get; set; }
        public int? TimeHours { get; set; }
        public bool TimePerSilhouette { get; set; }
        public int? MaterialCost { get; set; }
        public int? MaterialRarity { get; set; }
        public bool MaterialRestricted { get; set; }
        public string? AdditionalResources { get; set; }
        public Armor? ArmorProfile { get; set; }
        public CraftGear? GearProfile { get; set; }
        public Weapon? WeaponProfile { get; set; }
        public Vehicle? VehicleProfile { get; set; }
        public string? AttachmentKey { get; set; }
        public Adversary? Droid { get; set; }
        public DroidDirective? DroidDirect { get; set; }
        public bool IsCustomVehicle { get; set; }
        public int? SilhouetteLow { get; set; }
        public int? SilhouetteHigh { get; set; }
        /// <summary>For tools: the skills that the tool is for, and what it does for them.</summary>
        public SkillChoice? TemplateSkill { get; set; }
        public int? TemplateSkillRank { get; set; }
        public int? TemplateSkillRemSetback { get; set; }
        public int? TemplateSkillSuccess { get; set; }
        public bool TemplateSkillRightTool { get; set; }
    }

    public class CraftGear : Gear
    {
        /// <summary>Two templates have a modification outside the BaseMods.</summary>
        [FromXml("Mod", Repeated = true)]
        public List<ItemMod>? Mods { get; set; }
    }

    /// <summary>What a crafted droid is programmed for.</summary>
    public class DroidDirective
    {
        public SkillChoice? SkillChoices { get; set; }
        public int? SkillChoiceRanks { get; set; }
        public List<RankedSkill>? Skills { get; set; }
        public List<RankedTalent>? Talents { get; set; }
        public bool MakeNemesis { get; set; }
    }

    public class CraftDroidTrait : DataItem
    {
        public bool IsNegative { get; set; }
    }

    /// <summary>
    /// A way to spend the symbols of a crafting check. Costs above 0 are paid with Triumph, Advantage or light side points,
    /// costs below 0 with Despair, Threat or dark side points.
    /// </summary>
    public class CraftImprovement : DataItem
    {
        public string? TempType { get; set; }
        public int? CostTriDes { get; set; }
        public int? CostAdvThr { get; set; }
        public int? CostLightDark { get; set; }
        /// <summary>How many times it can be chosen.</summary>
        public int? SelectCount { get; set; }
        public bool SelectCountSil { get; set; }
        public int? DisplayCountMult { get; set; }
        public List<ItemMod>? Mods { get; set; }
        public List<NamedItem>? Abilities { get; set; }
        public List<string>? AddedCategories { get; set; }
        public List<string>? RemovedCategories { get; set; }
        public bool AffectsCost { get; set; } = true;
        public int? MaterialCostDiscount { get; set; }
        public int? PriceChangePercent { get; set; }
        public int? TimeDiscount { get; set; }
        public int? DuplicateItem { get; set; }
        public bool Schematic { get; set; }
        public bool IntegralAttachment { get; set; }
        public bool IntegratedImprovement { get; set; }
        public SkillChoice? AddSkill { get; set; }
        public SkillChoice? Craftsmanship { get; set; }
        public SkillChoice? Restrictive { get; set; }
        public SkillChoice? SpecialEmb { get; set; }
        public SkillChoice? Tool { get; set; }
        public bool AddToSkill { get; set; }
        public bool AddToTalent { get; set; }
        public bool AddVehicleWeapon { get; set; }
        public bool AddWeaponModifier { get; set; }
        public int? ArmorChange { get; set; }
        public bool CargoPods { get; set; }
        public bool CargoPodsDouble { get; set; }
        public bool ChooseEnvironment { get; set; }
        public bool ChoosePilot { get; set; }
        public bool Compact { get; set; }
        public bool Counterweight { get; set; }
        public int? CritChange { get; set; }
        public bool Crossguard { get; set; }
        public int? DamChange { get; set; }
        public int? DamAddChange { get; set; }
        public bool DelicateBalance { get; set; }
        public int? EncumbranceChange { get; set; }
        public bool EnhancedDeflector { get; set; }
        public int? HandlingChange { get; set; }
        public int? HandlingMax { get; set; }
        public int? HPChange { get; set; }
        public int? HullTraumaChange { get; set; }
        public int? InbuiltCybernetic { get; set; }
        public bool InbuiltItem { get; set; }
        public bool InbuiltWeapon { get; set; }
        public int? IncreaseCharacteristic { get; set; }
        public bool LimitedAmmoBad { get; set; }
        public bool LimitedAmmoGood { get; set; }
        public int? MassiveChange { get; set; }
        public int? MDefChange { get; set; }
        public bool NegativeQuirk { get; set; }
        public bool NoMinion { get; set; }
        public int? PassengerChange { get; set; }
        public bool PoorFocusing { get; set; }
        public bool PositiveQuirk { get; set; }
        public bool RandomNegativeQuirk { get; set; }
        public bool RandomPositiveQuirk { get; set; }
        public int? RangeChange { get; set; }
        public int? RDefChange { get; set; }
        public bool Safety { get; set; }
        public int? SilhouetteChange { get; set; }
        public int? SoakChange { get; set; }
        public int? SpeedChange { get; set; }
        public int? SystemStrainChange { get; set; }
        public bool TwoHands { get; set; }
        public bool Unobtrusive { get; set; }
        public int? WoundChange { get; set; }
    }
}
