import { ChevronDown } from "lucide-react";

type HomeMoreProps = {
  count: number;
  step: number;
  visible: number;
  onChange: (next: number) => void;
};

export function HomeMore({ count, step, visible, onChange }: HomeMoreProps) {
  if (count <= step) return null;
  const more = visible < count;
  return (
    <button
      className="home-more"
      type="button"
      aria-expanded={visible > step}
      onClick={(event) => {
        const list = event.currentTarget.previousElementSibling;
        const viewport = list?.parentElement;
        const keyboard = event.detail === 0;
        onChange(more ? visible + step : step);
        // Keep the first newly revealed entry in view, including in short panels.
        requestAnimationFrame(() => {
          if (!list?.isConnected || !viewport) return;
          const row = list.children[more ? visible : 0];
          if (!(row instanceof HTMLElement)) return;
          const reduceMotion = window.matchMedia(
            "(prefers-reduced-motion: reduce)",
          ).matches;
          viewport.scrollTo({
            top: more
              ? viewport.scrollTop +
                row.getBoundingClientRect().top -
                viewport.getBoundingClientRect().top -
                parseFloat(getComputedStyle(viewport).scrollPaddingTop)
              : 0,
            behavior: reduceMotion || keyboard ? "instant" : "smooth",
          });
          if (keyboard) row.focus({ preventScroll: true });
        });
      }}
    >
      {more ? "더 보기" : "접기"}
      <ChevronDown className={more ? "" : "is-open"} size={14} />
    </button>
  );
}
