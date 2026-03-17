from fastapi import FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
import numpy as np
import tensorflow as tf
from PIL import Image
import io
import cv2

# Load the trained model
try:
    model = tf.keras.models.load_model('mnist_model.keras')
    print("MNIST Model loaded successfully.")
except Exception as e:
    print(f"Error loading model: {e}")
    model = None

app = FastAPI(title="MNIST Prediction API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def preprocess_image(image_bytes):
    """
    Robust preprocessing for real-world handwritten digit images.
    Returns a list of preprocessed 28x28 arrays sorted left-to-right.
    """
    nparr = np.frombuffer(image_bytes, np.uint8)
    img_raw = cv2.imdecode(nparr, cv2.IMREAD_UNCHANGED)

    if img_raw is None:
        print("Error: Could not decode image.")
        return []

    print(f"Processing image with shape: {img_raw.shape}")

    # --- Grayscale ---
    if len(img_raw.shape) == 2:
        gray = img_raw
        img = None
    elif img_raw.shape[2] == 4:
        # If it has 4 channels, it's likely the drawn canvas (BGRA)
        # Use Alpha channel if it contains the drawing
        alpha = img_raw[:, :, 3]
        if np.mean(alpha) > 1: # High alpha means drawing
            _, img = cv2.threshold(alpha, 127, 255, cv2.THRESH_BINARY)
            # Dilate intensely to ensure stroke thickness matches MNIST (which was originally written with thick markers)
            img = cv2.dilate(img, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15,15)), iterations=1)
            print("Detected drawn canvas (alpha channel used)")
            # Process as drawing directly (skip background removal)
        else:
            # Fallback to BGR if alpha is empty
            gray = cv2.cvtColor(img_raw[:, :, :3], cv2.COLOR_BGR2GRAY)
            img = None
    else:
        # Standard BGR photo
        gray = cv2.cvtColor(img_raw, cv2.COLOR_BGR2GRAY)
        img = None

    # ---  Handle Camera/Gallery Photos (if not drawing) ---
    if img is None:
        # Resize for consistent processing
        max_dim = 1000
        h, w = gray.shape[:2]
        if max(h, w) > max_dim:
            scale = max_dim / max(h, w)
            gray = cv2.resize(gray, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
            print(f"Resized image to: {gray.shape}")

        # Bilateral filter
        gray = cv2.bilateralFilter(gray, 9, 75, 75)

        # Lighting Normalization (pro-level division)
        bg = cv2.GaussianBlur(gray, (101, 101), 0)
        norm = cv2.divide(gray, bg, scale=255)

        # Adaptive thresholding with THRESH_BINARY_INV to get white text on black background
        binary = cv2.adaptiveThreshold(norm, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
                                       cv2.THRESH_BINARY_INV, 51, 15)

        # --- LINE REMOVAL STEP ---
        # 1. Detect pure horizontal lines
        line_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (40, 1))
        detected_lines = cv2.morphologyEx(binary, cv2.MORPH_OPEN, line_kernel, iterations=2)

        # 2. Subtract lines from original binary (make background black where lines were)
        # Use bitwise_and with inverse to "punch holes" where lines are
        mask = cv2.bitwise_not(detected_lines)
        img = cv2.bitwise_and(binary, binary, mask=mask)

        # 3. RECONNECT DIGITS (Bridge the holes left by lines)
        # Use vertical dilation to bridge gaps left by horizontal line removal
        bridge_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (2, 5))
        img = cv2.dilate(img, bridge_kernel, iterations=1)

        # Opening/Closing to smooth and fill
        img = cv2.morphologyEx(img, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (3,3)))
        img = cv2.morphologyEx(img, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (7,7)))

        cv2.imwrite("debug_processed_page.png", img)

    # --- Contour detection ---
    contours, _ = cv2.findContours(img, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        print("No contours found.")
        return []

    img_h, img_w = img.shape[:2]
    print(f"Total contours detected: {len(contours)}")

    valid_boxes = []
    for c in contours:
        x, y, w, h = cv2.boundingRect(c)
        aspect_ratio = w / float(h)
        rel_area = (w * h) / (img_w * img_h)

        # Filter noise based on size
        if rel_area < 0.0004 or w > img_w * 0.9 or h > img_h * 0.9:
            continue

        # Ignore remaining notebook lines (very wide)
        if aspect_ratio > 3.5:
            continue

        # The camera frame in the UI generates thin shadows/borders that OpenCV picks up
        edge_margin = 15
        if x < edge_margin or y < edge_margin or (x + w) > (img_w - edge_margin) or (y + h) > (img_h - edge_margin):
            print(f"Ignored edge noise at ({x},{y})")
            continue

        valid_boxes.append([x, y, x + w, y + h])

    if not valid_boxes:
        return []

    # --- VERTICAL & HORIZONTAL MERGE ---
    # Digits split by lines will have overlapping X coordinates
    merged = []
    # Sort by Y top-to-bottom
    valid_boxes.sort(key=lambda b: b[1])

    for box in valid_boxes:
        if not merged:
            merged.append(list(box))
            continue

        found_merge = False
        for i in range(len(merged)):
            prev = merged[i]

            # Use overlap criteria (with a generous buffer to merge loosely connected drawing parts)
            # The buffer scales dynamically to merge the top and bottom of a '2' or '5' drawn in two parts
            x_buffer = 40
            y_buffer = 60

            # Horizontal overlap? (Do their X-ranges intersect + buffer?)
            h_overlap = not (box[0] > prev[2] + x_buffer or prev[0] > box[2] + x_buffer)
            # Vertical proximity? (Do their Y-ranges intersect + buffer?)
            v_overlap = not (box[1] > prev[3] + y_buffer or prev[1] > box[3] + y_buffer)

            if h_overlap and v_overlap:
                merged[i] = [
                    min(prev[0], box[0]),
                    min(prev[1], box[1]),
                    max(prev[2], box[2]),
                    max(prev[3], box[3])
                ]
                found_merge = True
                print(f"Merged boxes at x={box[0]}")
                break

        if not found_merge:
            merged.append(list(box))

    # Final Sort left-to-right
    merged.sort(key=lambda b: b[0])

    processed_digits = []
    for i, (x1, y1, x2, y2) in enumerate(merged):
        w = x2 - x1
        h = y2 - y1

        # Add 15% padding around each digit before cropping
        pad = int(max(w, h) * 0.15)
        x1p = max(0, x1 - pad)
        y1p = max(0, y1 - pad)
        x2p = min(img_w, x2 + pad)
        y2p = min(img_h, y2 + pad)

        digit_crop = img[y1p:y2p, x1p:x2p]

        # Make square by adding neutral border
        ch, cw = digit_crop.shape[:2]
        max_dim = max(cw, ch)
        square = np.zeros((max_dim, max_dim), dtype=np.uint8)
        x_off = (max_dim - cw) // 2
        y_off = (max_dim - ch) // 2
        square[y_off:y_off + ch, x_off:x_off + cw] = digit_crop

        # MNIST standard: 20x20 digit inside 28x28 image (4px padding)
        # Resize to 20x20
        digit_reshaped = cv2.resize(square, (20, 20), interpolation=cv2.INTER_AREA)

        # Pad to 28x28
        final_img = cv2.copyMakeBorder(digit_reshaped, 4, 4, 4, 4, cv2.BORDER_CONSTANT, value=0)

        # Save debug image
        cv2.imwrite(f"debug_img_{i}.png", final_img)

        # Normalize
        final_img = final_img.astype('float32') / 255.0
        final_img = final_img.reshape(1, 28, 28)
        processed_digits.append(final_img)

    return processed_digits

@app.get("/")
def read_root():
    return {"status": "Model Server is Running", "model_loaded": model is not None}

@app.post("/predict")
async def predict_digit(file: UploadFile = File(...)):
    if not model:
        return {"error": "Model not loaded on the server."}

    try:
        image_bytes = await file.read()
        processed_digits = preprocess_image(image_bytes)

        if not processed_digits:
             return {
                 "prediction": "None",
                 "confidence": "0.00%"
             }

        # Batch predict all extracted digits
        predictions_str = ""
        avg_confidence = 0.0

        for digit_img in processed_digits:
            predictions = model.predict(digit_img)
            predicted_digit = np.argmax(predictions, axis=1)[0]
            confidence = float(np.max(predictions))

            predictions_str += str(predicted_digit)
            avg_confidence += confidence

        avg_confidence /= len(processed_digits)

        return {
            "prediction": predictions_str,
            "confidence": f"{avg_confidence * 100:.2f}%"
        }

    except Exception as e:
        import traceback
        traceback.print_exc()
        return {"error": str(e)}

if __name__ == "__main__":
    uvicorn.run("server:app", host="0.0.0.0", port=8000, reload=True)
