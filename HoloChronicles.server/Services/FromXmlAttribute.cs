namespace HoloChronicles.Server.Services
{
    /// <summary>For a property that is called something else in OggDude's XML, or a list without an element around it.</summary>
    [AttributeUsage(AttributeTargets.Property)]
    public class FromXmlAttribute(params string[] names) : Attribute
    {
        public string[] Names { get; } = names;

        /// <summary>True when every element with this name is an item of the list, instead of holding the items.</summary>
        public bool Repeated { get; set; }
    }
}
