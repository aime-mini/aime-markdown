// The OS the app runs on, and what differs with it: path separators and
// shortcut labels (Cmd on macOS, where CodeMirror's "Mod" is Cmd too).

const platform = navigator.userAgentData?.platform || navigator.platform || '';
export const OS = /^win/i.test(platform) ? 'windows' : /^mac/i.test(platform) ? 'macos' : 'linux';
export const IS_WIN = OS === 'windows';
export const IS_MAC = OS === 'macos';
export const SEP = IS_WIN ? '\\' : '/';

// "Ctrl+B" -> "⌘+B" and <kbd>Ctrl</kbd> -> <kbd>⌘</kbd> on macOS.
// Ctrl+Space stays: it is Ctrl there too.
export const keyLabel = (s) =>
  IS_MAC ? s.replace(/Ctrl(?=\s*\+\s*(?!Space)|<\/kbd>\s*\+?\s*<kbd>(?!Space))/g, '⌘') : s;

// file:// URL of a local path (C:\x -> file:///C:/x, /home/x -> file:///home/x).
export const fileUrl = (p) => 'file://' + (p.startsWith('/') ? '' : '/') + p.replace(/\\/g, '/');

// Local path of a file:// URL.
export function fileUrlPath(url) {
  let p = url.replace(/^file:\/\//i, '');
  try {
    p = decodeURI(p);
  } catch {}
  return IS_WIN ? p.replace(/^\/([a-z]:)/i, '$1') : p;
}
