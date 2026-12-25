using System.Collections;
using System.Collections.Concurrent;
using System.Globalization;
using System.Reflection;
using System.Text.RegularExpressions;
using System.Xml.Linq;

namespace HoloChronicles.Server.Services
{
    /// <summary>
    /// Reads every kind of game data. A class in Dataclasses says what to read: each property gets the value of the XML
    /// element with the same name. To read another field, add a property for it.
    ///   string, int?, decimal?, bool: the text of the element
    ///   a class:                      an element with elements of its own
    ///   a list:                       the elements inside the element, whatever they are called
    /// Any field can be missing or empty. The property then keeps the value it has in the class. .NET's own XmlSerializer
    /// isn't used because it fails on an empty number, such as &lt;Price /&gt;.
    /// </summary>
    public static class XmlParser
    {
        private record Field(PropertyInfo Property, string[] Names, bool Repeated);

        private static readonly ConcurrentDictionary<Type, Field[]> FieldsOfTypes = new();

        public static T Parse<T>(XElement element) where T : new() => (T)ParseObject(typeof(T), element);

        private static object ParseObject(Type type, XElement element)
        {
            var item = Activator.CreateInstance(type)!;
            // The files write a few names in two ways, such as isCareer and IsCareer.
            var children = element.Elements().ToLookup(child => child.Name.LocalName, StringComparer.OrdinalIgnoreCase);

            foreach (var field in FieldsOfTypes.GetOrAdd(type, GetFields))
            {
                object? value = field.Property.Name switch
                {
                    "Description" => ParseDescription(element.Element("Description")?.Value),
                    "Sources" => ParseSources(element),
                    _ => ParseField(field, element, field.Names.SelectMany(name => children[name]).ToList())
                };
                if (value != null) field.Property.SetValue(item, value);
            }
            return item;
        }

        private static Field[] GetFields(Type type) => type.GetProperties()
            .Where(property => property.CanWrite)
            .Select(property =>
            {
                var fromXml = property.GetCustomAttribute<FromXmlAttribute>();
                return new Field(property, fromXml?.Names ?? [property.Name], fromXml?.Repeated ?? false);
            })
            .ToArray();

        private static object? ParseField(Field field, XElement parent, List<XElement> elements)
        {
            var type = field.Property.PropertyType;
            if (type.IsGenericType && type.GetGenericTypeDefinition() == typeof(List<>))
                return elements.Count == 0 ? null : ParseList(type, field.Repeated ? elements : elements.Elements());

            if (elements.Count > 0) return ParseValue(type, elements[0]);

            // Some values are attributes, such as <HardPoints total="4">.
            var attribute = parent.Attributes().FirstOrDefault(a => field.Names.Contains(a.Name.LocalName, StringComparer.OrdinalIgnoreCase));
            return attribute == null ? null : ParseText(type, attribute.Value);
        }

        private static IList ParseList(Type listType, IEnumerable<XElement> elements)
        {
            var list = (IList)Activator.CreateInstance(listType)!;
            var itemType = listType.GetGenericArguments()[0];
            foreach (var element in elements)
            {
                var item = IsText(itemType) ? ParseText(itemType, element.Value) : ParseObject(itemType, element);
                if (item != null) list.Add(item);
            }
            return list;
        }

        private static object? ParseValue(Type type, XElement element)
        {
            if (IsText(type)) return ParseText(type, element.Value);
            return element.HasElements || element.HasAttributes ? ParseObject(type, element) : null;
        }

        private static bool IsText(Type type) => type == typeof(string) || type.IsValueType;

        private static object? ParseText(Type type, string text)
        {
            if (string.IsNullOrWhiteSpace(text)) return null;
            if (type == typeof(string)) return text;

            var culture = CultureInfo.InvariantCulture;
            type = Nullable.GetUnderlyingType(type) ?? type;
            if (type == typeof(int)) return int.TryParse(text, culture, out int number) ? number : null;
            if (type == typeof(decimal)) return decimal.TryParse(text, culture, out decimal fraction) ? fraction : null;
            if (type == typeof(bool)) return text.Trim() switch
            {
                "1" => true,
                "0" => false,
                _ => bool.TryParse(text, out bool yes) ? yes : null
            };
            throw new NotSupportedException($"XmlParser can't read a {type.Name}.");
        }

        /// <summary>The text without the heading at the top, which repeats the item's name. Headings further down stay.</summary>
        private static string ParseDescription(string? text)
        {
            if (string.IsNullOrWhiteSpace(text)) return "";
            text = Regex.Replace(text, @"^\s*\[H\d+\].*?\[h\d+\]", "");
            return Regex.Replace(text, @"\s+", " ").Trim();
        }

        /// <summary>The books an item is from, such as "Edge of the Empire Core Rulebook - p. 60".</summary>
        private static List<string> ParseSources(XElement element) => element.Elements("Source")
            .Concat(element.Elements("Sources").Elements("Source"))
            .Where(source => !string.IsNullOrWhiteSpace(source.Value))
            .Select(source =>
            {
                var page = source.Attribute("Page")?.Value;
                return string.IsNullOrEmpty(page) ? source.Value.Trim() : $"{source.Value.Trim()} - p. {page}";
            })
            .ToList();
    }
}
