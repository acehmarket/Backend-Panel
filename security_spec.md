# Security Specification — Haze Editorial Firestore Rules

## 1. Data Invariants
1. **PII Isolation**: Sensitive PII (`encryptedEmail`, `encryptedPhone`, `encryptedAddress`, `encryptedNationalId`) lives exclusively in `/users/{userId}/private/{docId}` and is readable/writable only by the owning verified user (`request.auth.uid == userId`) or a verified admin.
2. **No Self-Assigned Roles**: On `/users/{userId}` creation, a non-admin user may only create a profile with `roleId == 'contributor'` or `'subscriber'` and cannot elevate themselves to `super_admin` or `managing_editor`, nor modify `roleId` on update.
3. **Author Integrity**: On `/articles/{articleId}` and `/gallery/{assetId}`, `authorId` / `ownerId` must equal `request.auth.uid` on creation and is immutable afterward.
4. **Terminal State Locking**: Once an article reaches `status == 'archived'`, non-admin users cannot update it.
5. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`, and `createdAt` is immutable on update.
6. **Path Variable Hardening**: Every single-document target checks `isValidId(id)` (`^[a-zA-Z0-9_\\-]+$`, length <= 128).
7. **Secure List Queries**: `allow list` never grants blanket reads to signed-in users; every `allow list` checks `resource.data` ownership/visibility or `isAdmin()`.
8. **Guide Governance**: `/guides/{guideId}` is readable publicly only when `isPublished == true` (or by its author/admin), and writable strictly by verified admins with validated slugs, categories, and server timestamps.

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on User Create**: `{ uid: "u1", displayName: "Eve", roleId: "contributor", isAdmin: true, createdAt: serverTime, updatedAt: serverTime }`
2. **Self-Privilege Escalation on User Create**: `{ uid: "u1", displayName: "Eve", roleId: "super_admin", createdAt: serverTime, updatedAt: serverTime }`
3. **Role Tampering on User Update**: `{ roleId: "super_admin", updatedAt: serverTime }` by non-admin owner.
4. **Unverified Email Spoof**: Signed in with `email_verified: false` claiming admin email `'acehmarket.kontak@gmail.com'`.
5. **Cross-User PII Read**: Non-admin `u2` reading `/users/u1/private/pii`.
6. **Blanket Article Scraping**: Querying `/articles` without filtering `status == 'published'` or `authorId == request.auth.uid`.
7. **Author Spoofing on Article Create**: `{ authorId: "victimUid", ... }` submitted by `attackerUid`.
8. **Immutable Field Overwrite on Article Update**: Changing `authorId` or `createdAt` on existing article.
9. **Archived Article Mutation**: Non-admin updating an article whose existing `status == 'archived'`.
10. **Client-Forged Timestamp**: Setting `createdAt` to a past timestamp instead of `request.time`.
11. **Oversized Payload / ID Poisoning**: Document ID > 128 chars or `body` > 30,000 chars or `permissions` array > 20 items.
12. **Direct Admin Table Write**: Non-admin writing to `/admins/{uid}` to grant themselves admin privileges.
