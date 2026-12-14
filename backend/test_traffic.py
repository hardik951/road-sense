import sys
from PIL import Image, ImageDraw, ImageFont

from detector import detect, load_model
from traffic import analyze

path = sys.argv[1] if len(sys.argv) > 1 else "test.jpg"

print("Loading model...")
load_model()

image = Image.open(path).convert("RGB")
detections = detect(image)
result = analyze(detections)

print(f"\nVehicles : {result['vehicle_total']}  {result['vehicle_counts']}")
print(f"Duplicates removed: {result['duplicates_removed']}")
print(f"People   : {result['people_count']} (on foot: {result['people_on_foot']})")
print(f"Score    : {result['weighted_score']}")
print(f"Level    : {result['level']}")
print(f"Pedestrian alerts: {len(result['pedestrian_alerts'])}")

# Draw: vehicles green, people blue, pedestrians near a vehicle red
draw = ImageDraw.Draw(image)
for v in result["vehicles"]:
    draw.rectangle(v["box"], outline="lime", width=3)
for p in result["people"]:
    draw.rectangle(p["box"], outline="deepskyblue", width=3)
for a in result["pedestrian_alerts"]:
    draw.rectangle(a["person_box"], outline="red", width=5)

try:
    font = ImageFont.load_default(size=26)
except TypeError:
    font = ImageFont.load_default()
text = f"{result['level']}  (score {result['weighted_score']})"
draw.rectangle([0, 0, 360, 40], fill="black")
draw.text((10, 6), text, fill="white", font=font)

image.save("output_traffic.jpg")
print("\nSaved output_traffic.jpg")