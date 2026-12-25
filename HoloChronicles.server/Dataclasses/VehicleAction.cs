namespace HoloChronicles.Server.Dataclasses
{
    /// <summary>An action or maneuver of a vehicle's crew. For the speeds and silhouettes, -1 means no limit.</summary>
    public class VehicleAction : DataItem
    {
        public string? ActionTypeValue { get; set; }
        public List<string>? Skills { get; set; }
        public int? SpeedLow { get; set; }
        public int? SpeedHigh { get; set; }
        public int? SilhLow { get; set; }
        public int? SilhHigh { get; set; }
        public bool PilotOnly { get; set; }
        public bool VehicleOnly { get; set; }
        public bool RequiresSpeed { get; set; }
        public bool Active { get; set; }
    }

    /// <summary>A place in a vehicle's crew, with the actions it can take.</summary>
    public class VehiclePosition : DataItem
    {
        public List<string>? Actions { get; set; }
        public bool ForWeapon { get; set; }
        public bool ForMount { get; set; }
    }
}
