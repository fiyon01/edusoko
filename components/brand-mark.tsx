type BrandMarkProps = {
  compact?: boolean;
  light?: boolean;
};

export function BrandMark({ compact = false, light = false }: BrandMarkProps) {
  return (
    <a
      className={`brand-mark${light ? " brand-mark--light" : ""}`}
      href="/"
      aria-label="EduSoko home"
    >
      <svg
        aria-hidden="true"
        className="brand-mark__symbol"
        viewBox="0 0 48 48"
        fill="none"
      >
        <path d="M5.5 13.5 18.5 9l10 4v24l-10-4-13 4v-23.5Z" fill="#F4A340" />
        <path d="M18.5 9v24" stroke="#102D46" strokeWidth="1.8" strokeLinecap="round" />
        <path d="m28.5 13 9-3v22.5l-9 4.5V13Z" fill="#1E8A68" />
        <path d="M28.5 13v24" stroke="#102D46" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M8 18.5 15.5 16M8 24l7.5-2.5" stroke="#102D46" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M25 38h17l-3.2-12H29" stroke={light ? "#FFFFFF" : "#102D46"} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="32" cy="42" r="2.1" fill="#F4A340" />
        <circle cx="40" cy="42" r="2.1" fill="#F4A340" />
      </svg>
      {!compact && (
        <span className="brand-mark__word">
          Edu<span>Soko</span>
        </span>
      )}
    </a>
  );
}
