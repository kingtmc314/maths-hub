export function ModuleIcon({ name, className = 'h-[18px] w-[18px]' }) {
  const common = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  };
  switch (name) {
    case 'circle':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...common}>
          <circle cx="12" cy="12" r="8.2" />
          <path d="M12 12 18 8.2" />
          <circle cx="18" cy="8.2" r="1.6" fill="currentColor" stroke="none" />
          <path d="M12 12v5.4M12 17.4h-3" strokeDasharray="2 2" />
        </svg>
      );
    case 'wave':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...common}>
          <path d="M2.5 12c2.4-6 4.4-6 6.8 0s4.4 6 6.8 0 4.4-6 5.4-3" />
          <path d="M2.5 19h19" strokeDasharray="2 3" opacity="0.5" />
          <path d="M6 5.5v13" strokeDasharray="2 3" opacity="0.45" />
        </svg>
      );
    case 'triangle':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...common}>
          <path d="M3 20h18M3 20V4" opacity="0.45" />
          <path d="M3 20 20 20 20 9.5 3 20Z" />
          <path d="M3 20 13.5 13.2 20 9.5" />
          <path d="M13.5 13.2v6.8" strokeDasharray="2 2" />
          <path d="M6.6 20a3.6 3.6 0 0 0 1-2.4M3 16.4a3.6 3.6 0 0 0 2.4 1" opacity="0.7" />
        </svg>
      );
    case 'superpose':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...common}>
          <path d="M2 9c3-5 5-5 8 0s5 5 8 0" opacity="0.55" />
          <path d="M2 15c3 5 5 5 8 0s5-5 8 0" opacity="0.55" />
          <path d="M2 12c1.5-3 3.5-3 5 0s3.5 3 5 0 3.5-3 5 0 3.5 3 5 0" strokeWidth="1.9" />
        </svg>
      );
    case 'limit':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...common}>
          <path d="M3 20h18M3 20V4" opacity="0.45" />
          <path d="M3 20 20.5 4" opacity="0.8" />
          <path d="M3 20a17 17 0 0 1 17-17" />
          <path d="M20.5 20V4" opacity="0.55" strokeDasharray="2 2" />
          <path d="M3 20 20.5 4" />
        </svg>
      );
    case 'exam':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...common}>
          <rect x="4.5" y="3.5" width="15" height="17" rx="2" />
          <path d="M8 8h8M8 12h5M8 16h3" />
          <path d="M15.5 15.5 18 18l3-3.6" strokeWidth="1.7" />
        </svg>
      );
    default:
      return null;
  }
}

export function BrandMark({ className = 'h-9 w-9' }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect width="40" height="40" rx="10" fill="#0F2027" />
      <circle cx="20" cy="20" r="11.5" fill="none" stroke="#0E7C7B" strokeWidth="1.8" />
      <path d="M20 20 29.5 13.4" stroke="#F7F6F2" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M20 20v6.6M20 26.6h-4.6" stroke="#8B9AA0" strokeWidth="1.2" strokeDasharray="1.8 1.8" />
      <circle cx="29.5" cy="13.4" r="2.2" fill="#E4572E" />
      <circle cx="20" cy="20" r="1.3" fill="#F7F6F2" />
    </svg>
  );
}
