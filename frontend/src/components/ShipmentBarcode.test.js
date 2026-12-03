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

  test('the placement style is applied to the unit', () => {
    const placement = placeShipmentBarcode({ x: 0, y: 40, width: 184, height: 133, rotationDeg: 0 });
    const unit = drawUnit({ barcode: BARCODES[0], placementStyle: placement.style });
    expect(unit.style.position).toBe('absolute');
    expect(unit.style.left).toBe('5mm');
    expect(unit.style.top).toBe('168mm'); // 40 + 133 - 5
    expect(unit.style.transform).toBe('translateY(-100%)');
    expect(unit.style.transformOrigin).toBe('0 0');
  });
});

// ---- מיקום: מפעילים את ה-transform על פינות היחידה ובודקים איפה היא נוחתת על הדף ----

function applyTransform(transform, point, size) {
  const steps = [...transform.matchAll(/(\w+)\(([^)]+)\)/g)].map(([, name, arg]) => ({ name, arg }));
  return steps.reduceRight(([x, y], { name, arg }) => {
    if (name === 'translateY') return [x, y + (parseFloat(arg) / 100) * size.heightMm];
    if (name === 'rotate') {
      const rad = (parseFloat(arg) * Math.PI) / 180;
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

describe('placement: bottom-left of the recipient panel, in the recipient reading direction', () => {
  // החזית של הזמנה: מתחת ללשונית (y = 40), בגובה המעטפה המקופלת
  const panel = { x: 0, y: 40, width: 184, height: 133 };
  const size = getShipmentUnitMinSize(101);
  const spec = (orientation) => ({ ...BARCODE_SPEC, orientation, edgeSideMm: 5, edgeBottomMm: 5 });

  test('the minimum unit width is the bars plus the quiet zones (about 20.57mm)', () => {
    expect(size.widthMm).toBeCloseTo(20.57, 6);
    expect(size.heightMm).toBeGreaterThan(BARCODE_SPEC.barHeightMm + BARCODE_SPEC.labelGapMm);
  });

  test.each(['horizontal', 'vertical'])('%s, panel upright: 5mm from the left and bottom edges of the panel', (orientation) => {
    const placement = placeShipmentBarcode({ ...panel, rotationDeg: 0 }, spec(orientation), size);
    const box = boundingBox(landedCorners(placement, size));
    expectClose(box, placement.footprint);
    expect(box.x).toBeCloseTo(panel.x + 5, 6);
    expect(box.y + box.height).toBeCloseTo(panel.y + panel.height - 5, 6);
    expect(placement.fits).toBe(true);
    // לא חוצה את הלשונית (מעל y = 40) ולא את הקיפול התחתון (y = 173)
    expect(box.y).toBeGreaterThan(panel.y);
    expect(box.y + box.height).toBeLessThan(panel.y + panel.height);
  });

  test.each(['horizontal', 'vertical'])('%s, panel printed upside down: the unit turns with it, physical top-right', (orientation) => {
    const placement = placeShipmentBarcode({ ...panel, rotationDeg: 180 }, spec(orientation), size);
    const box = boundingBox(landedCorners(placement, size));
    expectClose(box, placement.footprint);
    expect(box.x + box.width).toBeCloseTo(panel.x + panel.width - 5, 6);
    expect(box.y).toBeCloseTo(panel.y + 5, 6);
    expect(placement.fits).toBe(true);
  });

  test('horizontal: the unit bottom-left corner sits on the anchor; at 180 the text is upside down', () => {
    const upright = landedCorners(placeShipmentBarcode({ ...panel, rotationDeg: 0 }, spec('horizontal')), size);
    expect(upright.bottomLeft[0]).toBeCloseTo(5, 6);
    expect(upright.bottomLeft[1]).toBeCloseTo(168, 6);
    expect(upright.topLeft[1]).toBeLessThan(upright.bottomLeft[1]); // הטקסט עומד ישר

    const flipped = landedCorners(placeShipmentBarcode({ ...panel, rotationDeg: 180 }, spec('horizontal')), size);
    expect(flipped.bottomLeft[0]).toBeCloseTo(179, 6);
    expect(flipped.bottomLeft[1]).toBeCloseTo(45, 6);
    expect(flipped.topLeft[1]).toBeGreaterThan(flipped.bottomLeft[1]); // הפוך, כמו הנמען
  });

  test('vertical: reads bottom to top along the left edge, sender line on the outer side', () => {
    const corners = landedCorners(placeShipmentBarcode({ ...panel, rotationDeg: 0 }, spec('vertical')), size);
    // הקצה העליון של היחידה (שורת השולח) צמוד לקצה השמאלי, והטקסט עולה מלמטה למעלה
    expect(corners.topLeft[0]).toBeCloseTo(5, 6);
    expect(corners.topRight[0]).toBeCloseTo(5, 6);
    expect(corners.topRight[1]).toBeLessThan(corners.topLeft[1]);
    expect(corners.bottomLeft[0]).toBeGreaterThan(corners.topLeft[0]);

    const flipped = landedCorners(placeShipmentBarcode({ ...panel, rotationDeg: 180 }, spec('vertical')), size);
    expect(flipped.topLeft[0]).toBeCloseTo(179, 6);
    expect(flipped.topRight[1]).toBeGreaterThan(flipped.topLeft[1]);
  });

  test('a panel too small for the unit: fits is false (a warning, no silent move)', () => {
    const low = { x: 0, y: 0, width: 184, height: 20, rotationDeg: 0 };
    expect(placeShipmentBarcode(low, spec('vertical'), size).fits).toBe(false);
    expect(placeShipmentBarcode(low, spec('horizontal'), size).fits).toBe(false);
    expect(placeShipmentBarcode({ ...low, height: 40 }, spec('horizontal'), size).fits).toBe(true);
  });

  test('no panel, or a rotation other than 0/180: no placement', () => {
    expect(placeShipmentBarcode(null)).toBeNull();
    expect(placeShipmentBarcode({ ...panel, rotationDeg: 90 })).toBeNull();
    expect(placeShipmentBarcode({ ...panel, rotationDeg: -180 }, spec('horizontal'))).not.toBeNull();
  });
});

describe('panels that end in fold lines (invitation front)', () => {
  const size = getShipmentUnitMinSize(101);
  const front = { x: 0, y: 40, width: 184, height: 133, rotationDeg: 0, foldGapMm: 3 };

  test('the safe area leaves the fold gap at the top and bottom', () => {
    expect(shipmentSafeArea(front)).toEqual({ x: 0, y: 43, width: 184, height: 127 });
    expect(shipmentSafeArea({ ...front, foldGapMm: 0 })).toEqual({ x: 0, y: 40, width: 184, height: 133 });
  });

  test('a bottom distance smaller than the fold gap does not fit (a warning, no silent move)', () => {
    expect(placeShipmentBarcode(front, { ...BARCODE_SPEC, edgeBottomMm: 5 }, size).fits).toBe(true);
    expect(placeShipmentBarcode(front, { ...BARCODE_SPEC, edgeBottomMm: 2 }, size).fits).toBe(false);
    // אותו מרחק במעטפה (בלי קיפול) - בסדר
    expect(placeShipmentBarcode({ ...front, foldGapMm: 0 }, { ...BARCODE_SPEC, edgeBottomMm: 2 }, size).fits).toBe(true);
  });

  test('a unit that would reach the top fold gap does not fit', () => {
    const low = { ...front, height: size.heightMm + 5 + 1 }; // נכנס בחלק, אבל לא עם המרווח העליון
    expect(placeShipmentBarcode({ ...low, foldGapMm: 0 }, BARCODE_SPEC, size).fits).toBe(true);
    expect(placeShipmentBarcode(low, BARCODE_SPEC, size).fits).toBe(false);
  });
});

describe('measured issues (rects from getBoundingClientRect)', () => {
  const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
  const area = rect(0, 0, 600, 400);

  test('a unit clear of the text and inside the area: no issues', () => {
    expect(findShipmentIssues([{ unit: rect(20, 300, 90, 60), area, texts: [rect(150, 150, 300, 30)] }])).toEqual({ overlap: 0, outside: 0 });
  });

  test('a unit touching a text line is counted once per page; a unit leaving the area too', () => {
    const items = [
      { unit: rect(20, 300, 90, 60), area, texts: [rect(100, 320, 300, 30), rect(100, 350, 300, 30)] },
      { unit: rect(20, 360, 90, 60), area, texts: [] },
      { unit: rect(20, 300, 90, 60), area, texts: [rect(110.2, 300, 50, 20)] }, // נוגע בתוך הסבולת
    ];
    expect(findShipmentIssues(items)).toEqual({ overlap: 1, outside: 1 });
  });

  test('nothing drawn (empty rects, as in jsdom): no issues', () => {
    const empty = rect(0, 0, 0, 0);
    expect(findShipmentIssues([{ unit: empty, area: empty, texts: [empty] }])).toEqual({ overlap: 0, outside: 0 });
    expect(findShipmentIssues([])).toEqual({ overlap: 0, outside: 0 });
  });
});
