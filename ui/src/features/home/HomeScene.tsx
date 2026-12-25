// A small line drawing that shares the page's ink and paper in both themes.
export function HomeScene() {
  return (
    <svg
      viewBox="0 0 268 96"
      className="home-scene"
      aria-hidden="true"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="193" cy="38" r="16" fill="var(--sun)" />
      <path
        fill="var(--distant)"
        d="M31 70q17-7 29-6 15 1 26-6 14-8 27-1l31 13zm115 0 40-13q13-5 21 0l16 6q10 4 30 7z"
      />
      <path
        fill="var(--coast)"
        d="M153 70q12-2 21-6 8-3 16-3 6 0 20-6 9-3 14 2l13 8 19 5z"
      />
      <g stroke="var(--ink)" strokeWidth="1.35">
        <path
          d="m206 58 2-14h6l2 13m-8-13v-5h6v5m-7-5 4-4 4 4m-4-4v-2m-5 11h10"
          fill="var(--nd-bg)"
        />
        <path d="M211 41v1m0 6v1m0 4v2M219 56q4-3 7 1l5 4M59 43q4-2 7 2 0-4 5-5m5-10q4 0 6 3 1-4 5-5m63 9q4-1 6 3 1-4 5-4" />
      </g>
      <g stroke="var(--water)" strokeWidth="1.5">
        <path d="M3 70h10m7 0h59m11 0h59m5 0h91m7 0h9M38 78h37m-49 0h4m118 0h23m32-2h26m-78 8h9m13-2h22m-129 4h13m8 2h25m18 0h10" />
      </g>
      <g stroke="var(--ink)" strokeWidth="1.7">
        <path d="M107 20v49m-3-43L82 64h22Z" fill="var(--nd-bg)" />
        <path d="m111 27 23 35-23 2Z" fill="var(--sail)" />
        <path d="M111 27q1 23 12 36l-12 1Z" fill="var(--shade)" stroke="none" />
        <path d="m107 19 13 4-13 2zM79 69l61-1-9 9H89Z" fill="var(--shade)" />
        <path d="M80 69h59l-3 3H84Z" stroke="none" fill="var(--sail)" />
        <path
          d="M86 78q6-3 11 0t11 0q6-3 11 0t11 0q5-3 10 0"
          fill="var(--nd-bg)"
        />
      </g>
      <path d="M94 83h33m-28 5h9" stroke="var(--water)" strokeWidth="2" />
    </svg>
  );
}
