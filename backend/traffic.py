from collections import Counter

# How much road space each vehicle type takes (our own choice, adjust after testing)
VEHICLE_WEIGHTS = {
    "bicycle": 0.5,
    "motorcycle": 0.5,
    "car": 1.0,
    "bus": 3.0,
    "truck": 3.0,
}
PERSON_LABEL = "person"

# Congestion cut-offs on the weighted score (placeholders, we tune them in Phase 5)
LIGHT_MAX = 8.0
MODERATE_MAX = 20.0

# Two boxes overlapping more than this are treated as the SAME object
DUPLICATE_IOU = 0.6

# A person with at least this fraction of their box inside a vehicle box is a
# rider or passenger, not a pedestrian
INSIDE_FRACTION = 0.5

# Pedestrian check: the person's box, grown by this fraction on every side,
# must touch a car, bus or truck box to raise an alert
PEDESTRIAN_MARGIN = 0.15
RISK_VEHICLES = {"car", "bus", "truck"}


def congestion_level(score):
    if score <= LIGHT_MAX:
        return "Light"
    if score <= MODERATE_MAX:
        return "Moderate"
    return "Congested"


def _area(b):
    return max(0, b[2] - b[0]) * max(0, b[3] - b[1])


def _inter_area(a, b):
    x1, y1 = max(a[0], b[0]), max(a[1], b[1])
    x2, y2 = min(a[2], b[2]), min(a[3], b[3])
    return max(0, x2 - x1) * max(0, y2 - y1)


def _iou(a, b):
    inter = _inter_area(a, b)
    union = _area(a) + _area(b) - inter
    return inter / union if union > 0 else 0.0


def _expand(box, margin):
    x1, y1, x2, y2 = box
    w, h = x2 - x1, y2 - y1
    return [x1 - margin * w, y1 - margin * h, x2 + margin * w, y2 + margin * h]


def remove_duplicates(detections, iou_threshold=DUPLICATE_IOU):
    """If two boxes cover the same object, keep only the one with the higher score."""
    kept = []
    for d in sorted(detections, key=lambda d: d["score"], reverse=True):
        if all(_iou(d["box"], k["box"]) < iou_threshold for k in kept):
            kept.append(d)
    return kept


def analyze(detections):
    """
    detections: the list returned by detector.detect()
    Returns vehicles, people, counts, weighted score, congestion level and pedestrian alerts.
    """
    raw_vehicles = [d for d in detections if d["label"] in VEHICLE_WEIGHTS]

    vehicles = remove_duplicates(raw_vehicles)
    people = remove_duplicates([d for d in detections if d["label"] == PERSON_LABEL])

    vehicle_counts = dict(Counter(d["label"] for d in vehicles))
    score = round(sum(VEHICLE_WEIGHTS[d["label"]] for d in vehicles), 1)

    alerts = []
    on_foot = 0
    for p in people:
        p_area = _area(p["box"])
        if p_area == 0:
            continue

        # Riders and passengers sit inside a vehicle box, so they are not pedestrians
        on_vehicle = any(
            _inter_area(p["box"], v["box"]) / p_area >= INSIDE_FRACTION for v in vehicles
        )
        if on_vehicle:
            continue
        on_foot += 1

        zone = _expand(p["box"], PEDESTRIAN_MARGIN)
        for v in vehicles:
            if v["label"] in RISK_VEHICLES and _inter_area(zone, v["box"]) > 0:
                alerts.append(
                    {"person_box": p["box"], "vehicle_box": v["box"], "vehicle": v["label"]}
                )
                break  # one alert per person is enough

    return {
        "vehicles": vehicles,
        "people": people,
        "vehicle_counts": vehicle_counts,
        "vehicle_total": len(vehicles),
        "duplicates_removed": len(raw_vehicles) - len(vehicles),
        "people_count": len(people),
        "people_on_foot": on_foot,
        "weighted_score": score,
        "level": congestion_level(score),
        "pedestrian_alerts": alerts,
        "thresholds": {"light_max": LIGHT_MAX, "moderate_max": MODERATE_MAX},
    }