# Relic names and flavor

The owner (7 December 2026): "do a relic name/lore pass. Go into the Wrenhaven lore, change the names of relics to be more proper names, more lore appropriate. Move any flavor text into the flavor text area and leave the main text for the effects only."

This is the record of that pass: every relic in `Content.RELICS` at 3db30e0 (274), sorted by rarity and then by its old name, with its old name, its new name ("kept" where it did not change), the flavor line it carries, and any flavor taken out of its rules. Ids, flags, mods and rules did not change, so saves, seeds and flags read as before; only display names, `lore` lines and the flavor in four rule lines changed. *(new)* marks a flavor line written where the relic had none; *(rewritten)* marks one replaced. Every text that named a renamed relic (other relics' rules, How to play, stack and report lines, the catalog, the docs and the tests) was changed with it.

**Totals:** 192 renamed, 82 kept; 59 flavor lines written new and 34 rewritten; 4 relics had flavor in their rules.

## How the names were chosen

- A name is a holdable object of 1892 New England, usually the one the relic's own flavor already described, and often owned or made by someone or somewhere: a trade (a lamplighter, a pedlar, a navvy, a sexton, a mudlark), an institution (the post, the parish, the library, the asylum, the Watch-house), or a place in Wrenhaven or near it (Water Street, Ropewalk Lane, Candle Street, Gull Row, Mercy Street, Netmender's Yard, Tallow Court, the quay, the sea-wall, the granite works and the shooting grounds on the cape, the asylum on Hathorne Hill, St. Wren's, Lowell, Boston, Miskatonic, Salem's county). Titles, abstractions, idioms and tactics (Breakthrough, Pincer, Human Wave, The Great Leveller, The Door That Closes) became the thing; names out of the setting (Flanders, Waterloo, Pavlov, David, the Archive, a queen, sovereigns) went. Names that were already objects or proper names were kept.
- The established people are used no more than before, and no new fact is claimed about them: General Ashby for his Whistle, Colonel Whitlock for his Commission and his Surveyor's Pegs, Colonel Vane for his Baton, Sister Hester for her Ledger, Crane for his Purse (and its two branches), Dr. Fenwick and Inspector Hale for the relics they had. No reader of 1801 and no Marrow but Obadiah is named, and he only for his grammar, an object the lore gives him.
- Each name is unique among the relics and clear of every ability, mutation, rite, master, unit, ordeal, terror and other name in the content files. Names that came near another were changed: the Final Muster (the Forlorn Hope is a unit), Orders Never Delivered and the Gospel of the Returned (the Returned is an ability), Human Wave (the Kennel's signature is the Whistle), the Salvager's Pact (Salvage is the Watch's track), the Monstrous Patron (too near the Boston Calling Card), the Unfinished Machine (the Works' gears), the Toll of Returning (the toll is the price of the fallen). General Ashby's Whistle keeps the word from its old name.
- An evolution's branches stay kin to their base: The Quarrymen’s Dynamite: The Red Fuse, The Black Powder; Sister Hester’s Mercy Ledger: The Book of Pardons, The Book of Cowards; The Gamekeeper’s Tripwire: The Listening Wire, The Wireman’s Purse; The Draft Wheel: The Spare Slips, The Picked Slips; Engineer’s Kit: The Engineer’s Wheeled Gabion, The Engineer’s Iron Mantlet; The Funeral Bell: The Bell Tower’s Fee Box, The Funeral Bell’s Rope; The Broken Spring: The Spring-Loaded Valve, The Spring-Latched Firebox; Crane’s Duelist’s Purse: Crane’s Gold-Stitched Purse, Crane’s Blank Coin; Twin Graves: The Bench by Twin Graves, The Spade at Twin Graves.
- Flavor is one or two short sentences of physical traces (dates, keys, unpaid bills, scratched-out names): no rules, no advice, no hidden information. American spelling for harbor, as the Harbor Bank has it.
- A name is written in plain letters and the curly apostrophe, because every relic’s stacking line is held to them (test/stack.test.js): the Papier-Mache Mask goes without its accents, though its flavor keeps them.

**Flavor taken out of the rules:** Hand Mirror: its rule text, “Held up,”; Lit Corners (now St. Wren’s Candle Stubs): its rule text, “Candle stubs at the corners of your traps. A lit corner will not open for a Hound of the Angles.”; Pincer (now The Netmender’s Pincers): its How to play line, “(hammer and anvil)”; Bull’s-eye Lantern: its How to play line, “(the lamp shows you more than you wished to see)”.

### Start (1)

| id | old name | new name | flavor (`lore`) | flavor moved out of the rules |
| --- | --- | --- | --- | --- |
| `pallid_mask` | A Borrowed Face | **The Plaster Mask** | A plaster mask found in a drawer marked with a surname that has been scratched out. *(rewritten)* | none |

### Provision (5)

| id | old name | new name | flavor (`lore`) | flavor moved out of the rules |
| --- | --- | --- | --- | --- |
| `laudanum` | Laudanum | kept | Tincture of opium from the chemist on Water Street, the dose marked on the label in pencil. *(new)* | none |
| `funds` | Library Stipend | **The Library’s Quarterly Draft** | A quarterly draft on the library’s account, signed in a curator’s hand. *(new)* | none |
| `athame` | Ratcatcher’s Bounty | **The Ratcatcher’s Tally Stick** | A stick notched once for every tail. The parish pays by the notch, and asks no questions about the tails. *(new)* | none |
| `smelling_salts` | Smelling Salts | kept | A cut-glass phial of salts of hartshorn from the asylum’s dispensary. *(new)* | none |
| `witch_bottle` | Witch Bottle | kept | Nails, pins and a lock of hair, corked in glass. | none |

### Common (50)

| id | old name | new name | flavor (`lore`) | flavor moved out of the rules |
| --- | --- | --- | --- | --- |
| `abandoned_face` (flag abandonedFace) | The Abandoned Face | **The Papier-Mache Mask** | A papier-mâché face found in a gutter, still warm. Whoever wore it ran out of patience. | none |
| `all_seeing_coin` (flag allSeeingCoin) | The All-Seeing Coin | **The Eye-Struck Penny** | A penny with an eye stamped where Liberty’s head should be. It turns up heads for whoever looks hardest. *(rewritten)* | none |
| `grimoire` | Annotated Catalogue | kept | The Society’s copy of the catalogue, with a second hand in its margins. | none |
| `beggars_crown` (flag beggarsCrown) | The Beggar’s Crown | **The Almshouse Crown** | Tin, dented, crowned a king of the almshouse every winter. | none |
| `black_estuary` (Order, flag blackEstuary) | The Black Estuary | **The Inked Tide Chart** | A tide chart of the bay with one channel inked solid black. The tide tables for it are blank. | none |
| `borrowed_uniform` (flag borrowedUniform) | The Borrowed Uniform | kept | The coat fits whoever comes back in it. Nobody asks whose it was. | none |
| `boston_calling_card` (Burglars, flag bostonCallingCard) | The Boston Calling Card | kept | A gentleman’s card left on the pillow of every house the crew robbed. The name engraved on it is never the same twice. | none |
| `buried_hoard` (Dig, flag buriedHoard) | The Buried Hoard | **The Bricked-Up Tin Trunk** | A tin trunk of gold eagles bricked into a shelf of sermons. Whoever hid it meant to come back. *(rewritten)* | none |
| `cartographers_eye` (flag cartographersEye) | The Cartographer’s Eye | kept | A glass eye ground from a theodolite lens. It never closes, and it never forgets a street. | none |
| `dynamite` | Chalk in the Pocket | **The Pedlar’s Barrow** | A pedlar’s barrow with a squeaking wheel. What is in it is never quite where it was left. *(new)* | none |
| `conscription` | Conscription | **The Draft Wheel** | The wooden drum the town’s names were drawn from. It still turns, and names still come out of it. *(new)* | none |
| `davids_stone` (flag davidsStone) | David’s Stone | **The Slinger’s Pebble** | A smooth river pebble in a velvet box. The museum label says it was taken from a giant’s skull. *(rewritten)* | none |
| `dead_mans_wire` (flag deadMansWire) | Dead Man’s Wire | kept | A length of piano wire with a wooden toggle at each end. One toggle is bitten through. | none |
| `silver_dagger` | Dynamite | **The Quarrymen’s Dynamite** | Sticks of dynamite packed in sawdust and stencilled with the granite works on the cape. The quarrymen count them out and back. *(new)* | none |
| `empty_cartridge_box` | The Empty Cartridge Box | kept | There is room for one more cartridge. There always has been. | none |
| `empty_sheath` (flag emptySheath) | The Empty Sheath | kept | A cavalry scabbard, the sword long gone. It rattles when something it once knew is near. | none |
| `transmission` | Final Transmission | **The Last Telegram** | A telegraph form filled in by a runner in the stacks. It stops in the middle of a word. *(new)* | none |
| `forbidden_index` (flag forbiddenIndex) | The Forbidden Index | **The Library’s Shelf-List** | The library’s own list of what it keeps. Whoever reads it is entered in it. *(rewritten)* | none |
| `forced_march` (Grand Army) | Forced March | **The Hobnailed Boots** | Boots resoled for the post’s long marches, the hobnails worn flat along one side. *(new)* | none |
| `forgotten_face` (flag forgottenFace) | The Forgotten Face | **The Painted-Over Portrait** | A portrait whose sitter has been painted over in brown. You remember him, until you look. | none |
| `forgotten_regiment` (flag forgottenRegiment) | The Forgotten Regiment | **The Drummer Boys’ Sticks** | A bundle of drumsticks with a name pencilled on each, the pencil rubbed away. *(rewritten)* | none |
| `psalm` | Hand Mirror | kept | The back is silvered, with a little Eye scratched into it. Held up to the wall, it makes the Eye close. *(rewritten)* | rule text: “Held up,”; the text now reads “It shuts the Eye in the Wall: Eyes cannot see your pieces, and they do not stare. A shown Cyclops does not stare either.” |
| `interchangeable_gear` (Works, flag interchangeableGear) | The Interchangeable Gear | kept | A brass cog with its teeth filed to fit any shaft in the shop. Nobody admits to filing them. | none |
| `invisible_labyrinth` (Watch, flag invisibleLabyrinth) | Invisible Labyrinth | **The Watch-House Map** | A watch-house map of the old quarter, every alley inked twice: once where it runs, and once where it ran the night the bells failed. | none |
| `last_recruit` (flag lastRecruit) | The Last Recruit | **The Boy’s Enlistment Card** | An enlistment card filled in after the casualty lists came. The boy lied about his age. *(rewritten)* | none |
| `elder_sign` | Lit Corners | **St. Wren’s Candle Stubs** | Candle stubs from St. Wren’s, set at the corners of a trap. A lit corner will not open for a Hound of the Angles. *(new)* | rule text: “Candle stubs at the corners of your traps. A lit corner will not open for a Hound of the Angles.”; the text now reads “Your traps hold Hounds of the Angles too.” |
| `nameless_dead` (flag namelessDead) | The Nameless Dead | **The Mass Grave Register** | A mass grave’s register, every line a blank. Someone has started filling in what each of them knew. | none |
| `narrow_defeat` (flag narrowDefeat) | A Narrow Defeat | **The Second-Prize Rosette** | A red rosette from the county fair, stamped SECOND PRIZE. The judges’ book says it was very close. *(rewritten)* | none |
| `nesting_instinct` (Kennel, flag nestingInstinct) | The Nesting Instinct | **The Kennel’s Nesting Box** | A nesting box from the kennel yard, packed with shredded newspaper. Something was born in it, and then more. *(rewritten)* | none |
| `notes_dissection` (flag notesDissection) | Notes from the Dissection | **The Dissection Notebook** | An anatomist’s notebook. The drawings grow steadier toward the end, the hand less so. | none |
| `orders_never_delivered` (flag ordersNeverDelivered) | Orders Never Delivered | **The Unopened Dispatch Case** | A dispatch case of sealed orders, every one marked Returned: Regiment Not Found. | none |
| `pavlovs_bell` (flag pavlovsBell) | Pavlov’s Bell | **The Miskatonic Handbell** | A brass handbell from the physiology room at Miskatonic. Every horror in the stacks flinches when it rings. *(rewritten)* | none |
| `pincer` | Pincer | **The Netmender’s Pincers** | A smith’s pincers from Netmender’s Yard. What one jaw cannot hold, the other does. *(new)* | How to play line: “(hammer and anvil)” (an idiom; dropped, the new name carries it) |
| `pinning_fire` | Pinning Fire | **The Gatling Crank** | The crank from the Gatling gun the post kept on its green. The gun was melted down; the crank was not. *(new)* | none |
| `telescope` | Planchette | kept | A wooden planchette from a talking board of 1890. | none |
| `poachers_glove` (flag poachersGlove) | The Poacher’s Glove | kept | A gamekeeper’s glove, the thumb worn through from setting snares by feel. | none |
| `prodding_rod` | Prodding Rod | kept | A surveyor’s iron rod, for sounding a floor before a man trusts his weight to it. *(new)* | none |
| `salt_altar` (Order, flag saltAltar) | The Salt-Stained Altar | kept | A slab of chapel stone gone white with salt. Whatever was laid on it left the stain behind. | none |
| `scout_report` | Scout Report | **The Runner’s Field Notes** | A notebook of pencil sketches, the front rank drawn first and the rest left for later. *(new)* | none |
| `soft_shoes` | Soft Shoes | kept | Found walled up beside the old service stair. | none |
| `spare_wick` | The Spare Wick of the Lamplighter | **The Lamplighter’s Spare Wick** | Cut from the last lamp to burn on the harbor wall. | none |
| `spool_black_wire` (Watch, flag spoolBlackWire) | Spool of Black Wire | kept | Telegraph wire, tarred black, enough to run from the Watch-house to the river. | none |
| `stalemate_bell` (flag stalemateBell) | The Stalemate Bell | **The Town Common Bell** | It rang for every drawn match on the town common, until the common was ploughed for graves. *(rewritten)* | none |
| `surveyors_journal` (Dig, flag surveyorsJournal) | The Surveyor’s Journal | kept | A field book swollen with damp, every page a section drawing of a wall that was not there the day before. | none |
| `thirteenth_hour` (flag thirteenthHour) | The Thirteenth Hour | **The Thirteen-Hour Watch** | A pocket watch with a thirteenth hour painted between twelve and one. It stops there, and waits. | none |
| `tripwire` | Tripwire | **The Gamekeeper’s Tripwire** | Brass wire and a bell-crank from a gamekeeper’s cottage on the cape. It tells him which way the poacher went. *(new)* | none |
| `twin_graves` (flag twinGraves) | Twin Graves | kept | Two stones and one inscription. The mason left the second name blank. | none |
| `unbroken_line` (Grand Army, flag unbrokenLine) | The Unbroken Line | **The Drill Sergeant’s Pace Stick** | A drill sergeant’s pace stick, brass-capped and notched for every man who closed the gap. | none |
| `unfinished_casebook` (Asylum, flag unfinishedCasebook) | The Unfinished Casebook | kept | Notes on a patient, broken off mid-sentence. The next page names two more. | none |
| `watchmans_chalk` | The Watchman’s Chalk | kept | A white mark on a door was once enough to keep the night outside. | none |

### Uncommon (58)

| id | old name | new name | flavor (`lore`) | flavor moved out of the rules |
| --- | --- | --- | --- | --- |
| `admission_ledger` (Asylum, flag admissionLedger) | The Admission Ledger | kept | Every patient entered twice: once as a danger, once as staff. The fees cancel out. | none |
| `anatomists_lens` (flag anatomistsLens) | The Anatomist’s Lens | kept | A loupe on a brass arm, for looking closer at what lies still. | none |
| `black_communion` (flag blackCommunion) | The Black Communion | **The Black Glass Chalice** | A chalice of black glass. Whatever is poured into it comes out thicker. | none |
| `blood_tithe` (flag bloodTithe) | Blood Tithe | **The Garrison Collection Plate** | A collection plate from a garrison chapel, its felt stiff and dark. The regiment always paid. | none |
| `breakthrough` | Breakthrough | **The Storming Ladder** | A scaling ladder with its top rungs splintered. Whoever reached the top did not stop there. *(new)* | none |
| `breeding_cage` (Kennel, flag breedingCage) | The Breeding Cage | kept | An iron cage under the ratcatcher’s cart. It is never opened, and it is never empty. | none |
| `broken_spring` (Works) | The Broken Spring | kept | It failed at the stroke of midnight and has been ticking ever since. | none |
| `lantern` | Bull’s-eye Lantern | kept | Its glass has been blackened by lamps burning on both sides of it. It shows more than you wished to see. *(rewritten)* | How to play line: “(the lamp shows you more than you wished to see)” (into the flavor) |
| `captured_orders` | Captured Orders | kept | The post’s orders for a patrol that is not in the muster roll. | none |
| `chain_of_command` | Chain of Command | **The Signaller’s Flags** | A signaller’s flags, red and white, folded in their case. One wave, and the next man goes. *(new)* | none |
| `childrens_crusade` (flag childrensCrusade) | The Children’s Crusade | **The Orphanage Banner** | A banner the children carried out of the orphanage, singing. Some of them came back taller. *(rewritten)* | none |
| `colonels_epaulettes` (Grand Army, flag colonelsEpaulettes) | The Colonel’s Epaulettes | kept | Gold bullion fringe, tarnished green at the knots. The colonel who wore them was never seen to sit down. | none |
| `colours_old_regiment` (Grand Army, flag coloursOldRegiment) | Colours of the Old Regiment | kept | A silk flag in rags, carried at the front of every parade. The old men stand straighter beside it. | none |
| `common_man` (flag commonMan) | The Common Man | **The Unranked Ration Card** | A ration card stamped NO RANK. It fed more men than the officers’ mess ever did. | none |
| `counterintelligence` | Counterintelligence | **The Informer’s Letters** | Two letters in one envelope, each swearing the other is a lie. The watch-house kept both. *(new)* | none |
| `coupling_pin` (Works, flag couplingPin) | The Coupling Pin | kept | A coupling pin as long as a forearm, warm to the touch hours after the train has stopped. | none |
| `covered_pit` | Covered Pit | **The Coal-Hole Cover** | An iron coal-hole cover from Candle Street. Nobody can say which cellar lies under it. *(new)* | none |
| `cowards_medal` (flag cowardsMedal) | The Coward’s Medal | kept | Struck for the men who came home. The ribbon is a white feather. | none |
| `cracked_mirror` (flag crackedMirror) | The Cracked Mirror | kept | A shaving mirror, cracked across. The face in the lower half is not quite the face in the upper. | none |
| `duelists_purse` | Crane’s Duelist’s Purse | kept | The coins bear the faces of men who never returned from their duels. | none |
| `crooked_contract` (Burglars, flag crookedContract) | The Crooked Contract | **The Two-Handed Bill of Sale** | A bill of sale in two hands. The second clause cancels the first, and both are binding. | none |
| `crooked_purse` (Burglars, flag crookedPurse) | The Crooked Purse | kept | A purse with two necks. Whatever goes in one comes half out of the other. | none |
| `deep_recon` | Deep Reconnaissance | **The Pilot’s Sounding Lead** | A lead weight on a marked line, its base armed with tallow to bring up what lies below. *(new)* | none |
| `drowned_rosary` (Order, flag drownedRosary) | The Drowned Rosary | kept | Pearl beads strung on fishing line, found wound round a wrist in the shallows. It is always wet. | none |
| `endless_pick` (Dig, flag endlessPick) | The Endless Pick | **The Navvy’s Pick** | A navvy’s pick, its haft worn to the shape of a hand. The head never needs sharpening. | none |
| `engineers_kit` | Engineer’s Kit | kept | The Society’s tools, marked with the names of men who did not return. | none |
| `false_colors` | False Colors | **The Wreckers’ False Light** | A lantern the wreckers hung on the cape to look like the harbor mouth. Ships steered for it. *(new)* | none |
| `false_retreat` (flag falseRetreat) | The False Retreat | **The Flat-Noted Bugle** | A bugle with a dented bell. It sounds the retreat a little flat, so the regiment knows not to believe it. | none |
| `gibbering_idol` (flag gibberingIdol) | The Gibbering Idol | kept | A soapstone figure with too many mouths. It only speaks when no one else in the room is sane. | none |
| `gnawed_whistle` (Kennel, flag gnawedWhistle) | The Gnawed Whistle | kept | A dog whistle with teeth marks along its length. It makes no sound a person can hear. | none |
| `inheritance_tax` (flag inheritanceTax) | The Inheritance Tax | **The Probate Stamps** | A brass-bound tin of probate stamps. The duty is assessed on the dead, and paid by the living. | none |
| `lantern_inquiry` (flag lanternInquiry) | The Lantern of Inquiry | **The Coroner’s Lantern** | A bullseye lantern from the coroner’s office. Its shutter opens only for the guilty. | none |
| `last_among_men` (flag lastAmongMen) | The Last Among Men | **The Private’s Pay Book** | A private’s pay book, the last page stamped by every regiment in the Grand Army. | none |
| `last_testament` (flag lastTestament) | The Last Testament | **The Will on the Casualty List** | A will written on the back of a casualty list, witnessed by two names already crossed through. | none |
| `leather_restraints` (Asylum, flag leatherRestraints) | The Leather Restraints | kept | Brown hide, brass buckles, the holes worn oval by the ones who pulled. | none |
| `locksmiths_hand` (flag locksmithsHand) | The Locksmith’s Hand | kept | A burglar’s hand in plaster, cast at the gaol. Every finger is a pick of a different length. | none |
| `lucid_interval` (Asylum, flag lucidInterval) | The Lucid Interval | **The Day-Room Clock** | The day-room clock, stopped at the hour in the afternoon when the alienist is almost himself. The staff time their questions by it. *(rewritten)* | none |
| `madmans_testament` (flag madmansTestament) | The Madman’s Testament | **The Three-Hand Confession** | A confession in three hands, each steadier than the last. The last is in a hand nobody recognises. | none |
| `martyrs_finger` (flag martyrsFinger) | The Martyr’s Finger | kept | The reliquary card says only: it points at the one who did it. | none |
| `moving_earth` (Dig, flag movingEarth) | The Moving Earth | **The Pencilled Plan** | A surveyor’s plan of the stacks, the shelves drawn in pencil and rubbed out, again and again, in different places. | none |
| `old_collar` (Kennel, flag oldCollar) | The Old Collar | kept | Brass tag, no name. The leather is worn through where a hand held it. | none |
| `philosophers_error` (flag philosophersError) | The Philosopher’s Error | **The Cracked Alembic** | A cracked alembic still warm from a transmutation that worked, once, by mistake. | none |
| `price_of_knowledge` (flag priceOfKnowledge) | The Price of Knowledge | **The Overdue Notice** | A notice from the library desk, made out to you. The fine has grown each time you look at it. *(rewritten)* | none |
| `professional_army` | Professional Army | **The Regulars’ Manual** | A drill manual for regular troops, every page initialled by the same sergeant. *(new)* | none |
| `salt_circle` | Salt Circle | kept | Salt swept from the niches of the old keepers. | none |
| `salvagers_hook` (Watch, flag salvagersHook) | The Salvager’s Hook | kept | A mudlark’s iron hook, the shaft bound in wire. It brings up whatever the river was given, and some things it was not. | none |
| `salvagers_patent` (Works, flag salvagersPatent) | The Salvager’s Patent | kept | Letters patent for a process of reclamation, sealed in red wax gone soft as if it had been warmed by a hand. | none |
| `many_faces` | A Second Face | **The Spare Plaster Mask** | The plaster is still warm on the inside. | none |
| `second_muster` | The Second Muster | **The Sergeant’s Roll-Call Board** | A board of names chalked for roll call. The first call counted the living; the second does not. *(rewritten)* | none |
| `spare_spool` (Watch, flag wireSegments) | The Spare Spool | kept | Every watchman carries a second coil, and a third for the nights that need it. | none |
| `surveyors_chain` | Surveyor’s Chain | kept | A chain whose links have been measured against the town’s oldest walls. | none |
| `travelling_snare` (flag travellingSnare) | The Travelling Snare | kept | A poacher’s gin with a wheel welded to it. The keeper never found where it went. | none |
| `unfinished_prayer` (flag unfinishedPrayer) | The Unfinished Prayer | **The Unfinished Breviary** | A breviary that stops mid-sentence on every page. The sentences finish themselves when read aloud. | none |
| `unposted_letter` | The Unposted Letter | kept | It is addressed to the man who will eventually read it. | none |
| `vengeance` | Vengeance | **The Fallen Officer’s Sword** | An officer’s sword with its knot cut. Whoever stood beside him picks it up. *(new)* | none |
| `watchmans_reel` (Watch, flag watchmansReel) | The Watchman’s Reel | kept | An iron drum for paying out wire, the crank worn bright by one hand. | none |
| `surveyors_pegs` | Whitlock’s Surveyor’s Pegs | kept | Driven into the library’s foundations during the Society’s first survey. | none |
| `the_witness` (flag theWitness) | The Witness | **The Unsigned Statement** | A sworn statement, unsigned. The witness says he would know the thing anywhere. | none |

### Rare (125)

| id | old name | new name | flavor (`lore`) | flavor moved out of the rules |
| --- | --- | --- | --- | --- |
| `alphas_death` (Kennel, flag alphasDeath) | The Alpha’s Death | **The Alpha’s Studded Collar** | A studded collar, cut through. The pack would not let anyone take it off him. | none |
| `assembly_misfits` (flag assemblyMisfits) | The Assembly of Misfits | **The Misfits’ Tintype** | A tintype in which no two men wear the same uniform, or stand at the same height. *(rewritten)* | none |
| `benefactor` | The Benefactor | **The Subscribers’ Book** | The library’s list of its subscribers, every gift entered in a neat hand. The largest came from the lower end of Mercy Street. *(new)* | none |
| `lullaby_legs` | The Binder’s Fourth Clasp | kept | Three clasps hold the Lullaby shut. The fourth opens when the singing stops. | none |
| `black_auction` (Burglars, flag blackAuction) | The Black Auction | **The Unpriced Auction Catalogue** | A catalogue of lots with no prices and no addresses, delivered by a boy who will not give his name. | none |
| `black_company` | The Black Company | **The Costumier’s Trunk** | A theatrical costumier’s trunk from Candle Street, hired out by the night with no questions about the work. *(new)* | none |
| `black_market` (Burglars) | The Black Market | **The Key to Tallow Court** | A key to a back room in Tallow Court, where the crew’s fence buys what the pawnbrokers will not touch. *(new)* | none |
| `black_powder` (branch of The Quarrymen’s Dynamite) | The Black Powder | kept | A keg of blasting powder from the granite works, stencilled with a date and the word DRY. *(new)* | none |
| `blind_general` (flag blindGeneral) | The Blind General | **The General’s Dark Spectacles** | Dark spectacles and a cane with a brass ferrule. He never asked what was in front of him. | none |
| `blood_on_bayonet` | Blood on the Bayonet | **The Uncleaned Bayonet** | A bayonet from the post’s rack, put away without cleaning and never taken down since. *(new)* | none |
| `book_of_cowards` (branch of Sister Hester’s Mercy Ledger, flag bookOfCowards) | The Book of Cowards | kept | The same ledger, kept by a less forgiving hand. Every name in it is underlined. | none |
| `book_of_names` (flag bookOfNames) | The Book of Names | **The Twice-Written Muster Book** | A muster book whose every name is written twice, the second time in a hand that is not the first. | none |
| `book_of_pardons` (branch of Sister Hester’s Mercy Ledger, flag bookOfPardons) | The Book of Pardons | kept | Sister Hester’s second ledger: the pardoned sign it themselves, and some sign it twice. | none |
| `book_reads_back` (flag bookReadsBack) | The Book That Reads Back | **The Self-Annotating Octavo** | Open it and the margins fill with notes on you. Turn the page and they are about something else. | none |
| `broken_hierarchy` (flag brokenHierarchy) | The Broken Hierarchy | **The Redrawn Order of Battle** | An organisation chart from the Grand Army office, every line cut and redrawn upward. | none |
| `broken_press` (flag brokenPress) | The Broken Press | kept | A letterpress whose platen cracked on the second impression. Every copy it printed after was different. | none |
| `broken_standard` (Grand Army, flag brokenStandard) | The Broken Standard | **The Broken Colour-Staff** | Half a colour-staff, the finial still bright. The other half was left in a cellar with the man who carried it. | none |
| `chosen_muster` (branch of The Draft Wheel, flag chosenMuster) | The Chosen Muster | **The Picked Slips** | Slips written out again in a fair hand, each name underlined. The men they call come ready. *(rewritten)* | none |
| `clerks_carbon` | The Clerk’s Carbon | kept | A duplicate of a requisition that nobody remembers writing. | none |
| `contract_silence` (flag contractOfSilence) | The Contract of Silence | **The Inkless Contract** | A contract signed in a hand that leaves no ink. Both parties agreed to say nothing. | none |
| `copying_press` | The Copying Press | kept | An iron letter press, its screw wound down on a book of wet tissue. | none |
| `counterseal` | The Counterseal of St. Wren’s Parish | kept | The church register records its impression a century before the seal was made. | none |
| `cursed_exchange` (flag cursedExchange) | The Cursed Exchange | **The Pawnbroker’s Ticket** | A pawnbroker’s ticket for a soul, redeemable once. The broker keeps the other half. | none |
| `devils_commission` (flag devilsCommission) | The Devil’s Commission | **The Recruiting Sergeant’s Handbill** | A recruiting sergeant’s handbill, signed in a thumbprint. The ink has not dried in a hundred years. | none |
| `divided_current` (Works, branch of The Broken Spring, flag dividedCurrent) | The Divided Current | **The Spring-Loaded Valve** | The Works’ boilers were piped together, one to the next, each joint held by a spring-loaded valve. None of them has run cold since. *(rewritten)* | none |
| `doctors_thesis` (Asylum, flag doctorsThesis) | The Doctor’s Thesis | kept | A bound manuscript, a head mapped in ink on its cover. Every chapter is a patient; the last is unfinished. | none |
| `door_closes` (flag doorThatCloses) | The Door That Closes | **The Barracks Door** | A barracks door with its handle on the outside only. It has been shut from the other side. | none |
| `anatomical_studies` | Dr. Fenwick’s Anatomical Studies | kept | The asylum’s plates show organs the surgeon could not name. | none |
| `elastic_defense` (Burglars) | Elastic Defense | **The False-Bottomed Valise** | A Boston valise with a bottom that lifts out. What you are looking for is always in the other half. *(new)* | none |
| `emergency_commission` | Emergency Commission | **The Field Brevet** | A brevet rank written out in the field, on the back of a requisition, for whichever man is next. *(new)* | none |
| `empty_barracks` (flag emptyBarracks) | The Empty Barracks | **The Dormitory Key** | A dormitory key. Thirty beds, made with hospital corners, slept in by nobody. | none |
| `empty_catalogue` (flag emptyCatalogue) | The Empty Catalogue | **The Blank Accession Book** | Every entry is blank but the heading. Whatever is written there grows smaller. | none |
| `empty_uniform` (flag emptyUniform) | The Empty Uniform | kept | A greatcoat that stands up by itself in the barracks at night, buttoned to the throat. | none |
| `endless_litter` (Kennel, flag endlessLitter) | The Endless Litter | **The Whelping Basket** | A whelping basket lined with old regimental blankets. The straw is always warm. | none |
| `engineers_union` | The Engineers’ Union of Wrenhaven | **The Engineers’ Union Token** | A brass membership token from the men who refused to dig the final shaft. | none |
| `executioners_contract` | The Executioner’s Contract | **The County Hangman’s Contract** | A contract of hire for the county’s hangman. The name is left blank, and the fee has been raised in pencil five times. *(new)* | none |
| `factory_below` (Works, flag factoryBelow) | The Factory Below | **The Foundry Plan** | A foundry plan for a shop under the shop, with three patterns pinned to it and a fourth torn away. | none |
| `familiar_face` | A Familiar Face | **The Water Street Plates** | Glass negatives from the photographer’s studio on Water Street. Once you have seen one face, you know the next. *(new)* | none |
| `final_muster` | The Final Muster | **The Volunteers’ Roll** | A short roll of volunteers for the last attempt. Every name on it was written by its own hand. *(new)* | none |
| `iron_resolve` | Flanders Medal | **The Cannon-Bronze Star** | A star cast from the bronze of a captured gun and pinned on every man of the post. The points are worn round where thumbs have turned it. *(new)* | none |
| `forbidden_muster` (flag forbiddenMuster) | The Forbidden Muster | **The Two Extra Mess Tins** | Two mess tins too many, set at the end of the table and scratched with names nobody recognises. Both are emptied every night. *(rewritten)* | none |
| `fourth_regiment` | The Fourth Regiment | **The Fourth’s Tankards** | Three pewter tankards engraved IV. The mess never filled them for fewer than three men. *(new)* | none |
| `funeral_bell` | The Funeral Bell | kept | A bell taken from the parish storehouse; it has no clapper. | none |
| `funeral_procession` (flag funeralProcession) | The Funeral Procession | **The Mourning Band** | A mourning band of black crape, pinned to an armband that has been passed down the ranks. | none |
| `generals_last_order` (Grand Army, flag generalsLastOrder) | The General’s Last Order | **The General’s Sealed Envelope** | A sealed envelope, to be opened on the general’s death. The seal is broken; the page inside says only: Forward. | none |
| `generals_whistle` | The General’s Whistle of Ashby | **General Ashby’s Whistle** | The old post keeps its marching orders beside an empty display hook. | none |
| `gilded_blade` | The Gilded Blade | **The Gilt-Collared Sword-Cane** | A sword-cane with a gilt collar. A notch is filed under the collar for each job, and a price scratched beside each notch. *(new)* | none |
| `gilded_duel` (branch of Crane’s Duelist’s Purse, flag gildedDuel) | The Gilded Duel | **Crane’s Gold-Stitched Purse** | The purse was re-stitched in gold thread after the fortieth duel. The thread has not been cut since. *(rewritten)* | none |
| `glass_coffin` (flag glassCoffin) | The Glass Coffin | kept | A display case from the natural history room. The specimen inside sat up when the lid was opened. | none |
| `gospel_of_rebirth` (Order, flag gospelOfRebirth) | The Gospel of Rebirth | **The Tide-Line Gospel** | The Order reads it at the tide-line. The last chapter is always wet. | none |
| `gospel_returned` (Order, flag gospelReturned) | Gospel of the Returned | **The Seawater Gospel** | A gospel whose last chapter was added in seawater. The ink still moves when it is read. | none |
| `grand_hunt` | The Grand Hunt | **The Cape Hunt’s Game Book** | The bag of every shoot on the cape, entered by the head keeper. A full bag is ruled off in red. *(new)* | none |
| `great_leveller` (flag greatLeveller) | The Great Leveller | **The Wrenhaven Spirit Level** | A surveyor’s level, brass and spirit. Wrenhaven used it to prove that all ground was equal. | none |
| `human_wave` | Human Wave | **The Lowell Mill Bell** | A bell from the belfry of a Lowell mill. At its ring the whole street turns out. *(new)* | none |
| `humble_standard` (flag humbleStandard) | The Humble Standard | **The Flour-Sack Flag** | A regimental flag sewn from flour sacks. It has never been carried by anyone above a corporal. | none |
| `hunting_ledger` | The Hunting Ledger of the Ratcatcher | **The Ratcatcher’s Hunting Ledger** | Its last page lists a creature with no place in the town’s natural history. | none |
| `investigators_reward` | Inspector Hale’s Reward | kept | An unclaimed envelope from the watch’s oldest unsolved disappearance. | none |
| `inverted_crown` (flag invertedCrown) | The Inverted Crown | **The Mummer’s Crown** | A tin crown, worn upside down by a mummer playing the king of fools. It fits the smallest heads best. | none |
| `iron_bastion` (branch of Engineer’s Kit, flag ironBastion) | The Iron Bastion | **The Engineer’s Iron Mantlet** | An iron mantlet riveted to the barricade’s back. The men behind it stand straighter. *(rewritten)* | none |
| `iron_foundry` | The Iron Foundry of the Tide Engine | **The Key-Shaped Casting Die** | A casting die from the Works, engraved with the shape of an unknown key. | none |
| `killing_field` | The Killing Field | **The Beaters’ Rattle** | A wooden rattle from the shooting grounds on the cape. The beaters swung it to close the ring. *(new)* | none |
| `kings_ransom` (flag kingsRansom) | The King’s Ransom | **The Paper-Crowned Strongbox** | A strongbox of double eagles with a paper crown on the lid. The receipt is made out to a king nobody has heard of. *(rewritten)* | none |
| `last_communion` (flag lastCommunion) | The Last Communion | **The Silver Pyx** | A single wafer in a silver pyx, kept back for whoever is left. | none |
| `last_dispatch` | Last Dispatch | **The Missing Courier’s Dispatch** | A folded dispatch recovered from the coat of a missing courier. | none |
| `last_will` | The Last Will | **The Half-Signed Will** | The ink has dried, but the signature is still being written. | none |
| `laughing_saint` (flag laughingSaint) | The Laughing Saint | kept | A plaster saint whose painted smile has widened over the years. It accepts offerings. | none |
| `torn_page` | Leaf of the Forty-first Volume | kept | A space ruled with no title in Obadiah’s list. | none |
| `ledger_departed` (flag ledgerDeparted) | The Ledger of the Departed | **The Sexton’s Burial Book** | A parish burial book kept by a sexton who never slept. The columns run on past the last page. | none |
| `letters_of_credit` | Letters of Credit from the Harbor Bank | kept | Issued to a ship that has not been seen since the town’s first winter. | none |
| `library_beneath` (Dig, flag libraryBeneath) | The Library Beneath the Library | **The Undercroft Catalogue** | A second catalogue, older than the first, listing rooms the architects never drew. | none |
| `listening_wire` (branch of The Gamekeeper’s Tripwire, flag listeningWire) | The Listening Wire | kept | The tripwire hums for a long while after it is struck, and the hum carries. | none |
| `living_perimeter` (Watch, flag livingPerimeter) | The Living Perimeter | **The Watch’s Pole Lantern** | A watchman’s lantern on a pole, hung on a wire that hums when anything crosses it. | none |
| `martyrs_testament` | Martyr’s Testament | **The Rally Drum** | A side drum, its head patched twice. Beaten after a hard win, it brought the youngest back into the line. *(new)* | none |
| `masters_duel` (branch of Crane’s Duelist’s Purse, flag mastersDuel) | The Master’s Duel | **Crane’s Blank Coin** | The faces on the coins are of the men Crane beat. The last coin is blank, for whoever beats him. | none |
| `mercenary_charter` | The Mercenary’s Charter | **The Shipping Office Articles** | Articles of hire from the shipping office on the quay, a line for each man taken on. Every third line carries a second signature. *(new)* | none |
| `monstrous_patron` (flag monstrousPatron) | The Monstrous Patron | **The Patron’s Engraved Card** | A calling card held out by something with too many joints. It is engraved with your name. | none |
| `counterfeit_obituary` | The Mourner’s Duplicate Leaf | kept | The date is 1871. The same name is entered twice, once in ink and once in salt. | none |
| `moving_fortress` (Watch, flag movingFortress) | The Moving Fortress | **The Siege Wheel** | A siege engine’s wheel, iron-shod, the spokes carved with the names of towns it took. | none |
| `nameless_army` | The Nameless Army | **The Book of Aliases** | A Boston cracksman’s book of names, none of them his own. Three pages are blank but for a thumbprint. *(new)* | none |
| `never_relent` | Never Relent | **The Skirmisher’s Greatcoat** | A grey greatcoat that takes on the colour of whatever wall it stands against. *(new)* | none |
| `obsessive_collector` (flag obsessiveCollector) | The Obsessive Collector | **The Beetle Drawer** | A specimen drawer of beetles, all of one kind, pinned in rows. One pin is empty and labelled. | none |
| `officers_commission` | Officer’s Commission of Colonel Whitlock | **Colonel Whitlock’s Commission** | A signature remains legible beneath forty years of sea stains. | none |
| `officers_guard` | The Officer’s Guard | **The Orderly’s Armband** | A white armband worn by the post’s orderlies, who stood nearer their colonel than any other man. *(new)* | none |
| `officers_wager` | The Officer’s Wager | **The Mess Wager Book** | Kept behind the bar of the officers’ mess: who would face whom, and at what odds. The winners are underlined. *(new)* | none |
| `omniscient_eye` (flag omniscientEye) | The Omniscient Eye | **The Many-Pupilled Glass Eye** | A glass eye with a pupil in every direction. It weeps if you put it away. | none |
| `the_opening` | The Opening | **The Pathfinder’s Tape** | A roll of white tape for marking a cleared path, taken from a surveyor’s chain-box. *(new)* | none |
| `other_voice` (flag otherVoice) | The Other Voice | **The Night-Ward Speaking Tube** | A speaking tube from the asylum’s night ward. Sometimes it answers before you speak. | none |
| `pact_of_equals` (flag pactOfEquals) | Pact of Equals | **The Foolscap Pact** | Two signatures on a sheet of foolscap, each in the other’s hand. | none |
| `parliament_fools` (flag parliamentFools) | The Parliament of Fools | **The Speaker’s Gavel** | A speaker’s gavel worn to a stub. Every motion carried; nobody remembers voting. | none |
| `patent_immortality` (Works, flag patentImmortality) | The Patent of Immortality | **The Patent Drawing of a Man** | A patent for a machine that cannot be scrapped. The drawing attached is of a man. | none |
| `pendulum` (flag pendulum) | The Pendulum | **The Stairwell Pendulum** | A clock weight on a chain, swinging over the stairwell. Nobody has wound it in sixty years. | none |
| `peoples_army` | The People’s Army | **The Ropewalk Petition** | A petition from the men of Ropewalk Lane asking to serve, signed with more marks than names. *(new)* | none |
| `peoples_muster` (branch of The Draft Wheel, flag peoplesMuster) | The People’s Muster | **The Spare Slips** | Slips of names put back into the draft wheel. More come out than went in. *(rewritten)* | none |
| `perfect_expedition` | The Perfect Expedition | **The Unmarked Casualty Return** | A printed form for an expedition’s dead and missing, filed at the end of a descent with every column empty. *(new)* | none |
| `perfect_reading` | The Perfect Reading | **A Leaf of Obadiah’s Grammar** | A leaf cut from Obadiah’s grammar. Every word on it has been underlined once, in pencil. *(rewritten)* | none |
| `quartermaster` | The Quartermaster | **The Quartermaster’s Requisitions** | Every promotion at the post is entered here with the cost of a new coat. Each new coat came cheaper than the last. *(new)* | none |
| `red_catalogue` | The Red Catalogue of the Curator | **The Curator’s Red Catalogue** | An accession book with one entry for every resident of Wrenhaven. | none |
| `red_fuse` (branch of The Quarrymen’s Dynamite) | The Red Fuse | kept | A coil of slow match dyed red, so the quarrymen could find it again in the dust. *(new)* | none |
| `relic_eater` (flag relicEater) | The Relic Eater | **The Tooth-Lidded Box** | A box with a hinged lid of human teeth. It is never full. *(rewritten)* | none |
| `reserve_battalion` | Reserve Battalion | **The Post’s Reserve Roll** | A muster roll of men held back from the line, each name ticked once, when he was sent for. *(new)* | none |
| `reversal_diagnosis` (Asylum, flag reversalDiagnosis) | The Reversal of Diagnosis | **The Clawed Case File** | A case file in a claw’s hand: the patient’s notes on the doctor. They are accurate. | none |
| `rolling_advance` | Rolling Advance | **The Post’s Standing Orders** | When a man goes forward, the man behind him fills his place. The line is underlined in red. *(new)* | none |
| `ruthless_pursuit` | Ruthless Pursuit | **The Hue-and-Cry Rattle** | A watchman’s rattle from before the town had a constable. At its sound every man in the lane went after the one who ran. *(new)* | none |
| `salvagers_pact` | The Salvager’s Pact | **The Harbor-Master’s Grant** | A harbor-master’s grant of salvage on whatever the tide leaves at the quay, renewed each spring in the same hand. *(new)* | none |
| `school_unpromoted` (flag schoolUnpromoted) | The School of the Unpromoted | **The Schoolroom Slate** | A schoolroom slate with every pupil’s name and no grades. The lessons go on regardless. | none |
| `second_line` | The Second Line | **The Supernumeraries’ List** | The post’s list of drummers, buglers and spare hands, the men sent forward when the line thins. *(new)* | none |
| `shattered_self` (flag shatteredSelf) | The Shattered Self | **The Spliced Portrait** | A photograph cut into strips and pasted back in the wrong order. Every strip still smiles. | none |
| `shield_wall` | The Shield Wall | **A Capstone of the Sea-Wall** | A capstone from the town’s sea-wall, cut to lock against the stones on either side of it. *(new)* | none |
| `silent_graves` (branch of Twin Graves, flag silentGraves) | The Silent Graves | **The Bench by Twin Graves** | A bench beside the twin graves. Nobody speaks there, and those who sit a while go home calmer. *(rewritten)* | none |
| `mercy_ledger` | Sister Hester’s Mercy Ledger | kept | The names of the pardoned appear in a different hand each morning. | none |
| `spearhead` | The Spearhead | **The Column Drill-Book** | A drill-book for the attack in column, thumbed soft at the page that puts a second man close behind the first. *(new)* | none |
| `stolen_inheritance` (Burglars, flag stolenInheritance) | The Stolen Inheritance | **The Stolen Signet** | A family signet worn on the wrong hand. It fits better every time it changes owner. | none |
| `surveyors_compass` (Dig, flag surveyorsCompass) | Surveyor’s Compass | kept | A brass compass whose needle points down. The navvies trust it more than any map. | none |
| `tide_stained_psalter` | Tide-stained Psalter | kept | The prayers are written in the hands of those who have drowned. | none |
| `toll_of_returning` (branch of The Funeral Bell, flag tollReturning) | The Toll of Returning | **The Bell Tower’s Fee Box** | The sexton rings the dead home for a fee, and gives back half of it when they come. | none |
| `turned_eye` | Turned Eye | **The Masonry Lens** | A little lens made to fit a socket in the masonry. | none |
| `twin_glass` | The Twin Glass | kept | A stereoscope from the collection, returning whatever is set before it twice. | none |
| `unburnt_margin` | The Unburnt Margin | kept | The fire took the leaf but left the writing in its margin. | none |
| `unfinished_duel` (flag unfinishedDuel) | The Unfinished Duel | **The Duelling Pistol Case** | A pair of duelling pistols in a case lined with red baize. One has been fired; the other never will be. | none |
| `unfinished_portrait` (flag unfinishedPortrait) | The Unfinished Portrait | **The Sitter’s Sketch** | A sitter’s sketch, the face roughed in and abandoned. Whoever sits for it next is finished instead. | none |
| `unwritten_commission` (flag unwrittenCommission) | The Unwritten Commission | **The Blank Commission** | A commission sealed and signed, the rank left blank. The quartermaster fills it in with whatever is to hand. | none |
| `wandering_bastion` (branch of Engineer’s Kit, flag wanderingBastion) | The Wandering Bastion | **The Engineer’s Wheeled Gabion** | A wicker gabion on iron wheels, from the Society’s stores. It is found each morning a few feet from where it was left. *(rewritten)* | none |
| `watch_never_ends` (Watch, flag watchNeverEnds) | The Watch That Never Ends | **The Watch-House Roster** | A watch-house roster with no last page. Each night a name is added to it in a hand nobody on the Watch can match. | none |
| `well_of_madness` (flag wellOfMadness) | The Well of Madness | **The Hathorne Hill Well** | A bucket and rope from the well of the asylum on Hathorne Hill. Whatever is drawn up tastes of iron and laughter. *(rewritten)* | none |
| `wiremans_purse` (branch of The Gamekeeper’s Tripwire, flag wiremansPurse) | The Wireman’s Purse | kept | Paid by the yard of wire, and by the man the wire caught. | none |

### Legendary (35)

| id | old name | new name | flavor (`lore`) | flavor moved out of the rules |
| --- | --- | --- | --- | --- |
| `archaeologists_folly` (Dig, flag archaeologistsFolly) | The Archaeologist’s Folly | **The Archaeologist’s Monograph** | A monograph proving the library stands on an older one. Its author went down to check. | none |
| `bell_without_end` (Watch, flag bellWithoutEnd) | The Bell Without End | **The Fever Ward Bell** | A handbell from the fever ward. Ring it once, and somewhere in the fog another answers. | none |
| `black_testament` (flag blackTestament) | The Black Testament | **The Oilcloth Will** | A will bound in black oilcloth. It names no heirs; it simply lists who is left. | none |
| `bloodied_crown` (flag bloodiedCrown) | The Bloodied Crown | **The Spiked Iron Crown** | A crown of iron spikes set inward. It has never been cleaned, and never needed to be. | none |
| `central_furnace` (Works, branch of The Broken Spring, flag centralFurnace) | The Central Furnace | **The Spring-Latched Firebox** | Every pipe in the Works runs, in the end, to one firebox, its door held by a spring latch. The stokers will not say which. *(rewritten)* | none |
| `collective_delusion` (Asylum, flag collectiveDelusion) | The Collective Delusion | **The Night Nurse’s Report** | The night nurse’s report for the night the whole ward dreamed the same dream. In the morning nobody would leave their beds. *(rewritten)* | none |
| `colonels_will` (Grand Army, flag colonelsWill) | The Colonel’s Will | kept | A will leaving everything to the regiment, witnessed by men who died before the ink did. | none |
| `company_of_one` (flag companyOfOne) | The Company of One | **The Struck-Through Roll** | A regimental roll with every name struck through but one, and that one written over and over. | none |
| `crown_of_delirium` (flag crownOfDelirium) | The Crown of Delirium | **The Asylum Circlet** | A circlet of wire and asylum buttons. It whispers the rank you wish you had. | none |
| `drowned_kingdom` (Order, flag drownedKingdom) | The Drowned Kingdom | **The Breakwater Crown** | A gilt crown pulled up in a net off the breakwater, with weed grown through it in the shape of a second crown. | none |
| `false_king` (flag falseKing) | The False King | **The Paste Crown** | A paste crown and an ermine collar of rabbit fur. On the right head they fool everybody. | none |
| `feast_of_victory` (flag feastOfVictory) | The Feast of Victory | **The Victory Banquet Menu** | A banquet menu, every course crossed out but the first. The first course is the guests. | none |
| `field_baton` | The Field Baton of Colonel Vane | **Colonel Vane’s Field Baton** | Recovered from the Grand Army post’s locked display case; it is warm to the touch. | none |
| `flesh_of_many` (Order, flag fleshOfMany) | The Flesh of Many | **The Many-Named Anatomy Chart** | An anatomical drawing of one body labelled with several names, each in a different hand. | none |
| `gilded_standard` | The Gilded Standard | **The Old Post’s Standard** | The old post’s standard, with a thread of gold not put there by its tailor. | none |
| `great_locomotive` (Works, flag greatLocomotive) | The Great Locomotive | **The Locomotive Builder’s Plate** | A builder’s plate from an engine that was never finished. It is warm to the touch. | none |
| `immortal_coward` (flag immortalCoward) | The Immortal Coward | **The Deserter’s Discharge Paper** | A deserter’s discharge paper, renewed for every war the town has sent men to. The name on it is always the same. *(rewritten)* | none |
| `last_man_standing` (flag lastManStanding) | The Last Man Standing | **The Scratched Photograph** | A regimental photograph. Every face but one has been scratched out, one by one, over years. | none |
| `last_page` (flag lastPage) | The Last Page | **The Regimental History’s Last Page** | A single leaf torn from the end of a regimental history. It ends mid-sentence, with a full stop. | none |
| `march_of_dead` (branch of The Funeral Bell, flag marchOfDead) | The March of the Dead | **The Funeral Bell’s Rope** | When the bell has no clapper, the dead ring it themselves, and those who hear it fall in. | none |
| `mirror_battalion` (flag mirrorBattalion) | The Mirror Battalion | **The Officers’ Pier Glass** | A tall pier glass from the officers’ mess. The regiment in it is always one man larger. | none |
| `museum_one_object` (flag museumOneObject) | The Museum of One Object | **The Museum’s Bell Jar** | A bell jar on a velvet plinth, labelled in copperplate. Every visitor sees a different exhibit inside. | none |
| `open_graves` (branch of Twin Graves, flag openGraves) | The Open Graves | **The Spade at Twin Graves** | A spade left leaning on the stone the mason never cut. In the morning the earth over that grave is always turned. *(rewritten)* | none |
| `order_of_no_retreat` (Grand Army, flag orderOfNoRetreat) | The Order of No Retreat | **The Nailed General Order** | A general order, nailed to the barracks door: Not one step back. The nail is still there. | none |
| `perpetual_engine` (Works, flag perpetualEngine) | The Perpetual Engine | **The Model Engine Under Glass** | A model engine under a bell jar, running without fuel since the day the Tide Engine first woke. Nobody has lifted the jar. | none |
| `price_of_loyalty` (Burglars, flag priceOfLoyalty) | The Price of Loyalty | **The Turncoats’ Ledger** | A ledger of men bought twice: once for the night, once for good. The second price is in a different ink. | none |
| `rat_kings_crown` (Kennel, flag ratKingsCrown) | The Rat King’s Crown | kept | Seven tails knotted into a ring, dried hard as wood. Something in the cellar still wears the other half. | none |
| `reliquary_flesh` (flag reliquaryFlesh) | The Reliquary of Flesh | kept | A silver reliquary with a window onto something that is still warm. | none |
| `second_law` (flag secondLaw) | The Second Law | **The Underlined Primer** | A physics primer, one law underlined until the page tore: nothing is gained without something lost. | none |
| `shell_game` | Shell Game | **The Thimblerigger’s Cups** | Three walnut cups and a pea from the fair on the green. The pea is never under the cup you watched. *(new)* | none |
| `two_deaths` (flag twoDeaths) | The Two Deaths | **The Twice-Signed Certificate** | A death certificate made out twice for the same man, both signed, a week apart. | none |
| `unfinished_machine` (flag unfinishedMachine) | The Unfinished Machine | **The Half-Drawn Mechanism** | Three gears of a mechanism no one has finished drawing. Turn one, and something somewhere is copied. | none |
| `unholy_treasury` (flag unholyTreasury) | The Unholy Treasury | **The Treasurer’s Scales** | A pair of scales with a coin in one pan and nothing visible in the other. They balance. | none |
| `walking_wards` | Walking Wards | **The Gull Row Wards** | Iron charms the women of Gull Row nail over their doors. In the morning they hang over other doors. *(new)* | none |
| `wrenhaven_guillotine` (Watch, flag guillotine) | The Wrenhaven Guillotine | kept | The frame from the Gaol gate, its blade long gone. The Watch strung it with piano wire instead, and found it worked better. | none |
