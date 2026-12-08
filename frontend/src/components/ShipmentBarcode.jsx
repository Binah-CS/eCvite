// src/components/ShipmentBarcode.jsx
// תווית ברקוד המשלוח: מסגרת שחורה בגודל קבוע, ובה מלמעלה למטה - פס "קליק פוסט", "נא אשרו",
// טלפון, הפסים, המספר הקריא (בקבוצות של 4) וקוד הכתובת. רכיב אחד לכל מוצר (הזמנות, מעטפות,
// ובהמשך עוד), שמופעל בדגל showBarcodes של המוצר. כל המידות והטקסטים ב-barcodeSpec.js.
//
// לכל שורה גובה קבוע (גובה שורה של הכתב שלה), כך שהתווית תמיד בגודל של barcodeSpec - גם
// בלי קוד כתובת. הפס העליון ב-print-color-adjust: exact, כי בלי זה דפדפנים לא מדפיסים רקע.
//
// הפסים מצוירים כאן ב-React מתוך הקידוד של JsBarcode (מצב אובייקט - בלי לגעת ב-DOM), כ-SVG
// שרוחבו בדיוק מספר הפסים הצרים כפול BAR_MODULE_MM. בלי החלקה (crispEdges); הגובה נמתח רק
// לאורך הפסים (preserveAspectRatio="none"), כך שרוחב הפסים לא משתנה לעולם.
//
// הכול ב-style רגיל ולא ב-sx: מטמון ה-RTL של MUI הופך left/right ו-translate ב-sx (ר' EnvelopeSheet)
import JsBarcode from 'jsbarcode';
import PhoneIcon from '@mui/icons-material/Phone';
import { BARCODE_SPEC, MM_PER_PT, sanitizeShipmentPlacement } from '../utils/barcodeSpec';

// המספר הקריא: בלי רווחים, בקבוצות של 4 משמאל לימין ('422584341537' -> '4225 8434 1537',
// '1234567' -> '1234 567'). מתאים לכל אורך
export function formatShipmentCode(value) {
  const raw = String(value ?? '').replace(/\s+/g, '');
  return raw.match(/.{1,4}/g)?.join(' ') ?? '';
}

// הפסים כמחרוזת של 0/1 - כל תו הוא פס צר אחד (1 = שחור). null כשהערך לא ניתן לקידוד
export function encodeBarcodeModules(value, format = BARCODE_SPEC.format) {
  try {
    const target = {};
    JsBarcode(target, String(value ?? ''), { format });
    const data = (target.encodings ?? []).map((encoding) => encoding.data ?? '').join('');
    return /^[01]+$/.test(data) ? data : null;
  } catch {
    return null;
  }
}

// רצפים של פסים שחורים: [{ x, width }] ביחידות של פס צר
export function barRuns(modules) {
  const runs = [];
  let start = -1;
  for (let i = 0; i <= modules.length; i += 1) {
    const black = modules[i] === '1';
    if (black && start < 0) start = i;
    if (!black && start >= 0) {
      runs.push({ x: start, width: i - start });
      start = -1;
    }
  }
  return runs;
}

const lineMm = (pt, spec) => pt * MM_PER_PT * spec.lineHeight;

// מ"מ ל-CSS, בלי זנב של חישוב עשרוני (101 × 0.17 = 17.17 ולא 17.169999...)
const mm = (value) => `${Math.round(value * 10000) / 10000}mm`;

// הגודל של התווית כשהיא שוכבת (לפני סיבוב): הגודל הקבוע מ-barcodeSpec. אם הפסים עם השוליים
// הלבנים רחבים מהתווית (ערך ארוך במיוחד) - הרוחב שלהם, כדי שבדיקת "נכנס בחלק" לא תטעה
export function getShipmentUnitMinSize(modulesCount, spec = BARCODE_SPEC) {
  const barsWidthMm = (modulesCount + 2 * spec.quietModules) * spec.moduleMm + 2 * spec.borderMm;
  return {
    widthMm: Math.max(spec.labelWidthMm, barsWidthMm),
    heightMm: spec.labelHeightMm,
  };
}

const normalizeDeg = (deg) => (((Number(deg) || 0) % 360) + 360) % 360;

// המיקום של היחידה בתוך החלק שבו נמצא הנמען (panel: { x, y, width, height, rotationDeg,
// foldGapMm } בקואורדינטות הדף), בפינה שנבחרה (corner: top-right / top-left / bottom-right /
// bottom-left) לפי כיוון הקריאה של הנמען. כשהחלק מסובב ב-180°, היחידה מסתובבת איתו, והפינה
// הפיזית היא הנגדית. המרחקים (edgeSideMm, edgeTopMm / edgeBottomMm) נמדדים מהפינה שנבחרה.
// offset - הזזה נוספת במ"מ בכיוון הקריאה (x חיובי = ימינה, y חיובי = למטה). היום תמיד 0.
//
// העוגן הוא הפינה של השטח שהיחידה תופסת, הצמודה לפינה שנבחרה. ממנו transform עם
// transform-origin: 0 0, באחוזים מגודל היחידה עצמה - בלי למדוד אותה:
//   horizontal: translate(0|-100%, 0|-100%)                      - שוכבת, מקבילה לנמען
//   vertical:   rotate(-90deg) translate(0|-100%, 0|-100%)       - עומדת לאורך הקצה הצדדי
//               שצמוד לפינה, ונקראת מלמטה למעלה (שורת השולח בצד שמאל של הפסים)
// unitSize (לא חובה) - לחישוב השטח שהיחידה תופסת (footprint) ואם היא נכנסת בחלק.
// מחזירה null לחלק בלי מידות או בסיבוב שאינו 0/180
export function placeShipmentBarcode(panel, spec = BARCODE_SPEC, unitSize = null, placementChoice = {}) {
  if (!panel) return null;
  const rotation = normalizeDeg(panel.rotationDeg);
  if (rotation !== 0 && rotation !== 180) return null;
  const { corner, offset } = sanitizeShipmentPlacement(placementChoice);
  const vertical = spec.orientation === 'vertical';
  const top = corner.startsWith('top');
  const right = corner.endsWith('right');
  const { width: w, height: h } = panel;

  // העוגן בכיוון הקריאה, ביחס לפינה השמאלית העליונה של החלק (כפי שקוראים אותו)
  const reading = {
    x: (right ? w - spec.edgeSideMm : spec.edgeSideMm) + offset.x,
    y: (top ? spec.edgeTopMm : h - spec.edgeBottomMm) + offset.y,
  };
  // ובקואורדינטות הדף: בחלק הפוך הכיוונים משתקפים
  const anchor = rotation === 0
    ? { x: panel.x + reading.x, y: panel.y + reading.y }
    : { x: panel.x + w - reading.x, y: panel.y + h - reading.y };

  const pct = (flag) => (flag ? '-100%' : '0');
  const transforms = [];
  if (rotation === 180) transforms.push('rotate(180deg)');
  // אחרי rotate(-90deg): ההזזה לאורך היחידה קובעת את הגובה בדף, וההזזה לרוחבה את הצד
  transforms.push(vertical
    ? `rotate(-90deg) translate(${pct(top)}, ${pct(right)})`
    : `translate(${pct(right)}, ${pct(!top)})`);

  const placement = {
    corner,
    style: {
      position: 'absolute',
      left: mm(anchor.x),
      top: mm(anchor.y),
      transformOrigin: '0 0',
      transform: transforms.join(' '),
    },
    footprint: null,
    fits: true,
  };
  if (!unitSize) return placement;

  // השטח בכיוון הקריאה (מסובב ב-90° - הרוחב והגובה מתחלפים), ואז בקואורדינטות הדף
  const width = vertical ? unitSize.heightMm : unitSize.widthMm;
  const height = vertical ? unitSize.widthMm : unitSize.heightMm;
  const readingRect = { x: right ? reading.x - width : reading.x, y: top ? reading.y : reading.y - height };
  placement.footprint = rotation === 0
    ? { x: panel.x + readingRect.x, y: panel.y + readingRect.y, width, height }
    : { x: panel.x + w - readingRect.x - width, y: panel.y + h - readingRect.y - height, width, height };
  // בחלק שנגמר בקווי קיפול (הזמנה) - לא קרוב לקו יותר ממרווח הקיפול, למעלה ולמטה
  const fold = panel.foldGapMm ?? 0;
  const EPS = 1e-9;
  placement.fits = readingRect.x >= -EPS && readingRect.x + width <= w + EPS
    && readingRect.y >= fold - EPS && readingRect.y + height <= h - fold + EPS;
  return placement;
}

// השטח שבו היחידה מותרת: החלק של הנמען, בלי מרווחי הקיפול למעלה ולמטה (בקואורדינטות המשטח).
// מצויר בדף כמלבן שקוף כדי למדוד מול הגודל האמיתי של היחידה (טקסט רחב מהפסים, סיבוב)
export function shipmentSafeArea(panel) {
  const fold = panel.foldGapMm ?? 0;
  return { x: panel.x, y: panel.y + fold, width: panel.width, height: Math.max(0, panel.height - 2 * fold) };
}

// ---- בדיקה ב-DOM: חפיפה עם טקסט הנמען או השולח, ויציאה מהחלק ----

const TOLERANCE_PX = 0.5;
const isEmptyRect = (rect) => !rect || rect.width <= 0 || rect.height <= 0;
const overlapsRect = (a, b) => !isEmptyRect(a) && !isEmptyRect(b)
  && a.left < b.right - TOLERANCE_PX && b.left < a.right - TOLERANCE_PX
  && a.top < b.bottom - TOLERANCE_PX && b.top < a.bottom - TOLERANCE_PX;
const insideRect = (inner, outer) => isEmptyRect(inner) || isEmptyRect(outer) || (
  inner.left >= outer.left - TOLERANCE_PX && inner.right <= outer.right + TOLERANCE_PX
  && inner.top >= outer.top - TOLERANCE_PX && inner.bottom <= outer.bottom + TOLERANCE_PX
);

export const NO_SHIPMENT_ISSUES = Object.freeze({ overlap: 0, senderOverlap: 0, outside: 0 });

// items: [{ unit, area, texts: [rect], senderTexts: [rect] }] (מלבנים של getBoundingClientRect).
// מחזירה בכמה דפים היחידה חופפת לטקסט הנמען, בכמה לטקסט השולח (בפינה), ובכמה היא יוצאת
// מהשטח המותר. מלבן ריק (לא צויר) לא נספר. כולן אזהרות בלבד - היחידה לא זזה
export function findShipmentIssues(items) {
  return (items ?? []).reduce((issues, { unit, area, texts = [], senderTexts = [] }) => ({
    overlap: issues.overlap + (texts.some((text) => overlapsRect(unit, text)) ? 1 : 0),
    senderOverlap: issues.senderOverlap + (senderTexts.some((text) => overlapsRect(unit, text)) ? 1 : 0),
    outside: issues.outside + (insideRect(unit, area) ? 0 : 1),
  }), { ...NO_SHIPMENT_ISSUES });
}

// הטקסט בפועל של כל שורה (לא תיבת השורה, שרוחבה כרוחב כל החזית)
function textRects(sheet, contentSelector) {
  if (typeof document.createRange !== 'function') return [];
  return Array.from(sheet.querySelectorAll(contentSelector)).flatMap((content) => Array.from(content.children)).map((line) => {
    const range = document.createRange();
    range.selectNodeContents(line);
    return typeof range.getBoundingClientRect === 'function' ? range.getBoundingClientRect() : null;
  }).filter(Boolean);
}

// מודדת את כל היחידות בתוך container (עמוד ההדפסה). getBoundingClientRect כולל סיבובים
export function measureShipmentIssues(container) {
  if (!container) return { ...NO_SHIPMENT_ISSUES };
  const items = Array.from(container.querySelectorAll('[data-shipment-barcode]')).map((unit) => {
    const sheet = unit.parentElement;
    return {
      unit: unit.getBoundingClientRect(),
      area: sheet.querySelector('[data-shipment-area]')?.getBoundingClientRect() ?? null,
      texts: textRects(sheet, '[data-envelope-recipient-content]'),
      senderTexts: textRects(sheet, '[data-envelope-sender-content]'),
    };
  });
  return findShipmentIssues(items);
}

// שורת טקסט בגובה קבוע: גובה שורה של הכתב שלה, כך שהתוכן לא משנה את גובה התווית
function textStyle(pt, spec, { bold = false, direction = 'ltr' } = {}) {
  return {
    fontSize: `${pt}pt`,
    lineHeight: spec.lineHeight,
    height: mm(lineMm(pt, spec)),
    fontWeight: bold ? 'bold' : 'normal',
    direction,
    whiteSpace: 'nowrap',
    color: '#000000',
  };
}

const PRINT_EXACT = { printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' };

// codedAddress ריק - השורה נשארת ריקה (התווית באותו גובה). placementStyle - מ-placeShipmentBarcode
// (בלעדיו היחידה בזרימה הרגילה, למשל בבדיקות)
export default function ShipmentBarcode({ barcode, codedAddress = '', spec = BARCODE_SPEC, placementStyle }) {
  const modules = encodeBarcodeModules(barcode, spec.format);
  if (!modules) return null;
  const quietMm = spec.quietModules * spec.moduleMm;
  const gap = mm(spec.rowGapMm);
  const rule = <div style={{ flex: 1, borderTop: `${mm(spec.bandRuleMm)} solid #ffffff` }} />;

  return (
    <div
      data-shipment-barcode=""
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        boxSizing: 'border-box',
        width: mm(spec.labelWidthMm),
        height: mm(spec.labelHeightMm),
        border: `${mm(spec.borderMm)} solid #000000`,
        paddingBottom: mm(spec.bottomPaddingMm),
        backgroundColor: '#ffffff',
        direction: 'ltr',
        color: '#000000',
        fontFamily: spec.fontFamily,
        ...PRINT_EXACT,
        ...placementStyle,
      }}
    >
      <div
        data-shipment-label=""
        style={{
          display: 'flex',
          alignItems: 'center',
          alignSelf: 'stretch',
          padding: `${mm(spec.bandPaddingMm)} ${mm(1)}`,
          backgroundColor: '#000000',
          ...PRINT_EXACT,
        }}
      >
        {rule}
        <span style={{ ...textStyle(spec.carrierPt, spec, { bold: true, direction: 'rtl' }), color: '#ffffff', margin: `0 ${mm(1.5)}` }}>
          {spec.carrierName}
        </span>
        {rule}
      </div>
      <div data-shipment-confirm="" style={{ ...textStyle(spec.confirmPt, spec, { direction: 'rtl' }), marginTop: gap }}>
        {spec.confirmText}
      </div>
      <div
        data-shipment-phone=""
        style={{ ...textStyle(spec.phonePt, spec, { bold: true }), display: 'flex', alignItems: 'center', marginTop: gap }}
      >
        <PhoneIcon
          data-shipment-phone-icon=""
          aria-hidden="true"
          style={{ display: 'block', flexShrink: 0, width: mm(spec.phoneIconMm), height: mm(spec.phoneIconMm), fontSize: 'inherit', marginRight: mm(0.8), color: '#000000' }}
        />
        <span>{spec.contactPhone}</span>
      </div>
      <div data-shipment-bars="" style={{ padding: `0 ${mm(quietMm)}`, lineHeight: 0, marginTop: gap }}>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox={`0 0 ${modules.length} 1`}
          preserveAspectRatio="none"
          shapeRendering="crispEdges"
          style={{ display: 'block', width: mm(modules.length * spec.moduleMm), height: mm(spec.barHeightMm) }}
          aria-label={barcode}
          role="img"
        >
          {barRuns(modules).map(({ x, width }) => (
            <rect key={x} x={x} y={0} width={width} height={1} fill="#000000" />
          ))}
        </svg>
      </div>
      <div data-shipment-number="" style={{ ...textStyle(spec.numberPt, spec, { bold: true }), marginTop: gap }}>
        {formatShipmentCode(barcode)}
      </div>
      {codedAddress ? (
        <div data-shipment-code="" style={{ ...textStyle(spec.codePt, spec), marginTop: gap }}>{codedAddress}</div>
      ) : (
        <div aria-hidden="true" style={{ ...textStyle(spec.codePt, spec), marginTop: gap }} />
      )}
    </div>
  );
}
