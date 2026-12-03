// src/utils/barcodeSpec.js
// כל המידות והטקסטים של ברקוד המשלוח (ShipmentBarcode) - המקום היחיד לשנות אותם. הגודל
// הסופי נקבע אחרי בדיקת הדפסה וסריקה, ולכן הכול כאן ולא בתוך הרכיב.
//
// רוחב הפס: עדיף מספר שלם של נקודות מדפסת. 0.17 מ"מ = 2 נקודות ב-300dpi (4 ב-600dpi).
// אם צריך פס עבה יותר - 0.254 (3 נקודות ב-300dpi), ולא 0.21 (2.48 נקודות - פסים לא אחידים)

export const BARCODE_FORMAT = 'CODE128C';

export const BAR_MODULE_MM = 0.17; // רוחב הפס הצר ביותר
export const BAR_HEIGHT_MM = 8;
export const QUIET_MODULES = 10; // שוליים לבנים בכל צד, ביחידות של פס צר

// שורת השולח מעל הברקוד. השם והטלפון - רק כאן
export const SENDER_LABEL = 'Click Post · 054-859-2344';
export const LABEL_GAP_MM = 2; // רווח מינימלי בין שורת השולח לפסים

export const LABEL_PT = 6; // שורת השולח
export const NUMBER_PT = 7; // המספר הקריא מתחת לפסים
export const CODE_PT = 6; // קוד הכתובת (coded_address)
export const TEXT_LINE_HEIGHT = 1.2;
export const TEXT_FONT_FAMILY = 'Arial, "Helvetica Neue", Helvetica, sans-serif';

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
  senderLabel: SENDER_LABEL,
  labelGapMm: LABEL_GAP_MM,
  labelPt: LABEL_PT,
  numberPt: NUMBER_PT,
  codePt: CODE_PT,
  lineHeight: TEXT_LINE_HEIGHT,
  fontFamily: TEXT_FONT_FAMILY,
  edgeTopMm: EDGE_TOP_MM,
  edgeBottomMm: EDGE_BOTTOM_MM,
  edgeSideMm: EDGE_SIDE_MM,
  orientation: ORIENTATION,
});

export const MM_PER_PT = 25.4 / 72;
