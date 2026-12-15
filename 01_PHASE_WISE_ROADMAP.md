# 01 — PHASE-WISE ROADMAP: RoadSense Traffic Simulation

**Status:** DRAFT for review. No phase after Phase 0 starts until you approve all three documents.
**Basis:** repository `hardik951/road-sense`, `main`, commit `da8a69f`.
**Labels:** EXISTING · PROPOSED · ASSUMPTION · NOT YET VERIFIED (see `03_PROJECT_DEFINITION.md`).
**Companions:** `02_SYSTEM_ARCHITECTURE.md` (how), `03_PROJECT_DEFINITION.md` (what and why).

## Execution rules (from your brief)

1. Work phase by phase. No jumping ahead.
2. Do not start the next phase while the current phase has an unresolved critical issue.
3. A phase is "completed" only when **every acceptance criterion has been run and passed**. The results are recorded in the phase report; nothing is reported as passing without having been run.
4. Each phase ends with a short report and waits for your review before the next starts.
5. Existing functionality (`/health`, `/detect`, the upload page, `test_detect.py`, `test_traffic.py`) must still work at the end of every phase.
6. No new dependency, framework or architectural change without your approval.

## Overview

| # | Phase | Main outcome |
|---|---|---|
| 0 | Repository analysis and project preparation | The three documents (this step). Baseline recorded. |
| 1 | Simulation engine foundation | Seeded time loop, vehicle model on a single road, metrics, tests. |
| 2 | Road network and intersection modelling | One four-way intersection with turning movements. |
| 3 | Vehicle generation and categories | Seeded arrivals, vehicle mix, queue discharge. |
| 4 | Traffic signal simulation (fixed-time baseline) | Signals, waiting time and queue indicators. |
| 5 | Simulation API and replay viewer | `/sim/*` endpoints and a canvas replay in the frontend. |
| 6 | Traffic density and congestion modelling | Scenarios (low, moderate, heavy, peak) and approach-level density readings. |
| 7 | RoadSense integration | Adapter feeding the existing `analyze()`; optional DETR feasibility test. |
| 8 | Intelligent traffic management | RoadSense-assisted controller. |
| 9 | Simulation comparison and analytics | Multi-seed comparison, results view. |
| 10 | Testing, optimisation and final refinement | Full test run, performance check, README and report. |

**Dependency chain:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10. (Phase 5 can start after 4 because it shows the fixed-time baseline; it does not depend on 6 to 8.)

---

## Phase 0 — Repository analysis and project preparation

**Objective:** Understand what really exists and agree the plan before any code.
**Features:** none.
**Technical tasks:**
- Read all source files of the repository (done for commit `da8a69f`).
- Write the three documents (this deliverable).
- After your approval: tag the baseline commit (`git tag baseline-before-simulation`), as a safe return point. *(needs your go-ahead; touches git only, no source files)*
- Optional, depending on Open Question Q9: run the detector evaluation (30 to 50 hand-counted photos) so perception claims are supported or dropped.
**Files:** `01_`, `02_`, `03_` documents in the repository root.
**Dependencies:** none.
**Expected output:** three documents; list of open questions.
**Testing requirements:** documents checked against each other and against the code (done; see the consistency check in the final report).
**Acceptance criteria:**
- [ ] Each statement about existing code is traceable to a file that was read.
- [ ] Every unverified item is marked NOT YET VERIFIED.
- [ ] No contradictions between the three documents.
- [ ] You have approved the documents and answered the open questions that block Phase 1 (Q1, Q3, Q5). Q10 is needed only before Phase 5.
**Definition of completion:** your written approval.

---

## Phase 1 — Simulation engine foundation

**Objective:** A deterministic simulation loop with one vehicle type moving on one straight road.
**Features:** fixed time step loop; seeded random generator; vehicle car-following (IDM); simple metrics; command-line run.
**Technical tasks:**
- Create `backend/sim/` with `config.py`, `vehicle.py`, `engine.py`, `metrics.py`, `cli.py`.
- A single link with a leader vehicle that stops and a follower that must stop behind it.
- Measure speed of a long run and the stability for `dt` = 0.5 s versus a smaller step.
- Add `backend/tests/`.
**Files created:** `backend/sim/*`, `backend/tests/test_vehicle.py`, `test_engine.py`. **Files modified:** none (the `main.py` edit waits for Phase 5).
**Dependencies:** Phase 0 approved.
**Expected output:** `python -m sim.cli --seed 1 --duration 600` prints metrics.
**Testing requirements:**
- Follower never overlaps the leader (checked over every step).
- Same seed gives identical output twice; different seeds can differ.
- Vehicle stops at a fixed obstacle, accelerates to the limit on an empty road.
- Existing `test_traffic.py` still works.
**Acceptance criteria:**
- [ ] All tests pass (actual output attached to the report).
- [ ] Wall-clock time of a one-hour simulated run is measured and reported (this fixes NFR-03).
- [ ] No new dependency installed. `git status` shows no change to existing files.
**Definition of completion:** acceptance criteria met and reviewed by you.

---

## Phase 2 — Road network and intersection modelling

**Objective:** A road network with one four-way intersection and turning movements.
**Features:** nodes and links; four approaches with stop lines; straight, left and right movements; entry and exit points; link lengths and speed limits.
**Technical tasks:**
- `network.py`: graph builder, validation, routes between entry and exit.
- Vehicles move across links and through the intersection area (no signals yet; the intersection is blocked or open for test purposes).
- Exit-link space check, so vehicles never move onto a full link.
**Files:** `backend/sim/network.py`; changes to `vehicle.py` and `engine.py`; `tests/test_network.py`.
**Dependencies:** Phase 1.
**Expected output:** a vehicle entering from each approach reaches the correct exit for each movement.
**Testing requirements:** route correctness for all 12 movements; graph validation rejects broken networks; no overlaps; conservation (entered = exited + inside).
**Acceptance criteria:**
- [ ] All 12 movements tested and passing.
- [ ] Invalid network definitions produce a clear error.
- [ ] Phase 1 tests still pass.
**Definition of completion:** acceptance criteria met and reviewed.

---

## Phase 3 — Vehicle generation and categories

**Objective:** Realistic arrivals and a mix of vehicle classes.
**Features:** seeded random arrivals per entry point (rate in vehicles per hour); vehicle mix (car, motorcycle, bicycle, bus, truck); class-specific length and speed; turn split.
**Technical tasks:** `generator.py`; extend `config.py` with class parameters (all marked ASSUMPTION); blocked-entry counting.
**Files:** `backend/sim/generator.py`, `config.py`; `tests/test_generator.py`.
**Dependencies:** Phase 2.
**Expected output:** generated vehicle counts per class close to the configured mix over a long run.
**Testing requirements:** determinism; long-run mean rate within a stated tolerance of the configured rate; mix proportions within tolerance; entry blocked when no space.
**Acceptance criteria:**
- [ ] Measured rate and mix reported next to the configured values, with the tolerance used.
- [ ] No vehicle is created overlapping another.
- [ ] Earlier tests pass.
**Definition of completion:** acceptance criteria met and reviewed.

---

## Phase 4 — Traffic signal simulation (fixed-time baseline)

**Objective:** Signals control the intersection and the baseline indicators work.
**Features:** signal state machine (green, yellow, all-red); fixed-time controller; vehicles obey signals; waiting time, delay, queue, throughput and stops metrics.
**Technical tasks:** `signals.py`, `controllers.py` (fixed-time only), update `metrics.py`; define yellow-dilemma behaviour (vehicle continues if it cannot stop comfortably).
**Files:** `backend/sim/signals.py`, `controllers.py`, `metrics.py`; `tests/test_signals.py`, `test_metrics.py`.
**Dependencies:** Phase 3.
**Expected output:** a one-hour run of the fixed-time baseline with a printed indicator table.
**Testing requirements:** signal timing exactness; no vehicle enters on red except the yellow-dilemma case, which is counted; no two conflicting approaches are green together; metric definitions checked by hand on a tiny example.
**Acceptance criteria:**
- [ ] Hand-computed metrics on a 3-vehicle example equal the program output.
- [ ] Red-light violations equal zero outside the documented yellow case.
- [ ] Indicator definitions in `03_PROJECT_DEFINITION.md` Section 18 still match the code (update the document if they must change; ask you first).
**Definition of completion:** acceptance criteria met and reviewed.

---

## Phase 5 — Simulation API and replay viewer

**Objective:** Run and watch the simulation from the web app.
**Features:** `GET /sim/scenarios`, `POST /sim/run`; replay frames; frontend "Simulation" view with canvas replay and indicator table.
**Technical tasks:**
- `sim/api.py` (router), `sim/replay.py`, `sim/scenarios.py` (initial scenario set).
- **One small edit to `backend/main.py`** (include the router; load the model lazily) *(needs approval, Q10)*.
- Frontend: view switch in `App.jsx`; new `frontend/src/sim/` files.
**Files modified:** `backend/main.py`, `frontend/src/App.jsx`. **Created:** `backend/sim/api.py`, `replay.py`, `scenarios.py`, `frontend/src/sim/*`.
**Dependencies:** Phase 4.
**Expected output:** choose a scenario in the browser, see vehicles moving and the signals change, see the indicators.
**Testing requirements:** API tests with the FastAPI test client (valid requests, invalid requests, limits); `/health` and `/detect` unchanged (response shape compared with the pre-change behaviour); frontend `npm run lint` and `npm run build`; manual checklist.
**Acceptance criteria:**
- [ ] API tests pass.
- [ ] The upload analysis still works end to end with a real photo.
- [ ] Replay matches the indicators of the same run (vehicle count in the replay equals the generated count).
- [ ] The model is not loaded when only `/sim/*` is used (checked by observing memory or log output).
**Definition of completion:** acceptance criteria met and reviewed.

---

## Phase 6 — Traffic density and congestion modelling

**Objective:** Scenarios and per-approach density readings.
**Features:** low, moderate, heavy and peak scenarios; density and queue readings per approach; a documented method for re-tuning the congestion thresholds for an approach zone.
**Technical tasks:** finalise `scenarios.py` (arrival rates are ASSUMPTIONS and written as such); density measure by approach zone; choose threshold method; *(no change to `traffic.py`: new thresholds live in `config.py` of the simulation)*.
**Files:** `backend/sim/scenarios.py`, `config.py`, `metrics.py`; tests.
**Dependencies:** Phase 4 (and 5 for viewing).
**Expected output:** a table showing each scenario's indicators under fixed-time control, with a clear ordering low < moderate < heavy < peak in queue and delay (if the ordering does not hold, investigate and report).
**Testing requirements:** monotonic check of indicators across scenarios; sensitivity check of the thresholds.
**Acceptance criteria:**
- [ ] Scenario table produced from real runs.
- [ ] Every scenario value is labelled ASSUMPTION in the code and in the documents.
- [ ] The re-tuning method and its result are recorded.
**Definition of completion:** acceptance criteria met and reviewed.

---

## Phase 7 — RoadSense integration

**Objective:** The simulation can be read through RoadSense's own congestion logic.
**Features:** `roadsense_adapter.py` converting vehicles in each approach zone into detection dictionaries and calling the unchanged `traffic.analyze()`; (optional, Q6) a feasibility test of DETR on rendered frames.
**Technical tasks:**
- Adapter and its tests (format identical to `detector.detect()` output).
- Document exactly what RoadSense receives, decides and outputs (architecture Section 9).
- Optional feasibility test: render a few frames, run real DETR, compare the count with the true count, report the result whatever it is.
**Files:** `backend/sim/roadsense_adapter.py`; tests; optional experiment script.
**Dependencies:** Phase 6.
**Expected output:** per-approach readings during a run.
**Testing requirements:** the adapter output passes through `analyze()` unchanged; a known set of vehicles gives the hand-computed score; `traffic.py` is byte-for-byte unchanged (`git diff` empty).
**Acceptance criteria:**
- [ ] Hand-computed score equals the adapter result on at least three example cases.
- [ ] `git diff` shows `traffic.py` and `detector.py` unchanged.
- [ ] If the DETR test is run: its accuracy numbers are reported as measured, with the number of frames used; if not run: recorded as NOT YET VERIFIED.
**Definition of completion:** acceptance criteria met and reviewed.

---

## Phase 8 — Intelligent traffic management

**Objective:** A RoadSense-assisted signal controller.
**Features:** `RoadSenseController` (green time proportional to approach readings with minimum and maximum limits); same interface as the baseline.
**Technical tasks:** implement and tune only on a set of seeds kept separate from the seeds used for the final comparison; protect against starvation and rapid oscillation.
**Files:** `backend/sim/controllers.py`; tests.
**Dependencies:** Phase 7.
**Expected output:** a run with the RoadSense controller.
**Testing requirements:** minimum and maximum green respected; no approach is skipped; safety rules identical to the baseline; deterministic.
**Acceptance criteria:**
- [ ] Tuning seeds and final-comparison seeds are different lists, written down.
- [ ] Controller never violates the signal safety rules (yellow, all-red, no conflicting greens).
- [ ] The outcome (better, equal or worse) is recorded without being presented as a success.
**Definition of completion:** acceptance criteria met and reviewed.

---

## Phase 9 — Simulation comparison and analytics

**Objective:** An honest side-by-side comparison.
**Features:** `POST /sim/compare`; comparison panel (table of indicators, mean and standard deviation, per scenario); export of results as a file.
**Technical tasks:** multi-seed runner; comparison logic; frontend `ComparePanel.jsx`.
**Files:** `backend/sim/api.py`, `metrics.py`; `frontend/src/sim/ComparePanel.jsx`.
**Dependencies:** Phase 8.
**Expected output:** a results table for each scenario with the seeds used.
**Testing requirements:** same seeds are used for both controllers; summary statistics checked on a small hand example.
**Acceptance criteria:**
- [ ] Number of seeds and the seed list are shown with every result.
- [ ] Differences are reported with their variation across seeds; no statement of improvement without support from the numbers.
**Definition of completion:** acceptance criteria met and reviewed.

---

## Phase 10 — Testing, optimisation and final refinement

**Objective:** Make the project reliable and presentable.
**Features:** full test run; performance check; documentation.
**Technical tasks:** run all tests; fix defects; profile a long run and fix the largest cost only if needed; write a root `README.md` (setup on Mac and Windows, how to run both parts); update the three documents so they match the final code; write the results report with limitations.
**Files:** `README.md`, the three documents, small code fixes.
**Dependencies:** Phase 9.
**Expected output:** a repository a new person can clone, run and understand.
**Testing requirements:** fresh clone on a clean folder follows the README without extra steps; full test suite; upload analyzer regression with a real photo.
**Acceptance criteria:**
- [ ] All tests pass (actual output attached).
- [ ] Fresh-clone setup succeeds from the README alone.
- [ ] Documents match the code: every PROPOSED item is either implemented, or marked "not implemented".
- [ ] Known limitations listed in the report.
**Definition of completion:** your final review.

---

## Risks to the schedule

| Risk | Handling |
|---|---|
| IDM parameters unstable at a given time step | Resolved in Phase 1 by measurement before anything depends on it. |
| RoadSense controller shows no gain | Report it. The platform and the comparison method are still the deliverable. |
| Scope grows (grid, lane-less traffic, DETR on frames) | Not in this roadmap. Needs a roadmap change that you approve. |
| Phase effort | No time estimates are given: **NOT YET VERIFIED** and depend on your availability. |
