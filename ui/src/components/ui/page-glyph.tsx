import type { CSSProperties } from "react";
import { lineIcon } from "../../features/page-settings/line-icons";

export function PageGlyph({
  icon,
  size = 18,
}: {
  icon?: string;
  size?: number;
}) {
  const symbol = lineIcon(icon);
  if (symbol) {
    return (
      <symbol.Glyph
        className="page-line-glyph"
        size={size}
        aria-hidden
        style={
          {
            "--symbol-ink": symbol.color[2],
            "--symbol-ink-dark": symbol.color[3],
          } as CSSProperties
        }
      />
    );
  }
  if (
    typeof icon === "string" &&
    icon &&
    !icon.startsWith("line:") &&
    icon !== "📄" &&
    icon !== "✦"
  ) {
    // Emoji occupy more of the font box than the artwork in the SVG.
    const fontSize = Math.round(size * 0.8);
    return (
      <span
        className="nav-emoji"
        style={{ width: size, height: size, fontSize }}
        aria-hidden="true"
      >
        {icon}
      </span>
    );
  }

  return (
    <svg
      className="page-glyph"
      width={size}
      height={size}
      viewBox="0 0 18 18"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 1h7l5 5v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2Z"
        fill="var(--page-paper, #989a9c)"
      />
      <path
        d="M11 1v3.5A1.5 1.5 0 0 0 12.5 6H16Z"
        fill="var(--page-fold, #636669)"
      />
      <path
        d="M5.5 6.5H8M5.5 9.5h7M5.5 12.5H10"
        stroke="#fff"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
    </svg>
  );
}
