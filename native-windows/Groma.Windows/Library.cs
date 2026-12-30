using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;

namespace Groma;

/// <summary>Una canción, como Groma la recuerda.</summary>
public sealed class Track
{
    public string Path { get; set; } = "";
    public string FileName { get; set; } = "";
    public string Dir { get; set; } = "";
    public string Title { get; set; } = "";
    public string Artist { get; set; } = "Artista desconocido";
    public string? AlbumArtist { get; set; }
    public string Album { get; set; } = "";
    public string? Genre { get; set; }
    public uint Year { get; set; }
    public uint TrackNo { get; set; }
    public uint DiscNo { get; set; }
    public double Duration { get; set; }
    public uint Bpm { get; set; }
    public string? Lyrics { get; set; }
    public string? Cover { get; set; }
}

/// <summary>
/// Lee las carpetas elegidas y guarda lo leído en %LOCALAPPDATA%\Groma\library.json.
/// Al abrir otra vez solo vuelve a leer los archivos nuevos o que cambiaron.
/// </summary>
public static class Library
{
    private static readonly string[] AudioExt = { ".mp3", ".flac", ".m4a", ".mp4", ".aac", ".ogg", ".oga", ".opus", ".wav", ".aiff", ".aif", ".wma" };
    private static readonly string[] CoverNames = { "cover", "folder", "front", "album", "albumart" };

    public static string DataDir { get; } = System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Groma");
    private static string CacheFile => System.IO.Path.Combine(DataDir, "library.json");
    private static string SourcesFile => System.IO.Path.Combine(DataDir, "sources.json");
    private static string CoversDir => System.IO.Path.Combine(DataDir, "covers");

    private sealed class Entry
    {
        public long Size { get; set; }
        public long MTime { get; set; }
        public Track Track { get; set; } = new();
    }

    private sealed class Cache
    {
        public int Version { get; set; } = 1;
        public List<string> Roots { get; set; } = new();
        public Dictionary<string, Entry> Files { get; set; } = new();
    }

    private static readonly JsonSerializerOptions Json = new() { WriteIndented = false };

    public static List<string> LoadSources()
    {
        try { return JsonSerializer.Deserialize<List<string>>(File.ReadAllText(SourcesFile)) ?? new(); }
        catch { return new(); }
    }

    public static void SaveSources(List<string> sources)
    {
        Directory.CreateDirectory(DataDir);
        File.WriteAllText(SourcesFile, JsonSerializer.Serialize(sources, Json));
    }

    private static Cache ReadCache()
    {
        try
        {
            var c = JsonSerializer.Deserialize<Cache>(File.ReadAllText(CacheFile));
            if (c != null && c.Version == 1) return c;
        }
        catch { }
        return new Cache();
    }

    /// <summary>La biblioteca tal como quedó la última vez, sin tocar las carpetas.</summary>
    public static Task<List<Track>> LoadAsync() => Task.Run(() =>
    {
        var c = ReadCache();
        return c.Files.Values.Select(e => e.Track).Where(t => c.Roots.Any(r => t.Path.StartsWith(r, StringComparison.OrdinalIgnoreCase))).OrderBy(t => t.Path).ToList();
    });

    /// <summary>Revisa las carpetas: lee lo nuevo o cambiado y olvida lo que ya no está.</summary>
    public static Task<(List<Track> Tracks, int ReadNow)> ScanAsync(IReadOnlyList<string> roots, IProgress<(int Done, int Total)>? progress) => Task.Run(() =>
    {
        Directory.CreateDirectory(CoversDir);
        var cache = ReadCache();
        var found = new List<(string Path, long Size, long MTime)>();
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var root in roots)
        {
            if (!Directory.Exists(root)) continue;
            IEnumerable<string> files;
            try { files = Directory.EnumerateFiles(root, "*", new EnumerationOptions { RecurseSubdirectories = true, IgnoreInaccessible = true }); }
            catch { continue; }
            foreach (var f in files)
            {
                if (!AudioExt.Contains(System.IO.Path.GetExtension(f).ToLowerInvariant()) || !seen.Add(f)) continue;
                try { var fi = new FileInfo(f); found.Add((f, fi.Length, fi.LastWriteTimeUtc.Ticks)); } catch { }
            }
        }
        var keep = new Dictionary<string, Entry>(StringComparer.OrdinalIgnoreCase);
        var todo = new List<(string Path, long Size, long MTime)>();
        foreach (var f in found)
        {
            if (cache.Files.TryGetValue(f.Path, out var e) && e.Size == f.Size && e.MTime == f.MTime) keep[f.Path] = e;
            else todo.Add(f);
        }
        int total = found.Count, done = keep.Count;
        progress?.Report((done, total));
        var fresh = new ConcurrentDictionary<string, Entry>(StringComparer.OrdinalIgnoreCase);
        Parallel.ForEach(todo, new ParallelOptions { MaxDegreeOfParallelism = Math.Max(2, Environment.ProcessorCount - 1) }, f =>
        {
            fresh[f.Path] = new Entry { Size = f.Size, MTime = f.MTime, Track = ReadTrack(f.Path) };
            var n = System.Threading.Interlocked.Increment(ref done);
            if (n % 40 == 0 || n == total) progress?.Report((n, total));
        });
        foreach (var kv in fresh) keep[kv.Key] = kv.Value;
        var next = new Cache { Roots = roots.ToList(), Files = keep };
        Directory.CreateDirectory(DataDir);
        var tmp = CacheFile + ".tmp";
        File.WriteAllText(tmp, JsonSerializer.Serialize(next, Json));
        File.Move(tmp, CacheFile, true);
        return (keep.Values.Select(e => e.Track).OrderBy(t => t.Path).ToList(), todo.Count);
    });

    private static string Hash(string s) => Convert.ToHexString(SHA1.HashData(Encoding.UTF8.GetBytes(s)))[..16];

    private static string? FolderCover(string dir)
    {
        try
        {
            return Directory.EnumerateFiles(dir)
                .Where(f => new[] { ".jpg", ".jpeg", ".png", ".webp" }.Contains(System.IO.Path.GetExtension(f).ToLowerInvariant()))
                .OrderBy(f => { var n = System.IO.Path.GetFileNameWithoutExtension(f).ToLowerInvariant(); var i = Array.FindIndex(CoverNames, c => n.StartsWith(c)); return i < 0 ? 99 : i; })
                .FirstOrDefault();
        }
        catch { return null; }
    }

    private static Track ReadTrack(string path)
    {
        var dir = System.IO.Path.GetDirectoryName(path) ?? "";
        var t = new Track
        {
            Path = path,
            FileName = System.IO.Path.GetFileName(path),
            Dir = dir,
            Title = System.IO.Path.GetFileNameWithoutExtension(path),
            Album = System.IO.Path.GetFileName(dir) is { Length: > 0 } folder ? folder : "Sin álbum",
        };
        try
        {
            using var f = TagLib.File.Create(path);
            var tag = f.Tag;
            if (!string.IsNullOrWhiteSpace(tag.Title)) t.Title = tag.Title.Trim();
            if (!string.IsNullOrWhiteSpace(tag.FirstPerformer)) t.Artist = tag.FirstPerformer.Trim();
            if (!string.IsNullOrWhiteSpace(tag.FirstAlbumArtist)) t.AlbumArtist = tag.FirstAlbumArtist.Trim();
            if (!string.IsNullOrWhiteSpace(tag.Album)) t.Album = tag.Album.Trim();
            if (!string.IsNullOrWhiteSpace(tag.FirstGenre)) t.Genre = tag.FirstGenre.Trim();
            t.Year = tag.Year; t.TrackNo = tag.Track; t.DiscNo = tag.Disc; t.Bpm = tag.BeatsPerMinute;
            if (!string.IsNullOrWhiteSpace(tag.Lyrics)) t.Lyrics = tag.Lyrics;
            t.Duration = f.Properties?.Duration.TotalSeconds ?? 0;
            // la portada de dentro del archivo se copia una sola vez por disco
            if (tag.Pictures is { Length: > 0 } pics && pics[0].Data?.Data is { Length: > 0 } data)
            {
                var ext = pics[0].MimeType switch { "image/png" => ".png", "image/webp" => ".webp", _ => ".jpg" };
                var file = System.IO.Path.Combine(CoversDir, Hash(dir + "|" + t.Album) + ext);
                if (!File.Exists(file)) File.WriteAllBytes(file, data);
                t.Cover = file;
            }
        }
        catch { }
        t.Cover ??= FolderCover(dir);
        return t;
    }
}
