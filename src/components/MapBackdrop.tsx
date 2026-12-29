import type { MapTheme } from '../types';

/* -------------------------------------------------------------------------- */
/* Fonds de carte décoratifs                                                   */
/* -------------------------------------------------------------------------- */

/** Dessin de fond d'une carte, adapté au thème choisi. Purement décoratif. */
export function MapBackdrop({ theme }: { theme: MapTheme }) {
  return (
    <svg
      className={`place-map-bg map-bg-${theme}`}
      viewBox="0 0 1000 600"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {theme === 'cote' && <CoteArt />}
      {theme === 'campagne' && <CampagneArt />}
      {theme === 'ville' && <VilleArt />}
      {theme === 'interieur' && <InterieurArt />}
      {theme === 'parchemin' && <ParcheminArt />}
    </svg>
  );
}

function CoteArt() {
  return (
    <>
      <defs>
        <linearGradient id="place-map-sea" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#dfeaeb" stopOpacity="0.85" />
          <stop offset="1" stopColor="#c3d6d9" stopOpacity="0.75" />
        </linearGradient>
      </defs>
      {/* mer */}
      <path
        d="M500 600 C 548 552 534 512 600 476 C 686 428 744 454 808 400 C 872 346 896 300 1000 268 L1000 600 Z"
        fill="url(#place-map-sea)"
      />
      <path
        d="M500 600 C 548 552 534 512 600 476 C 686 428 744 454 808 400 C 872 346 896 300 1000 268"
        fill="none"
        stroke="#a9c1c3"
        strokeWidth="2.5"
        opacity="0.8"
      />
      <g fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" opacity="0.6">
        <path d="M742 548 C 762 536 782 536 802 548" />
        <path d="M820 512 C 838 501 856 501 874 512" />
        <path d="M878 552 C 894 543 910 543 926 552" />
        <path d="M904 356 C 920 348 936 348 952 356" />
        <path d="M646 452 C 662 444 678 444 694 452" />
      </g>
      {/* courbes de niveau */}
      <g fill="none" stroke="#d6c6a9" strokeWidth="2" opacity="0.8">
        <path d="M80 150 C 140 68 296 58 376 118 C 448 172 418 262 318 282 C 218 302 70 250 80 150 Z" />
        <path d="M124 154 C 172 98 286 94 342 138 C 394 178 366 234 298 248 C 218 264 116 226 124 154 Z" />
        <path d="M486 112 C 548 60 672 66 724 120 C 768 166 738 230 648 242 C 556 254 444 190 486 112 Z" />
        <path d="M530 118 C 580 82 654 88 686 126 C 716 160 692 204 626 212 C 558 220 498 168 530 118 Z" />
        <path d="M40 452 C 90 396 190 400 236 446 C 276 486 252 542 178 554 C 102 566 0 522 40 452 Z" />
        <path d="M392 348 C 440 300 536 302 576 346 C 612 386 588 436 518 446 C 448 456 352 408 392 348 Z" />
        <path d="M424 350 C 462 320 520 322 544 350 C 568 378 550 410 506 416 C 458 422 396 388 424 350 Z" />
      </g>
      {/* chemins pointillés */}
      <g fill="none" stroke="#bcab8e" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 12" opacity="0.9">
        <path d="M52 336 C 190 300 280 356 420 318 C 520 290 560 218 664 190" />
        <path d="M132 520 C 256 468 328 500 448 440 C 540 394 562 342 606 318" />
        <path d="M236 96 C 300 180 260 250 344 320 C 420 384 520 400 640 420" />
      </g>
      {/* petits massifs */}
      <g fill="none" stroke="#c9b795" strokeWidth="2.2" strokeLinecap="round" opacity="0.75">
        <path d="M700 300 L722 276 L742 300" />
        <path d="M722 300 L744 270 L768 300" />
        <path d="M232 150 L252 128 L270 150" />
        <path d="M252 150 L272 124 L294 150" />
      </g>
    </>
  );
}

const CAMPAIGN_TREES: Array<[number, number, number]> = [
  [540, 74, 9], [566, 68, 7], [594, 64, 10], [626, 58, 7], [662, 52, 9], [704, 46, 8], [740, 40, 10], [780, 48, 7],
  [804, 72, 9], [826, 100, 8], [846, 134, 9], [672, 246, 8], [704, 262, 9], [736, 280, 7], [756, 318, 9],
  [780, 356, 8], [512, 82, 8], [528, 112, 7], [548, 146, 9], [92, 166, 8], [112, 194, 9], [132, 228, 7],
  [152, 258, 9], [176, 286, 8], [100, 398, 9], [124, 440, 8], [150, 492, 9], [820, 420, 8], [846, 458, 9],
  [880, 500, 8], [906, 536, 7], [864, 372, 8],
];

function CampagneArt() {
  return (
    <>
      <defs>
        <linearGradient id="place-map-river" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d3e3e4" stopOpacity="0.9" />
          <stop offset="1" stopColor="#bdd4d8" stopOpacity="0.85" />
        </linearGradient>
      </defs>
      {/* champs */}
      <g opacity="0.85">
        <path d="M520 54 L764 26 L858 166 L636 214 Z" fill="#e7e2c0" stroke="#c9bf95" strokeWidth="2" strokeDasharray="5 7" />
        <path d="M646 226 L866 178 L966 334 L770 384 Z" fill="#d6e2c5" stroke="#a9bd9b" strokeWidth="2" strokeDasharray="5 7" />
        <path d="M772 394 L968 342 L1016 500 L862 548 Z" fill="#efe1bf" stroke="#cdb98e" strokeWidth="2" strokeDasharray="5 7" />
        <path d="M64 356 L280 326 L362 456 L140 524 Z" fill="#e4e1c2" stroke="#c4ba92" strokeWidth="2" strokeDasharray="5 7" />
        <path d="M300 62 L478 80 L500 240 L320 228 Z" fill="#dbe5ce" stroke="#a9bd9b" strokeWidth="2" strokeDasharray="5 7" />
        <path d="M52 140 L240 108 L268 268 L86 292 Z" fill="#f0e8cf" stroke="#cdb98e" strokeWidth="2" strokeDasharray="5 7" />
      </g>
      {/* haies */}
      <g fill="none" stroke="#8ea783" strokeWidth="4" strokeLinecap="round" opacity="0.7">
        <path d="M520 54 L764 26" />
        <path d="M636 214 L858 166" />
        <path d="M646 226 L770 384" />
        <path d="M300 62 L320 228" />
        <path d="M64 356 L140 524" />
      </g>
      {/* arbres */}
      <g fill="#a9c19a" opacity="0.8">
        {CAMPAIGN_TREES.map(([cx, cy, r], index) => (
          <circle key={index} cx={cx} cy={cy} r={r} />
        ))}
      </g>
      {/* rivière */}
      <path
        d="M150 -20 C 200 80 130 150 232 236 C 332 320 316 396 424 466 C 508 520 566 556 618 620 L 712 620 C 644 540 566 512 506 458 C 410 394 414 330 322 252 C 236 178 270 84 232 -20 Z"
        fill="url(#place-map-river)"
      />
      <path
        d="M150 -20 C 200 80 130 150 232 236 C 332 320 316 396 424 466"
        fill="none"
        stroke="#f7f4ea"
        strokeWidth="3"
        opacity="0.7"
        strokeLinecap="round"
      />
      {/* ponts */}
      <g stroke="#b7a17c" strokeWidth="6" strokeLinecap="round">
        <path d="M168 142 L262 128" />
        <path d="M330 356 L438 380" />
      </g>
      {/* chemins */}
      <g fill="none" stroke="#bfa987" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 12" opacity="0.85">
        <path d="M300 250 C 420 280 500 250 646 226 C 760 236 860 300 940 420" />
        <path d="M362 456 C 480 470 560 430 660 470 C 740 500 800 540 840 580" />
        <path d="M700 50 C 680 150 720 240 646 226" />
      </g>
    </>
  );
}

function VilleArt() {
  const blocks: Array<{ x: number; y: number; w: number; h: number }> = [];
  for (let row = 0; row < 7; row += 1) {
    for (let col = 0; col < 10; col += 1) {
      const x = col * 122 - 90 + (row % 2 === 0 ? 0 : 26);
      const y = row * 100 - 70;
      const w = 98 - ((col + row) % 3) * 10;
      const h = 76 - ((col * 2 + row) % 3) * 8;
      // On laisse la place au fleuve à droite et au square plus bas.
      if (x > 800 && row > 0 && row < 6) continue;
      if (row === 4 && (col === 2 || col === 3)) continue;
      blocks.push({ x, y, w, h });
    }
  }
  return (
    <>
      <defs>
        <linearGradient id="place-map-city-river" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#d5e4e6" stopOpacity="0.95" />
          <stop offset="1" stopColor="#bdd3d8" stopOpacity="0.9" />
        </linearGradient>
      </defs>
      {/* avenue principale */}
      <path
        d="M-20 250 C 240 220 420 330 660 280 C 820 244 920 290 1020 250"
        fill="none"
        stroke="#f9f4e9"
        strokeWidth="42"
        opacity="0.85"
      />
      <path
        d="M-20 250 C 240 220 420 330 660 280 C 820 244 920 290 1020 250"
        fill="none"
        stroke="#d8cbb4"
        strokeWidth="2.5"
        strokeDasharray="10 12"
        opacity="0.9"
      />
      {/* îlots */}
      <g transform="rotate(-8 500 300)">
        {blocks.map((block, index) => (
          <rect
            key={index}
            x={block.x}
            y={block.y}
            width={block.w}
            height={block.h}
            rx="7"
            fill={['#eadfca', '#efe6d4', '#e4d6bf', '#f2e9d9'][index % 4]}
            stroke="#c9b99c"
            strokeWidth="2"
          />
        ))}
        {/* square arboré */}
        <rect x="146" y="338" width="230" height="82" rx="14" fill="#d6e1c6" stroke="#a9ba95" strokeWidth="2" />
        {[176, 208, 240, 272, 304, 336].map((cx, index) => (
          <g key={cx}>
            <circle cx={cx} cy={index % 2 === 0 ? 362 : 394} r="10" fill="#a9c29b" />
            <circle cx={cx + 12} cy={index % 2 === 0 ? 394 : 364} r="8" fill="#b9cfa9" />
          </g>
        ))}
      </g>
      {/* fleuve */}
      <path
        d="M842 -20 C 790 90 880 160 836 270 C 800 360 872 430 840 520 C 826 560 840 590 850 620 L 1020 620 L 1020 -20 Z"
        fill="url(#place-map-city-river)"
      />
      <path
        d="M842 -20 C 790 90 880 160 836 270 C 800 360 872 430 840 520"
        fill="none"
        stroke="#f7f4ea"
        strokeWidth="3"
        opacity="0.7"
      />
      {/* ponts */}
      <g stroke="#b7a17c" strokeWidth="8" strokeLinecap="round">
        <path d="M796 146 L888 140" />
        <path d="M796 440 L872 448" />
      </g>
      {/* arbres des quais */}
      <g fill="#a9c29b" opacity="0.85">
        <circle cx="786" cy="66" r="9" />
        <circle cx="768" cy="196" r="10" />
        <circle cx="800" cy="238" r="8" />
        <circle cx="760" cy="330" r="9" />
        <circle cx="778" cy="512" r="10" />
        <circle cx="742" cy="552" r="8" />
      </g>
    </>
  );
}

function InterieurArt() {
  const wall = '#b6a486';
  return (
    <>
      {/* sols des pièces */}
      <rect x="74" y="54" width="852" height="496" fill="#f6efdf" />
      <rect x="74" y="54" width="300" height="200" fill="#f1e7d3" />
      <rect x="374" y="54" width="322" height="280" fill="#f5ecda" />
      <rect x="696" y="54" width="230" height="300" fill="#efe4cf" />
      <rect x="74" y="254" width="300" height="296" fill="#f4ebd8" />
      <rect x="374" y="334" width="322" height="216" fill="#f0e6d2" />
      <rect x="696" y="354" width="230" height="196" fill="#f4ecdb" />
      {/* murs et cloisons */}
      <g fill="none" stroke={wall} strokeLinecap="square">
        <rect x="74" y="54" width="852" height="496" strokeWidth="13" />
        <path d="M374 54 L374 196 M374 260 L374 550" strokeWidth="9" />
        <path d="M74 254 L208 254 M272 254 L374 254" strokeWidth="8" />
        <path d="M374 334 L574 334 M642 334 L696 334" strokeWidth="8" />
        <path d="M696 54 L696 118 M696 186 L696 334" strokeWidth="9" />
        <path d="M696 386 L696 550" strokeWidth="9" />
        <path d="M696 354 L780 354 M840 354 L926 354" strokeWidth="8" />
      </g>
      {/* portes (arcs) */}
      <g fill="none" stroke={wall} strokeWidth="2.4" opacity="0.9">
        <path d="M208 254 A 64 64 0 0 1 272 190" />
        <path d="M574 334 A 68 68 0 0 1 642 266" />
        <path d="M780 354 A 60 60 0 0 1 840 294" />
        <path d="M696 186 A 68 68 0 0 1 628 118" />
        <path d="M374 196 A 64 64 0 0 1 438 260" />
      </g>
      {/* escalier */}
      <g stroke="#c8b797" strokeWidth="3" fill="none" opacity="0.9">
        <rect x="756" y="86" width="118" height="70" rx="4" />
        {[0, 1, 2, 3, 4].map((step) => (
          <path key={step} d={`M${(756 + step * 23.6).toFixed(1)} 86 L${(756 + step * 23.6).toFixed(1)} 156`} />
        ))}
      </g>
      {/* mobilier discret */}
      <g fill="none" stroke="#d2c2a5" strokeWidth="3" opacity="0.85">
        <rect x="120" y="330" width="170" height="74" rx="10" />
        <rect x="128" y="338" width="52" height="26" rx="6" />
        <rect x="186" y="338" width="52" height="26" rx="6" />
        <circle cx="480" cy="150" r="58" />
        <rect x="424" y="150" width="112" height="44" rx="12" />
        <rect x="120" y="98" width="150" height="34" rx="8" />
        <rect x="452" y="398" width="164" height="34" rx="8" />
        <circle cx="790" cy="452" r="34" />
        <circle cx="862" cy="452" r="22" />
      </g>
    </>
  );
}

function ParcheminArt() {
  return (
    <>
      <defs>
        <radialGradient id="place-map-parchment" cx="50%" cy="42%" r="75%">
          <stop offset="0" stopColor="#fdf8ec" />
          <stop offset="0.7" stopColor="#f3ead6" />
          <stop offset="1" stopColor="#e5d6bb" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="1000" height="600" fill="url(#place-map-parchment)" opacity="0.92" />
      {/* taches et auréoles */}
      <g fill="#d9c6a3" opacity="0.22">
        <ellipse cx="150" cy="130" rx="120" ry="72" transform="rotate(-18 150 130)" />
        <ellipse cx="850" cy="480" rx="150" ry="90" transform="rotate(14 850 480)" />
        <ellipse cx="560" cy="90" rx="70" ry="34" opacity="0.7" />
        <ellipse cx="300" cy="520" rx="96" ry="46" opacity="0.6" />
      </g>
      {/* courbes de niveau */}
      <g fill="none" stroke="#cdb893" strokeWidth="2" opacity="0.55">
        <path d="M120 360 C 220 280 420 300 520 380 C 600 446 520 540 380 548 C 240 556 40 430 120 360 Z" />
        <path d="M168 374 C 240 318 390 334 462 390 C 520 436 464 502 366 508 C 264 514 108 426 168 374 Z" />
        <path d="M600 110 C 680 60 840 70 890 140 C 932 200 860 262 760 258 C 660 254 540 168 600 110 Z" />
        <path d="M640 124 C 700 88 812 96 844 146 C 872 188 820 230 748 226 C 676 222 592 166 640 124 Z" />
      </g>
      {/* rosace des vents */}
      <g fill="none" stroke="#c2ac86" strokeWidth="1.6" opacity="0.55">
        <circle cx="812" cy="128" r="58" strokeDasharray="3 6" />
        <circle cx="812" cy="128" r="36" />
        <path d="M812 64 L820 120 L876 128 L820 136 L812 192 L804 136 L748 128 L804 120 Z" />
        <path d="M812 64 L820 120 L812 128 Z" fill="#d3b485" opacity="0.6" />
      </g>
      {/* lignes de rhumb */}
      <g stroke="#cbb793" strokeWidth="1.2" opacity="0.35">
        <path d="M0 0 L1000 600" />
        <path d="M1000 0 L0 600" />
        <path d="M500 0 L500 600" />
        <path d="M0 300 L1000 300" />
      </g>
      {/* repères */}
      <g fill="none" stroke="#bfa880" strokeWidth="2.4" strokeLinecap="round" opacity="0.6">
        <path d="M96 78 L96 106 M82 92 L110 92" />
        <path d="M908 530 L908 558 M894 544 L922 544" />
        <path d="M520 536 L520 562 M507 549 L533 549" />
      </g>
      <g fill="#c7b28c" opacity="0.55">
        {[[210, 210], [350, 140], [700, 330], [260, 430], [620, 470], [860, 250], [440, 220], [140, 470]].map(
          ([cx, cy], index) => (
            <circle key={index} cx={cx} cy={cy} r={index % 2 === 0 ? 3.2 : 2.2} />
          ),
        )}
      </g>
    </>
  );
}

/** Rose des vents posée sur les cartes. */
export function MapCompass() {
  return (
    <div className="place-map-compass" aria-hidden="true">
      <svg viewBox="0 0 80 80" width="62" height="62" fill="none">
        <circle cx="40" cy="40" r="31" stroke="#b9a888" strokeWidth="1.2" strokeDasharray="2 5" />
        <circle cx="40" cy="40" r="22" stroke="#c9b999" strokeWidth="1" />
        <path
          d="M40 8 L45 35 L72 40 L45 45 L40 72 L35 45 L8 40 L35 35 Z"
          fill="#f7f0e2"
          stroke="#a89370"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <path d="M40 8 L45 35 L40 40 Z" fill="#c55532" stroke="#a84325" strokeWidth="0.8" />
        <path d="M40 8 L35 35 L40 40 Z" fill="#e0d2b8" stroke="#a89370" strokeWidth="0.8" />
        <path d="M40 72 L45 45 L40 40 Z" fill="#d8c8ac" stroke="#a89370" strokeWidth="0.8" />
        <path d="M40 72 L35 45 L40 40 Z" fill="#f7f0e2" stroke="#a89370" strokeWidth="0.8" />
        <path d="M72 40 L45 45 L40 40 Z" fill="#e0d2b8" stroke="#a89370" strokeWidth="0.8" />
        <path d="M8 40 L35 35 L40 40 Z" fill="#d8c8ac" stroke="#a89370" strokeWidth="0.8" />
        <path d="M8 40 L35 45 L40 40 Z" fill="#f7f0e2" stroke="#a89370" strokeWidth="0.8" />
        <path d="M72 40 L45 35 L40 40 Z" fill="#f7f0e2" stroke="#a89370" strokeWidth="0.8" />
        <circle cx="40" cy="40" r="3.2" fill="#a89370" />
      </svg>
    </div>
  );
}
