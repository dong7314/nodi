import { ArrowUpRight } from "lucide-react";
import { homeLayouts, type HomeWritingAction } from "./home-writing";

export function HomeStarters({
  onStart,
}: {
  onStart: (action: HomeWritingAction) => void;
}) {
  return (
    <div
      className="home-starters"
      role="group"
      aria-label="홈 메모 양식"
      onContextMenu={(event) => event.stopPropagation()}
    >
      {homeLayouts.map(({ id, label, sections }) => (
        <button
          type="button"
          key={id}
          aria-label={`${label} 양식으로 시작`}
          onClick={() => onStart(id)}
        >
          <span className="home-paper" aria-hidden="true" data-layout={id}>
            {sections.map(([section, type]) => (
              <span key={section} data-line={type} />
            ))}
          </span>
          {label}
          <ArrowUpRight aria-hidden size={14} />
        </button>
      ))}
    </div>
  );
}
