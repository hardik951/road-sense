# 02 — SYSTEM ARCHITECTURE: RoadSense

**Status:** DRAFT. Not an architecture contract until you approve it. After approval it is locked (see Section 18).
**Basis:** repository `hardik951/road-sense`, `main`, commit `da8a69f`.
**Labels:** EXISTING (read in the code) · PROPOSED (design only) · ASSUMPTION (our choice, not a real-world fact) · NOT YET VERIFIED.
**Companions:** `03_PROJECT_DEFINITION.md` (what and why), `01_PHASE_WISE_ROADMAP.md` (when).

---

## 1. System overview

Two parts share one repository.

| Part | State | Summary |
|---|---|---|
| **Image analyzer** | EXISTING | Upload one photo, DETR detects objects, `traffic.py` computes a weighted score, a level and pedestrian alerts. |
| **Traffic simulation** | PROPOSED | Simulated intersection, vehicles and signals, two controllers (fixed-time and RoadSense-assisted), metrics, comparison and a replay viewer. |

The simulation **reuses `traffic.py`** and does **not** depend on DETR or PyTorch.

## 2. High-level architecture

```mermaid
flowchart LR
    subgraph Browser["Frontend (React + Vite) — EXISTING + new sim view"]
        UP["Upload view (EXISTING)"]
        SV["Simulation view (PROPOSED)"]
    end
    subgraph API["Backend (FastAPI) — EXISTING + new router"]
        H["GET /health (EXISTING)"]
        D["POST /detect (EXISTING)"]
        S["/sim/* endpoints (PROPOSED)"]
    end
    subgraph Core["Python modules"]
        DET["detector.py (EXISTING, DETR)"]
        TR["traffic.py (EXISTING)"]
        SIM["sim/ package (PROPOSED)"]
    end
    UP --> D --> DET --> TR
    SV --> S --> SIM
    SIM -->|"reuses analyze()"| TR
```

## 3. Frontend architecture

**EXISTING:** React 19, Vite 8, Oxlint, plain CSS. One file `src/App.jsx` with these components: `useServerStatus`, `Nav`, `RoadStrip`, `Hero`, `TrafficSignal`, `AnnotatedImage`, `LevelScale`, `ResultView`, `Workspace`, `App`. No router, no state library, no tests, no charting library. API base URL comes from `VITE_API_URL`, default `http://127.0.0.1:8000`.

**PROPOSED (smallest change that fits):**
- Keep `App.jsx` and its styling. Add one view switch (state variable, no router) between "Analyze a photo" (existing) and "Simulation".
- New folder `frontend/src/sim/`:
  - `SimView.jsx` — scenario/controller/seed form and results.
  - `SimCanvas.jsx` — draws the replay on an HTML `<canvas>`.
  - `ComparePanel.jsx` — table of indicators for both controllers.
  - `simApi.js` — calls to the `/sim/*` endpoints.
  - `sim.css` — styles, in the existing light, road-themed palette.
- No new npm dependencies.

## 4. Backend architecture

**EXISTING:** `main.py` (app, CORS, `/health`, `/detect`), `detector.py` (loads DETR once; `detect(image)`), `traffic.py` (`analyze(detections)` and helpers), two command-line test scripts.

**PROPOSED:**
- New package `backend/sim/` (Section 5).
- New `sim/api.py` containing a FastAPI `APIRouter`.
- **One small edit to `main.py`**, which needs your approval (Open Question Q10): include the router, and make the model load on first use so simulation endpoints work without loading PyTorch. `detector.py` and `traffic.py` stay unchanged in behaviour.

## 5. Simulation engine architecture (PROPOSED)

```mermaid
flowchart TB
    SC["scenarios.py<br/>scenario definitions"] --> EN
    NW["network.py<br/>roads, lanes, intersection"] --> EN
    GEN["generator.py<br/>seeded arrivals + vehicle mix"] --> EN
    EN["engine.py<br/>time loop (fixed time step)"]
    EN --> VEH["vehicle.py<br/>vehicle state + car-following"]
    EN --> CTRL["controllers.py<br/>FixedTimeController / RoadSenseController"]
    CTRL --> SIG["signals.py<br/>phase state machine"]
    CTRL --> ADP["roadsense_adapter.py<br/>vehicles -> detections -> traffic.analyze()"]
    EN --> MET["metrics.py"]
    EN --> REP["replay.py<br/>sampled frames"]
```

**Time model:** fixed time step `dt` (**ASSUMPTION:** 0.5 s default, configurable; stability to be verified in Phase 1). Time is simulated, not wall-clock.
**Determinism:** one `random.Random(seed)` per run, created in `engine.py` and passed to the generator. No global randomness.
**Update order per step:** (1) controller may change the signal; (2) generate new vehicles; (3) update each vehicle from front to back on each lane; (4) move vehicles across links and the intersection; (5) remove vehicles that exit; (6) record metrics; (7) optionally record a replay frame.

### Module responsibilities

| Module | Responsibility | Does not do |
|---|---|---|
| `config.py` | All assumptions in one place (speeds, lengths, `dt`, rates, limits), each commented as an assumption. | Logic. |
| `network.py` | Build and validate the road graph. | Move vehicles. |
| `vehicle.py` | Vehicle data and the acceleration rule. | Decide signals. |
| `generator.py` | Create vehicles at entry points using the seeded generator. | Move vehicles. |
| `signals.py` | The signal state machine (green, yellow, all-red, timings, minimum/maximum green). | Choose durations. |
| `controllers.py` | Choose durations/phases. Two classes with the same interface. | Detect vehicles. |
| `roadsense_adapter.py` | Turn the vehicles near a stop line into detection dictionaries and call the existing `analyze()`. | Change `traffic.py`. |
| `metrics.py` | Compute indicators. | Anything else. |
| `scenarios.py` | Named scenarios (low, moderate, heavy, peak). | Run them. |
| `replay.py` | Down-sample states into frames. | Compute metrics. |
| `api.py` | HTTP layer, validation. | Simulation logic. |

## 6. Road network representation (PROPOSED)

A directed graph.
- **Node:** entry, exit or intersection.
- **Link:** a directed road segment with `length_m`, `lanes`, `speed_limit`.
- **Intersection:** four approaches (N, E, S, W), each with an incoming link, an outgoing link and a stop line.
- **Movements:** straight, left, right, each connecting an incoming approach to an outgoing link.
- **Capacity:** not set as a number. It comes out of the model (lane count, signal timing). Entry links hold a bounded waiting buffer so an overloaded entry cannot grow without limit; vehicles that cannot enter are counted as "blocked entries" (a recorded indicator).

**First version (ASSUMPTION):** one lane per approach and direction, left-hand traffic, **one approach gets green at a time (four-phase)** so no turning movements conflict. This is simple but lowers efficiency; it is a deliberate simplification and is documented as such.

## 7. Vehicle simulation and movement logic (PROPOSED)

- **Car-following:** the Intelligent Driver Model (IDM), a published, standard model (Treiber, Hennecke and Helbing, 2000). Each vehicle's acceleration depends on its speed, the gap to the vehicle ahead and the speed difference. A red or yellow signal is treated as a stopped virtual vehicle at the stop line. The exception is the "yellow dilemma": if a vehicle cannot stop comfortably once the light turns yellow, it continues through, and this is counted as a recorded event.
- **Vehicle categories** map to the classes RoadSense already knows. All numbers are **ASSUMPTIONS**, not measured:

| Class | Length (m) | Max speed | Weight in existing score |
|---|---|---|---|
| bicycle | 1.8 | low | 0.5 |
| motorcycle | 2.0 | normal | 0.5 |
| car | 4.5 | normal | 1.0 |
| bus | 12 | slightly lower | 3.0 |
| truck | 8 | slightly lower | 3.0 |

- **Spacing:** minimum bumper gap and desired time headway from IDM parameters in `config.py`.
- **Queues:** emerge from the rules (vehicles stop behind each other). No queue is "drawn".
- **Turning:** movement drawn at creation (**ASSUMPTION:** 70% straight, 15% left, 15% right, per scenario). Turning vehicles slow to a lower speed through the intersection.
- **Interaction at the intersection:** with the four-phase plan only one approach moves at a time; vehicles from that approach may enter if the exit link has room, otherwise they wait at the stop line (no gridlock in the first version).
- **Not modelled:** lane changing, overtaking, lane-less motion, pedestrians, accidents.

## 8. Traffic signal management architecture (PROPOSED)

**State machine per intersection:** `GREEN(approach k)` → `YELLOW` → `ALL_RED` → next approach.

```mermaid
stateDiagram-v2
    [*] --> Green_N
    Green_N --> Yellow_N: green time elapsed
    Yellow_N --> AllRed_N: yellow elapsed
    AllRed_N --> Green_E: clearance elapsed
    Green_E --> Yellow_E
    Yellow_E --> AllRed_E
    AllRed_E --> Green_S
    Green_S --> Yellow_S
    Yellow_S --> AllRed_S
    AllRed_S --> Green_W
    Green_W --> Yellow_W
    Yellow_W --> AllRed_W
    AllRed_W --> Green_N
```

**Controller interface (same for both):** `green_time(approach, state) -> seconds`, called when an approach's green is about to start. The state machine enforces yellow, all-red and the minimum/maximum green; the controller cannot break them.

| Controller | Rule | Status |
|---|---|---|
| `FixedTimeController` | Same green for each approach every cycle. Values are an ASSUMPTION in `config.py`. | PROPOSED, baseline |
| `RoadSenseController` | Reads RoadSense's weighted score for every approach. Green for approach *i* = clamp(`g_min`, `g_max`, available green × score_i ÷ sum of scores). Uses the last reading before the green starts. | PROPOSED. Whether it beats the baseline is **NOT YET VERIFIED**; it may not. |

## 9. RoadSense integration architecture

### What exists and what is missing

| RoadSense element | Status |
|---|---|
| Input: one image | EXISTING |
| Output: vehicles, people, counts, weighted score, level, pedestrian alerts, thresholds | EXISTING |
| Input from a simulation | **MISSING** |
| A control decision or any output that changes traffic | **MISSING.** Built new as `RoadSenseController`. |
| Time history, prediction or tracking | **MISSING.** Not planned. |

### Two possible integration routes

| Route | How | Tests the DETR model? | Status |
|---|---|---|---|
| **A: Logic feed (default)** | Each step, vehicles within a detection zone before each stop line (**ASSUMPTION:** 60 m) become dictionaries `{label, score: 1.0, box}`, in the same format `detector.detect()` returns. The unchanged `traffic.analyze()` gives score and level. | **No.** It tests the congestion logic and the controller only. | PROPOSED, in scope |
| **B: Rendered frames** | Draw each approach as an image and run real DETR. | Yes, but DETR is trained on ordinary photos, and flat top-down drawings may be poorly detected. **NOT YET VERIFIED.** At about 1 to 1.6 s per image on a laptop CPU, it could only run every few simulated seconds. | PROPOSED as an optional feasibility test only (Open Question Q6) |

Route A will be described honestly as "RoadSense logic on exact simulated counts", not as "RoadSense camera perception".

**Threshold issue:** the existing levels (8.0 and 20.0) were set for a whole photo. For a 60 m approach zone they will probably need re-tuning. The `RoadSenseController` formula uses the weighted score directly, so it does not depend on the levels; the levels are still shown in the UI.

## 10. Data flow

```mermaid
sequenceDiagram
    participant UI as Frontend
    participant API as /sim/run
    participant E as engine
    participant C as controller
    participant A as roadsense_adapter
    participant T as traffic.analyze
    UI->>API: scenario, controller, seed, duration
    API->>E: build network, generator(seed)
    loop every dt
        E->>C: need green time? (only when a green starts)
        C->>A: vehicles near each stop line
        A->>T: detection dictionaries
        T-->>A: score, level
        A-->>C: score per approach
        C-->>E: green seconds
        E->>E: move vehicles, update metrics
    end
    E-->>API: metrics (+ replay frames)
    API-->>UI: JSON
```

## 11. API communication

**EXISTING (unchanged):**

| Method | Path | Behaviour |
|---|---|---|
| GET | `/health` | `{"status":"ok"}` |
| POST | `/detect` | multipart `file`; returns detections and analysis; 413 if above 12 MB; 400 if not an image |

**PROPOSED (new, stateless: no sessions, no database):**

| Method | Path | Request | Response |
|---|---|---|---|
| GET | `/sim/scenarios` | none | list of scenario ids, names and settings |
| POST | `/sim/run` | `{scenario_id, controller: "fixed"\|"roadsense", seed, duration_s, record_replay, replay_hz}` | `{metrics, replay?}` |
| POST | `/sim/compare` (added in Phase 9) | `{scenario_id, seeds: [..], duration_s}` | per-seed and mean/standard-deviation metrics for both controllers |

Limits to protect the server (**ASSUMPTIONS**): `duration_s` ≤ 3600, replay only if `duration_s` ≤ 300, ≤ 20 seeds per comparison. Exact values are fixed in Phase 5.

## 12. Data models and schemas (PROPOSED)

```text
Scenario     { id, name, duration_s, arrival_rate_vph{N,E,S,W}, vehicle_mix{car,motorcycle,bicycle,bus,truck},
               turn_split{straight,left,right}, notes }
Network      { nodes[], links[{id, from, to, length_m, lanes, speed_limit}], intersection{approaches[4]} }
Vehicle      { id, cls, length_m, position_m, speed_mps, link_id, lane, route[], entered_at, wait_s, stops }
SignalPlan   { green_s{N,E,S,W}, yellow_s, all_red_s, min_green_s, max_green_s }
Reading      { approach, weighted_score, level, vehicle_counts }      # produced by roadsense_adapter
Metrics      { avg_wait_s, avg_delay_s, avg_queue_veh, max_queue_veh, throughput_vph,
               stops_per_vehicle, finished, blocked_entries }
ReplayFrame  { t, vehicles[{id, cls, x, y, heading}], signal{N,E,S,W}}   # sampled at replay_hz
```

Implemented with `dataclasses` (standard library) and validated at the API with Pydantic models (already installed with FastAPI).

## 13. Component responsibilities

Covered in Sections 3 to 5 and 9. Rule: **one module, one job; `traffic.py` and `detector.py` are not edited; the simulation never imports `detector.py`.**

## 14. Error-handling strategy

- Follow the existing pattern in `main.py`: `HTTPException` with a clear message (`400` bad request, `413` too large) plus FastAPI's automatic `422` for invalid fields.
- Validate scenarios at load: arrival rates ≥ 0, mix sums to 1 (±0.001), turn split sums to 1, durations inside limits. Reject with a message naming the field.
- The engine raises a specific error for impossible states (for example a vehicle overlapping another vehicle). It does not hide them. In tests this is a failure; in the API it returns `500` with a short message.
- Frontend: reuse the existing error-card pattern ("Cannot reach the server", timeouts) for the new calls.

## 15. Testing architecture

| Level | Tool | What |
|---|---|---|
| Unit | Python `unittest` (standard library; no new dependency) in `backend/tests/` | IDM behaviour (accelerates, stops behind an obstacle, never overlaps), generator determinism, signal state machine timings, adapter output format, metrics definitions. |
| Property checks | `unittest` | Same seed gives the same metrics; no two vehicles overlap; conservation: generated = finished + still inside + blocked. |
| Integration | `unittest` with FastAPI `TestClient` | `/sim/run` and `/sim/compare` return valid JSON; `/detect` and `/health` unchanged. |
| Existing regression | the two scripts | `test_traffic.py` still runs and prints the same kind of output. |
| Frontend | `npm run lint` and `npm run build`, plus a written manual checklist | No automated frontend tests exist; adding a framework is a new dependency and is not proposed. |

Test results are only reported after they have actually been run.

## 16. Project folder structure

```text
road-sense/
├── 01_PHASE_WISE_ROADMAP.md          (new)
├── 02_SYSTEM_ARCHITECTURE.md         (new)
├── 03_PROJECT_DEFINITION.md          (new)
├── backend/
│   ├── main.py                       (EXISTING; one small edit, needs approval)
│   ├── detector.py                   (EXISTING, unchanged)
│   ├── traffic.py                    (EXISTING, unchanged)
│   ├── requirements.txt              (EXISTING, unchanged)
│   ├── test_detect.py, test_traffic.py (EXISTING)
│   ├── sim/                          (new)
│   │   ├── __init__.py  config.py  network.py  vehicle.py  generator.py
│   │   ├── engine.py  signals.py  controllers.py  roadsense_adapter.py
│   │   ├── metrics.py  scenarios.py  replay.py  api.py  cli.py
│   └── tests/                        (new)
└── frontend/
    └── src/
        ├── App.jsx                   (EXISTING; small edit for the view switch)
        └── sim/                      (new: SimView, SimCanvas, ComparePanel, simApi, sim.css)
```

## 17. Technology stack and dependency decisions

| Decision | Choice | Alternatives considered | Why |
|---|---|---|---|
| D-01 Simulation engine | Own small Python engine | SUMO (full traffic simulator, large external install, different data formats), a JavaScript engine in the browser | No new dependency; reuses `traffic.py`; fits a student-scale project; full control for determinism. Cost: we must write and test the model ourselves. |
| D-02 Where it runs | Python backend (Open Question Q1) | Browser | Reproducible experiments and reuse of existing code. |
| D-03 Backend/Frontend frameworks | Keep FastAPI and React/Vite | none | Existing, working. |
| D-04 Car-following | IDM | simple "gap" rules | Published and stable. Parameters are assumptions. |
| D-05 Visualisation | HTML canvas replay | WebSocket live stream, a charting or game library | No dependency; stateless API (Open Question Q2). |
| D-06 Persistence | None (stateless; results returned as JSON, optionally saved by the CLI to files) | database | The existing project has none and nothing here needs one. |
| D-07 Tests | `unittest` | `pytest` | No new dependency (Open Question Q5). |
| D-08 Integration route | A (logic feed) by default | B (rendered frames) | B unproven; see Section 9. |

**Decisions approved so far:** none. This table becomes the approved-decisions record after you review it.

## 18. Architecture lock (once approved)

After your approval, the following will not change without the stop-and-ask procedure from your instruction: frontend and backend frameworks; the simulation engine choice; the absence of a database; the existing API (`/health`, `/detect`); existing module behaviour (`detector.py`, `traffic.py`); the folder structure above; the dependency list.

If a change becomes necessary: stop the affected work, name the conflict, explain why, describe the impact, recommend a change, and wait for your explicit approval. Approved changes will be written here as numbered entries (D-09, D-10, …).

## 19. Known risks (honest list)

| Risk | Effect |
|---|---|
| IDM parameters not calibrated | Absolute numbers (seconds, vehicles per hour) mean nothing for a real road; only relative comparison under the same assumptions is meaningful. |
| Four-phase signals are inefficient | Both controllers share this limit, but conclusions may differ with a two-phase plan. |
| Threshold re-tuning is subjective | Needs a documented method (Phase 6). |
| Result may show no benefit | Reported as it is. |
| Python speed | A long run with many vehicles could be slow. To be measured in Phase 1; mitigation is a larger `dt` or shorter duration, not a new language. |
| Existing code not modified except `main.py` | If Q10 is refused, the router can be mounted from a separate entry file at the cost of a second server command. |
