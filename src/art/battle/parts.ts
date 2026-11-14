// Registry of mutation parts (28). Each part draws per view (down, up, right) and per chassis size class.
import type { PartDef } from './kit';
import { antenna_array, crystal_spikes, horns, spines } from './partsA';
import { choir_crystals, radar_dish, signal_halo, solar_fins, vent_stacks } from './partsB';
import { armor_plates, coral_growth, eye_cluster, frost_crust, magma_cracks, shell, spore_pods, tendrils } from './partsC';
import { claws, extra_legs, fins, saw_blades, tank_treads, wings } from './partsD';
import { cooling_fans, drill_nose, ion_coils, tail_stinger, thruster_pack } from './partsE';

const ALL: PartDef[] = [
  crystal_spikes, spines, antenna_array, horns, vent_stacks, radar_dish, solar_fins, signal_halo, choir_crystals,
  armor_plates, shell, magma_cracks, frost_crust, coral_growth, spore_pods, eye_cluster, tendrils,
  extra_legs, wings, tank_treads, fins, saw_blades, claws, drill_nose, cooling_fans, ion_coils, thruster_pack, tail_stinger,
];
export const PARTS: Readonly<Record<string, PartDef>> = Object.fromEntries(ALL.map((p) => [p.id, p]));
export const PART_IDS: readonly string[] = ALL.map((p) => p.id);
