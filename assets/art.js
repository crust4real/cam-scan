/* Cam Scan's drawings, all original SVG, in the mockup's flat sticker style. */
'use strict';
window.ART = {
  magnifier: `<svg viewBox="0 0 120 160" aria-hidden="true">
    <line x1="78" y1="96" x2="108" y2="148" stroke="#5b3218" stroke-width="17" stroke-linecap="round"/>
    <line x1="80" y1="99" x2="108" y2="148" stroke="#8a4f28" stroke-width="7" stroke-linecap="round" opacity=".55"/>
    <line x1="71" y1="84" x2="81" y2="101" stroke="#e7a43d" stroke-width="20"/>
    <circle cx="50" cy="52" r="45" fill="#1d2f47"/>
    <circle cx="50" cy="52" r="37" fill="#8fc6ec"/>
    <path d="M24 60 Q30 66 40 64 T62 70 T80 60" stroke="#6aaedc" stroke-width="6" fill="none" opacity=".6"/>
    <path d="M28 42 A25 25 0 0 1 52 25" stroke="#fff" stroke-width="8" stroke-linecap="round" fill="none" opacity=".9"/>
    <circle cx="25" cy="56" r="4.5" fill="#fff" opacity=".85"/>
  </svg>`,

  bag: `<svg viewBox="0 0 130 140" aria-hidden="true">
    <path d="M63 30 C42 40 16 66 12 98 C9 120 30 133 64 133 C99 133 121 121 117 98 C112 66 86 40 66 30 Z" fill="#f3f4f6" stroke="#c9ced5" stroke-width="2"/>
    <path d="M40 60 L54 92 M84 56 L74 96 M26 96 L44 118 M100 96 L88 120 M60 104 L66 128" stroke="#d4d8de" stroke-width="5" stroke-linecap="round"/>
    <path d="M50 46 C62 52 70 52 80 46" stroke="#d4d8de" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M56 32 L64 18 L72 32 Z" fill="#e3e6ea"/>
    <path d="M64 20 C50 4 34 8 42 18 C48 25 58 22 64 20 C70 22 80 25 86 18 C94 8 78 4 64 20 Z" fill="none" stroke="#e5392b" stroke-width="4" stroke-linejoin="round"/>
    <path d="M64 20 L56 34 M64 20 L71 35" stroke="#e5392b" stroke-width="4" stroke-linecap="round"/>
  </svg>`,

  flower: `<svg viewBox="0 0 120 170" aria-hidden="true">
    <path d="M58 70 C60 105 70 135 92 168" stroke="#2f5a2a" stroke-width="6" fill="none" stroke-linecap="round"/>
    <g transform="translate(58 58)">
      <g fill="#e43ad8">
        <ellipse rx="11" ry="27" transform="rotate(0) translate(0 -26)"/>
        <ellipse rx="11" ry="27" transform="rotate(60) translate(0 -26)"/>
        <ellipse rx="11" ry="27" transform="rotate(120) translate(0 -26)"/>
        <ellipse rx="11" ry="27" transform="rotate(180) translate(0 -26)"/>
        <ellipse rx="11" ry="27" transform="rotate(240) translate(0 -26)"/>
        <ellipse rx="11" ry="27" transform="rotate(300) translate(0 -26)"/>
      </g>
      <g fill="#c22bb8" opacity=".45">
        <ellipse rx="3" ry="18" transform="rotate(30) translate(0 -24)"/>
        <ellipse rx="3" ry="18" transform="rotate(150) translate(0 -24)"/>
        <ellipse rx="3" ry="18" transform="rotate(270) translate(0 -24)"/>
      </g>
      <circle r="13" fill="#f6b800"/>
      <circle r="13" fill="none" stroke="#e39a00" stroke-width="3" stroke-dasharray="2 4"/>
    </g>
  </svg>`,

  sprig: `<svg viewBox="0 0 120 200" aria-hidden="true">
    <path d="M70 200 C64 160 70 120 58 80 C52 60 44 44 30 30" stroke="#3e6b33" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M64 120 C80 104 96 96 110 92" stroke="#3e6b33" stroke-width="4" fill="none" stroke-linecap="round"/>
    <g fill="#4e8a3e">
      <path d="M68 170 C40 168 30 150 34 140 C50 142 64 152 68 170 Z"/>
      <path d="M70 156 C96 150 108 134 104 124 C88 128 74 140 70 156 Z"/>
      <path d="M62 104 C40 100 34 86 38 78 C52 82 60 92 62 104 Z"/>
      <path d="M72 190 C98 186 112 172 110 162 C94 164 78 176 72 190 Z"/>
    </g>
    <g fill="#2f5a2a" opacity=".35">
      <path d="M68 170 C54 160 44 150 36 142" stroke="#2f5a2a" stroke-width="2" fill="none"/>
      <path d="M70 156 C82 146 94 134 102 126" stroke="#2f5a2a" stroke-width="2" fill="none"/>
    </g>
    <g>
      ${[[30,30],[22,40],[38,22],[44,40],[28,52],[52,58],[46,70],[108,92],[100,84],[114,80],[96,98],[104,104]]
        .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6.5" fill="#f5ead8"/><circle cx="${x}" cy="${y}" r="2.6" fill="#b5652f"/>`).join('')}
    </g>
  </svg>`,

  bottle: `<svg viewBox="0 0 130 180" aria-hidden="true">
    <path d="M44 74 L44 64 L84 64 L84 74 Z" fill="#d9a92d"/>
    <path d="M38 28 C38 18 46 12 58 12 L92 12 C104 12 112 20 108 30 L100 40 L60 40 L60 62 L44 62 L40 40 Z" fill="#f2f0ea"/>
    <path d="M60 40 L48 58 C44 63 50 66 54 62 L66 44 Z" fill="#d9a92d"/>
    <rect x="96" y="22" width="22" height="9" rx="3" fill="#8c4bb8"/>
    <rect x="48" y="16" width="44" height="6" rx="3" fill="#8c4bb8" opacity=".9"/>
    <path d="M40 76 L88 76 C100 92 106 110 106 130 L106 158 C106 168 98 174 88 174 L40 174 C30 174 22 168 22 158 L22 130 C22 110 28 92 40 76 Z" fill="#dc8ac9"/>
    <path d="M42 100 L86 100 C90 112 92 124 92 138 L92 150 L36 150 L36 138 C36 124 38 112 42 100 Z" fill="#f6f1e2"/>
    <path d="M30 160 L96 166" stroke="#5a3aa0" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`,

  plate: `<svg viewBox="0 0 140 120" aria-hidden="true">
    <ellipse cx="70" cy="68" rx="58" ry="40" fill="#fff"/>
    <ellipse cx="70" cy="68" rx="42" ry="28" fill="#eceff1"/>
    <circle cx="56" cy="60" r="14" fill="#e94b3c"/><circle cx="52" cy="56" r="4" fill="#ff8a7a"/>
    <path d="M70 58 C80 46 96 48 98 60 C100 72 84 82 72 74 Z" fill="#7cc04b"/>
    <path d="M58 80 L86 80 L80 90 L62 90 Z" fill="#f2c14e"/>
    <path d="M8 20 L8 46 M2 20 L2 36 Q2 46 8 46 Q14 46 14 36 L14 20 M8 46 L8 104" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/>
    <path d="M132 20 C124 30 124 50 132 56 L132 104" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/>
  </svg>`,

  butterfly: `<svg viewBox="0 0 120 90" aria-hidden="true">
    <path d="M60 46 C40 10 10 8 8 26 C6 42 30 50 58 48 Z" fill="#5b8fe6"/>
    <path d="M60 46 C80 10 110 8 112 26 C114 42 90 50 62 48 Z" fill="#5b8fe6"/>
    <path d="M58 50 C36 54 22 70 30 80 C38 88 54 72 59 54 Z" fill="#8fb4f2"/>
    <path d="M62 50 C84 54 98 70 90 80 C82 88 66 72 61 54 Z" fill="#8fb4f2"/>
    <path d="M26 54 C34 66 50 76 56 54" fill="none" stroke="#f08a3c" stroke-width="3"/>
    <path d="M94 54 C86 66 70 76 64 54" fill="none" stroke="#f08a3c" stroke-width="3"/>
    <ellipse cx="60" cy="50" rx="4" ry="18" fill="#2b2b3a"/>
    <path d="M58 34 C54 22 48 18 44 16 M62 34 C66 22 72 18 76 16" stroke="#2b2b3a" stroke-width="2" fill="none"/>
  </svg>`,

  check: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l5 5L20 6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`
};
