namespace HoloChronicles.Server.Dataclasses
{
    public class Talent : DataItem
    {
        public bool Ranked { get; set; }
        public string? ActivationValue { get; set; }
        public Attributes? Attributes { get; set; }
        public bool ForceTalent { get; set; }
        public ChooseCareerSkills? ChooseCareerSkills { get; set; }
        public List<DieModifier>? DieModifiers { get; set; }
        public SkillChoice? SkillChoice { get; set; }
        public List<CharacteristicChoice>? CharacteristicChoices { get; set; }
        public RosterMods? RosterMods { get; set; }
        public Damage? Damage { get; set; }
        public int? ModPercentDiscount { get; set; }
        public bool JuryRigged { get; set; }
        public List<ItemChange>? ItemChanges { get; set; }
        public int? AddlHP { get; set; }
        public List<SkillChar>? SkillChars { get; set; }
        public int? HPPerItem { get; set; }
        public int? Conflict { get; set; }
        public Rigger? Rigger { get; set; }
        public int? AddlCyber { get; set; }
        public int? LessStrain { get; set; }
        public bool SetForceRating { get; set; }
        public SelectedItem? SelectedItem { get; set; }
    }

    public class ChooseCareerSkills
    {
        public int? SkillCount { get; set; }
        public List<string>? NewSkills { get; set; }
        public bool? ChooseByType { get; set; }
        public string? TypeValue { get; set; }
        public string? Type { get; set; }
    }

    /// <summary>Skills to choose: a number of them, from a type or from a list.</summary>
    public class SkillChoice
    {
        public string? TypeValue { get; set; }
        public int? SkillCount { get; set; }
        public bool? AddDamagePerSkillRank { get; set; }
        public bool? AddSkillsPerRank { get; set; }
        public List<string>? SkillList { get; set; }
    }

    public class CharacteristicChoice
    {
        public string? Bonus { get; set; }
    }

    public class RosterMods
    {
        public bool? PilotOnly { get; set; }
        public int? DefAll { get; set; }
    }

    public class Damage
    {
        public int? Bonus { get; set; }
        public List<string>? Skills { get; set; }
    }

    public class ItemChange
    {
        public string? ItemType { get; set; }
        public List<ItemMod> QualityChanges { get; set; } = [];
        public int? DamageChange { get; set; }
        public List<string>? SkillKeys { get; set; }
        public int? EncumChange { get; set; }
        public bool? AddNewQualities { get; set; }
        public bool? UnarmedOnly { get; set; }
        public int? CritChange { get; set; }
        public bool? UpdateQualities { get; set; }
    }

    public class SkillChar
    {
        public string? SkillKey { get; set; }
        public string? CharKey { get; set; }
    }

    public class Rigger
    {
        public List<ItemMod>? BaseMods { get; set; }
        public int? SilhouetteAdd { get; set; }
        public bool? ChooseWeapon { get; set; }
        public List<ItemMod>? WeaponMods { get; set; }
        public bool? ChooseVehicle { get; set; }
        public int? SilhouetteBase { get; set; }
    }

    /// <summary>One item of the character, chosen with the talent, that the talent improves.</summary>
    public class SelectedItem
    {
        public string? SelectedItemID { get; set; }
        /// <summary>Improves the item that was chosen with another talent, instead of a new one.</summary>
        public string? ItemFromSelectedID { get; set; }
        public string? ItemType { get; set; }
        public List<string>? SkillKeys { get; set; }
        public List<string>? ExcludeCategories { get; set; }
        public ChangeModdable? ChangeModdable { get; set; }
        public ChangeWeapon? ChangeWeapon { get; set; }
    }

    public class ChangeModdable
    {
        public List<ItemMod>? AddBaseMods { get; set; }
    }

    public class ChangeWeapon
    {
        public int? AddDamage { get; set; }
        public int? SubCrit { get; set; }
        public List<ItemMod>? AddQualities { get; set; }
    }
}
