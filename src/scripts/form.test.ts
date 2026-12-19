import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPayload, isValidEmail } from './form.ts';

test('email check accepts real addresses and rejects broken ones', () => {
  assert.ok(isValidEmail(' studio@laperla.fr '));
  for (const bad of ['', 'studio', 'studio@', 'studio@laperla', 'a b@c.fr', 'x@y.f']) assert.equal(isValidEmail(bad), false, bad);
});

test('payload carries the enquiry, the reply-to and the subject', () => {
  const data = new FormData();
  data.set('name', ' Ana '); data.set('email', 'ana@studio.es'); data.set('message', 'A new brand and website');
  data.append('needs', 'Website'); data.append('needs', 'Brand identity');
  const p = buildPayload(data, 'Project enquiry from');
  assert.equal(p._subject, 'Project enquiry from Ana');
  assert.equal(p.email, 'ana@studio.es');
  assert.equal(p.needs, 'Website, Brand identity');
  assert.equal(p._honey, '');
  assert.equal(buildPayload(new FormData(), 'x').needs, '-');
});
