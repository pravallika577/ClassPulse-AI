interface LogoProps {
  size?: number;
  className?: string;
}

export function ClassPulseLogo({ size = 34, className = '' }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="10" fill="#6D5BD0" />
      <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="9.25" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
      {/* Pulse waveform forming neural classroom signal */}
      <path
        d="M7 22H12.5L15.8 13.5L20 27L24.2 11.5L27.5 22H33"
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Subtle AI signal nodes */}
      <circle cx="15.8" cy="13.5" r="2" fill="#ECE8FC" />
      <circle cx="24.2" cy="11.5" r="2" fill="#ECE8FC" />
      <circle cx="20" cy="27" r="1.8" fill="#D8D1F8" />
    </svg>
  );
}
