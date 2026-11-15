// Signal Index lore for mutated species: one line per (mutation line, tier); {noun} is the chassis noun.
// Voice: the robots (and the animals) adapted alone for years; the Hush took the colonies; the Choir waits in the Quiet.

export const LINE_LORE: Readonly<Record<string, readonly [string, string, string, string]>> = {
  thermal: [
    'A {noun} that sheltered by a geothermal vent through the first winter of the Hush and never left.',
    'Its vents open when it is afraid. This {noun} is afraid most of the time.',
    'Slag has grown into the joints of this {noun}. It moves like something poured.',
    'An old {noun} that runs hotter than the rock it walks on. The ground behind it glows for an hour.',
  ],
  cryo: [
    'Frost settled on this {noun} one night and it simply kept the frost.',
    'A {noun} sealed in its own ice shell. It thaws one limb at a time when it needs to.',
    'The shell of this {noun} is thicker than its frame now. Nobody remembers what is inside.',
    'A {noun} that has not been warm in decades. Snow does not melt where it stands.',
  ],
  ion: [
    'A {noun} that learned to drink from storm fronts after its charging pad went dark.',
    'Coils grew along the spine of this {noun} like ivy. It hums before it strikes.',
    'This {noun} carries more charge than the colony grid it was built for.',
    'Lightning finds this {noun} on purpose now. It goes out to meet it.',
  ],
  kinetic: [
    'This {noun} bolted scrap to itself after its first bad fall, then kept bolting.',
    'Plate over plate: a {noun} that answers every dent with more armour.',
    'A {noun} so heavily plated that it no longer bothers to dodge.',
    'Walking siege-iron. Whatever this {noun} was, it is mostly armour now.',
  ],
  signal: [
    'Crystal is growing from the antenna of this {noun}. It rings faintly in the wind.',
    'A {noun} that hums the last message it ever received, over and over.',
    'Its crystals pick up voices from colonies that went silent years ago.',
    'A {noun} grown into a lattice of singing crystal. Instruments drift near it.',
  ],
  corrosive: [
    'A {noun} that waded through a spill and came out changed. It leaves green prints.',
    'This {noun} weeps acid from every seam. Other machines give it room.',
    'Most of the original {noun} has been eaten away and replaced with something that eats back.',
    'A {noun} that dissolves what it touches and is never quite the same shape twice.',
  ],
  aquatic: [
    'A {noun} that walked into the sea during the evacuation and learned to stay under.',
    'Barnacles and coral ride on this {noun}. It surfaces to look at the sky, then sinks again.',
    'Deep pressure folded this {noun} into a new shape. It breathes water through its vents.',
    'Something vast and patient that used to be a {noun}. Fishing boats once named it.',
  ],
  aerial: [
    'A {noun} that rode a thermal one day and refused to come down.',
    'This {noun} grew wings out of its own panels. It lands only to rest its motors.',
    'A {noun} that lives in the cloud deck and drops on anything that glints.',
    'The storm front is where this {noun} lives now. It rides the edge of every gale.',
  ],
  burrowing: [
    'A {noun} that dug in during the first meteor storm and found it liked the dark.',
    'This {noun} tunnels under the old colony roads. The roads sag where it sleeps.',
    'A {noun} with a drill where its face used to be. It hears you through the rock.',
    'Whole valleys are hollow where this {noun} has been. It surfaces only to fight.',
  ],
  swarm: [
    'This {noun} split itself into pieces to survive, and the pieces never rejoined.',
    'A {noun} that is several {noun}s, maybe. It counts differently every time.',
    'A drifting cloud of parts that remembers being a single {noun}.',
    'A {noun} legion that moves like weather. It shares one opinion: yours is wrong.',
  ],
  solar: [
    'This {noun} turns its whole body toward the sun like a flower.',
    'Panels have grown across the back of this {noun}. It goes still at dusk.',
    'A {noun} that stores a whole summer inside and spends it all at once.',
    'At noon this {noun} is too bright to look at. At night it dreams of noon.',
  ],
  choir: [
    '',
    '',
    'A {noun} that heard the Choir in the Quiet and started answering.',
    'The Choir speaks through this {noun} now. Its own voice is a whisper underneath.',
  ],
};

export function loreFor(line: string, tier: number, noun: string): string {
  const t = LINE_LORE[line]?.[tier - 1] ?? 'It adapted alone, out where no one was watching.';
  return t.replace(/\{noun\}/g, noun);
}
