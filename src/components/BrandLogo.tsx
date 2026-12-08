export function BrandLogo({ className = "brand-logo-svg" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="6"
        y="6"
        width="116"
        height="116"
        rx="10"
        fill="var(--bg)"
        stroke="var(--seal)"
        strokeWidth="5.5"
      />
      <rect
        x="14"
        y="14"
        width="100"
        height="100"
        rx="5"
        fill="none"
        stroke="var(--gold)"
        strokeWidth="1.4"
        strokeOpacity="0.55"
      />
      <rect x="25" y="25" width="35" height="35" rx="4" fill="var(--ink)" />
      <rect x="33" y="33" width="10" height="10" rx="1.5" fill="var(--bg)" fillOpacity="0.22" />
      <rect x="25" y="68" width="35" height="35" rx="4" fill="var(--ink)" />
      <path
        d="M34 86h17M34 93h11"
        stroke="var(--bg)"
        strokeWidth="2.8"
        strokeLinecap="square"
        strokeOpacity="0.72"
      />
      <rect
        x="68"
        y="68"
        width="35"
        height="35"
        rx="4"
        fill="var(--gold)"
        fillOpacity="0.16"
        stroke="var(--gold)"
        strokeWidth="2.8"
      />
      <path
        d="M77.5 85.5l5.5 5.5 11.5-12"
        fill="none"
        stroke="var(--gold-deep)"
        strokeWidth="3.8"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <g className="brand-logo-tile" transform="translate(2, -2)">
        <rect x="68" y="25" width="35" height="35" rx="4" fill="var(--seal)" />
        <path
          d="M85.5 33v13M79.5 41.5l6 6 6-6M78.5 52.5h14"
          fill="none"
          stroke="var(--seal-ink)"
          strokeWidth="3.2"
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
      </g>
    </svg>
  );
}
