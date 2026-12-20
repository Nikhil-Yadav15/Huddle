(function () {
  try {
    var saved = localStorage.getItem('huddle-theme') || localStorage.getItem('zesting-theme');
    var scheme = saved === 'light' || saved === 'dark' ? saved : 'light dark';
    var meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.content = scheme;
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var isDark = saved === 'dark' || (!saved && prefersDark);
    document.documentElement.classList.toggle('dark', isDark);
    var themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.content = isDark ? '#111513' : '#F4F7F5';

    var validAccents = { emerald: 1, ocean: 1, amber: 1, rose: 1, slate: 1 };
    var savedAccent = localStorage.getItem('huddle-accent');
    document.documentElement.dataset.accent =
      savedAccent && validAccents[savedAccent] ? savedAccent : 'emerald';

    var validWallpapers = { dots: 1, grid: 1, aurora: 1, clean: 1 };
    var savedWallpaper = localStorage.getItem('huddle-wallpaper');
    document.documentElement.dataset.wallpaper =
      savedWallpaper && validWallpapers[savedWallpaper] ? savedWallpaper : 'dots';
  } catch (e) {}
})();

