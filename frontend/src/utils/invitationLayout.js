// הפריסה של הדפסה על ההזמנה הפתוחה - פונקציות טהורות, באותו מבנה פלט של envelopeLayout
// (passes, finishedViews, typography), כך ש-EnvelopeSheet, EnvelopePreview ו-FoldedPrintPage
// מציירים אותה בלי שינוי.
//
// הבסיס הוא מעטפה בגודל המקופל (buildLayoutFor): הלשונית, החזית (הנמען) והשולח - על הלשונית
// או בפינת החזית - בדיוק כמו במעטפה. מעליה ההזמנה מוסיפה:
//   - את הלשונית גם כשהשולח לא עליה (בפינה או בלי שולח): הדף הפיזי תמיד כולל אותה
//   - את החלק שמתקפל פנימה, מתחת לחזית, וקו קיפול ביניהם
//   - היסטים לנמען ולשולח (בכיוון הקריאה, ר' offsetBlock)
//   - שמות החלקים בתצוגה (panelCaptions)
// הדף הפתוח, מלמעלה למטה: לשונית (0..tab), חזית (tab..tab+H), חלק פנימי (tab+H..tab+H+inner)
import {
  FOLD_GAP_MM,
  REFERENCE_RECIPIENT_LINES,
  SENDER_MODES,
  TRIANGLE_SIDE_INSET_MM,
  buildFlapPanel,
  buildLayoutFor,
  estimateRecipientHeightMm,
  estimateSenderHeightMm,
  foldRectClosed,
  getEnvelopeMargin,
  getFontScaleRangeFor,
  isReadyFor,
  normalizeEnvelopeFontScale,
  normalizeOffset,
  offsetBlock,
  recipientPanel,
  rectanglePoints,
} from './envelopeLayout';
import { FONT_SCALE_DEFAULT, FONT_SCALE_MIN } from './labelSheetLayout';
import {
  INVITATION_PANEL_CAPTIONS,
  getOpenSheetSize,
  resolveInvitationDimensions,
} from './invitationFormats';

const CAPTION_FOLD_OFFSET_MM = 2.6; // שם החלק, בתוך מרווח הקיפול שמתחת לקו
const CAPTION_ABOVE_FOLD_MM = 0.8; // שם הלשונית, בתוך מרווח הקיפול שמעל הקו

export function getInvitationFontScaleRange(settings, recipientLines = REFERENCE_RECIPIENT_LINES) {
  const dimensions = resolveInvitationDimensions(settings);
  if (!dimensions) return { min: FONT_SCALE_MIN, max: FONT_SCALE_DEFAULT };
  return getFontScaleRangeFor(dimensions, settings, recipientLines);
}

// הכתב שבאמת מודפס, כמו getEffectiveEnvelopeFontScale - לפי המידה המקופלת
export function getEffectiveInvitationFontScale(chosenScale, settings, recipientLines = REFERENCE_RECIPIENT_LINES) {
  const { min, max } = getInvitationFontScaleRange(settings, recipientLines);
  return Math.min(Math.max(normalizeEnvelopeFontScale(chosenScale), min), max);
}

// מוכנה להדפסה: המידות, הלשונית והחלק הפנימי תקינים (בכל מצב - הדף הפיזי כולל אותם), ושאר
// התנאים כמו במעטפה (שולחים מלאים וכו')
export function isInvitationSettingsReady(settings) {
  return Boolean(getOpenSheetSize(settings)) && isReadyFor(resolveInvitationDimensions(settings), settings);
}

const shiftBlock = (block, dy) => (dy === 0 ? block : { ...block, rect: { ...block.rect, y: block.rect.y + dy } });

// השטח שבו הטקסט יכול לזוז על החזית: בין מרווחי הקיפול למעלה ולמטה, ובין השוליים בצדדים
function frontArea(dimensions, tab, margin) {
  return { x: margin, y: tab + FOLD_GAP_MM, width: dimensions.widthMm - 2 * margin, height: dimensions.heightMm - 2 * FOLD_GAP_MM };
}

// השולח על הלשונית: למעלה ולמטה בין השוליים של קצה הדף לבין מרווח הקיפול. בלשונית משולשת
// הרוחב תלוי בגובה - אחרי ההזזה האנכית הרוחב המותר נמדד בקצה העליון של התיבה (הצר יותר),
// כמו ב-senderRect, ורק בתוכו זזים לצדדים
function offsetFlapSender(block, offset, { dimensions, tab, margin, flapShape, minHeight }) {
  const { widthMm } = dimensions;
  const vertical = { x: margin, y: margin, width: widthMm - 2 * margin, height: tab - FOLD_GAP_MM - margin };
  if (flapShape !== 'triangular') return offsetBlock(block, offset, vertical, { height: minHeight });

  const afterVertical = offsetBlock(block, { x: 0, y: offset.y }, { ...vertical, x: 0, width: widthMm }, { height: minHeight });
  const top = afterVertical.block.rect.y;
  const usable = Math.max(0, (widthMm * top) / tab - 2 * TRIANGLE_SIDE_INSET_MM);
  const horizontal = { ...vertical, x: (widthMm - usable) / 2, width: usable };
  let narrowed = afterVertical.block;
  if (narrowed.rect.width > usable) {
    // התיבה עלתה לחלק צר יותר של המשולש: מצטמצמת סביב אותו מרכז. בלשונית משולשת יש שולח
    // אחד בלבד (FLAP_SHAPES), ולכן פריט אחד שתופס את כל התיבה
    const center = narrowed.rect.x + narrowed.rect.width / 2;
    const half = Math.max(0, Math.min(usable / 2, center - horizontal.x, horizontal.x + usable - center));
    const rect = { ...narrowed.rect, x: center - half, width: 2 * half };
    narrowed = { ...narrowed, rect, items: narrowed.items.map((item) => ({ ...item, rect: { ...item.rect, width: rect.width } })) };
  }
  const afterHorizontal = offsetBlock(narrowed, { x: offset.x, y: 0 }, horizontal);
  return { block: afterHorizontal.block, applied: { x: afterHorizontal.applied.x, y: afterVertical.applied.y } };
}

// מחזירה null כשאי אפשר לפרוס (מידות, לשונית או חלק פנימי לא תקינים). אותן אפשרויות כמו
// buildEnvelopeLayout (שפת הנמען, שורות הנמען ושורות כל ההדפסה)
export function buildInvitationLayout(settings, textStyle, options = {}) {
  const dimensions = resolveInvitationDimensions(settings);
  const sheet = getOpenSheetSize(settings);
  if (!dimensions || !sheet) return null;
  const base = buildLayoutFor(dimensions, settings, textStyle, options);
  if (!base) return null;

  const { widthMm: W, heightMm: H } = dimensions;
  const tab = Number(settings.flapDepthMm);
  const inner = sheet.heightMm - tab - H;
  const margin = getEnvelopeMargin(dimensions);
  const usesFlap = SENDER_MODES[base.senderMode].usesFlap;
  // במעטפה בלי לשונית פתוחה הדף מתחיל בחזית. כאן הלשונית תמיד מעליה
  const shiftY = usesFlap ? 0 : tab;
  const runLines = options.runRecipientLines ?? options.recipientLines ?? REFERENCE_RECIPIENT_LINES;
  const applied = { recipient: { x: 0, y: 0 }, sender: { x: 0, y: 0 } };

  const blocks = base.passes[0].blocks.map((original) => {
    const block = shiftBlock(original, shiftY);
    if (block.role === 'recipient') {
      const result = offsetBlock(block, normalizeOffset(settings.recipientOffset), frontArea(dimensions, tab, margin), {
        height: estimateRecipientHeightMm(base.typography.recipient, runLines),
      });
      applied.recipient = result.applied;
      return result.block;
    }
    const minHeight = estimateSenderHeightMm(base.typography.sender);
    const offset = normalizeOffset(settings.senderOffset);
    const result = usesFlap
      ? offsetFlapSender(block, offset, { dimensions, tab, margin, flapShape: settings.flapShape, minHeight })
      : offsetBlock(block, offset, frontArea(dimensions, tab, margin), { height: minHeight });
    applied.sender = result.applied;
    return result.block;
  });

  // קווי הלשונית והקיפול שלה - אותם קווים כמו במעטפה פתוחה (בלי שולחים: רק הקווים נלקחים)
  const flapPanel = buildFlapPanel({
    dimensions, flapDepthMm: tab, flapShape: settings.flapShape, senderCount: 0, senderTypography: base.typography.sender,
  });
  const bottom = tab + H + inner;
  // העוגן של ברקוד המשלוח: רק החזית, בין קו הקיפול של הלשונית (tab) לקו הקיפול התחתון
  // (tab + H), בכיוון הקריאה של הנמען, ובמרחק מרווח הקיפול משני הקווים
  const recipientRotation = blocks.find((block) => block.role === 'recipient')?.rotationDeg ?? 0;
  const frontPanel = (y) => recipientPanel(0, y, W, H, { rotationDeg: recipientRotation, foldGapMm: FOLD_GAP_MM });
  const pass = {
    id: 'main',
    pageWidthMm: W,
    pageHeightMm: sheet.heightMm,
    recipientPanel: frontPanel(tab),
    blocks,
    guides: [
      { points: [[0, tab], [0, bottom], [W, bottom], [W, tab]], closed: false, dashed: false },
      ...flapPanel.guides,
      { points: [[0, tab + H], [W, tab + H]], closed: false, dashed: true },
    ],
    panelCaptions: [
      { text: INVITATION_PANEL_CAPTIONS.tab, x: W / 2, y: tab - CAPTION_ABOVE_FOLD_MM },
      { text: INVITATION_PANEL_CAPTIONS.front, x: W / 2, y: tab + CAPTION_FOLD_OFFSET_MM },
      { text: INVITATION_PANEL_CAPTIONS.inner, x: W / 2, y: tab + H + CAPTION_FOLD_OFFSET_MM },
    ],
  };

  // ההזמנה המקופלת: בחזית - מה שעל החלק האמצעי; בגב - הלשונית הסגורה מעל החלק הפנימי.
  // שולח על הלשונית מתקפל כמו במעטפה (foldRectClosed על קו הקיפול שלה)
  const outline = { points: rectanglePoints(0, 0, W, H), closed: true, dashed: false };
  const senderOnFlap = usesFlap ? blocks.find((block) => block.role === 'senders') : null;
  const backGuides = [outline, ...flapPanel.closed.guides];
  if (inner < H) {
    // הקצה של החלק הפנימי, כשהוא קצר מהחזית (foldRectClosed על הקיפול התחתון: y = H - inner)
    backGuides.push({ points: [[0, H - inner], [W, H - inner]], closed: false, dashed: false });
  }
  const finishedViews = {
    front: {
      pageWidthMm: W,
      pageHeightMm: H,
      recipientPanel: frontPanel(0),
      blocks: blocks.filter((block) => block !== senderOnFlap).map((block) => shiftBlock(block, -tab)),
      guides: [outline],
    },
    back: {
      pageWidthMm: W,
      pageHeightMm: H,
      blocks: senderOnFlap
        ? [{ ...senderOnFlap, rotationDeg: 0, rect: foldRectClosed(senderOnFlap.rect, W, tab) }]
        : [],
      guides: backGuides,
    },
  };

  return {
    ...base,
    passes: [pass],
    finishedViews,
    sheet,
    // ההיסטים שבאמת הוחלו, בכיוון הקריאה - קטנים מהבחירה כשהיא נעצרה בגבול
    appliedOffsets: applied,
    // שולח בפינה ונמען שהוזזו זה לכיוון זה יכולים לחפוף. זו אזהרה בלבד (ר' EnvelopeNotices)
    textOverlap: hasCornerOverlap(blocks, base, runLines),
  };
}

// הטקסט המשוער בתוך תיבה: ממורכז לגובה (או צמוד לראשה), ולרוחב כל התיבה - הרוחב של שורות
// הטקסט לא ידוע בלי DOM, ולכן ההערכה מחמירה לרוחב
function estimatedTextRect(block, textHeight) {
  const { rect } = block;
  const height = Math.min(textHeight, rect.height);
  const y = block.verticalAlign === 'top' ? rect.y : rect.y + (rect.height - height) / 2;
  return { x: rect.x, y, width: rect.width, height };
}

const rectsOverlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

// רק בפינה השולח והנמען חולקים את החזית. בלשונית הם על חלקים שונים של הדף
function hasCornerOverlap(blocks, base, runLines) {
  if (base.senderMode !== 'frontCorner') return false;
  const sender = blocks.find((block) => block.role === 'senders');
  const recipient = blocks.find((block) => block.role === 'recipient');
  if (!sender || !recipient) return false;
  return rectsOverlap(
    estimatedTextRect(sender, estimateSenderHeightMm(base.typography.sender)),
    estimatedTextRect(recipient, estimateRecipientHeightMm(base.typography.recipient, runLines)),
  );
}
