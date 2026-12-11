# Security Specification — FSena Finance Firestore Rules

## 1. Data Invariants
1. **Personal Workspace Ownership**: Every `/users/{userId}` document must have `uid == userId == request.auth.uid`, with `email_verified == true`.
2. **Shared System Membership Gate**: Every `/systems/{systemId}` document and its subcollections (`accounts`, `cards`, `categories`, `transactions`) can only be read or written by the master owner (`fernandobatistasena@gmail.com` with `email_verified == true`) or by a verified Gmail account whose `/allowed_emails/{email}` document has `active == true` AND `systemId == systemId`.
3. **Master Gate on Subcollections**: Every `Account`, `CreditCard`, `Category`, and `Transaction` document lives either under `/users/{userId}/...` (parent `/users/{userId}` exists with `uid == request.auth.uid`) or under `/systems/{systemId}/...` (parent `/systems/{systemId}` exists with `id == systemId`).
4. **Identity & Workspace Integrity**: Every subcollection document stores `ownerId == workspaceId` (`userId` for personal workspaces, `systemId` for shared systems), and `ownerId` and `id` must match the path IDs and remain immutable on update.
5. **Email Allowlist Consistency**: Any `/allowed_emails/{emailId}` with a non-empty `systemId` must reference an existing `/systems/{systemId}` document (`exists(...)`). Only the master owner may list, create, update, or delete `/allowed_emails/{emailId}` or `/systems/{systemId}`.
6. **Strict Key Allowlisting & Temporal Integrity**: Every `create` validates `keys().hasAll(...) && keys().hasOnly(...)` and `createdAt == request.time && updatedAt == request.time`; every `update` uses action-based `affectedKeys().hasOnly(...)` and enforces `createdAt == existing().createdAt && updatedAt == request.time`.
7. **Secure List Queries**: Every `allow list` validates membership/ownership and `resource.data.ownerId == workspaceId` (or `createdByEmail`/`addedByEmail == 'fernandobatistasena@gmail.com'`).

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Workspace Read**: `GET /users/userA` or `GET /systems/sys_1` with `request.auth == null`.
2. **Cross-Tenant Account Read**: `GET /users/userA/accounts/acc_1` signed in as `userB`.
3. **Cross-System Access Attempt**: `GET /systems/sys_2/transactions/tx_1` signed in as an allowed email bound to `sys_1` (or unbound `""`).
4. **Disabled Member Instant Revocation**: `LIST /systems/sys_1/accounts` when `/allowed_emails/{email}` has `active: false`.
5. **Identity / Workspace Spoofing on Create**: `CREATE /systems/sys_1/transactions/tx_1` with `ownerId: "sys_2"`.
6. **Unverified Email Write**: `CREATE /systems/sys_1/accounts/acc_1` with `token.email_verified == false`.
7. **Shadow / Ghost Field Injection**: `CREATE /systems/sys_1` or `/allowed_emails/{email}` including extra field `"isAdmin": true`.
8. **Orphaned System Binding**: `CREATE /allowed_emails/foo@gmail.com` with `systemId: "sys_nonexistent"`.
9. **Unauthorized System Creation**: `CREATE /systems/sys_rogue` signed in as a non-master allowed user.
10. **Immutable Field Mutation**: `UPDATE /systems/sys_1/transactions/tx_1` attempting to mutate `createdAt`, `id`, or `ownerId`, or a non-master attempting to rename `/systems/sys_1`.
11. **Client-Forged Timestamp**: `CREATE /systems/sys_1/accounts/acc_1` with `createdAt` set to a client timestamp instead of `request.time`.
12. **Unauthorized Blanket List**: `LIST /systems` or `LIST /allowed_emails` by any non-master user.
