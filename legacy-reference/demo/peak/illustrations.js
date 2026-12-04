/**
 * PEAK 3D Studio & Biometric Visualization Engine
 * ─────────────────────────────────────────────────────────────────────────────
 * Creative Direction: Minimal. Dimensional. Precise. Exceptional.
 *
 * Sculptural 3D volume, controlled studio lighting, directional rim illumination,
 * and selective dot-matrix surface contours:
 *   01. Studio Shading & Lighting Definitions (Ambient Occlusion, Studio Rim, Specular)
 *   02. The PEAK Geometric Monolith (Chiseled luxury technology emblem)
 *   03. Sculptural 3D Swordsman (Volumetric warrior with studio key light & orange rim)
 *   04. Anatomical Body Map (Medical-grade 3D muscle scan with targeted activation)
 *   05. Biomechanical 3D Incline Press (Sculptural lifter, matte rig & Olympic plates)
 *   06. Precision Instrumentation Gauges & Minimal Chart
 */

import { T } from './tokens.js';

// ── 01. STUDIO LIGHTING & VOLUMETRIC DEFINITIONS ──────────────────────────────

export function getStudioDefs() {
  return `
    <defs>
      <!-- Studio Key Light: Soft Directional Shading -->
      <linearGradient id="studio-body-shading" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0%" stop-color="#2C2C32" />
        <stop offset="45%" stop-color="#1A1A1E" />
        <stop offset="100%" stop-color="#0E0E11" />
      </linearGradient>

      <!-- Anatomical Sculptural Gradient (Chest/Torso Depth) -->
      <radialGradient id="muscle-depth-grad" cx="45%" cy="35%" r="65%">
        <stop offset="0%" stop-color="#383840" />
        <stop offset="60%" stop-color="#1C1C20" />
        <stop offset="100%" stop-color="#101014" />
      </radialGradient>

      <!-- Active Muscle Emissive Core (PEAK Orange Phosphor) -->
      <linearGradient id="active-muscle-grad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#FFA04D" />
        <stop offset="50%" stop-color="#FF6A00" />
        <stop offset="100%" stop-color="#D95000" />
      </linearGradient>

      <!-- Studio Rim Light Filter (Restrained & Razor-Sharp) -->
      <filter id="studio-rim-glow" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur in="SourceGraphic" stdDeviation="1.2" result="blur" />
        <feMerge>
          <feMergeNode in="blur" opacity="0.6" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>

      <!-- Soft Ambient Occlusion Shadow -->
      <radialGradient id="ao-floor-shadow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#000000" stop-opacity="0.8" />
        <stop offset="60%" stop-color="#000000" stop-opacity="0.3" />
        <stop offset="100%" stop-color="#000000" stop-opacity="0.0" />
      </radialGradient>

      <!-- Monolith Luxury Gradient -->
      <linearGradient id="monolith-facet-light" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#FFA858" />
        <stop offset="40%" stop-color="#FF6A00" />
        <stop offset="100%" stop-color="#C44800" />
      </linearGradient>
      <linearGradient id="monolith-facet-dark" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#27272E" />
        <stop offset="100%" stop-color="#121215" />
      </linearGradient>

      <!-- Fine Dot-Matrix Curvature Pattern (Warm White) -->
      <pattern id="dot-matrix-fine-white" width="3.5" height="3.5" patternUnits="userSpaceOnUse">
        <circle cx="1.75" cy="1.75" r="0.75" fill="#FFF1D6" opacity="0.45" />
      </pattern>

      <!-- Fine Dot-Matrix Curvature Pattern (Active Orange) -->
      <pattern id="dot-matrix-fine-orange" width="3.5" height="3.5" patternUnits="userSpaceOnUse">
        <circle cx="1.75" cy="1.75" r="0.9" fill="#FF6A00" />
      </pattern>
    </defs>
  `;
}

// ── 02. ABSTRACT PEAK GEOMETRIC MONOLITH ─────────────────────────────────────

/**
 * Clean, sculptural, luxury technological brand mark.
 * Minimal, chiseled facets, laser slice, and subtle apex flare.
 */
export function peakBrandMarkSVG(size = 72) {
  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}" style="overflow:visible;">
      ${getStudioDefs()}

      <!-- Soft Ambient Backlight -->
      <circle cx="50" cy="46" r="28" fill="#FF6A00" opacity="0.07" filter="url(#studio-rim-glow)" />

      <!-- Left Light-Refracting Facet -->
      <path d="M 50,16 L 18,72 L 38,72 L 50,44 Z"
            fill="url(#monolith-facet-light)"
            stroke="#FFA858"
            stroke-width="1.0"
            stroke-linejoin="round" />

      <!-- Right Deep-Shadow Facet -->
      <path d="M 50,16 L 50,44 L 62,72 L 82,72 Z"
            fill="url(#monolith-facet-dark)"
            stroke="#3F3F46"
            stroke-width="1.0"
            stroke-linejoin="round" />

      <!-- Chiseled Center Ridge Reflection -->
      <line x1="50" y1="16" x2="50" y2="44" stroke="#FFF1D6" stroke-width="1.5" stroke-linecap="round" />

      <!-- Laser-Sliced Base Shards (Intentional Negative Space) -->
      <path d="M 14,80 L 40,80 L 46,76 L 20,76 Z"
            fill="url(#monolith-facet-light)"
            stroke="#FF6A00"
            stroke-width="0.8" />
      <path d="M 54,76 L 80,76 L 86,80 L 60,80 Z"
            fill="#1E1E24"
            stroke="#3F3F46"
            stroke-width="0.8" />

      <!-- Minimal Apex Flare -->
      <circle cx="50" cy="16" r="2.0" fill="#FFF1D6" filter="url(#studio-rim-glow)" />
    </svg>
  `;
}

// ── 03. SCULPTURAL 3D SWORDSMAN ──────────────────────────────────────────────

/**
 * Sculptural 3D Humanoid Warrior
 * Designed with genuine three-dimensional volume, studio key light,
 * subtle ambient occlusion, and fine dot-matrix curvature overlay:
 *   - Sculpted anatomical proportions (broad shoulders, tapered waist, balanced stance)
 *   - 3D Conical Kasa Hat with radial shading and studio rim light
 *   - Matte sculptural torso armor with soft ambient occlusion
 *   - Fine dot-matrix curvature tracks communicating anatomical contours
 *   - Restrained orange rim light on the haori cloak & katana blade
 */
export function swordsmanSVG(w = 200, h = 260) {
  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 260" width="${w}" height="${h}" style="overflow:visible;">
      ${getStudioDefs()}

      <!-- Ambient Occlusion Floor Shadow -->
      <ellipse cx="100" cy="242" rx="55" ry="10" fill="url(#ao-floor-shadow)" />

      <!-- Soft Atmospheric Studio Backlight Halo -->
      <circle cx="100" cy="115" r="74" stroke="#FF6A00" stroke-width="1.0" stroke-dasharray="2 6" fill="none" opacity="0.35" />

      <!-- ── 3D SCULPTURAL BASE ANATOMY (Directional Studio Light) ── -->
      <g>
        <!-- Conical Kasa Hat: 3D Radial Shaded Dome -->
        <!-- Shadow Under-Brim -->
        <ellipse cx="100" cy="54" rx="48" ry="7" fill="#0C0C0F" stroke="#27272A" stroke-width="0.8" />
        <!-- Conical Top Surface with Directional Light -->
        <path d="M 100,28 L 52,54 Q 100,62 148,54 Z"
              fill="url(#studio-body-shading)"
              stroke="#3F3F46"
              stroke-width="1.0" />
        <!-- Ridge Light Highlight -->
        <path d="M 100,28 L 100,58" stroke="#FFF1D6" stroke-width="1.2" opacity="0.75" />
        <!-- Fine Dot Curvature across Hat Brim -->
        <path d="M 100,32 L 56,54 Q 100,60 144,54 Z" fill="url(#dot-matrix-fine-white)" opacity="0.6" />

        <!-- Neck & Cervical Shadow -->
        <path d="M 94,54 L 106,54 L 108,70 L 92,70 Z" fill="#121215" />

        <!-- 3D Sculptural Torso & Armor Core -->
        <path d="M 76,72 L 124,72 L 120,126 L 80,126 Z"
              fill="url(#muscle-depth-grad)"
              stroke="#2A2A32"
              stroke-width="1.0" />

        <!-- Pectoral Armor Plates (Sculptural Depth) -->
        <path d="M 82,76 L 98,76 L 98,96 L 78,92 Z" fill="#2A2A34" stroke="#3A3A46" stroke-width="0.8" />
        <path d="M 102,76 L 118,76 L 122,92 L 102,96 Z" fill="#202028" stroke="#32323E" stroke-width="0.8" />
        <!-- Sternal Cleft Shadow -->
        <line x1="100" y1="74" x2="100" y2="104" stroke="#0D0D10" stroke-width="1.8" />

        <!-- Left Sculptural Shoulder & Arm (In Light) -->
        <path d="M 76,72 L 62,94 L 68,126 L 78,122 L 72,98 L 84,78 Z"
              fill="url(#studio-body-shading)"
              stroke="#3A3A46"
              stroke-width="0.8" />
        <!-- Left Pauldron (Shoulder Guard) -->
        <path d="M 78,70 L 60,78 L 64,96 L 78,92 Z" fill="#32323C" stroke="#484856" stroke-width="0.8" />

        <!-- Right Arm (Holding Katana in Shadow) -->
        <path d="M 124,72 L 136,96 L 142,124 L 132,126 L 126,102 L 120,78 Z"
              fill="#18181D"
              stroke="#2A2A32"
              stroke-width="0.8" />
        <!-- Right Pauldron -->
        <path d="M 122,70 L 140,78 L 136,96 L 122,92 Z" fill="#24242C" stroke="#3A3A46" stroke-width="0.8" />

        <!-- Tactical Waist Core Belt -->
        <rect x="78" y="122" width="44" height="7" rx="1.5" fill="#1C1C22" stroke="#FF6A00" stroke-width="1.0" />

        <!-- 3D Hakama / Legs Stance (Grounded with Ambient Shadow) -->
        <path d="M 78,129 L 62,236 L 94,236 L 98,160 L 102,160 L 106,236 L 138,236 L 122,129 Z"
              fill="url(#studio-body-shading)"
              stroke="#26262E"
              stroke-width="0.8" />
        <!-- Leg Crease & Pleat Shadows -->
        <line x1="84" y1="134" x2="78" y2="236" stroke="#0D0D10" stroke-width="1.5" />
        <line x1="116" y1="134" x2="122" y2="236" stroke="#0D0D10" stroke-width="1.5" />
      </g>

      <!-- ── VOLUMETRIC DOT-MATRIX CONTOUR OVERLAY ── -->
      <!-- Fine white dots mapping anatomical form -->
      <g fill="url(#dot-matrix-fine-white)">
        <path d="M 80,74 L 120,74 L 116,120 L 84,120 Z" />
        <path d="M 82,135 L 68,232 L 92,232 L 96,160 Z" />
        <path d="M 118,135 L 132,232 L 108,232 L 104,160 Z" />
      </g>

      <!-- ── RESTRAINED ORANGE RIM ILLUMINATION ── -->
      <!-- Flowing Haori Cloak Edge: Sculptural Fabric with Orange Rim Light -->
      <path d="M 76,74 L 38,128 L 24,196 L 52,176 L 68,126 Z"
            fill="#16161B"
            stroke="#FF6A00"
            stroke-width="1.2"
            filter="url(#studio-rim-glow)" />
      <!-- Interior Cloak Fine Orange Matrix Track -->
      <path d="M 74,78 L 42,128 L 30,192 L 50,174 L 66,126 Z" fill="url(#dot-matrix-fine-orange)" opacity="0.6" />

      <!-- Chest Armor Active Core Accent -->
      <circle cx="100" cy="86" r="3.5" fill="#FF6A00" filter="url(#studio-rim-glow)" />
      <circle cx="100" cy="86" r="1.5" fill="#FFF1D6" />

      <!-- Sculptural Katana: Solid Steel Blade with Emissive Edge -->
      <g>
        <!-- Hilt & Tsuba -->
        <line x1="128" y1="124" x2="142" y2="128" stroke="#FFF1D6" stroke-width="2.5" stroke-linecap="round" />
        <!-- Blade Solid Back Spine -->
        <line x1="136" y1="126" x2="172" y2="220" stroke="#3A3A44" stroke-width="2.2" stroke-linecap="round" />
        <!-- Emissive Edge Light (Restrained & Razor-Sharp) -->
        <line x1="136" y1="126" x2="172" y2="220" stroke="#FF6A00" stroke-width="1.2" stroke-linecap="round" filter="url(#studio-rim-glow)" />
        <line x1="136" y1="126" x2="172" y2="220" stroke="#FFFFFF" stroke-width="0.8" stroke-linecap="round" />
      </g>

      <!-- Minimal, Refined Telemetry Stamp -->
      <text x="18" y="24" fill="#FF6A00" font-family="'JetBrains Mono', monospace" font-size="7" font-weight="700" letter-spacing="1.5">SWORDSMAN</text>
      <text x="182" y="24" text-anchor="end" fill="#71717A" font-family="'JetBrains Mono', monospace" font-size="7" letter-spacing="1">RANK II</text>
    </svg>
  `;
}

// ── 04. ANATOMICAL 3D BODY SCANNER ───────────────────────────────────────────

/**
 * Medical-grade 3D anatomical muscle scanner.
 * Combines realistic 3D volume, sculpted muscle bellies, ambient occlusion,
 * fine dot-matrix curvature, and precision PEAK orange muscle illumination.
 */
export function bodyMapSVG(w = 210, h = 250, activeMuscles = ['chest', 'back']) {
  const isChest = activeMuscles.includes('chest');
  const isShoulders = activeMuscles.includes('shoulders');
  const isBack = activeMuscles.includes('back');
  const isArms = activeMuscles.includes('arms');
  const isCore = activeMuscles.includes('core');
  const isLegs = activeMuscles.includes('legs');

  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 250" width="${w}" height="${h}" style="overflow:visible;">
      ${getStudioDefs()}

      <!-- Floor Ambient Occlusion Shadow -->
      <ellipse cx="105" cy="242" rx="42" ry="7" fill="url(#ao-floor-shadow)" />

      <!-- Minimal Range Reticle -->
      <circle cx="105" cy="122" r="92" stroke="#27272A" stroke-width="0.8" stroke-dasharray="2 6" fill="none" opacity="0.6" />

      <!-- ── 3D SCULPTED HUMAN ANATOMY BASE ── -->
      <!-- Cranium & Neck -->
      <ellipse cx="105" cy="28" rx="11" ry="14" fill="url(#studio-body-shading)" stroke="#3F3F46" stroke-width="0.8" />
      <path d="M 101,42 L 109,42 L 111,52 L 99,52 Z" fill="#1C1C22" />

      <!-- Trapezius & Clavicle Frame -->
      <polygon points="105,48 84,54 74,66 136,66 126,54" fill="url(#muscle-depth-grad)" stroke="#2C2C34" stroke-width="0.8" />
      <line x1="84" y1="56" x2="126" y2="56" stroke="#484856" stroke-width="1.0" opacity="0.6" />

      <!-- Arms: Biceps, Triceps, Forearms -->
      <!-- Left Arm -->
      <path d="M 72,66 L 60,98 L 54,132 L 64,134 L 72,102 L 80,74 Z"
            fill="${isArms ? 'url(#active-muscle-grad)' : 'url(#studio-body-shading)'}"
            stroke="${isArms ? '#FF8A3D' : '#2A2A32'}"
            stroke-width="0.8" />
      <!-- Right Arm -->
      <path d="M 138,66 L 150,98 L 156,132 L 146,134 L 138,102 L 130,74 Z"
            fill="${isArms ? 'url(#active-muscle-grad)' : 'url(#studio-body-shading)'}"
            stroke="${isArms ? '#FF8A3D' : '#2A2A32'}"
            stroke-width="0.8" />

      <!-- Abdominal Core (Rectus Abdominis with Sculpted Tiers) -->
      <path d="M 88,94 L 122,94 L 118,134 L 92,134 Z"
            fill="${isCore ? 'url(#active-muscle-grad)' : 'url(#muscle-depth-grad)'}"
            stroke="#2A2A32"
            stroke-width="0.8" />
      <!-- 6-Pack Inscription Lines -->
      <line x1="105" y1="94" x2="105" y2="132" stroke="#0D0D10" stroke-width="1.5" />
      <line x1="90" y1="106" x2="120" y2="106" stroke="#0D0D10" stroke-width="1.2" />
      <line x1="91" y1="118" x2="119" y2="118" stroke="#0D0D10" stroke-width="1.2" />

      <!-- Lower Body: Quads, Knees, Calves (Anatomical Biomechanics) -->
      <!-- Left Leg -->
      <path d="M 90,136 L 78,184 L 74,232 L 86,232 L 96,188 L 102,146 Z"
            fill="${isLegs ? 'url(#active-muscle-grad)' : 'url(#studio-body-shading)'}"
            stroke="${isLegs ? '#FF8A3D' : '#27272F'}"
            stroke-width="0.8" />
      <!-- Right Leg -->
      <path d="M 120,136 L 132,184 L 136,232 L 124,232 L 114,188 L 108,146 Z"
            fill="${isLegs ? 'url(#active-muscle-grad)' : 'url(#studio-body-shading)'}"
            stroke="${isLegs ? '#FF8A3D' : '#27272F'}"
            stroke-width="0.8" />

      <!-- ── ACTIVE TARGET MUSCLES (PEAK ORANGE EMISSIVE VOLUMES) ── -->
      <!-- Pectoralis Major (Left & Right Muscle Bellies) -->
      <g filter="${isChest ? 'url(#studio-rim-glow)' : 'none'}">
        <!-- Left Pectoral -->
        <path d="M 84,58 L 103,58 L 103,88 L 78,80 Z"
              fill="${isChest ? 'url(#active-muscle-grad)' : 'url(#muscle-depth-grad)'}"
              stroke="${isChest ? '#FFA04D' : '#3A3A46'}"
              stroke-width="1.0" />
        <!-- Right Pectoral -->
        <path d="M 107,58 L 126,58 L 132,80 L 107,88 Z"
              fill="${isChest ? 'url(#active-muscle-grad)' : 'url(#muscle-depth-grad)'}"
              stroke="${isChest ? '#FFA04D' : '#3A3A46'}"
              stroke-width="1.0" />
      </g>
      <!-- Sternal Division -->
      <line x1="105" y1="58" x2="105" y2="88" stroke="#0D0D10" stroke-width="2.0" />

      <!-- Deltoids (Left & Right Shoulder Caps) -->
      <g filter="${isShoulders ? 'url(#studio-rim-glow)' : 'none'}">
        <path d="M 74,60 Q 64,68 64,80 L 76,82 Z"
              fill="${isShoulders ? 'url(#active-muscle-grad)' : 'url(#muscle-depth-grad)'}"
              stroke="${isShoulders ? '#FFA04D' : '#3A3A46'}"
              stroke-width="0.8" />
        <path d="M 136,60 Q 146,68 146,80 L 134,82 Z"
              fill="${isShoulders ? 'url(#active-muscle-grad)' : 'url(#muscle-depth-grad)'}"
              stroke="${isShoulders ? '#FFA04D' : '#3A3A46'}"
              stroke-width="0.8" />
      </g>

      <!-- Latissimus Dorsi (Flared Back Wings) -->
      <g filter="${isBack ? 'url(#studio-rim-glow)' : 'none'}">
        <path d="M 76,84 L 86,86 L 88,114 L 78,118 Z"
              fill="${isBack ? 'url(#active-muscle-grad)' : '#1A1A20'}"
              stroke="${isBack ? '#FFA04D' : '#2A2A34'}"
              stroke-width="0.8" />
        <path d="M 134,84 L 124,86 L 122,114 L 132,118 Z"
              fill="${isBack ? 'url(#active-muscle-grad)' : '#1A1A20'}"
              stroke="${isBack ? '#FFA04D' : '#2A2A34'}"
              stroke-width="0.8" />
      </g>

      <!-- ── VOLUMETRIC DOT-MATRIX SURFACE MESH ── -->
      <!-- Fine dot pattern overlaying active/inactive muscles -->
      <g fill="url(#dot-matrix-fine-white)" opacity="0.6">
        <ellipse cx="105" cy="28" rx="10" ry="13" />
        <path d="M 90,94 L 120,94 L 116,132 L 94,132 Z" />
        <path d="M 88,138 L 76,184 L 74,230 L 86,230 L 96,188 Z" />
        <path d="M 122,138 L 134,184 L 136,230 L 124,230 L 114,188 Z" />
      </g>

      <!-- Orange Dot-Matrix Overlay on Active Chest & Back -->
      ${isChest ? `
        <path d="M 84,58 L 103,58 L 103,88 L 78,80 Z" fill="url(#dot-matrix-fine-orange)" />
        <path d="M 107,58 L 126,58 L 132,80 L 107,88 Z" fill="url(#dot-matrix-fine-orange)" />
      ` : ''}

      <!-- Refined Minimal Target Callout -->
      <text x="105" y="246" fill="#FF6A00" font-family="'JetBrains Mono', monospace" font-size="7.5" font-weight="700" letter-spacing="1.5" text-anchor="middle">CHEST · BACK ACTIVE</text>
    </svg>
  `;
}

// ── 05. BIOMECHANICAL 3D INCLINE BENCH PRESS ─────────────────────────────────

/**
 * High-End 3D Incline Press Visualization
 * Features:
 *   - Genuine 30° studio-rendered incline bench
 *   - Anatomically sculpted human lifter with realistic arm articulation
 *   - Heavy Olympic Barbell with brushed metallic plates and knurled bar
 *   - Active Pectoralis Major & Anterior Deltoid illumination in PEAK orange
 *   - Ground ambient occlusion shadow
 */
export function barbellPressSVG(w = 230, h = 180) {
  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 230 180" width="${w}" height="${h}" style="overflow:visible;">
      ${getStudioDefs()}

      <!-- Ambient Occlusion Ground Shadow -->
      <ellipse cx="105" cy="162" rx="72" ry="8" fill="url(#ao-floor-shadow)" />

      <!-- ── 3D BENCH HARDWARE (Matte Industrial Steel) ── -->
      <g stroke-linecap="round">
        <!-- 30° Incline Main Support Pad Beam -->
        <line x1="44" y1="138" x2="142" y2="82" stroke="#121215" stroke-width="7" />
        <line x1="44" y1="138" x2="142" y2="82" stroke="#2A2A34" stroke-width="4.5" />
        <!-- Soft Orange Edge Highlight on Incline Pad -->
        <line x1="46" y1="135" x2="140" y2="81" stroke="#FF6A00" stroke-width="1.2" opacity="0.6" />

        <!-- Seat Pad -->
        <line x1="24" y1="140" x2="48" y2="140" stroke="#121215" stroke-width="6" />
        <line x1="24" y1="140" x2="48" y2="140" stroke="#2A2A34" stroke-width="4" />

        <!-- Structural Rig Legs -->
        <line x1="38" y1="142" x2="38" y2="160" stroke="#1C1C22" stroke-width="3" />
        <line x1="124" y1="94" x2="124" y2="160" stroke="#1C1C22" stroke-width="3" />
        <line x1="20" y1="160" x2="150" y2="160" stroke="#0E0E12" stroke-width="3" />
      </g>

      <!-- ── 3D SCULPTED LIFTER ANATOMY (Directional Lighting) ── -->
      <!-- Cranium on Headrest -->
      <circle cx="138" cy="74" r="9" fill="url(#studio-body-shading)" stroke="#3A3A46" stroke-width="0.8" />

      <!-- Thoracic Spine & Torso along Incline -->
      <path d="M 48,134 L 130,88 L 124,76 L 42,122 Z"
            fill="url(#muscle-depth-grad)"
            stroke="#2A2A34"
            stroke-width="0.8" />
      <!-- Torso Fine Dot Curvature -->
      <path d="M 48,134 L 130,88 L 124,76 L 42,122 Z" fill="url(#dot-matrix-fine-white)" opacity="0.5" />

      <!-- Legs Planted Firmly on Ground (Realistic Biomechanics) -->
      <path d="M 48,134 L 24,144 L 18,160 L 28,160 L 32,148 L 50,140 Z"
            fill="url(#studio-body-shading)"
            stroke="#272730"
            stroke-width="0.8" />

      <!-- ── TARGET ACTIVE MUSCLES: Pectorals & Anterior Deltoids ── -->
      <g filter="url(#studio-rim-glow)">
        <!-- Pectoralis Major contracting -->
        <path d="M 92,92 Q 106,80 120,82 L 116,90 Q 104,88 92,92 Z"
              fill="url(#active-muscle-grad)"
              stroke="#FFA04D"
              stroke-width="0.8" />
        <circle cx="106" cy="85" r="7" fill="url(#active-muscle-grad)" />
        <circle cx="106" cy="85" r="7" fill="url(#dot-matrix-fine-orange)" />
        <!-- Anterior Deltoid Firing -->
        <ellipse cx="92" cy="88" rx="4.5" ry="6" fill="url(#active-muscle-grad)" />
      </g>

      <!-- Pressing Arms (Articulated at 45° Angle to Chest) -->
      <!-- Left Arm: Shoulder -> Flared Elbow -> Bar Grip -->
      <path d="M 96,90 L 78,70 L 90,46 L 96,48 L 86,70 L 102,86 Z"
            fill="url(#studio-body-shading)"
            stroke="#3F3F4C"
            stroke-width="0.8" />
      <!-- Right Arm: Symmetrical Push Path -->
      <path d="M 114,82 L 126,62 L 134,46 L 140,48 L 132,64 L 120,80 Z"
            fill="url(#studio-body-shading)"
            stroke="#3F3F4C"
            stroke-width="0.8" />

      <!-- ── 3D VOLUMETRIC OLYMPIC BARBELL & PLATES ── -->
      <!-- High-Tensile Knurled Steel Bar -->
      <line x1="28" y1="46" x2="192" y2="46" stroke="#2A2A34" stroke-width="4.0" stroke-linecap="round" />
      <line x1="28" y1="46" x2="192" y2="46" stroke="#FFFFFF" stroke-width="1.2" stroke-linecap="round" />

      <!-- Knurled Grip Contact Zones -->
      <rect x="89" y="43" width="7" height="6" fill="#FFF1D6" rx="1" />
      <rect x="133" y="43" width="7" height="6" fill="#FFF1D6" rx="1" />

      <!-- Left Volumetric Olympic Discs (3D Shaded Metallic Rims) -->
      <rect x="42" y="22" width="7" height="48" rx="2" fill="url(#studio-body-shading)" stroke="#FF6A00" stroke-width="1.0" />
      <rect x="34" y="26" width="6" height="40" rx="1.5" fill="#1C1C22" stroke="#FF6A00" stroke-width="0.8" />
      <rect x="28" y="32" width="4" height="28" rx="1" fill="#141418" stroke="#3A3A46" stroke-width="0.8" />

      <!-- Right Volumetric Olympic Discs -->
      <rect x="171" y="22" width="7" height="48" rx="2" fill="url(#studio-body-shading)" stroke="#FF6A00" stroke-width="1.0" />
      <rect x="180" y="26" width="6" height="40" rx="1.5" fill="#1C1C22" stroke="#FF6A00" stroke-width="0.8" />
      <rect x="188" y="32" width="4" height="28" rx="1" fill="#141418" stroke="#3A3A46" stroke-width="0.8" />

      <!-- Refined Performance Stamp -->
      <text x="28" y="172" fill="#52525B" font-family="'JetBrains Mono', monospace" font-size="7">60.0 KG</text>
      <text x="192" y="172" text-anchor="end" fill="#FF6A00" font-family="'JetBrains Mono', monospace" font-size="7">INCLINE 30°</text>
    </svg>
  `;
}

// ── 06. PRECISION INSTRUMENTATION PROGRESS RINGS ─────────────────────────────

export function dotRingSVG(size = 120, progress = 0.75, opts = {}) {
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.40;
  const dotR = opts.dotR ?? Math.max(1.3, size * 0.022);

  const circumference = 2 * Math.PI * radius;
  const targetSpacing = opts.spacing ?? Math.max(6.8, size * 0.072);
  const count = opts.count ?? Math.round(circumference / targetSpacing);
  const activeCount = Math.round(progress * count);

  let bgCircles = '';
  let fgCircles = '';

  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + (i / count) * Math.PI * 2;
    const x = (cx + Math.cos(angle) * radius).toFixed(2);
    const y = (cy + Math.sin(angle) * radius).toFixed(2);

    if (i < activeCount) {
      fgCircles += `<circle cx="${x}" cy="${y}" r="${dotR}" fill="#FF6A00" />`;
    } else {
      bgCircles += `<circle cx="${x}" cy="${y}" r="${(dotR * 0.8).toFixed(2)}" fill="#222228" opacity="0.6" />`;
    }
  }

  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" style="overflow:visible;">
      ${getStudioDefs()}
      <g>${bgCircles}</g>
      <g filter="url(#studio-rim-glow)">${fgCircles}</g>
      <g>${fgCircles}</g>
    </svg>
  `;
}

// ── 07. MINIMAL VOLUMETRIC HUD TREND CHART ───────────────────────────────────

export function trendChartSVG(width = 440, height = 160) {
  const data = [74, 76, 78, 80, 81, 83, 85, 86];
  const padL = 36, padR = 16, padT = 18, padB = 26;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;
  const minV = 60, maxV = 100;

  const toX = (i) => padL + (i / (data.length - 1)) * chartW;
  const toY = (v) => padT + chartH - ((v - minV) / (maxV - minV)) * chartH;

  let gridLines = '';
  [60, 80, 100].forEach(v => {
    const y = toY(v).toFixed(1);
    gridLines += `
      <line x1="${padL}" y1="${y}" x2="${padL + chartW}" y2="${y}" stroke="#1E1E24" stroke-width="0.75" stroke-dasharray="2 4"/>
      <text x="${padL - 6}" y="${Number(y) + 3}" fill="#52525B" font-size="8.5" font-family="'JetBrains Mono', monospace" text-anchor="end">${v}%</text>
    `;
  });

  let pathD = '';
  let areaD = '';
  data.forEach((v, i) => {
    const x = toX(i).toFixed(1);
    const y = toY(v).toFixed(1);
    if (i === 0) {
      pathD += `M ${x} ${y}`;
      areaD += `M ${x} ${y}`;
    } else {
      pathD += ` L ${x} ${y}`;
      areaD += ` L ${x} ${y}`;
    }
  });

  const lastX = toX(data.length - 1).toFixed(1);
  const firstX = toX(0).toFixed(1);
  const bottomY = (padT + chartH).toFixed(1);
  areaD += ` L ${lastX} ${bottomY} L ${firstX} ${bottomY} Z`;

  let pointDots = '';
  data.forEach((v, i) => {
    const x = toX(i).toFixed(1);
    const y = toY(v).toFixed(1);
    pointDots += `
      <circle cx="${x}" cy="${y}" r="2.6" fill="#FF6A00" filter="url(#studio-rim-glow)"/>
      <circle cx="${x}" cy="${y}" r="1.3" fill="#FFF1D6"/>
    `;
  });

  const lastY = toY(data[data.length - 1]);
  const pillW = 34, pillH = 18;
  const pillX = Number(lastX) - pillW - 6;
  const pillY = lastY - pillH / 2;

  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" height="${height}">
      ${getStudioDefs()}
      ${gridLines}
      <!-- Volumetric Gradient Area -->
      <path d="${areaD}" fill="url(#chart-volumetric-grad)" />
      <!-- Restrained 1.5px Laser Line -->
      <path d="${pathD}" fill="none" stroke="#FF6A00" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" filter="url(#studio-rim-glow)"/>
      <path d="${pathD}" fill="none" stroke="#FFA04D" stroke-width="1.0" stroke-linecap="round" stroke-linejoin="round"/>
      ${pointDots}
      <!-- Minimalist Metric Pill -->
      <g transform="translate(${pillX}, ${pillY})">
        <rect width="${pillW}" height="${pillH}" rx="4" fill="#121215" stroke="#FF6A00" stroke-width="1"/>
        <text x="${pillW / 2}" y="12" fill="#FF6A00" font-size="9.5" font-weight="700" font-family="'JetBrains Mono', monospace" text-anchor="middle">86%</text>
      </g>
    </svg>
  `;
}
