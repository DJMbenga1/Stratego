# Wrenhaven Watch

The eighth expedition unlocks on reaching Floor VI. It fields up to 13 pieces plus the Lullaby (14 on an old eight-column board) and starts with a Bell Snare, a Drop Grate, four movers and two salvage.

## Traps

- **Bell Snare.** When it destroys an attacker, it tells you which hidden horrors beside the attacker's starting square are rank 4 or higher. The Gamekeeper’s Tripwire relic and Warden use the same comparison. The largest available radius applies once.
- **Drop Grate.** Once a fight, slide it one square onto an empty space. Moving reveals it to the horrors. A Creeping refit adds an extra step.

Both count as traps for attacks, vaulting, Draw the Wire, and salvage. The horrors can clear either with a 3 unless another rule changes the fight.

## The line advances

- Toggle **Lay behind**, then make a one-square step. The mover leaves a visible Bell Snare on the square it left and spends one salvage. The toggle resets after a trap is laid.
- A mover can vault a friendly trap to strike the horror immediately beyond it. Resolve the attack normally. A vault can capture the Volume.

## The strongroom

With two of your traps shown beside your Lullaby (each truly shown, not a face or shown from the start), an attack on the
Lullaby fails and the attacker falls (`mods.strongroom`, `Engine.strongroomed`). The rule reads public facts only, so the
odds, the horrors' fight table (`AI.fightFlags` bit 8) and the clash agree. A 3 that clears one of the two opens the
strongroom again; the horrors' answer is the 3 they always had.

## Draw the Wire (G)

Once a fight, choose two of your traps on the same row or column with open ground and at least one empty square between them. This reveals both traps and leaves the turn yours.

An opposing piece that enters an empty square on the wire falls there. A runner can catch the wire before it reaches its destination, including on the way to an attack. Tunnels and burrows check the landing square. Your own pieces cross freely.

The wire follows its anchors while they line up with open ground between them. If either anchor falls, the wire breaks.

**The Spare Spool** (a Watch relic, uncommon; the rule `wireSegments`, standard since 7 December 2026, so offered in every descent): once the wire is drawn, press G again to draw a further segment between two other traps on one row or column, once a fight for each copy. Both traps are shown. Every segment stands at once, kills the horrors that cross it, follows its own traps, and breaks alone when one of them falls; the others stand. A pair already linked is never offered again. With a segment fallen and the wire's own anchor down, the next segment takes the wire's place. A redraw (`wireRedraw`, Extended Spool) is offered only while no segment is.

## Salvage

After a win, recover one salvage per trap the horrors cleared. Portable traps and Trapworks refits draw from the same supply. Each **Barbed** or **Creeping** refit costs two salvage and uses the existing ability stacking rules.

**The cache** (`run.cache: 6`, js/run.js `watchCache`): for every 6 salvage you hold as a fight begins, a hidden Bell Snare of that fight alone (`temp`, it pays no salvage) joins your setup rows, back row first, where a square is free. The salvage is kept, so a Watch that saves its salvage fights behind more traps. The Barracks Door stops it, as it stops every piece that enters.

Two unknown-room encounters are exclusive to the Watch. **The Watch Locker** trades sanity for supplies. **The Last Gate** offers a Steady Beadle for salvage. Both offer a chance to recover sanity.

## Sprites

[Watch sprite preview](../tools/watch-preview.html) shows every piece, including the Lullaby, from the original pixel art in `js/art-watch.js`.
