using System.Xml.Linq;

namespace HoloChronicles.Server.Services
{
    /// <param name="Complete">False when a file couldn't be read, so its items are missing.</param>
    public record Dataset<T>(List<T> Items, bool Complete);

    public static class DatasetLoader
    {
        /// <summary>
        /// The items of one kind, from a file that holds them all (Weapons.xml) or a folder with a file for each (Careers).
        /// A file in a folder that can't be read is logged and skipped. When nothing can be read at all, this throws an
        /// error, so the server answers with status 500 instead of an empty list.
        /// </summary>
        public static Dataset<T> Load<T>(string path, string elementName, ILogger logger) where T : new()
        {
            var items = new List<T>();
            if (!Directory.Exists(path))
            {
                items.AddRange(XDocument.Load(path).Root!.Elements(elementName).Select(XmlParser.Parse<T>));
                if (items.Count == 0) throw new InvalidDataException($"{path} has no <{elementName}> elements.");
                return new Dataset<T>(items, true);
            }

            bool complete = true;
            // Sorted, because not every operating system lists the files in the same order.
            foreach (var file in Directory.GetFiles(path, "*.xml").Order(StringComparer.OrdinalIgnoreCase))
            {
                try
                {
                    var root = XDocument.Load(file).Root!;
                    if (root.Name != elementName) throw new InvalidDataException($"The file holds a <{root.Name}> instead of a <{elementName}>.");
                    items.Add(XmlParser.Parse<T>(root));
                }
                catch (Exception ex)
                {
                    logger.LogError(ex, "Skipped {File}, because it can't be read.", file);
                    complete = false;
                }
            }
            if (items.Count == 0) throw new InvalidDataException($"{path} has no file with a <{elementName}> that can be read.");
            return new Dataset<T>(items, complete);
        }
    }
}
