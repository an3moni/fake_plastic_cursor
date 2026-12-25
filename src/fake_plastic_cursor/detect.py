import json
import sys
from pathlib import Path

import joblib
import numpy as np

# Reuse the exact feature extraction function used during training.
from fake_plastic_cursor.train import session_features


def detect(movement, model):
    features = session_features([movement]).reshape(1, -1)

    prediction = int(model.predict(features)[0])
    probabilities = model.predict_proba(features)[0]

    labels = {0: "human", 1: "computer/AI"}
    class_index = list(model.classes_).index(prediction)

    return probabilities


def main():
    movement = json.loads(
        Path(sys.argv[1] if len(sys.argv) > 1 else "movement.json").read_text(
            encoding="utf-8"
        )
    )
    model = joblib.load("mouse_classifier.joblib")

    detection = detect(movement, model)
    # session_features expects a list of click trajectories.
    print(f"Prediction: {detection[0]}")
    print(f"Model score for that class: {detection[1]:.3f}")


if __name__ == "__main__":
    main()
