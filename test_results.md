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
- **Predicted human:** 81
- **Predicted computer/AI:** 78
- **Correct:** 142/159 (89.3%)
- **Incorrect:** 17/159 (10.7%)
- **Accuracy:** 89.3%
- **Balanced accuracy:** 89.3%

## Confusion matrix

| Actual \ Predicted | Human | Computer/AI |
|---|---:|---:|
| Human | 72 | 8 |
| Computer/AI | 9 | 70 |

## Class-specific results

| Measure | Result |
|---|---:|
| Human correctly identified (true negative rate) | 72/80 (90.0%) |
| Human incorrectly called AI (false positive rate) | 8/80 (10.0%) |
| AI correctly identified (recall) | 70/79 (88.6%) |
| AI incorrectly called human (false negative rate) | 9/79 (11.4%) |

## Prediction tendency

- Actual subsessions that are AI: **49.7%**
- Predictions labeled AI: **49.1%**
- Difference (predicted − actual): **-0.6%**
- The model labels AI less often than its frequency in this dataset.

## Classification report

```text
              precision    recall  f1-score   support

       human       0.89      0.90      0.89        80
 computer/AI       0.90      0.89      0.89        79

    accuracy                           0.89       159
   macro avg       0.89      0.89      0.89       159
weighted avg       0.89      0.89      0.89       159
```

