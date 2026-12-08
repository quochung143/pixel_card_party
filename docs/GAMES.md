# Games and design decisions

The full player-facing rules, tutorials and room settings for every game live in one place, [`packages/shared/src/catalog.ts`](../packages/shared/src/catalog.ts). The Game Details screen renders them. This page summarizes each game and records the rule decisions where the brief or the source tradition was ambiguous.

## Common to all games

- **Turn timers.** Every game has a configurable turn timer. When it runs out, the server plays a safe default for that player (listed per game below), so a disconnected player never blocks the table.
- **Leaving / forfeiting.** A player who leaves a running match, or whose reconnect grace runs out, is removed from it. They place last among those still playing when they left, and later leavers rank below earlier ones. If only one player is left, the match ends.
- **Placements and ties.** Results always produce placements from 1st. Equal outcomes share a place (e.g. two Color Clash players left with the same number of cards).
- **Randomness.** Shuffles use `crypto.randomInt` on the server.

## Color Clash (2–6)

A color-matching shedding game with an original deck: four colors (Ember, Moss, Tide, Sun), Skip, Reverse, +2, Prism (wild) and Prism +4.

| Question               | Decision                                                                                                                |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Starting card          | The first flipped card is always a number card; action and Prism cards are moved to the bottom.                         |
| Playing after drawing  | You draw one card; you may play **only that card** if it fits, otherwise pass.                                          |
| Stacking +2 / +4       | Not allowed. The next player draws and loses their turn.                                                                |
| Challenging Prism +4   | No challenge rule: Prism +4 is always legal. This keeps the online flow simple.                                         |
| Reverse with 2 players | Acts as Skip.                                                                                                           |
| "Last Card!"           | Call it while playing your second-to-last card or right after. Until you call, any opponent can Catch you for +2 cards. |
| Empty draw pile        | The discard pile minus the top card is reshuffled. If both are empty, drawing is a no-op.                               |
| Timeout                | Draw one card (if not drawn yet), then the turn passes.                                                                 |
| Ranking                | The winner empties their hand; others are ranked by cards left.                                                         |

## Fuse Frenzy (2–5)

A bomb-drawing survival game. The original twist is the **Fuse Meter** (0–10). It rises with every draw (+1) and every Hot Potato (+2). At HOT (7+), defused bombs must go in the top half of the deck. At 10 the fuse **flares**: every bomb jumps into the top half, then the meter resets to 4. Coolant lowers it by 3.

| Question                    | Decision                                                                                                       |
| --------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Bombs in the deck           | players − 1, so the game always ends with one survivor.                                                        |
| Extinguishers               | one per player in hand, plus 2 spares shuffled into the deck.                                                  |
| Hot Potato stacking         | Stacks: the next player owes the remaining turns + 2.                                                          |
| Pair / triple of Scrap      | Pair steals a random card; triple names a card kind and takes it only if the target has one.                   |
| No "nope"-style cancel card | Deliberately left out: cancel windows need simultaneous interrupts, which are awkward with turn timers online. |
| Timeout                     | Turn: draw. Defusing: the bomb is hidden at a random legal position.                                           |
| Ranking                     | Last survivor wins; the rest rank in reverse order of elimination.                                             |

## Mask & Bluff (3–6) — original

Each player gets an equal share of 40 cards: 9 each of Fox, Owl, Bear and Frog, plus 4 wild Jesters. Leftover cards are set aside unseen. The leader picks a theme and plays 1–3 cards face down, claiming they all match. **Only the next player** may respond: challenge, play 1–3 cards on the same theme, or pass.

- A challenge reveals the claimed cards. The loser of the challenge takes the stage pile. A **wrong challenge also cracks the challenger's mask**; 3 cracks (configurable 1–5) eliminate a player.
- If a play is followed by everyone else passing, the stage is cleared and that player leads.
- You win by emptying your hand **and** having that final claim accepted or proven honest. A caught bluff on your last cards gives you the pile back.

| Question                  | Decision                                                                                                 |
| ------------------------- | -------------------------------------------------------------------------------------------------------- |
| Why only the next player  | Avoids races between several challengers in an online game, and keeps every decision on one clear timer. |
| Jester                    | Wild, so a claim containing Jesters is honest.                                                           |
| Eliminated player's cards | Set aside face down; they are out of the game.                                                           |
| Timeout                   | Leading: a random card is played honestly. Responding: pass.                                             |
| Ranking                   | Winner first, then fewest cards, then fewest cracks; eliminated players last.                            |

## Lucky Dig (2–5) — original

A push-your-luck game. 42 cards in 7 kinds, 6 of each: Gold (worth 3–8) and Lantern, Rope, Bat, Pickaxe, Magnet and Crystal (worth 1–6). On your turn you **dig** the top card of the deck into your cart and apply its effect, then dig again or **bank** the cart into your vault. Digging a kind that is already in the cart is a **cave-in**: the whole cart is discarded and the turn ends.

- Effects: Lantern (secretly see the next card), Rope (stops one cave-in this turn), Bat (dig again at once), Pickaxe (discard the top card of the deck), Magnet (pull a random discarded card into the cart, without its effect). Gold and Crystal have no effect; Crystals score double.
- The game ends when the deck runs out. The turn in progress is banked; the highest vault score wins.

| Question           | Decision                                                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hidden information | Only the deck order and a Lantern peek are hidden. Every other card is face up, so the remaining deck composition is public and the table shows the cave-in chance. |
| Magnet             | Picks a random card from the discard pile. The pulled card's effect does not trigger, but it can cause a cave-in (a Rope still helps).                              |
| Bat at the end     | If the deck is empty, the forced dig does nothing.                                                                                                                  |
| Timeout            | Empty cart: dig. Otherwise: bank.                                                                                                                                   |
| Ranking            | By score; equal scores share a place. Players who left rank last.                                                                                                   |

## Night Thief (4–8) — original

A social deduction game. Every player holds three items, each a mix of **color** (red, blue, green, yellow), **material** (metal, cloth, wood) and **size** (small, big). One player is secretly the **Thief** (from 7 players also an **Accomplice** who knows the Thief); everyone else is a villager. At the start the Thief picks one of their own items as the stolen item.

- Each of the 3 nights: on nights 1 and 2 the Thief must reveal one attribute of the stolen item (chosen from two offered), so the item gets narrower. Then every living player **investigates** another player and is privately shown one of their items that is _not_ the stolen one (or nothing, if all have been shown).
- Then everyone votes. A strict majority of living players arrests one player, whose role is revealed.
- The village wins when every thief is arrested. The thieves win when they equal the rest, or when night 3 ends without the Thief caught.

| Question     | Decision                                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Items        | Each item kind has a fixed material and size (key = metal/small, crate = wood/big…); all 24 combinations are unique in a game. |
| Simultaneous | Investigate and vote phases are simultaneous; the shared timer keeps its deadline while players act.                           |
| Investigate  | The shown item is chosen at random among the target's items you have not seen and that are not the stolen one.                 |
| Timeout      | Choose: a random item. Clue: a random offered attribute. Investigate: skipped. Vote: abstain.                                  |
| Leaving      | A player who leaves is out, like an arrested player; if no thief is left the village wins.                                     |
| Ranking      | The winning side shares first place; the others share second.                                                                  |

## Punchline (3–10) — original

A fill-in-the-blank party game with a Vietnamese content pack: 200 prompt cards in 20 topics and 1049 answer cards (classic combos plus strange definitions from medicine, linguistics, religion, history, WWII, the environment, memes and famous quotes) ([`packages/shared/src/data/punchline/`](../packages/shared/src/data/punchline/)). The pack is validated when it loads (unique ids, known topics, `blank_count` matching the `____` in the text) by [`punchline-cards.ts`](../packages/shared/src/games/punchline-cards.ts). It is a separate entry point (`@pixel/shared/punchline-cards`), so the client downloads the card texts only on the Card library page; at the table the server sends the cards in play.

- Everyone holds 7 answer cards. Each round reveals a prompt; everyone submits one answer card face down (two, in order, for the 4 prompts with two blanks).
- When everyone has answered, or the answer timer runs out, the answers are shuffled and shown without authors. Everyone votes once for an answer that is not their own.
- Every vote is 1 point for its author. Authors, votes and scores are revealed when the vote closes. After the results (15 s, or when everyone presses Next) everyone draws back up to 7.
- After the last round the highest score wins.

| Question    | Decision                                                                                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Vote checks | All on the server: voter in the game, phase is VOTE, the answer belongs to this round, not the voter's own, at most one vote per voter per round (a map voter → answer). |
| Anonymity   | While voting, answers carry ids `r<round>-<n>` given after shuffling; authors and vote counts are only in the public state from the results on.                          |
| Timeout     | Answer: lock the answers that are in (players who did not answer skip the round but still vote). Vote: count the votes cast. Results: next round.                        |
| Too few     | A round with fewer than 2 answers is cancelled, scores nothing, and the lone answer goes back to its owner.                                                              |
| Ties        | Tied answers keep their real votes; no bonus. Equal final scores share a place.                                                                                          |
| Leaving     | An answer already submitted stays in the round; the rest of the hand is discarded. Under 3 players the match ends. Players who left rank last.                           |
| Settings    | `rounds` (3–15), `submitSeconds`, `voteSeconds`, `topic` (`all` or one of the 20 topics; prompts come around again when a topic runs out).                               |

## Hell's Drink (2–5) — original

A party survival game in an underground pixel tavern. Every turn the active player is poured 3–6 glasses with hidden intensities and must drink one: the intensity is the damage. All drink values are fictional game stats. Rules: [`packages/server/src/games/hells-drink/engine.ts`](../packages/server/src/games/hells-drink/engine.ts); roles, cards, events and every number: [`packages/shared/src/games/hells-drink.ts`](../packages/shared/src/games/hells-drink.ts) (`HD_DEFAULT_CONFIG`).

- **Pick**: everyone secretly picks one of 10 roles (duplicates allowed, a timeout picks at random). Roles are revealed when the match starts. 30 HP, 1 action card each.
- **Round**: an event (if switched on), then 1 card for every player. A round ends when every living player has had one turn.
- **Turn**: 3–6 glasses (equal odds) are poured with intensities 1 / 5 / 9 / 10 at 40 / 30 / 20 / 10 %. 50 % chance to draw a card. **Brewing**: every other living player gets one move (a card, an ability, a teammate gift, or pass). **Drink**: the active player plays any cards and abilities, then drinks one glass. Damage is applied once, then every glass is revealed for 4 s.
- **Glass operations**: increase (1→5→9→10), decrease, exchange, randomize, set. Visible changes add a public mark; secret ones (Toxic Formula, the Illusionist's first change each round, Mystery Glass, Unstable Mixture) do not. Knowledge goes stale when a glass gets a visible mark; secret changes leave it silently wrong.
- **Winning**: last player (Solo Survival) or last team (Team Battle: 1v1, 1v2, 2v2, 2v3) with someone standing. Placements by knock-out order; MVP = sabotage ×2 + damage dealt + cards + abilities + HP left (+10 for winners).

| Question            | Decision                                                                                                                                                                                                                                                                                                                                                              |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hidden information  | The server keeps every real value. The public state has only marks, public labels (Fake Information) and, after the drink, the real values. Each player's private state has only what they saw (`known`), their own fakes, their own traps (teammates' traps in Team Battle) and notes.                                                                               |
| Opponents' glasses  | Glasses exist only on the active player's turn, so "an opponent's glass" means acting during their brewing. Each other player gets exactly one move per brewing; the active player acts after the brewing, so they can answer it.                                                                                                                                     |
| Ban                 | When a hostile card (Hell Injection, Devil's Contract, Contamination, Chaos Formula, Perfect Exchange, Fake Information, Solo Challenge, Forced Selection, Target Lock) is aimed at a player holding a Ban, a 10 s react window opens for that player only. A Ban cannot be Banned: no loops. Abilities cannot be Banned.                                             |
| Reflection, Counter | Secret traps triggered by the next hostile card or ability from an opponent. Reflection: player effects hit the user instead; glass effects become a "hex" applied to a random glass of the user's next pour; the rest fizzles. Counter Attack: the attacker takes 3, the owner's next drink deals 3 less. Neither reflected nor countered effects can trigger again. |
| Mind Reader         | Played while an opponent's glasses brew: copies every fresh inspection the active player has, plus one random glass.                                                                                                                                                                                                                                                  |
| Cooldowns           | Counted in the owner's own turns (they tick down when the owner's turn starts). Per-round and per-match limits reset at the start of each round / never.                                                                                                                                                                                                              |
| Damage order        | intensity → Poison Master (9 deals 8) / Lucky Charm (10 deals 9) → Double Hell ×1.5 (floor) → Double or Nothing (0 or ×2) → + Fortune Teller penalty → − Shield and Counter guard. Last Breath turns one lethal hit into 1 HP. HP never exceeds the maximum.                                                                                                          |
| Solo Challenge      | Both duelists pick one of 3 secret glasses (raw damage, no modifiers); the one taking more loses 3 more HP. The challenger then drinks as usual.                                                                                                                                                                                                                      |
| Reinterpreted rules | Mixologist's passive (count of 9+ glasses once per round), the passives of roles the brief left without one, and Mind Reader are adapted to the turn structure above. The Oracle gets two abilities (Second Sight, once per round; Rewrite Fate, once per match) and never gets cards.                                                                                |
| Leaving             | A player who leaves is knocked out (their cards go to the discard pile). If they were drinking, their turn ends; a pending Ban window is let through; a duelist who leaves gets a random duel glass.                                                                                                                                                                  |
| Timers              | pick 45 s, brewing `brewSeconds` (15), drink `turnSeconds` (45, then a random glass), react 10 s, duel 20 s, reveal 4 s.                                                                                                                                                                                                                                              |
| Settings            | `mode` (solo / team), `timeLimits` (off: no timers, only the 4 s reveal moves on by itself), `startHp` (15–60), `turnSeconds`, `brewSeconds`, `drawChance` (0–100 %), `events` (on / off), `teamBonus` (+5 HP / a Shield card / none). Everything else is in `HD_DEFAULT_CONFIG`; `createHellsDrink(config)` builds an engine with other numbers.                     |

## Expansion packs

Every game has optional packs (seven for Fuse Frenzy, three for Color Clash and Lucky Dig, two for Mask & Bluff and Night Thief; Punchline and Hell's Drink have none), switched on by boolean room settings (`expStorm`, `expSwap`, `expChaos`, `expKeg`, `expToolbox`, `expCircuit`, `expSabotage`, `expYard`, `expTimer`, `expDaredevil`, `expMasquerade`, `expShop`, `expDeep`, `expCharms`, `expRivals`, `expWatch`, `expTricks`). All packs are original designs. Pack data and the rules text of every card live in [`packages/shared/src/library.ts`](../packages/shared/src/library.ts), which drives the engines, the Card library page and the hover tooltips.

| Game         | Pack          | Cards                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------ | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Color Clash  | Storm Pack    | **Echo** (2 per color): take another turn. **Burst** (1 per color): every other player draws 1.                                                                                                                                                                                                                                                                                                                                               |
| Color Clash  | Swap Party    | **Prism Swap** (2): wild, swap hands with a chosen player. **Prism Spin** (2): wild, every hand moves one seat in turn order.                                                                                                                                                                                                                                                                                                                 |
| Color Clash  | Chaos Pack    | **Flush** (1 per color): also throw away every other card of its color from your hand. **Prism +2** (2): wild, the next player draws 2 and is skipped. **Prism Roulette** (2): wild, the next player draws until they get the chosen color (at most 10) and is skipped.                                                                                                                                                                       |
| Fuse Frenzy  | Powder Keg    | **Aimed Potato** (3): a Hot Potato aimed at any living player. **Swap Ends** (3): swap the top and bottom cards of the deck.                                                                                                                                                                                                                                                                                                                  |
| Fuse Frenzy  | Toolbox       | **Pickpocket** (3): steal a random card from a chosen player. **Scanner** (3): secretly learn how many bombs are in the top 5.                                                                                                                                                                                                                                                                                                                |
| Fuse Frenzy  | Short Circuit | **Full Stop** (3): end your turn and cancel every extra turn you owe. **Turnaround** (3): reverse the turn order and end your turn. **Floodlight** (3): show everyone the top 3 cards, until the deck changes.                                                                                                                                                                                                                                |
| Fuse Frenzy  | Sabotage      | **Blackout** (3): a chosen player cannot play cards on their next turn. **Scatter** (3): a chosen player discards 2 random cards. **Spotlight** (3): one random card of a chosen player is shown to everyone until it leaves their hand. **Roundup** (1): shuffle the deck, put every bomb on top, end your turn.                                                                                                                             |
| Fuse Frenzy  | Salvage Yard  | **Rewire** (3): reorder the top 3 cards. **Salvage** (3): take a non-bomb card from the top 5, then shuffle. **Recycle** (2): every living player shuffles a random card back into the deck. **Junk** (4): wild Scrap (needs one real Scrap in the combo). **Unstable Core** (1): drawn face down it goes back anywhere face up; drawn face up it knocks you out, no Extinguisher helps.                                                      |
| Fuse Frenzy  | Countdown     | **Time Bomb** (2): drawn, it ticks in front of you and goes off after your next 3 draws unless you hold a Wire Cutter; an Extinguisher cannot stop it. **Wire Cutter** (3): disarm a Time Bomb (a Pixel Bomb is hidden in the deck instead) or use it as an Extinguisher. **Mimic** (3): copy the last action card played. **Jam** (2): a random card of a chosen player cannot be played or used to defuse until the end of their next turn. |
| Fuse Frenzy  | Daredevil     | **Blast Vest** (1): keep a drawn Pixel Bomb in front of you instead of defusing it; lose the vest and the bomb goes off (an Extinguisher or Wire Cutter still saves you). **Blindfold** (2): a chosen player cannot see their hand until they draw a safe card and can only play random cards. **Pile-Up** (3): the next player takes your remaining turns + 3, fuse +3. **Overtime** (2): take 2 more turns, the fuse cools by 2.            |
| Mask & Bluff | Masquerade    | **Cat** theme (9 cards, a fifth stage theme). **Mime** (2): wild; when revealed by a challenge its owner heals one Crack.                                                                                                                                                                                                                                                                                                                     |
| Mask & Bluff | Mask Shop     | **Crown** (2): wild; a wrong challenge against it costs 2 Cracks. **Veil** (3): never honest, but its challenger cracks too.                                                                                                                                                                                                                                                                                                                  |
| Lucky Dig    | Deep Vein     | **Quake** (5): every other player loses their most valuable vault card. **Mirror** (5): copies the effect of the card before it in the cart.                                                                                                                                                                                                                                                                                                  |
| Lucky Dig    | Lucky Charms  | **Clover** (5): when banked, +1 bonus point per card in the cart. **Totem** (5): goes straight into your vault, safe.                                                                                                                                                                                                                                                                                                                         |
| Lucky Dig    | Rival Claims  | **Grapple** (5): pull the most valuable card from the leading rival's vault into your cart (no effect, can cave in). **Chest** + **Key** (5 each): bank both in one cart to also take 1 random discarded card per card in the cart.                                                                                                                                                                                                           |
| Night Thief  | Night Watch   | **Watchman**: a villager who, once per game, can watch a player instead of investigating and learn whether they are a thief.                                                                                                                                                                                                                                                                                                                  |
| Night Thief  | Dirty Tricks  | **Smoke Bomb** (once): the Thief cancels a night's clue. **Disguise** (once): switch the stolen item to another own item that fits every clue.                                                                                                                                                                                                                                                                                                |

| Question                    | Decision                                                                                                       |
| --------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Last card after a hand move | After Prism Swap / Spin, "last card" status is recomputed: whoever now holds one card counts as having called. |
| Scanner result              | Private to the player who scanned; it is cleared as soon as the deck changes (draw, shuffle, defuse...).       |
| Mime and Crown together     | Both apply: the claimant heals one Crack per Mime, and the challenger gains 1 + one per Crown.                 |
| Veil                        | The claim is a bluff (the claimant takes the pile), and the challenger still gains one Crack.                  |

## Achievements and rewards

Achievements (first match, first win, a win in each game, playing every game, 10 and 25 matches finished, a match with an expansion pack) are checked when a match is saved. Some unlock cosmetics: avatars, avatar colors, card backs. They are listed in [`packages/server/src/achievements.ts`](../packages/server/src/achievements.ts). Cosmetics never affect gameplay.
