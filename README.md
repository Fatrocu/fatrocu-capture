# Fatrocu Capture

A phone camera for receipts and documents. Everything runs in the browser.

## MVP plan

1. Request the rear camera over HTTPS. Use motion sensors for a perspective grid and a level indicator. A camera pointing straight down at a horizontal page reads 90°.
2. Locate the page locally, outline it and estimate image quality on small frames. Require at least 95/100 on the frame being saved.
3. Save the original camera frame as a JPEG in a persistent browser gallery. Allow viewing, downloading and deleting individual photos.
4. Test with synthetic images and simulated camera input, then publish on GitHub Pages. Calibrate further on physical phones.

No server, analytics, model downloads or cloud processing.

## Using Capture

Open [Capture](https://fatrocu.github.io/fatrocu-capture/) in a phone browser. Tap the white shutter or the center of the viewfinder and allow camera access. If the preview shows **Enable tilt**, tap it to grant orientation access separately. If access to orientation is unavailable you can still take photos. The grid toggle sits at bottom right. A flashlight control appears on supported cameras.

If live preview stalls, tap **Use phone camera** without waiting. The browser can open a camera app or a file picker. Capture checks the photo after it returns and only saves scores of 95 or higher to its gallery. This path has no live grid or tilt indicator. The camera app may keep its own original. Capture limits the saved copy to 3200 pixels on its longer side.

After a live camera timeout, tapping the retry prompt tests the browser's default camera, which can be front-facing.

Place a single document against a contrasting surface with some margin. The outline follows the largest paper-like region. Hold the phone parallel to a tabletop with the rear camera pointing down. The level turns green within 1° of the target, yellow within 8° and red beyond. It measures phone orientation relative to gravity and assumes a horizontal surface.

The shutter enables at 95/100 and checks the exact captured frame again. Open the bottom-left thumbnail to review, download or delete. Camera use stops when the page is hidden. Return and tap to resume.

## Limits and privacy

- This is a visual heuristic, not OCR. A grayscale histogram split, connected components and a simplified convex hull locate the page. Interior edge strength, detail density, brightness and frame coverage estimate quality. Patterned objects can pass. Sparse text, shadows, long receipts and low contrast can prevent capture. Always check the saved image.
- The preview is analyzed about five times per second at up to 480 pixels on its longer side. Saved JPEGs use the visible crop of the browser camera stream. No overlays are burned in.
- IndexedDB holds JPEGs and thumbnails in this browser on this device. Other code served on the same origin shares that storage boundary. Private browsing, clearing site data or storage eviction can remove photos. Download important files separately.

## Development

Serve this directory with a static web server on localhost or HTTPS. No build step or runtime dependencies. Run `node --test vision.test.mjs` for synthetic framing, blur, clipping, contrast and blank-page checks. Camera and orientation behavior still need validation on physical devices.
