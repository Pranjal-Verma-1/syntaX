# Resume project entry

**syntaX | Browser-based AI code assistant for Java and Python**

JavaScript, HTML, CSS, Cloudflare Workers, Cloudflare D1, Google Gemini API, Firebase Authentication, Cloud Firestore

- Built a responsive Java and Python code workspace with syntax highlighting, selection-aware AI explanations, bug analysis, and reviewable, undoable edits.
- Implemented a server-side Gemini integration with input validation and atomic D1 rate limiting for guest, account, IP, and site-wide traffic. Added HTTP 429 retry guidance and fail-closed handling when quota storage is unavailable.
- Integrated Google sign-in and owner-scoped Firestore project management with version preconditions for updates and deletes. Verified access rules and stale-write rejection with the Firestore emulator.

[GitHub](https://github.com/Pranjal-Verma-1/syntaX) · [Live demo](https://syntax-visual-kit.sharphaven514.chatgpt.site/)
