import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesContent = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8'));

test('firestore.rules includes rules_version 2 and default deny catch-all', () => {
  assert.match(rulesContent, /rules_version\s*=\s*'2';/);
  assert.match(rulesContent, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('every blueprint collection path has a matching rules block', () => {
  const expectedMatches = ['admins', 'users', 'private', 'roles', 'articles', 'categories', 'pages', 'guides', 'gallery', 'notifications', 'siteSettings', 'siteProfiles', 'adSlots', 'chatMessages', 'mailMessages'];
  for (const col of expectedMatches) {
    assert.ok(rulesContent.includes(`match /${col}/`), `Missing match block for ${col}`);
  }
  assert.ok(blueprint.firestore['/users/{userId}/private/{docId}'], 'Private PII subcollection must exist in blueprint');
  assert.ok(blueprint.firestore['/categories/{categoryId}'], 'categories collection must exist in blueprint');
  assert.ok(blueprint.firestore['/pages/{pageId}'], 'pages collection must exist in blueprint');
  assert.ok(blueprint.firestore['/guides/{guideId}'], 'guides collection must exist in blueprint');
  assert.ok(blueprint.firestore['/siteSettings/{settingId}'], 'siteSettings collection must exist in blueprint');
  assert.ok(blueprint.firestore['/siteProfiles/{profileId}'], 'siteProfiles collection must exist in blueprint');
  assert.ok(blueprint.firestore['/adSlots/{slotId}'], 'adSlots collection must exist in blueprint');
  assert.ok(blueprint.firestore['/chatMessages/{messageId}'], 'chatMessages collection must exist in blueprint');
  assert.ok(blueprint.firestore['/mailMessages/{mailId}'], 'mailMessages collection must exist in blueprint');
});

test('rules enforce email_verified, isValidId, and server request.time timestamps', () => {
  assert.match(rulesContent, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesContent, /function isValidId\(id\)/);
  assert.match(rulesContent, /request\.time/);
  assert.doesNotMatch(rulesContent, /allow list:\s*if\s*isSignedIn\(\);/);
});
