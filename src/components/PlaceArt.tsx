import { useEffect, useId, useState, type ReactNode } from 'react';
import type { Place } from '../types';
import { cx } from '../lib/utils';

interface PlaceArtProps {
  place: Pick<Place, 'name' | 'type' | 'color' | 'image'>;
  className?: string;
}

interface Palette {
  base: string;
  pale: string;
  soft: string;
  tint: string;
  mid: string;
  dark: string;
  deep: string;
  cream: string;
  warm: string;
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.trim().replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((char) => char + char).join('') : clean;
  if (/^[0-9a-fA-F]{6}$/.test(full)) {
    return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
  }
  return [59, 100, 136];
}

function mix(from: string, to: string, ratio: number): string {
  const [r1, g1, b1] = parseHex(from);
  const [r2, g2, b2] = parseHex(to);
  const channel = (a: number, b: number) =>
    Math.round(a + (b - a) * ratio)
      .toString(16)
      .padStart(2, '0');
  return `#${channel(r1, r2)}${channel(g1, g2)}${channel(b1, b2)}`;
}

function makePalette(color: string): Palette {
  const cleaned = color.trim();
  const isHex = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cleaned);
  const base = isHex ? (cleaned.startsWith('#') ? cleaned : `#${cleaned}`) : '#3B6488';
  return {
    base,
    pale: mix(base, '#FBF3E4', 0.84),
    soft: mix(base, '#F6EAD6', 0.6),
    tint: mix(base, '#FFF9EE', 0.35),
    mid: mix(base, '#2A2F38', 0.18),
    dark: mix(base, '#141A20', 0.58),
    deep: mix(base, '#0C1116', 0.78),
    cream: '#FBF1DD',
    warm: '#F6D28A',
  };
}

/* -------------------------------------------------------------------------- */
/* Scènes procédurales (viewBox 320 × 200)                                    */
/* -------------------------------------------------------------------------- */

function CityScene({ gid, c }: { gid: (name: string) => string; c: Palette }) {
  return (
    <>
      <circle cx="248" cy="56" r="46" fill={`url(#${gid('glow')})`} />
      <circle cx="248" cy="56" r="15" fill="#FFF1D4" />
      <path
        d="M0 132 C 52 112 96 126 148 116 C 200 106 250 112 320 124 L320 200 L0 200 Z"
        fill={c.tint}
        opacity="0.85"
      />
      {/* skyline lointain */}
      <path
        d="M0 148 L0 128 L26 128 L26 112 L44 112 L44 100 L53 91 L62 100 L62 112 L84 112 L84 132 L104 132 L104 120 L138 120 L138 146 L156 146 L156 118 L162 118 L170 85 L178 118 L184 118 L184 138 L212 138 L212 122 L238 122 L238 134 L262 134 L262 110 L286 110 L286 126 L304 126 L304 142 L320 142 L320 200 L0 200 Z"
        fill={c.mid}
      />
      {/* façades et toits */}
      <path
        d="M0 200 L0 158 L16 158 L16 146 L48 146 L48 158 L70 158 L70 146 L86 146 L86 134 L112 146 L112 170 L136 170 L136 154 L168 154 L168 200 Z"
        fill={c.dark}
      />
      <path
        d="M180 200 L180 162 L202 162 L202 148 L232 148 L232 162 L252 162 L252 150 L272 150 L272 136 L292 150 L292 170 L320 170 L320 200 Z"
        fill={c.dark}
      />
      <rect x="64" y="148" width="9" height="52" fill={c.dark} />
      <path d="M60 148 L68.5 136 L77 148 Z" fill={c.deep} />
      {/* fenêtres allumées */}
      <g fill={c.warm} opacity="0.92">
        <rect x="24" y="164" width="5" height="7" rx="1" />
        <rect x="36" y="164" width="5" height="7" rx="1" />
        <rect x="90" y="158" width="5" height="7" rx="1" />
        <rect x="144" y="164" width="5" height="7" rx="1" />
        <rect x="212" y="168" width="5" height="7" rx="1" />
        <rect x="222" y="168" width="5" height="7" rx="1" />
        <rect x="258" y="162" width="5" height="7" rx="1" />
        <rect x="298" y="178" width="5" height="7" rx="1" />
        <rect x="170" y="96" width="4" height="6" rx="1" />
        <rect x="270" y="120" width="4" height="6" rx="1" />
      </g>
      <path
        d="M0 184 C 48 176 92 190 142 184 C 196 178 250 174 320 184 L320 200 L0 200 Z"
        fill={c.deep}
        opacity="0.88"
      />
      <g fill="none" stroke={c.deep} strokeWidth="1.8" strokeLinecap="round" opacity="0.55">
        <path d="M62 52 q 5 -5 10 0 q 5 -5 10 0" />
        <path d="M92 40 q 4 -4 8 0 q 4 -4 8 0" />
      </g>
    </>
  );
}

function BuildingScene({ gid, c }: { gid: (name: string) => string; c: Palette }) {
  return (
    <>
      <circle cx="252" cy="62" r="52" fill={`url(#${gid('glow')})`} />
      <circle cx="252" cy="62" r="13" fill="#FFF1D4" opacity="0.9" />
      {/* faisceaux */}
      <path d="M164 50 L320 14 L320 70 Z" fill="#FFF0C8" opacity="0.34" />
      <path d="M148 50 L40 34 L40 66 Z" fill="#FFF0C8" opacity="0.16" />
      {/* mer */}
      <path
        d="M0 150 C 40 142 80 154 128 148 C 190 140 250 156 320 146 L320 200 L0 200 Z"
        fill={`url(#${gid('sea')})`}
      />
      <g fill="none" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity="0.38">
        <path d="M196 166 q 9 -5 18 0 q 9 5 18 0" />
        <path d="M252 178 q 8 -4 16 0 q 8 4 16 0" />
        <path d="M206 186 q 7 -4 14 0 q 7 4 14 0" />
        <path d="M28 176 q 8 -4 16 0 q 8 4 16 0" />
      </g>
      {/* falaise */}
      <path d="M0 200 L0 168 C 36 160 72 168 110 160 C 138 154 158 150 176 146 L198 200 Z" fill={c.dark} />
      <path d="M0 200 L0 180 C 40 174 80 182 124 172 L150 200 Z" fill={c.deep} opacity="0.8" />
      {/* tour et lanterne */}
      <path d="M132 154 L140 68 L162 68 L170 154 Z" fill={c.cream} />
      <path d="M136.5 104 L165.5 104 L167 122 L135 122 Z" fill={c.base} />
      <path d="M139 76 L163 76 L163.6 84 L138.4 84 Z" fill={c.base} opacity="0.85" />
      <path d="M158 154 L140 68 L162 68 L170 154 Z" fill={c.deep} opacity="0.14" />
      <rect x="134" y="62" width="34" height="7" rx="2" fill={c.deep} />
      <circle cx="151" cy="55" r="19" fill="#FFE9B5" opacity="0.35" />
      <rect x="141" y="44" width="20" height="18" rx="2" fill="#FBE2A0" />
      <rect x="148.6" y="44" width="4.8" height="18" fill={c.deep} opacity="0.3" />
      <path d="M139 44 L151 29 L163 44 Z" fill={c.deep} />
      <circle cx="151" cy="25" r="2.4" fill={c.deep} />
      <rect x="146" y="136" width="10" height="18" rx="4" fill={c.deep} />
      <rect x="146" y="90" width="7" height="8" rx="3" fill={c.deep} opacity="0.6" />
      <g fill="none" stroke={c.deep} strokeWidth="1.8" strokeLinecap="round" opacity="0.5">
        <path d="M58 66 q 5 -5 10 0 q 5 -5 10 0" />
        <path d="M240 112 q 4 -4 8 0 q 4 -4 8 0" />
      </g>
    </>
  );
}

function NatureScene({ gid, c }: { gid: (name: string) => string; c: Palette }) {
  return (
    <>
      <circle cx="78" cy="54" r="44" fill={`url(#${gid('glow')})`} />
      <circle cx="78" cy="54" r="13" fill="#FFF1D4" />
      <path d="M0 122 C 48 92 100 94 148 112 C 198 130 254 96 320 110 L320 200 L0 200 Z" fill={c.tint} />
      <path
        d="M0 146 C 54 118 112 134 164 142 C 226 152 270 118 320 132 L320 200 L0 200 Z"
        fill={c.mid}
        opacity="0.82"
      />
      <path d="M0 176 C 58 150 128 162 190 172 C 246 180 286 162 320 168 L320 200 L0 200 Z" fill={c.dark} />
      {/* sentier sinueux */}
      <path
        d="M142 200 C 156 184 140 172 154 160 C 168 148 196 150 224 138 C 246 128 258 116 284 112 L290 117 C 266 122 252 134 232 144 C 208 156 180 154 168 164 C 156 174 172 186 172 200 Z"
        fill={c.cream}
        opacity="0.9"
      />
      <path
        d="M190 198 C 196 186 186 178 200 168 C 214 158 240 156 262 146"
        fill="none"
        stroke={c.deep}
        strokeWidth="1.4"
        strokeDasharray="3 5"
        strokeLinecap="round"
        opacity="0.32"
      />
      {/* conifères */}
      <g fill={c.deep}>
        <path d="M262 150 L270 128 L278 150 Z" />
        <path d="M264 140 L270 122 L276 140 Z" />
        <rect x="268.5" y="150" width="3" height="7" />
        <path d="M292 144 L299 124 L306 144 Z" />
        <path d="M294 135 L299 120 L304 135 Z" />
        <rect x="297.5" y="144" width="3" height="6" />
        <path d="M54 150 L63 126 L72 150 Z" />
        <path d="M57 139 L63 119 L69 139 Z" />
        <rect x="61.5" y="150" width="3" height="8" />
        <path d="M98 162 L105 144 L112 162 Z" />
        <rect x="103.5" y="162" width="3" height="6" />
      </g>
      <g fill="none" stroke={c.deep} strokeWidth="1.8" strokeLinecap="round" opacity="0.55">
        <path d="M188 62 q 5 -5 10 0 q 5 -5 10 0" />
        <path d="M218 48 q 4 -4 8 0 q 4 -4 8 0" />
      </g>
    </>
  );
}

function InteriorScene({ gid, c }: { gid: (name: string) => string; c: Palette }) {
  const arch = 'M84 160 L84 86 A 46 46 0 0 1 176 86 L176 160 Z';
  return (
    <>
      <rect width="320" height="200" fill={`url(#${gid('sky')})`} />
      <rect x="0" y="156" width="320" height="44" fill={c.mid} opacity="0.6" />
      <rect x="0" y="154" width="320" height="4" fill={c.deep} opacity="0.5" />
      {/* fenêtre cintrée */}
      <path d={arch} fill={c.cream} />
      <g clipPath={`url(#${gid('arch')})`}>
        <rect x="84" y="38" width="92" height="122" fill={`url(#${gid('view')})`} />
        <circle cx="146" cy="80" r="11" fill="#FFF3D8" />
        <path
          d="M84 132 C 104 118 124 122 140 128 C 156 134 168 124 176 120 L176 160 L84 160 Z"
          fill={c.mid}
          opacity="0.8"
        />
        <path d="M84 148 C 110 138 140 146 176 138 L176 160 L84 160 Z" fill={c.dark} opacity="0.85" />
      </g>
      <path d={arch} fill="none" stroke={c.deep} strokeWidth="5" />
      <path d="M130 47 L130 160 M84 104 L176 104" fill="none" stroke={c.deep} strokeWidth="3" opacity="0.85" />
      <path d="M76 160 L184 160" fill="none" stroke={c.deep} strokeWidth="7" strokeLinecap="round" />
      {/* rayon de lumière */}
      <path d="M96 162 L164 162 L250 200 L150 200 Z" fill="#FFF3D6" opacity="0.34" />
      {/* cadre au mur */}
      <g opacity="0.85">
        <rect x="214" y="58" width="46" height="36" rx="3" fill={c.cream} stroke={c.deep} strokeWidth="3" />
        <path d="M220 84 L233 71 L241 79 L249 66 L254 71 L254 88 L220 88 Z" fill={c.mid} />
      </g>
      {/* table, livres et plante */}
      <rect x="204" y="140" width="100" height="6" rx="3" fill={c.deep} />
      <rect x="216" y="146" width="5" height="54" fill={c.deep} opacity="0.85" />
      <rect x="286" y="146" width="5" height="54" fill={c.deep} opacity="0.85" />
      <rect x="230" y="128" width="46" height="7" rx="1.5" fill={c.base} />
      <rect x="234" y="121" width="36" height="7" rx="1.5" fill={c.deep} opacity="0.82" />
      <rect x="239" y="114" width="26" height="7" rx="1.5" fill={c.mid} />
      <path d="M284 138 L284 118 L294 118 L294 138 Z" fill={c.mid} opacity="0.78" />
      <path d="M284 120 C 275 116 275 107 284 105 C 284 111 284 116 284 120 Z" fill={c.dark} />
      <path d="M294 120 C 303 116 303 107 294 105 C 294 111 294 116 294 120 Z" fill={c.dark} opacity="0.8" />
    </>
  );
}

function CompassScene({ gid, c }: { gid: (name: string) => string; c: Palette }) {
  const ticks = Array.from({ length: 24 }, (_, index) => index * 15);
  const cardinals: Array<{ angle: number; letter: string; x: number; y: number }> = [
    { angle: 0, letter: 'N', x: 160, y: 23 },
    { angle: 90, letter: 'E', x: 246, y: 104.5 },
    { angle: 180, letter: 'S', x: 160, y: 188 },
    { angle: 270, letter: 'O', x: 74, y: 104.5 },
  ];
  return (
    <>
      <circle cx="160" cy="100" r="118" fill={`url(#${gid('glow')})`} />
      <circle cx="160" cy="100" r="92" fill="none" stroke={c.dark} strokeWidth="1.6" opacity="0.32" />
      <circle cx="160" cy="100" r="78" fill="none" stroke={c.dark} strokeWidth="1.2" strokeDasharray="2 6" opacity="0.5" />
      <circle cx="160" cy="100" r="58" fill="none" stroke={c.dark} strokeWidth="1" opacity="0.36" />
      {ticks.map((angle) => (
        <line
          key={angle}
          x1="160"
          y1="14"
          x2="160"
          y2={angle % 45 === 0 ? 23 : 19}
          stroke={c.dark}
          strokeWidth={angle % 45 === 0 ? 1.8 : 1.2}
          strokeLinecap="round"
          opacity="0.45"
          transform={`rotate(${angle} 160 100)`}
        />
      ))}
      <g transform="translate(160 100)">
        {/* pointes secondaires */}
        {[45, 135, 225, 315].map((angle) => (
          <g key={angle} transform={`rotate(${angle})`}>
            <path d="M0 -44 L9 -9 L0 0 Z" fill={c.base} stroke={c.deep} strokeWidth="1" strokeLinejoin="round" />
            <path d="M0 -44 L-9 -9 L0 0 Z" fill={c.tint} stroke={c.deep} strokeWidth="1" strokeLinejoin="round" />
          </g>
        ))}
        {/* pointes cardinales */}
        {[0, 90, 180, 270].map((angle) => (
          <g key={angle} transform={`rotate(${angle})`}>
            <path d="M0 -66 L12 -12 L0 0 Z" fill={c.deep} stroke={c.deep} strokeWidth="1" strokeLinejoin="round" />
            <path d="M0 -66 L-12 -12 L0 0 Z" fill={c.cream} stroke={c.deep} strokeWidth="1" strokeLinejoin="round" />
          </g>
        ))}
        <circle r="7.5" fill={c.cream} stroke={c.deep} strokeWidth="2" />
        <circle r="2.6" fill={c.base} />
      </g>
      {cardinals.map(({ letter, x, y }) => (
        <text
          key={letter}
          x={x}
          y={y}
          textAnchor="middle"
          fill={c.deep}
          fontSize="12"
          fontWeight="700"
          fontFamily="Georgia, 'Times New Roman', serif"
          opacity="0.75"
        >
          {letter}
        </text>
      ))}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Composant                                                                  */
/* -------------------------------------------------------------------------- */

export function PlaceArt({ place, className }: PlaceArtProps) {
  const rawId = useId();
  const prefix = `pa${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;
  const gid = (name: string) => `${prefix}-${name}`;
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [place.image]);

  if (place.image && !imageFailed) {
    return (
      <img
        src={place.image}
        alt=""
        className={cx('place-art', className)}
        loading="lazy"
        draggable={false}
        onError={() => setImageFailed(true)}
      />
    );
  }

  const c = makePalette(place.color);
  const arch = 'M84 160 L84 86 A 46 46 0 0 1 176 86 L176 160 Z';

  let scene: ReactNode;
  switch (place.type) {
    case 'ville':
      scene = <CityScene gid={gid} c={c} />;
      break;
    case 'batiment':
      scene = <BuildingScene gid={gid} c={c} />;
      break;
    case 'nature':
      scene = <NatureScene gid={gid} c={c} />;
      break;
    case 'interieur':
      scene = <InteriorScene gid={gid} c={c} />;
      break;
    default:
      scene = <CompassScene gid={gid} c={c} />;
  }

  return (
    <svg
      className={cx('place-art', `place-art-${place.type}`, className)}
      viewBox="0 0 320 200"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gid('sky')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.pale} />
          <stop offset="0.55" stopColor={c.soft} />
          <stop offset="1" stopColor={c.base} />
        </linearGradient>
        <linearGradient id={gid('sea')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.base} />
          <stop offset="1" stopColor={c.deep} />
        </linearGradient>
        <linearGradient id={gid('view')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F9E6C4" />
          <stop offset="0.62" stopColor={c.soft} />
          <stop offset="1" stopColor={c.base} />
        </linearGradient>
        <radialGradient id={gid('glow')} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#FFF4DA" stopOpacity="0.95" />
          <stop offset="1" stopColor="#FFF4DA" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={gid('fade')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000000" stopOpacity="0" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.22" />
        </linearGradient>
        <pattern id={gid('grain')} width="7" height="7" patternUnits="userSpaceOnUse">
          <circle cx="1.2" cy="1.2" r="0.55" fill="#FFFFFF" fillOpacity="0.26" />
          <circle cx="4.6" cy="4.4" r="0.5" fill="#1A1A1A" fillOpacity="0.09" />
        </pattern>
        <clipPath id={gid('arch')}>
          <path d={arch} />
        </clipPath>
      </defs>

      <rect width="320" height="200" fill={place.type === 'interieur' ? '#F7EFE0' : `url(#${gid('sky')})`} />
      {scene}
      <rect width="320" height="200" fill={`url(#${gid('grain')})`} />
      <rect width="320" height="200" fill={`url(#${gid('fade')})`} />
    </svg>
  );
}
