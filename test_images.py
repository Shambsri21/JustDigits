import cv2
import os

images = [f for f in os.listdir('.') if f.startswith('debug_img') or f.startswith('debug_in') or f.startswith('debug_pro')]
for img_name in sorted(images):
    img = cv2.imread(img_name, cv2.IMREAD_UNCHANGED)
    if img is None: continue
    print(f"{img_name}: shape={img.shape}")
    
