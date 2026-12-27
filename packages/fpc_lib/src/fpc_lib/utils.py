import numpy as np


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
