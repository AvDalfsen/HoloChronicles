using Microsoft.AspNetCore.Mvc;
using HoloChronicles.Server.Dataclasses;
using HoloChronicles.Server.Services.XMLParsers;

namespace HoloChronicles.Server.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class SpeciesController : ControllerBase
    {
        private readonly ILogger<SpeciesController> _logger;

        public SpeciesController(ILogger<SpeciesController> logger)
        {
            _logger = logger;
        }

        [HttpGet(Name = "GetSpecies")]
        public IEnumerable<Species> Get()
        {
            string basePath = AppContext.BaseDirectory;
            string relativePath = Path.Combine("Assets", "BaseData", "Species");
            string fullPath = Path.Combine(basePath, relativePath);

            _logger.LogInformation($"Attempting to parse Species from folder: {fullPath}");

            return SpeciesParser.ParseSpeciesFromFiles(fullPath);
        }

        /// <summary>The species picture from OggDude's data (SpeciesImages/KEY.png), or 404 when it has none.</summary>
        [HttpGet("{key}/image", Name = "GetSpeciesImage")]
        public IActionResult GetImage(string key)
        {
            // Keys are OggDude identifiers; refusing anything else keeps the path inside the images folder.
            if (!System.Text.RegularExpressions.Regex.IsMatch(key, "^[A-Za-z0-9_-]+$")) return NotFound();
            string path = Path.Combine(AppContext.BaseDirectory, "Assets", "BaseData", "SpeciesImages", key + ".png");
            if (!System.IO.File.Exists(path)) return NotFound();
            return PhysicalFile(path, "image/png");
        }
    }
}