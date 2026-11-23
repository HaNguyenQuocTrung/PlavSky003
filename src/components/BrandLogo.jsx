import { Link } from "react-router-dom";

const tones = {
  auto: { body: "var(--plavsky-mark-foreground, #0F172A)", energy: "#9AA3B2", word: "var(--plavsky-word-foreground, #0E2A6E)" },
  navy: { body: "#0E2A6E", energy: "#9AA3B2", word: "#0E2A6E" },
  white: { body: "#FFFFFF", energy: "#9AA3B2", word: "#FFFFFF" },
  mono: { body: "#0E2A6E", energy: "#0E2A6E", word: "#0E2A6E" },
};
export function PlavskyEmblem({ tone = "navy", className = "" }) {
  const color = tones[tone] || tones.navy;
  return (
    <svg
      className={`plavsky-emblem ${className}`}
      viewBox="8 2 100 108"
      role="img"
      aria-label="PlavSky emblem"
    >
      <rect x="24" y="16" width="16" height="88" fill={color.body} />
      <path
        d="M32 24H60A22 22 0 0 1 71 26.95"
        fill="none"
        stroke={color.body}
        strokeWidth="16"
      />
      <path
        d="M79.94 36.7A22 22 0 0 1 60 68H32"
        fill="none"
        stroke={color.body}
        strokeWidth="16"
      />
      <circle cx="60" cy="46" r="5.5" fill={color.energy} />
      <g stroke={color.energy} strokeWidth="4.5">
        <line x1="66.6" y1="39.9" x2="98.3" y2="10.8" />
        <line x1="78" y1="14.8" x2="82" y2="7.9" />
        <line x1="92.6" y1="30.8" x2="99.9" y2="27.4" />
      </g>
    </svg>
  );
}
export function Logo({
  variant = "full",
  tone = "auto",
  className = "",
  link = true,
  to = "/",
}) {
  const content = (
    <span
      className={`plavsky-logo ${variant} ${tone} ${className}`}
      aria-label="PlavSky"
    >
      <PlavskyEmblem tone={tone} />
      {variant !== "icon" && <span className="plavsky-wordmark">PLAVSKY</span>}
    </span>
  );
  return link ? (
    <Link className="plavsky-logo-link" to={to}>
      {content}
    </Link>
  ) : (
    content
  );
}
