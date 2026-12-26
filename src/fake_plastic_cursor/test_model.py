import argparse
import json
from pathlib import Path

import joblib
import numpy as np
from sklearn.metrics import (
    balanced_accuracy_score,
    classification_report,
    confusion_matrix,
)

from fake_plastic_cursor.train import session_features

LABEL_NAMES = {0: "human", 1: "computer/AI"}


def parse_args():
    parser = argparse.ArgumentParser(
        description="Evaluate a mouse classifier on subsessions."
    )
    parser.add_argument(
        "model",
        nargs="?",
        default="mouse_classifier.joblib",
        help="Path to the trained model (default: mouse_classifier.joblib)",
    )
    parser.add_argument(
        "dataset",
        nargs="?",
        default="test_dataset",
        help="Test dataset directory (default: test_dataset)",
    )
    parser.add_argument(
        "--md",
        nargs="?",
        const="evaluation_report.md",
        metavar="FILE",
        help="Write a Markdown report (default output: evaluation_report.md)",
    )
    return parser.parse_args()


def load_test_data(dataset_dir):
    X, y, names = [], [], []

    for path in sorted(dataset_dir.glob("*")):
        if not path.is_file():
            continue

        prefix = path.name.lower()
        if prefix.startswith("h_"):
            label = 0
        elif prefix.startswith("c_"):
            label = 1
        else:
            print(f"Skipping unrecognized filename: {path.name}")
            continue

        try:
            with path.open("r", encoding="utf-8") as f:
                session = json.load(f)

            if not isinstance(session, list):
                print(f"Skipping {path.name}: expected a top-level JSON array.")
                continue

            # Each top-level item is one subsession.
            for sub_idx, subsession in enumerate(session, start=1):
                try:
                    # Wrap it so the training function summarizes this
                    # subsession as a single session.
                    features = session_features([subsession])
                except (ValueError, TypeError) as exc:
                    print(f"Skipping {path.name}, subsession {sub_idx}: {exc}")
                    continue

                X.append(features)
                y.append(label)
                names.append(f"{path.name} — subsession {sub_idx}")

        except (OSError, json.JSONDecodeError) as exc:
            print(f"Skipping {path.name}: {exc}")

    if not X:
        raise SystemExit(f"No usable h_*/c_* subsessions found in {dataset_dir}.")

    return np.asarray(X), np.asarray(y), names


def proportion(n, total):
    return f"{n}/{total} ({n / total:.1%})" if total else "n/a"


def build_report(model_path, dataset_dir, y, predictions, names, probabilities, model):
    total = len(y)
    correct_mask = predictions == y
    correct = int(correct_mask.sum())
    incorrect = total - correct

    cm = confusion_matrix(y, predictions, labels=[0, 1])
    tn, fp, fn, tp = cm.ravel()

    actual_human = int(np.sum(y == 0))
    actual_ai = int(np.sum(y == 1))
    predicted_human = int(np.sum(predictions == 0))
    predicted_ai = int(np.sum(predictions == 1))

    actual_ai_rate = float(np.mean(y == 1))
    predicted_ai_rate = float(np.mean(predictions == 1))
    balanced_accuracy = balanced_accuracy_score(y, predictions)

    if predicted_ai_rate > actual_ai_rate:
        tendency = "The model labels AI more often than its frequency in this dataset."
    elif predicted_ai_rate < actual_ai_rate:
        tendency = "The model labels AI less often than its frequency in this dataset."
    else:
        tendency = "The model's AI prediction rate matches the dataset's AI frequency."

    report = classification_report(
        y,
        predictions,
        labels=[0, 1],
        target_names=["human", "computer/AI"],
        zero_division=0,
    )

    lines = [
        "# Mouse Classifier Evaluation",
        "",
        "## Table of contents",
        "",
        "- [Evaluation summary](#evaluation-summary)",
        "- [Confusion matrix](#confusion-matrix)",
        "- [Class-specific results](#class-specific-results)",
        "- [Prediction tendency](#prediction-tendency)",
        "- [Classification report](#classification-report)",
        "",
        "## Evaluation summary",
        "",
        f"- **Model:** `{model_path}`",
        f"- **Dataset:** `{dataset_dir}`",
        f"- **Usable subsessions:** {total}",
        f"- **Actual human:** {actual_human}",
        f"- **Actual computer/AI:** {actual_ai}",
        f"- **Predicted human:** {predicted_human}",
        f"- **Predicted computer/AI:** {predicted_ai}",
        f"- **Correct:** {proportion(correct, total)}",
        f"- **Incorrect:** {proportion(incorrect, total)}",
        f"- **Accuracy:** {correct / total:.1%}",
        f"- **Balanced accuracy:** {balanced_accuracy:.1%}",
        "",
        "## Confusion matrix",
        "",
        "| Actual \\ Predicted | Human | Computer/AI |",
        "|---|---:|---:|",
        f"| Human | {tn} | {fp} |",
        f"| Computer/AI | {fn} | {tp} |",
        "",
        "## Class-specific results",
        "",
        "| Measure | Result |",
        "|---|---:|",
        f"| Human correctly identified (true negative rate) | {proportion(tn, tn + fp)} |",
        f"| Human incorrectly called AI (false positive rate) | {proportion(fp, tn + fp)} |",
        f"| AI correctly identified (recall) | {proportion(tp, tp + fn)} |",
        f"| AI incorrectly called human (false negative rate) | {proportion(fn, fn + tp)} |",
        "",
        "## Prediction tendency",
        "",
        f"- Actual subsessions that are AI: **{actual_ai_rate:.1%}**",
        f"- Predictions labeled AI: **{predicted_ai_rate:.1%}**",
        f"- Difference (predicted − actual): **{predicted_ai_rate - actual_ai_rate:+.1%}**",
        f"- {tendency}",
        "",
        "## Classification report",
        "",
        "```text",
        report.rstrip(),
        "```",
        "",
    ]
    
    return "\n".join(lines) + "\n"


def main():
    args = parse_args()
    model_path = Path(args.model)
    dataset_dir = Path(args.dataset)

    if not model_path.is_file():
        raise SystemExit(f"Model not found: {model_path}")
    if not dataset_dir.is_dir():
        raise SystemExit(f"Dataset directory not found: {dataset_dir}")

    # Only load a joblib file you trust; loading serialized files can execute code.
    model = joblib.load(model_path)
    X, y, names = load_test_data(dataset_dir)

    predictions = model.predict(X).astype(int)

    probabilities = None
    if hasattr(model, "predict_proba"):
        try:
            probabilities = model.predict_proba(X)
        except (AttributeError, ValueError):
            probabilities = None

    report_text = build_report(
        model_path,
        dataset_dir,
        y,
        predictions,
        names,
        probabilities,
        model,
    )

    print(report_text)

    if args.md:
        output_path = Path(args.md)
        output_path.write_text(report_text, encoding="utf-8")
        print(f"Markdown report saved to {output_path}")


if __name__ == "__main__":
    main()
