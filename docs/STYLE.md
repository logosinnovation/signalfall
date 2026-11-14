# SIGNALFALL — Style Guide (art, audio, writing, originality)

## Originality (hard rules)
- The brief's reference image and FTL lend **style and mechanics only**. Do not reproduce any existing game's characters, sprites, trainer/hero look (no red cap kid), town layouts, ship layouts, UI layouts, names, logos or music. No Pokémon/FTL names (no "Kestrel", "Federation", "Professor", "Pokédex", "Rebel fleet", etc.).
- Everything is drawn by code in this repo. No downloaded assets, fonts, samples or CDNs. The build must run offline from one HTML file.

## Visual target: "lit diorama" HD-2D
- **Pixel density is law: 16 texels = 1 world unit** for every texture and sprite. Never scale a texture so its pixels differ in size from neighbours. Characters are 16×24 px (1 × 1.5 units, chibi proportions). Small robots 16×16, larger ones up to 24×24 or 32×32. Tiles 16×16.
- Camera: perspective, ~32° FOV, pitched ~50° down, framing ~13–16 units across. Smooth follow with slight lead.
- Lighting sells the look: a low key light (sun) so **shadows are long and fall back-right** (toward −Z and +X). Hemisphere ambient tinted by the area. Practical lights (lamps, screens, lava) are emissive + bloom, with a few point lights.
- Post: bloom (glowing lights only), tilt-shift depth blur at top and bottom, vignette, gentle color grade per area, optional film grain. Full-resolution render; the pixels come from textures, not from downscaling the frame.
- **Flat sprites** (characters, robots, NPCs, enemies, small props) stand upright and cast silhouette shadows. **Extruded sprites** (pixel art given thickness) for fences, trees, signposts, antennas, crystals. **Textured blocks** for terrain, walls and buildings.
- Every sprite has a 1-px dark outline (not pure black: use the darkest shade of its own hue), light from upper-left, 3–5 shades per material, no pillow shading, no banding, sparing dithering. Readable silhouettes at 1×.
- Not the Game Boy green palette ("way too green"). Full color, but every area has a dominant hue story:
  - Earth / Cape Meridian: warm late-afternoon gold, teal sea, white academy stone, Space Force navy.
  - The Phoenix: cool steel interior, warm cargo-bay lights, deep blue space, Earth blue-green in the viewport.
  - Nova Galactica: grey-lilac regolith, white habitat panels, cyan and amber running lights, black sky with a huge Earth.
  - Station X: harsh sodium-orange floodlights, red warning strobes, razor wire.
  - Ship interior: cozy — warm wood-tone bunks, teal consoles, amber floor lights.
  - Biomes: Terran (green/gold), Ocean (turquoise/coral), Ice (pale blue/lilac), Magma (black rock, orange-red glow), Gas Giant (peach/violet cloud decks), Desert (ochre/rust), Jungle (deep green/magenta flowers), Barren (slate/rust), Toxic (sickly green/purple), Crystal (indigo with cyan/pink crystals).
- Role colors (Decided): Engineer **orange**, Scout **violet**, Scientist **white + cyan**, Military **olive**. UI accents reuse them.
- Hushed robots read instantly: their color drains to grey, eyes glow magenta, static flickers over them (scanline jitter frames).

## Master palette (anchor colors; derive ramps from these)
```
ink        #141420   (outline base; tint per hue)
night      #0b0e1f   space      #070918   deep navy #1b2448
steel      #5b6378 #7a849c #a9b4c9 #d6dde9   white #f2f5fb
regolith   #6c6980 #8d8a9c #a5a2b3 #c3c0ce
cyan       #1a7f9e #2fb7d6 #6fe6ff #c8f8ff    (tech lights, Scientist)
amber      #8a4b12 #d9822b #ffb85c #ffe2a8    (warm lights)
orange     #7a2e10 #c4531e #ff8a3d #ffc08a    (Engineer)
violet     #3b1f6b #6a3fb5 #9c6bff #d2b8ff    (Scout)
olive      #2f3a1c #556b2f #7f9446 #b8c77a    (Military)
red        #6b1022 #c42a3c #ff5a5f #ffb3b3    (alarm, danger)
magenta    #6b0f5a #c2187f #ff4fd8            (the Hush)
green      #1f4d2b #2f7d3a #5fb34a #a6e07a    (Terran grass)
skin ramps: #f6d2b8/#e0a987/#b97a59 · #e9b48f/#c88a63/#9a5f42 · #c58c62/#9b623f/#6e4129 · #8d5a3b/#6a4029/#43281a
```

## UI
- Pixel UI on a canvas at a 640×360 virtual resolution, integer-scaled. Bitmap fonts drawn in code (no web fonts).
- Panels: deep-navy glass (#0b0e1f at ~88%) with a 1-px light edge and a 1-px cyan inner line; corner notches. Selected items get the role accent color and a bouncing ▶ cursor.
- Dialogue: bottom box, 48×48 portrait at left, name tag, typewriter text with per-speaker voice blips, ▼ advance indicator.
- Every interaction has sound and motion: hover tick, confirm chime, panel slide-in (120 ms ease-out), number pops.

## Audio direction
- Procedural Web Audio: chip-style voices (pulse, triangle, noise) **plus** modern warmth (detuned saw pads, filtered plucks, sub bass, convolution reverb, ping-pong delay, sidechain-ish ducking).
- Memorable main theme ("Signalfall" motif: a 5-note rising call that ends unresolved — the unanswered signal). Reprise it in the ending, resolved.
- Every area has music + ambience. Combat layers on top of exploration (intensity parameter).
- Original compositions only. No melodies from existing games.

## Writing
- Warm, crisp, human. Lines are short (≤ 2 lines in the dialogue box, ≤ 3 pages per beat). Humor from character, not jokes.
- The player is "you" / "Specialist {name}". Never gender the player.
- Every named NPC has a want and a voice. Background NPCs get one memorable line each.
- Comm fragments are broken: `...this is Halc—n relay... *static* ...don't let them—` — dread through gaps.
- Robots speak in short status-like lines with personality (Engineer: practical; Scout: eager; Scientist: curious; Military: dry, protective).
