# Library generic-engine regression

```json
{
  "invariant": true,
  "programs": 55,
  "cases": 205,
  "executions": 425,
  "passed": 425,
  "failed": 0,
  "syntaxChecks": 110,
  "syntaxFailed": 0,
  "experimental": [],
  "capacityBlocked": [
    "fx-3650PII/eq-cubic-full: 467 B",
    "fx-3650PII/date-shift: 533 B"
  ],
  "hardwareVerified": false,
  "precisionPolicy": "unchanged 15-significant-digit engine; no global precision changes",
  "allCapacityNumbersEstimated": true
}
```

Mathematical execution and model syntax are checked separately from storage. Date shift and full cubic use native seven-variable source but exceed the 3650 shared capacity; only the capacity-respecting model pipeline certifies that save refusal. No hardware certification.
