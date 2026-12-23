import json
import joblib
import sys

pipeline = joblib.load(sys.argv[1] if len(sys.argv)>1 else "mouse_classifier.joblib")

scaler = pipeline.named_steps["standardscaler"]
network = pipeline.named_steps["mlpclassifier"]

exported = {
    "mean": scaler.mean_.tolist(),
    "scale": scaler.scale_.tolist(),
    "weights": [layer.tolist() for layer in network.coefs_],
    "biases": [layer.tolist() for layer in network.intercepts_],
    "classes": network.classes_.tolist(),
}

with open(sys.argv[2] if len(sys.argv)>2 else "model.json", "w", encoding="utf-8") as f:
    json.dump(exported, f)
