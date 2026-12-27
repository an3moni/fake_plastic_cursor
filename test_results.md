# Mouse Classifier Evaluation

## Table of contents

- [Evaluation summary](#evaluation-summary)
- [Confusion matrix](#confusion-matrix)
- [Class-specific results](#class-specific-results)
- [Prediction tendency](#prediction-tendency)
- [Classification report](#classification-report)

## Evaluation summary

- **Model:** `mouse_classifier.joblib`
- **Dataset:** `test_dataset`
- **Usable subsessions:** 80
- **Actual human:** 40
- **Actual computer/AI:** 40
- **Predicted human:** 45
- **Predicted computer/AI:** 35
- **Correct:** 71/80 (88.8%)
- **Incorrect:** 9/80 (11.2%)
- **Accuracy:** 88.8%
- **Balanced accuracy:** 88.8%

## Confusion matrix

| Actual \ Predicted | Human | Computer/AI |
|---|---:|---:|
| Human | 38 | 2 |
| Computer/AI | 7 | 33 |

## Class-specific results

| Measure | Result |
|---|---:|
| Human correctly identified (true negative rate) | 38/40 (95.0%) |
| Human incorrectly called AI (false positive rate) | 2/40 (5.0%) |
| AI correctly identified (recall) | 33/40 (82.5%) |
| AI incorrectly called human (false negative rate) | 7/40 (17.5%) |

## Prediction tendency

- Actual subsessions that are AI: **50.0%**
- Predictions labeled AI: **43.8%**
- Difference (predicted − actual): **-6.2%**
- The model labels AI less often than its frequency in this dataset.

## Classification report

```text
              precision    recall  f1-score   support

       human       0.84      0.95      0.89        40
 computer/AI       0.94      0.82      0.88        40

    accuracy                           0.89        80
   macro avg       0.89      0.89      0.89        80
weighted avg       0.89      0.89      0.89        80
```

