// מקור אמת לגדלי ההזמנות ולמבנה ההגדרות של הדפסה על ההזמנה (בלי מעטפה). ההזמנה מגיעה פתוחה,
// ומלמעלה למטה יש בה: לשונית, חלק אמצעי (החזית, עם הנמען) וחלק שמתקפל פנימה, אל גב החלק
// האמצעי. הלשונית מתקפלת מעליו, וההזמנה המקופלת היא המעטפה. כל המידות במילימטרים.
//
// המידה המקופלת (widthMm × heightMm) היא בדיוק מעטפה, ולכן ההגדרות הן ההגדרות של מעטפה
// (גודל, מצב שולח, לשונית, שולחים - ר' envelopeFormats) ועוד מה שייחודי להזמנה. flapDepthMm
// הוא גובה הלשונית. הוספת גודל היא שורה ב-INVITATION_SIZES, באותו מבנה של ENVELOPE_SIZES
import {
  CUSTOM_ENVELOPE_ID,
  ENVELOPE_SIZE_LIMITS,
  createDefaultEnvelopeSettings,
  getDefaultFlapDepth,
  resolveSizeDimensions,
} from './envelopeFormats';

// defaultFlapDepthMm - גובה הלשונית; defaultFirstPanelMm - גובה החלק שמתקפל פנימה
// (null = כמו הגובה המקופל). רשומה לדוגמה - המידות האמיתיות יגיעו מהספק
export const INVITATION_SIZES = [
  { id: 'regular', label: 'הזמנה רגילה – 18×13 ס"מ', widthMm: 180, heightMm: 130, defaultFlapDepthMm: 40, defaultFirstPanelMm: null },
];

// בשלב הזה הזמנה שוכבת או מרובעת בלבד (רוחב >= גובה במידה המקופלת), באותו טווח של המעטפות
export const INVITATION_SIZE_LIMITS = ENVELOPE_SIZE_LIMITS;

// מעל האורך הזה (בערך Legal) יש אזהרה שהמדפסת עלולה לא לתמוך בדף. לא חוסם הדפסה
export const LONG_SHEET_WARNING_MM = 356;

// שמות החלקים בתצוגה (panelCaptions) - רק לעין, לא מודפסים
export const INVITATION_PANEL_CAPTIONS = {
  tab: 'לשונית',
  front: 'חזית (כתובת הנמען)',
  inner: 'חלק מתקפל פנימה',
};

// orientation ו-zones שמורים לעתיד: הזמנה עומדת (לשונית בצד), ואזורים נוספים (ברקוד, אזורים
// אסורים). היום יש רק landscape, ו-zones לא נקרא
export const INVITATION_ORIENTATIONS = ['landscape'];

export function isKnownInvitationSize(sizeId) {
  return sizeId === CUSTOM_ENVELOPE_ID || INVITATION_SIZES.some((size) => size.id === sizeId);
}

export function getDefaultFirstPanel(sizeId) {
  return INVITATION_SIZES.find((size) => size.id === sizeId)?.defaultFirstPanelMm ?? null;
}

export function createDefaultInvitationSettings() {
  const sizeId = INVITATION_SIZES[0].id;
  return {
    ...createDefaultEnvelopeSettings(),
    sizeId,
    customSize: { widthMm: INVITATION_SIZES[0].widthMm, heightMm: INVITATION_SIZES[0].heightMm },
    flapDepthMm: getDefaultFlapDepth(sizeId, INVITATION_SIZES),
    firstPanelMm: getDefaultFirstPanel(sizeId),
    // בכיוון הקריאה של הטקסט בהזמנה המקופלת: x חיובי = ימינה, y חיובי = למטה (ר' toSheetOffset)
    recipientOffset: { x: 0, y: 0 },
    senderOffset: { x: 0, y: 0 },
    orientation: 'landscape',
    zones: [],
  };
}

// המידה המקופלת בפועל, או null אם המידות המותאמות לא תקינות
export function resolveInvitationDimensions(settings = {}) {
  return resolveSizeDimensions(settings, { sizes: INVITATION_SIZES, limits: INVITATION_SIZE_LIMITS });
}

// גובה החלק שמתקפל פנימה: ריק או null = כמו הגובה המקופל. ערך אחר חייב להיות חיובי ולא
// גבוה מהחלק האמצעי (אחרת הוא בולט מעבר לקיפול). null כשהערך לא תקין
export function resolveFirstPanelMm(firstPanelMm, heightMm) {
  if (firstPanelMm === '' || firstPanelMm === null || firstPanelMm === undefined) return heightMm;
  const value = Number(firstPanelMm);
  return Number.isFinite(value) && value > 0 && value <= heightMm ? value : null;
}

// גודל הדף הפתוח: לשונית + חלק אמצעי + חלק פנימי. null כשמשהו לא תקין
export function getOpenSheetSize(settings) {
  const dimensions = resolveInvitationDimensions(settings);
  if (!dimensions) return null;
  const tab = Number(settings.flapDepthMm);
  const firstPanel = resolveFirstPanelMm(settings.firstPanelMm, dimensions.heightMm);
  if (!(tab > 0) || tab > dimensions.heightMm || firstPanel === null) return null;
  return { widthMm: dimensions.widthMm, heightMm: tab + dimensions.heightMm + firstPanel };
}

export function isLongSheet(sheetSize) {
  return Boolean(sheetSize) && sheetSize.heightMm > LONG_SHEET_WARNING_MM;
}
