import sys
import time
from collections import Counter

from PIL import Image, ImageDraw

from detector import detect, load_model

path = sys.argv[1] if len(sys.argv) > 1 else "test.jpg"

print("Loading model (the first run downloads it, so it can take a while)...")
load_model()

image = Image.open(path)
print(f"Image: {path}, size {image.size[0]}x{image.size[1]}")

start = time.time()
detections = detect(image)
print(f"Detection took {time.time() - start:.1f} seconds\n")

# Print every detection
for d in detections:
    print(f"{d['label']:<12} {d['score']:.2f}  box={d['box']}")

# Print counts per class
print("\nCounts:")
for label, n in Counter(d["label"] for d in detections).most_common():
    print(f"  {label}: {n}")

# Save a copy with boxes drawn
annotated = image.convert("RGB")
draw = ImageDraw.Draw(annotated)
for d in detections:
    x1, y1, x2, y2 = d["box"]
    draw.rectangle([x1, y1, x2, y2], outline="red", width=3)
    draw.text((x1 + 4, y1 + 4), f"{d['label']} {d['score']:.2f}", fill="red")
annotated.save("output.jpg")
print("\nSaved output.jpg")