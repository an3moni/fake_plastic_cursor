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
- **Usable subsessions:** 159
- **Actual human:** 80
- **Actual computer/AI:** 79
- **Predicted human:** 102
- **Predicted computer/AI:** 57
- **Correct:** 135/159 (84.9%)
- **Incorrect:** 24/159 (15.1%)
- **Accuracy:** 84.9%
- **Balanced accuracy:** 84.8%

## Confusion matrix

| Actual \ Predicted | Human | Computer/AI |
|---|---:|---:|
| Human | 79 | 1 |
| Computer/AI | 23 | 56 |

## Class-specific results

| Measure | Result |
|---|---:|
| Human correctly identified (true negative rate) | 79/80 (98.8%) |
| Human incorrectly called AI (false positive rate) | 1/80 (1.2%) |
| AI correctly identified (recall) | 56/79 (70.9%) |
| AI incorrectly called human (false negative rate) | 23/79 (29.1%) |

## Prediction tendency

- Actual subsessions that are AI: **49.7%**
- Predictions labeled AI: **35.8%**
- Difference (predicted − actual): **-13.8%**
- The model labels AI less often than its frequency in this dataset.

## Classification report

```text
              precision    recall  f1-score   support

       human       0.77      0.99      0.87        80
 computer/AI       0.98      0.71      0.82        79

    accuracy                           0.85       159
   macro avg       0.88      0.85      0.85       159
weighted avg       0.88      0.85      0.85       159
```

