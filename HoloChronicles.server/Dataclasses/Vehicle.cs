using HoloChronicles.Server.Services;

namespace HoloChronicles.Server.Dataclasses
{
    public class Vehicle : Item
    {
        /// <summary>vtVehicle or vtStructure.</summary>
        public string VehicleType { get; set; } = "vtVehicle";
        public int? Silhouette { get; set; }
        public int? Speed { get; set; }
        public int? Handling { get; set; }
        public int? DefFore { get; set; }
        public int? DefAft { get; set; }
        public int? DefPort { get; set; }
        public int? DefStarboard { get; set; }
        public int? DefMelee { get; set; }
        public int? DefRanged { get; set; }
        public int? Armor { get; set; }
        public int? HullTrauma { get; set; }
        public int? SystemStrain { get; set; }
        public string? SensorRange { get; set; }
        public string? SensorRangeValue { get; set; }
        public string? Crew { get; set; }
        public int? Passengers { get; set; }
        public int? EncumbranceCapacity { get; set; }
        public string? Consumables { get; set; }
        public string? MaxAltitude { get; set; }
        public string? StarFighters { get; set; }
        public bool NaviComputer { get; set; }
        public decimal? HyperdrivePrimary { get; set; }
        public decimal? HyperdriveBackup { get; set; }
        public bool Starship { get; set; }
        public int? Massive { get; set; }
        public bool SinglePilot { get; set; }
        public bool RidingMount { get; set; }
        public bool Fortification { get; set; }
        public bool Stationary { get; set; }
        public List<VehicleWeapon>? VehicleWeapons { get; set; }
        public HardPoints? HardPoints { get; set; }
    }

    public class VehicleWeaponProperties
    {
        public string? Location { get; set; }
        public bool Turret { get; set; }
        public bool Retractable { get; set; }
        public FiringArcs? FiringArcs { get; set; }
        public List<ItemMod>? Qualities { get; set; }
    }

    public class VehicleWeapon : VehicleWeaponProperties
    {
        public string? Key { get; set; }
        public int Count { get; set; } = 1;
    }

    public class FiringArcs
    {
        public bool Fore { get; set; }
        public bool Aft { get; set; }
        public bool Port { get; set; }
        public bool Starboard { get; set; }
        public bool Dorsal { get; set; }
        public bool Ventral { get; set; }
    }

    /// <summary>HoloChronicles' own addition to some vehicles: how the hard points in the book are used.</summary>
    public class HardPoints
    {
        public int? Total { get; set; }
        public int? Available { get; set; }
        public string? Basis { get; set; }
        [FromXml("Installed", Repeated = true)]
        public List<InstalledAttachment>? Installed { get; set; }
    }

    public class InstalledAttachment
    {
        public string? Attachment { get; set; }
        public int? HP { get; set; }
        public bool Removable { get; set; }
        public bool BuiltIn { get; set; }
        public string? Basis { get; set; }
    }
}
