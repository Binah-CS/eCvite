import { act } from 'react';
import { createRoot } from 'react-dom/client';
import ShipmentBarcode, {
  barRuns,
  encodeBarcodeModules,
  findShipmentIssues,
  getShipmentUnitMinSize,
  placeShipmentBarcode,
  shipmentSafeArea,
} from './ShipmentBarcode';
import { BARCODE_SPEC, LABEL_GAP_MM } from '../utils/barcodeSpec';

// ציור אמיתי (React בלי ספריות נוספות), כמו EnvelopeSheet.test.js
global.IS_REACT_ACT_ENVIRONMENT = true;

const START_C = '11010011100';
const STOP = '1100011101011';
const BARCODES = ['100000000008', '990000000002'];

let container;
let root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

// root.render של react-dom (לא של Testing Library, שלא מותקנת), ובלי act הציור לא מסתיים
// לפני הבדיקה. הכלל מזהה בטעות את השם render (כמו ב-EnvelopeSheet.test.js)
const drawUnit = (props) => {
  // eslint-disable-next-line testing-library/no-unnecessary-act
  act(() => root.render(<ShipmentBarcode {...props} />));
  return container.querySelector('[data-shipment-barcode]');
};

describe('CODE128C encoding', () => {
  test.each(BARCODES)('%s: 101 modules, Start-C, stop pattern', (value) => {
    const modules = encodeBarcodeModules(value);
    // התחלה (11) + 6 זוגות ספרות (66) + ספרת ביקורת של הקוד (11) + סיום (13)
    expect(modules).toHaveLength(101);
    expect(modules.startsWith(START_C)).toBe(true);
    expect(modules.endsWith(STOP)).toBe(true);
  });

  test('different numbers give different bars', () => {
    expect(encodeBarcodeModules(BARCODES[0])).not.toBe(encodeBarcodeModules(BARCODES[1]));
  });

  test('a value that cannot be CODE128C (odd digit count, letters) gives null', () => {
    expect(encodeBarcodeModules('123')).toBeNull();
    expect(encodeBarcodeModules('12345678901A')).toBeNull();
    expect(encodeBarcodeModules('')).toBeNull();
  });

  test('bar runs cover exactly the black modules', () => {
    const modules = encodeBarcodeModules(BARCODES[0]);
    const runs = barRuns(modules);
    expect(runs.reduce((sum, run) => sum + run.width, 0)).toBe(modules.split('').filter((m) => m === '1').length);
    runs.forEach(({ x, width }) => expect(modules.slice(x, x + width)).toBe('1'.repeat(width)));
  });
});

describe('the rendered unit', () => {
  test.each(BARCODES)('%s: bars in mm, no smoothing, no horizontal stretching', (value) => {
    const unit = drawUnit({ barcode: value, codedAddress: '6100-830-12א' });
    const svg = unit.querySelector('svg');
    expect(svg.getAttribute('viewBox')).toBe('0 0 101 1');
    expect(svg.getAttribute('preserveAspectRatio')).toBe('none');
    expect(svg.getAttribute('shape-rendering')).toBe('crispEdges');
    expect(svg.style.width).toBe('17.17mm'); // 101 × 0.17
    expect(svg.style.height).toBe('8mm');
    // שוליים לבנים: 10 פסים צרים בכל צד, סך הכול כ-20.57 מ"מ
    expect(unit.querySelector('[data-shipment-bars]').style.padding).toBe('0px 1.7mm');
    const rects = [...svg.querySelectorAll('rect')];
    expect(rects).toHaveLength(barRuns(encodeBarcodeModules(value)).length);
    expect(rects[0].getAttribute('x')).toBe('0');
    expect(rects[0].getAttribute('width')).toBe('2'); // Start-C מתחיל ב-11
  });

  test('order: sender line, bars, number, coded address; fixed font sizes', () => {
    const unit = drawUnit({ barcode: BARCODES[0], codedAddress: '6100-830-12א' });
    expect([...unit.children].map((child) => Object.keys(child.dataset)[0])).toEqual([
      'shipmentLabel', 'shipmentBars', 'shipmentNumber', 'shipmentCode',
    ]);
    const label = unit.querySelector('[data-shipment-label]');
    expect(label.textContent).toBe(BARCODE_SPEC.senderLabel);
    expect(label.textContent).toContain('Click Post');
    expect(label.style.fontSize).toBe('6pt');
    expect(unit.querySelector('[data-shipment-number]').textContent).toBe(BARCODES[0]);
    expect(unit.querySelector('[data-shipment-number]').style.fontSize).toBe('7pt');
    expect(unit.querySelector('[data-shipment-code]').textContent).toBe('6100-830-12א');
    expect(unit.querySelector('[data-shipment-code]').style.fontSize).toBe('6pt');
    expect(unit.style.direction).toBe('ltr');
    [label, unit.querySelector('[data-shipment-code]')].forEach((line) => expect(line.style.whiteSpace).toBe('nowrap'));
  });

  test('at least 2mm between the sender line and the bars', () => {
    expect(LABEL_GAP_MM).toBeGreaterThanOrEqual(2);
    const label = drawUnit({ barcode: BARCODES[0] }).querySelector('[data-shipment-label]');
    expect(label.style.marginBottom).toBe(`${LABEL_GAP_MM}mm`);
    expect(label.nextElementSibling.dataset.shipmentBars).toBe('');
  });

  test('empty coded address: no line for it', () => {
    const unit = drawUnit({ barcode: BARCODES[0], codedAddress: '' });
    expect(unit.querySelector('[data-shipment-code]')).toBeNull();
    expect(unit.children).toHaveLength(3);
  });

  test('a value that cannot be encoded: nothing at all', () => {
    expect(drawUnit({ barcode: '123' })).toBeNull();
  });

  test('the placement style is applied to the unit (default: top-right of the panel)', () => {
    const placement = placeShipmentBarcode({ x: 0, y: 40, width: 184, height: 133, rotationDeg: 0 });
    expect(placement.corner).toBe('top-right');
    const unit = drawUnit({ barcode: BARCODES[0], placementStyle: placement.style });
    expect(unit.style.position).toBe('absolute');
    expect(unit.style.left).toBe('179mm'); // 184 - 5
    expect(unit.style.top).toBe('45mm'); // 40 + 5
    expect(unit.style.transform).toBe('translate(-100%, 0)');
    expect(unit.style.transformOrigin).toBe('0 0');
  });
});

// ---- מיקום: מפעילים את ה-transform על פינות היחידה ובודקים איפה היא נוחתת על הדף ----

// translate באחוזים - מגודל היחידה עצמה (לפני הסיבוב), כמו ב-CSS
function applyTransform(transform, point, size) {
  const steps = [...transform.matchAll(/(\w+)\(([^)]+)\)/g)].map(([, name, arg]) => ({ name, args: arg.split(',').map((a) => a.trim()) }));
  const length = (arg, total) => (arg.endsWith('%') ? (parseFloat(arg) / 100) * total : parseFloat(arg));
  return steps.reduceRight(([x, y], { name, args }) => {
    if (name === 'translate') return [x + length(args[0], size.widthMm), y + length(args[1] ?? '0', size.heightMm)];
    if (name === 'rotate') {
      const rad = (parseFloat(args[0]) * Math.PI) / 180;
      const [cos, sin] = [Math.round(Math.cos(rad)), Math.round(Math.sin(rad))];
      return [x * cos - y * sin, x * sin + y * cos];
    }
    throw new Error(`unexpected transform ${name}`);
  }, point);
}

function landedCorners(placement, size) {
  const left = parseFloat(placement.style.left);
  const top = parseFloat(placement.style.top);
  const corners = { topLeft: [0, 0], topRight: [size.widthMm, 0], bottomLeft: [0, size.heightMm], bottomRight: [size.widthMm, size.heightMm] };
  return Object.fromEntries(Object.entries(corners).map(([name, point]) => {
    const [x, y] = applyTransform(placement.style.transform, point, size);
    return [name, [left + x, top + y]];
  }));
}

function boundingBox(corners) {
  const xs = Object.values(corners).map(([x]) => x);
  const ys = Object.values(corners).map(([, y]) => y);
  return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
}

const expectClose = (actual, expected) => Object.keys(expected).forEach((key) => expect(actual[key]).toBeCloseTo(expected[key], 6));

const CORNERS = ['top-right', 'top-left', 'bottom-right', 'bottom-left'];
const ORIENTATIONS = ['horizontal', 'vertical'];
const ROTATIONS = [0, 180];
const ALL_CASES = CORNERS.flatMap((corner) => ORIENTATIONS.flatMap((orientation) => ROTATIONS.map((rotation) => [corner, orientation, rotation])));

// איפה הפינה שנבחרה (בכיוון הקריאה) נמצאת פיזית: בחלק הפוך - הפינה הנגדית
function physicalSides(corner, rotation) {
  const top = corner.startsWith('top');
  const right = corner.endsWith('right');
  return rotation === 0 ? { top, right } : { top: !top, right: !right };
}

describe('placement: the chosen corner of the recipient panel, in the recipient reading direction', () => {
  // החזית של הזמנה: מתחת ללשונית (y = 40), בגובה המעטפה המקופלת
  const panel = { x: 0, y: 40, width: 184, height: 133 };
  const size = getShipmentUnitMinSize(101);
  const spec = (orientation) => ({ ...BARCODE_SPEC, orientation, edgeSideMm: 5, edgeTopMm: 5, edgeBottomMm: 5 });

  test('the minimum unit width is the bars plus the quiet zones (about 20.57mm)', () => {
    expect(size.widthMm).toBeCloseTo(20.57, 6);
    expect(size.heightMm).toBeGreaterThan(BARCODE_SPEC.barHeightMm + BARCODE_SPEC.labelGapMm);
  });

  test('no choice, or an unknown corner: top-right', () => {
    expect(placeShipmentBarcode(panel).corner).toBe('top-right');
    expect(placeShipmentBarcode(panel, BARCODE_SPEC, null, { corner: 'middle' }).corner).toBe('top-right');
  });

  test.each(ALL_CASES)('%s, %s, panel at %i°: 5mm from the two edges of that corner, inside the panel', (corner, orientation, rotation) => {
    const placement = placeShipmentBarcode({ ...panel, rotationDeg: rotation }, spec(orientation), size, { corner });
    const box = boundingBox(landedCorners(placement, size));
    // ה-CSS נוחת בדיוק על השטח שחושב
    expectClose(box, placement.footprint);
    const { top, right } = physicalSides(corner, rotation);
    // הקצה של היחידה שצמוד לפינה הפיזית, ומה הוא צריך להיות
    const sideEdge = right ? box.x + box.width : box.x;
    const verticalEdge = top ? box.y : box.y + box.height;
    expect(sideEdge).toBeCloseTo(right ? panel.x + panel.width - 5 : panel.x + 5, 6);
    expect(verticalEdge).toBeCloseTo(top ? panel.y + 5 : panel.y + panel.height - 5, 6);
    expect(placement.fits).toBe(true);
    expect(box.y).toBeGreaterThan(panel.y);
    expect(box.y + box.height).toBeLessThan(panel.y + panel.height);
  });

  test.each(CORNERS)('%s, horizontal: upright on a straight panel, upside down (like the recipient) on a flipped one', (corner) => {
    const upright = landedCorners(placeShipmentBarcode({ ...panel, rotationDeg: 0 }, spec('horizontal'), null, { corner }), size);
    expect(upright.topLeft[1]).toBeLessThan(upright.bottomLeft[1]);
    expect(upright.topLeft[0]).toBeLessThan(upright.topRight[0]);
    const flipped = landedCorners(placeShipmentBarcode({ ...panel, rotationDeg: 180 }, spec('horizontal'), null, { corner }), size);
    expect(flipped.topLeft[1]).toBeGreaterThan(flipped.bottomLeft[1]);
    expect(flipped.topLeft[0]).toBeGreaterThan(flipped.topRight[0]);
  });

  test.each(CORNERS)('%s, vertical: standing along the side edge of the corner, read bottom to top', (corner) => {
    const corners = landedCorners(placeShipmentBarcode({ ...panel, rotationDeg: 0 }, spec('vertical'), null, { corner }), size);
    expect(corners.topRight[1]).toBeLessThan(corners.topLeft[1]); // הטקסט עולה
    expect(corners.topLeft[0]).toBeCloseTo(corners.topRight[0], 6); // עומד
    const box = boundingBox(corners);
    expect(box.width).toBeCloseTo(size.heightMm, 6);
    expect(box.height).toBeCloseTo(size.widthMm, 6);
    const right = corner.endsWith('right');
    expect(right ? box.x + box.width : box.x).toBeCloseTo(right ? 179 : 5, 6);
  });

  test('offset (for future fine-tuning) moves in the reading direction', () => {
    const offset = { x: 2, y: 3 };
    const base = placeShipmentBarcode({ ...panel, rotationDeg: 0 }, spec('horizontal'), size, { corner: 'top-right' }).footprint;
    const moved = placeShipmentBarcode({ ...panel, rotationDeg: 0 }, spec('horizontal'), size, { corner: 'top-right', offset }).footprint;
    expect(moved.x - base.x).toBeCloseTo(2, 6);
    expect(moved.y - base.y).toBeCloseTo(3, 6);
    const flipBase = placeShipmentBarcode({ ...panel, rotationDeg: 180 }, spec('horizontal'), size, { corner: 'top-right' }).footprint;
    const flipMoved = placeShipmentBarcode({ ...panel, rotationDeg: 180 }, spec('horizontal'), size, { corner: 'top-right', offset }).footprint;
    expect(flipMoved.x - flipBase.x).toBeCloseTo(-2, 6);
    expect(flipMoved.y - flipBase.y).toBeCloseTo(-3, 6);
  });

  test('a panel too small for the unit: fits is false in every corner (a warning, no silent move)', () => {
    const low = { x: 0, y: 0, width: 184, height: 20, rotationDeg: 0 };
    CORNERS.forEach((corner) => {
      expect(placeShipmentBarcode(low, spec('vertical'), size, { corner }).fits).toBe(false);
      expect(placeShipmentBarcode(low, spec('horizontal'), size, { corner }).fits).toBe(false);
      expect(placeShipmentBarcode({ ...low, height: 40 }, spec('horizontal'), size, { corner }).fits).toBe(true);
    });
  });

  test('no panel, or a rotation other than 0/180: no placement', () => {
    expect(placeShipmentBarcode(null)).toBeNull();
    expect(placeShipmentBarcode({ ...panel, rotationDeg: 90 })).toBeNull();
    expect(placeShipmentBarcode({ ...panel, rotationDeg: -180 }, spec('horizontal'))).not.toBeNull();
  });
});

describe('panels that end in fold lines (invitation front): the fold gap applies at the top and at the bottom', () => {
  const size = getShipmentUnitMinSize(101);
  const front = { x: 0, y: 40, width: 184, height: 133, rotationDeg: 0, foldGapMm: 3 };

  test('the safe area leaves the fold gap at the top and bottom', () => {
    expect(shipmentSafeArea(front)).toEqual({ x: 0, y: 43, width: 184, height: 127 });
    expect(shipmentSafeArea({ ...front, foldGapMm: 0 })).toEqual({ x: 0, y: 40, width: 184, height: 133 });
  });

  test.each(['top-right', 'top-left'])('%s: a top distance smaller than the fold gap (tab fold) does not fit', (corner) => {
    expect(placeShipmentBarcode(front, { ...BARCODE_SPEC, edgeTopMm: 5 }, size, { corner }).fits).toBe(true);
    expect(placeShipmentBarcode(front, { ...BARCODE_SPEC, edgeTopMm: 2 }, size, { corner }).fits).toBe(false);
    expect(placeShipmentBarcode({ ...front, foldGapMm: 0 }, { ...BARCODE_SPEC, edgeTopMm: 2 }, size, { corner }).fits).toBe(true);
  });

  test.each(['bottom-right', 'bottom-left'])('%s: a bottom distance smaller than the fold gap does not fit', (corner) => {
    expect(placeShipmentBarcode(front, { ...BARCODE_SPEC, edgeBottomMm: 5 }, size, { corner }).fits).toBe(true);
    expect(placeShipmentBarcode(front, { ...BARCODE_SPEC, edgeBottomMm: 2 }, size, { corner }).fits).toBe(false);
    expect(placeShipmentBarcode({ ...front, foldGapMm: 0 }, { ...BARCODE_SPEC, edgeBottomMm: 2 }, size, { corner }).fits).toBe(true);
  });

  test('a unit that would reach the other fold gap does not fit', () => {
    const low = { ...front, height: size.heightMm + 5 + 1 }; // נכנס בחלק, אבל לא עם המרווח בצד השני
    ['top-right', 'bottom-left'].forEach((corner) => {
      expect(placeShipmentBarcode({ ...low, foldGapMm: 0 }, BARCODE_SPEC, size, { corner }).fits).toBe(true);
      expect(placeShipmentBarcode(low, BARCODE_SPEC, size, { corner }).fits).toBe(false);
    });
  });
});

describe('measured issues (rects from getBoundingClientRect)', () => {
  const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
  const area = rect(0, 0, 600, 400);

  test('a unit clear of the text and inside the area: no issues', () => {
    expect(findShipmentIssues([{ unit: rect(20, 300, 90, 60), area, texts: [rect(150, 150, 300, 30)] }])).toEqual({ overlap: 0, senderOverlap: 0, outside: 0 });
  });

  test('a unit touching the sender (in the corner) is counted separately from the recipient', () => {
    const items = [
      { unit: rect(500, 10, 90, 60), area, texts: [], senderTexts: [rect(420, 20, 150, 20)] },
      { unit: rect(500, 10, 90, 60), area, texts: [], senderTexts: [rect(20, 20, 150, 20)] },
    ];
    expect(findShipmentIssues(items)).toEqual({ overlap: 0, senderOverlap: 1, outside: 0 });
  });

  test('a unit touching a text line is counted once per page; a unit leaving the area too', () => {
    const items = [
      { unit: rect(20, 300, 90, 60), area, texts: [rect(100, 320, 300, 30), rect(100, 350, 300, 30)] },
      { unit: rect(20, 360, 90, 60), area, texts: [] },
      { unit: rect(20, 300, 90, 60), area, texts: [rect(110.2, 300, 50, 20)] }, // נוגע בתוך הסבולת
    ];
    expect(findShipmentIssues(items)).toEqual({ overlap: 1, senderOverlap: 0, outside: 1 });
  });

  test('nothing drawn (empty rects, as in jsdom): no issues', () => {
    const empty = rect(0, 0, 0, 0);
    expect(findShipmentIssues([{ unit: empty, area: empty, texts: [empty], senderTexts: [empty] }])).toEqual({ overlap: 0, senderOverlap: 0, outside: 0 });
    expect(findShipmentIssues([])).toEqual({ overlap: 0, senderOverlap: 0, outside: 0 });
  });
});
