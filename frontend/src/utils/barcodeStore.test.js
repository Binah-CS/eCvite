import {
  INVALID_REASONS,
  buildBarcodeMap,
  clearBarcodeStore,
  getAddressStatus,
  hasValidLuhn,
  isValidBarcode,
  listRowsWithoutBarcode,
  loadBarcodeStore,
  lookupShipmentBarcode,
  normalizeHeader,
  parseCodedCsv,
  saveBarcodeStore,
  summarizeForRows,
} from './barcodeStore';

// הגדרות העמודות כמו שהן מגיעות מ-getExcelColumns
const COLUMN_DEFS = [
  { technicalName: 'lastName', displayName: 'שם משפחה' },
  { technicalName: 'city', displayName: 'עיר' },
  { technicalName: 'street', displayName: 'רחוב' },
  { technicalName: 'houseNo', displayName: "מס' בית" },
];

// כמו הפלט של הכלי: BOM, כותרות התצוגה (עם * ורווחים), "מפתח", ועמודות הקידוד
const HEADER = "﻿שם משפחה *,עיר *, רחוב ,מס' בית,מפתח,city_code,barcode,coded_address,coding_status";
const csv = (...lines) => [HEADER, ...lines].join('\r\n');

const loginAs = (phone) => sessionStorage.setItem('user', JSON.stringify({ phone }));

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  loginAs('0501111111');
});

describe('barcode check (12 digits, no leading zero, Luhn)', () => {
  test('the start of the range and numbers starting with 99 are valid', () => {
    expect(isValidBarcode('100000000008')).toBe(true);
    expect(isValidBarcode('990000000002')).toBe(true);
    expect(isValidBarcode('999999999991')).toBe(true);
  });

  test('wrong check digit, leading zero, wrong length, letters and non-strings are rejected', () => {
    expect(isValidBarcode('100000000009')).toBe(false);
    expect(isValidBarcode('010000000008')).toBe(false);
    expect(isValidBarcode('10000000008')).toBe(false); // 11
    expect(isValidBarcode('1000000000008')).toBe(false); // 13
    expect(isValidBarcode('10000000000A')).toBe(false);
    expect(isValidBarcode(' 100000000008')).toBe(false);
    expect(isValidBarcode(100000000008)).toBe(false);
    expect(isValidBarcode('')).toBe(false);
  });

  test('Luhn on a known value', () => {
    expect(hasValidLuhn('79927398713')).toBe(true);
    expect(hasValidLuhn('79927398710')).toBe(false);
  });
});

describe('reading coded.csv', () => {
  test('header names: "*", spaces, BOM and case do not matter', () => {
    expect(normalizeHeader(' עיר * ')).toBe('עיר');
    expect(normalizeHeader('﻿מפתח')).toBe('מפתח');
    expect(normalizeHeader('hashCode')).toBe('hashcode');
    expect(normalizeHeader("מס'   בית")).toBe("מס' בית");
  });

  test('values stay text: leading zeros, coded address with a letter, dashes, quoted commas', () => {
    const parsed = parseCodedCsv(csv('"כהן, לוי",ירושלים,הרצל,12א,h1,3000,012345678901,6100-830-12א,ok'));
    expect(parsed.headers[1]).toBe('עיר *');
    expect(parsed.records[0]).toEqual(['כהן, לוי', 'ירושלים', 'הרצל', '12א', 'h1', '3000', '012345678901', '6100-830-12א', 'ok']);
  });

  test('a date-like coded address is not turned into a date', () => {
    const parsed = parseCodedCsv(csv('א,ב,ג,1,h1,1,100000000008,6100-830-12,ok', 'א,ב,ג,1,h2,1,990000000002,1-2-3,ok'));
    expect(parsed.records.map((record) => record[7])).toEqual(['6100-830-12', '1-2-3']);
  });
});

describe('building the hashCode -> barcode map', () => {
  const build = (...lines) => buildBarcodeMap(parseCodedCsv(csv(...lines)), COLUMN_DEFS);

  test('valid rows are mapped by "מפתח", with the address at coding time', () => {
    const result = build(
      'כהן,ירושלים,הרצל,12א,h1,3000,100000000008,6100-830-12א,ok',
      'לוי,בני ברק,רבי עקיבא,5,h2,6100,990000000002,6100-830,partial',
    );
    expect(result.error).toBeNull();
    expect(result.totalRows).toBe(2);
    expect(result.invalid).toEqual([]);
    expect(result.missingAddressFields).toEqual([]);
    expect(result.entries.h1).toEqual({
      barcode: '100000000008',
      codedAddress: '6100-830-12א',
      address: { city: 'ירושלים', street: 'הרצל', houseNo: '12א' },
    });
    expect(result.entries.h2.barcode).toBe('990000000002');
  });

  test('the key column may also be called hashCode', () => {
    const text = 'hashCode,barcode,coded_address\nh1,100000000008,6100';
    expect(buildBarcodeMap(parseCodedCsv(text)).entries.h1.barcode).toBe('100000000008');
  });

  test('empty barcode: a recipient without a barcode, not an invalid row', () => {
    const result = build('כהן,ירושלים,הרצל,1,h1,,,,no_id');
    expect(result.entries).toEqual({});
    expect(result.withoutBarcodeRows).toBe(1);
    expect(result.invalid).toEqual([]);
  });

  test('invalid barcodes, missing keys and duplicate keys are rejected with their line numbers', () => {
    const result = build(
      'א,ב,ג,1,h1,1,100000000009,x,ok', // ספרת ביקורת שגויה - שורה 2
      'א,ב,ג,1,h2,1,012345678901,x,ok', // אפס מוביל - שורה 3
      'א,ב,ג,1,,1,100000000008,x,ok', // בלי מפתח - שורה 4
      'א,ב,ג,1,h3,1,100000000008,x,ok', // מפתח כפול - שורה 5
      'א,ב,ג,1,h3,1,990000000002,x,ok', // מפתח כפול - שורה 6
      ',,,,,,,,', // שורה ריקה - לא נספרת
      'א,ב,ג,1,h4,1,999999999991,x,ok',
    );
    expect(result.totalRows).toBe(6);
    expect(Object.keys(result.entries)).toEqual(['h4']);
    expect(result.invalid).toEqual([
      { line: 2, reason: INVALID_REASONS.invalidBarcode, value: '100000000009' },
      { line: 3, reason: INVALID_REASONS.invalidBarcode, value: '012345678901' },
      { line: 4, reason: INVALID_REASONS.missingKey, value: '100000000008' },
      { line: 5, reason: INVALID_REASONS.duplicateKey, value: 'h3' },
      { line: 6, reason: INVALID_REASONS.duplicateKey, value: 'h3' },
    ]);
  });

  test('missing key or barcode column: an error, nothing mapped', () => {
    expect(buildBarcodeMap(parseCodedCsv('barcode\n100000000008')).error).toBe('missingKeyColumn');
    expect(buildBarcodeMap(parseCodedCsv('מפתח\nh1')).error).toBe('missingBarcodeColumn');
    expect(buildBarcodeMap(parseCodedCsv('')).error).toBe('empty');
  });

  test('missing address columns: barcodes still mapped, address unknown', () => {
    const result = buildBarcodeMap(parseCodedCsv('מפתח,barcode,coded_address\nh1,100000000008,6100-830'), COLUMN_DEFS);
    expect(result.missingAddressFields).toEqual(['city', 'street', 'houseNo']);
    expect(result.entries.h1).toEqual({ barcode: '100000000008', codedAddress: '6100-830', address: null });
  });
});

describe('what is printed for a recipient', () => {
  const store = buildBarcodeMap(parseCodedCsv(csv(
    'כהן,ירושלים,הרצל,12א,h1,3000,100000000008,6100-830-12א,ok',
    'לוי,בני ברק,רבי עקיבא,5,h2,6100,990000000002,,ok',
  )), COLUMN_DEFS);
  const cohen = { hashCode: 'h1', lastName: 'כהן', city: 'ירושלים', street: 'הרצל', houseNo: '12א' };

  test('same address: barcode and coded address (spaces do not count as a change)', () => {
    expect(lookupShipmentBarcode({ ...cohen, street: '  הרצל ' }, store)).toEqual({
      barcode: '100000000008', codedAddress: '6100-830-12א', addressStatus: 'same',
    });
  });

  test('address changed since coding: barcode yes, coded address no', () => {
    expect(lookupShipmentBarcode({ ...cohen, houseNo: '14' }, store)).toEqual({
      barcode: '100000000008', codedAddress: '', addressStatus: 'changed',
    });
  });

  test('no address columns in the file: barcode yes, coded address no, status unknown', () => {
    const noAddress = buildBarcodeMap(parseCodedCsv('מפתח,barcode,coded_address\nh1,100000000008,6100'), COLUMN_DEFS);
    expect(getAddressStatus(noAddress.entries.h1, cohen)).toBe('unknown');
    expect(lookupShipmentBarcode(cohen, noAddress)).toEqual({ barcode: '100000000008', codedAddress: '', addressStatus: 'unknown' });
  });

  test('a recipient not in the file, or without a hashCode: nothing (prints as today)', () => {
    expect(lookupShipmentBarcode({ ...cohen, hashCode: 'other' }, store)).toBeNull();
    expect(lookupShipmentBarcode({ ...cohen, hashCode: undefined }, store)).toBeNull();
    expect(lookupShipmentBarcode(cohen, null)).toBeNull();
  });

  test('summary against the recipients being printed', () => {
    const rows = [cohen, { ...cohen, hashCode: 'h2', houseNo: '99' }, { hashCode: 'h9' }, { lastName: 'חדש' }];
    expect(summarizeForRows(rows, store)).toEqual({ matched: 2, withoutBarcode: 2, addressChanged: 1, addressUnknown: 0 });
  });

  test('the rows without a barcode, in print order: not in the file, or no hashCode', () => {
    const notInFile = { hashCode: 'h9' };
    const noKey = { lastName: 'חדש' };
    const changed = { ...cohen, hashCode: 'h2', houseNo: '99' };
    const rows = [notInFile, cohen, noKey, changed];
    // אותם נמענים שנספרים ב-withoutBarcode, באותו סדר כמו בהדפסה; כתובת שהשתנתה - יש ברקוד
    expect(listRowsWithoutBarcode(rows, store)).toEqual([notInFile, noKey]);
    expect(listRowsWithoutBarcode(rows, store)).toHaveLength(summarizeForRows(rows, store).withoutBarcode);
    expect(listRowsWithoutBarcode(rows, store)[0]).toBe(notInFile); // השורות עצמן, לא עותקים
  });

  test('without rows: an empty list; without a store: every row', () => {
    expect(listRowsWithoutBarcode([], store)).toEqual([]);
    expect(listRowsWithoutBarcode(null, store)).toEqual([]);
    expect(listRowsWithoutBarcode([cohen], null)).toEqual([cohen]);
  });
});

describe('saving in the browser', () => {
  const entries = { h1: { barcode: '100000000008', codedAddress: '6100', address: { city: 'א', street: 'ב', houseNo: '1' } } };

  test('saved per user, survives a reload, and can be cleared', () => {
    saveBarcodeStore({ fileName: 'coded.csv', loadedAt: '2026-12-03T10:00:00.000Z', entries, missingAddressFields: [] });
    expect(localStorage.getItem('shipmentBarcodes-0501111111')).not.toBeNull();
    expect(loadBarcodeStore()).toEqual({ fileName: 'coded.csv', loadedAt: '2026-12-03T10:00:00.000Z', entries, missingAddressFields: [] });

    loginAs('0502222222');
    expect(loadBarcodeStore()).toBeNull();

    loginAs('0501111111');
    clearBarcodeStore();
    expect(loadBarcodeStore()).toBeNull();
  });

  test('a stored invalid barcode never comes back; a corrupt value is ignored', () => {
    localStorage.setItem('shipmentBarcodes-0501111111', JSON.stringify({
      entries: { ...entries, bad: { barcode: '100000000009' }, alsoBad: { barcode: 100000000008 } },
    }));
    expect(Object.keys(loadBarcodeStore().entries)).toEqual(['h1']);

    localStorage.setItem('shipmentBarcodes-0501111111', '{not json');
    expect(loadBarcodeStore()).toBeNull();
  });
});
