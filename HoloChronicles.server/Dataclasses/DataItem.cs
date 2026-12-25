namespace HoloChronicles.Server.Dataclasses
{
    /// <summary>A name with a text, inside another item.</summary>
    public class NamedItem
    {
        public string? Key { get; set; }
        public string? Name { get; set; }
        public string Description { get; set; } = "";
    }

    /// <summary>
    /// What everything in OggDude's data has. In all of these classes, a field that is missing in the file keeps the
    /// value that OggDude's generator uses for it: null, false, or the value given here.
    /// </summary>
    public class DataItem : NamedItem
    {
        public List<string> Sources { get; set; } = [];
        public string? Custom { get; set; }
    }
}
