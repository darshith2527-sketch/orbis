import { Gamepad2 } from 'lucide-react';
import { useId } from 'react';

/**
 * The ORBIS mark: a violet ring with a soft glow. Drawn in SVG so it stays
 * crisp at every size and needs no image asset.
 */
export function OrbisLogo({ size = 28 }: { size?: number }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden className="shrink-0">
      <defs>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c4b5fd" />
          <stop offset="0.5" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#5b21b6" />
        </linearGradient>
        <filter id={`${id}-glow`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.2" />
        </filter>
      </defs>
      <circle
        cx="24"
        cy="24"
        r="17"
        fill="none"
        stroke="#8b5cf6"
        strokeWidth="6"
        opacity="0.55"
        filter={`url(#${id}-glow)`}
      />
      <circle cx="24" cy="24" r="17" fill="none" stroke={`url(#${id}-g)`} strokeWidth="5.5" />
    </svg>
  );
}

/** The GitHub mark (Octicons, MIT). */
const GITHUB_PATH =
  'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z';

/**
 * A small square icon for a site. Well-known sites get a recognisable mark;
 * everything else gets its initial on a colour derived from the domain, so the
 * same site always looks the same. No favicons are fetched: that would tell a
 * third party which sites the user visits.
 */
export function SiteIcon({ domain, size = 32 }: { domain: string; size?: number }) {
  const d = domain.toLowerCase();
  const glyph = Math.round(size * 0.55);
  const box = { width: size, height: size };

  if (d === 'google.com' || d.endsWith('.google.com')) {
    return (
      <span style={box} className="grid shrink-0 place-items-center rounded-[28%] bg-white">
        <span
          style={{ fontSize: glyph }}
          className="font-bold leading-none text-[#4285f4] [font-family:Arial,sans-serif]"
        >
          G
        </span>
      </span>
    );
  }
  if (d === 'youtube.com' || d === 'youtu.be') {
    return (
      <span style={box} className="grid shrink-0 place-items-center rounded-[28%] bg-white">
        <svg width={glyph} height={glyph} viewBox="0 0 24 24" aria-hidden>
          <rect x="1" y="4" width="22" height="16" rx="5" fill="#ff0033" />
          <path d="M10 8.5v7l6-3.5z" fill="#fff" />
        </svg>
      </span>
    );
  }
  if (d === 'github.com') {
    return (
      <span style={box} className="grid shrink-0 place-items-center rounded-[28%] bg-white">
        <svg width={glyph} height={glyph} viewBox="0 0 16 16" aria-hidden>
          <path d={GITHUB_PATH} fill="#1f2328" />
        </svg>
      </span>
    );
  }
  if (d === 'notion.so' || d === 'notion.com') {
    return (
      <span style={box} className="grid shrink-0 place-items-center rounded-[28%] bg-white">
        <span
          style={{ width: glyph, height: glyph, fontSize: glyph * 0.75 }}
          className="grid place-items-center rounded-[3px] border-[1.5px] border-black font-serif font-bold leading-none text-black"
        >
          N
        </span>
      </span>
    );
  }
  if (d === 'discord.com' || d === 'discord.gg') {
    return (
      <span style={box} className="grid shrink-0 place-items-center rounded-[28%] bg-[#5865f2]">
        <Gamepad2 size={glyph} className="text-text" aria-hidden />
      </span>
    );
  }

  const hue = [...d].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return (
    <span
      style={{ ...box, background: `hsl(${hue} 45% 32%)`, fontSize: glyph * 0.8 }}
      className="grid shrink-0 place-items-center rounded-[28%] font-semibold uppercase leading-none text-text"
    >
      {d.replace(/^www\./, '').charAt(0) || '?'}
    </span>
  );
}
