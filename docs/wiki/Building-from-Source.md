# Building from Source

## Requirements

- **Node.js 18+** and npm
- **Rust** (stable) with `cargo`
- Platform tools:

| OS | Install |
| --- | --- |
| Windows | Visual Studio C++ Build Tools. Target PCs need WebView2 (ships with Windows 11) |
| macOS | `xcode-select --install`. Build on a Mac |
| Linux | `libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev patchelf` (Debian/Ubuntu names), plus `rpm` for the `.rpm`. Build on Linux |

## Commands

```powershell
git clone https://github.com/aime-mini/aime-markdown.git
cd aime-markdown
npm ci                 # or npm install

npm run tauri dev      # development window with hot reload
npm run release        # portable binary → release/
npm run installer      # portable + installers → release/
```

Outputs in `release/`:

| OS | `npm run release` | `npm run installer` adds |
| --- | --- | --- |
| Windows | `Aime Markdown.exe` | `Aime Markdown Setup.exe` |
| macOS | | `Aime Markdown.dmg` |
| Linux | `aime-markdown` | `Aime Markdown.AppImage`, `aime-markdown.deb`, `aime-markdown.rpm` |

`release/` is **emptied at the start of each copy step**, so run `npm run installer` when you want both the portable
file and the installer.

## Versioning

Every `release` and `installer` build first runs `scripts/bump-version.js`, which raises the **patch** number
(1.0.25 → 1.0.26) in three files:

- `src-tauri/tauri.conf.json`
- `package.json`
- `src-tauri/Cargo.toml`

The version appears in About, the installer, Settings → Apps and the exe's file properties. To change the major or
minor number, edit `version` in `src-tauri/tauri.conf.json` (the script reads it from there). A build that fails
after the bump still consumes a number, so version numbers can skip.

## Cross-platform builds with GitHub Actions

`.github/workflows/build.yml` builds Windows, macOS (universal) and Linux (Ubuntu 22.04). Start it from the
**Actions** tab (*Run workflow*), or push a tag such as `v1.0.26`. Installers are attached to the run as artifacts.

```powershell
git tag v1.0.26
git push origin v1.0.26
```

## Publishing a release

1. Run `npm run installer` on Windows, and let the workflow build macOS and Linux.
2. Commit the version bump and push.
3. Create a GitHub release for the tag and attach `Aime Markdown Setup.exe`, `Aime Markdown.exe`, the `.dmg`,
   `.AppImage`, `.deb` and `.rpm`.

## Tests

The repository declares no automated test suite. Verify changes by running `npm run tauri dev` and exercising the
feature, and run `npm run build` to check that the frontend bundles.
