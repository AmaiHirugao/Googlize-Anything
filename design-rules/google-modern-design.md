# Google Modern Design (Static Design Rules)

Apply Google's AI-era (2025-2026) visual identity and color craft to company logos, app icons, and brand marks. The color palette is the foundation of this style: hand-picked, high-luminance hue-shifted gradients replace flat fills and chalky linear tints, expressing calm digital "energy" inside crisp, recognizable silhouettes.

## Palette Selection Modes (Critical)

Always determine which mode applies before choosing any colors:

### Mode 1: Reference-Anchored Mode (Default when a reference exists)

Use this mode whenever an existing brand, reference image, SVG, or original brand color is provided and the user has NOT specified an overriding color theme.

1. **Lock the Original Color as the Key Color**: Identify the reference's signature color and make it the unmistakable dominant hue (~65-75% of the icon's visual weight). Avoid cluttering individual tool or brand icons with arbitrary multi-color rainbows; dominant single-hue icons are recognized significantly faster.
2. **Build a Hue-Shifted High-Luminance Pairing**: Do not lighten the key color with chalky white tinting. Instead, rotate the hue smoothly into a neighboring spectrum as luminance increases, mirroring how physical light shifts across a surface:
   - **Blue key color** -> shifts toward luminous periwinkle or electric sky-cyan.
   - **Red key color** -> shifts toward vibrant coral-pink or YouTube-style magenta (avoiding harsh pure RGB burn-in while keeping warmth and forward energy).
   - **Yellow key color** -> shifts toward warm sunlit peach or soft blush-pink glow.
   - **Green key color** -> shifts toward fresh mint, aqua, or crisp sky-cyan.
   - **Violet / Indigo key color** -> shifts toward luminous periwinkle or electric ice-blue.
   - **Neutral / Monochrome key color (black, gray, white)** -> introduce a subtle, refined cool-slate or brand-appropriate single-hue energy accent unless the user asks for colorization.
3. **Reserve Multi-Color Spectrums**: Use full 4-color Google-style spectrums only when the reference itself is a multi-color foundational platform mark or the user explicitly requests it.

### Mode 2: Free Theme Mode (When the user specifies a theme)

Use this mode whenever the user provides a specific creative theme, mood, motif, or custom color direction (for example, "sunset energy", "cosmic horizon", or "warm-toned version").

1. **Act Freely on Palette Choice**: You are not bound to the brand's original color. Freely compose an expressive palette that best embodies the user's theme.
2. **Keep Google's Color Craft**: Still apply hue-shifting, high-saturation adjacent spectral bridges, and internal luminance so the result feels authentically part of Google's modern gradient language rather than a generic rainbow.

## Core Design Principles

1. **Color Palette Is Everything (Hue-Shifting Over Math)**: Hand-pick luminous companion hues that feel vibrant in context. Never interpolate directly across complementary hues (such as red straight into green), which creates muddy gray or brown midtones; always route through a bright neighboring bridge hue.
2. **The "1 + 1 = 3" Chromatic Intersection**: Where geometric planes or overlapping translucent shapes meet, use additive internal luminance that sparks an unexpected luminous third hue (for example, overlapping blues igniting into vibrant violet, or warm yellow blooming into glowing blush pink at the center) rather than darkening into muddy shadows.
3. **Directional Energy and Soft Diffusion**: Apply a clear directional flow (often a 45-degree diagonal signifying forward movement) combined with soft radial light diffusion masked inside razor-sharp silhouette edges.
4. **Standalone Silhouette Strength**: Keep shapes bold, iconic, and recognizable even if color is stripped away (such as monochrome or small 32px-192px icon sizes). Favor smooth, friendly contours and slightly softened corners; avoid 3D bevels, drop shadows, or cluttered fine lines.

## Reference Hue-Shifted Pairings

- **Blue Anchor**: `#2B7FFF` / `#4285F4` -> `#5BA4FF` -> `#A8B5FF` (periwinkle highlight)
- **Red Anchor (YouTube / Coral Family)**: `#FF0033` / `#FF3B30` -> `#FF2E63` (coral magenta) -> `#FF4D8D` (magenta glow) or `#FF6B2B` (coral orange)
- **Yellow Anchor**: `#FFCE0A` / `#FBBC04` -> `#FFDF6B` -> `#FFC2E2` (warm blush-pink bloom)
- **Green Anchor**: `#0FBC5F` / `#34A853` -> `#1ED77A` -> `#7EE8FA` (mint-sky highlight)
- **Violet Anchor**: `#6E48FF` -> `#8C7BFF` -> `#A3C8FF` (periwinkle-ice highlight)

## Programmatic SVG / Monochrome Mask Pipeline

1. **Supersample the Mask**: Render the vector path at 4x target resolution (for example, 768x768 for 192x192 output) for crisp antialiased edges.
2. **Build the Hue-Shifted Gradient Field**: Anchor 65-75% of the field in the key color (Mode 1) or themed palette (Mode 2), transition smoothly along a curved 45-degree diagonal with smoothstep stops, layer 2 to 3 soft Gaussian radial luminance blooms, and apply gentle Gaussian blur to eliminate banding.
3. **Composite and Output Lossless PNG**: Mask with the supersampled alpha, downsample with Lanczos resampling to the target size (default 192x192, or higher Retina resolution if requested), and save as lossless PNG (never JPEG).
