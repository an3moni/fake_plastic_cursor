import json
import sys
import warnings
from pathlib import Path

import joblib
import numpy as np
from sklearn.exceptions import ConvergenceWarning
from sklearn.metrics import classification_report, confusion_matrix
from sklearn.model_selection import train_test_split
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

DATASET_DIR = Path(sys.argv[1] if len(sys.argv) > 1 else "dataset")
MODEL_PATH = Path(sys.argv[2] if len(sys.argv) > 2 else "mouse_classifier.joblib")
RANDOM_STATE = 42


def trajectory_features(events):
    """Extract features from one click's array of [timestamp_ms, dx, dy] rows."""
    rows = []

    for event in events:
        if not isinstance(event, (list, tuple)) or len(event) < 3:
            continue
        try:
            timestamp, dx, dy = map(float, event[:3])
        except (TypeError, ValueError):
            continue
        if np.isfinite(timestamp) and np.isfinite(dx) and np.isfinite(dy):
            rows.append((timestamp, dx, dy))

    if not rows:
        return None

    data = np.asarray(rows, dtype=float)
    timestamps = data[:, 0]
    dx, dy = data[:, 1], data[:, 2]

    # Date.now() timestamps are in milliseconds.
    elapsed = np.maximum(0.0, (timestamps.max() - timestamps.min()) / 1000.0)
    distances = np.hypot(dx, dy)
    path_length = float(distances.sum())
    net_distance = float(np.hypot(dx.sum(), dy.sum()))
    straightness = net_distance / path_length if path_length > 0 else 0.0
    pause_fraction = float(np.mean(distances == 0))

    # Use each event's movement divided by the time since the preceding event.
    dt = np.diff(timestamps) / 1000.0
    valid = dt > 0
    speeds = distances[1:][valid] / dt[valid] if len(dt) else np.array([])

    # Average change in direction between consecutive nonzero movement vectors.
    vectors = np.column_stack((dx, dy))
    norms = np.linalg.norm(vectors, axis=1)
    moving = vectors[norms > 0]
    if len(moving) >= 2:
        unit = moving / np.linalg.norm(moving, axis=1, keepdims=True)
        cos_angles = np.sum(unit[:-1] * unit[1:], axis=1)
        turn_mean = float(np.mean(np.arccos(np.clip(cos_angles, -1, 1))))
    else:
        turn_mean = 0.0

    median_gap = float(np.median(dt[dt >= 0])) if np.any(dt >= 0) else 0.0

    return np.array(
        [
            np.log1p(len(rows)),
            elapsed,
            path_length,
            net_distance,
            straightness,
            float(np.mean(speeds)) if len(speeds) else 0.0,
            float(np.percentile(speeds, 90)) if len(speeds) else 0.0,
            float(np.std(speeds)) if len(speeds) else 0.0,
            pause_fraction,
            turn_mean,
            median_gap,
        ],
        dtype=float,
    )


def session_features(session):
    """Summarize the click trajectories in one session."""
    if not isinstance(session, list):
        raise ValueError("Expected the session JSON to be a top-level array.")

    click_features = [
        features
        for click in session
        if isinstance(click, list)
        if (features := trajectory_features(click)) is not None
    ]

    if not click_features:
        raise ValueError("Session contains no usable movement events.")

    values = np.vstack(click_features)

    # Fixed-length summary, regardless of the number of clicks.
    return np.concatenate(
        [
            np.array([len(click_features)], dtype=float),
            values.mean(axis=0),
            values.std(axis=0),
            np.median(values, axis=0),
            values.max(axis=0),
        ]
    )


def load_dataset():
    X, y, files = [], [], []

    for path in sorted(DATASET_DIR.glob("*")):
        if not path.is_file():
            continue

        prefix = path.name.lower()
        if prefix.startswith("h_"):
            label = 0  # human
        elif prefix.startswith("c_"):
            label = 1  # computer/AI
        else:
            continue

        try:
            with path.open("r", encoding="utf-8") as f:
                session = json.load(f)
            features = session_features(session)
        except (OSError, json.JSONDecodeError, ValueError) as exc:
            print(f"Skipping {path}: {exc}")
            continue

        X.append(features)
        y.append(label)
        files.append(path.name)

    if not X:
        raise SystemExit(f"No usable h_*/c_* session files found in {DATASET_DIR}.")

    return np.asarray(X), np.asarray(y), files


def main():
    X, y, files = load_dataset()
    class_counts = np.bincount(y, minlength=2)

    if np.any(class_counts < 2):
        raise SystemExit(
            "Need at least 2 usable sessions from each class for a stratified split."
        )

    indices = np.arange(len(y))

    test_count = max(2, int(np.ceil(0.2 * len(y))))

    train_idx, test_idx = train_test_split(
        indices,
        test_size=test_count,
        random_state=RANDOM_STATE,
        stratify=y,
    )

    model = make_pipeline(
        StandardScaler(),
        MLPClassifier(
            hidden_layer_sizes=(32, 16),
            activation="relu",
            alpha=0.01,
            max_iter=500,
            random_state=RANDOM_STATE,
        ),
    )

    with warnings.catch_warnings():
        warnings.simplefilter("default", ConvergenceWarning)
        model.fit(X[train_idx], y[train_idx])

    predictions = model.predict(X[test_idx])

    print(f"Usable sessions: {len(y)}")
    print(f"Training sessions: {len(train_idx)}; test sessions: {len(test_idx)}")
    print("All:", dict(zip(*np.unique(y, return_counts=True))))
    print("Train:", dict(zip(*np.unique(y[train_idx], return_counts=True))))
    print("Test:", dict(zip(*np.unique(y[test_idx], return_counts=True))))
    print("\nConfusion matrix (rows=true, columns=predicted; 0=human, 1=computer/AI):")
    print(confusion_matrix(y[test_idx], predictions, labels=[0, 1]))
    print("\nTest-set report:")
    print(
        classification_report(
            y[test_idx],
            predictions,
            labels=[0, 1],
            target_names=["human", "computer/AI"],
            zero_division=0,
        )
    )

    joblib.dump(model, MODEL_PATH)
    print(f"Saved model to {MODEL_PATH}")


if __name__ == "__main__":
    main()
