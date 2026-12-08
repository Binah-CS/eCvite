// ברקודי משלוח בעמוד ההדפסה (FoldedPrintPage): רק כשהמוצר מפעיל showBarcodes וגם הדגל המקומי
// REACT_APP_ENABLE_BARCODES דלוק. בלי ברקוד לנמען - הדף בדיוק כמו קודם
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import InvitationPrintPage from './InvitationPrintPage';
import EnvelopePrintPage from './EnvelopePrintPage';
import EnvelopeSheet from '../components/EnvelopeSheet';
import { buildInvitationLayout } from '../utils/invitationLayout';
import { MODAL_TEXTS } from './HardCodePage';
import { INVITATION_SIZES, createDefaultInvitationSettings } from '../utils/invitationFormats';
import { createDefaultEnvelopeSettings } from '../utils/envelopeFormats';
import { loadBarcodeStore, saveBarcodeStore } from '../utils/barcodeStore';
import { BARCODE_SPEC } from '../utils/barcodeSpec';

jest.mock('../services/excelColumnsCache', () => ({
  getExcelColumns: () => Promise.resolve([
    { technicalName: 'city', displayName: 'עיר' },
    { technicalName: 'street', displayName: 'רחוב' },
    { technicalName: 'houseNo', displayName: "מס' בית" },
  ]),
}));

global.IS_REACT_ACT_ENVIRONMENT = true;

const PHONE = '0500000000';
const ISRAEL = { id: 1, hashCode: 'h1', man: 'ישראל', woman: 'שרה', lastName: 'ישראלי', street: 'הרצל', houseNo: '1', city: 'ירושלים' };
const LEVI = { id: 2, hashCode: 'h2', man: 'משה', lastName: 'לוי', street: 'יפו', houseNo: '5', city: 'ירושלים' };
const NEW_ROW = { id: 3, man: 'דוד', lastName: 'חדש', street: 'הנביאים', houseNo: '2', city: 'ירושלים' };
const ROWS = [ISRAEL, LEVI, NEW_ROW];
const { widthMm: W, heightMm: H, defaultFlapDepthMm: TAB } = INVITATION_SIZES[0];

const ENTRIES = {
  h1: { barcode: '100000000008', codedAddress: '3000-100-1', address: { city: 'ירושלים', street: 'הרצל', houseNo: '1' } },
  h2: { barcode: '990000000002', codedAddress: '3000-200-5', address: { city: 'ירושלים', street: 'יפו', houseNo: '7' } }, // השתנה
};

let container;
let root;

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  sessionStorage.setItem('user', JSON.stringify({ phone: PHONE }));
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

function openInvitations(rows = ROWS, invitationSettings = createDefaultInvitationSettings()) {
  // eslint-disable-next-line testing-library/no-unnecessary-act
  act(() => root.render(
    <MemoryRouter initialEntries={[{ pathname: '/print-invitations', state: { selectedItems: rows, invitationSettings, fontType: 'heebo' } }]}>
      <InvitationPrintPage />
    </MemoryRouter>,
  ));
}

function openEnvelopes(rows = ROWS, envelopeSettings = createDefaultEnvelopeSettings()) {
  // eslint-disable-next-line testing-library/no-unnecessary-act
  act(() => root.render(
    <MemoryRouter initialEntries={[{ pathname: '/print-envelopes', state: { selectedItems: rows, envelopeSettings, fontType: 'heebo' } }]}>
      <EnvelopePrintPage />
    </MemoryRouter>,
  ));
}

const storeEntries = (entries = ENTRIES, missingAddressFields = []) => saveBarcodeStore({ fileName: 'coded.csv', loadedAt: '2026-12-03T10:00:00.000Z', entries, missingAddressFields });
const printedSheets = () => Array.from(container.querySelectorAll('.envelope-print-sheet'));
const unitIn = (sheet) => sheet.querySelector(':scope > [data-shipment-barcode]');
const text = () => container.textContent;

async function waitUntil(condition) {
  for (let i = 0; i < 50 && !condition(); i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
  }
}

test('flag off: no tools and no barcodes, even with saved barcodes', () => {
  delete process.env.REACT_APP_ENABLE_BARCODES;
  storeEntries();
  openInvitations();
  expect(container.querySelector('[data-shipment-tools]')).toBeNull();
  expect(container.querySelector('[data-shipment-barcode]')).toBeNull();
});

test('flag on, nothing loaded: only the load button, pages exactly as before', () => {
  openInvitations();
  expect(text()).toContain(MODAL_TEXTS.BARCODE_LOAD_BUTTON);
  expect(text()).not.toContain(MODAL_TEXTS.BARCODE_CLEAR_BUTTON);
  expect(container.querySelector('[data-shipment-barcode]')).toBeNull();
});

test('invitation: barcode on matched recipients only; no saved corner - top-right of the front panel', () => {
  storeEntries();
  openInvitations();
  const sheets = printedSheets();
  expect(sheets).toHaveLength(3);
  const [first, second, third] = sheets.map(unitIn);
  // המספר הקריא בקבוצות של 4 (formatShipmentCode); הערך המקודד - הגולמי
  expect(first.querySelector('[data-shipment-number]').textContent).toBe('1000 0000 0008');
  expect(first.querySelector('[data-shipment-bars] svg').getAttribute('aria-label')).toBe('100000000008');
  expect(first.querySelector('[data-shipment-code]').textContent).toBe('3000-100-1');
  // 5 מ"מ מהקצה הימני, ו-5 מ"מ מתחת לקו הקיפול של הלשונית (לא מראש הדף)
  expect(first.style.left).toBe(`${W - BARCODE_SPEC.edgeSideMm}mm`);
  expect(first.style.top).toBe(`${TAB + BARCODE_SPEC.edgeTopMm}mm`);
  expect(first.style.transform).toBe('translate(-100%, 0)');
  // השטח המותר: החזית בלי מרווחי הקיפול
  const area = sheets[0].querySelector('[data-shipment-area]');
  expect(area.style.top).toBe(`${TAB + 3}mm`);
  expect(area.style.width).toBe(`${W}mm`);
  // הכתובת השתנתה: ברקוד כן, קוד לא
  expect(second.querySelector('[data-shipment-number]').textContent).toBe('9900 0000 0002');
  expect(second.querySelector('[data-shipment-code]')).toBeNull();
  // בלי שורת הקוד התווית באותו גודל
  expect(second.style.height).toBe(`${BARCODE_SPEC.labelHeightMm}mm`);
  expect(second.style.height).toBe(first.style.height);
  // נמען בלי ברקוד (גם בלי hashCode) - כמו היום
  expect(third).toBeNull();
  expect(sheets[2].querySelector('[data-shipment-area]')).toBeNull();
});

test('summary and warnings: matched, without barcode, address changed, 100% scale', () => {
  storeEntries();
  openInvitations();
  expect(text()).toContain(MODAL_TEXTS.BARCODE_MATCH_SUMMARY({ matched: 2, total: 3, withoutBarcode: 1 }));
  expect(text()).toContain(MODAL_TEXTS.BARCODE_ADDRESS_CHANGED(1));
  expect(text()).toContain(MODAL_TEXTS.BARCODE_PRINT_SCALE_HINT);
  expect(text()).not.toContain(MODAL_TEXTS.BARCODE_NO_ADDRESS_COLUMNS);
  // אותם טקסטים משותפים לכל מוצר - בלי "מעטפה" בעמוד ההזמנות
  expect(text()).not.toMatch(/מעטפ/);
});

const missingList = () => container.querySelector('[data-shipment-missing]');
const missingNames = () => Array.from(container.querySelectorAll('[data-shipment-missing-name]')).map((item) => item.textContent);

test('recipients without a barcode: listed by name before printing, outside the printed pages', () => {
  storeEntries();
  openInvitations();
  // רק הנמען בלי hashCode. כתובת שהשתנתה (לוי) - יש ברקוד, ולכן לא ברשימה
  expect(missingList().textContent).toContain(MODAL_TEXTS.BARCODE_MISSING_LIST(1));
  expect(missingNames()).toEqual(['דוד חדש']); // השם בלבד, בלי "לכבוד"
  expect(missingList().closest('[data-shipment-tools]')).not.toBeNull();
  expect(missingList().closest('.envelope-print-sheet')).toBeNull();
  // הדף שלו עדיין מודפס, בלי תווית
  expect(printedSheets()).toHaveLength(3);
  expect(unitIn(printedSheets()[2])).toBeNull();
});

test('everyone has a barcode, or nothing is loaded: no list', () => {
  storeEntries();
  openInvitations([ISRAEL, LEVI]);
  expect(missingList()).toBeNull();

  act(() => root.unmount());
  root = createRoot(container);
  localStorage.clear();
  openInvitations();
  expect(missingList()).toBeNull();
});

test('more than 20 recipients without a barcode: the first 20 names, then "and N more"', () => {
  storeEntries();
  const many = Array.from({ length: 25 }, (_, i) => ({ id: 100 + i, display: `נמען ${i + 1}`, street: 'יפו', houseNo: '1', city: 'ירושלים' }));
  openInvitations([ISRAEL, ...many]);
  expect(missingList().textContent).toContain(MODAL_TEXTS.BARCODE_MISSING_LIST(25));
  const names = missingNames();
  expect(names).toEqual(Array.from({ length: 20 }, (_, i) => `נמען ${i + 1}`));
  expect(missingList().textContent).toContain(MODAL_TEXTS.BARCODE_MISSING_MORE(5));
});

test('exactly 20 without a barcode: all of them, and no "more" line', () => {
  storeEntries();
  const twenty = Array.from({ length: 20 }, (_, i) => ({ id: 200 + i, display: `נמען ${i + 1}`, city: 'ירושלים' }));
  openInvitations(twenty);
  expect(missingNames()).toHaveLength(20);
  expect(missingList().textContent).not.toContain(MODAL_TEXTS.BARCODE_MISSING_MORE(0));
  expect(missingList().children).toHaveLength(2); // הכותרת והרשימה, בלי שורת "ועוד"
});

test('a recipient without a name: the key, and without a key - "(no name)"', () => {
  storeEntries();
  openInvitations([{ id: 7, hashCode: 'h77', city: 'ירושלים' }, { id: 8, city: 'ירושלים' }]);
  expect(missingNames()).toEqual(['h77', MODAL_TEXTS.BARCODE_MISSING_NO_NAME]);
});

test('names only: no "לכבוד" (with a prefix and a suffix) and no English salutation', () => {
  storeEntries();
  const hebrew = { id: 9, prefix: 'הרב', man: 'אהרן', lastName: 'כהן', suffix: 'שליט"א', street: 'יפו', houseNo: '1', city: 'ירושלים' };
  const english = { id: 10, display: 'Cohen Family', street: 'Main St', houseNo: '5', city: 'New York', country: 'USA' };
  const opened = (rows) => {
    // eslint-disable-next-line testing-library/no-unnecessary-act
    act(() => root.render(
      <MemoryRouter initialEntries={[{ pathname: '/print-invitations', state: { selectedItems: rows, invitationSettings: createDefaultInvitationSettings(), fontType: 'heebo', englishSalutation: 'Mr. & Mrs.' } }]}>
        <InvitationPrintPage />
      </MemoryRouter>,
    ));
  };
  opened([hebrew, english]);
  const names = missingNames();
  expect(names[0]).not.toMatch(/לכבוד/);
  expect(names[0]).toMatch(/^הרב /);
  expect(names[0]).toContain('אהרן כהן');
  expect(names[1]).toBe('Cohen Family');
  // על הדף עצמו "לכבוד" נשאר כמו שהיה - רק הרשימה בלעדיו
  expect(printedSheets()[0].textContent).toContain('לכבוד');
});

test('no address columns in the file: barcode without the code line, and a warning', () => {
  storeEntries({ h1: { ...ENTRIES.h1, address: null } }, ['city', 'street', 'houseNo']);
  openInvitations();
  const unit = unitIn(printedSheets()[0]);
  expect(unit.querySelector('[data-shipment-number]')).not.toBeNull();
  expect(unit.querySelector('[data-shipment-code]')).toBeNull();
  expect(text()).toContain(MODAL_TEXTS.BARCODE_NO_ADDRESS_COLUMNS);
});

test('the preview shows the barcode of the first recipient (open sheet and front, not the back)', () => {
  storeEntries();
  openInvitations();
  const all = container.querySelectorAll('[data-shipment-barcode]').length;
  expect(all - printedSheets().filter(unitIn).length).toBe(2);
});

test('envelope: the same unit, top-right of the envelope by default', () => {
  storeEntries();
  openEnvelopes();
  const sheet = printedSheets()[0];
  const unit = unitIn(sheet);
  expect(unit).not.toBeNull();
  expect(unit.style.left).toBe(`${parseFloat(sheet.style.width) - BARCODE_SPEC.edgeSideMm}mm`);
  expect(unit.style.top).toBe(`${BARCODE_SPEC.edgeTopMm}mm`);
});

test('a saved corner moves the barcode: invitation bottom-left, envelope bottom-right', () => {
  storeEntries();
  openInvitations(ROWS, { ...createDefaultInvitationSettings(), shipmentBarcode: { corner: 'bottom-left' } });
  const invitationUnit = unitIn(printedSheets()[0]);
  expect(invitationUnit.style.left).toBe(`${BARCODE_SPEC.edgeSideMm}mm`);
  expect(invitationUnit.style.top).toBe(`${TAB + H - BARCODE_SPEC.edgeBottomMm}mm`);
  expect(invitationUnit.style.transform).toBe('translate(0, -100%)');

  act(() => root.unmount());
  root = createRoot(container);
  openEnvelopes(ROWS, { ...createDefaultEnvelopeSettings(), shipmentBarcode: { corner: 'bottom-right' } });
  const sheet = printedSheets()[0];
  const envelopeUnit = unitIn(sheet);
  expect(envelopeUnit.style.left).toBe(`${parseFloat(sheet.style.width) - BARCODE_SPEC.edgeSideMm}mm`);
  expect(envelopeUnit.style.top).toBe(`${parseFloat(sheet.style.height) - BARCODE_SPEC.edgeBottomMm}mm`);
  expect(envelopeUnit.style.transform).toBe('translate(-100%, -100%)');
});

test('loading coded.csv: saved for this user, summary with invalid lines; clear removes it', async () => {
  openInvitations();
  const csv = [
    "﻿שם משפחה *,עיר *, רחוב ,מס' בית,מפתח,barcode,coded_address",
    'ישראלי,ירושלים,הרצל,1,h1,100000000008,3000-100-1',
    'לוי,ירושלים,יפו,5,h2,100000000009,x', // ספרת ביקורת שגויה
    'אחר,ירושלים,יפו,9,h9,999999999991,3000-200-9', // לא בהדפסה הזו
  ].join('\r\n');
  const input = container.querySelector('[data-shipment-file]');
  Object.defineProperty(input, 'files', { value: [new File([csv], 'coded.csv', { type: 'text/csv' })], configurable: true });
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  await waitUntil(() => container.querySelector('[data-shipment-summary]'));

  expect(Object.keys(loadBarcodeStore().entries).sort()).toEqual(['h1', 'h9']);
  expect(text()).toContain(MODAL_TEXTS.BARCODE_LOAD_SUMMARY({ totalRows: 3, invalid: 1 }));
  expect(text()).toContain(MODAL_TEXTS.BARCODE_INVALID_LINE(3, 'invalidBarcode', '100000000009'));
  expect(text()).toContain(MODAL_TEXTS.BARCODE_MATCH_SUMMARY({ matched: 1, total: 3, withoutBarcode: 2 }));
  expect(unitIn(printedSheets()[0]).querySelector('[data-shipment-code]').textContent).toBe('3000-100-1');

  const clear = Array.from(container.querySelectorAll('button')).find((button) => button.textContent === MODAL_TEXTS.BARCODE_CLEAR_BUTTON);
  act(() => clear.click());
  expect(loadBarcodeStore()).toBeNull();
  expect(container.querySelector('[data-shipment-barcode]')).toBeNull();
});

test('a file without the key column: an error, nothing saved', async () => {
  openInvitations();
  const input = container.querySelector('[data-shipment-file]');
  Object.defineProperty(input, 'files', { value: [new File(['barcode\n100000000008'], 'x.csv')], configurable: true });
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  await waitUntil(() => text().includes(MODAL_TEXTS.BARCODE_FILE_ERROR('missingKeyColumn')));
  expect(text()).toContain(MODAL_TEXTS.BARCODE_FILE_ERROR('missingKeyColumn'));
  expect(loadBarcodeStore()).toBeNull();
});

describe('EnvelopeSheet itself', () => {
  const layout = buildInvitationLayout(createDefaultInvitationSettings(), { fontType: 'heebo' });
  const textOptions = { englishSalutation: '', emptyLineWhenNoAddress: true, greetingShow: true, greetingSeparateLine: true, greetingAlign: 'center' };
  const draw = (surface, extra = {}) => {
    // eslint-disable-next-line testing-library/no-unnecessary-act
    act(() => root.render(
      <EnvelopeSheet surface={surface} row={ISRAEL} senders={[]} typography={layout.typography} textOptions={textOptions} getPrintFlag={() => true} {...extra} />,
    ));
    return container.innerHTML;
  };

  test('without a barcode the DOM is exactly as before', () => {
    const before = draw(layout.passes[0]);
    expect(draw(layout.passes[0], { shipment: null })).toBe(before);
    expect(draw(layout.passes[0], { shipment: { barcode: '', codedAddress: 'x' } })).toBe(before);
    expect(before).not.toContain('data-shipment');
  });

  test('the back (no recipient panel) never gets a barcode', () => {
    const shipment = { barcode: '100000000008', codedAddress: '1' };
    expect(draw(layout.finishedViews.back, { shipment })).not.toContain('data-shipment');
    expect(draw(layout.finishedViews.front, { shipment })).toContain('data-shipment-barcode');
  });
});
