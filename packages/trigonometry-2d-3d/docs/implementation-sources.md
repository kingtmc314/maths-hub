# Question-file extraction sources

The calculator remains a static React app so the new features can run on GitHub Pages without a secret server key. Question data is processed in the browser; OCR engine / language files may be downloaded from a CDN.

- Tesseract.js official repository: https://github.com/naptha/tesseract.js/ — verified browser createWorker / recognize / terminate flow; traditional Chinese language `chi_tra` may be combined with English. The engine does not directly read PDFs and does not interpret arbitrary mathematical diagrams.
- Mozilla PDF.js official repository: https://github.com/mozilla/pdf.js/ — verified the `pdfjs-dist` distribution for browser PDF parsing and text extraction.

Sources reviewed on 2026-11-24. Recognition output must be editable and validated before replacing the current model. Rule-based mathematical-condition parsing is deliberately conservative; do not describe it as unrestricted AI understanding.
