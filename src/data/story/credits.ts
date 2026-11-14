// Credits roll. "Prox" is the only real name. Each line must fit the credits column (<= 44 characters).

export interface CreditsSection {
  heading: string;
  lines: string[];
}

export const CREDITS_TITLE = 'SIGNALFALL';

export const CREDITS: readonly CreditsSection[] = [
  { heading: 'A game by', lines: ['The SIGNALFALL team'] },
  { heading: 'Created from the brief by', lines: ['Prox'] },
  { heading: 'Story and Dialogue', lines: ['The narrative team', 'Every word, with care'] },
  { heading: 'Art', lines: ['Drawn pixel by pixel, by code', 'Sprites, tiles, portraits, ships', 'Every world of the Outer Reach'] },
  { heading: 'Music and Sound', lines: ['Composed and synthesized live', 'Not a single recorded sample', 'The unanswered signal, answered'] },
  { heading: 'Engine and Systems', lines: ['A small engine, built for this', 'Galaxy, planets, combat, ships'] },
  { heading: 'The Cast', lines: ['Dr. Imani Castell', 'Lt. Ana Moreno', 'Bram Okafor and Wren Vale', 'Chef Lin, Dr. Sato, Gizmo', 'Col. Ruth Adebayo-Strand', 'Juno Reyes', 'CORA', 'Mayor Ottilie Brandt and Tamsin', 'The Keepers of the five Lighthouses', 'The Warden', 'The Choir'] },
  { heading: 'And', lines: ['Dana, Teo, Pip and Biscuit', 'Who kept the other half of the radio'] },
  { heading: 'Special thanks', lines: ['To everyone who has ever stopped', 'talking long enough to listen'] },
  { heading: '', lines: ['Thank you for playing.'] },
  { heading: '', lines: ['Call someone you love.'] },
];

/** Plain text of the whole roll (for the credits scene's fallback and for tests). */
export function creditsText(): string[] {
  const out: string[] = [CREDITS_TITLE, ''];
  for (const s of CREDITS) {
    if (s.heading) out.push(s.heading.toUpperCase());
    out.push(...s.lines, '');
  }
  return out;
}
