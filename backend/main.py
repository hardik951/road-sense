import io
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageOps, UnidentifiedImageError

from detector import detect, load_model
from traffic import analyze

MAX_MB = 12


@asynccontextmanager
async def lifespan(app):
    load_model()  # load DETR once when the server starts, not on every request
    yield


app = FastAPI(title="RoadSense API", lifespan=lifespan)

# Who may call this API from a browser
origins = ["http://localhost:5173", "http://127.0.0.1:5173"]
frontend_url = os.getenv("FRONTEND_URL", "").rstrip("/")
if frontend_url:
    origins.append(frontend_url)

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=r"https://road-?sense[a-z0-9-]*\.vercel\.app",
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/detect")
def detect_endpoint(file: UploadFile = File(...)):
    data = file.file.read()
    if len(data) > MAX_MB * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"Image is larger than {MAX_MB} MB.")

    try:
        image = Image.open(io.BytesIO(data))
        image = ImageOps.exif_transpose(image)  # fixes sideways phone photos
        image = image.convert("RGB")
    except (UnidentifiedImageError, OSError):
        raise HTTPException(status_code=400, detail="This file could not be read as an image.")

    detections = detect(image)
    result = analyze(detections)

    return {
        "image_width": image.size[0],
        "image_height": image.size[1],
        **result,
    }