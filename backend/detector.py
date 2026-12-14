import torch
from transformers import DetrImageProcessor, DetrForObjectDetection

MODEL_NAME = "facebook/detr-resnet-50"
DEFAULT_THRESHOLD = 0.7  # only keep detections the model is at least 70% sure about

_processor = None
_model = None


def load_model():
    """Load DETR once and reuse it (loading is slow, so we never do it per request)."""
    global _processor, _model
    if _model is None:
        _processor = DetrImageProcessor.from_pretrained(MODEL_NAME)
        _model = DetrForObjectDetection.from_pretrained(MODEL_NAME)
        _model.eval()  # inference mode: turns off training-only behaviour
    return _processor, _model


def detect(image, threshold=DEFAULT_THRESHOLD):
    """
    image: a PIL image.
    Returns a list of dicts: {"label": "car", "score": 0.98, "box": [x1, y1, x2, y2]}
    Box values are pixels in the ORIGINAL image.
    """
    processor, model = load_model()
    image = image.convert("RGB")

    # 1. Preprocess: resize and normalise the image the way DETR expects
    inputs = processor(images=image, return_tensors="pt")

    # 2. Predict (no_grad = we are not training, so no need to track gradients)
    with torch.no_grad():
        outputs = model(**inputs)

    # 3. Post-process: keep confident detections and convert boxes to real pixels
    #    image.size is (width, height) but the processor wants (height, width)
    target_sizes = torch.tensor([image.size[::-1]])
    results = processor.post_process_object_detection(
        outputs, threshold=threshold, target_sizes=target_sizes
    )[0]

    detections = []
    for score, label, box in zip(results["scores"], results["labels"], results["boxes"]):
        x1, y1, x2, y2 = [round(v, 1) for v in box.tolist()]
        detections.append(
            {
                "label": model.config.id2label[label.item()],
                "score": round(score.item(), 3),
                "box": [x1, y1, x2, y2],
            }
        )
    return detections