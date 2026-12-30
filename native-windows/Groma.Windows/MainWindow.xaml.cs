using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.UI.Composition.SystemBackdrops;
using Microsoft.UI.Input;
using Microsoft.UI.Text;
using Microsoft.UI.Windowing;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Media;
using Microsoft.UI.Xaml.Media.Imaging;
using Windows.Graphics;
using Windows.Media.Core;
using Windows.Media.Playback;

namespace Groma;

public sealed class AlbumItem
{
    public string Title { get; set; } = "";
    public string Sub { get; set; } = "";
    public ImageSource? Cover { get; set; }
    public int Index { get; set; }
}

public sealed class TrackItem
{
    public string Title { get; set; } = "";
    public string Sub { get; set; } = "";
    public string Genre { get; set; } = "";
    public string Year { get; set; } = "";
    public string Time { get; set; } = "";
    public string Star { get; set; } = "\uE734";
    public int Index { get; set; }
}

internal sealed class Album
{
    public string Title = "", Artist = "";
    public uint Year;
    public string? Cover;
    public List<int> Tracks = new();
    public ImageSource? Image;
}

public sealed partial class MainWindow : Window
{
    private List<Track> _tracks = new();
    private List<Album> _albums = new();
    private List<int> _queue = new();
    private int _cur = -1;
    private bool _groma, _updatingSeek;
    private readonly MediaPlayer _mp = new();
    private readonly Microsoft.UI.Dispatching.DispatcherQueueTimer _timer;
    private readonly Random _rnd = new();
    private List<string> _sources = Library.LoadSources();
    private string _view = "home";

    public MainWindow()
    {
        InitializeComponent();
        SystemBackdrop = new MicaBackdrop { Kind = MicaKind.BaseAlt };
        AppWindow.Resize(new SizeInt32(1280, 820));
        try { AppWindow.SetIcon("Assets/groma.ico"); } catch { }
        // sin barra de título del sistema: la cápsula de arriba hace de controles
        if (AppWindow.Presenter is OverlappedPresenter op) { op.SetBorderAndTitleBar(true, false); op.PreferredMinimumWidth = 720; op.PreferredMinimumHeight = 560; }
        Root.SizeChanged += (_, _) => UpdateDragRegion();
        Root.Loaded += (_, _) => UpdateDragRegion();

        foreach (var (glyph, text, tag) in new[] { ("\uE80F", "Inicio", "home"), ("\uE77B", "Artistas", "artists"), ("\uE93C", "Álbumes", "albums"), ("\uE8D6", "Canciones", "songs") })
        {
            var sp = new StackPanel { Orientation = Orientation.Horizontal, Spacing = 14, Padding = new Thickness(2, 6, 2, 6) };
            sp.Children.Add(new FontIcon { Glyph = glyph, FontSize = 16 });
            sp.Children.Add(new TextBlock { Text = text, FontSize = 14 });
            Nav.Items.Add(new ListViewItem { Content = sp, Tag = tag });
        }

        _mp.MediaEnded += (_, _) => DispatcherQueue.TryEnqueue(() => Next(true));
        _timer = DispatcherQueue.CreateTimer();
        _timer.Interval = TimeSpan.FromMilliseconds(250);
        _timer.Tick += (_, _) => UpdateSeek();
        _timer.Start();
        Closed += (_, _) => { _timer.Stop(); _mp.Dispose(); };

        _ = StartAsync();
    }

    private void UpdateDragRegion()
    {
        if (Root.XamlRoot == null) return;
        var s = Root.XamlRoot.RasterizationScale;
        var w = (int)(Root.ActualWidth * s);
        var src = InputNonClientPointerSource.GetForWindowId(AppWindow.Id);
        src.SetRegionRects(NonClientRegionKind.Caption, new[] { new RectInt32(0, 0, Math.Max(0, w - (int)(150 * s)), (int)(34 * s)) });
    }

    // ---------- biblioteca ----------
    private async Task StartAsync()
    {
        // primero lo que Groma recuerda, así abre al instante
        var cached = await Library.LoadAsync();
        if (cached.Count > 0) Apply(cached);
        if (_sources.Count > 0) await RescanAsync();
        else { Nav.SelectedIndex = -1; ShowSettings("Elige de dónde viene tu música para empezar."); return; }
        if (Nav.SelectedIndex < 0) Nav.SelectedIndex = 0;
    }

    private async Task RescanAsync()
    {
        var progress = new Progress<(int Done, int Total)>(p => PSub.Text = p.Total > 0 ? $"Leyendo tu música: {p.Done} de {p.Total}" : "Buscando canciones…");
        try
        {
            var (tracks, readNow) = await Library.ScanAsync(_sources, progress);
            Apply(tracks);
            PSub.Text = tracks.Count == 0 ? "No encontré canciones en esas carpetas" : readNow > 0 ? $"Listo: {tracks.Count} canciones. Leí {readNow} nuevas o cambiadas." : $"Tu biblioteca está al día: {tracks.Count} canciones";
        }
        catch (Exception e) { PSub.Text = "No pude leer una carpeta: " + e.Message; }
        Render();
    }

    private void Apply(List<Track> tracks)
    {
        var curPath = _cur >= 0 && _cur < _tracks.Count ? _tracks[_cur].Path : null;
        var groups = tracks.GroupBy(t => ((t.AlbumArtist ?? t.Artist) + "|" + t.Album).ToLowerInvariant())
            .Select(g => g.OrderBy(t => t.DiscNo).ThenBy(t => t.TrackNo == 0 ? 999 : t.TrackNo).ThenBy(t => t.Title).ToList())
            .OrderBy(g => g[0].AlbumArtist ?? g[0].Artist).ThenBy(g => g[0].Year).ToList();
        _tracks = new(); _albums = new();
        foreach (var g in groups)
        {
            var al = new Album { Title = g[0].Album, Artist = g[0].AlbumArtist ?? g[0].Artist, Year = g[0].Year, Cover = g.FirstOrDefault(t => t.Cover != null)?.Cover };
            foreach (var t in g) { al.Tracks.Add(_tracks.Count); _tracks.Add(t); }
            _albums.Add(al);
        }
        _cur = curPath != null ? _tracks.FindIndex(t => t.Path == curPath) : -1;
        if (_cur < 0 && _tracks.Count > 0) { _cur = 0; ShowTrack(0); }
        Render();
    }

    private ImageSource? CoverOf(Album al)
    {
        if (al.Image != null || al.Cover == null) return al.Image;
        try { al.Image = new BitmapImage(new Uri(al.Cover)) { DecodePixelWidth = 352 }; } catch { }
        return al.Image;
    }

    private Album AlbumOf(int ti) => _albums.First(a => a.Tracks.Contains(ti));
    private static string Fmt(double s) => s <= 0 ? "" : $"{(int)s / 60}:{(int)s % 60:00}";

    private TrackItem ItemOf(int i, bool showAlbum = true)
    {
        var t = _tracks[i];
        return new TrackItem { Index = i, Title = t.Title, Sub = showAlbum ? $"{t.Artist}, {t.Album}" : t.Artist, Genre = t.Genre ?? "", Year = t.Year > 0 ? t.Year.ToString() : "", Time = Fmt(t.Duration) };
    }

    // ---------- pantallas ----------
    private void Nav_SelectionChanged(object sender, SelectionChangedEventArgs e)
    {
        if (Nav.SelectedItem is ListViewItem it && it.Tag is string tag) { _view = tag; Render(); }
    }

    private void Settings_Click(object sender, RoutedEventArgs e) { Nav.SelectedIndex = -1; ShowSettings(null); }

    private void Render()
    {
        switch (_view)
        {
            case "artists": Page.Content = ArtistsPage(); break;
            case "albums": Page.Content = AlbumsPage(); break;
            case "songs": Page.Content = SongsPage(_tracks.Select((_, i) => i).OrderBy(i => _tracks[i].Title).ToList(), "Canciones", $"{_tracks.Count} canciones de la A a la Z"); break;
            case "settings": break;
            default: Page.Content = HomePage(); break;
        }
    }

    private static TextBlock BigText(string text, double size = 30) => new() { Text = text, FontFamily = (FontFamily)Application.Current.Resources["Brand"], FontSize = size, TextTrimming = TextTrimming.CharacterEllipsis };
    private static TextBlock Head(string text) => new() { Text = text, FontSize = 16, FontWeight = FontWeights.SemiBold, Margin = new Thickness(0, 18, 0, 6) };
    private static TextBlock Dim(string text, double size = 13) => new() { Text = text, FontSize = size, Foreground = (Brush)Application.Current.Resources["Dim"], TextWrapping = TextWrapping.WrapWholeWords };

    private ScrollViewer Scroll(UIElement child) => new() { Content = child, Padding = new Thickness(40, 48, 40, 130), VerticalScrollBarVisibility = ScrollBarVisibility.Auto };

    private UIElement HomePage()
    {
        var sp = new StackPanel { Spacing = 4 };
        var h = DateTime.Now.Hour;
        sp.Children.Add(BigText(h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches"));
        sp.Children.Add(Dim($"{_tracks.Count} canciones y {_albums.Count} álbumes"));
        if (_cur >= 0 && _cur < _tracks.Count)
        {
            var t = _tracks[_cur]; var al = AlbumOf(_cur);
            var hero = new Grid { ColumnSpacing = 28, Margin = new Thickness(0, 26, 0, 8) };
            hero.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(168) });
            hero.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            hero.Children.Add(new Border { Width = 168, Height = 168, CornerRadius = new CornerRadius(14), Background = new SolidColorBrush(Microsoft.UI.ColorHelper.FromArgb(255, 22, 22, 27)), Child = new Image { Source = CoverOf(al), Stretch = Stretch.UniformToFill } });
            var info = new StackPanel { Spacing = 4, VerticalAlignment = VerticalAlignment.Center };
            info.Children.Add(Dim("Sigue escuchando", 12));
            info.Children.Add(BigText(t.Title, 26));
            info.Children.Add(Dim($"{t.Artist}, {t.Album}", 14));
            var n = al.Tracks.IndexOf(_cur) + 1;
            info.Children.Add(Dim($"Es la canción {n} de {al.Tracks.Count} de {al.Title}{(al.Year > 0 ? $", que salió en {al.Year}" : "")}.", 13));
            var row = new StackPanel { Orientation = Orientation.Horizontal, Spacing = 10, Margin = new Thickness(0, 14, 0, 0) };
            var play = new Button { Content = _mp.PlaybackSession.PlaybackState == MediaPlaybackState.Playing ? "Pausar" : "Reproducir", Style = (Style)Application.Current.Resources["SoftButton"] };
            play.Click += (_, _) => { TogglePlay(); Render(); };
            var groma = new Button { Content = "Groma", Style = (Style)Application.Current.Resources["SoftButton"] };
            groma.Click += (_, _) => { _groma = !_groma; GromaBtn.IsChecked = _groma; PSub.Text = _groma ? $"Groma sigue con {t.Genre ?? "el mismo género"}" : $"{t.Artist}, {t.Album}"; };
            row.Children.Add(play); row.Children.Add(groma); info.Children.Add(row);
            Grid.SetColumn(info, 1); hero.Children.Add(info); sp.Children.Add(hero);
        }
        if (_albums.Count > 0)
        {
            sp.Children.Add(Head("Tus álbumes"));
            sp.Children.Add(AlbumGrid(_albums.Take(12).ToList(), false));
            // unas pocas que casi no pones, de los géneros que más tienes
            var topGenres = _tracks.GroupBy(t => t.Genre ?? "").OrderByDescending(g => g.Count()).Select(g => g.Key).Take(2).ToHashSet();
            var recs = _tracks.Select((t, i) => (t, i)).Where(x => topGenres.Contains(x.t.Genre ?? "") && x.i != _cur).OrderBy(_ => _rnd.Next()).Take(6).Select(x => x.i).ToList();
            if (recs.Count > 0) { sp.Children.Add(Head("Te puede gustar")); sp.Children.Add(TrackList(recs, true, false)); }
        }
        return Scroll(sp);
    }

    private GridView AlbumGrid(List<Album> albums, bool scrolls)
    {
        var gv = new GridView { ItemTemplate = (DataTemplate)Root.Resources["AlbumTpl"], IsItemClickEnabled = true, SelectionMode = ListViewSelectionMode.None };
        if (!scrolls) ScrollViewer.SetVerticalScrollMode(gv, ScrollMode.Disabled);
        gv.ItemsSource = albums.Select(a => new AlbumItem { Title = a.Title, Sub = a.Year > 0 ? $"{a.Artist}, {a.Year}" : a.Artist, Cover = CoverOf(a), Index = _albums.IndexOf(a) }).ToList();
        gv.ItemClick += (_, e) => { if (e.ClickedItem is AlbumItem it) Page.Content = AlbumPage(_albums[it.Index]); };
        return gv;
    }

    private ListView TrackList(List<int> list, bool showAlbum, bool scrolls)
    {
        var lv = new ListView { ItemTemplate = (DataTemplate)Root.Resources["TrackTpl"], IsItemClickEnabled = true, SelectionMode = ListViewSelectionMode.None };
        if (!scrolls) ScrollViewer.SetVerticalScrollMode(lv, ScrollMode.Disabled);
        lv.ItemsSource = list.Select(i => ItemOf(i, showAlbum)).ToList();
        lv.ItemClick += (_, e) => { if (e.ClickedItem is TrackItem it) Play(it.Index, list); };
        return lv;
    }

    private UIElement AlbumsPage()
    {
        var g = new Grid { Padding = new Thickness(40, 48, 40, 0) };
        g.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        g.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
        var head = new StackPanel { Margin = new Thickness(0, 0, 0, 16) }; head.Children.Add(BigText("Álbumes")); head.Children.Add(Dim($"{_albums.Count} álbumes"));
        g.Children.Add(head);
        var gv = AlbumGrid(_albums, true); gv.Padding = new Thickness(0, 0, 0, 120); Grid.SetRow(gv, 1); g.Children.Add(gv);
        return g;
    }

    private UIElement SongsPage(List<int> list, string title, string sub)
    {
        var g = new Grid { Padding = new Thickness(40, 48, 40, 0) };
        g.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        g.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
        var head = new StackPanel { Margin = new Thickness(0, 0, 0, 16) }; head.Children.Add(BigText(title)); head.Children.Add(Dim(sub));
        g.Children.Add(head);
        var lv = TrackList(list, true, true); lv.Padding = new Thickness(0, 0, 0, 120); Grid.SetRow(lv, 1); g.Children.Add(lv);
        return g;
    }

    private UIElement ArtistsPage()
    {
        var sp = new StackPanel { Spacing = 2 };
        sp.Children.Add(BigText("Artistas"));
        var arts = _tracks.Select((t, i) => (t, i)).GroupBy(x => x.t.AlbumArtist ?? x.t.Artist).OrderBy(g => g.Key).ToList();
        sp.Children.Add(Dim($"{arts.Count} artistas"));
        var lv = new ListView { IsItemClickEnabled = true, SelectionMode = ListViewSelectionMode.None, Margin = new Thickness(0, 14, 0, 0) };
        ScrollViewer.SetVerticalScrollMode(lv, ScrollMode.Disabled);
        foreach (var a in arts)
        {
            var row = new StackPanel { Padding = new Thickness(0, 8, 0, 8), Tag = a.Key };
            row.Children.Add(new TextBlock { Text = a.Key, FontSize = 15, FontWeight = FontWeights.SemiBold });
            row.Children.Add(Dim($"{a.Count()} canciones", 12));
            lv.Items.Add(row);
        }
        lv.ItemClick += (_, e) => { if (e.ClickedItem is StackPanel row && row.Tag is string name) { var list = arts.First(x => x.Key == name).Select(x => x.i).ToList(); Page.Content = SongsPage(list, name, $"{list.Count} canciones en tu biblioteca"); } };
        sp.Children.Add(lv);
        return Scroll(sp);
    }

    private UIElement AlbumPage(Album al)
    {
        var sp = new StackPanel { Spacing = 4 };
        var head = new Grid { ColumnSpacing = 30, Margin = new Thickness(0, 0, 0, 18) };
        head.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(220) });
        head.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
        head.Children.Add(new Border { Width = 220, Height = 220, CornerRadius = new CornerRadius(12), Background = new SolidColorBrush(Microsoft.UI.ColorHelper.FromArgb(255, 22, 22, 27)), Child = new Image { Source = CoverOf(al), Stretch = Stretch.UniformToFill } });
        var info = new StackPanel { Spacing = 6, VerticalAlignment = VerticalAlignment.Center };
        info.Children.Add(BigText(al.Title, 36));
        var mins = (int)Math.Round(al.Tracks.Sum(i => _tracks[i].Duration) / 60);
        info.Children.Add(Dim(string.Join(", ", new[] { al.Artist, al.Year > 0 ? al.Year.ToString() : "", $"{al.Tracks.Count} canciones", mins > 0 ? $"{mins} minutos" : "" }.Where(x => x.Length > 0)), 14));
        var row = new StackPanel { Orientation = Orientation.Horizontal, Spacing = 10, Margin = new Thickness(0, 12, 0, 0) };
        var play = new Button { Content = "Reproducir", Style = (Style)Application.Current.Resources["SoftButton"] }; play.Click += (_, _) => Play(al.Tracks[0], al.Tracks);
        var shuf = new Button { Content = "Aleatorio", Style = (Style)Application.Current.Resources["SoftButton"] }; shuf.Click += (_, _) => { var q = al.Tracks.OrderBy(_ => _rnd.Next()).ToList(); Play(q[0], q); };
        row.Children.Add(play); row.Children.Add(shuf); info.Children.Add(row);
        Grid.SetColumn(info, 1); head.Children.Add(info); sp.Children.Add(head);
        sp.Children.Add(TrackList(al.Tracks, false, false));
        return Scroll(sp);
    }

    // ---------- de dónde viene tu música ----------
    private void ShowSettings(string? note)
    {
        _view = "settings";
        var sp = new StackPanel { Spacing = 6, MaxWidth = 720, HorizontalAlignment = HorizontalAlignment.Left };
        sp.Children.Add(BigText("Ajustes"));
        if (note != null) sp.Children.Add(Dim(note, 14));
        sp.Children.Add(Head("De dónde viene tu música"));
        sp.Children.Add(Dim("Groma junta todo en una sola biblioteca, guarda lo que leyó y al abrir solo revisa lo que cambió. Sirven carpetas de este equipo, discos externos y carpetas de red SMB, como \\\\SERVIDOR\\Musica."));
        var list = new StackPanel { Spacing = 6, Margin = new Thickness(0, 10, 0, 6) };
        foreach (var s in _sources.ToList())
        {
            var row = new Grid { Padding = new Thickness(14, 10, 10, 10), CornerRadius = new CornerRadius(14), Background = new SolidColorBrush(Microsoft.UI.ColorHelper.FromArgb(255, 20, 20, 23)), ColumnSpacing = 12 };
            row.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
            row.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            row.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
            row.Children.Add(new FontIcon { Glyph = s.StartsWith(@"\\") ? "\uE968" : "\uE8B7", FontSize = 18, VerticalAlignment = VerticalAlignment.Center });
            var tx = new StackPanel(); tx.Children.Add(new TextBlock { Text = System.IO.Path.GetFileName(s.TrimEnd('\\', '/')) is { Length: > 0 } n ? n : s, FontWeight = FontWeights.SemiBold });
            var count = _tracks.Count(t => t.Path.StartsWith(s, StringComparison.OrdinalIgnoreCase));
            tx.Children.Add(Dim($"{s}, {count} canciones", 12)); Grid.SetColumn(tx, 1); row.Children.Add(tx);
            var rm = new Button { Content = "Quitar", Style = (Style)Application.Current.Resources["SoftButton"] };
            rm.Click += async (_, _) => { _sources.Remove(s); Library.SaveSources(_sources); ShowSettings("Quité la carpeta. Tus archivos siguen donde estaban."); await RescanAsync(); ShowSettings(null); };
            Grid.SetColumn(rm, 2); row.Children.Add(rm); list.Children.Add(row);
        }
        if (_sources.Count == 0) list.Children.Add(Dim("Todavía no hay carpetas.", 13));
        sp.Children.Add(list);

        var add = new Button { Content = "Agregar carpeta o disco", Style = (Style)Application.Current.Resources["SoftButton"] };
        add.Click += async (_, _) =>
        {
            var picker = new Windows.Storage.Pickers.FolderPicker();
            picker.FileTypeFilter.Add("*");
            WinRT.Interop.InitializeWithWindow.Initialize(picker, WinRT.Interop.WindowNative.GetWindowHandle(this));
            var folder = await picker.PickSingleFolderAsync();
            if (folder == null) return;
            await AddSource(folder.Path);
        };
        var net = new TextBox { PlaceholderText = @"\\SERVIDOR\Musica", Width = 300 };
        var addNet = new Button { Content = "Agregar carpeta de red", Style = (Style)Application.Current.Resources["SoftButton"] };
        addNet.Click += async (_, _) => { var p = net.Text.Trim(); if (p.Length == 0) { net.Focus(FocusState.Programmatic); return; } if (!System.IO.Directory.Exists(p)) { ShowSettings($"No pude abrir {p}. Revisa la ruta y que el equipo esté encendido."); return; } await AddSource(p); };
        var rescan = new Button { Content = "Revisar cambios ahora", Style = (Style)Application.Current.Resources["SoftButton"] };
        rescan.Click += async (_, _) => { await RescanAsync(); ShowSettings(null); };
        var r1 = new StackPanel { Orientation = Orientation.Horizontal, Spacing = 10 }; r1.Children.Add(add); r1.Children.Add(rescan);
        var r2 = new StackPanel { Orientation = Orientation.Horizontal, Spacing = 10, Margin = new Thickness(0, 6, 0, 0) }; r2.Children.Add(net); r2.Children.Add(addNet);
        sp.Children.Add(r1); sp.Children.Add(r2);
        sp.Children.Add(Head("Esta versión"));
        sp.Children.Add(Dim("Groma nativa para Windows, versión de prueba 0.1.0. Hecha con WinUI 3 y Mica. El cristal con refracción de la versión Tauri todavía no está aquí."));
        Page.Content = Scroll(sp);
    }

    private async Task AddSource(string path)
    {
        if (!_sources.Contains(path, StringComparer.OrdinalIgnoreCase)) { _sources.Add(path); Library.SaveSources(_sources); }
        ShowSettings("Leyendo la carpeta…");
        await RescanAsync();
        ShowSettings(null);
    }

    // ---------- reproducción ----------
    private void Play(int i, List<int> queue)
    {
        _queue = queue; ShowTrack(i);
        _mp.Play(); PlayIcon.Glyph = "\uE769";
    }

    private void ShowTrack(int i)
    {
        if (i < 0 || i >= _tracks.Count) return;
        _cur = i; var t = _tracks[i]; var al = AlbumOf(i);
        PTitle.Text = t.Title; PSub.Text = $"{t.Artist}, {t.Album}"; PArt.Source = CoverOf(al);
        try { _mp.Source = MediaSource.CreateFromUri(new Uri(t.Path)); } catch { PSub.Text = "No pude abrir este archivo."; }
        AppWindow.Title = $"{t.Title}, {t.Artist}";
    }

    private void TogglePlay()
    {
        if (_cur < 0) return;
        if (_mp.PlaybackSession.PlaybackState == MediaPlaybackState.Playing) { _mp.Pause(); PlayIcon.Glyph = "\uE768"; }
        else { _mp.Play(); PlayIcon.Glyph = "\uE769"; }
    }

    private void Next(bool auto)
    {
        if (_tracks.Count == 0) return;
        int n;
        if (_groma && _cur >= 0)
        {
            var g = _tracks[_cur].Genre;
            var pool = _tracks.Select((t, k) => (t, k)).Where(x => x.k != _cur && x.t.Genre == g).Select(x => x.k).ToList();
            n = pool.Count > 0 ? pool[_rnd.Next(pool.Count)] : (_cur + 1) % _tracks.Count;
        }
        else
        {
            var q = _queue.Count > 0 ? _queue : Enumerable.Range(0, _tracks.Count).ToList();
            var k = q.IndexOf(_cur); n = q[(k + 1) % q.Count];
        }
        ShowTrack(n); _mp.Play(); PlayIcon.Glyph = "\uE769";
        if (_view == "home") Render();
    }

    private void Prev()
    {
        if (_tracks.Count == 0) return;
        if (_mp.PlaybackSession.Position.TotalSeconds > 3) { _mp.PlaybackSession.Position = TimeSpan.Zero; return; }
        var q = _queue.Count > 0 ? _queue : Enumerable.Range(0, _tracks.Count).ToList();
        var k = q.IndexOf(_cur); ShowTrack(q[(k - 1 + q.Count) % q.Count]); _mp.Play(); PlayIcon.Glyph = "\uE769";
    }

    private void UpdateSeek()
    {
        var s = _mp.PlaybackSession; var d = s.NaturalDuration.TotalSeconds;
        _updatingSeek = true; Seek.Value = d > 0 ? s.Position.TotalSeconds / d : 0; _updatingSeek = false;
    }

    private void Seek_ValueChanged(object sender, Microsoft.UI.Xaml.Controls.Primitives.RangeBaseValueChangedEventArgs e)
    {
        if (_updatingSeek) return;
        var d = _mp.PlaybackSession.NaturalDuration.TotalSeconds;
        if (d > 0) _mp.PlaybackSession.Position = TimeSpan.FromSeconds(e.NewValue * d);
    }

    private void Play_Click(object sender, RoutedEventArgs e) => TogglePlay();
    private void Next_Click(object sender, RoutedEventArgs e) => Next(false);
    private void Prev_Click(object sender, RoutedEventArgs e) => Prev();
    private void Groma_Click(object sender, RoutedEventArgs e)
    {
        _groma = GromaBtn.IsChecked == true;
        if (_cur >= 0) PSub.Text = _groma ? $"Groma sigue con {_tracks[_cur].Genre ?? "el mismo género"}" : $"{_tracks[_cur].Artist}, {_tracks[_cur].Album}";
    }

    // ---------- ventana ----------
    private void Min_Click(object sender, RoutedEventArgs e) { if (AppWindow.Presenter is OverlappedPresenter p) p.Minimize(); }
    private void Max_Click(object sender, RoutedEventArgs e)
    {
        if (AppWindow.Presenter is not OverlappedPresenter p) return;
        if (p.State == OverlappedPresenterState.Maximized) { p.Restore(); MaxIcon.Glyph = "\uE922"; } else { p.Maximize(); MaxIcon.Glyph = "\uE923"; }
    }
    private void Close_Click(object sender, RoutedEventArgs e) => Close();
}
