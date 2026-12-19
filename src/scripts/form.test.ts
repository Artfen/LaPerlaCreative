import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidEmail } from './form.ts';

test('email check accepts real addresses and rejects broken ones', () => {
  assert.ok(isValidEmail(' studio@laperla.fr '));
  for (const bad of ['', 'studio', 'studio@', 'studio@laperla', 'a b@c.fr', 'x@y.f']) assert.equal(isValidEmail(bad), false, bad);
});
