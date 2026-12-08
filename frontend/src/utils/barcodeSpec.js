// src/utils/barcodeSpec.js
// כל המידות והטקסטים של ברקוד המשלוח (ShipmentBarcode) - המקום היחיד לשנות אותם. הגודל
// הסופי נקבע אחרי בדיקת הדפסה וסריקה, ולכן הכול כאן ולא בתוך הרכיב.
//
// רוחב הפס: עדיף מספר שלם של נקודות מדפסת. 0.254 מ"מ = 3 נקודות ב-300dpi (6 ב-600dpi).
// לא 0.21 או 0.4 (2.48 / 4.72 נקודות - פסים לא אחידים). פס דק יותר: 0.17 (2 נקודות)

export const BARCODE_FORMAT = 'CODE128C';

export const MM_PER_PT = 25.4 / 72;

export const BAR_MODULE_MM = 0.254; // רוחב הפס הצר ביותר
export const QUIET_MODULES = 10; // שוליים לבנים בכל צד, ביחידות של פס צר

// התווית: מסגרת שחורה בגודל קבוע, מלמעלה למטה - פס "קליק פוסט", "נא אשרו", טלפון, הפסים,
// המספר וקוד הכתובת. הטקסטים והטלפון - רק כאן. הכול בשחור (חוץ מהטקסט הלבן בפס)
export const CARRIER_NAME = 'קליק פוסט';
export const CONFIRM_TEXT = 'נא אשרו את קבלת ההזמנה';
export const CONTACT_PHONE = '054-859-2344';

export const LABEL_WIDTH_MM = 40; // כולל המסגרת
export const LABEL_HEIGHT_MM = 30; // כולל המסגרת
export const BORDER_MM = 0.3;
export const BAND_PADDING_MM = 0.4; // מעל ומתחת לטקסט בפס השחור
export const BAND_RULE_MM = 0.2; // הקווים הלבנים משני צדי "קליק פוסט"
export const ROW_GAP_MM = 0.3; // בין השורות
export const BOTTOM_PADDING_MM = 0.5;

export const CARRIER_PT = 8; // "קליק פוסט", מודגש
export const CONFIRM_PT = 7; // "נא אשרו את קבלת ההזמנה"
export const PHONE_PT = 10; // הטלפון, מודגש
export const NUMBER_PT = 10; // המספר הקריא מתחת לפסים, מודגש
export const CODE_PT = 6.5; // קוד הכתובת (coded_address)
export const TEXT_LINE_HEIGHT = 1.2;
export const TEXT_FONT_FAMILY = 'Arial, "Helvetica Neue", Helvetica, sans-serif';

// אייקון הטלפון: בגובה הכתב עצמו, נמוך מגובה השורה - כך שלא מגדיל אותה
export const PHONE_ICON_MM = PHONE_PT * MM_PER_PT;

// גובה הפסים: מה שנשאר בתווית אחרי המסגרת, השורות והריווחים - ולא פחות מ-MIN_BAR_HEIGHT_MM.
// מחושב, כך ששינוי של כתב או ריווח מעדכן אותו לבד (מעוגל כלפי מטה ל-0.01 מ"מ)
export const MIN_BAR_HEIGHT_MM = 8;
export const textLineMm = (pt) => pt * MM_PER_PT * TEXT_LINE_HEIGHT;
const ROWS_BESIDES_BARS_MM = 2 * BORDER_MM
  + textLineMm(CARRIER_PT) + 2 * BAND_PADDING_MM
  + textLineMm(CONFIRM_PT) + textLineMm(PHONE_PT) + textLineMm(NUMBER_PT) + textLineMm(CODE_PT)
  + 5 * ROW_GAP_MM + BOTTOM_PADDING_MM;
export const BAR_HEIGHT_MM = Math.max(
  MIN_BAR_HEIGHT_MM,
  Math.floor((LABEL_HEIGHT_MM - ROWS_BESIDES_BARS_MM) * 100) / 100,
);

// המיקום: פינה של החלק שבו נמצא הנמען, לפי כיוון הקריאה של הנמען. הפינה נבחרת בחלון
// ההדפסה (ר' resolveShipmentPlacement); בלי בחירה שמורה - ימין למעלה. המרחקים נמדדים
// מקצוות החלק (לא הדף) בפינה שנבחרה, ובהזמנה לא קטנים ממרווח הקיפול
export const BARCODE_CORNERS = ['top-right', 'top-left', 'bottom-right', 'bottom-left'];
export const DEFAULT_BARCODE_CORNER = 'top-right';
export const EDGE_TOP_MM = 5;
export const EDGE_BOTTOM_MM = 5;
export const EDGE_SIDE_MM = 5;

// 'horizontal' - שוכב, מקביל לטקסט הנמען. 'vertical' - עומד לאורך הקצה הצדדי שצמוד לפינה
// (נקרא מלמטה למעלה); כל היחידה - שולח, פסים, מספר וקוד - מסתובבת יחד
export const ORIENTATION = 'horizontal';

// הכלי פעיל רק כשהדגל המקומי דלוק (frontend/.env.local, לא בגיט). המקום היחיד שבודק אותו -
// גם עמוד ההדפסה וגם בחירת הפינה בחלון ההגדרות
export function isBarcodeFeatureEnabled() {
  return process.env.REACT_APP_ENABLE_BARCODES === 'true';
}

// הבחירה השמורה בהגדרות המוצר (settings.shipmentBarcode). פינה לא מוכרת או חסרה - ימין
// למעלה. offset - שמור להזזה עתידית במ"מ (OffsetControl), בכיוון הקריאה של הנמען
export function sanitizeShipmentPlacement(raw) {
  const corner = BARCODE_CORNERS.includes(raw?.corner) ? raw.corner : DEFAULT_BARCODE_CORNER;
  const axis = (value) => (Number.isFinite(Number(value)) && value !== '' && value !== null ? Number(value) : 0);
  return { corner, offset: { x: axis(raw?.offset?.x), y: axis(raw?.offset?.y) } };
}

export function resolveShipmentPlacement(settings) {
  return sanitizeShipmentPlacement(settings?.shipmentBarcode);
}

export const BARCODE_SPEC = Object.freeze({
  format: BARCODE_FORMAT,
  moduleMm: BAR_MODULE_MM,
  barHeightMm: BAR_HEIGHT_MM,
  quietModules: QUIET_MODULES,
  carrierName: CARRIER_NAME,
  confirmText: CONFIRM_TEXT,
  contactPhone: CONTACT_PHONE,
  labelWidthMm: LABEL_WIDTH_MM,
  labelHeightMm: LABEL_HEIGHT_MM,
  borderMm: BORDER_MM,
  bandPaddingMm: BAND_PADDING_MM,
  bandRuleMm: BAND_RULE_MM,
  rowGapMm: ROW_GAP_MM,
  bottomPaddingMm: BOTTOM_PADDING_MM,
  carrierPt: CARRIER_PT,
  confirmPt: CONFIRM_PT,
  phonePt: PHONE_PT,
  phoneIconMm: PHONE_ICON_MM,
  numberPt: NUMBER_PT,
  codePt: CODE_PT,
  lineHeight: TEXT_LINE_HEIGHT,
  fontFamily: TEXT_FONT_FAMILY,
  edgeTopMm: EDGE_TOP_MM,
  edgeBottomMm: EDGE_BOTTOM_MM,
  edgeSideMm: EDGE_SIDE_MM,
  orientation: ORIENTATION,
});
