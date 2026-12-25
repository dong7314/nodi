import { useReducedMotion } from "@mantine/hooks";
import { useLayoutEffect, useState } from "react";
import { coverSource, coverStyle, type CoverTheme } from "./covers";

type Frame = { cover: CoverTheme; position?: number; id: number };
type Props = {
  cover: CoverTheme;
  position?: number;
  variant: "cover" | "preview-cover" | "appearance-art";
  motion?: boolean;
};

export function CoverSurface({ cover, position, variant, motion }: Props) {
  const thumbnail = variant === "appearance-art";
  const reduced = useReducedMotion(undefined, {
    getInitialValueInEffect: false,
  });
  const play = motion && !reduced;
  const [frames, setFrames] = useState<Frame[]>([{ cover, position, id: 0 }]);
  const base = frames[0];
  const last = frames[frames.length - 1];

  useLayoutEffect(() => {
    if (reduced || cover === "none") {
      if (last.id || last.cover !== cover || last.position !== position)
        setFrames([{ cover, position, id: 0 }]);
      return;
    }
    if (last.cover === cover) {
      // Cropping is direct manipulation, never queue a fade for a slider tick.
      if (last.position !== position)
        setFrames((items) =>
          items.map((item) =>
            item.id === last.id ? { ...item, position } : item,
          ),
        );
      return;
    }

    let cancelled = false;
    const show = () => {
      if (cancelled) return;
      const frame = { cover, position, id: last.id + 1 };
      setFrames((items) => [...items, frame]);
    };
    const source = coverSource(cover, thumbnail, play);
    if (source) {
      const image = new Image();
      image.src = source;
      // Keep the last loaded surface until this image can actually be painted.
      image.decode().then(show, () => {
        if (!cancelled) setFrames([{ cover, position, id: 0 }]);
      });
    } else {
      show();
    }
    return () => {
      cancelled = true;
    };
  }, [
    cover,
    position,
    thumbnail,
    play,
    reduced,
    last.cover,
    last.id,
    last.position,
  ]);

  if (cover === "none") return null;
  const style = (frame: Frame) =>
    coverStyle(frame.cover, thumbnail, frame.position, play);
  return (
    <div
      className={thumbnail ? variant : `${variant} cover--${cover}`}
      style={style(base)}
      aria-hidden="true"
      data-reveal={base.cover === "none" || undefined}
    >
      {/* New frames blend over the current composite, even when interrupted.
          Once opaque, a frame can replace everything underneath it. */}
      {frames.slice(1).map((frame) => (
        <span
          key={frame.id}
          className="cover-fade"
          style={style(frame)}
          onAnimationEnd={() => {
            setFrames((items) => items.filter((item) => item.id >= frame.id));
          }}
        />
      ))}
    </div>
  );
}
