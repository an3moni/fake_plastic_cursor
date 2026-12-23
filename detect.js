function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

function percentile90(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const position = 0.9 * (sorted.length - 1);
  const lower = Math.floor(position);
  const fraction = position - lower;
  return (
    sorted[lower] +
    fraction * (sorted[Math.min(lower + 1, sorted.length - 1)] - sorted[lower])
  );
}

function trajectoryFeatures(events) {
  const rows = events
    .filter((e) => Array.isArray(e) && e.length >= 3)
    .map((e) => e.slice(0, 3).map(Number))
    .filter((e) => e.every(Number.isFinite));

  if (!rows.length) throw new Error("No valid movement events.");

  const times = rows.map((r) => r[0]);
  const dx = rows.map((r) => r[1]);
  const dy = rows.map((r) => r[2]);
  const distances = rows.map((_, i) => Math.hypot(dx[i], dy[i]));

  const elapsed = (Math.max(...times) - Math.min(...times)) / 1000;
  const pathLength = distances.reduce((a, b) => a + b, 0);
  const netDistance = Math.hypot(
    dx.reduce((a, b) => a + b, 0),
    dy.reduce((a, b) => a + b, 0),
  );
  const straightness = pathLength > 0 ? netDistance / pathLength : 0;
  const pauseFraction =
    distances.filter((d) => d === 0).length / distances.length;

  const dt = times.slice(1).map((t, i) => (t - times[i]) / 1000);
  const speeds = dt
    .map((gap, i) => (gap > 0 ? distances[i + 1] / gap : null))
    .filter((v) => v !== null);

  const moving = rows
    .map((r) => [r[1], r[2]])
    .filter(([x, y]) => Math.hypot(x, y) > 0);

  let turnMean = 0;
  if (moving.length >= 2) {
    const turns = [];
    for (let i = 1; i < moving.length; i++) {
      const [ax, ay] = moving[i - 1];
      const [bx, by] = moving[i];
      const cosine =
        (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by));
      turns.push(Math.acos(Math.max(-1, Math.min(1, cosine))));
    }
    turnMean = turns.reduce((a, b) => a + b, 0) / turns.length;
  }

  return [
    Math.log1p(rows.length),
    elapsed,
    pathLength,
    netDistance,
    straightness,
    speeds.length ? speeds.reduce((a, b) => a + b, 0) / speeds.length : 0,
    percentile90(speeds),
    speeds.length
      ? Math.sqrt(
          speeds.reduce(
            (sum, v) =>
              sum +
              (v - speeds.reduce((a, b) => a + b, 0) / speeds.length) ** 2,
            0,
          ) / speeds.length,
        )
      : 0,
    pauseFraction,
    turnMean,
    median(dt.filter((gap) => gap >= 0)),
  ];
}

function featuresForOneTrajectory(events) {
  const values = trajectoryFeatures(events);
  // Matches session_features([events]) in the Python training script:
  // click count, mean, standard deviation, median, and maximum.
  return [1, ...values, ...values.map(() => 0), ...values, ...values];
}

function sigmoid(x) {
  if (x >= 0) return 1 / (1 + Math.exp(-x));
  const expX = Math.exp(x);
  return expX / (1 + expX);
}

function predictMovement(events, model) {
  let activations = featuresForOneTrajectory(events).map(
    (value, i) => (value - model.mean[i]) / model.scale[i],
  );

  for (let layer = 0; layer < model.weights.length; layer++) {
    const weights = model.weights[layer];
    const biases = model.biases[layer];
    const isOutputLayer = layer === model.weights.length - 1;

    const next = biases.map((bias, outputIndex) => {
      let value = bias;
      for (let inputIndex = 0; inputIndex < activations.length; inputIndex++) {
        value += activations[inputIndex] * weights[inputIndex][outputIndex];
      }
      return isOutputLayer ? value : Math.max(0, value); // hidden-layer ReLU
    });

    activations = next;
  }

  // This matches the trained sklearn binary MLP (classes 0 and 1).
  const probabilityOfClass1 = sigmoid(activations[0]);
  const probabilities = [1 - probabilityOfClass1, probabilityOfClass1];
  const index = probabilities[1] > probabilities[0] ? 1 : 0;
  const classValue = model.classes[index];

  return {
    label: classValue === 0 ? "human" : "computer/AI",
    probability: probabilities[index],
  };
}

async function load_model(model_path = "model.json") {
  window.model = await (await fetch(model_path)).json();
}
