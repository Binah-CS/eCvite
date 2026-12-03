// שמירה של הגדרות ההזמנה (הדפסה על ההזמנה, בלי מעטפה), באותו מבנה כמו envelopePrintSettings:
// - פרטי השולחים: לא כאן. הם משותפים עם המעטפות ועוברים רק דרך senderStore.js
// - כל שאר ההגדרות: לחזרה מ"שינוי הגדרות הדפסה" ב-sessionStorage, ובשרת אצל המשתמשת (בשדה
//   invitation של הבחירות השמורות של ההזמנות, ר' saveInvitationPrintSettings)
// כל גישה עטופה ב-try/catch - אחסון חסום, מלא או ערך פגום לא יכולים לשבור את ההדפסה
import { CORNER_SIDES, SENDER_PLACEMENTS, isFlapShape } from './envelopeFormats';
import { createDefaultInvitationSettings, isKnownInvitationSize } from './invitationFormats';
import { normalizeOffset } from './envelopeLayout';
import { loadSavedSenders } from './senderStore';
import { sanitizeShipmentPlacement } from './barcodeSpec';

export const SAVED_INVITATION_SETTINGS_KEY = 'savedInvitationSettings';

// בחירות השולח שנלקחות מהמעטפות כשעוד אין הגדרות שמורות של הזמנות. מבנה ההזמנה (גודל,
// לשונית, חלק פנימי) לא נלקח: מידות של מעטפה לא מתאימות להזמנה
const SENDER_CHOICES_FROM_ENVELOPE = ['printSender', 'senderPlacement', 'cornerSide'];

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function sanitizeSenderChoices(raw, defaults) {
  return {
    printSender: typeof raw.printSender === 'boolean' ? raw.printSender : defaults.printSender,
    senderPlacement: SENDER_PLACEMENTS.includes(raw.senderPlacement) ? raw.senderPlacement : defaults.senderPlacement,
    cornerSide: CORNER_SIDES.includes(raw.cornerSide) ? raw.cornerSide : defaults.cornerSide,
  };
}

function sanitizeSettings(raw) {
  const defaults = createDefaultInvitationSettings();
  if (!isPlainObject(raw)) return defaults;
  return {
    ...defaults,
    sizeId: isKnownInvitationSize(raw.sizeId) ? raw.sizeId : defaults.sizeId,
    customSize: isPlainObject(raw.customSize) ? { ...defaults.customSize, ...raw.customSize } : defaults.customSize,
    ...sanitizeSenderChoices(raw, defaults),
    flapDepthMm: raw.flapDepthMm ?? defaults.flapDepthMm,
    flapShape: isFlapShape(raw.flapShape) ? raw.flapShape : defaults.flapShape,
    firstPanelMm: raw.firstPanelMm === undefined ? defaults.firstPanelMm : raw.firstPanelMm,
    recipientOffset: normalizeOffset(raw.recipientOffset),
    senderOffset: normalizeOffset(raw.senderOffset),
    // פינת ברקוד המשלוח - רק כשנבחרה. בלי בחירה אין שדה, וההדפסה משתמשת בימין למעלה
    ...(isPlainObject(raw.shipmentBarcode) ? { shipmentBarcode: sanitizeShipmentPlacement(raw.shipmentBarcode) } : {}),
  };
}

// הגדרות ההזמנה בלי השולחים (שנשמרים בנפרד) ובלי senderTypography - מה שנשמר, גם לחזרה
// מהתצוגה וגם בשרת
export function toStoredInvitationSettings(settings) {
  const { senders, senderTypography, ...rest } = settings ?? {};
  return rest;
}

export function saveInvitationSettingsForReturn(settings) {
  try {
    sessionStorage.setItem(SAVED_INVITATION_SETTINGS_KEY, JSON.stringify(toStoredInvitationSettings(settings)));
  } catch (err) {
    console.error('שמירת הגדרות ההזמנה לחזרה מהתצוגה נכשלה:', err);
  }
}

// ההגדרות שהחלון נפתח איתן:
//   1. בחזרה מהתצוגה המקדימה - מה שנשמר לפני היציאה אליה
//   2. ההגדרות השמורות של ההזמנות בשרת (saved) - ואז רק הן
//   3. בפעם הראשונה (אין הגדרות של הזמנות): ברירות המחדל של ההזמנה, ובחירות השולח (האם
//      להדפיס, מיקום, צד) מההגדרות השמורות של המעטפות (savedEnvelope), אם יש
// בכל המקרים עם השולחים השמורים, המשותפים עם המעטפות
export function loadInitialInvitationSettings({ returning = false, saved = null, savedEnvelope = null } = {}) {
  let fromPreview = null;
  if (returning) {
    try {
      fromPreview = JSON.parse(sessionStorage.getItem(SAVED_INVITATION_SETTINGS_KEY) || 'null');
    } catch {
      fromPreview = null;
    }
  }
  const own = isPlainObject(fromPreview) ? fromPreview : (isPlainObject(saved) ? saved : null);
  let settings;
  if (own) {
    settings = sanitizeSettings(own);
  } else {
    const defaults = createDefaultInvitationSettings();
    const fromEnvelope = isPlainObject(savedEnvelope)
      ? Object.fromEntries(SENDER_CHOICES_FROM_ENVELOPE.filter((key) => key in savedEnvelope).map((key) => [key, savedEnvelope[key]]))
      : {};
    settings = { ...defaults, ...sanitizeSenderChoices({ ...defaults, ...fromEnvelope }, defaults) };
  }
  return { ...settings, senders: loadSavedSenders() };
}
