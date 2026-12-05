# Which Way to Go! (K2G Online) - HTML5 Board Game

An interactive HTML5 web adaptation of the strategic transit board game **Which Way to Go!** designed by **Upal Mahbub** (2022). Set in a procedural transit network of Dhaka, Bangladesh, players race from **START** to **STOP** using multiple modes of transportation—balancing speed, currency, dynamic traffic rolls, and tactical Ability Cards.

- **Play Online**: [https://umahbub.github.io/WhichWay2Go/](https://umahbub.github.io/WhichWay2Go/)
- **Players**: 2 to 8 Players (Local Pass-and-Play, Smart AI Bots, and Zero-Backend Online Multiplayer Rooms)

---

## 🎮 How to Play

### Launching Locally
- **Option A (Windows 1-Click)**: Double-click `start_game.bat` to launch a local server and open `http://localhost:8000`.
- **Option B (Direct Browser)**: Open `index.html` directly in any modern desktop or mobile browser (Chrome, Edge, Firefox, Safari).
- **Option C (Custom Server)**: Run `python -m http.server 8000` in the project directory and visit `http://localhost:8000`.

### Map Difficulty Options
Before starting a Local or Online game, the host can choose a procedural map size:
- **🟢 Easy**: 3–5 depth levels, 2–4 nodes per level
- **🟡 Medium**: 4–7 depth levels, 4–6 nodes per level
- **🔴 Hard**: 7–10 depth levels, 6–12 nodes per level

---

## 🚦 Core Game Mechanics

### 1. Setup & Opening Draft
- **Starting Currency**: **12 Units** (4 coins × 3 units each).
- **Starting Position**: All player tokens start at **START** (with Walk, Bike, and Bus access).
- **Opening Ability Card Draft**: Before Round 1 starts, each player draws **2 random Ability Cards** and secretly keeps **1** in hand (the other is discarded).
- **Round 1 Traffic**: All roads begin at **Medium Traffic**.
- **Turn Timer**: Human players have a **5-minute countdown timer** on their move or card selection (if time expires, a random valid action is taken so the game keeps moving). While any player is choosing a card, all other turns pause.

### 2. Turn Flow & Movement Rules
- Each round starts with the **Priority Token** holder (⭐) and rotates clockwise. Priority rotates to the next player at the start of every new round.
- **Play Cards Before Moving**:
  - Any **Mandatory (`Play Right Away`)** card in your hand **must** be played before you can travel.
  - You may play at most **1 Optional (`Play Once Any Time`)** Ability Card per turn before taking your travel move.
- **Valid Movement**: Move forward to the next depth level (`level + 1`) or laterally along the same depth level (`level`). Backward movement toward `START` and immediate back-and-forth reversal are not allowed.

### 3. Transportation Modes, Costs & Points

| Mode | Cost | Heavy (`🔴`) | Medium (`🟡`) | Light (`🟢`) | Boarding & Special Rules |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **🏃 Walk / Run** | **0** | 3 pts | 3 pts | 3 pts | Always available on any road. |
| **🏍️ Bike** | **2** | 8 pts | 8 pts | 10 pts | Best value in Heavy traffic! Board at a Bike Station (`🏍️`, including `START`) or via *Call a Uber*; stays with you on consecutive road turns. |
| **🚌 Public Bus** | **3** | 6 pts | 10 pts | 13 pts | Great mid-cost efficiency; requires a Bus Station (`🚌`) at your departure node. |
| **🚗 Car / Taxi** | **6** | 6 pts | 12 pts | 19 pts | Fastest on Light roads (`19 pts`), slow in Heavy gridlock (`6 pts`). Board at a Car Station (`🚗`) or via *Call a Uber*; stays with you on consecutive road turns. |
| **🚂 Express Train** | **6** | 16 pts | 16 pts | 16 pts | Travels on curved Rail Tracks from Train Stations (`🚂`), including into `STOP`. Completely immune to traffic & roadblocks! |

### 4. Dynamic Traffic System
From **Round 2 onward**, a 6-sided dice roll at the start of each round sets which road color (**Red**, **Green**, **Blue**) is **Heavy**, **Medium**, or **Light** using the 6-row Traffic Status Card:
- **Roll 1**: Blue = Heavy, Red = Med, Green = Light
- **Roll 2**: Blue = Heavy, Green = Med, Red = Light
- **Roll 3**: Green = Heavy, Red = Med, Blue = Light
- **Roll 4**: Green = Heavy, Blue = Med, Red = Light
- **Roll 5**: Red = Heavy, Green = Med, Blue = Light
- **Roll 6**: Red = Heavy, Blue = Med, Green = Light

### 5. Special Nodes & Milestones
- **🎴 Ability Card Nodes (`A`)**: Landing on an `'A'` node for the first time lets you draw **2 cards**, **keep 1** secretly in your hand, and discard the other. Each `'A'` node can be claimed once per player.
- **✚ Hospital Stations**: Visiting a Hospital station for the first time grants **+3 Currency** transit relief.
- **🌟 Score Milestones**: Crossing **35, 70, and 105 points** awards **+6 Currency** (2 coins) each time.

### 6. Ending Condition & Final Scoring
- **Equal-Turn Final Round**: When a player reaches **STOP**, the current round finishes so every player receives an equal number of turns.
- **Finisher Bonus**: **Every player who reaches STOP in that final round** earns the exact same **+12 pts** Finish Bonus.
- **Leftover Currency Bonus**: Every `1` remaining Currency unit = **+1 point**.
- **Distance Penalty**: Only players who are still away from **STOP** when that final round ends lose **-5 points per shortest node distance** to `STOP`.
- **Winner**: The player with the highest total score wins!

---

## 🎴 Complete Ability Cards Guide (30-Card Deck)

The Ability Card deck contains **30 cards total** across **10 unique card types**:
- **By Timing**: **22 Optional (`Play Once Any Time`)** cards (`73.3%`) and **8 Mandatory (`Play Right Away`)** cards (`26.7%`).
- **By Category**: **18 Advantage** cards (`60.0%`) and **12 Attack** cards (`40.0%`).
- **Reshuffling**: Whenever fewer than 2 cards remain in the draw deck, the discard pile is automatically reshuffled back into the deck.
- **Turn Limit**: You may play up to **1 Optional card per turn** before moving. Mandatory (`Play Right Away`) cards must be played before you can move and do **not** consume your optional card slot.

### Deck Distribution & Action Reference

| Card Name | Copies (`% of Deck`) | Category | Timing | Exact Effect | Action to Take on Your Turn |
| :--- | :---: | :---: | :--- | :--- | :--- |
| **Fuel & Transit Voucher** | **4** (`13.3%`) | Advantage | Optional *(Play Once Any Time)* | Gain **+6 Currency** (2 coins) and **+1 bonus pt** immediately. | Click **⚡ Play Card** ➔ click **Confirm & Activate**. Spend the extra cash right away on a Bus, Car, or Train move. |
| **Nitro Speed Boost** | **3** (`10.0%`) | Advantage | Optional *(Play Once Any Time)* | Gain **+8 turbo bonus pts** on your next travel move this turn. | Click **⚡ Play Card** ➔ click **Confirm & Activate** before moving. Choose any valid destination node and vehicle; `+8 pts` is automatically added to that move's score (great for crossing a `35/70/105` milestone early!). |
| **Green Wave Pass** | **3** (`10.0%`) | Advantage | Optional *(Play Once Any Time)* | Gain **+4 bonus pts**, treat your road as **Light Traffic** on your next move, and **bypass any Roadblock**. | Click **⚡ Play Card** ➔ click **Confirm & Activate** before moving. Best used when your forward roads are Heavy/Medium (or blocked) and you are riding a Car (`19 pts`) or Bus (`13 pts`). |
| **VIP Free Transit Pass** | **3** (`10.0%`) | Advantage | Optional *(Play Once Any Time)* | Your next vehicle ride costs **0 Currency** (even Car or Train!), **bypasses Roadblocks**, and grants **+1 bonus pt**. | Click **⚡ Play Card** ➔ click **Confirm & Activate** before moving. Save for a `6`-Currency Car or Express Train ride (or when low on cash) to maximize value. |
| **Call a Uber** | **3** (`10.0%`) | Advantage | Optional *(Play Once Any Time)* | Permanently unlock **Car (`🚗`)** or **Bike (`🏍️`)** boarding from **any node** for the rest of the game, plus gain **+4 Currency** promo credit & **+2 pts**. | Click **⚡ Play Card** ➔ choose **🚗 Call a Car Uber** or **🏍️ Call a Bike Uber** in the popup modal. Once active, you no longer need a Car/Bike station to board that vehicle. |
| **Set Roadblock** | **3** (`10.0%`) | Attack | Optional *(Play Once Any Time)* | **Block one road color** (`Red`, `Green`, or `Blue`) for all opponents for the rest of the round (you pass freely), plus earn **+5 pts & +2 Currency**. | Click **⚡ Play Card** ➔ select **🔴 Red**, **🟢 Green**, or **🔵 Blue** in the modal. Tip: Block the current **Light Traffic** color right before opponents who haven't moved yet in the round! |
| **Road Tax Extortion** | **3** (`10.0%`) | Attack | Optional *(Play Once Any Time)* | Target one active opponent to take **3 Currency** from them (or steal up to **4 pts** if they have fewer than 3 Currency), plus gain **+3 bonus pts**. | Click **⚡ Play Card** ➔ click the opponent you want to target in the modal (shows each rival's current Money & Score). |
| **Traffic Police Inspection** | **3** (`10.0%`) | Attack | **Mandatory** *(Play Right Away)* | The leading active opponent is fined **-5 pts**, and you earn **+6 informant pts**. | Marked with **⚡ Play Now (Required)**. Click it ➔ click **Confirm & Activate** before you can select a destination node. Target is chosen automatically (highest-scoring opponent). |
| **Citywide Congestion Tax** | **3** (`10.0%`) | Attack | **Mandatory** *(Play Right Away)* | Every active opponent pays **2 Currency** (or loses **-3 pts** if they have under 2 Currency), and you collect **+4 Currency**. | Marked with **⚡ Play Now (Required)**. Click it ➔ click **Confirm & Activate** before moving. Applies automatically to all active opponents. |
| **Municipal Transit Grant** | **2** (`6.7%`) | Advantage | **Mandatory** *(Play Right Away)* | Immediately receive **+5 Currency** and **+1 bonus pt** from the municipal fund. | Marked with **⚡ Play Now (Required)**. Click it ➔ click **Confirm & Activate** before moving. Funds are credited immediately for use on your current turn. |

### Quick Strategy Tips on Card Distribution
- **Drafting Odds**: Because you always draw **2 cards and keep 1**, if you are hunting for a specific 3-copy card (`10%` single-card chance), you have roughly a **19% chance** of seeing it on a fresh 30-card draw.
- **No-Stacking Rule**: Since you can only play **1 optional card per turn**, plan ahead—for example, play **Call a Uber** on an early turn to unlock Car access + cash, then save **Green Wave Pass** or **Nitro Speed Boost** for a later turn.
- **Mandatory Cards Are Free Tempo**: Mandatory (`Play Right Away`) cards resolve *in addition to* your 1 optional card for the turn, letting you trigger e.g. **Municipal Transit Grant** and an optional **VIP Free Transit Pass** or **Nitro Speed Boost** on the same turn.
- **Roadblock & Train Interaction**: **Set Roadblock** blocks road vehicles (Walk, Bike, Bus, Car) on the chosen road color for opponents, but **Express Trains** on rail tracks and players using **Green Wave Pass** or **VIP Free Transit Pass** bypass roadblocks.

---

## 📂 Project Architecture
```
K2G_game_online/
├── board_game_assets/
│   ├── K2G-WhichWayToGo-Borad-v2.jpg     # Authentic board illustration (1728x1728)
│   ├── power_cards_accessories.pdf       # Original card & component artwork
│   └── Which Way 2 Go - Generic Rule Book.docx # Original rulebook
├── css/
│   └── style.css                         # Modern dark glassmorphic UI styling
├── js/
│   ├── multiplayer.js                    # Zero-backend MQTT WebSocket & BroadcastChannel rooms
│   ├── game_data.js                      # Reference graph data, speed charts & card templates
│   ├── audio.js                          # Web Audio synthesizer for SFX
│   ├── game_engine.js                    # Modular state machine reference
│   ├── ai_player.js                      # Heuristic AI opponent bot reference
│   ├── board_renderer.js                 # Pan/Zoom Canvas overlay renderer reference
│   ├── app.js                            # UI event bindings & modals reference
│   └── game.js                           # Consolidated production browser bundle
├── index.html                            # Main HTML5 game entrance
├── start_game.bat                        # Windows 1-click launcher
├── README.md                             # Player guide, rules & complete card reference
├── GEMINI.md                             # Project & agent guidelines
└── AGENTS.md                             # Agent guide pointer
```
