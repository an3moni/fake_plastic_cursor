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
- **Predicted human:** 33
- **Predicted computer/AI:** 47
- **Correct:** 61/80 (76.2%)
- **Incorrect:** 19/80 (23.8%)
- **Accuracy:** 76.2%
- **Balanced accuracy:** 76.2%

## Confusion matrix

| Actual \ Predicted | Human | Computer/AI |
|---|---:|---:|
| Human | 27 | 13 |
| Computer/AI | 6 | 34 |

## Class-specific results

| Measure | Result |
|---|---:|
| Human correctly identified (true negative rate) | 27/40 (67.5%) |
| Human incorrectly called AI (false positive rate) | 13/40 (32.5%) |
| AI correctly identified (recall) | 34/40 (85.0%) |
| AI incorrectly called human (false negative rate) | 6/40 (15.0%) |

## Prediction tendency

- Actual subsessions that are AI: **50.0%**
- Predictions labeled AI: **58.8%**
- Difference (predicted − actual): **+8.8%**
- The model labels AI more often than its frequency in this dataset.

## Classification report

```text
              precision    recall  f1-score   support

       human       0.82      0.68      0.74        40
 computer/AI       0.72      0.85      0.78        40

    accuracy                           0.76        80
   macro avg       0.77      0.76      0.76        80
weighted avg       0.77      0.76      0.76        80
```

