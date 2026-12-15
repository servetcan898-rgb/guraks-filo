// 5-angle vehicle exterior schematic (Üstten, Sol Yan, Sağ Yan, Ön Cephe, Arka Cephe)
// Designed on a crisp 800x600 coordinate space with generous margins so no label or graphic clips.
export const EXTERIOR_SVG = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">
  <rect width="800" height="600" fill="%23ffffff"/>
  <g stroke="%23291f17" stroke-linejoin="round" stroke-linecap="round">

    <!-- CENTER: TOP-DOWN VIEW -->
    <text x="400" y="34" text-anchor="middle" fill="%231f2937" stroke="none" font-family="Arial, sans-serif" font-size="14" font-weight="bold">ÖN (ÜSTTEN GÖRÜNÜM)</text>
    <g transform="translate(305, 48)">
      <!-- Mirrors -->
      <rect x="-18" y="132" width="22" height="32" rx="6" fill="%23ffffff" stroke-width="2.5"/>
      <rect x="186" y="132" width="22" height="32" rx="6" fill="%23ffffff" stroke-width="2.5"/>
      <!-- Body Outer -->
      <rect x="4" y="6" width="182" height="398" rx="34" fill="%23fffdf9" stroke-width="3"/>
      <!-- Headlights & Taillights -->
      <path d="M 22,16 L 56,14 L 54,34 L 18,36 Z" fill="%23fde68a" stroke-width="2"/>
      <path d="M 168,16 L 134,14 L 136,34 L 172,36 Z" fill="%23fde68a" stroke-width="2"/>
      <path d="M 22,388 L 58,386 L 56,372 L 18,374 Z" fill="%23fed7aa" stroke-width="2"/>
      <path d="M 168,388 L 132,386 L 134,372 L 172,374 Z" fill="%23fed7aa" stroke-width="2"/>
      <!-- Hood & Bumpers -->
      <path d="M 24,42 L 166,42" stroke-width="1.8"/>
      <path d="M 32,42 L 42,118 L 148,118 L 158,42" fill="%23ffffff" stroke-width="2"/>
      <text x="95" y="86" text-anchor="middle" fill="%234b5563" stroke="none" font-family="Arial, sans-serif" font-size="13" font-weight="bold">Kaput</text>
      <!-- Side cut lines -->
      <path d="M 4,118 L 186,118" stroke-width="2"/>
      <path d="M 16,184 L 44,184 M 146,184 L 174,184" stroke-width="1.6"/>
      <path d="M 16,298 L 174,298" stroke-width="2"/>
      <!-- Windshield & Rear Window & Roof -->
      <polygon points="42,118 148,118 142,168 48,168" fill="%23f5efe6" stroke-width="2"/>
      <rect x="44" y="168" width="102" height="130" fill="%23ffffff" stroke-width="2.2"/>
      <text x="95" y="238" text-anchor="middle" fill="%234b5563" stroke="none" font-family="Arial, sans-serif" font-size="13" font-weight="bold">Tavan</text>
      <polygon points="48,298 142,298 152,338 38,338" fill="%23f5efe6" stroke-width="2"/>
      <path d="M 24,358 L 166,358" stroke-width="1.8"/>
      <text x="95" y="352" text-anchor="middle" fill="%234b5563" stroke="none" font-family="Arial, sans-serif" font-size="12" font-weight="bold">Bagaj</text>
    </g>
    <text x="400" y="476" text-anchor="middle" fill="%231f2937" stroke="none" font-family="Arial, sans-serif" font-size="14" font-weight="bold">ARKA</text>

    <!-- TOP-LEFT: LEFT SIDE PROFILE -->
    <text x="148" y="76" text-anchor="middle" fill="%231f2937" stroke="none" font-family="Arial, sans-serif" font-size="14" font-weight="bold">SOL YAN PROFİL</text>
    <g transform="translate(26, 92)">
      <!-- Body facing left -->
      <path d="M 6,66 L 12,48 L 54,40 L 96,10 L 210,10 L 242,46 L 246,78 L 222,82 L 222,68 C 222,52 192,52 192,68 L 192,82 L 70,82 L 70,68 C 70,52 40,52 40,68 L 40,82 L 8,82 Z" fill="%23ffffff" stroke-width="2.8"/>
      <!-- Windows -->
      <polygon points="62,40 100,16 144,16 144,40" fill="%23f5efe6" stroke-width="2"/>
      <polygon points="150,16 204,16 226,40 150,40" fill="%23f5efe6" stroke-width="2"/>
      <!-- Door Lines & Handles -->
      <path d="M 144,16 L 144,80 M 84,40 L 84,74 M 204,40 L 204,64" stroke-width="1.6"/>
      <path d="M 122,49 L 134,49 M 184,49 L 196,49" stroke-width="2.5"/>
      <!-- Mirror -->
      <ellipse cx="66" cy="40" rx="8" ry="5" fill="%23ffffff" stroke-width="2"/>
      <!-- Wheels -->
      <circle cx="55" cy="82" r="22" fill="%23291f17" stroke-width="2.5"/>
      <circle cx="55" cy="82" r="10" fill="%23f5efe6" stroke-width="1.8"/>
      <circle cx="207" cy="82" r="22" fill="%23291f17" stroke-width="2.5"/>
      <circle cx="207" cy="82" r="10" fill="%23f5efe6" stroke-width="1.8"/>
    </g>

    <!-- TOP-RIGHT: RIGHT SIDE PROFILE -->
    <text x="652" y="76" text-anchor="middle" fill="%231f2937" stroke="none" font-family="Arial, sans-serif" font-size="14" font-weight="bold">SAĞ YAN PROFİL</text>
    <g transform="translate(526, 92)">
      <!-- Body facing right -->
      <path d="M 244,66 L 238,48 L 196,40 L 154,10 L 40,10 L 8,46 L 4,78 L 28,82 L 28,68 C 28,52 58,52 58,68 L 58,82 L 180,82 L 180,68 C 180,52 210,52 210,68 L 210,82 L 242,82 Z" fill="%23ffffff" stroke-width="2.8"/>
      <!-- Windows -->
      <polygon points="188,40 150,16 106,16 106,40" fill="%23f5efe6" stroke-width="2"/>
      <polygon points="100,16 46,16 24,40 100,40" fill="%23f5efe6" stroke-width="2"/>
      <!-- Door Lines & Handles -->
      <path d="M 106,16 L 106,80 M 166,40 L 166,74 M 46,40 L 46,64" stroke-width="1.6"/>
      <path d="M 116,49 L 128,49 M 54,49 L 66,49" stroke-width="2.5"/>
      <!-- Mirror -->
      <ellipse cx="184" cy="40" rx="8" ry="5" fill="%23ffffff" stroke-width="2"/>
      <!-- Wheels -->
      <circle cx="43" cy="82" r="22" fill="%23291f17" stroke-width="2.5"/>
      <circle cx="43" cy="82" r="10" fill="%23f5efe6" stroke-width="1.8"/>
      <circle cx="195" cy="82" r="22" fill="%23291f17" stroke-width="2.5"/>
      <circle cx="195" cy="82" r="10" fill="%23f5efe6" stroke-width="1.8"/>
    </g>

    <!-- BOTTOM-LEFT: FRONT VIEW -->
    <text x="148" y="330" text-anchor="middle" fill="%231f2937" stroke="none" font-family="Arial, sans-serif" font-size="14" font-weight="bold">ÖN CEPHE</text>
    <g transform="translate(48, 344)">
      <!-- Mirrors -->
      <rect x="0" y="34" width="20" height="14" rx="4" fill="%23ffffff" stroke-width="2"/>
      <rect x="180" y="34" width="20" height="14" rx="4" fill="%23ffffff" stroke-width="2"/>
      <!-- Roof & Windshield -->
      <polygon points="44,6 156,6 174,40 26,40" fill="%23ffffff" stroke-width="2.5"/>
      <polygon points="48,12 152,12 164,36 36,36" fill="%23f5efe6" stroke-width="1.8"/>
      <!-- Front Fascia -->
      <path d="M 26,40 L 174,40 L 182,88 L 18,88 Z" fill="%23ffffff" stroke-width="2.5"/>
      <!-- Grille & Headlights -->
      <polygon points="68,48 132,48 126,64 74,64" fill="%23fde68a" stroke-width="1.8"/>
      <rect x="28" y="52" width="30" height="14" fill="%23ffffff" stroke-width="1.8"/>
      <rect x="142" y="52" width="30" height="14" fill="%23ffffff" stroke-width="1.8"/>
      <!-- Plate & Bumper -->
      <rect x="74" y="70" width="52" height="11" fill="%23ffffff" stroke-width="1.6"/>
      <path d="M 22,76 L 68,76 M 132,76 L 178,76" stroke-width="1.6"/>
      <!-- Front Tires -->
      <rect x="24" y="88" width="24" height="14" fill="%23291f17" stroke="none"/>
      <rect x="152" y="88" width="24" height="14" fill="%23291f17" stroke="none"/>
    </g>

    <!-- BOTTOM-RIGHT: REAR VIEW -->
    <text x="652" y="330" text-anchor="middle" fill="%231f2937" stroke="none" font-family="Arial, sans-serif" font-size="14" font-weight="bold">ARKA CEPHE</text>
    <g transform="translate(552, 344)">
      <!-- Mirrors -->
      <rect x="0" y="34" width="20" height="14" rx="4" fill="%23ffffff" stroke-width="2"/>
      <rect x="180" y="34" width="20" height="14" rx="4" fill="%23ffffff" stroke-width="2"/>
      <!-- Rear Glass -->
      <polygon points="44,6 156,6 174,40 26,40" fill="%23ffffff" stroke-width="2.5"/>
      <polygon points="48,12 152,12 164,36 36,36" fill="%23f5efe6" stroke-width="1.8"/>
      <!-- Rear Body -->
      <path d="M 26,40 L 174,40 L 182,88 L 18,88 Z" fill="%23ffffff" stroke-width="2.5"/>
      <!-- Taillights -->
      <rect x="28" y="48" width="30" height="16" fill="%23fed7aa" stroke-width="1.8"/>
      <rect x="142" y="48" width="30" height="16" fill="%23fed7aa" stroke-width="1.8"/>
      <!-- Plate & Trunk Line -->
      <rect x="74" y="54" width="52" height="12" fill="%23ffffff" stroke-width="1.6"/>
      <path d="M 22,74 L 178,74" stroke-width="1.6"/>
      <!-- Rear Tires -->
      <rect x="24" y="88" width="24" height="14" fill="%23291f17" stroke="none"/>
      <rect x="152" y="88" width="24" height="14" fill="%23291f17" stroke="none"/>
    </g>

    <!-- LEGEND BAR -->
    <rect x="18" y="520" width="764" height="58" rx="10" fill="%23fef3c7" stroke="%23d97706" stroke-width="2"/>
    <text x="400" y="555" text-anchor="middle" fill="%231f2937" stroke="none" font-family="Arial, sans-serif" font-size="13.5" font-weight="bold">HASAR KODLARI:  (Ç) Çizik   (G) Göçük   (S) Sürtme   (K) Kırık / Çatlak   (B) Boya Kalkması   (E) Eksik Parça</text>

  </g>
</svg>`;

export const INTERIOR_SVG = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">
  <rect width="800" height="600" fill="%23ffffff" rx="20"/>
  <g fill="%23e5e7eb" stroke="%236b7280" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
    <rect x="100" y="100" width="600" height="80" rx="20" fill="%234b5563"/>
    <circle cx="250" cy="180" r="60" fill="%23374151"/>
    <circle cx="250" cy="180" r="45" fill="none" stroke="%231f2937" stroke-width="8"/>
    <rect x="350" y="120" width="100" height="50" rx="10" fill="%231f2937"/>
    <text x="400" y="150" text-anchor="middle" fill="%239ca3af" stroke="none" font-size="16" font-weight="bold">KONSOL</text>
    <text x="250" y="185" text-anchor="middle" fill="%239ca3af" stroke="none" font-size="12" font-weight="bold">DİREKSİYON</text>
    <rect x="150" y="280" width="150" height="180" rx="30" fill="%23d1d5db"/>
    <rect x="170" y="250" width="110" height="40" rx="15" fill="%239ca3af"/>
    <text x="225" y="370" text-anchor="middle" fill="%234b5563" stroke="none" font-size="16" font-weight="bold">SOL ÖN KOLTUK</text>
    <rect x="500" y="280" width="150" height="180" rx="30" fill="%23d1d5db"/>
    <rect x="520" y="250" width="110" height="40" rx="15" fill="%239ca3af"/>
    <text x="575" y="370" text-anchor="middle" fill="%234b5563" stroke="none" font-size="16" font-weight="bold">SAĞ ÖN KOLTUK</text>
    <path d="M 170,480 L 280,480 L 290,560 L 160,560 Z" fill="%23374151"/>
    <text x="225" y="525" text-anchor="middle" fill="%239ca3af" stroke="none" font-size="12" font-weight="bold">SOL PASPAS</text>
    <path d="M 520,480 L 630,480 L 640,560 L 510,560 Z" fill="%23374151"/>
    <text x="575" y="525" text-anchor="middle" fill="%239ca3af" stroke="none" font-size="12" font-weight="bold">SAĞ PASPAS</text>
  </g>
</svg>`;

export const EXTERIOR_HITBOXES = [
  // Top-Down View (center: x=285..515, y=45..465)
  { name: 'Ön Tampon (Üstten)', x: 300, y: 48, w: 200, h: 42 },
  { name: 'Motor Kaputu (Üstten)', x: 315, y: 90, w: 170, h: 76 },
  { name: 'Ön Cam (Üstten)', x: 325, y: 166, w: 150, h: 52 },
  { name: 'Tavan Sacı (Üstten)', x: 325, y: 218, w: 150, h: 128 },
  { name: 'Arka Cam (Üstten)', x: 325, y: 346, w: 150, h: 40 },
  { name: 'Bagaj Kapağı (Üstten)', x: 315, y: 386, w: 170, h: 36 },
  { name: 'Arka Tampon (Üstten)', x: 300, y: 422, w: 200, h: 40 },
  { name: 'Sol Yan Ayna / Kenar', x: 280, y: 160, w: 45, h: 190 },
  { name: 'Sağ Yan Ayna / Kenar', x: 475, y: 160, w: 45, h: 190 },

  // Left Side Profile (x=20..280, y=80..220)
  { name: 'Sol Ön Çamurluk & Tampon', x: 20, y: 80, w: 80, h: 130 },
  { name: 'Sol Ön Kapı & Ayna', x: 100, y: 80, w: 72, h: 130 },
  { name: 'Sol Arka Kapı', x: 172, y: 80, w: 58, h: 130 },
  { name: 'Sol Arka Çamurluk', x: 230, y: 80, w: 52, h: 130 },

  // Right Side Profile (x=520..780, y=80..220)
  { name: 'Sağ Arka Çamurluk', x: 520, y: 80, w: 56, h: 130 },
  { name: 'Sağ Arka Kapı', x: 576, y: 80, w: 56, h: 130 },
  { name: 'Sağ Ön Kapı & Ayna', x: 632, y: 80, w: 72, h: 130 },
  { name: 'Sağ Ön Çamurluk & Tampon', x: 704, y: 80, w: 76, h: 130 },

  // Front & Rear Views (y=335..465)
  { name: 'Ön Cephe (Far / Panjur / Ön Cam / Tampon)', x: 40, y: 335, w: 218, h: 125 },
  { name: 'Arka Cephe (Stop / Bagaj / Arka Cam / Tampon)', x: 542, y: 335, w: 218, h: 125 }
];

export const INTERIOR_HITBOXES = [
  { name: 'Ön Konsol & Direksiyon', x: 100, y: 100, w: 600, h: 150 },
  { name: 'Sol Ön Koltuk', x: 150, y: 250, w: 150, h: 210 },
  { name: 'Sağ Ön Koltuk', x: 500, y: 250, w: 150, h: 210 },
  { name: 'Sol Paspas', x: 160, y: 480, w: 130, h: 80 },
  { name: 'Sağ Paspas', x: 510, y: 480, w: 130, h: 80 }
];
