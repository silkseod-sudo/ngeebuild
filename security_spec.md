# Security Specification & Payload Audit

## 1. Core Data Invariants
1. Every document write requires a verified Firebase Auth identity (`request.auth != null && request.auth.token.email_verified == true`).
2. Users cannot self-assign `admin`, `super_admin`, `pro`, or `premium` roles on registration or profile update.
3. User PII (`email`, `phone`) lives strictly in `/users/{userId}/private/{docId}` readable only by the owner or verified admins.
4. Raw `BANKAI_API_KEY` and `GEMINI_API_KEY` live exclusively in backend environment variables (`process.env`), never in Firestore, browser bundles, or API responses.
5. Credit balances cannot be increased by non-admin users (`balance <= existing.balance`, `totalGranted == existing.totalGranted`).
6. Credit transactions, chat messages, usage logs, and activity logs are append-only immutable records (`update, delete: if false`).
7. All list queries enforce ownership (`resource.data.ownerId == request.auth.uid` or `resource.data.userId == request.auth.uid`) or `isAdmin()`.
8. Every backend AI Gateway route verifies the caller's Firebase ID token (`Authorization: Bearer <token>`) and applies per-user rate limiting and HTTPS SSRF guards on provider base URLs.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. Unauthenticated read on `/users/{uid}/private/info` -> `PERMISSION_DENIED`.
2. Unverified email user writing `/projects/{id}` -> `PERMISSION_DENIED`.
3. Free user creating `/users/{uid}` with `role: "super_admin"` -> `PERMISSION_DENIED`.
4. User updating `/users/{uid}` with `role: "admin"` or extra shadow field `isVerified: true` -> `PERMISSION_DENIED`.
5. Non-owner reading `/projects/{otherProjectId}` -> `PERMISSION_DENIED`.
6. Non-owner listing `/ai_usage_logs` without owner filter -> `PERMISSION_DENIED`.
7. User updating `/credit_balances/{uid}` to increase `balance` -> `PERMISSION_DENIED`.
8. User creating `/credit_transactions/{txId}` with `type: "grant", amount: 5000` -> `PERMISSION_DENIED`.
9. User mutating or deleting an existing `/credit_transactions/{txId}` -> `PERMISSION_DENIED`.
10. Non-admin reading or writing `/api_configurations/bankai` -> `PERMISSION_DENIED`.
11. Non-admin writing `/ai_models/{id}` or `/plans/{id}` -> `PERMISSION_DENIED`.
12. Poisoned 500-char document ID containing `/` or spaces -> `PERMISSION_DENIED`.
