import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { VALIDATION_LIMITS } from '../../utils/validation';

const ROOT = process.cwd();
const rulesText = readFileSync(resolve(ROOT, 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(readFileSync(resolve(ROOT, 'firebase-blueprint.json'), 'utf8'));
const securitySpecText = readFileSync(resolve(ROOT, 'security_spec.md'), 'utf8');

describe('Firestore Rules, Blueprint & Security Spec Contracts', () => {
  it('enforces rules_version 2 and default-deny catch-all block', () => {
    expect(rulesText).toContain("rules_version = '2';");
    expect(rulesText).toMatch(/match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
  });

  it('covers every collection declared in firebase-blueprint.json inside firestore.rules', () => {
    const paths = Object.keys(blueprint.firestore || {});
    expect(paths).toContain('/platform_admins/{emailId}');
    expect(paths).toContain('/allowed_emails/{emailId}');
    expect(paths).toContain('/systems/{systemId}');
    expect(paths).toContain('/systems/{systemId}/accounts/{accountId}');
    expect(paths).toContain('/systems/{systemId}/cards/{cardId}');
    expect(paths).toContain('/systems/{systemId}/categories/{categoryId}');
    expect(paths).toContain('/systems/{systemId}/transactions/{transactionId}');
    expect(paths).toContain('/users/{userId}');
    expect(paths).toContain('/users/{userId}/accounts/{accountId}');
    expect(paths).toContain('/users/{userId}/cards/{cardId}');
    expect(paths).toContain('/users/{userId}/categories/{categoryId}');
    expect(paths).toContain('/users/{userId}/transactions/{transactionId}');

    expect(rulesText).toContain('match /platform_admins/{emailId}');
    expect(rulesText).toContain('match /allowed_emails/{emailId}');
    expect(rulesText).toContain('match /systems/{systemId}');
    expect(rulesText).toContain('match /users/{userId}');
    expect(rulesText).toContain('match /accounts/{accountId}');
    expect(rulesText).toContain('match /cards/{cardId}');
    expect(rulesText).toContain('match /categories/{categoryId}');
    expect(rulesText).toContain('match /transactions/{txId}');
  });

  it('keeps category icon regex and archived field synchronized across validation, blueprint, and rules', () => {
    expect(VALIDATION_LIMITS.ICON_REGEX.source).toBe('^[a-z0-9-]+$');
    expect(blueprint.entities.Category.properties.icon.pattern).toBe('^[a-z0-9\\-]+$');
    expect(rulesText).toContain("data.icon.matches('^[a-z0-9\\\\-]+$')");

    expect(blueprint.entities.Account.properties.archived.type).toBe('boolean');
    expect(blueprint.entities.CreditCard.properties.archived.type).toBe('boolean');
    expect(blueprint.entities.Category.properties.archived.type).toBe('boolean');
    expect(rulesText).toContain("!('archived' in data) || data.archived is bool");
    expect(rulesText).toContain("affectedKeys().hasOnly(['name', 'type', 'initialBalance', 'pixKey', 'color', 'archived', 'updatedAt'])");
    expect(rulesText).toContain("affectedKeys().hasOnly(['name', 'limit', 'closingDay', 'dueDay', 'color', 'archived', 'updatedAt'])");
    expect(rulesText).toContain("affectedKeys().hasOnly(['name', 'type', 'icon', 'color', 'archived', 'updatedAt'])");
  });

  it('requires verified Google email and dynamic platform_admins authorization for Master privileges', () => {
    expect(rulesText).toContain('request.auth.token.email_verified == true');
    expect(rulesText).toContain('function isListedPlatformAdmin()');
    expect(rulesText).toContain('function isMasterOwner()');
    expect(rulesText).toContain('hasBootstrapMasterEmail() || isListedPlatformAdmin()');
    expect(rulesText).toContain('!exists(/databases/$(database)/documents/allowed_emails/$(emailId))');
    expect(rulesText).toContain('!exists(/databases/$(database)/documents/platform_admins/$(emailId))');
  });

  it('enforces atomic mutual existence for client self-onboarding and strict tenant isolation on queries', () => {
    expect(rulesText).toContain('existsAfter(/databases/$(database)/documents/systems/$(incoming().systemId))');
    expect(rulesText).toContain('existsAfter(/databases/$(database)/documents/allowed_emails/$(request.auth.token.email.lower()))');
    expect(rulesText).toContain('allow list: if hasSystemAccess(systemId) && existing().ownerId == systemId;');
    expect(rulesText).toContain('allow list: if isOwner(userId) && existing().ownerId == userId;');
    expect(rulesText).toContain('allow list: if false;');
  });

  it('documents platform_admins and archiving contracts in security_spec.md', () => {
    expect(securitySpecText).toContain('/platform_admins/{emailId}');
    expect(securitySpecText).toContain('archived');
    expect(securitySpecText).toContain('Dirty Dozen');
  });
});
