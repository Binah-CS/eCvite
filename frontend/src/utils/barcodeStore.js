// src/utils/barcodeStore.js
// ברקודי המשלוח מהקובץ coded.csv (פלט כלי הקידוד address-mapping): קריאה, בדיקה, מיפוי
// hashCode -> ברקוד, ושמירה בדפדפן. הפרונט אף פעם לא מחשב מספר ברקוד - רק קורא ובודק.
//
// הקובץ: כל העמודות של הייצוא מהטבלה (הכותרות הן שמות התצוגה, לפעמים עם "*" ורווחים),
// ובנוסף barcode, coded_address ועוד. החיבור לנמען לפי העמודה "מפתח" (או hashCode).
//
// השמירה היום ב-localStorage, לכל משתמשת בנפרד (כמו senderStore.js). כשהקידוד יעבור
// לשרת, מחליפים רק את מקור המיפוי - הבדיקה והחיפוש נשארים.
import * as XLSX from 'xlsx';

const KEY_HEADERS = ['מפתח', 'hashcode'];
const BARCODE_HEADER = 'barcode';
const CODED_ADDRESS_HEADER = 'coded_address';
// שדות הכתובת שבודקים מולם שהכתובת לא השתנתה מאז הקידוד
export const ADDRESS_FIELDS = ['city', 'street', 'houseNo'];

export const INVALID_REASONS = {
  missingKey: 'missingKey',
  invalidBarcode: 'invalidBarcode',
  duplicateKey: 'duplicateKey',
};

const BARCODE_PATTERN = /^[1-9]\d{11}$/;

// "עיר *", " עיר " ו"עיר" הם אותה כותרת. אותיות לטיניות בלי הבדל גודל (hashCode/hashcode)
export function normalizeHeader(header) {
  return String(header ?? '')
    .replace(/﻿/g, '')
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const normalizeValue = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();

// ספרת הביקורת היא האחרונה. מימין לשמאל, כל ספרה שנייה מוכפלת (ומעל 9 - פחות 9)
export function hasValidLuhn(digits) {
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

// 12 ספרות, הראשונה 1-9, והאחרונה ספרת ביקורת Luhn
export function isValidBarcode(value) {
  return typeof value === 'string' && BARCODE_PATTERN.test(value) && hasValidLuhn(value);
}

// raw: true - כל ערך נשאר טקסט כפי שהוא בקובץ: "6100-830-12" לא הופך לתאריך, וברקוד עם
// אפס מוביל לא הופך למספר (ואז נפסל, ולא "מתוקן" בשקט)
export function parseCodedCsv(text) {
  const clean = String(text ?? '').replace(/^﻿/, '');
  if (!clean.trim()) return { headers: [], records: [] };
  const workbook = XLSX.read(clean, { type: 'string', raw: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) return { headers: [], records: [] };
  // blankrows - שורה ריקה באמצע נשארת, כדי שמספרי השורות בדיווח יתאימו לקובץ
  const [headers = [], ...records] = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '', blankrows: true });
  return {
    headers: headers.map((header) => String(header ?? '')),
    records: records.map((record) => record.map((cell) => String(cell ?? ''))),
  };
}

// columnDefs - הגדרות העמודות של הטבלה (getExcelColumns: technicalName, displayName).
// כותרת מתאימה לשדה אם היא שם התצוגה שלו או השם הטכני, אחרי normalizeHeader
function findAddressColumns(normalizedHeaders, columnDefs = []) {
  const indexes = {};
  ADDRESS_FIELDS.forEach((field) => {
    const names = new Set([normalizeHeader(field)]);
    columnDefs
      .filter((def) => def?.technicalName === field && def.displayName)
      .forEach((def) => names.add(normalizeHeader(def.displayName)));
    const index = normalizedHeaders.findIndex((header) => names.has(header));
    if (index >= 0) indexes[field] = index;
  });
  const missing = ADDRESS_FIELDS.filter((field) => indexes[field] === undefined);
  return { indexes, missing };
}

// מחזירה את המיפוי hashCode -> { barcode, codedAddress, address }, ואת מה שנפסל.
// - שורה ריקה לגמרי - מדלגים, לא נספרת
// - barcode ריק - נמען בלי ברקוד (נספר ב-withoutBarcodeRows, לא נכנס למיפוי)
// - hashCode שמופיע יותר מפעם אחת - כל המופעים נפסלים (לא ברור איזה נכון)
// - חסרה עמודת כתובת - address: null לכולם, וקוד הכתובת לא יודפס (ר' lookupShipmentBarcode)
// line - מספר השורה בקובץ (שורת הכותרות היא 1)
export function buildBarcodeMap(parsed, columnDefs = []) {
  const headers = parsed?.headers ?? [];
  const records = parsed?.records ?? [];
  const normalizedHeaders = headers.map(normalizeHeader);
  const keyIndex = normalizedHeaders.findIndex((header) => KEY_HEADERS.includes(header));
  const barcodeIndex = normalizedHeaders.indexOf(BARCODE_HEADER);
  const codedAddressIndex = normalizedHeaders.indexOf(CODED_ADDRESS_HEADER);

  const result = { error: null, totalRows: 0, entries: {}, withoutBarcodeRows: 0, invalid: [], missingAddressFields: [] };
  if (headers.length === 0) return { ...result, error: 'empty' };
  if (keyIndex < 0) return { ...result, error: 'missingKeyColumn' };
  if (barcodeIndex < 0) return { ...result, error: 'missingBarcodeColumn' };

  const { indexes: addressIndexes, missing } = findAddressColumns(normalizedHeaders, columnDefs);
  result.missingAddressFields = missing;

  const candidates = [];
  const keyLines = {};
  records.forEach((record, i) => {
    if (record.every((cell) => normalizeValue(cell) === '')) return;
    const line = i + 2;
    result.totalRows += 1;
    const key = normalizeValue(record[keyIndex]);
    const barcode = normalizeValue(record[barcodeIndex]);
    if (!key) {
      result.invalid.push({ line, reason: INVALID_REASONS.missingKey, value: barcode });
      return;
    }
    (keyLines[key] = keyLines[key] ?? []).push(line);
    candidates.push({ line, key, barcode, record });
  });

  candidates.forEach(({ line, key, barcode, record }) => {
    if (keyLines[key].length > 1) {
      result.invalid.push({ line, reason: INVALID_REASONS.duplicateKey, value: key });
      return;
    }
    if (!barcode) {
      result.withoutBarcodeRows += 1;
      return;
    }
    if (!isValidBarcode(barcode)) {
      result.invalid.push({ line, reason: INVALID_REASONS.invalidBarcode, value: barcode });
      return;
    }
    const address = missing.length > 0
      ? null
      : Object.fromEntries(ADDRESS_FIELDS.map((field) => [field, normalizeValue(record[addressIndexes[field]])]));
    result.entries[key] = {
      barcode,
      codedAddress: codedAddressIndex >= 0 ? normalizeValue(record[codedAddressIndex]) : '',
      address,
    };
  });

  result.invalid.sort((a, b) => a.line - b.line);
  return result;
}

// 'same' - הכתובת של הנמען כמו בזמן הקידוד. 'changed' - השתנתה. 'unknown' - בקובץ לא היו
// עמודות כתובת, אז אי אפשר לדעת
export function getAddressStatus(entry, row) {
  if (!entry?.address) return 'unknown';
  const same = ADDRESS_FIELDS.every((field) => normalizeValue(row?.[field]) === entry.address[field]);
  return same ? 'same' : 'changed';
}

// מה מודפס לנמען: null - בלי ברקוד (המעטפה בדיוק כמו בלי הקובץ). הברקוד מודפס תמיד (הוא
// של הנמען), וקוד הכתובת רק כשהכתובת לא השתנתה מאז הקידוד
export function lookupShipmentBarcode(row, store) {
  const entry = row?.hashCode ? store?.entries?.[row.hashCode] : null;
  if (!entry) return null;
  const addressStatus = getAddressStatus(entry, row);
  return {
    barcode: entry.barcode,
    codedAddress: addressStatus === 'same' ? entry.codedAddress : '',
    addressStatus,
  };
}

// הסיכום מול הנמענים שבהדפסה הנוכחית
export function summarizeForRows(rows, store) {
  const summary = { matched: 0, withoutBarcode: 0, addressChanged: 0, addressUnknown: 0 };
  (rows ?? []).forEach((row) => {
    const found = lookupShipmentBarcode(row, store);
    if (!found) {
      summary.withoutBarcode += 1;
      return;
    }
    summary.matched += 1;
    if (found.addressStatus === 'changed') summary.addressChanged += 1;
    if (found.addressStatus === 'unknown') summary.addressUnknown += 1;
  });
  return summary;
}

// הנמענים שבהדפסה הנוכחית שאין להם ברקוד (הדף שלהם יודפס בלי תווית) - לרשימה בשמות
export function listRowsWithoutBarcode(rows, store) {
  return (rows ?? []).filter((row) => !lookupShipmentBarcode(row, store));
}

// ---- שמירה בדפדפן ----

function getStorageKey() {
  let phone = '';
  try {
    phone = JSON.parse(sessionStorage.getItem('user') || 'null')?.phone ?? '';
  } catch {
    phone = '';
  }
  return `shipmentBarcodes-${phone || 'guest'}`;
}

// ערך שמור נבדק מחדש בטעינה: ברקוד לא תקין לא יגיע להדפסה גם אם האחסון נפגם
function sanitizeEntries(raw) {
  const entries = {};
  if (!raw || typeof raw !== 'object') return entries;
  Object.entries(raw).forEach(([key, entry]) => {
    if (!key || !isValidBarcode(entry?.barcode)) return;
    const address = entry.address && typeof entry.address === 'object'
      ? Object.fromEntries(ADDRESS_FIELDS.map((field) => [field, normalizeValue(entry.address[field])]))
      : null;
    entries[key] = {
      barcode: entry.barcode,
      codedAddress: typeof entry.codedAddress === 'string' ? entry.codedAddress : '',
      address,
    };
  });
  return entries;
}

export function saveBarcodeStore({ fileName = '', loadedAt = new Date().toISOString(), entries, missingAddressFields = [] }) {
  try {
    localStorage.setItem(getStorageKey(), JSON.stringify({ fileName, loadedAt, entries, missingAddressFields }));
    return true;
  } catch (err) {
    console.error('שמירת הברקודים בדפדפן נכשלה:', err);
    return false;
  }
}

// null - לא נטען קובץ (או שהערך השמור פגום)
export function loadBarcodeStore() {
  try {
    const parsed = JSON.parse(localStorage.getItem(getStorageKey()) || 'null');
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      fileName: typeof parsed.fileName === 'string' ? parsed.fileName : '',
      loadedAt: typeof parsed.loadedAt === 'string' ? parsed.loadedAt : '',
      entries: sanitizeEntries(parsed.entries),
      missingAddressFields: Array.isArray(parsed.missingAddressFields) ? parsed.missingAddressFields : [],
    };
  } catch {
    return null;
  }
}

export function clearBarcodeStore() {
  try {
    localStorage.removeItem(getStorageKey());
  } catch {
    // אחסון חסום - אין מה למחוק
  }
}
