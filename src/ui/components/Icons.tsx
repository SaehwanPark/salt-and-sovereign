interface IconProps {
  readonly className?: string;
}

export function AnchorIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="5" r="2.5" />
      <path d="M12 7.5V21" />
      <path d="M5 13H2a10 10 0 0 0 20 0h-3" />
      <path d="M8.5 10h7" />
    </svg>
  );
}

export function CoinIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M14.5 9a3 3 0 0 0-5 1.5c0 2.2 5 1.6 5 3.8a3 3 0 0 1-5.2 1.7" />
      <path d="M12 6.5v11" />
    </svg>
  );
}

export function ShipIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 17l2 3h12l2-3H4Z" />
      <path d="M12 4v13" />
      <path d="M12 5l6 9h-6" />
      <path d="M12 7l-5 7h5" />
    </svg>
  );
}

export function CrateIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
      <path d="m3.3 7 8.7 5 8.7-5" />
      <path d="M12 22V12" />
    </svg>
  );
}

export function CompassIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9.5" />
      <polygon points="15.8 8.2 13.7 13.7 8.2 15.8 10.3 10.3 15.8 8.2" fill="currentColor" fillOpacity="0.25" />
    </svg>
  );
}

export function SaveIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z" />
      <polyline points="17 21 17 13 7 13 7 21" />
      <polyline points="7 3 7 8 15 8" />
    </svg>
  );
}

export function VolumeIcon({ muted, className = 'w-4 h-4' }: IconProps & { readonly muted: boolean }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      {muted ? (
        <>
          <line x1="22" y1="9" x2="16" y2="15" />
          <line x1="16" y1="9" x2="22" y2="15" />
        </>
      ) : (
        <>
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          <path d="M19 5a9.5 9.5 0 0 1 0 14" />
        </>
      )}
    </svg>
  );
}

export function HelpIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9.5" />
      <path d="M9.5 9a2.5 2.5 0 0 1 4.9.8c0 1.7-2.4 2.1-2.4 3.7" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

export function WheatIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22V8" />
      <path d="M12 12c-3.5 0-6-2.5-6-6 3.5 0 6 2.5 6 6Z" />
      <path d="M12 12c3.5 0 6-2.5 6-6-3.5 0-6 2.5-6 6Z" />
      <path d="M12 18c-3 0-5-2-5-5 3 0 5 2 5 5Z" />
      <path d="M12 18c3 0 5-2 5-5-3 0-5 2-5 5Z" />
    </svg>
  );
}

export function DropIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2.7 6.3 9a8 8 0 1 0 11.4 0L12 2.7Z" />
    </svg>
  );
}

export function HammerIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m14.5 12.5-8 8a2.1 2.1 0 0 1-3-3l8-8" />
      <path d="M16 16l6-6-4-4-6 6" />
      <path d="m12 4 4-2 4 4-2 4" />
    </svg>
  );
}

export function BookIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
    </svg>
  );
}

export function GobletIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 22h8" />
      <path d="M12 15v7" />
      <path d="M6 3h12l-1 6a5 5 0 0 1-10 0L6 3Z" />
      <path d="M7.5 7h9" />
    </svg>
  );
}

export function FlagIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1Z" />
      <line x1="4" y1="22" x2="4" y2="15" />
    </svg>
  );
}

export function CrownIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18Z" />
    </svg>
  );
}

export function OfficerPortrait({
  initials,
  tone,
  isHistorical,
  className = 'w-11 h-11',
}: {
  readonly initials: string;
  readonly tone: string;
  readonly isHistorical: boolean;
  readonly className?: string;
}) {
  // Unified classical sepia medallion frame for visual consistency across all characters.
  return (
    <div
      className={`rounded-lg border-2 ${
        isHistorical ? 'border-[#c89f52]' : 'border-[#8a6d3b]/70'
      } flex items-center justify-center shrink-0 relative overflow-hidden shadow-inner ${className}`}
      style={{
        background: `radial-gradient(circle at 35% 30%, ${tone}, #1c150c 90%)`,
        filter: 'sepia(0.22) contrast(1.06)',
      }}
    >
      <div className="absolute inset-0.5 rounded border border-[#f5ebd4]/20 pointer-events-none" />
      <span className="font-display font-bold text-sm text-[#f7ecd3] tracking-wider drop-shadow">
        {initials}
      </span>
    </div>
  );
}

export function GoodGlyph({ icon, className = 'w-5 h-5' }: { readonly icon: string; readonly className?: string }) {
  const palette: Readonly<Record<string, { bg: string; fg: string; label: string }>> = {
    salt: { bg: '#e8eef0', fg: '#395566', label: 'S' },
    grain: { bg: '#f0dfac', fg: '#85601d', label: 'G' },
    timber: { bg: '#d8c0a0', fg: '#613c1b', label: 'T' },
    olive_oil: { bg: '#dce0a8', fg: '#53611d', label: 'O' },
    wine: { bg: '#e6c2c7', fg: '#7a1f32', label: 'W' },
    glass: { bg: '#cbe7eb', fg: '#1e6473', label: 'Gl' },
    silk: { bg: '#e5d4eb', fg: '#5e2f73', label: 'Sk' },
    spices: { bg: '#f2ccb2', fg: '#8a3916', label: 'Sp' },
  };
  const style = palette[icon] ?? { bg: '#e5d7bd', fg: '#4a3820', label: '?' };
  return (
    <span
      className={`inline-flex items-center justify-center rounded border border-[#7c6137]/40 font-display text-[10px] font-bold shrink-0 ${className}`}
      style={{ backgroundColor: style.bg, color: style.fg }}
    >
      {style.label}
    </span>
  );
}
