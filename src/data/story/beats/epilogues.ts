// Role epilogues, played after the ending and before Pip's final message. Each role has a "done" and a "not done" variant.
// done = state.story.roleObjective.done. Both are warm; "not done" never scolds.

import { L, N } from '../types';
import type { Beat, ByRole } from '../types';

const done: ByRole<Beat> = {
  engineer: [
    N('Epilogue: Rebuild the Lattice.'),
    L('wren', 'Six relays at full strength. The net has never been this steady. We have started calling it the Lattice, and meaning it kindly.', 'happy'),
    L('strand', 'Command wants you to draw what comes next. A chain of relays that listens as well as it speaks. The {c:orange}Long Array{/c}. It is yours.', 'proud'),
    L('robot', 'Blueprint drafted. I have already started pouring the foundation. It will be a very good array.', 'proud'),
  ],
  scout: [
    N('Epilogue: Find Pathfinder-1.'),
    L('strand', 'Your trail led to a quiet valley in The Quiet. Eleven survey team members, older, grayer, alive. They never stopped listening.', 'happy'),
    L('partner', 'They had repainted every buoy by hand for forty years. They had a bell. They had a recipe for lake bread. I am still thinking about the bread.', 'happy'),
    L('robot', 'Pathfinder-1 is home. The trail is closed. The last marker reads: found.', 'proud'),
  ],
  scientist: [
    N('Epilogue: Understand the Hush.'),
    L('wren', 'Five fragments scanned. Your paper is already on every desk on Nova: "A Field Guide to the Choir." It begins, "We were loud."', 'happy'),
    L('strand', 'Command is rewriting the manual on radio, because of you. It is two pages long. Page one says: listen first.', 'proud'),
    L('robot', 'Research complete. I have cross-referenced the chord. I would like to name an equation after Pip. May I?', 'happy'),
  ],
  military: [
    N('Epilogue: Secure the Frontier.'),
    L('strand', 'Five colonies safe because you stood between them and trouble. Command has renamed the Frontier Guard after your robot\'s call sign.', 'proud'),
    L('partner', 'They are making you a statue. A small, honest one. Four feet tall. It holds a thermos.', 'happy'),
    L('robot', 'Frontier secure. Specialist, it has been an honor to stand beside you.', 'proud'),
  ],
};

const notDone: ByRole<Beat> = {
  engineer: [
    N('Epilogue: Rebuild the Lattice.'),
    L('wren', 'The Lattice is not finished. The relays you restored are carrying more than anyone planned for. It will hold until the next engineer arrives.', 'neutral'),
    L('robot', 'I have saved the unfinished blueprints. If you ever want to build the rest, I am ready.', 'happy'),
  ],
  scout: [
    N('Epilogue: Find Pathfinder-1.'),
    L('strand', 'We did not find Pathfinder-1. But the buoys are still blinking, out there past the lanes. Somebody keeps them lit.', 'neutral'),
    L('robot', 'I have saved the trail. If you ever want to follow it, I know where to start. I am very good at starting.', 'happy'),
  ],
  scientist: [
    N('Epilogue: Understand the Hush.'),
    L('wren', 'The Hush is understood well enough to end. Understood completely? Nobody knows. Maybe nobody ever will.', 'neutral'),
    L('robot', 'I have saved my unanswered questions. There are four hundred and twelve. I find them very comforting.', 'happy'),
  ],
  military: [
    N('Epilogue: Secure the Frontier.'),
    L('strand', 'The frontier is quiet, and quiet is a kind of safe. Not all five colonies sleep easy yet. Some day, they will.', 'neutral'),
    L('robot', 'I have not finished my watch. I will not finish until you tell me to. I would like to keep standing.', 'proud'),
  ],
};

export const EPILOGUE_BEATS: Readonly<Record<string, Beat>> = {
  epilogue_engineer_done: done.engineer,
  epilogue_engineer_notdone: notDone.engineer,
  epilogue_scout_done: done.scout,
  epilogue_scout_notdone: notDone.scout,
  epilogue_scientist_done: done.scientist,
  epilogue_scientist_notdone: notDone.scientist,
  epilogue_military_done: done.military,
  epilogue_military_notdone: notDone.military,
};
