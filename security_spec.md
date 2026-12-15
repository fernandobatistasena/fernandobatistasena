# Security Specification — FSena Finance 3-Tier Multi-Tenant Firestore Rules

## 1. Data Invariants
1. **3-Tier Role Hierarchy**:
   - **Master (`fernandobatistasena@gmail.com`, `email_verified == true`)**: Creates/renames/suspends/deletes `/systems/{systemId}` companies, defines company `admin` and `member` emails in `/allowed_emails/{emailId}`, and never appears in client-facing `/allowed_emails` queries.
   - **Company Admin (`role == 'admin'` in `/allowed_emails/{email}`, bound to `systemId`)**: Accesses only their assigned `/systems/{systemId}` workspace (when both email and company are `active == true`). May list, create, activate/block, and delete ONLY secondary (`role == 'member'`) emails scoped strictly to their own `systemId`. Cannot view Master, cannot view other companies, cannot promote/edit/delete admins, and cannot mutate company `active` or `name`.
   - **Company Member (`role == 'member'` in `/allowed_emails/{email}`, bound to `systemId`)**: Accesses only their assigned active `/systems/{systemId}` financial workspace; has zero `list`/`create`/`update`/`delete` access on `/allowed_emails`.
2. **Company Isolation (Master Gate)**: Every subcollection document under `/systems/{systemId}/...` requires parent `/systems/{systemId}` to exist with `id == systemId` and `active == true` (except Master inspection) and `ownerId == systemId` immutable on update.
3. **Personal Workspace Isolation**: `/users/{userId}` and its subcollections are strictly gated on `request.auth.uid == userId` and `ownerId == userId`.
4. **Email Allowlist Integrity & Self-Onboarding**: Any `/allowed_emails/{emailId}` doc enforces `email == emailId`, `emailId != 'fernandobatistasena@gmail.com'`, `role in ['admin', 'member']`, `addedByUid == request.auth.uid`, `addedByEmail == request.auth.token.email.lower()`, and valid existing `systemId` when non-empty. An active verified user may complete their own onboarding ONLY by updating `['label', 'phone', 'onboardingCompleted', 'updatedAt']` on their own `/allowed_emails/{email}` doc with `onboardingCompleted == true`, non-empty `label`, and valid `phone` length (8–30), without mutating `role`, `systemId`, or `active`.
5. **Strict Key Allowlisting & Temporal Integrity**: Every `create` enforces `keys().hasAll(...) && keys().hasOnly(...)` and `createdAt == request.time && updatedAt == request.time`; every `update` enforces `createdAt == existing().createdAt && updatedAt == request.time` and action-scoped `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Workspace Read**: `GET /systems/sys_fernando` with `request.auth == null`.
2. **Cross-Company Financial Read**: `LIST /systems/sys_thales/transactions` signed in as Fernando's admin or member account.
3. **Cross-Company Email Injection**: Fernando (`admin` of `sys_fernando`) attempting `CREATE /allowed_emails/hack@gmail.com` with `systemId: "sys_thales"`.
4. **Privilege Escalation by Company Admin or Self-Onboarding**: Fernando or a `'member'` attempting `UPDATE /allowed_emails/self@gmail.com` changing `role` to `'admin'`, `systemId`, or `active` during onboarding.
5. **Blanket User Scrape by Company Admin**: Fernando calling `LIST /allowed_emails` without `where('systemId', '==', 'sys_fernando')`.
6. **Secondary Member Managing Users**: A `'member'` (employee/spouse) attempting `CREATE`, `LIST`, or `DELETE` on `/allowed_emails`, or updating another user's `/allowed_emails/{other}` doc.
7. **Suspended Company Access**: A `'admin'` or `'member'` attempting `LIST /systems/sys_fernando/accounts` or `UPDATE /allowed_emails/{self}` when `/systems/sys_fernando.active == false`.
8. **Disabled Member Instant Revocation**: A blocked email (`active: false`) attempting `GET /systems/sys_fernando/accounts/acc_1` or self-onboarding update.
9. **Company Admin Renaming or Deleting Company**: Fernando attempting `UPDATE /systems/sys_fernando` changing `name` or `active`, or `DELETE /systems/sys_fernando`.
10. **Admin Deleting Another Admin**: Fernando attempting `DELETE /allowed_emails/other_admin@gmail.com` where `role == 'admin'`.
11. **Shadow / Ghost Field Injection**: `CREATE /allowed_emails/foo@gmail.com` with extra field `"isMaster": true` or `createdAt` forged in the past, or `phone` > 30 chars.
12. **Master Impersonation / Spoofing**: `CREATE /systems/sys_rogue` signed in with `email_verified == false` or a non-master Gmail.
