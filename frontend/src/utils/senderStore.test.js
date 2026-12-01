import { loadSavedSenders, saveSenders } from './senderStore';
import * as envelopeSettings from './envelopePrintSettings';
import { createEmptySender } from './envelopeFormats';

const sender = { ...createEmptySender(), name: 'כהן', street: 'הרצל', city: 'ירושלים' };
const loginAs = (phone) => sessionStorage.setItem('user', JSON.stringify({ phone }));

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  loginAs('0501111111');
});

describe('the one place that loads and saves senders', () => {
  test('nothing saved: one empty sender', () => {
    expect(loadSavedSenders()).toEqual([createEmptySender()]);
  });

  test('saved senders come back, per user, under the existing storage key', () => {
    saveSenders([sender]);
    expect(localStorage.getItem('envelopeSenders-0501111111')).toBe(JSON.stringify([sender]));
    expect(loadSavedSenders()).toEqual([sender]);
    loginAs('0502222222');
    expect(loadSavedSenders()).toEqual([createEmptySender()]);
  });

  test('the envelope settings use the same functions, not a copy of them', () => {
    expect(envelopeSettings.loadSavedSenders).toBe(loadSavedSenders);
    expect(envelopeSettings.saveSenders).toBe(saveSenders);
    saveSenders([sender, sender]);
    expect(envelopeSettings.loadInitialEnvelopeSettings().senders).toEqual([sender, sender]);
  });
});
