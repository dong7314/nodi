import { Check, Moon, Sun } from "lucide-react";
import { SettingsContentHeader } from "./SettingsContentHeader";

function ThemePreview({ mode }: { mode: "light" | "dark" }) {
  return (
    <svg
      aria-hidden="true"
      className={`theme-sample is-${mode}`}
      viewBox="0 0 204 112"
      fill="currentColor"
    >
      <rect width="58" height="112" opacity=".055" />
      <path d="M58 0V112M58 20H204" stroke="currentColor" opacity=".1" />
      <rect x="9" y="8" width="8" height="8" rx="2" fill="var(--sample-accent)" />
      <rect x="21" y="10" width="20" height="4" rx="2" opacity=".7" />
      <rect x="6" y="24" width="46" height="12" rx="3" fill="var(--sample-accent)" opacity=".16" />
      <rect x="11" y="28" width="30" height="4" rx="2" fill="var(--sample-accent)" />
      <rect x="11" y="43" width="24" height="4" rx="2" opacity=".25" />
      <rect x="11" y="57" width="31" height="4" rx="2" opacity=".25" />
      <rect x="68" y="9" width="32" height="3" rx="1.5" opacity=".3" />
      <circle cx="193" cy="10" r="4" fill="var(--sample-accent)" opacity=".75" />
      <rect x="78" y="37" width="50" height="8" rx="2" opacity=".86" />
      <rect x="78" y="56" width="108" height="4" rx="2" opacity=".26" />
      <rect x="78" y="68" width="98" height="4" rx="2" opacity=".26" />
      <rect x="78" y="80" width="62" height="4" rx="2" opacity=".26" />
    </svg>
  );
}

export function ThemeSettings({
  theme,
  onThemeChange,
}: {
  theme: "light" | "dark";
  onThemeChange: (theme: "light" | "dark") => void;
}) {
  return (
    <>
      <SettingsContentHeader title="테마 설정" />
      <section className="workspace-settings-section">
        <div className="workspace-theme-options">
          <button
            type="button"
            className={theme === "light" ? "is-selected" : ""}
            aria-pressed={theme === "light"}
            onClick={() => onThemeChange("light")}
          >
            <ThemePreview mode="light" />
            <span>
              <Sun size={16} />
              <strong>라이트</strong>
              <small className="settings-assistive">밝고 선명한 기본 화면</small>
            </span>
            {theme === "light" && <Check size={14} />}
          </button>
          <button
            type="button"
            className={theme === "dark" ? "is-selected" : ""}
            aria-pressed={theme === "dark"}
            onClick={() => onThemeChange("dark")}
          >
            <ThemePreview mode="dark" />
            <span>
              <Moon size={16} />
              <strong>다크</strong>
              <small className="settings-assistive">눈의 피로를 줄인 어두운 화면</small>
            </span>
            {theme === "dark" && <Check size={14} />}
          </button>
        </div>
      </section>
    </>
  );
}
