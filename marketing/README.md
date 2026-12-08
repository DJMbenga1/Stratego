# Marketing banners

The title beside the hooded horror (the face-down piece, the game's mascot) in a stone hallway lit by torches. Pixel art,
drawn by `tools/banners/banners.js` on a logical grid and scaled up whole; the lettering is the game's own (Silkscreen).

| File | Size | For |
| --- | --- | --- |
| `banners/header-1500x500.png` | 1500×500 | X (Twitter) header, itch.io page banner |
| `banners/social-1200x630.png` | 1200×630 | link preview (Open Graph), Facebook, Bluesky, Reddit |
| `banners/capsule-920x430.png` | 920×430 | store header capsule |
| `banners/wide-1920x1080.png` | 1920×1080 | video thumbnail, trailer card, desktop wallpaper |
| `banners/cover-630x500.png` | 630×500 | itch.io cover (the title alone: the tagline does not fit beside the horror) |
| `banners/square-1080x1080.png` | 1080×1080 | Instagram, Discord, Mastodon |

To redraw them after a change: `node tools/banners/render.js` (Chromium through Playwright; the lettering loads from
Google Fonts). `tools/banners/index.html` shows every format in a browser. Each format's layout (where the title, the
horror and the hallway's vanishing point stand) is one line in `FORMATS` at the top of `banners.js`.
