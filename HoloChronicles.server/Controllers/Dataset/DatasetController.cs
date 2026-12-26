using System.Text.RegularExpressions;
using HoloChronicles.Server.Dataclasses;
using HoloChronicles.Server.Services;
using Microsoft.AspNetCore.Mvc;

namespace HoloChronicles.Server.Controllers
{
    /// <summary>
    /// The game data from OggDude's files, one address for each kind. Assets/CustomData goes first, a folder that Git
    /// ignores, so it's only there for who has a dataset of their own. What it doesn't have comes from the stock data in
    /// Assets/BaseData. The addresses of pictures answer 404 when an item has none. The general pictures have the key
    /// Default, and for vehicles also DefaultFreighter, DefaultShuttle and so on.
    /// </summary>
    [ApiController]
    [Route("api")]
    public class DatasetController(ILogger<DatasetController> logger) : ControllerBase
    {
        private static readonly string BaseData = Path.Combine(AppContext.BaseDirectory, "Assets", "BaseData");
        private static readonly string CustomData = Path.Combine(AppContext.BaseDirectory, "Assets", "CustomData");

        // The character
        [HttpGet("careers")] public List<Career> GetCareers() => Load<Career>("Careers", "Career");
        [HttpGet("characteristics")] public List<Characteristic> GetCharacteristics() => Load<Characteristic>("Characteristics.xml", "Characteristic");
        [HttpGet("skills")] public List<Skill> GetSkills() => Load<Skill>("Skills.xml", "Skill");
        [HttpGet("specializations")] public List<Specialization> GetSpecializations() => Load<Specialization>("Specializations", "Specialization");
        [HttpGet("species")] public List<Species> GetSpecies() => Load<Species>("Species", "Species");
        [HttpGet("species/{key}/image")] public IActionResult GetSpeciesImage(string key) => Picture("SpeciesImages", key);
        [HttpGet("talents")] public List<Talent> GetTalents() => Load<Talent>("Talents.xml", "Talent");

        // Background
        [HttpGet("attitudes")] public List<DataItem> GetAttitudes() => Load<DataItem>("Attitudes.xml", "Attitude");
        [HttpGet("classes")] public List<DataItem> GetClasses() => Load<DataItem>("Classes.xml", "Class");
        [HttpGet("duty")] public List<DataItem> GetDuties() => Load<DataItem>("Duty.xml", "Duty");
        [HttpGet("hook")] public List<DataItem> GetHooks() => Load<DataItem>("Hooks.xml", "Hook");
        [HttpGet("moralities")] public List<Morality> GetMoralities() => Load<Morality>("Moralities.xml", "Morality");
        [HttpGet("motivation")] public List<Motivation> GetMotivations() => Load<Motivation>("Motivations.xml", "Motivation");
        [HttpGet("obligation")] public List<DataItem> GetObligations() => Load<DataItem>("Obligations.xml", "Obligation");
        [HttpGet("rewards")] public List<Reward> GetRewards() => Load<Reward>("Rewards.xml", "Reward");
        [HttpGet("specificmotivation")] public List<SpecificMotivation> GetSpecificMotivations() => Load<SpecificMotivation>("SpecificMotivations.xml", "SpecificMotivation");

        // Equipment and vehicles
        [HttpGet("armor")] public List<Armor> GetArmor() => Load<Armor>("Armor.xml", "Armor");
        [HttpGet("armor/{key}/image")] public IActionResult GetArmorImage(string key) => Picture("EquipmentImages", key, "Armor");
        [HttpGet("gear")] public List<Gear> GetGear() => Load<Gear>("Gear.xml", "Gear");
        [HttpGet("gear/{key}/image")] public IActionResult GetGearImage(string key) => Picture("EquipmentImages", key, "Gear");
        [HttpGet("itemattachments")] public List<ItemAttachment> GetItemAttachments() => Load<ItemAttachment>("ItemAttachments.xml", "ItemAttachment");
        [HttpGet("itemdescriptors")] public List<ItemDescriptor> GetItemDescriptors() => Load<ItemDescriptor>("ItemDescriptors.xml", "ItemDescriptor");
        [HttpGet("vehicles")] public List<Vehicle> GetVehicles() => Load<Vehicle>("Vehicles", "Vehicle");
        [HttpGet("vehicles/{key}/image")] public IActionResult GetVehicleImage(string key) => Picture("VehicleImages", key);
        [HttpGet("vehicles/{key}/silhouette")] public IActionResult GetVehicleSilhouette(string key) => Picture("VehicleSilhouettes", key);
        [HttpGet("vehicleactions")] public List<VehicleAction> GetVehicleActions() => Load<VehicleAction>("VehActions.xml", "VehAction");
        [HttpGet("vehiclepositions")] public List<VehiclePosition> GetVehiclePositions() => Load<VehiclePosition>("VehPositions.xml", "VehPosition");
        [HttpGet("weapons")] public List<Weapon> GetWeapons() => Load<Weapon>("Weapons.xml", "Weapon");
        [HttpGet("weapons/{key}/image")] public IActionResult GetWeaponImage(string key) => Picture("EquipmentImages", key, "Weapon");

        // Force powers and signature abilities
        [HttpGet("forcepowers")] public List<ForcePower> GetForcePowers() => Load<ForcePower>("Force Powers", "ForcePower");
        [HttpGet("forceabilities")] public List<ForceAbility> GetForceAbilities() => Load<ForceAbility>("Force Abilities.xml", "ForceAbility");
        [HttpGet("signatureabilities")] public List<SignatureAbility> GetSignatureAbilities() => Load<SignatureAbility>("SigAbilities", "SigAbility");
        [HttpGet("signatureabilitynodes")] public List<SignatureAbilityNode> GetSignatureAbilityNodes() => Load<SignatureAbilityNode>("SigAbilityNodes.xml", "SigAbilityNode");

        // Crafting
        [HttpGet("crafttemplates")] public List<CraftTemplate> GetCraftTemplates() => Load<CraftTemplate>("CraftTemplates.xml", "CraftTemplate");
        [HttpGet("craftimprovements")] public List<CraftImprovement> GetCraftImprovements() => Load<CraftImprovement>("CraftImprovements.xml", "CraftImprovement");
        [HttpGet("craftdroidtraits")] public List<CraftDroidTrait> GetCraftDroidTraits() => Load<CraftDroidTrait>("CraftDroidTraits.xml", "CraftDroidTrait");

        // Bases of operations
        [HttpGet("bases")] public List<BaseOfOperations> GetBases() => Load<BaseOfOperations>("BaseOfOperations.xml", "BaseOfOperation");
        [HttpGet("baseupgrades")] public List<BaseUpgrade> GetBaseUpgrades() => Load<BaseUpgrade>("BaseUpgrades.xml", "BaseUpgrade");
        [HttpGet("basefoci")] public List<BaseFocus> GetBaseFoci() => Load<BaseFocus>("BaseFoci.xml", "BaseFocus");
        [HttpGet("basefoci/{key}/image")] public IActionResult GetBaseFocusImage(string key) => Picture("BaseImages", key);

        // Inquisitors
        [HttpGet("inquisitorabilities")] public List<InquisitorAbility> GetInquisitorAbilities() => Load<InquisitorAbility>("InquisitorAbilities.xml", "InquisitorAbility");
        [HttpGet("inquisitorequipment")] public List<InquisitorEquipment> GetInquisitorEquipment() => Load<InquisitorEquipment>("InquisitorEquipment.xml", "InquisitorEquipmentItem");
        [HttpGet("inquisitorpackages")] public List<InquisitorPackage> GetInquisitorPackages() => Load<InquisitorPackage>("InquisitorPackages.xml", "InquisitorPackage");
        [HttpGet("inquisitortalents")] public List<InquisitorTalent> GetInquisitorTalents() => Load<InquisitorTalent>("InquisitorTalents.xml", "InquisitorTalent");

        [HttpGet("coresources")] public List<DataItem> GetCoreSources() => Load<DataItem>("CoreSources.xml", "CoreSource");

        private List<T> Load<T>(string fileOrFolder, string elementName) where T : new()
        {
            var dataset = DatasetLoader.Load<T>(Find(fileOrFolder), elementName, logger);
            // Tells the client not to keep this list, so that it asks again once the file is repaired.
            if (!dataset.Complete) Response.Headers["X-Dataset-Incomplete"] = "true";
            return dataset.Items;
        }

        /// <summary>A file, or a folder with files, of the custom data. Or else that of the stock data, which may not exist either.</summary>
        private static string Find(string fileOrFolder)
        {
            string custom = Path.Combine(CustomData, fileOrFolder);
            bool exists = System.IO.File.Exists(custom) || (Directory.Exists(custom) && Directory.EnumerateFiles(custom, "*.xml").Any());
            return exists ? custom : Path.Combine(BaseData, fileOrFolder);
        }

        private IActionResult Picture(string folder, string key, string prefix = "")
        {
            // Equipment shares one folder, with names such as ArmorAC.png, but it has one Default.png.
            // The key of the T-7 disruptor ends with a space, which its picture's name doesn't.
            string name = key == "Default" ? key : prefix + key.Trim();
            // Refusing anything that doesn't look like a key keeps the path inside the folder.
            if (!Regex.IsMatch(name, "^[A-Za-z0-9 _-]+$")) return NotFound();
            string path = Find(Path.Combine(folder, name + ".png"));
            return System.IO.File.Exists(path) ? PhysicalFile(path, "image/png") : NotFound();
        }
    }
}
