import numpy as np
import matplotlib.pyplot as plt
import tensorflow as tf
from tensorflow.keras.models import Sequential
from tensorflow.keras.layers import Dense, Flatten, Dropout, Conv2D, MaxPooling2D, BatchNormalization
from tensorflow.keras.datasets import mnist
from tensorflow.keras.callbacks import EarlyStopping, ReduceLROnPlateau
from sklearn.model_selection import train_test_split
from tensorflow.keras.preprocessing.image import ImageDataGenerator

# Load MNIST dataset
(X_train, Y_train), (X_test, Y_test) = mnist.load_data()

# Reshape explicitly for CNN (Add channel dimension)
X_train = np.expand_dims(X_train, -1)
X_test = np.expand_dims(X_test, -1)

# Normalize pixel values
X_train = X_train.astype("float32") / 255.0
X_test = X_test.astype("float32") / 255.0

# Split training data into train + validation
X_train_final, X_val, Y_train_final, Y_val = train_test_split(
    X_train, Y_train, test_size=0.1, random_state=42
)

# Apply Data Augmentation to simulate sloppy handwriting & camera distortions
datagen = ImageDataGenerator(
    rotation_range=15,
    width_shift_range=0.1,
    height_shift_range=0.1,
    zoom_range=0.15
)
datagen.fit(X_train_final)

# Build a robust Convolutional Neural Network (CNN)
model = Sequential([
    Conv2D(32, kernel_size=(3, 3), activation="relu", padding="same", input_shape=(28, 28, 1)),
    BatchNormalization(),
    Conv2D(32, kernel_size=(3, 3), activation="relu", padding="same"),
    BatchNormalization(),
    MaxPooling2D(pool_size=(2, 2)),
    Dropout(0.25),
    
    Conv2D(64, kernel_size=(3, 3), activation="relu", padding="same"),
    BatchNormalization(),
    Conv2D(64, kernel_size=(3, 3), activation="relu", padding="same"),
    BatchNormalization(),
    MaxPooling2D(pool_size=(2, 2)),
    Dropout(0.25),
    
    Flatten(),
    Dense(256, activation="relu"),
    BatchNormalization(),
    Dropout(0.5),
    Dense(10, activation="softmax"),
])

model.summary()

# Compile the model
model.compile(
    optimizer='adam',
    loss='sparse_categorical_crossentropy',
    metrics=['accuracy']
)

# Early stopping & Learning Rate reduction
early_stop = EarlyStopping(
    monitor='val_loss',
    patience=3,
    restore_best_weights=True
)

reduce_lr = ReduceLROnPlateau(
    monitor='val_loss', 
    factor=0.2, 
    patience=2, 
    min_lr=0.0001
)

# Train the model with augmented data
history = model.fit(
    datagen.flow(X_train_final, Y_train_final, batch_size=32),
    epochs=15,
    validation_data=(X_val, Y_val),
    callbacks=[early_stop, reduce_lr],
    steps_per_epoch=len(X_train_final) // 32
)

# Evaluate on test set
loss, accuracy = model.evaluate(X_test, Y_test)
print("Test Loss:", loss)
print("Test Accuracy:", accuracy)

# Plot accuracy
plt.figure(figsize=(8,4))
plt.plot(history.history['accuracy'], label='Train Accuracy')
plt.plot(history.history['val_accuracy'], label='Validation Accuracy')
plt.title("Model Accuracy")
plt.xlabel("Epoch")
plt.ylabel("Accuracy")
plt.legend()
plt.savefig("model_accuracy.png")
plt.close()

# Plot loss
plt.figure(figsize=(8,4))
plt.plot(history.history['loss'], label='Train Loss')
plt.plot(history.history['val_loss'], label='Validation Loss')
plt.title("Model Loss")
plt.xlabel("Epoch")
plt.ylabel("Loss")
plt.legend()
plt.savefig("model_loss.png")
plt.close()

# Predict on first 5 test images
predictions = model.predict(X_test[:5])
predicted_labels = np.argmax(predictions, axis=1)

for i in range(5):
    plt.imshow(X_test[i], cmap='gray')
    plt.title(f"True: {Y_test[i]}, Predicted: {predicted_labels[i]}")
    plt.axis('off')
    plt.savefig(f"prediction_{i}.png")
    plt.close()

# Save model
model.save('mnist_model.keras')
print("Model saved to mnist_model.keras")

print("End of script")