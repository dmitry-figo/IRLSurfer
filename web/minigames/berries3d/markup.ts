/**
 * Shared SVG pictogram of the mini-game: two cherries on a stem
 * (the HUD icon and the shop announcement card use the same art).
 */
export const CHERRIES_SVG = `
<svg class="b3d-cherries" viewBox="0 0 64 64" width="1em" height="1em" fill="none" aria-hidden="true" focusable="false">
  <path d="M32 10c1 8-6 16-14 20" stroke="#4ade80" stroke-width="4" stroke-linecap="round"/>
  <path d="M32 10c4 7 11 13 18 17" stroke="#4ade80" stroke-width="4" stroke-linecap="round"/>
  <path d="M32 10c3-4 8-5 12-3-2 4-7 6-12 3z" fill="#22c55e"/>
  <circle cx="19" cy="44" r="12" fill="#e11d48"/>
  <circle cx="19" cy="44" r="12" fill="url(#b3dShineA)"/>
  <circle cx="45" cy="42" r="12" fill="#be123c"/>
  <circle cx="45" cy="42" r="12" fill="url(#b3dShineB)"/>
  <circle cx="14" cy="39" r="3.2" fill="#fff7ed" opacity="0.85"/>
  <circle cx="40" cy="37" r="3.2" fill="#fff7ed" opacity="0.85"/>
  <defs>
    <radialGradient id="b3dShineA" cx="0.35" cy="0.3" r="0.8">
      <stop offset="0" stop-color="#fb7185"/>
      <stop offset="1" stop-color="#9f1239"/>
    </radialGradient>
    <radialGradient id="b3dShineB" cx="0.35" cy="0.3" r="0.8">
      <stop offset="0" stop-color="#f43f5e"/>
      <stop offset="1" stop-color="#881337"/>
    </radialGradient>
  </defs>
</svg>`;
