# JustDigits

JustDigits is an end-to-end handwritten digit recognition project built with a TensorFlow CNN, a FastAPI inference server, and an Expo React Native mobile app.

The app lets users:

https://github.com/user-attachments/assets/18c62f7a-3363-455d-9aff-06b424949cb7


![dem1](https://github.com/user-attachments/assets/3051f181-25ef-4e59-bbcf-477056b0d299)
- capture digits with the camera or pick an image from the gallery
![dem3](https://github.com/user-attachments/assets/2320f6a9-224b-4b6e-85ab-ff2754313597)
- draw digits on a canvas
![dem2](https://github.com/user-attachments/assets/fd47d0f4-83af-4aef-8ed1-efa90003278f)


The backend preprocesses each image with OpenCV, extracts one or more digits, converts them into an MNIST-like format, and returns a prediction with confidence.

## Stack

- Mobile: Expo, React Native
- Backend: FastAPI, Uvicorn
- ML: TensorFlow / Keras
- Image processing: OpenCV, Pillow
- Training utilities: NumPy, Matplotlib, scikit-learn

## Features

- Handwritten digit recognition on mobile
- Support for camera, gallery, and in-app drawing input
- Multi-digit detection from left to right
- OpenCV preprocessing for real-world handwritten images
- CNN training script for generating the model locally
- FastAPI endpoint that can be reused by other clients

## How It Works

1. The mobile app captures or selects an image.
2. The image is uploaded to the FastAPI backend.
3. The backend:
   - normalizes and thresholds the image
   - removes line noise
   - detects contours
   - merges split digit fragments
   - resizes each digit to a 28x28 MNIST-style input
4. The TensorFlow model predicts the digit(s).
5. The API returns the predicted value and average confidence.

## Project Structure

```text
.
├── mnist.py               # Train the CNN and save mnist_model.keras
├── server.py              # FastAPI inference server
├── mnist-app/             # Expo React Native mobile app
│   ├── App.js
│   ├── app.json
│   ├── package.json
│   └── assets/
├── test_boxes.py          # Local debugging / preprocessing experiments
├── test_images.py         # Local image test helper
├── test_thresh.py         # Thresholding experiment
└── README.md
```

## Getting Started

### Prerequisites

- Python 3.11+ (this project has been developed with Python 3.12)
- Node.js 18+
- npm
- Expo Go on a phone, or an Android/iOS emulator

### 1. Set Up The Python Environment

From the project root:

```bash
python3 -m venv venv
source venv/bin/activate
pip install tensorflow numpy matplotlib scikit-learn fastapi uvicorn python-multipart pillow opencv-python-headless
```

If you run into OpenCV issues on your local machine, `opencv-python` can be used instead of `opencv-python-headless`.

### 2. Train The Model

The trained model file is gitignored, so a fresh clone will usually need to generate it locally.

```bash
python mnist.py
```

This creates:

- `mnist_model.keras`
- `model_accuracy.png`
- `model_loss.png`
- sample prediction images

If you already have a compatible `mnist_model.keras`, you can skip this step.

### 3. Start The API Server

```bash
source venv/bin/activate
uvicorn server:app --host 0.0.0.0 --port 8000 --reload
```

You can also run:

```bash
python server.py
```

The API will be available at `http://localhost:8000`.

### 4. Start The Mobile App

```bash
cd mnist-app
npm install
npx expo start
```

Then open the project in Expo Go or your emulator.

## Local Development Note

The mobile app currently builds the API URL from the Expo host and sends requests to port `8000`. That means:

- the FastAPI server must be running
- your phone and computer should be on the same local network when testing on a real device

If the app cannot reach the backend, check that the server is running and reachable from your device.

## API

### `GET /`

Health check endpoint.

Example response:

```json
{
  "status": "Model Server is Running",
  "model_loaded": true
}
```

### `POST /predict`

Accepts a multipart file upload and returns the predicted digit string plus confidence.

Example request:

```bash
curl -X POST http://localhost:8000/predict \
  -F "file=@your-image.png"
```

Example response:

```json
{
  "prediction": "42",
  "confidence": "97.35%"
}
```

## Mobile App Inputs

The Expo app supports three input flows:

- Camera capture
- Gallery upload
- In-app drawing canvas

This makes it easy to test both clean synthetic digits and messy real-world handwriting.

## Training Details

The model in `mnist.py` uses:

- convolutional layers with batch normalization
- max pooling and dropout
- data augmentation for rotation, shifting, and zoom
- early stopping
- learning-rate reduction on plateau

The goal is to make the classifier more robust than a minimal MNIST baseline, especially for imperfect handwritten input coming from mobile photos and sketches.

## Deployment Notes

For production deployment, you will typically ship two parts:

1. Deploy the FastAPI backend to a public HTTPS URL.
2. Update the mobile app to point to that deployed API instead of the local development host.

Before publishing the app, you should also configure app identifiers in `mnist-app/app.json` and use Expo EAS Build for Android and iOS builds.

## Troubleshooting

### `Model not loaded on the server`

Run `python mnist.py` first so `mnist_model.keras` exists in the project root.

### `Network request failed` in the mobile app

- make sure the backend is running on port `8000`
- make sure your device can reach your computer on the same network
- make sure no firewall is blocking the connection

### Poor predictions on photos

- use high-contrast handwriting
- keep the digit centered and large in frame
- avoid heavy shadows and cluttered backgrounds
- try the in-app drawing mode for a cleaner input

## Future Improvements

- Environment-based API configuration for production builds
- Dockerized backend deployment
- Saved model download or release asset for easier setup
- Better evaluation on real handwritten phone images
- Store-ready mobile deployment with EAS
