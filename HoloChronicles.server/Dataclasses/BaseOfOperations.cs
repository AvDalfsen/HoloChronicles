namespace HoloChronicles.Server.Dataclasses
{
    public class BaseOfOperations : DataItem
    {
        public BaseCost? Cost { get; set; }
        public List<string>? Foci { get; set; }
        public List<string>? AvailableUpgrades { get; set; }
        public List<string>? BuiltInUpgrades { get; set; }
        /// <summary>No limit when missing.</summary>
        public int? MaxUpgrades { get; set; }
        public bool NPCPerMember { get; set; } = true;
        public List<Adversary>? NPCs { get; set; }
    }

    public class BaseCost
    {
        public int? Credits { get; set; }
        public int? Obligation { get; set; }
    }

    public class BaseUpgrade : DataItem
    {
        public BaseCost? Cost { get; set; }
        public int? MonthlyProfit { get; set; }
        public bool ProfitPerPC { get; set; }
        /// <summary>How many times it can be bought.</summary>
        public int? PurchaseCount { get; set; }
        public int? RarityDecrease { get; set; }
        public bool CivilianRefit { get; set; }
        public List<string>? CareerSkillKeys { get; set; }
        public List<BaseUpgradeOption>? Options { get; set; }
    }

    public class BaseUpgradeOption : NamedItem
    {
        public List<string> Sources { get; set; } = [];
        public int? PurchaseCount { get; set; }
        public List<Adversary>? NPCs { get; set; }
    }

    public class BaseFocus : DataItem
    {
        public List<string>? CareerSkillKeys { get; set; }
    }
}
