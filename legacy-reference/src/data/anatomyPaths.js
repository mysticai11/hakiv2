/**
 * Classical Heroic Anatomical Vector System (200x340 coordinate space, midline x = 100).
 * Single source of truth for BodyHeatmapSvg and Canvas Share Posters.
 * Proportions: ~8.5-head athletic canon, broad deltoid-to-waist V-taper (~2.2x),
 * natural lat-cleared arm hang, swept teardrop quads, diamond calves,
 * and tight 1-2px sculptural muscle clefts.
 */

export const ANATOMY_VIEWBOX = { w: 200, h: 340 };

// Seamless symmetrical athletic silhouettes (head + jawline + neck + proud stance torso + arms + legs)
export const FRONT_BODY_SHELL = [
  // Chiseled Cranium & Angular Jawline (center x = 100)
  'M 100 10 C 109 10, 113 17, 111 26 C 110 33, 108 38, 104 42 C 102 44, 98 44, 96 42 C 92 38, 90 33, 89 26 C 87 17, 91 10, 100 10 Z',
  // Unified Heroic Body Frame
  'M 91 39 C 91 46, 87 51, 77 54 C 66 57, 55 59, 46 65 C 39 71, 37 82, 37 94 C 35 106, 33 119, 34 132 C 29 144, 26 158, 26 173 C 22 179, 21 189, 25 196 C 28 199, 31 196, 33 189 C 34 185, 36 184, 37 187 C 39 188, 40 183, 39 175 L 36 171 C 41 159, 46 146, 48 134 C 52 121, 56 108, 59 95 C 62 110, 68 124, 72 136 C 72 145, 68 156, 65 167 C 59 187, 59 213, 68 239 C 69 245, 68 251, 66 258 C 63 274, 65 292, 72 311 L 71 319 C 64 326, 65 332, 75 332 C 81 332, 84 327, 82 320 L 81 310 C 86 293, 88 276, 85 259 C 84 252, 85 245, 87 238 C 92 218, 96 196, 98 176 C 99 174, 101 174, 102 176 C 104 196, 108 218, 113 238 C 115 245, 116 252, 115 259 C 112 276, 114 293, 119 310 L 118 320 C 116 327, 119 332, 125 332 C 135 332, 136 326, 129 319 L 128 311 C 135 292, 137 274, 134 258 C 132 251, 131 245, 132 239 C 141 213, 141 187, 135 167 C 132 156, 128 145, 128 136 C 132 124, 138 110, 141 95 C 144 108, 148 121, 152 134 C 154 146, 159 159, 164 171 L 161 175 C 160 183, 161 188, 163 187 C 164 184, 166 185, 167 189 C 169 196, 172 199, 175 196 C 179 189, 178 179, 174 173 C 174 158, 171 144, 166 132 C 167 119, 165 106, 163 94 C 163 82, 161 71, 154 65 C 145 59, 134 57, 123 54 C 113 51, 109 46, 109 39 Z',
];

export const BACK_BODY_SHELL = [...FRONT_BODY_SHELL];

// Backward-compatible structural path alias
export const FRONT_STRUCTURE_PATHS = FRONT_BODY_SHELL;
export const BACK_STRUCTURE_PATHS = BACK_BODY_SHELL;

// Sculptural anatomical landmark micro-lines (clavicles, forearm brachioradialis, Adonis iliac V-cut, patella, lumbar furrow)
export const FRONT_DETAIL_PATHS = [
  'M 93 44 C 95 51, 97 56, 99 61 M 107 44 C 105 51, 103 56, 101 61', // Sternocleidomastoid neck lines
  'M 64 62 Q 82 67 99 64 M 136 62 Q 118 67 101 64', // Clavicles
  'M 35 137 C 33 147, 32 158, 30 168 M 165 137 C 167 147, 168 158, 170 168', // Forearm brachioradialis ridge
  'M 72 146 Q 84 160 96 168 M 128 146 Q 116 160 104 168', // Adonis belt / Iliac crest V-cut
  'M 72 243 Q 78 239 84 243 M 116 243 Q 122 239 128 243', // Patella arcs
];

export const BACK_DETAIL_PATHS = [
  'M 100 48 L 100 144', // Erector spinal furrow
  'M 36 137 C 33 148, 32 158, 30 168 M 164 137 C 167 148, 168 158, 170 168', // Posterior forearms
  'M 72 183 Q 84 188 96 184 M 128 183 Q 116 188 104 184', // Gluteal folds
  'M 73 244 Q 78 246 83 244 M 117 244 Q 122 246 127 244', // Knee crease
];

// Tight-fitted Bezier Anterior Muscle Groups
export const FRONT_MUSCLE_PATHS = [
  // Sweeping Upper Trapezius
  { id: 'back', d: 'M 91 46 C 88 53, 78 57, 65 60 C 74 63, 86 63, 98 60 Z' },
  { id: 'back', d: 'M 109 46 C 112 53, 122 57, 135 60 C 126 63, 114 63, 102 60 Z' },

  // Broad Capped Lateral & Anterior Deltoids
  { id: 'shoulders', d: 'M 63 61 C 47 64, 38 72, 39 91 C 43 94, 50 92, 56 84 C 60 76, 63 68, 63 61 Z' },
  { id: 'shoulders', d: 'M 137 61 C 153 64, 162 72, 161 91 C 157 94, 150 92, 144 84 C 140 76, 137 68, 137 61 Z' },

  // Full Square Pectoralis Major Shelf
  { id: 'chest', d: 'M 65 63 C 77 65, 91 66, 99 68 L 99 95 C 83 98, 65 94, 59 83 C 59 73, 61 66, 65 63 Z' },
  { id: 'chest', d: 'M 135 63 C 123 65, 109 66, 101 68 L 101 95 C 117 98, 135 94, 141 83 C 141 73, 139 66, 135 63 Z' },

  // Sculpted Biceps Brachii Peak
  { id: 'biceps', d: 'M 40 94 C 35 106, 35 121, 41 130 C 46 131, 51 124, 55 111 C 57 102, 56 96, 51 92 Z' },
  { id: 'biceps', d: 'M 160 94 C 165 106, 165 121, 159 130 C 154 131, 149 124, 145 111 C 143 102, 144 96, 149 92 Z' },

  // Core — 6-Pack Rectus Abdominis (Clean 4-tier) + Tapered Obliques
  { id: 'core', d: 'M 86 99 C 91 100, 95 100, 99 99 L 99 113 C 94 114, 89 113, 85 111 Z' },
  { id: 'core', d: 'M 114 99 C 109 100, 105 100, 101 99 L 101 113 C 106 114, 111 113, 115 111 Z' },
  { id: 'core', d: 'M 85 115 C 90 116, 95 116, 99 115 L 99 129 C 94 130, 89 129, 85 127 Z' },
  { id: 'core', d: 'M 115 115 C 110 116, 105 116, 101 115 L 101 129 C 106 130, 111 129, 115 127 Z' },
  { id: 'core', d: 'M 86 131 C 90 132, 95 132, 99 131 L 99 156 C 93 156, 89 150, 86 143 Z' },
  { id: 'core', d: 'M 114 131 C 110 132, 105 132, 101 131 L 101 156 C 107 156, 111 150, 114 143 Z' },
  // Tapered Obliques & Serratus Frame
  { id: 'core', d: 'M 65 96 C 72 100, 79 104, 83 109 C 82 124, 82 136, 84 148 C 77 144, 73 136, 72 126 C 70 115, 67 105, 65 96 Z' },
  { id: 'core', d: 'M 135 96 C 128 100, 121 104, 117 109 C 118 124, 118 136, 116 148 C 123 144, 127 136, 128 126 C 130 115, 133 105, 135 96 Z' },

  // Sweeping Quadriceps (Lateralis Sweep + Rectus Femoris + Vastus Medialis Teardrop)
  { id: 'quads', d: 'M 68 164 C 78 169, 88 172, 95 174 C 93 197, 89 221, 83 237 C 76 239, 70 236, 67 226 C 61 205, 62 182, 68 164 Z' },
  { id: 'quads', d: 'M 132 164 C 122 169, 112 172, 105 174 C 107 197, 111 221, 117 237 C 124 239, 130 236, 133 226 C 139 205, 138 182, 132 164 Z' },
  // Vastus Medialis Teardrop accent
  { id: 'quads', d: 'M 95 190 C 95 207, 92 225, 86 237 C 82 235, 82 227, 85 215 C 88 204, 92 196, 95 190 Z' },
  { id: 'quads', d: 'M 105 190 C 105 207, 108 225, 114 237 C 118 235, 118 227, 115 215 C 112 204, 108 196, 105 190 Z' },

  // Anterior Calf Medial Flare
  { id: 'calves', d: 'M 83 257 C 87 268, 86 286, 81 301 L 78 298 C 80 282, 81 269, 80 257 Z' },
  { id: 'calves', d: 'M 117 257 C 113 268, 114 286, 119 301 L 122 298 C 120 282, 119 269, 120 257 Z' },
];

// Tight-fitted Bezier Posterior Muscle Groups (Diamond Traps, Broad V-Taper Lats, Glutes, Hamstrings, Calves)
export const BACK_MUSCLE_PATHS = [
  // Posterior & Lateral Deltoid Caps
  { id: 'shoulders', d: 'M 63 61 C 47 64, 38 72, 39 91 C 44 92, 50 89, 56 82 C 60 75, 62 67, 63 61 Z' },
  { id: 'shoulders', d: 'M 137 61 C 153 64, 162 72, 161 91 C 156 92, 150 89, 144 82 C 140 75, 138 67, 137 61 Z' },

  // Sculpted Diamond Trapezius (Upper + Mid + Lower Kite converging along spine)
  { id: 'back', d: 'M 92 46 L 100 50 L 108 46 C 115 53, 125 57, 134 60 C 126 74, 112 91, 100 108 C 88 91, 74 74, 66 60 C 75 57, 85 53, 92 46 Z' },
  // Sweeping Latissimus Dorsi & Teres Major Wings (Heroic V-taper)
  { id: 'back', d: 'M 63 75 C 74 85, 86 98, 98 112 L 98 142 C 88 140, 78 130, 72 117 C 66 102, 61 88, 63 75 Z' },
  { id: 'back', d: 'M 137 75 C 126 85, 114 98, 102 112 L 102 142 C 112 140, 122 130, 128 117 C 134 102, 139 88, 137 75 Z' },

  // Triceps Horseshoe Profiles (Lateral + Long Heads)
  { id: 'triceps', d: 'M 40 94 C 35 106, 35 121, 41 130 C 46 131, 51 124, 55 111 C 57 102, 56 96, 51 92 Z' },
  { id: 'triceps', d: 'M 160 94 C 165 106, 165 121, 159 130 C 154 131, 149 124, 145 111 C 143 102, 144 96, 149 92 Z' },

  // Sculpted Gluteus Maximus Hemispheres
  { id: 'glutes', d: 'M 73 145 C 82 147, 91 148, 99 149 L 99 182 C 84 186, 70 181, 66 169 C 65 160, 68 152, 73 145 Z' },
  { id: 'glutes', d: 'M 127 145 C 118 147, 109 148, 101 149 L 101 182 C 116 186, 130 181, 134 169 C 135 160, 132 152, 127 145 Z' },

  // Athletic Hamstrings
  { id: 'hamstrings', d: 'M 67 184 C 77 187, 88 188, 97 187 C 96 207, 93 224, 88 238 C 79 240, 72 237, 68 228 C 63 214, 63 198, 67 184 Z' },
  { id: 'hamstrings', d: 'M 133 184 C 123 187, 112 188, 103 187 C 104 207, 107 224, 112 238 C 121 240, 128 237, 132 228 C 137 214, 137 198, 133 184 Z' },

  // High-Diamond Gastrocnemius Calves
  { id: 'calves', d: 'M 68 254 C 74 251, 82 252, 86 256 C 89 271, 86 289, 81 304 L 72 304 C 66 289, 65 271, 68 254 Z' },
  { id: 'calves', d: 'M 132 254 C 126 251, 118 252, 114 256 C 111 271, 114 289, 119 304 L 128 304 C 134 289, 135 271, 132 254 Z' },
];
