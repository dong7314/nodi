export function FolderGlyph({
  size = 18,
  open = false,
}: {
  size?: number;
  open?: boolean;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 25 22"
      fill="none"
      aria-hidden="true"
      className="folder-glyph"
      data-open={open || undefined}
    >
      <path
        className="folder-glyph-back"
        d="M1 4.25A2.25 2.25 0 0 1 3.25 2h5.1c.89 0 1.47.26 2.05.88L12.3 5h9.45A2.25 2.25 0 0 1 24 7.25V17a2.5 2.5 0 0 1-2.5 2.5h-18A2.5 2.5 0 0 1 1 17z"
        fill="var(--folder-back, #6587be)"
      />
      <rect
        className="folder-glyph-paper"
        x="3.3"
        y="6.7"
        width="18.4"
        height="8.5"
        rx="1.2"
        fill="#fff"
        fillOpacity=".92"
      />
      <path
        className="folder-glyph-front"
        d="M1 10.5c0-1.1.9-2 2-2h19c1.1 0 2 .9 2 2V17a2.5 2.5 0 0 1-2.5 2.5h-18A2.5 2.5 0 0 1 1 17z"
        fill="var(--folder-front, #8ca9da)"
      />
    </svg>
  );
}
