export const EXTERIOR_SVG = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">
  <!-- Background -->
  <rect width="800" height="600" fill="%23ffffff" rx="20"/>
  <g fill="%23f9fafb" stroke="%234b5563" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">
    
    <!-- SINGLE LARGE BIRD'S EYE VIEW (Top-Down) -->
    <g transform="translate(250, 40)">
      
      <!-- Tires -->
      <rect x="-15" y="60" width="35" height="80" rx="10" fill="%231f2937"/>
      <rect x="280" y="60" width="35" height="80" rx="10" fill="%231f2937"/>
      <rect x="-15" y="370" width="35" height="80" rx="10" fill="%231f2937"/>
      <rect x="280" y="370" width="35" height="80" rx="10" fill="%231f2937"/>

      <!-- Mirrors -->
      <rect x="-25" y="180" width="35" height="25" rx="8" fill="%23d1d5db"/>
      <rect x="290" y="180" width="35" height="25" rx="8" fill="%23d1d5db"/>

      <!-- Main Body Silhouette -->
      <path d="M 50,10 C 100,-5 200,-5 250,10 L 280,100 C 295,200 295,350 280,450 L 250,530 C 200,545 100,545 50,530 L 20,450 C 5,350 5,200 20,100 Z" fill="%23f3f4f6" stroke="%23374151" stroke-width="3"/>

      <!-- Front Bumper Line -->
      <path d="M 40,30 Q 150,50 260,30" fill="none" stroke="%239ca3af"/>
      <!-- Hood Panel -->
      <path d="M 40,30 L 60,150 Q 150,140 240,150 L 260,30" fill="none" stroke="%239ca3af"/>
      
      <!-- Headlights -->
      <path d="M 40,30 L 70,35 L 65,70 L 25,60 Z" fill="%23fef08a" stroke="%23fbbf24"/>
      <path d="M 260,30 L 230,35 L 235,70 L 275,60 Z" fill="%23fef08a" stroke="%23fbbf24"/>

      <!-- Front Windshield -->
      <path d="M 45,155 Q 150,140 255,155 L 230,220 Q 150,210 70,220 Z" fill="%231f2937"/>

      <!-- Roof -->
      <path d="M 70,220 Q 150,210 230,220 L 225,360 Q 150,350 75,360 Z" fill="%23e5e7eb" stroke="%239ca3af"/>

      <!-- Rear Window -->
      <path d="M 75,360 Q 150,350 225,360 L 245,430 Q 150,420 55,430 Z" fill="%231f2937"/>

      <!-- Trunk Panel -->
      <path d="M 55,430 L 35,510 Q 150,530 265,510 L 245,430" fill="none" stroke="%239ca3af"/>
      
      <!-- Rear Bumper Line -->
      <path d="M 30,520 Q 150,540 270,520" fill="none" stroke="%239ca3af"/>

      <!-- Taillights -->
      <path d="M 35,510 L 75,515 L 70,530 L 25,520 Z" fill="%23ef4444" stroke="%23dc2626"/>
      <path d="M 265,510 L 225,515 L 230,530 L 275,520 Z" fill="%23ef4444" stroke="%23dc2626"/>

      <!-- Left Side Windows -->
      <path d="M 45,160 L 70,220 L 75,355 L 55,425 L 15,350 L 15,220 Z" fill="%23374151"/>
      <!-- Right Side Windows -->
      <path d="M 255,160 L 230,220 L 225,355 L 245,425 L 285,350 L 285,220 Z" fill="%23374151"/>

      <!-- Left Doors Cutline -->
      <path d="M 15,270 L 73,270" fill="none" stroke="%239ca3af"/>
      <!-- Right Doors Cutline -->
      <path d="M 285,270 L 227,270" fill="none" stroke="%239ca3af"/>

    </g>
  </g>
</svg>`;

export const INTERIOR_SVG = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">
  <!-- Background -->
  <rect width="800" height="600" fill="%23ffffff" rx="20"/>
  <g fill="%23e5e7eb" stroke="%236b7280" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
    
    <!-- Dashboard & Steering -->
    <rect x="100" y="100" width="600" height="80" rx="20" fill="%234b5563"/>
    <circle cx="250" cy="180" r="60" fill="%23374151"/>
    <circle cx="250" cy="180" r="45" fill="none" stroke="%231f2937" stroke-width="8"/>
    <rect x="350" y="120" width="100" height="50" rx="10" fill="%231f2937"/>
    <text x="400" y="150" text-anchor="middle" fill="%239ca3af" stroke="none" font-size="16" font-weight="bold">KONSOL</text>
    <text x="250" y="185" text-anchor="middle" fill="%239ca3af" stroke="none" font-size="12" font-weight="bold">DİREKSİYON</text>

    <!-- Front Seats -->
    <rect x="150" y="280" width="150" height="180" rx="30" fill="%23d1d5db"/>
    <rect x="170" y="250" width="110" height="40" rx="15" fill="%239ca3af"/>
    <text x="225" y="370" text-anchor="middle" fill="%234b5563" stroke="none" font-size="16" font-weight="bold">SOL ÖN KOLTUK</text>

    <rect x="500" y="280" width="150" height="180" rx="30" fill="%23d1d5db"/>
    <rect x="520" y="250" width="110" height="40" rx="15" fill="%239ca3af"/>
    <text x="575" y="370" text-anchor="middle" fill="%234b5563" stroke="none" font-size="16" font-weight="bold">SAĞ ÖN KOLTUK</text>

    <!-- Floor Mats -->
    <path d="M 170,480 L 280,480 L 290,560 L 160,560 Z" fill="%23374151"/>
    <text x="225" y="525" text-anchor="middle" fill="%239ca3af" stroke="none" font-size="12" font-weight="bold">SOL PASPAS</text>
    
    <path d="M 520,480 L 630,480 L 640,560 L 510,560 Z" fill="%23374151"/>
    <text x="575" y="525" text-anchor="middle" fill="%239ca3af" stroke="none" font-size="12" font-weight="bold">SAĞ PASPAS</text>

  </g>
</svg>`;

// Bounding boxes mapping for automated text logs
export const EXTERIOR_HITBOXES = [
  { name: 'Ön Tampon', x: 270, y: 40, w: 260, h: 30 },
  { name: 'Motor Kaputu', x: 290, y: 70, w: 220, h: 120 },
  { name: 'Ön Cam', x: 290, y: 190, w: 220, h: 60 },
  { name: 'Tavan', x: 320, y: 250, w: 160, h: 140 },
  { name: 'Arka Cam', x: 300, y: 390, w: 200, h: 70 },
  { name: 'Bagaj Kapağı', x: 280, y: 460, w: 240, h: 90 },
  { name: 'Arka Tampon', x: 270, y: 550, w: 260, h: 30 },
  
  { name: 'Sol Ön Çamurluk & Lastik', x: 230, y: 80, w: 60, h: 120 },
  { name: 'Sol Ön Kapı & Ayna', x: 230, y: 200, w: 60, h: 110 },
  { name: 'Sol Arka Kapı', x: 230, y: 310, w: 60, h: 100 },
  { name: 'Sol Arka Çamurluk & Lastik', x: 230, y: 410, w: 60, h: 120 },

  { name: 'Sağ Ön Çamurluk & Lastik', x: 510, y: 80, w: 60, h: 120 },
  { name: 'Sağ Ön Kapı & Ayna', x: 510, y: 200, w: 60, h: 110 },
  { name: 'Sağ Arka Kapı', x: 510, y: 310, w: 60, h: 100 },
  { name: 'Sağ Arka Çamurluk & Lastik', x: 510, y: 410, w: 60, h: 120 }
];

export const INTERIOR_HITBOXES = [
  { name: 'Ön Konsol & Direksiyon', x: 100, y: 100, w: 600, h: 150 },
  { name: 'Sol Ön Koltuk', x: 150, y: 250, w: 150, h: 210 },
  { name: 'Sağ Ön Koltuk', x: 500, y: 250, w: 150, h: 210 },
  { name: 'Sol Paspas', x: 160, y: 480, w: 130, h: 80 },
  { name: 'Sağ Paspas', x: 510, y: 480, w: 130, h: 80 }
];
