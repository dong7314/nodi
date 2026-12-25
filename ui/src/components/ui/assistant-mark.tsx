export function AssistantMark({ size = 24 }: { size?: number }) {
  return (
    <svg
      className="assistant-mark"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 6.1 14.8 3.2" />
      <circle cx="15.3" cy="2.8" r="1.8" fill="currentColor" stroke="none" />
      <path d="M12 6.1c6.15 0 8.4 2.9 8.4 8.4 0 4.4-3.2 5.9-8.4 5.9s-8.4-1.5-8.4-5.9c0-5.5 2.25-8.4 8.4-8.4Z" />
      <path d="M1.25 12.7v3m21.5-3v3" strokeWidth={1.85} />
      <g className="assistant-eyes" strokeWidth={2.2}>
        <path d="M8.5 11.9v1.4" />
        <path className="assistant-eye-right" d="M15.5 11.9v1.4" />
      </g>
      <path d="M10.35 15.85q1.65 1.8 3.3 0" strokeWidth={1.55} />
    </svg>
  );
}
