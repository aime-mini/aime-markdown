# Command Line

## Open files

```powershell
"Aime Markdown.exe" notes.md other.md
```

If the app is already running, the files are added as tabs to the window you used last.

## Export a PDF

```powershell
"Aime Markdown.exe" notes.md --pdf notes.pdf
```

Starts an **export-only instance**: no window is shown, the PDF is written, and the process exits. It does not
interfere with an app that is already open.

## File association (portable build)

```powershell
"Aime Markdown.exe" --register                 # add "Open with" and the right-click entry
"Aime Markdown.exe" --register --default       # also ask Windows to make it the default
"Aime Markdown.exe" --register --silent        # no dialogs
"Aime Markdown.exe" --unregister [--silent]    # remove everything
```

Registration is per user (`HKCU\Software\Classes`), so no administrator rights are needed. If you move the
`.exe`, register again.

## Installer

```powershell
"Aime Markdown Setup.exe" /S                              # silent install
"%LOCALAPPDATA%\Aime Markdown\uninstall.exe" /S           # silent uninstall
```

Exit code `2` means the installer refused to downgrade a newer installed version.

## Developer commands

See [Building from Source](Building-from-Source): `npm run tauri dev`, `npm run release`, `npm run installer`.
