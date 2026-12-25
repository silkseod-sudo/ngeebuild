import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWhatsappUrl,
  DEFAULT_SUPPORT_HOURS,
  DEFAULT_SUPPORT_WHATSAPP,
  formatWhatsappDisplay,
  normalizeWhatsappNumber,
} from '../src/types';

test('default support WhatsApp number is 08212465484 and resolves to valid wa.me link', () => {
  assert.equal(DEFAULT_SUPPORT_WHATSAPP, '08212465484');
  assert.ok(DEFAULT_SUPPORT_HOURS.length > 0);
  assert.equal(normalizeWhatsappNumber(DEFAULT_SUPPORT_WHATSAPP), '628212465484');
  assert.equal(formatWhatsappDisplay(DEFAULT_SUPPORT_WHATSAPP), '+62 821-2465-484');
  assert.equal(
    buildWhatsappUrl(DEFAULT_SUPPORT_WHATSAPP, 'Halo CS'),
    'https://wa.me/628212465484?text=Halo%20CS'
  );
});

test('normalizeWhatsappNumber handles local, +62, and raw international formats', () => {
  assert.equal(normalizeWhatsappNumber('08212465484'), '628212465484');
  assert.equal(normalizeWhatsappNumber('8212465484'), '628212465484');
  assert.equal(normalizeWhatsappNumber('+62 821-2465-484'), '628212465484');
  assert.equal(normalizeWhatsappNumber('628212465484'), '628212465484');
  assert.equal(normalizeWhatsappNumber(''), '');
});

test('buildWhatsappUrl rejects empty or too-short invalid numbers', () => {
  assert.equal(buildWhatsappUrl(''), null);
  assert.equal(buildWhatsappUrl('12345'), null);
  assert.equal(formatWhatsappDisplay(''), '');
});
