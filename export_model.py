import json
import joblib

pipeline = joblib.load("mouse_classifier.joblib")
scaler = pipeline.named_steps["standardscaler"]
network = pipeline.named_steps["mlpclassifier"]

exported = {
    "mean": scaler.mean_.tolist(),
    "scale": scaler.scale_.tolist(),
    "weights": [layer.tolist() for layer in network.coefs_],
    "biases": [layer.tolist() for layer in network.intercepts_],
    "classes": network.classes_.tolist(),
}

with open("model.json", "w", encoding="utf-8") as f:
    json.dump(exported, f)
