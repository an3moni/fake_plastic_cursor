import json
from pathlib import Path

import joblib
import numpy as np

# Reuse the exact feature extraction function used during training.
from train import session_features

movement = json.loads(Path("movement.json").read_text(encoding="utf-8"))

# session_features expects a list of click trajectories.
features = session_features([movement]).reshape(1, -1)

model = joblib.load("mouse_classifier.joblib")
prediction = int(model.predict(features)[0])
probabilities = model.predict_proba(features)[0]

labels = {0: "human", 1: "computer/AI"}
class_index = list(model.classes_).index(prediction)

print(f"Prediction: {labels[prediction]}")
print(f"Model score for that class: {probabilities[class_index]:.3f}")
