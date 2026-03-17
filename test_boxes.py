import cv2
import numpy as np

img = cv2.imread('debug_input.png', cv2.IMREAD_UNCHANGED)

# For debug_input.png, the image is saved by react-native-signature-canvas
# It often saves as RGBA, but OpenCV sometimes reads differently if it's purely black and white.
print("Image shape:", img.shape)
if len(img.shape) == 3 and img.shape[2] == 4:
    alpha = img[:, :, 3]
    _, binary = cv2.threshold(alpha, 127, 255, cv2.THRESH_BINARY)
elif len(img.shape) == 3 and img.shape[2] == 3:
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    _, binary = cv2.threshold(gray, 127, 255, cv2.THRESH_BINARY_INV)
else:
    # 2D grayscale
    # Drawing comes in as black strokes on transparent/white background, so invert it
    _, binary = cv2.threshold(img, 127, 255, cv2.THRESH_BINARY_INV)

binary = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (7,7)))


import tensorflow as tf
try:
    model = tf.keras.models.load_model('mnist_model.keras')
    print("MNIST Model loaded")
except Exception as e:
    model = None

contours, _ = cv2.findContours(binary, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

img_h, img_w = binary.shape[:2]
valid_boxes = []
for c in contours:
    x, y, w, h = cv2.boundingRect(c)
    valid_boxes.append([x, y, x + w, y + h])

merged = []
valid_boxes.sort(key=lambda b: b[1])

for box in valid_boxes:
    if not merged:
        merged.append(list(box))
        continue

    found_merge = False
    for i in range(len(merged)):
        prev = merged[i]

        x_buffer = 40
        y_buffer = 60

        h_overlap = not (box[0] > prev[2] + x_buffer or prev[0] > box[2] + x_buffer)
        v_overlap = not (box[1] > prev[3] + y_buffer or prev[1] > box[3] + y_buffer)

        if h_overlap and v_overlap:
            merged[i] = [
                min(prev[0], box[0]),
                min(prev[1], box[1]),
                max(prev[2], box[2]),
                max(prev[3], box[3])
            ]
            found_merge = True
            break

    if not found_merge:
        merged.append(list(box))


merged.sort(key=lambda b: b[0])

for i, (x1, y1, x2, y2) in enumerate(merged):
    w = x2 - x1
    h = y2 - y1

    pad = int(max(w, h) * 0.15)
    x1p = max(0, x1 - pad)
    y1p = max(0, y1 - pad)
    x2p = min(img_w, x2 + pad)
    y2p = min(img_h, y2 + pad)

    digit_crop = binary[y1p:y2p, x1p:x2p]

    ch, cw = digit_crop.shape[:2]
    max_dim = max(cw, ch)
    square = np.zeros((max_dim, max_dim), dtype=np.uint8)
    x_off = (max_dim - cw) // 2
    y_off = (max_dim - ch) // 2
    square[y_off:y_off + ch, x_off:x_off + cw] = digit_crop

    digit_reshaped = cv2.resize(square, (20, 20), interpolation=cv2.INTER_AREA)
    final_img = cv2.copyMakeBorder(digit_reshaped, 4, 4, 4, 4, cv2.BORDER_CONSTANT, value=0)

    # Print final output that goes into model
    print(f"\nFinal image input shape: {final_img.shape}")
    ch_map = ' .:-=+*#%@'
    for row in final_img:
        print(''.join(ch_map[int(p/255*9)] for p in row))

    final_img = final_img.astype('float32') / 255.0
    final_img = final_img.reshape(1, 28, 28)

    if model:
        predictions = model.predict(final_img)
        predicted_digit = np.argmax(predictions, axis=1)[0]
        confidence = float(np.max(predictions))
        print(f"Prediction: {predicted_digit} ({confidence*100:.2f}%)")

