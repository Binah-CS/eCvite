// שמירה של הגדרות המעטפה, בשתי רמות:
// - פרטי השולחים: דרך senderStore.js - המקום היחיד שטוען ושומר שולחים, משותף למעטפות
//   ולהזמנות. מיוצאים מכאן גם כן, כדי שמי שכבר מייבא אותם מכאן ימשיך לעבוד.
// - כל שאר ההגדרות: רק לחזרה מ"שינוי הגדרות הדפסה", ב-sessionStorage, כמו ערכי saved*
//   של המדבקות. בכל פתיחה אחרת החלון מתחיל מברירות המחדל.
// כל גישה עטופה ב-try/catch - אחסון חסום, מלא או ערך פגום לא יכולים לשבור את ההדפסה
import {
  CORNER_SIDES,
  SENDER_PLACEMENTS,
  createDefaultEnvelopeSettings,
  isFlapShape,
  isKnownEnvelopeSize,
} from './envelopeFormats';
import { loadSavedSenders } from './senderStore';
import { sanitizeShipmentPlacement } from './barcodeSpec';

export { loadSavedSenders, saveSenders } from './senderStore';

export const SAVED_ENVELOPE_SETTINGS_KEY = 'savedEnvelopeSettings';

function sanitizeSettings(raw) {
  const defaults = createDefaultEnvelopeSettings();
  if (!raw || typeof raw !== 'object') return defaults;
  return {
    ...defaults,
    sizeId: isKnownEnvelopeSize(raw.sizeId) ? raw.sizeId : defaults.sizeId,
    customSize: raw.customSize && typeof raw.customSize === 'object'
      ? { ...defaults.customSize, ...raw.customSize }
      : defaults.customSize,
    printSender: typeof raw.printSender === 'boolean' ? raw.printSender : defaults.printSender,
    senderPlacement: SENDER_PLACEMENTS.includes(raw.senderPlacement) ? raw.senderPlacement : defaults.senderPlacement,
    cornerSide: CORNER_SIDES.includes(raw.cornerSide) ? raw.cornerSide : defaults.cornerSide,
    flapDepthMm: raw.flapDepthMm ?? defaults.flapDepthMm,
    flapShape: isFlapShape(raw.flapShape) ? raw.flapShape : defaults.flapShape,
    // פינת ברקוד המשלוח - רק כשנבחרה. בלי בחירה אין שדה, וההדפסה משתמשת בימין למעלה
    ...(raw.shipmentBarcode && typeof raw.shipmentBarcode === 'object'
      ? { shipmentBarcode: sanitizeShipmentPlacement(raw.shipmentBarcode) } : {}),
  };
}

// הגדרות המעטפה בלי השולחים (שנשמרים בנפרד) ובלי senderTypography (שעוד לא נבחר בחלון).
// זה מה שנשמר - גם לחזרה מהתצוגה וגם בשרת אצל המשתמשת (ר' saveEnvelopePrintSettings)
export function toStoredEnvelopeSettings(settings) {
  const { senders, senderTypography, ...rest } = settings ?? {};
  return rest;
}

// נקרא רק ב"שינוי הגדרות הדפסה". השולחים לא כאן, כי הם כבר שמורים בנפרד
export function saveEnvelopeSettingsForReturn(settings) {
  try {
    sessionStorage.setItem(SAVED_ENVELOPE_SETTINGS_KEY, JSON.stringify(toStoredEnvelopeSettings(settings)));
  } catch (err) {
    console.error('שמירת הגדרות המעטפה לחזרה מהתצוגה נכשלה:', err);
  }
}

// ההגדרות שהחלון נפתח איתן: בחזרה מהתצוגה המקדימה - מה שנשמר לפני היציאה אליה; אחרת
// הבחירה השמורה של המשתמשת בשרת (saved, החלק envelope של הבחירות השמורות); ובלי אף אחד
// מהם - ברירות המחדל. ערך לא תקין מוחלף בברירת המחדל שלו. בכל המקרים עם השולחים השמורים,
// כך שהשדות כבר מלאים כשמסמנים הדפסת שולח
export function loadInitialEnvelopeSettings({ returning = false, saved = null } = {}) {
  let fromPreview = null;
  if (returning) {
    try {
      fromPreview = JSON.parse(sessionStorage.getItem(SAVED_ENVELOPE_SETTINGS_KEY) || 'null');
    } catch {
      fromPreview = null;
    }
  }
  return { ...sanitizeSettings(fromPreview ?? saved), senders: loadSavedSenders() };
}
