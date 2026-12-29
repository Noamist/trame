import { useEffect, useState } from 'react';
import type { CoverTheme } from '../types';
import { COVER_THEMES } from '../lib/constants';
import { cx } from '../lib/utils';

export function CoverArt({ theme }: { theme: CoverTheme }) {
  const palette = COVER_THEMES[theme];
  const uid = `ca-${theme}`;
  const isNight = palette.dark;
  const orbX = theme === 'aube' ? 72 : theme === 'automne' ? 172 : theme === 'emeraude' ? 82 : 176;
  const orbY = theme === 'aube' ? 108 : theme === 'automne' ? 92 : theme === 'emeraude' ? 82 : 78;

  return (
    <svg
      className="cover-art"
      viewBox="0 0 240 360"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={palette.sky[0]} />
          <stop offset="58%" stopColor={palette.sky[1]} />
          <stop offset="100%" stopColor={palette.sky[2]} />
        </linearGradient>
        <linearGradient id={`${uid}-sea`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={palette.sea[0]} />
          <stop offset="100%" stopColor={palette.sea[1]} />
        </linearGradient>
        <radialGradient id={`${uid}-glow`}>
          <stop offset="0%" stopColor={palette.orb} stopOpacity="0.55" />
          <stop offset="100%" stopColor={palette.orb} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-beam`} x1="1" y1="0.5" x2="0" y2="0.5">
          <stop offset="0%" stopColor={palette.orb} stopOpacity="0.55" />
          <stop offset="100%" stopColor={palette.orb} stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect width="240" height="360" fill={`url(#${uid}-sky)`} />

      {isNight &&
        [
          [24, 34, 1.3],
          [56, 66, 0.8],
          [92, 28, 1],
          [132, 52, 0.7],
          [205, 32, 1.1],
          [222, 74, 0.7],
          [42, 118, 0.6],
          [112, 92, 0.6],
        ].map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill="#FFF3DC" opacity={0.75} />
        ))}

      <circle cx={orbX} cy={orbY} r="64" fill={`url(#${uid}-glow)`} />
      <circle cx={orbX} cy={orbY} r="23" fill={palette.orb} opacity="0.96" />
      <circle cx={orbX - 7} cy={orbY - 5} r="6" fill="#FFFFFF" opacity="0.16" />

      <path
        d="M0 212 C38 196 68 206 104 214 C144 223 190 198 240 208 L240 250 L0 250 Z"
        fill={palette.land}
        opacity="0.55"
      />
      <path
        d="M0 224 C46 214 82 228 124 232 C166 236 200 220 240 228 L240 252 L0 252 Z"
        fill={palette.land}
        opacity="0.85"
      />

      {/* Phare */}
      <g>
        <polygon
          points={`160,150 0,104 0,160 160,155`}
          fill={`url(#${uid}-beam)`}
          opacity={isNight ? 0.95 : 0.55}
        />
        <polygon
          points={`167,150 240,122 240,148 167,155`}
          fill={`url(#${uid}-beam)`}
          opacity={isNight ? 0.7 : 0.35}
          transform="translate(407 0) scale(-1 1)"
        />
        <polygon points="150,236 171,236 166,168 155,168" fill="#EFE5D3" opacity="0.95" />
        <polygon points="153,196 168,196 167,182 154,182" fill={palette.accent} opacity="0.9" />
        <polygon points="155,172 166,172 165,162 156,162" fill={palette.accent} opacity="0.9" />
        <rect x="151" y="161" width="19" height="5" rx="1.5" fill={palette.land} />
        <rect x="154" y="148" width="13" height="13" rx="1" fill={palette.orb} />
        <polygon points="150,148 171,148 160.5,135" fill={palette.land} />
        <path d="M160.5 135 L160.5 125" stroke={palette.land} strokeWidth="2" strokeLinecap="round" />
      </g>

      {/* Mer */}
      <rect x="0" y="236" width="240" height="124" fill={`url(#${uid}-sea)`} />
      <path d="M0 248 C40 244 70 252 110 248 C150 244 196 252 240 246" fill="none" stroke="#FFFFFF" strokeOpacity="0.14" strokeWidth="1.2" />
      <path d="M0 264 C46 260 86 268 130 263 C174 258 206 266 240 262" fill="none" stroke="#FFFFFF" strokeOpacity="0.1" strokeWidth="1" />
      <path d="M0 283 C50 279 92 287 140 282 C182 278 212 285 240 281" fill="none" stroke="#FFFFFF" strokeOpacity="0.08" strokeWidth="1" />
      <ellipse cx="161" cy="258" rx="5" ry="24" fill={palette.orb} opacity="0.16" />

      {/* Côte et lumières du port */}
      <path
        d="M0 360 L0 296 C36 282 72 300 106 316 C144 334 186 332 240 320 L240 360 Z"
        fill={palette.land}
      />
      <g opacity="0.95">
        <rect x="24" y="292" width="4" height="7" rx="1" fill={palette.accent} />
        <rect x="74" y="304" width="4" height="7" rx="1" fill={palette.orb} />
        <rect x="124" y="318" width="4" height="7" rx="1" fill={palette.accent} />
        <rect x="190" y="328" width="4" height="7" rx="1" fill={palette.orb} />
        <circle cx="26" cy="291" r="7" fill={palette.accent} opacity="0.22" />
        <circle cx="76" cy="303" r="7" fill={palette.orb} opacity="0.2" />
        <circle cx="126" cy="317" r="7" fill={palette.accent} opacity="0.22" />
        <circle cx="192" cy="327" r="7" fill={palette.orb} opacity="0.18" />
      </g>
    </svg>
  );
}

interface BookCoverProps {
  title: string;
  genre: string;
  coverTheme: CoverTheme;
  coverImage?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export function BookCover({
  title,
  genre,
  coverTheme,
  coverImage,
  size = 'md',
  className,
}: BookCoverProps) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [coverImage]);

  return (
    <div
      className={cx('book-cover', `book-cover-${size}`, className)}
      role="img"
      aria-label={`Couverture de ${title || 'votre roman'}`}
    >
      {coverImage && !imageFailed ? (
        <img
          className="cover-img"
          src={coverImage}
          alt=""
          draggable={false}
          onError={() => setImageFailed(true)}
        />
      ) : (
        <CoverArt theme={coverTheme} />
      )}
      <span className="cover-tint" aria-hidden="true" />
      <div className="cover-overlay" aria-hidden="true">
        <span className="cover-genre">{genre}</span>
        <span className="cover-title">{title || 'Votre titre'}</span>
        <span className="cover-mark">
          <i />
          Trame
        </span>
      </div>
    </div>
  );
}
