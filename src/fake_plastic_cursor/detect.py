import json
from pathlib import Path
import sys

import joblib
import numpy as np

# Reuse the exact feature extraction function used during training.
from fake_plastic_cursor.train import session_features

def main():
    movement = json.loads(Path(sys.argv[1] if len(sys.argv)>1 else "movement.json").read_text(encoding="utf-8"))

    # session_features expects a list of click trajectories.
    features = session_features([movement]).reshape(1, -1)

    model = joblib.load("mouse_classifier.joblib")
    prediction = int(model.predict(features)[0])
    probabilities = model.predict_proba(features)[0]

    labels = {0: "human", 1: "computer/AI"}
    class_index = list(model.classes_).index(prediction)

    print(f"Prediction: {labels[prediction]}")
    print(f"Model score for that class: {probabilities[class_index]:.3f}")