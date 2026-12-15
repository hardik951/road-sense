# 03 — PROJECT DEFINITION: RoadSense

**Status:** DRAFT for review. Nothing in this document is approved until you say so.
**Basis:** the GitHub repository `hardik951/road-sense`, branch `main`, commit `da8a69f` (read from a fresh clone). Your local copy was not reachable during this analysis, so anything that exists only on your computer (for example the photos in `evaluation/images/`) is **NOT YET VERIFIED**.
**Companion documents:** `01_PHASE_WISE_ROADMAP.md` (when / in what order), `02_SYSTEM_ARCHITECTURE.md` (how).

**Labels used in all three documents**

| Label | Meaning |
|---|---|
| **EXISTING** | Found in the repository and read in the source code. |
| **PROPOSED** | A design suggestion. It does not exist yet. |
| **ASSUMPTION** | A simulation setting chosen by us. It is not a real-world fact. |
| **NOT YET VERIFIED** | Not tested or not confirmed. Do not rely on it. |

---

## 1. Project title

**RoadSense — Traffic Management Simulation Platform**
(extends the existing RoadSense traffic density analyzer)

## 2. Project overview

RoadSense today is a web app. You upload one road photo. A pretrained object-detection model (DETR) finds vehicles and people. A small rule-based module turns the detections into a weighted vehicle score, a congestion level (Light / Moderate / Congested) and pedestrian-proximity alerts. **EXISTING.**

This project adds a **traffic simulation environment**: a simulated road network where vehicles move, queue at intersections and obey traffic signals. RoadSense is then connected to the simulation to see whether its congestion readings can help control the signals. **PROPOSED.**

## 3. Background and motivation

- RoadSense was built as a "use a pretrained model, do not train" project (DETR, not YOLO), after the earlier GrainSight project that trained its own CNNs.
- The current app judges one still photo. It cannot say what happens next, so it cannot show whether using its readings would improve traffic.
- A simulation lets us test ideas repeatedly and safely, with identical traffic for each test, which is not possible on a real road.

## 4. Problem statement (refined to the real project)

> RoadSense can estimate how crowded a road scene is from a single image. It does **not** control anything, and it has never been tested inside a traffic system.
> This project builds a simulated road network (roads, lanes, an intersection, vehicles, traffic signals) and connects RoadSense-style congestion readings to the signal control. It then compares a conventional fixed-time signal with a RoadSense-assisted signal on identical simulated traffic, using measured indicators: waiting time, queue length, throughput and delay.
> Whether the RoadSense-assisted approach is better, worse or the same is **an open result of the project, not an assumption.**

## 5. Existing traffic-management challenges (general background)

These are general, widely stated problems. No numbers are claimed here. **They are background, not findings of this project.**

- A fixed-time signal repeats the same green durations whatever the traffic is, so it cannot adapt when demand changes.
- Measuring traffic with sensors or cameras needs equipment; a camera model can only be trusted if its errors are known.
- Mixed traffic (cars, motorcycles, buses, auto-rickshaws and pedestrians sharing space) is harder to count than orderly lane traffic.
- **Verified in this project's own tests:** the COCO class list used by DETR has no auto-rickshaw class, and on your Indian junction photos autos were labelled as car/truck or missed, and distant vehicles were missed. The vehicle count is therefore an under-count. (Source: your test runs earlier in this conversation. A formal evaluation was never done.)

## 6. Why traffic simulation is required

1. Real signals cannot be changed for an experiment.
2. In simulation both controllers can be run on **exactly the same traffic** (same random seed), so differences come from the controller, not from luck.
3. Every indicator (waiting time, queue length, throughput) can be measured exactly, which a photo cannot give.
4. Scenarios (light, heavy, peak) can be repeated on demand.

## 7. RoadSense vision

A demonstrable system where the same simulated traffic is controlled in two ways, **conventional** and **RoadSense-assisted**, and the results are shown side by side with honest, reproducible measurements.

## 8. Core objectives

| ID | Objective |
|---|---|
| O1 | Build a deterministic, seeded traffic simulation (same seed gives the same result). |
| O2 | Model a road network with at least one signalised four-way intersection. |
| O3 | Simulate several vehicle categories with realistic spacing, queues and signal obedience. |
| O4 | Implement a conventional fixed-time signal controller as the baseline. |
| O5 | Connect RoadSense's density logic (the existing `traffic.py`) to the simulation so it reads simulated traffic. |
| O6 | Implement a RoadSense-assisted signal controller. |
| O7 | Compare both controllers with defined indicators over many seeds and report the result honestly, including a null or negative result. |
| O8 | Show the simulation and the comparison in the existing web frontend. |

## 9. Scope

**In scope (PROPOSED)**
- One signalised four-way intersection first. A small multi-intersection grid only if you approve it later.
- Vehicle classes that already exist in RoadSense: car, motorcycle, bicycle, bus, truck.
- Fixed-time and RoadSense-assisted signal control.
- Scenarios: low, moderate, heavy, peak.
- Headless runs plus a replay viewer in the frontend.

**Out of scope**
- Real camera or video input, vehicle tracking over time.
- Calibration against real traffic data from a real junction (no such data exists in the project: **NOT YET VERIFIED** whether any is available).
- Lane-less or weaving behaviour of Indian mixed traffic (see Section 19).
- Pedestrian crossing simulation, emergency vehicles, weather, accidents.
- Any claim of real-world accuracy or improvement.

## 10. Target users

- **You (the developer/researcher)**, to run experiments.
- **Your professor and evaluators**, to see a clear demonstration and a reproducible comparison.
- **Students/learners**, to understand how signal control and congestion relate.

## 11. Functional requirements

| ID | Requirement |
|---|---|
| FR-01 | Run a simulation from a scenario definition and a seed, and get the same result every time for the same inputs. |
| FR-02 | Represent roads, lanes, an intersection, entry and exit points and per-link speed limit and capacity limits. |
| FR-03 | Generate vehicles at the entry points with a configurable arrival rate and vehicle mix. |
| FR-04 | Move vehicles with a car-following model, keeping safe spacing, forming queues and stopping at a red or yellow signal when they can do so safely. |
| FR-05 | Support turning movements (straight, left, right) at the intersection. |
| FR-06 | Provide a fixed-time signal controller with green, yellow and all-red intervals. |
| FR-07 | Convert the vehicles on each approach into RoadSense input and obtain a weighted score and congestion level using the existing `traffic.py` logic. |
| FR-08 | Provide a RoadSense-assisted controller that sets green times from those readings, within minimum and maximum limits. |
| FR-09 | Record indicators (Section 18) for every run. |
| FR-10 | Compare the two controllers on the same scenarios and the same list of seeds. |
| FR-11 | Expose the simulation through new API endpoints without changing the existing `/health` and `/detect` endpoints. |
| FR-12 | Show a replay of a run and the comparison results in the frontend. |
| FR-13 | Keep the existing image analyzer working unchanged. |

## 12. Non-functional requirements

| ID | Requirement |
|---|---|
| NFR-01 | **Determinism:** one random generator per run, seeded from the scenario. |
| NFR-02 | **No new heavy dependencies.** The simulation uses only the Python standard library plus packages already installed. |
| NFR-03 | **Speed:** a headless one-hour simulated run should finish in seconds on your Mac. Exact target is NOT YET VERIFIED and will be measured in Phase 1. |
| NFR-04 | **No model required:** the simulation must run without loading DETR or PyTorch. |
| NFR-05 | **Traceability:** every assumption lives in one configuration module, with a comment saying it is an assumption. |
| NFR-06 | **Do not break existing behaviour.** The existing tools (`test_detect.py`, `test_traffic.py`, the upload app) must keep working after every phase. |
| NFR-07 | **Honest reporting:** results are reported with the seed list and settings used. |

## 13. Proposed system workflow

1. The user chooses a scenario, controller and seed in the frontend (or runs the command line).
2. The backend builds the network and runs the simulation step by step.
3. At each control decision, the controller reads the state: fixed-time uses the clock; RoadSense-assisted uses RoadSense readings of each approach.
4. The metrics collector records indicators; an optional replay samples vehicle positions.
5. The API returns metrics (and the replay). The frontend draws the replay and shows the comparison.

## 14. Technology stack

| Technology | Purpose | Installed? | New dependency? | Status |
|---|---|---|---|---|
| Python 3.11 | Backend language | Yes | No | EXISTING |
| FastAPI 0.168.0 | Backend API | Yes | No | EXISTING |
| Pydantic (comes with FastAPI) | Request validation for new endpoints | Yes, as part of FastAPI | No | EXISTING (not used directly yet) |
| `uvicorn` | Run the API | Yes | No | EXISTING |
| React 19 + Vite 8 | Frontend | Yes | No | EXISTING |
| HTML canvas | Draw the simulation replay | Built into browsers | No | PROPOSED |
| Python standard library (`random`, `dataclasses`, `unittest`, `json`) | Simulation, tests | Built in | No | PROPOSED |
| PyTorch / transformers / timm | DETR model | Yes (local) | No | EXISTING, only needed by `/detect` |
| SUMO, pytest, a database, WebSockets, a charting library | — | No | Yes | **NOT proposed.** Rejected for now (see architecture doc). |

## 15. Existing technologies and models (verified by reading the code)

| Item | Finding |
|---|---|
| Model | `facebook/detr-resnet-50`, pretrained on COCO (80 classes, 91 ids), loaded with Hugging Face `transformers`. No training code in the repo. |
| Detection settings | Confidence threshold 0.7. Output: label, score, box in original-image pixels. |
| Congestion logic (`backend/traffic.py`) | Weighted vehicle score: bicycle 0.5, motorcycle 0.5, car 1.0, bus 3.0, truck 3.0. Light up to 8.0, Moderate up to 20.0, Congested above 20.0. All of these are **placeholder values chosen by us, never calibrated.** |
| De-duplication | Boxes with overlap (IoU) of at least 0.6 are treated as the same object (highest score kept), for vehicles and people. |
| Pedestrian alert | A person (not inside a vehicle box) whose box, grown by 15%, touches a car, bus or truck box. This is 2D box proximity in the image, **not real distance.** |
| API | `GET /health`, `POST /detect` (multipart field `file`, up to 12 MB, JPEG/PNG). CORS allows localhost:5173, the `FRONTEND_URL` env var and `road-sense*.vercel.app`. |
| Frontend | A single `App.jsx` (484 lines): upload, annotated image with toggles, level display, scale bar. Plain CSS. Calls `VITE_API_URL` or `http://127.0.0.1:8000`. |
| Tests | Two command-line scripts (`test_detect.py`, `test_traffic.py`). No automated test framework, no continuous integration. |
| Database, authentication, video input, simulation code, signal control | **None exist.** |
| Accuracy of detection or of the congestion levels | **NOT YET VERIFIED.** No evaluation against hand-counted images has been run. Only informal runs exist (for example one test photo gave 27 vehicles, score 37.5, Congested; another gave Moderate, 18.0). The "Light" case has never been tested. |
| Deployment | Attempted on Render (free plan crashed with out-of-memory on `/detect`) and on Vercel (bundle size 5,414 MB against a 500 MB limit). Deployment was dropped. Whether `roadsense-two.vercel.app` or the Render service still exist is **NOT YET VERIFIED.** |

**What this means for the new project**

| The new brief assumes | The repository actually has |
|---|---|
| RoadSense "assists in managing" traffic | RoadSense **measures** one image. It makes no control decisions. |
| RoadSense outputs affect simulated traffic | No output of RoadSense is a control action. A controller has to be **newly built.** |
| RoadSense can communicate with a simulation | It only communicates through `POST /detect` (image in, JSON out). Its logic in `traffic.py` can be reused directly because it does not depend on images. |

## 16. Planned features (all PROPOSED)

1. Simulation engine with vehicles, car-following and queues.
2. One signalised four-way intersection, with turning movements.
3. Fixed-time controller (baseline).
4. Scenario library (low, moderate, heavy, peak, mixed-vehicle).
5. RoadSense adapter: simulated vehicles become RoadSense-format detections, and the existing `analyze()` produces the reading.
6. RoadSense-assisted adaptive controller.
7. Metrics and comparison over several seeds.
8. API endpoints and a frontend simulation page with a replay.
9. Documentation: README, assumptions list and a results report.

## 17. Expected outcomes

- A working, reproducible simulation platform running on your computer.
- A measured comparison between the two controllers with all settings recorded.
- A clear statement of what the simulation can and cannot say about real traffic.
- **No outcome is promised about which controller wins.**

## 18. Performance indicators

| Indicator | Definition |
|---|---|
| Average waiting time | Total time vehicles spend with speed below 0.1 m/s, divided by number of vehicles that finished. |
| Average delay | Actual travel time minus the travel time at free-flow speed, averaged over finished vehicles. |
| Average and maximum queue length | Vehicles stopped or slow on an approach, sampled every control step. |
| Throughput | Vehicles that left the network per hour of simulated time. |
| Stops per vehicle | Number of times a vehicle's speed fell below 0.1 m/s. |
| Signal utilisation (optional) | Share of green time during which a vehicle crossed the stop line. |
| Run statistics | Each indicator reported as mean and standard deviation over N seeds. N is set in Phase 9 and written next to the result. |

Definitions are PROPOSED and may be refined at the Phase 4 review.

## 19. Constraints and limitations

- **Lane-based model only.** Real Indian traffic often has lane-less movement, motorcycles filtering between cars and auto-rickshaws. The first versions do not model this, so results are about an idealised lane-based junction.
- **Model parameters are assumptions** (speeds, vehicle lengths, acceleration, arrival rates). They are not calibrated to any real road.
- **Perception is separate from control.** If the adapter feeds the existing congestion logic with exact simulated vehicles, it tests the **logic**, not the **DETR model**. DETR on rendered images is possible but unproven (**NOT YET VERIFIED**; see architecture Section 9).
- The existing score thresholds (8.0 and 20.0) were chosen for a whole photo, not for one approach of an intersection. They will need re-tuning, and that tuning is itself a documented assumption.
- Hardware: development is on a laptop CPU; DETR takes about 1 to 1.6 seconds per image there (informal observation), so it cannot run on every simulation step.
- No hosting is available for the backend at no cost (Section 15). Deployment is out of scope until you decide otherwise.

## 20. Future scope

- A grid of several intersections and coordinated signals.
- Calibration with real count data if it can be obtained.
- Lane-less mixed-traffic behaviour and an auto-rickshaw class.
- Running DETR on rendered frames, if the feasibility test in Phase 7 succeeds.
- Reinforcement-learning signal control (not planned in this scope; mentioned only as a possible direction).
- Deployment as a public demo.

---

## OPEN QUESTIONS (need your decision before or during Phase 1)

| # | Question | Why it matters |
|---|---|---|
| Q1 | Should the simulation engine run in the **Python backend** (recommended) or in the **browser** (JavaScript)? | Backend reuses `traffic.py` directly and gives reproducible experiments. Browser would be free to host as a static site but would duplicate the congestion logic. |
| Q2 | Is a **replay** (the backend runs the whole simulation, the frontend plays it back) acceptable, or do you need a live, step-by-step view? | Replay is much simpler and needs no session state. |
| Q3 | Which **driving side** and which turning rules? The current plan: left-hand traffic (India) with each approach getting its own green phase, so turns never conflict. | Affects realism and efficiency. |
| Q4 | **One intersection** for the first release, or a small grid? | Grid multiplies the work. |
| Q5 | Use Python's built-in `unittest` (recommended, no new dependency) or `pytest` (new dependency)? | Dependency policy. |
| Q6 | Is the **DETR-on-rendered-images** experiment in scope, or only the "RoadSense logic on simulated detections" route? | Large difference in effort and risk. |
| Q7 | Do you have any **real traffic counts** to use as scenario inputs? If not, all arrival rates are assumptions. | Honesty of the scenarios. |
| Q8 | Should **auto-rickshaw** be a simulated vehicle class even though DETR cannot detect it? | Consistency between simulation and perception. |
| Q9 | Should the **detector evaluation** (30 to 50 hand-counted photos) be done first, so the "perception is accurate" claim is either supported or dropped? | Without it that claim stays NOT YET VERIFIED. |
| Q10 | Are you happy for Phase 5 (not earlier) to make **one small edit to the existing `backend/main.py`** (include the new simulation router, and make the model load lazy)? | The brief forbids changing existing code without approval. |

## Contradictions and stale items found in the repository

1. `backend/requirements.txt` has a comment that refers to a "Render build command", but deployment was dropped. Stale comment. Not changed.
2. The root of the repository has no README; `frontend/README.md` is the unchanged Vite template. Neither describes RoadSense.
3. The score thresholds are labelled as "placeholders, we tune them in Phase 5" in `traffic.py`. That "Phase 5" refers to the **earlier** build plan and was never executed. Phase numbers in the new roadmap are different, which could confuse readers.
4. The new brief describes RoadSense as able to assist traffic management. The code does not (Section 15).
