// src/components/ShipmentBarcode.jsx
// יחידת ברקוד המשלוח: שורת השולח, הפסים, המספר הקריא וקוד הכתובת - רכיב אחד לכל מוצר
// (הזמנות, מעטפות, ובהמשך עוד), שמופעל בדגל showBarcodes של המוצר. כל המידות ב-barcodeSpec.js.
//
// הפסים מצוירים כאן ב-React מתוך הקידוד של JsBarcode (מצב אובייקט - בלי לגעת ב-DOM), כ-SVG
// שרוחבו בדיוק מספר הפסים הצרים כפול BAR_MODULE_MM. בלי החלקה (crispEdges); הגובה נמתח רק
// לאורך הפסים (preserveAspectRatio="none"), כך שרוחב הפסים לא משתנה לעולם.
//
// הכול ב-style רגיל ולא ב-sx: מטמון ה-RTL של MUI הופך left/right ו-translate ב-sx (ר' EnvelopeSheet)
import JsBarcode from 'jsbarcode';
import { BARCODE_SPEC, MM_PER_PT } from '../utils/barcodeSpec';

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

// הגודל המינימלי של היחידה כשהיא שוכבת (לפני סיבוב): רוחב הפסים עם השוליים הלבנים, וגובה
// כל השורות. טקסט רחב מהפסים מרחיב את היחידה בפועל - את זה אפשר למדוד רק ב-DOM
export function getShipmentUnitMinSize(modulesCount, spec = BARCODE_SPEC) {
  return {
    widthMm: (modulesCount + 2 * spec.quietModules) * spec.moduleMm,
    heightMm: lineMm(spec.labelPt, spec) + spec.labelGapMm + spec.barHeightMm
      + lineMm(spec.numberPt, spec) + lineMm(spec.codePt, spec),
  };
}

const normalizeDeg = (deg) => (((Number(deg) || 0) % 360) + 360) % 360;

// המיקום של היחידה בתוך החלק שבו נמצא הנמען (panel: { x, y, width, height, rotationDeg }
// בקואורדינטות הדף). "שמאל למטה" לפי כיוון הקריאה של הנמען: כשהחלק מסובב ב-180°, היחידה
// מסתובבת איתו, והפינה היא ימין-למעלה הפיזי של החלק.
//
// העוגן הוא הפינה השמאלית התחתונה של היחידה (בכיוון הקריאה), וממנו transform עם
// transform-origin: 0 0 - בלי למדוד את היחידה:
//   horizontal: translateY(-100%)  - היחידה עולה מהעוגן
//   vertical:   rotate(-90deg)     - היחידה עומדת לאורך הקצה השמאלי, נקראת מלמטה למעלה
// unitSize (לא חובה) - לחישוב השטח שהיחידה תופסת (footprint) ואם היא נכנסת בחלק.
// מחזירה null לחלק בלי מידות או בסיבוב שאינו 0/180
export function placeShipmentBarcode(panel, spec = BARCODE_SPEC, unitSize = null) {
  if (!panel) return null;
  const rotation = normalizeDeg(panel.rotationDeg);
  if (rotation !== 0 && rotation !== 180) return null;
  const vertical = spec.orientation === 'vertical';
  const { edgeSideMm: side, edgeBottomMm: bottom } = spec;

  const anchor = rotation === 0
    ? { x: panel.x + side, y: panel.y + panel.height - bottom }
    : { x: panel.x + panel.width - side, y: panel.y + bottom };
  const transforms = [];
  if (rotation === 180) transforms.push('rotate(180deg)');
  transforms.push(vertical ? 'rotate(-90deg)' : 'translateY(-100%)');

  const placement = {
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
  placement.footprint = rotation === 0
    ? { x: anchor.x, y: anchor.y - height, width, height }
    : { x: anchor.x - width, y: anchor.y, width, height };
  // בחלק שנגמר בקווי קיפול (הזמנה) - לא קרוב לקו יותר ממרווח הקיפול, למעלה ולמטה
  const fold = panel.foldGapMm ?? 0;
  placement.fits = side + width <= panel.width && bottom >= fold && bottom + height <= panel.height - fold;
  return placement;
}

// השטח שבו היחידה מותרת: החלק של הנמען, בלי מרווחי הקיפול למעלה ולמטה (בקואורדינטות המשטח).
// מצויר בדף כמלבן שקוף כדי למדוד מול הגודל האמיתי של היחידה (טקסט רחב מהפסים, סיבוב)
export function shipmentSafeArea(panel) {
  const fold = panel.foldGapMm ?? 0;
  return { x: panel.x, y: panel.y + fold, width: panel.width, height: Math.max(0, panel.height - 2 * fold) };
}

// ---- בדיקה ב-DOM: חפיפה עם טקסט הנמען, ויציאה מהחלק ----

const TOLERANCE_PX = 0.5;
const isEmptyRect = (rect) => !rect || rect.width <= 0 || rect.height <= 0;
const overlapsRect = (a, b) => !isEmptyRect(a) && !isEmptyRect(b)
  && a.left < b.right - TOLERANCE_PX && b.left < a.right - TOLERANCE_PX
  && a.top < b.bottom - TOLERANCE_PX && b.top < a.bottom - TOLERANCE_PX;
const insideRect = (inner, outer) => isEmptyRect(inner) || isEmptyRect(outer) || (
  inner.left >= outer.left - TOLERANCE_PX && inner.right <= outer.right + TOLERANCE_PX
  && inner.top >= outer.top - TOLERANCE_PX && inner.bottom <= outer.bottom + TOLERANCE_PX
);

// items: [{ unit, area, texts: [rect] }] (מלבנים של getBoundingClientRect). מחזירה בכמה דפים
// היחידה חופפת לטקסט הנמען, ובכמה היא יוצאת מהשטח המותר. מלבן ריק (לא צויר) לא נספר
export function findShipmentIssues(items) {
  return (items ?? []).reduce((issues, { unit, area, texts = [] }) => ({
    overlap: issues.overlap + (texts.some((text) => overlapsRect(unit, text)) ? 1 : 0),
    outside: issues.outside + (insideRect(unit, area) ? 0 : 1),
  }), { overlap: 0, outside: 0 });
}

// הטקסט בפועל של כל שורת נמען (לא תיבת השורה, שרוחבה כרוחב כל החזית)
function textRects(sheet) {
  const content = sheet.querySelector('[data-envelope-recipient-content]');
  if (!content || typeof document.createRange !== 'function') return [];
  return Array.from(content.children).map((line) => {
    const range = document.createRange();
    range.selectNodeContents(line);
    return typeof range.getBoundingClientRect === 'function' ? range.getBoundingClientRect() : null;
  }).filter(Boolean);
}

// מודדת את כל היחידות בתוך container (עמוד ההדפסה). getBoundingClientRect כולל סיבובים
export function measureShipmentIssues(container) {
  if (!container) return { overlap: 0, outside: 0 };
  const items = Array.from(container.querySelectorAll('[data-shipment-barcode]')).map((unit) => {
    const sheet = unit.parentElement;
    return {
      unit: unit.getBoundingClientRect(),
      area: sheet.querySelector('[data-shipment-area]')?.getBoundingClientRect() ?? null,
      texts: textRects(sheet),
    };
  });
  return findShipmentIssues(items);
}

function textStyle(pt, spec) {
  return { fontSize: `${pt}pt`, lineHeight: spec.lineHeight, whiteSpace: 'nowrap' };
}

// codedAddress ריק - בלי השורה. placementStyle - מ-placeShipmentBarcode (בלעדיו היחידה
// בזרימה הרגילה, למשל בבדיקות)
export default function ShipmentBarcode({ barcode, codedAddress = '', spec = BARCODE_SPEC, placementStyle }) {
  const modules = encodeBarcodeModules(barcode, spec.format);
  if (!modules) return null;
  const quietMm = spec.quietModules * spec.moduleMm;

  return (
    <div
      data-shipment-barcode=""
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        width: 'max-content',
        direction: 'ltr',
        color: '#000000',
        fontFamily: spec.fontFamily,
        ...placementStyle,
      }}
    >
      <div data-shipment-label="" style={{ ...textStyle(spec.labelPt, spec), marginBottom: mm(spec.labelGapMm) }}>
        {spec.senderLabel}
      </div>
      <div data-shipment-bars="" style={{ padding: `0 ${mm(quietMm)}`, lineHeight: 0 }}>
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
      <div data-shipment-number="" style={textStyle(spec.numberPt, spec)}>{barcode}</div>
      {codedAddress && (
        <div data-shipment-code="" style={textStyle(spec.codePt, spec)}>{codedAddress}</div>
      )}
    </div>
  );
}
