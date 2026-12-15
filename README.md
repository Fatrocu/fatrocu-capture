# Fatrocu Capture

A phone camera for receipts and documents. Everything runs in the browser.

## MVP plan

1. Request the rear camera over HTTPS. Use motion sensors for a perspective grid and a level indicator. A camera pointing straight down at a horizontal page reads 90°.
2. Locate the page locally, outline it and estimate image quality on small frames. Require at least 95/100 on the frame being saved.
3. Save the original camera frame as a JPEG in a persistent browser gallery. Allow viewing, downloading and deleting individual photos.
4. Test with synthetic images and simulated camera input, then publish on GitHub Pages. Calibrate further on physical phones.

No server, analytics, model downloads or cloud processing.
