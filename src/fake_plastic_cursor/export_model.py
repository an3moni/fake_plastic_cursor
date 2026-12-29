import json
import sys

import joblib


def export_model(model_path, output_path):
    pipeline = joblib.load(model_path)

    scaler = pipeline.named_steps["standardscaler"]
    network = pipeline.named_steps["mlpclassifier"]

    exported = {
        "mean": scaler.mean_.tolist(),
        "scale": scaler.scale_.tolist(),
        "weights": [layer.tolist() for layer in network.coefs_],
        "biases": [layer.tolist() for layer in network.intercepts_],
        "classes": network.classes_.tolist(),
    }

    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(exported, f)


def main():
    export_model(
        sys.argv[1] if len(sys.argv) > 1 else "mouse_classifier.joblib",
        sys.argv[2] if len(sys.argv) > 2 else "mouse_classifier.json",
    )


if __name__ == "__main__":
    main()
