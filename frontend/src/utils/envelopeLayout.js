// חישוב הפריסה של מעטפה במילימטרים - פונקציות טהורות, בלי React ובלי DOM. הרינדור
// (EnvelopeSheet) רק עובר על מה שמוחזר מכאן, ולכן מצב שולח חדש לא משנה אותו.
//
// התוצאה היא רשימת "מעברים" (passes): כל מעבר הוא דף אחד שעובר במדפסת לכל נמען.
// none, openFlap ו-frontCorner צריכים מעבר אחד; הדפסה בשני מעברים (twoPass) תחזיר שניים.
import { FONT_SCALE_MIN, FONT_SCALE_DEFAULT, FONT_SCALE_STEP } from './labelSheetLayout';
import { normalizeLetterSpacing } from '../fonts/fonts';
import {
  FLAP_SHAPES,
  MAX_SENDERS,
  MM_TO_PX,
  getSenderMode,
  hasSenderDetails,
  isSenderComplete,
  isFlapShape,
  isValidFlapDepth,
  resolveEnvelopeDimensions,
} from './envelopeFormats';

const MIN_MARGIN_MM = 5; // האזור שרוב המדפסות לא מדפיסות בו
const MARGIN_RATIO = 0.05; // שוליים שגדלים עם המעטפה
export const FOLD_GAP_MM = 3; // מרחק הטקסט מקו הקיפול. ברירת המחדל - מוצר אחר יכול להעביר מרווח משלו
const SENDER_COLUMN_GAP_MM = 4;
export const TRIANGLE_SIDE_INSET_MM = 2;

// גודל הכתב. הבסיס (100%) נקבע ב-pt למעטפה בגובה REFERENCE_HEIGHT_MM, ומשתנה עם גובה
// המעטפה. מעליו הבחירה של המשתמשת, בתוך גבולות מוחלטים ב-pt (ר' getEnvelopeFontScaleRange)
const PX_PER_PT = 96 / 72;
const pt = (value) => value * PX_PER_PT;
const REFERENCE_HEIGHT_MM = 133; // גובה המעטפה הסטנדרטית, שלפיו נקבע גודל הכתב הבסיסי
const BASE_NAME_PX = pt(15);
const BASE_LINE_PX = pt(12);
const MIN_FONT_RATIO = 0.6;
const MAX_FONT_RATIO = 1.4;
export const RECIPIENT_MIN_LINE_PX = pt(10); // שורות הכתובת של הנמען לא קטנות מזה
// שם הנמען לא גדל מעבר לזה. 18pt היה התקרה כשהשם בבסיס היה 14pt; היא גדלה יחד עם השם,
// כך שהגודל המקסימלי במונה לא ירד בגלל שהשם גדל ביחס לכתובת
export const RECIPIENT_MAX_NAME_PX = pt((18 * 15) / 14);
export const SENDER_MIN_LINE_PX = pt(8); // שורות השולח לא קטנות מזה, גם כשהוא לא נכנס (אז יש אזהרה)
// ריווח השורות במעטפה. נפרד מהמדבקות (LABEL_LINE_HEIGHT), כדי ששינוי כאן לא יזיז אותן
export const ENVELOPE_LINE_HEIGHT = 1.25;
const NAME_LINE_MARGIN_PX = 2;
const ENVELOPE_FONT_SCALE_MAX = 200; // גבול לבחירה השמורה. הגבול בפועל הוא ב-pt
const SENDER_EXTRA_MM = 1; // תוספת ביטחון לגובה השולח

// כמה שורות יש בבלוק: בגודל שם (שם, "לכבוד" בשורה נפרדת, פנייה באנגלית) ובגודל פרטים.
// לנמען זה נספר מהנמענים בפועל (countRecipientLines ב-EnvelopeSheet), ובלעדיהם זו ההנחה
export const REFERENCE_RECIPIENT_LINES = { nameLines: 1, detailLines: 3 }; // שם, כתובת, עיר, ארץ
export const SENDER_LINES = { nameLines: 1, detailLines: 3 }; // שם, כתובת, עיר ומיקוד, ארץ - המקסימום

export const CORNER_GAP_MM = 4; // הרווח בין השולח בפינה לבין הנמען שמתחתיו
const CORNER_WIDTH_RATIO = 0.45; // החלק מרוחב החזית שהשולח בפינה תופס. השאר נשאר לבול
export const CORNER_MIN_SENDER_WIDTH_MM = 60; // במעטפה צרה, כדי ששורות השולח לא יישברו
export const CORNER_STAMP_MIN_MM = 25; // המקום שתמיד נשאר לבול בפינה הנגדית
const CORNER_BOTTOM_GAP_RATIO = 0.1;

export function getEnvelopeMargin({ widthMm, heightMm }) {
  return Math.max(MIN_MARGIN_MM, Math.min(widthMm, heightMm) * MARGIN_RATIO);
}

// במצב הפינה הנמען לא יורד עד השוליים הרגילים בתחתית, אלא שומר רווח גדול יותר
export function getCornerBottomGap(dimensions) {
  return Math.max(getEnvelopeMargin(dimensions), dimensions.heightMm * CORNER_BOTTOM_GAP_RATIO);
}

function getEnvelopeFontBase(heightMm) {
  const ratio = Math.min(MAX_FONT_RATIO, Math.max(MIN_FONT_RATIO, heightMm / REFERENCE_HEIGHT_MM));
  return { name: BASE_NAME_PX * ratio, line: BASE_LINE_PX * ratio };
}

// הגודל המקסימלי של כתב השולח על הלשונית: הגדול ביותר שבו 4 השורות שלו נכנסות בעומק
// הלשונית. הלשונית נפרדת מהחזית, ולכן היא מגבילה רק את השולח ולא את הנמען. הגובה ליניארי
// בגודל, ולכן זה חישוב ישיר. null כשהשולח לא על הלשונית (אז רק היחס של המצב קובע)
export function getSenderTypographyLimit(dimensions, flapDepthMm = null, foldGapMm = FOLD_GAP_MM) {
  if (flapDepthMm === null) return null;
  const base = getEnvelopeFontBase(dimensions.heightMm);
  const heightPerUnitMm = estimateTextHeightMm({ namePx: base.name, linePx: base.line }, SENDER_LINES);
  const factor = Math.max(0, getFlapSenderSpaceMm(dimensions, flapDepthMm, foldGapMm) - SENDER_EXTRA_MM) / heightPerUnitMm;
  return { namePx: base.name * factor, linePx: base.line * factor };
}

// הכתבים נשמרים כ-id (fonts.js). ה-font-family והריווח בפועל תלויים בשפת הכתובת, ולכן הם
// נקבעים בציור (EnvelopeSheet, דרך getAddressTextStyle) ולא כאן. letterSpacing היא הרמה שנבחרה
function getRecipientTypography(dimensions, { fontType, englishFontType = '', fontWeight, letterSpacing } = {}, scale) {
  const base = getEnvelopeFontBase(dimensions.heightMm);
  return {
    fontType,
    englishFontType,
    fontWeight: fontWeight === 'bold' ? 'bold' : 'normal',
    letterSpacing: normalizeLetterSpacing(letterSpacing),
    namePx: (base.name * scale) / 100,
    linePx: (base.line * scale) / 100,
  };
}

// המקום היחיד שקובע את כתב השולח: הכתב של הנמען כפול היחס של מצב השולח (senderFontFactor
// ב-SENDER_MODES), ולא יותר מ-limit (הלשונית, getSenderTypographyLimit). אחר כך שורות השולח
// לא קטנות מ-SENDER_MIN_LINE_PX - גם אם אז הוא לא נכנס, ואז יש אזהרה - והשולח לא גדול
// מהנמען. השם והשורות גדלים יחד, כך שהיחס ביניהם נשמר. הגופן והעובי מהנמען. הגדרות נפרדות
// לשולח בעתיד יגיעו דרך override (settings.senderTypography) בלי לשנות שום מקום אחר
export function resolveSenderTypography(recipientTypography, { factor = 1, limit = null, override = null } = {}) {
  const { namePx, linePx } = recipientTypography;
  let scale = factor;
  if (limit) scale = Math.min(scale, limit.namePx / namePx, limit.linePx / linePx);
  scale = Math.min(1, Math.max(scale, SENDER_MIN_LINE_PX / linePx));
  return {
    ...recipientTypography,
    namePx: namePx * scale,
    linePx: linePx * scale,
    ...(override || {}),
  };
}

// הכתב של שני הבלוקים בגודל נתון. גם הפריסה וגם התקרה עוברות כאן, כך שהתקרה בודקת
// בדיוק את מה שיודפס. flapDepthMm רק כשהשולח על הלשונית
export function getTypographyAt(dimensions, textStyle, scale, { senderMode, senderOverride = null, flapDepthMm = null, foldGapMm = FOLD_GAP_MM }) {
  const recipient = getRecipientTypography(dimensions, textStyle, scale);
  return {
    recipient,
    sender: resolveSenderTypography(recipient, {
      factor: SENDER_MODES[senderMode]?.senderFontFactor ?? 1,
      limit: getSenderTypographyLimit(dimensions, flapDepthMm, foldGapMm),
      override: senderOverride,
    }),
  };
}

// הערכת הגובה של בלוק טקסט לפי מספר השורות בכל גודל. שבירת שורות ארוכות לא נספרת -
// גלישה כזאת מתגלה ב-DOM ומקבלת אזהרה (ר' measureEnvelopeOverflow)
export function estimateTextHeightMm(typography, { nameLines, detailLines }, extraMm = 0) {
  return (ENVELOPE_LINE_HEIGHT * (nameLines * typography.namePx + detailLines * typography.linePx)) / MM_TO_PX + extraMm;
}

export function estimateSenderHeightMm(typography) {
  return estimateTextHeightMm(typography, SENDER_LINES, SENDER_EXTRA_MM);
}

// המרווח מתחת לשורת השם נכלל בגובה הנמען
export function estimateRecipientHeightMm(typography, lines = REFERENCE_RECIPIENT_LINES) {
  return estimateTextHeightMm(typography, lines, NAME_LINE_MARGIN_PX / MM_TO_PX);
}

// הגובה שהשולח מקבל על הלשונית: מהשוליים ועד foldGapMm לפני הקיפול
function getFlapSenderSpaceMm(dimensions, flapDepthMm, foldGapMm = FOLD_GAP_MM) {
  return Math.max(0, Number(flapDepthMm) - foldGapMm - getEnvelopeMargin(dimensions));
}

// האם הכול נכנס בגובה החזית בכתב הזה. בפינה השולח, הרווח והנמען חולקים את החזית ונכנסים
// יחד מעל הרווח מהתחתית. בלי שולח ובלשונית יש בחזית רק את הנמען, בין השוליים - השולח
// על הלשונית מוגבל בנפרד, בכתב שלו (getSenderTypographyLimit)
function fitsAtScale(settings, dimensions, senderMode, recipientLines, scale) {
  const { recipient, sender } = getTypographyAt(dimensions, {}, scale, { senderMode, senderOverride: settings.senderTypography });
  const margin = getEnvelopeMargin(dimensions);
  const recipientHeight = estimateRecipientHeightMm(recipient, recipientLines);
  if (senderMode === 'frontCorner') {
    const used = margin + estimateSenderHeightMm(sender) + CORNER_GAP_MM + recipientHeight;
    return used <= dimensions.heightMm - getCornerBottomGap(dimensions);
  }
  return recipientHeight <= dimensions.heightMm - 2 * margin;
}

const ceilToStep = (scale) => Math.ceil(scale / FONT_SCALE_STEP - 1e-9) * FONT_SCALE_STEP;
const floorToStep = (scale) => Math.floor(scale / FONT_SCALE_STEP + 1e-9) * FONT_SCALE_STEP;

// הטווח של גודל הכתב במעטפה הזאת (בצעדים של המונה):
// min - הגודל הקטן ביותר שבו שורות הנמען לפחות RECIPIENT_MIN_LINE_PX.
// max - הגדול ביותר שבו שם הנמען עד RECIPIENT_MAX_NAME_PX וכל התוכן של החזית נכנס בגובה,
//       לפי השורות של הנמענים בהדפסה.
// כשגם ב-min התוכן לא נכנס (מעטפה נמוכה עם הרבה שורות), max = min: לא מקטינים מתחת למינימום,
// והגלישה נמדדת ב-DOM ומקבלת אזהרה. בלי מידות תקינות - עד 100%
export function getEnvelopeFontScaleRange(settings, recipientLines = REFERENCE_RECIPIENT_LINES) {
  const dimensions = resolveEnvelopeDimensions(settings);
  if (!dimensions) return { min: FONT_SCALE_MIN, max: FONT_SCALE_DEFAULT };
  return getFontScaleRangeFor(dimensions, settings, recipientLines);
}

// אותו טווח, למידות שכבר חושבו - כך מוצר עם מידות משלו (הזמנה: המידה המקופלת) מקבל
// בדיוק את אותו חישוב
export function getFontScaleRangeFor(dimensions, settings, recipientLines = REFERENCE_RECIPIENT_LINES) {
  const base = getEnvelopeFontBase(dimensions.heightMm);
  const min = Math.max(FONT_SCALE_MIN, ceilToStep((100 * RECIPIENT_MIN_LINE_PX) / base.line));
  const top = Math.min(ENVELOPE_FONT_SCALE_MAX, floorToStep((100 * RECIPIENT_MAX_NAME_PX) / base.name));
  const senderMode = getSenderMode(settings);
  for (let scale = top; scale > min; scale -= FONT_SCALE_STEP) {
    if (fitsAtScale(settings, dimensions, senderMode, recipientLines, scale)) return { min, max: scale };
  }
  return { min, max: min };
}

// הבחירה של המשתמשת בלי תלות במידות - לשמירה. התקרה לפי המעטפה מוחלת רק בחישוב
// (getEffectiveEnvelopeFontScale), כך שמידות זמניות בזמן הקלדה לא מקטינות את הבחירה
export function normalizeEnvelopeFontScale(scale) {
  const value = Number(scale);
  if (scale === null || scale === '' || !Number.isFinite(value)) return FONT_SCALE_DEFAULT;
  return Math.min(Math.max(value, FONT_SCALE_MIN), ENVELOPE_FONT_SCALE_MAX);
}

// הכתב שבאמת מודפס: הבחירה, בתוך הטווח של המעטפה, מצב השולח ושורות הנמענים
export function getEffectiveEnvelopeFontScale(chosenScale, settings, recipientLines = REFERENCE_RECIPIENT_LINES) {
  return clampToRange(chosenScale, getEnvelopeFontScaleRange(settings, recipientLines));
}

// אותו דבר למידות שכבר חושבו (ר' getFontScaleRangeFor)
export function getEffectiveFontScaleFor(dimensions, chosenScale, settings, recipientLines = REFERENCE_RECIPIENT_LINES) {
  return clampToRange(chosenScale, getFontScaleRangeFor(dimensions, settings, recipientLines));
}

function clampToRange(chosenScale, { min, max }) {
  return Math.min(Math.max(normalizeEnvelopeFontScale(chosenScale), min), max);
}

export function rectanglePoints(x, y, width, height) {
  return [[x, y], [x + width, y], [x + width, y + height], [x, y + height]];
}

export function recipientBlock(dimensions, offsetY) {
  const margin = getEnvelopeMargin(dimensions);
  return {
    role: 'recipient',
    rotationDeg: 0,
    rect: {
      x: margin,
      y: offsetY + margin,
      width: dimensions.widthMm - 2 * margin,
      height: dimensions.heightMm - 2 * margin,
    },
  };
}

// החלק של המשטח שבו נמצא הנמען (בקואורדינטות המשטח) - העוגן של ברקוד המשלוח (ר'
// placeShipmentBarcode ב-ShipmentBarcode.jsx). rotationDeg - כיוון הקריאה של הנמען בחלק הזה.
// foldGapMm - כשהחלק נגמר בקווי קיפול (בהזמנה): כמה לשמור מהם. משטח בלי השדה (גב) - בלי ברקוד
export function recipientPanel(x, y, width, height, { rotationDeg = 0, foldGapMm = 0 } = {}) {
  return { x, y, width, height, rotationDeg, foldGapMm };
}

function layoutRecipientOnly({ dimensions }) {
  const { widthMm, heightMm } = dimensions;
  return {
    passes: [{
      id: 'main',
      pageWidthMm: widthMm,
      pageHeightMm: heightMm,
      recipientPanel: recipientPanel(0, 0, widthMm, heightMm),
      blocks: [recipientBlock(dimensions, 0)],
      guides: [{ points: rectanglePoints(0, 0, widthMm, heightMm), closed: true, dashed: false }],
    }],
    finishedViews: null,
  };
}

// השטח הבטוח לשולח על הלשונית, בקואורדינטות הדף הפתוח (הלשונית בראש הדף, הקיפול ב-y=depth).
// בלשונית משולשת הרוחב במרחק d מהקיפול הוא W*(1-d/D), ולכן הטקסט צמוד לקיפול
function senderRect({ dimensions, flapDepthMm, flapShape, senderTypography, foldGapMm }) {
  const { widthMm } = dimensions;
  const margin = getEnvelopeMargin(dimensions);
  const availableHeight = getFlapSenderSpaceMm(dimensions, flapDepthMm, foldGapMm);
  if (flapShape === 'triangular') {
    const height = Math.min(availableHeight, estimateSenderHeightMm(senderTypography));
    const usableWidth = Math.max(
      0,
      widthMm * (1 - (foldGapMm + height) / flapDepthMm) - 2 * TRIANGLE_SIDE_INSET_MM,
    );
    return { x: (widthMm - usableWidth) / 2, y: flapDepthMm - foldGapMm - height, width: usableWidth, height };
  }
  return { x: margin, y: margin, width: widthMm - 2 * margin, height: availableHeight };
}

// מיקום כל שולח בתוך המיכל, בקואורדינטות של המעטפה הסגורה (כלומר כפי שרואים אותה
// אחרי הקיפול). המיכל כולו מסובב ב-180°, ולכן השולח הראשון, שנמצא כאן בימין, יוצא
// בצד שמאל בפריסה הפתוחה - ובצד ימין על המעטפה הסגורה
export function senderItems(rect, senderCount) {
  if (senderCount < 2) {
    return [{ senderIndex: 0, rect: { x: 0, y: 0, width: rect.width, height: rect.height } }];
  }
  const columnWidth = Math.max(0, (rect.width - SENDER_COLUMN_GAP_MM) / 2);
  return [
    { senderIndex: 0, rect: { x: columnWidth + SENDER_COLUMN_GAP_MM, y: 0, width: columnWidth, height: rect.height } },
    { senderIndex: 1, rect: { x: 0, y: 0, width: columnWidth, height: rect.height } },
  ];
}

export function flapOutlineOpen(widthMm, depth, shape) {
  return shape === 'triangular'
    ? [[0, depth], [widthMm / 2, 0], [widthMm, depth]]
    : [[0, depth], [0, 0], [widthMm, 0], [widthMm, depth]];
}

export function flapOutlineClosed(widthMm, depth, shape) {
  return shape === 'triangular'
    ? [[0, 0], [widthMm / 2, depth], [widthMm, 0]]
    : [[0, 0], [0, depth], [widthMm, depth], [widthMm, 0]];
}

// קיפול לאחור על הקו האופקי y=foldY, כפי שרואים אותו מהגב: המלבן נשאר באותו מרחק מהקיפול,
// עובר לצד השני שלו ומתהפך מימין לשמאל. closedFoldY - איפה הקיפול בתצוגת הגב (במעטפה זה
// הקצה העליון, 0). אותה נוסחה לחלק שמעל הקיפול ולחלק שמתחתיו
export function foldRectClosed(rect, widthMm, foldY, closedFoldY = 0) {
  return {
    x: widthMm - rect.x - rect.width,
    y: closedFoldY + foldY - (rect.y + rect.height),
    width: rect.width,
    height: rect.height,
  };
}

// הלשונית הפתוחה עם השולחים, בקואורדינטות הדף הפתוח: הלשונית בראש (0 עד depth) והקיפול
// ב-y=depth. מחזירה את בלוק השולחים המסובב ואת קווי הלשונית והקיפול, ואת אותו בלוק וקו
// הלשונית אחרי הקיפול (closed, בקואורדינטות הגב). משותף למעטפה פתוחה ולכל מוצר עם לשונית
export function buildFlapPanel({ dimensions, flapDepthMm, flapShape, senderCount, senderTypography, foldGapMm = FOLD_GAP_MM }) {
  const { widthMm } = dimensions;
  const depth = Number(flapDepthMm);
  const rect = senderRect({ dimensions, flapDepthMm: depth, flapShape, senderTypography, foldGapMm });
  const items = senderItems(rect, senderCount);
  return {
    depth,
    block: { role: 'senders', rotationDeg: 180, rect, items },
    guides: [
      { points: flapOutlineOpen(widthMm, depth, flapShape), closed: false, dashed: false },
      { points: [[0, depth], [widthMm, depth]], closed: false, dashed: true },
    ],
    closed: {
      block: { role: 'senders', rotationDeg: 0, rect: foldRectClosed(rect, widthMm, depth), items },
      guides: [{ points: flapOutlineClosed(widthMm, depth, flapShape), closed: false, dashed: false }],
    },
  };
}

function layoutOpenFlap({ dimensions, flapDepthMm, flapShape, senderCount, senderTypography }) {
  const { widthMm, heightMm } = dimensions;
  const flap = buildFlapPanel({ dimensions, flapDepthMm, flapShape, senderCount, senderTypography });
  const { depth } = flap;
  const recipient = recipientBlock(dimensions, depth);
  const envelopeOutline = rectanglePoints(0, 0, widthMm, heightMm);

  return {
    passes: [{
      id: 'main',
      pageWidthMm: widthMm,
      pageHeightMm: heightMm + depth,
      // החזית בלבד, מתחת ללשונית
      recipientPanel: recipientPanel(0, depth, widthMm, heightMm),
      blocks: [flap.block, recipient],
      guides: [
        { points: rectanglePoints(0, depth, widthMm, heightMm), closed: true, dashed: false },
        ...flap.guides,
      ],
    }],
    finishedViews: {
      front: {
        pageWidthMm: widthMm,
        pageHeightMm: heightMm,
        recipientPanel: recipientPanel(0, 0, widthMm, heightMm),
        blocks: [recipientBlock(dimensions, 0)],
        guides: [{ points: envelopeOutline, closed: true, dashed: false }],
      },
      back: {
        pageWidthMm: widthMm,
        pageHeightMm: heightMm,
        blocks: [flap.closed.block],
        guides: [{ points: envelopeOutline, closed: true, dashed: false }, ...flap.closed.guides],
      },
    },
  };
}

// auto: נמען באנגלית מקבל את השולח משמאל, וכל נמען אחר מימין. בחירה ידנית חלה על כולם
export function resolveCornerSide(cornerSide, recipientLanguage) {
  if (cornerSide === 'right' || cornerSide === 'left') return cornerSide;
  return recipientLanguage === 'en' ? 'left' : 'right';
}

// השולח בפינה העליונה של החזית, בלי סיבוב, והפינה הנגדית נשארת ריקה לבול. הנמען נשאר
// במרכז כמו בלי שולח, ויורד רק כשהוא היה מגיע לשולח - בדיוק עד CORNER_GAP_MM מתחתיו.
// אז הוא צמוד לראש המלבן (verticalAlign: 'top'), כך ששורות מעבר להערכה ממשיכות למטה.
// ההחלטה לפי השורות של הנמען הזה, כך שנמען קצר נשאר במרכז גם כשלאחרים יש יותר שורות.
// התקרה (getEnvelopeFontScaleRange) כבר הבטיחה שהשולח והנמען נכנסים יחד בגובה, חוץ ממקרה
// שבו גם בגודל המינימלי הם לא נכנסים - אז התיבה של הנמען נגמרת בשוליים והגלישה מקבלת אזהרה
function layoutFrontCorner({ dimensions, recipientTypography, senderTypography, recipientLines, side }) {
  const { widthMm, heightMm } = dimensions;
  const margin = getEnvelopeMargin(dimensions);
  const innerWidth = widthMm - 2 * margin;
  const senderWidth = Math.max(0, Math.min(
    Math.max(innerWidth * CORNER_WIDTH_RATIO, CORNER_MIN_SENDER_WIDTH_MM),
    innerWidth - CORNER_STAMP_MIN_MM,
  ));
  const senderHeight = estimateSenderHeightMm(senderTypography);
  const senders = {
    role: 'senders',
    rotationDeg: 0,
    rect: { x: side === 'left' ? margin : widthMm - margin - senderWidth, y: margin, width: senderWidth, height: senderHeight },
    items: [{ senderIndex: 0, textAlign: side, rect: { x: 0, y: 0, width: senderWidth, height: senderHeight } }],
  };

  const minTop = margin + senderHeight + CORNER_GAP_MM;
  const centeredTop = (heightMm - estimateRecipientHeightMm(recipientTypography, recipientLines)) / 2;
  const recipient = centeredTop >= minTop
    ? recipientBlock(dimensions, 0)
    : {
      role: 'recipient',
      rotationDeg: 0,
      verticalAlign: 'top',
      rect: { x: margin, y: minTop, width: innerWidth, height: Math.max(0, heightMm - margin - minTop) },
    };

  return {
    passes: [{
      id: 'main',
      pageWidthMm: widthMm,
      pageHeightMm: heightMm,
      recipientPanel: recipientPanel(0, 0, widthMm, heightMm),
      blocks: [senders, recipient],
      guides: [{ points: rectanglePoints(0, 0, widthMm, heightMm), closed: true, dashed: false }],
    }],
    finishedViews: null,
  };
}

// מצבי השולח. מצב חדש הוא רשומה חדשה כאן עם פונקציית פריסה משלה. maxSenders הוא מספר
// השולחים שהמצב מדפיס - שולחים נוספים נשמרים, אבל לא נפרסים ולא נבדקים.
// senderFontFactor - גודל השולח ביחס לנמען. על הלשונית השולח לבד בצד, ולכן קרוב לנמען;
// בפינה הוא חולק את החזית עם הנמען, שצריך לבלוט יותר (ר' resolveSenderTypography)
export const SENDER_MODES = {
  none: { usesFlap: false, maxSenders: 0, senderFontFactor: null, buildLayout: layoutRecipientOnly },
  openFlap: { usesFlap: true, maxSenders: MAX_SENDERS, senderFontFactor: 0.9, buildLayout: layoutOpenFlap },
  frontCorner: { usesFlap: false, maxSenders: 1, senderFontFactor: 0.8, buildLayout: layoutFrontCorner },
};

// כמה שולחים מודפסים: לפי המצב, ועל הלשונית גם לפי הצורה שלה (FLAP_SHAPES)
export function getMaxSenders(settings) {
  const mode = SENDER_MODES[getSenderMode(settings)];
  if (!mode) return 0;
  return mode.usesFlap ? Math.min(mode.maxSenders, FLAP_SHAPES[settings.flapShape]?.maxSenders ?? mode.maxSenders) : mode.maxSenders;
}

export function isEnvelopeSettingsReady(settings) {
  return isReadyFor(resolveEnvelopeDimensions(settings), settings);
}

// אותה בדיקה למידות שכבר חושבו (null = לא תקינות) - משותף לכל מוצר שנפרס כאן
export function isReadyFor(dimensions, settings) {
  const mode = SENDER_MODES[getSenderMode(settings)];
  if (!dimensions || !mode) return false;
  if (mode.maxSenders === 0) return true;
  const senders = settings.senders ?? [];
  const flapReady = !mode.usesFlap || (
    isValidFlapDepth(settings.flapDepthMm, dimensions.heightMm) && isFlapShape(settings.flapShape)
  );
  return flapReady
    && senders.length >= 1
    && senders.length <= MAX_SENDERS
    && senders.slice(0, getMaxSenders(settings)).every(isSenderComplete);
}

// מחזירה null כשאי אפשר לפרוס (מידות לא תקינות). שולח שעוד לא מולא לא מונע פריסה -
// כך התצוגה מתעדכנת בזמן ההקלדה, והכפתורים נחסמים לפי isEnvelopeSettingsReady.
// recipientLanguage (he/en, מ-detectPrintLanguage) קובע את צד השולח בפינה כשהצד אוטומטי.
// runRecipientLines: השורות של כל הנמענים בהדפסה (המקסימום) - קובעות את הכתב, אחד לכולם.
// recipientLines: השורות של הנמען של המעטפה הזאת - קובעות את המיקום שלו בפינה
export function buildEnvelopeLayout(settings, textStyle, options = {}) {
  return buildLayoutFor(resolveEnvelopeDimensions(settings), settings, textStyle, options);
}

// אותה פריסה למידות שכבר חושבו (null = לא תקינות). מוצר עם מידות משלו (הזמנה: המידה
// המקופלת) מקבל כאן בדיוק את הפריסה של מעטפה בגודל הזה, ומוסיף עליה את מה שלו
export function buildLayoutFor(dimensions, settings, textStyle, { recipientLanguage, recipientLines, runRecipientLines } = {}) {
  const senderMode = getSenderMode(settings);
  const mode = SENDER_MODES[senderMode];
  if (!dimensions || !mode) return null;
  if (mode.usesFlap && !isValidFlapDepth(settings.flapDepthMm, dimensions.heightMm)) return null;

  const rowLines = recipientLines ?? runRecipientLines ?? REFERENCE_RECIPIENT_LINES;
  const scale = getEffectiveFontScaleFor(dimensions, textStyle?.fontScale, settings, runRecipientLines ?? rowLines);
  const senders = settings.senders ?? [];
  const maxSenders = getMaxSenders(settings);
  const { recipient: recipientTypography, sender: senderTypography } = getTypographyAt(
    dimensions,
    textStyle,
    scale,
    { senderMode, senderOverride: settings.senderTypography, flapDepthMm: mode.usesFlap ? settings.flapDepthMm : null },
  );
  const layout = mode.buildLayout({
    dimensions,
    flapDepthMm: settings.flapDepthMm,
    flapShape: settings.flapShape,
    senderCount: Math.min(senders.length, maxSenders),
    recipientTypography,
    senderTypography,
    recipientLines: rowLines,
    side: resolveCornerSide(settings.cornerSide, recipientLanguage),
  });
  return {
    ...layout,
    senderMode,
    // כשלא מדפיסים שולח בכלל אין מה להעיר. ההערה היא רק על שולח שהמצב (או צורת הלשונית) משאיר בחוץ
    omittedSenderCount: maxSenders === 0 ? 0 : senders.slice(maxSenders).filter(hasSenderDetails).length,
    typography: { recipient: recipientTypography, sender: senderTypography },
  };
}

// ---------- היסטים ----------
// היסט נשמר תמיד בכיוון הקריאה של הטקסט במוצר הגמור (x חיובי = ימינה, y חיובי = למטה, כפי
// שקוראים אותו). בלוק מסובב ב-180° (שולח על הלשונית) נקרא הפוך על הדף הפתוח, ולכן שני
// הצירים מתהפכים. אלה שתי הפונקציות היחידות שמתרגמות בין הכיוונים - גם גרירה בתצוגה בעתיד
// תתרגם דרכן, כדי שתשמור לאותם ערכים
const ZERO_OFFSET = { x: 0, y: 0 };

function isRotatedHalfTurn(block) {
  return ((block?.rotationDeg ?? 0) % 360 + 360) % 360 === 180;
}

export function normalizeOffset(offset) {
  const axis = (value) => {
    const number = Number(value);
    return value === '' || value === null || value === undefined || !Number.isFinite(number) ? 0 : number;
  };
  return { x: axis(offset?.x), y: axis(offset?.y) };
}

// מכיוון הקריאה לכיוון הדף הפתוח
export function toSheetOffset(block, readingOffset) {
  const { x, y } = normalizeOffset(readingOffset);
  return isRotatedHalfTurn(block) ? { x: -x || 0, y: -y || 0 } : { x, y };
}

// מכיוון הדף הפתוח לכיוון הקריאה (ההפוכה של toSheetOffset - סיבוב ב-180° הפוך לעצמו)
export function toReadingOffset(block, sheetOffset) {
  return toSheetOffset(block, sheetOffset);
}

// הזזה של קטע [start, start+size] בציר אחד בתוך [areaStart, areaEnd], כך שהמרכז זז בדיוק d.
// כשההזזה הייתה מוציאה את הקטע מהאזור, הקצה שבצד ההזזה נעצר בגבול, והקצה השני מתקרב ב-2|d|
// - כך המרכז עדיין זז d, והטקסט (שממורכז בקטע) זז איתו. d מוגבל כך שהקטע נשאר לפחות minSize
// (הגודל המשוער של הטקסט, או פחות אם כבר עכשיו הקטע קטן ממנו). מחזיר את הקטע ואת d בפועל
function offsetSpan(start, size, d, areaStart, areaEnd, minSize) {
  if (d === 0) return { start, size, applied: 0 };
  const center = start + size / 2;
  const need = Math.min(minSize, size) / 2;
  const low = areaStart + need - center;
  const high = areaEnd - need - center;
  const applied = low > high ? 0 : Math.min(Math.max(d, Math.min(low, 0)), Math.max(high, 0));
  if (applied === 0) return { start, size, applied: 0 };
  const newCenter = center + applied;
  const halfSize = Math.min(size / 2, newCenter - areaStart, areaEnd - newCenter);
  return { start: newCenter - halfSize, size: 2 * halfSize, applied };
}

// הזזת מלבן בתוך אזור מותר (area), לפי היסט בכיוון הדף הפתוח. minSize: { width, height }
export function applyOffset(rect, sheetOffset, area, minSize = {}) {
  const { x, y } = normalizeOffset(sheetOffset);
  const horizontal = offsetSpan(rect.x, rect.width, x, area.x, area.x + area.width, minSize.width ?? 0);
  const vertical = offsetSpan(rect.y, rect.height, y, area.y, area.y + area.height, minSize.height ?? 0);
  return {
    rect: { x: horizontal.start, y: vertical.start, width: horizontal.size, height: vertical.size },
    applied: { x: horizontal.applied, y: vertical.applied },
  };
}

// הזזת בלוק לפי היסט בכיוון הקריאה. מחזיר בלוק חדש (או את אותו בלוק כשאין היסט) ואת
// ההיסט בפועל בכיוון הקריאה. בבלוק שולחים הפריטים נבנים מחדש לפי המלבן החדש
export function offsetBlock(block, readingOffset, area, minSize = {}) {
  const sheet = toSheetOffset(block, readingOffset);
  if (sheet.x === 0 && sheet.y === 0) return { block, applied: { ...ZERO_OFFSET } };
  const { rect, applied } = applyOffset(block.rect, sheet, area, minSize);
  const next = { ...block, rect };
  if (block.role === 'senders') {
    next.items = block.items.length > 1
      ? senderItems(rect, block.items.length)
      : block.items.map((item) => ({ ...item, rect: { x: 0, y: 0, width: rect.width, height: rect.height } }));
  }
  return { block: next, applied: toReadingOffset(block, applied) };
}
