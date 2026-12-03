import {
  SAVED_INVITATION_SETTINGS_KEY,
  loadInitialInvitationSettings,
  saveInvitationSettingsForReturn,
  toStoredInvitationSettings,
} from './invitationPrintSettings';
import { saveSenders } from './senderStore';
import { createEmptySender } from './envelopeFormats';
import { INVITATION_SIZES, createDefaultInvitationSettings } from './invitationFormats';

const sender = { ...createEmptySender(), name: 'כהן', street: 'הרצל', city: 'ירושלים' };
const defaults = createDefaultInvitationSettings();
const savedEnvelope = {
  printSender: true, senderPlacement: 'frontCorner', cornerSide: 'left', sizeId: 'c6', flapDepthMm: 30, flapShape: 'triangular',
};
const without = (settings, keys) => Object.fromEntries(Object.entries(settings).filter(([key]) => !keys.includes(key)));

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  sessionStorage.setItem('user', JSON.stringify({ phone: '0501111111' }));
});

describe('the first time (no saved invitation settings)', () => {
  test('the sender choices come from the saved envelope settings', () => {
    const settings = loadInitialInvitationSettings({ savedEnvelope });
    expect(settings.printSender).toBe(true);
    expect(settings.senderPlacement).toBe('frontCorner');
    expect(settings.cornerSide).toBe('left');
  });

  test('the invitation structure starts from the invitation defaults, not from the envelope', () => {
    const settings = loadInitialInvitationSettings({ savedEnvelope });
    expect(settings.sizeId).toBe(INVITATION_SIZES[0].id);
    expect(settings.flapDepthMm).toBe(INVITATION_SIZES[0].defaultFlapDepthMm);
    expect(settings.flapShape).toBe(defaults.flapShape);
    expect(settings.firstPanelMm).toBe(defaults.firstPanelMm);
    expect(settings.recipientOffset).toEqual({ x: 0, y: 0 });
  });

  test('without saved envelope settings - all invitation defaults', () => {
    expect(without(loadInitialInvitationSettings(), ['senders'])).toEqual(without(defaults, ['senders']));
  });

  test('broken envelope sender choices fall back to the defaults', () => {
    const settings = loadInitialInvitationSettings({ savedEnvelope: { printSender: 'yes', senderPlacement: 'nowhere', cornerSide: 3 } });
    expect(settings.printSender).toBe(defaults.printSender);
    expect(settings.senderPlacement).toBe(defaults.senderPlacement);
    expect(settings.cornerSide).toBe(defaults.cornerSide);
  });
});

describe('once there are saved invitation settings, only they count', () => {
  test('the envelope choices are ignored', () => {
    const saved = { printSender: false, senderPlacement: 'openFlap', cornerSide: 'auto', flapDepthMm: 35, recipientOffset: { x: 2, y: -1 } };
    const settings = loadInitialInvitationSettings({ saved, savedEnvelope });
    expect(settings.printSender).toBe(false);
    expect(settings.senderPlacement).toBe('openFlap');
    expect(settings.cornerSide).toBe('auto');
    expect(settings.flapDepthMm).toBe(35);
    expect(settings.recipientOffset).toEqual({ x: 2, y: -1 });
  });

  test('a saved setting that is missing takes the invitation default, not the envelope one', () => {
    const settings = loadInitialInvitationSettings({ saved: { flapDepthMm: 35 }, savedEnvelope });
    expect(settings.printSender).toBe(defaults.printSender);
    expect(settings.senderPlacement).toBe(defaults.senderPlacement);
  });

  test('returning from the preview wins over everything', () => {
    saveInvitationSettingsForReturn({ ...defaults, flapDepthMm: 22, senderOffset: { x: 1, y: 1 }, senders: [sender] });
    const settings = loadInitialInvitationSettings({ returning: true, saved: { flapDepthMm: 35 }, savedEnvelope });
    expect(settings.flapDepthMm).toBe(22);
    expect(settings.senderOffset).toEqual({ x: 1, y: 1 });
  });

  test('broken saved values are cleaned', () => {
    const settings = loadInitialInvitationSettings({ saved: { sizeId: 'nope', flapShape: 'round', recipientOffset: { x: 'a' } } });
    expect(settings.sizeId).toBe(defaults.sizeId);
    expect(settings.flapShape).toBe(defaults.flapShape);
    expect(settings.recipientOffset).toEqual({ x: 0, y: 0 });
  });
});

describe('senders', () => {
  test('always the shared saved senders, never stored with the invitation settings', () => {
    saveSenders([sender]);
    expect(loadInitialInvitationSettings({ saved: { senders: [{ name: 'אחר' }] } }).senders).toEqual([sender]);
    expect(toStoredInvitationSettings({ ...defaults, senders: [sender] })).not.toHaveProperty('senders');
    saveInvitationSettingsForReturn({ ...defaults, senders: [sender] });
    expect(JSON.parse(sessionStorage.getItem(SAVED_INVITATION_SETTINGS_KEY))).not.toHaveProperty('senders');
  });
});
