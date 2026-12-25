type ShortcutFamily = "command" | "control" | "unknown";

function shortcutFamily(): ShortcutFamily {
  if (typeof navigator === "undefined") return "unknown";
  const { platform, userAgent, userAgentData } = navigator as Navigator & {
    userAgentData?: { platform?: string };
  };

  // Mobile browsers can report a desktop platform, including MacIntel on iPad.
  if (/iPhone|iPad|iPod/i.test(userAgent)) return "command";
  if (/Android/i.test(userAgent)) return "control";
  for (const source of [userAgentData?.platform, platform, userAgent]) {
    if (!source) continue;
    if (/\bMac|iPhone|iPad|iPod|\biOS\b/i.test(source)) return "command";
    if (/Windows|Win32|Win64|WinCE|Android|Linux|CrOS|Chrome OS/i.test(source))
      return "control";
  }
  return "unknown";
}

const family = shortcutFamily();

function platformKeys(command: string, control: string) {
  if (family === "command") return command;
  if (family === "control") return control;
  return `${command} / ${control}`;
}

export function shortcut(key: string, modifier?: "Shift" | "Alt") {
  const symbol = modifier === "Shift" ? "⇧ " : modifier === "Alt" ? "⌥ " : "";
  const macKey = key === "Enter" ? "↵" : key;
  return platformKeys(
    `${symbol}⌘ ${macKey}`,
    modifier ? `Ctrl+${modifier}+${key}` : `Ctrl+${key}`,
  );
}

export const shortcuts = {
  search: shortcut("K"),
  sidebar: shortcut("\\"),
  sendComment: shortcut("Enter"),
  moveUp: shortcut("↑", "Shift"),
  moveDown: shortcut("↓", "Shift"),
  copy: shortcut("C"),
  duplicate: shortcut("D"),
  delete: platformKeys("⌫", "Del"),
  enter: family === "command" ? "↵" : "Enter",
  extendSelection: platformKeys("⇧ ↑ ↓", "Shift + ↑ ↓"),
  undo: shortcut("Z"),
  bold: shortcut("B"),
  italic: shortcut("I"),
  underline: shortcut("U"),
  strike: shortcut("S", "Shift"),
  numberedListItem: shortcut("7", "Shift"),
  bulletListItem: shortcut("8", "Shift"),
  checkListItem: shortcut("9", "Shift"),
};

export const undoHints =
  family === "unknown"
    ? [
        { label: "Mac", keys: "⌘ Z" },
        { label: "Windows", keys: "Ctrl+Z" },
      ]
    : [{ label: "실행 취소", keys: shortcuts.undo }];
