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
- **Correct:** 73/80 (91.2%)
- **Incorrect:** 7/80 (8.8%)
- **Accuracy:** 91.2%
- **Balanced accuracy:** 91.2%

## Confusion matrix

| Actual \ Predicted | Human | Computer/AI |
|---|---:|---:|
| Human | 39 | 1 |
| Computer/AI | 6 | 34 |

## Class-specific results

| Measure | Result |
|---|---:|
| Human correctly identified (true negative rate) | 39/40 (97.5%) |
| Human incorrectly called AI (false positive rate) | 1/40 (2.5%) |
| AI correctly identified (recall) | 34/40 (85.0%) |
| AI incorrectly called human (false negative rate) | 6/40 (15.0%) |

## Prediction tendency

- Actual subsessions that are AI: **50.0%**
- Predictions labeled AI: **43.8%**
- Difference (predicted − actual): **-6.2%**
- The model labels AI less often than its frequency in this dataset.

## Classification report

```text
              precision    recall  f1-score   support

       human       0.87      0.97      0.92        40
 computer/AI       0.97      0.85      0.91        40

    accuracy                           0.91        80
   macro avg       0.92      0.91      0.91        80
weighted avg       0.92      0.91      0.91        80
```

