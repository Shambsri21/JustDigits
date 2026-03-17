import cv2
import numpy as np
img_raw = cv2.imread('debug_input.png', cv2.IMREAD_UNCHANGED)
print(f"Debug image shape: {img_raw.shape}")
alpha = img_raw[:, :, 3]
print(f"Mean alpha: {np.mean(alpha)}")
