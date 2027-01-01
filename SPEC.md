# Incremental Machine: Spec

Status: **approved**. Layer 1 is built and waiting for a playtest. Layers 2 to 4 are not started.

Items marked **[call]** were not discussed in detail. They are proposals to check while reading.
All numbers are starting values. The pacing simulator and playtests will change them.

---

## 1. Goals

A single-player browser game about building a machine from gears, belts and cranks. Layout is the puzzle, and worn parts grow quirks that make them worth keeping or worth fixing.

It succeeds if:

- Changing a layout is more interesting than waiting.
- Players get attached to odd old parts.
- Each reset layer adds a new way to play, and not only bigger numbers.
- There is something useful to do within a few minutes of opening it, for about two weeks.
- It has a real ending.

It fails, even if it works technically, if:

- The best play is to wait, or to repair and re-age parts over and over.
- One layout or blueprint stays best for the whole game.
- Players can't tell why their machine is slow.
- Side tabs feel like chores.

### Pacing targets

| Moment | Target |
|---|---|
| First Melt | about 20 minutes |
| First Forget | around day 2 |
| First Rewrite | around day 5 |
| First Split | around day 9 |
| Ending | around day 14 |

These assume 3 to 5 visits a day of 5 to 15 minutes, with a longer first session.

## 2. Out of scope

- Accounts, cloud saves, multiplayer, leaderboards
- Payments and ads
- Other languages, app stores
- Automatic syncing between devices (saves move by code or file)
- Layers 2 to 4 in the first playtest build. The save format has room for them, but their play is not built yet.

---

## 3. Core machine

### Speed and torque

- A **crank** supplies turning force. The faster it spins, the less force it gives.
- **Touching gears** turn in opposite directions. Small to large gives less speed and more torque, and large to small does the reverse.
- **Every part adds friction**, so longer machines waste more.
- **Output parts** each want a particular speed and a minimum torque. Pay is best inside that band, falls off on either side, and is zero when stalled.
- Parts joined together form a **train** and share one motion. A machine can have several trains.

### Grid

- Parts snap to a grid that starts at 8×6 and grows to about 16×12.
- Gears are an odd number of cells wide (1, 3 or 5), so their centres always line up on the grid. **[call]**
- **Belts** join two axles in the same row or column, at equal speed. **[call]** This matters: in a plain row of gears only the first and last sizes count, so belts are what let players stack one gear change on another.
- Belts slip above a torque limit. They lose the excess and don't break.
- If a loop of gears asks for two speeds at once, that train **locks** and shows where the conflict is. This is also the route to the first secret.

### Layer 1 parts **[call]**

| Part | Job | Available |
|---|---|---|
| Hand crank | Turned by the player. Later a small, short boost | Start |
| Spring crank | Turns by itself | First minutes |
| Small gear (1×1) | Basic gear | Start |
| Large gear (3×3) | 3:1 change with a small gear | Start |
| Belt | Carries motion across gaps | First run |
| Spinner | Output: high speed, low torque | Start |
| Press | Output: medium speed and torque | First run |
| Hammer | Output: low speed, high torque | Melt tree |
| Weight | Stores spare energy by rising, releases it by falling | Melt tree |
| Flywheel | Smooths changes in speed | Melt tree |
| Stacked gear | Small and large gear on one axle | Melt tree |
| Huge gear (5×5) | 5:1 change with a small gear | Mass branch |

Weights are in layer 1 so that gravity already matters when Rewrite lets players change it.

Part prices rise with each one bought in a run. This also stops players buying new parts endlessly to fish for quirks. Removing a part refunds its full price, and the price steps back down, so trying a new layout is always free. A removed part goes to a small storage tray if it has any wear, and can only be sold from there at a reduced price. **[call]**

### Showing why

- Selecting any part shows its speed, torque, friction, wear and quirks.
- Each train shows its **bottleneck** in words, such as "Press needs 12 torque, getting 8".
- Placing or moving a part shows the expected change in income before it is confirmed.

## 4. Wear and quirks

- Parts wear from **0 to 100%** as they run. Wear adds friction up to a fixed maximum, so parts never break or stop because of wear alone.
- At **30, 60 and 90%**, a part gains a quirk. **[call]** The Oddity branch allows a fourth.
- **Repairing** takes a part back below its latest quirk. It restores efficiency and removes that newest quirk. Before confirming, the player sees what is gained and lost.
- **How a part is used decides which quirks are likely:**
  - fast running brings speed quirks
  - heavy load brings torque quirks
  - turning with little to do brings strange quirks
- **Each part's outcomes are fixed when it is made.** Repairing and re-ageing it the same way gives the same quirk, so there is nothing to reroll. Using it differently gives a different one.
- A part shows a **vague sign** of its next quirk as it gets close.
- Layer 1 has **about 20 quirks**, most with an upside and a downside. A journal records each one found, permanently.

Examples: **[call]**

| Quirk | Comes from | Effect |
|---|---|---|
| Overeager | Speed | Spins 15% faster, wears faster |
| Hums | Speed | Less friction for touching parts, more for itself |
| Stubborn | Load | More torque, slow to start |
| Long memory | Load | Keeps turning for a while after power stops |
| Extra tooth | Idle | Its gear ratio is slightly wrong |
| Backwards | Idle | Turns the same way as its neighbour |

Quirk bonuses of the same kind add together instead of multiplying, and each kind has a ceiling.

## 5. Active and offline play

- Hand-cranking matters for the first minute or two. After that, play is rearranging, repairing, tuning and choosing.
- Short **goals** teach one idea at a time in the first run, and cover the time before the Foundry opens. There is no long tutorial.
- **While closed:** the machine earns 50% of its normal rate for up to 8 hours. Trees can raise both.
- Parts also wear at that 50% rate while closed, but stop just before their next quirk. Quirks only appear while the player is watching.
- On return, a short summary shows what was earned and which parts are about to change.
- If the device clock moves backwards, no offline time is given and nothing is lost.

---

## 6. Reset layers

Currency names are placeholders. **[call]**

| Layer | Currency | New way to play | Side tab |
|---|---|---|---|
| Melt | Slag | Choosing keepsakes and a branch | Foundry |
| Forget | Blanks | Designing blueprints and giving orders | Archive |
| Rewrite | Axioms | Setting the laws of each run | Observatory |
| Split | Threads | Specialising universes that help each other | The Seam |

### What each reset wipes and keeps

| Reset | Wipes | Keeps |
|---|---|---|
| **Melt** | Machine, money, most parts | Melt tree, part types, 1 to 3 keepsakes, outline of the last layout, Foundry |
| **Forget** | All of that, plus Slag, keepsakes and Foundry upgrades | Forget tree, blueprints, orders, Foundry worker, Archive |
| **Rewrite** | All of that, plus the Forget tree, Blanks and Archive upgrades | Rewrite tree, blueprints, Observatory finds, opened tabs |
| **Split** | The current universe starts over, including the Rewrite tree and Axioms | Split tree, blueprints, the Seam, and the old universe as an echo |

- **Never reset:** quirk journal, opened tabs, found secrets, blueprints.
- After the first reset of a layer, getting back to the same point takes about a quarter of the time.
- Every reset shows exactly what is lost, kept and gained, and makes a backup save first.
- A later layer stays hidden until the player is about 75% of the way to it. **[call]** Then a faint hint appears.

### Skill tree rules

- Three branches, each suited to a different way of playing, plus one secret node.
- The first branch is normal price. Entering a second costs about 4 times as much, and a third about 12 times. **[call]** The price rise is shown before the first purchase.
- Only one branch's **final node** can be active at a time.
- Refunds are free when that tree's layer resets.
- Later layers can loosen these limits as a reward.
- Secret nodes are revealed by doing something odd but logical in the machine. They are powerful side-grades and never needed to finish.

### 6.1 Melt

Melt pays Slag based on the run's total earnings, with a limited bonus for how worn and quirky the machine was. Growth slows within a run, so Melting again beats waiting forever.

The **outline** of the last layout stays on the grid. Clicking it rebuilds each piece as the player can afford it.

| Branch | Good at | Cost | Final node |
|---|---|---|---|
| **Precision** | Low friction, exact speeds, cheaper repairs | Quirks come slowly and are weaker | Perfectly tuned outputs pay extra |
| **Oddity** | Stronger quirks, one extra per part, one more keepsake | Friction builds faster, repairs cost more | Neighbouring parts share one quirk, capped, and it cannot chain |
| **Mass** | Huge gears, bigger weights, more stored energy | Slow start, parts take more space | Releases all stored energy at once |

**Secret:** keep a loop of gears that fights itself locked for one minute. The node turns some of that strain into power.

### 6.2 Forget

The player becomes the engineer. They design several blueprints and set a short list of fill-in-the-blank **orders**, such as:

- Repair parts at [60%] wear unless they have [a quirk I marked as good].
- Melt when [income slows], then build [plan B].

Automation should match a decent player, and good orders should beat lazy ones.

Proposed branches, settled in detail before this layer is built: **[call]**

- **Foreman:** faster building and smarter orders, but weaker hand work.
- **Curator:** more keepsakes and richer Archive finds, but slower building.
- **Architect:** more blueprints and a second machine, but everything costs more.

**Secret idea:** finish a whole run without touching the machine.

### 6.3 Rewrite

Before each run, the player sets dials for **friction, gravity and time**. Every setting has a cost. For example, negative friction makes worn parts speed up but overheat, and slow time ages parts less but earns less. Overheating lowers output and never destroys a part.

Old blueprints should stop being best under new laws.

Proposed branches: **Friction**, **Gravity** and **Time**. Each pushes one dial further and narrows the other two. **[call]**

**Secret idea:** run a machine backwards with all three dials at their extremes.

### 6.4 Split

The old universe becomes an **echo**. It runs at the steady rate its machine had when it was split, so it costs almost nothing to simulate.

- Up to 4 echoes.
- Each sends one thing: power, worn parts or reset currency.
- Extra help of the same kind is worth less each time and has a ceiling.
- Echoes help only the current universe and never each other, so they cannot form a runaway loop.
- An echo can be visited and retuned. It is measured again when the player leaves.

Proposed branches: **[call]**

- **Chorus:** rewards echoes that send the same thing.
- **Divergence:** rewards echoes that are all different.
- **Drift:** rewards a wide Seam and strange parts, but weakens echoes.

**Secret idea:** split a universe whose machine is an exact copy of an existing echo.

### 6.5 Ending: the impossible machine

- It appears early as an unexplained silhouette and doesn't reveal the later layers.
- It needs speed, torque and hybrid parts that no single universe can supply, so it takes the current universe and at least three specialised echoes working together. **[call]**
- It is built in stages from about day 10, so the last days have visible progress.
- Starting it plays a short ending. The player can then keep playing.

---

## 7. Side tabs

| Tab | Opens | Left alone | When you step in | Helps by |
|---|---|---|---|---|
| **Foundry** | After the second Melt | Casts basic parts | Control heat, pouring and cooling | Stronger parts, some say over quirks |
| **Archive** | First Forget | Slowly recovers memories of lost parts | Choose which details to restore | Brings back quirky parts, adds keepsake slots |
| **Observatory** | First Rewrite | Logs small finds | Steer to anomalies and choose how long to study | Widens the law dials |
| **The Seam** | First Split | Catches stray parts between universes | Widen or narrow the gap, trading strange finds for disrupted echoes | Hybrid parts for the ending |

Shared rules:

- They keep running while the game is closed, at basic quality and within the same 8-hour limit.
- Hand work is judgement, not fast clicking.
- Each tab is automated when the next layer arrives, so only one tab asks for attention at a time. A Split tree node automates the Seam.
- Automation reaches about 70% of the player's best work, rising to 85% with upgrades, and never 100%.
- Every boost has a ceiling. The game can be finished without hand work in any tab.

**Foundry detail [call]:** a batch takes 5 to 15 minutes. Heat drifts on its own. The player adjusts fuel, picks when to pour, and picks fast or slow cooling. Fast cooling leans towards speed quirks and slow cooling towards torque quirks. An unattended batch makes a part about 5% better than a bought one, and the best hand work about 25% better.

---

## 8. Look, sound and controls

- **Living blueprint style:** technical line drawing on dark blue paper, drawn entirely in code. Gears turn at their true relative speeds, slowed evenly when too fast to follow.
- Wear shows as rust-coloured ink, smudges and wobbly lines. Quirks show as handwritten notes and impossible geometry.
- Each layer changes the drawing: Melt scorches the paper, Forget leaves half-erased lines, Rewrite bends the grid, Split shows other sheets underneath.
- Torque, wear and stalls are never shown by colour alone. There is a reduced motion setting.
- Sound is light ticking and humming that follows the machine's speed. It is off until turned on.
- **Computer first:** drag and drop, right-click to remove, undo, and keyboard shortcuts.
- **Phone supported:** check in, repair, run the side tabs and make simple edits by tapping. Large rebuilds are easier on a computer.

---

## 9. Technical design

### Approaches considered

| Approach | Trade-off |
|---|---|
| **TypeScript, canvas for the machine, ordinary page elements for menus (chosen)** | Full control of the look, small download, and the rules can run without a screen. Needs more hand-written drawing code. |
| Game engine such as Phaser | Gives physics and sprites this game doesn't need, and makes running the rules alone harder. |
| Page framework such as React for everything | Good for menus, poor for many parts moving at once. |

### Structure

- **Rules** (`src/sim`): the machine, wear, economy, resets and side tabs. No access to the screen, clock or browser. The same starting state always gives the same result.
- **Content** (`src/content`): parts, quirks, trees and goals as data, so balance changes don't touch the rules.
- **Interface** (`src/ui`): canvas drawing, menus and input.
- **Saves** (`src/save`): saving, loading, upgrading and import/export.
- **Pacing simulator** (`tools/pacing`): simulated players running the real rules at high speed.

The rules also power offline progress, echoes and the simulator, so those can't drift apart.

### Machine calculation

Each train has a single speed, and every part in it turns at a fixed ratio to that speed. The train is recalculated only when the layout changes. Each step adds up driving force, friction and load, then updates the speed. Offline time uses the steady rate and recalculates as wear changes, so 8 hours resolves almost instantly.

Ordinary number precision is enough if growth stays within its limits. The simulator checks this. **[call]**

### Saves

- Versioned from the first build, with sections for all four layers, all four side tabs, and a **list** of universes that starts with one entry.
- Every format change ships with an upgrade step and a test that loads saves from each released version.
- Autosaves every 15 seconds, after each important action, and when the page is hidden.
- Keeps the last two saves plus a backup from before the latest reset. A damaged save falls back to the previous one.
- Export and import by code or file. Imports are checked before replacing anything.
- Only one open tab can play at a time, so two tabs can't overwrite each other.
- The playtest file's save may be lost if the file is moved or renamed, depending on the browser. The game reminds players to export.

---

## 10. Testing and balance

- **Rules tests:** gear ratios, belts, locked loops, stalls, wear limits, quirk consistency, every reset's wipe and keep list, offline results, save upgrades.
- **Browser tests:** place, move, repair, Melt, reload, import, and phone-sized layouts.
- **Performance:** a full 16×12 grid stays smooth on an ordinary laptop, and usable on a phone.

### Pacing simulator

Three simulated players follow the visit schedule in section 1:

- **Careful:** searches for good layouts and plans branches.
- **Casual:** makes reasonable but imperfect choices.
- **Careless:** rarely rearranges or repairs.

The checks are:

| Check | Limit |
|---|---|
| Casual player's first Melt | 15 to 25 minutes |
| Later milestones, casual player | within 20% of target |
| Careful and careless players | within 50% of target |
| Longest open stretch with nothing useful to do | about 5 minutes |
| Strongest branch against the weakest | no more than 1.5 times as fast |
| One blueprint staying best | not across two Rewrites with different laws |
| Runaway combos | none found when searching quirk, branch and law combinations |

The simulator can find dead spots and broken numbers. It can't tell whether the game is fun, which is what the playtests are for.

---

## 11. Build order

Each stage is tested and committed before the next begins.

### Layer 1

1. **Rules core:** grid, gears, belts, cranks, outputs, with tests.
2. **Playable grid:** drawing, placing, moving, undo, part details and bottleneck messages.
3. **First run:** money, prices, unlocks and opening goals.
4. **Wear:** wear, quirks, repair, journal.
5. **Saves:** autosave, upgrades, import/export, offline progress.
6. **Melt:** Slag, keepsakes, layout outline, tree and secret.
7. **Foundry.**
8. **Balance and finish:** simulator, phone layout, sound, accessibility.

**Then stop.** You get a single file that opens in your browser, with a hidden speed-up control and a "copy my stats" button.

### Later layers

9. Fix what the playtest shows. Put the game at a web address, which needs a public repo or a paid GitHub plan.
10. Settle layer 2's details with you, then build and balance Forget and the Archive. Playtest.
11. The same for Rewrite and the Observatory. Playtest.
12. The same for Split, the Seam and the ending. Full two-week pacing check.

---

## 12. Main risks

| Risk | Plan |
|---|---|
| Players can't see why a machine is slow | Bottleneck messages, previews and tests with new players. This is the first thing to judge in the playtest. |
| One layout is always best | Different output needs, branches that favour different shapes, and quirks that change what a part is good for |
| Offline income outweighs playing | Lower rate, 8-hour cap, and quirks that wait for the player |
| Side tabs become chores | One at a time, automated by the next layer, never needed to finish |
| Oddity or echoes run away | Bonuses add instead of multiply, ceilings, no chaining, no loops, searched by the simulator |
| Scope: four layers, four tabs and an ending | Layer 1 has to be fun on its own before anything else is built |

---

## 13. Decisions made while building layer 1

| Decision | Why |
|---|---|
| Every Slag ever earned adds 2% to all pay, permanently | Without it, simulated runs barely got faster after a Melt |
| A first spinner is free, and so is a hand crank if you have no crank | A simulated player spent its last money on gears and could never earn again |
| "Rebuild" finishes one whole machine at a time, best value first | It used to scatter money over unfinished machines |
| Output upgrades raise both pay and the force needed, and can be turned back down | This keeps layouts changing within a run without trapping anyone |
| Friction is a share of the driving force | It matters equally for small and large machines, and can't stop one by itself |
| Small ratio errors caused by quirks grind instead of locking | Wear must never stop a machine |
| Outputs rest while a weight rises, then run hard as it falls | It gives weights a clear job: short bursts strong enough for heavy outputs |
| The stacked gear slows belts that run from its hub | A small gear on top of a large one could not be reached on a flat grid |
| Hammer, weight, flywheel, stacked gear and bench sizes are permanent Workshop purchases | They add options to every branch, so they shouldn't cost a branch |
| The first Melt needs 14,000 earned | Simulated casual players reach it at a median of about 20 minutes |
