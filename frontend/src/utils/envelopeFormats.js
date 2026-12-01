// מקור אמת יחיד לגדלי המעטפות ולמבנה ההגדרות של הדפסת מעטפה. הוספת גודל חדש היא
// הוספת שורה אחת ל-ENVELOPE_SIZES - כל השאר (הרשימה בחלון, הפריסה, התצוגה) נגזר ממנה.
// כל המידות במילימטרים. הלשונית נמצאת על הצלע הארוכה, ולכן widthMm היא המידה הגדולה.

export const MM_TO_PX = 96 / 25.4;

export const MAX_SENDERS = 2;

// צורות הלשונית. maxSenders - כמה שולחים נכנסים בה, כמו maxSenders ב-SENDER_MODES: במשולשת
// הרוחב צר מדי לשתי עמודות, ולכן מודפס רק הראשון
export const FLAP_SHAPES = {
  straight: { maxSenders: MAX_SENDERS },
  triangular: { maxSenders: 1 },
};
export const DEFAULT_FLAP_SHAPE = 'straight';

export function isFlapShape(value) {
  return Object.prototype.hasOwnProperty.call(FLAP_SHAPES, value);
}

export const ENVELOPE_SIZES = [
  { id: 'a7', label: 'סטנדרטית', widthMm: 184, heightMm: 133, defaultFlapDepthMm: 40 },
  { id: 'c6', label: 'קטנה', widthMm: 162, heightMm: 114, defaultFlapDepthMm: 30 },
];

export const CUSTOM_ENVELOPE_ID = 'custom';
export const DEFAULT_CUSTOM_ENVELOPE = { widthMm: 184, heightMm: 133 };
const DEFAULT_CUSTOM_FLAP_DEPTH_MM = 40;

// מיקום השולח כשמדפיסים אותו. כל ערך כאן הוא גם מפתח ב-SENDER_MODES (envelopeLayout)
export const SENDER_PLACEMENTS = ['openFlap', 'frontCorner'];
export const DEFAULT_SENDER_PLACEMENT = 'openFlap';

// הצד של השולח בפינה. auto = לפי שפת הנמען של כל מעטפה (ר' resolveCornerSide)
export const CORNER_SIDES = ['auto', 'right', 'left'];
export const DEFAULT_CORNER_SIDE = 'auto';

// המקום היחיד שמתרגם את הבחירות בחלון למצב שולח. ביטול "הדפס גם את פרטי השולח" לא
// נוגע במיקום, כך שסימון מחדש מחזיר את מה שנבחר קודם
export function getSenderMode(settings) {
  if (!settings?.printSender) return 'none';
  return SENDER_PLACEMENTS.includes(settings.senderPlacement) ? settings.senderPlacement : DEFAULT_SENDER_PLACEMENT;
}

// אותם שמות שדות כמו אצל הנמען (street, houseNo, city, country). מיקוד קיים רק לשולח
export const SENDER_REQUIRED_FIELDS = ['name', 'street', 'city'];
export const SENDER_FIELDS = [...SENDER_REQUIRED_FIELDS, 'houseNo', 'zip', 'country'];

export function createEmptySender() {
  return Object.fromEntries(SENDER_FIELDS.map((field) => [field, '']));
}

export function isSenderComplete(sender) {
  return SENDER_REQUIRED_FIELDS.every((field) => String(sender?.[field] ?? '').trim() !== '');
}

export function hasSenderDetails(sender) {
  return SENDER_FIELDS.some((field) => String(sender?.[field] ?? '').trim() !== '');
}

export function isKnownEnvelopeSize(sizeId) {
  return sizeId === CUSTOM_ENVELOPE_ID || ENVELOPE_SIZES.some((size) => size.id === sizeId);
}

// sizes - טבלת הגדלים של המוצר (ברירת המחדל: מעטפות). לגודל מותאם - עומק ברירת המחדל
export function getDefaultFlapDepth(sizeId, sizes = ENVELOPE_SIZES) {
  const size = sizes.find((candidate) => candidate.id === sizeId);
  return size ? size.defaultFlapDepthMm : DEFAULT_CUSTOM_FLAP_DEPTH_MM;
}

export function createDefaultEnvelopeSettings() {
  const sizeId = ENVELOPE_SIZES[0].id;
  return {
    sizeId,
    customSize: { ...DEFAULT_CUSTOM_ENVELOPE },
    printSender: false,
    senderPlacement: DEFAULT_SENDER_PLACEMENT,
    cornerSide: DEFAULT_CORNER_SIDE,
    flapDepthMm: getDefaultFlapDepth(sizeId),
    flapShape: DEFAULT_FLAP_SHAPE,
    senders: [createEmptySender()],
    // שמור להגדרות כתב נפרדות לשולח בעתיד. null = נגזר מהנמען (ר' resolveSenderTypography)
    senderTypography: null,
  };
}

function toPositiveNumber(value) {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

// טווח המידות המותאמות. במינימום, כתובת רגילה (עד שם + 4 שורות) נכנסת בגודל הכתב המינימלי
// גם עם שולח בפינה; נמען עם הרבה עמודות נוספות יכול לגלוש, ואז יש אזהרה (ר'
// getEnvelopeFontScaleRange). המקסימום תופס בעיקר הקלדה שגויה (1840 במקום 184)
export const MIN_ENVELOPE_WIDTH_MM = 110;
export const MIN_ENVELOPE_HEIGHT_MM = 80;
export const MAX_ENVELOPE_WIDTH_MM = 350;
export const MAX_ENVELOPE_HEIGHT_MM = 260;

// הטווח של המעטפות. מוצר אחר (הזמנות) מעביר טווח משלו לאותן פונקציות
export const ENVELOPE_SIZE_LIMITS = {
  minWidthMm: MIN_ENVELOPE_WIDTH_MM,
  minHeightMm: MIN_ENVELOPE_HEIGHT_MM,
  maxWidthMm: MAX_ENVELOPE_WIDTH_MM,
  maxHeightMm: MAX_ENVELOPE_HEIGHT_MM,
};

function isInSizeRange(widthMm, heightMm, limits) {
  return widthMm >= limits.minWidthMm && widthMm <= limits.maxWidthMm
    && heightMm >= limits.minHeightMm && heightMm <= limits.maxHeightMm;
}

// הסיבה שהמידות המותאמות לא תקינות, או null. הלשונית על הצלע הארוכה, ולכן הרוחב צריך
// להיות לפחות הגובה. swapped: אחרי החלפת הרוחב והגובה המידות היו תקינות
export function getCustomSizeError(customSize, limits = ENVELOPE_SIZE_LIMITS) {
  const widthMm = toPositiveNumber(customSize?.widthMm);
  const heightMm = toPositiveNumber(customSize?.heightMm);
  if (!widthMm || !heightMm) return 'invalid';
  if (heightMm > widthMm) return isInSizeRange(heightMm, widthMm, limits) ? 'swapped' : 'portrait';
  if (widthMm < limits.minWidthMm || heightMm < limits.minHeightMm) return 'tooSmall';
  if (widthMm > limits.maxWidthMm || heightMm > limits.maxHeightMm) return 'tooLarge';
  return null;
}

// המידות בפועל לפי טבלת גדלים (sizes) וטווח למידות מותאמות (limits), או null אם המידות
// המותאמות לא תקינות. משותף לכל מה שנבחר מטבלת גדלים או במידות מותאמות
export function resolveSizeDimensions({ sizeId, customSize } = {}, { sizes, limits }) {
  const size = sizes.find((candidate) => candidate.id === sizeId);
  if (size) return { widthMm: size.widthMm, heightMm: size.heightMm };
  if (sizeId !== CUSTOM_ENVELOPE_ID || getCustomSizeError(customSize, limits)) return null;
  return { widthMm: Number(customSize.widthMm), heightMm: Number(customSize.heightMm) };
}

// מידות המעטפה בפועל, או null אם המידות המותאמות לא תקינות (ר' getCustomSizeError)
export function resolveEnvelopeDimensions(settings = {}) {
  return resolveSizeDimensions(settings, { sizes: ENVELOPE_SIZES, limits: ENVELOPE_SIZE_LIMITS });
}

// הלשונית לא יכולה להיות עמוקה יותר מגובה המעטפה שעליה היא נסגרת
export function isValidFlapDepth(flapDepthMm, heightMm) {
  const depth = toPositiveNumber(flapDepthMm);
  return depth !== null && depth <= heightMm;
}
