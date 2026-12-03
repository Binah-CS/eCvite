// בחירת פינת ברקוד המשלוח: ריבוע עם ארבעה כפתורים בפינותיו, סידור קבוע משמאל לימין גם
// בממשק RTL, ושמירה של הבחירה יחד עם שאר ההגדרות (הזמנות ומעטפות)
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import BarcodeCornerPicker from './BarcodeCornerPicker';
import InvitationSettingsStep from './InvitationSettingsStep';
import EnvelopeSettingsStep from './EnvelopeSettingsStep';
import { MODAL_TEXTS } from '../pages/HardCodePage';
import { DEFAULT_BARCODE_CORNER, resolveShipmentPlacement } from '../utils/barcodeSpec';
import { createDefaultInvitationSettings } from '../utils/invitationFormats';
import { createDefaultEnvelopeSettings } from '../utils/envelopeFormats';
import {
  SAVED_INVITATION_SETTINGS_KEY,
  loadInitialInvitationSettings,
  saveInvitationSettingsForReturn,
  toStoredInvitationSettings,
} from '../utils/invitationPrintSettings';
import {
  SAVED_ENVELOPE_SETTINGS_KEY,
  loadInitialEnvelopeSettings,
  saveEnvelopeSettingsForReturn,
  toStoredEnvelopeSettings,
} from '../utils/envelopePrintSettings';

global.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  sessionStorage.setItem('user', JSON.stringify({ phone: '0500000000' }));
  process.env.REACT_APP_ENABLE_BARCODES = 'true';
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  delete process.env.REACT_APP_ENABLE_BARCODES;
});

// root.render של react-dom (לא של Testing Library, שלא מותקנת). הכלל מזהה בטעות את השם render
function draw(element) {
  // eslint-disable-next-line testing-library/no-unnecessary-act
  act(() => root.render(element));
}

const button = (corner) => container.querySelector(`[data-barcode-corner="${corner}"]`);

describe('the picker', () => {
  test('four buttons with labels; the selected one is pressed; no value - top-right', () => {
    draw(<BarcodeCornerPicker value={null} onChange={() => {}} />);
    expect(DEFAULT_BARCODE_CORNER).toBe('top-right');
    Object.entries(MODAL_TEXTS.BARCODE_CORNERS).forEach(([corner, label]) => {
      expect(button(corner).getAttribute('aria-label')).toBe(label);
    });
    expect(MODAL_TEXTS.BARCODE_CORNERS['top-right']).toBe('ימין למעלה');
    expect(button('top-right').getAttribute('aria-pressed')).toBe('true');
    ['top-left', 'bottom-right', 'bottom-left'].forEach((corner) => expect(button(corner).getAttribute('aria-pressed')).toBe('false'));
  });

  test('each button has exactly one barcode-like icon (an SVG with vertical bars of different widths)', () => {
    draw(<BarcodeCornerPicker value={null} onChange={() => {}} />);
    Object.keys(MODAL_TEXTS.BARCODE_CORNERS).forEach((corner) => {
      const svgs = button(corner).querySelectorAll('svg');
      expect(svgs).toHaveLength(1);
      const bars = Array.from(svgs[0].querySelectorAll('rect'));
      expect(bars.length).toBeGreaterThanOrEqual(5);
      expect(bars.length).toBeLessThanOrEqual(6);
      expect(new Set(bars.map((bar) => bar.getAttribute('width'))).size).toBeGreaterThan(1);
      bars.forEach((bar) => expect(bar.getAttribute('fill')).toBe('currentColor'));
      expect(button(corner).textContent).toBe('');
    });
  });

  test('the top-right button sets top-right, and keeps the offset for future fine-tuning', () => {
    const onChange = jest.fn();
    draw(<BarcodeCornerPicker value={{ corner: 'bottom-left', offset: { x: 1, y: 2 } }} onChange={onChange} />);
    act(() => button('top-right').click());
    expect(onChange).toHaveBeenCalledWith({ corner: 'top-right', offset: { x: 1, y: 2 } });
  });

  test('clicking the selected corner again keeps it (no empty choice)', () => {
    const onChange = jest.fn();
    draw(<BarcodeCornerPicker value={{ corner: 'top-left' }} onChange={onChange} />);
    act(() => button('top-left').click());
    expect(onChange).not.toHaveBeenCalled();
  });

  test('the layout is fixed left-to-right in style (right stays right in an RTL page)', () => {
    draw(<div dir="rtl"><BarcodeCornerPicker value={null} onChange={() => {}} /></div>);
    const group = button('top-right').closest('[role="group"]');
    expect(group.style.direction).toBe('ltr');
    expect(group.style.gridTemplateAreas).toBe('"tl . tr" ". . ." "bl . br"');
    expect(button('top-right').style.gridArea).toBe('tr');
    expect(button('top-left').style.gridArea).toBe('tl');
    expect(button('bottom-right').style.gridArea).toBe('br');
    expect(button('bottom-left').style.gridArea).toBe('bl');
  });
});

describe('in the settings windows: only with the local flag', () => {
  test.each([
    ['invitation', InvitationSettingsStep, createDefaultInvitationSettings],
    ['envelope', EnvelopeSettingsStep, createDefaultEnvelopeSettings],
  ])('%s: shown with the flag, saves shipmentBarcode; hidden without it', (name, Step, createDefaults) => {
    const onChange = jest.fn();
    draw(<Step settings={createDefaults()} onChange={onChange} />);
    expect(button('top-right').getAttribute('aria-pressed')).toBe('true');
    act(() => button('bottom-left').click());
    expect(onChange.mock.calls[0][0].shipmentBarcode).toEqual({ corner: 'bottom-left', offset: { x: 0, y: 0 } });

    delete process.env.REACT_APP_ENABLE_BARCODES;
    draw(<Step settings={{ ...createDefaults(), shipmentBarcode: { corner: 'top-left' } }} onChange={onChange} />);
    expect(container.querySelector('[data-barcode-corner-picker]')).toBeNull();
  });
});

describe('saving and loading the choice with the rest of the settings', () => {
  test('invitation: stored (server and return from preview) and loaded back; bad value - top-right', () => {
    const settings = { ...createDefaultInvitationSettings(), shipmentBarcode: { corner: 'bottom-right', offset: { x: 0, y: 0 } } };
    expect(toStoredInvitationSettings(settings).shipmentBarcode).toEqual({ corner: 'bottom-right', offset: { x: 0, y: 0 } });
    // מהשרת
    expect(loadInitialInvitationSettings({ saved: toStoredInvitationSettings(settings) }).shipmentBarcode.corner).toBe('bottom-right');
    // בחזרה מהתצוגה
    saveInvitationSettingsForReturn(settings);
    expect(JSON.parse(sessionStorage.getItem(SAVED_INVITATION_SETTINGS_KEY)).shipmentBarcode.corner).toBe('bottom-right');
    expect(loadInitialInvitationSettings({ returning: true }).shipmentBarcode.corner).toBe('bottom-right');
    // ערך פסול - ימין למעלה; בלי ערך שמור - אין שדה, וההדפסה בימין למעלה
    expect(loadInitialInvitationSettings({ saved: { shipmentBarcode: { corner: 'middle' } } }).shipmentBarcode.corner).toBe('top-right');
    const plain = loadInitialInvitationSettings({ saved: {} });
    expect(plain.shipmentBarcode).toBeUndefined();
    expect(resolveShipmentPlacement(plain).corner).toBe('top-right');
  });

  test('envelope: stored and loaded back the same way', () => {
    const settings = { ...createDefaultEnvelopeSettings(), shipmentBarcode: { corner: 'top-left', offset: { x: 0, y: 0 } } };
    expect(toStoredEnvelopeSettings(settings).shipmentBarcode.corner).toBe('top-left');
    expect(loadInitialEnvelopeSettings({ saved: toStoredEnvelopeSettings(settings) }).shipmentBarcode.corner).toBe('top-left');
    saveEnvelopeSettingsForReturn(settings);
    expect(JSON.parse(sessionStorage.getItem(SAVED_ENVELOPE_SETTINGS_KEY)).shipmentBarcode.corner).toBe('top-left');
    expect(loadInitialEnvelopeSettings({ returning: true }).shipmentBarcode.corner).toBe('top-left');
    expect(loadInitialEnvelopeSettings({ saved: { shipmentBarcode: 'x' } }).shipmentBarcode).toBeUndefined();
    expect(resolveShipmentPlacement(loadInitialEnvelopeSettings()).corner).toBe('top-right');
  });
});
