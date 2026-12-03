// recipientPanel: החלק של המשטח שבו נמצא הנמען - העוגן של ברקוד המשלוח. בכל מצב שולח, במעטפה
// ובהזמנה. בהזמנה - רק החזית, בין שני קווי הקיפול
import { FOLD_GAP_MM, buildEnvelopeLayout } from './envelopeLayout';
import { buildInvitationLayout } from './invitationLayout';
import { createDefaultEnvelopeSettings, createEmptySender } from './envelopeFormats';
import { createDefaultInvitationSettings, getOpenSheetSize, resolveInvitationDimensions } from './invitationFormats';
import { placeShipmentBarcode, getShipmentUnitMinSize } from '../components/ShipmentBarcode';
import { BARCODE_SPEC } from './barcodeSpec';

const sender = { ...createEmptySender(), name: 'כהן', street: 'הרצל', houseNo: '12', city: 'ירושלים' };
const textStyle = { fontType: 'heebo' };
const MODES = {
  none: { printSender: false },
  openFlap: { printSender: true, senderPlacement: 'openFlap' },
  frontCorner: { printSender: true, senderPlacement: 'frontCorner' },
};

describe('envelope', () => {
  const envelope = (mode) => buildEnvelopeLayout({ ...createDefaultEnvelopeSettings(), senders: [sender], ...MODES[mode] }, textStyle);

  test.each(['none', 'frontCorner'])('%s: the whole envelope', (mode) => {
    const pass = envelope(mode).passes[0];
    expect(pass.recipientPanel).toEqual({ x: 0, y: 0, width: pass.pageWidthMm, height: pass.pageHeightMm, rotationDeg: 0, foldGapMm: 0 });
  });

  test('open flap: only the front, below the flap; the finished front too, and not the back', () => {
    const layout = envelope('openFlap');
    const pass = layout.passes[0];
    const { flapDepthMm } = createDefaultEnvelopeSettings();
    expect(pass.recipientPanel).toEqual({
      x: 0, y: flapDepthMm, width: pass.pageWidthMm, height: pass.pageHeightMm - flapDepthMm, rotationDeg: 0, foldGapMm: 0,
    });
    expect(layout.finishedViews.front.recipientPanel).toMatchObject({ x: 0, y: 0, height: layout.finishedViews.front.pageHeightMm });
    expect(layout.finishedViews.back.recipientPanel).toBeUndefined();
  });

  test('the recipient block is inside its panel in every mode', () => {
    Object.keys(MODES).forEach((mode) => {
      const pass = envelope(mode).passes[0];
      const { rect } = pass.blocks.find((block) => block.role === 'recipient');
      const panel = pass.recipientPanel;
      expect(rect.y).toBeGreaterThanOrEqual(panel.y);
      expect(rect.y + rect.height).toBeLessThanOrEqual(panel.y + panel.height + 1e-9);
    });
  });
});

describe('invitation: only the front panel, between the two folds', () => {
  const settings = (overrides = {}) => ({ ...createDefaultInvitationSettings(), senders: [sender], ...overrides });

  test.each(Object.keys(MODES))('%s: y = tab, height = folded height, fold gap kept', (mode) => {
    const s = settings(MODES[mode]);
    const layout = buildInvitationLayout(s, textStyle);
    const { widthMm: W, heightMm: H } = resolveInvitationDimensions(s);
    const tab = Number(s.flapDepthMm);
    expect(layout.passes[0].recipientPanel).toEqual({ x: 0, y: tab, width: W, height: H, rotationDeg: 0, foldGapMm: FOLD_GAP_MM });
    expect(layout.finishedViews.front.recipientPanel).toEqual({ x: 0, y: 0, width: W, height: H, rotationDeg: 0, foldGapMm: FOLD_GAP_MM });
    expect(layout.finishedViews.back.recipientPanel).toBeUndefined();
    // החלק לא כולל את הלשונית ולא את החלק הפנימי
    expect(getOpenSheetSize(s).heightMm).toBeGreaterThan(tab + H);
  });

  test('the barcode lands on the front: above the lower fold and below the tab fold, in both orientations', () => {
    const s = settings();
    const panel = buildInvitationLayout(s, textStyle).passes[0].recipientPanel;
    const size = getShipmentUnitMinSize(101);
    ['horizontal', 'vertical'].forEach((orientation) => {
      const placement = placeShipmentBarcode(panel, { ...BARCODE_SPEC, orientation }, size);
      const { footprint } = placement;
      expect(placement.fits).toBe(true);
      expect(footprint.y).toBeGreaterThanOrEqual(panel.y + FOLD_GAP_MM);
      expect(footprint.y + footprint.height).toBeLessThanOrEqual(panel.y + panel.height - FOLD_GAP_MM);
      // ברירת המחדל: ימין למעלה
      expect(footprint.x + footprint.width).toBeCloseTo(panel.width - BARCODE_SPEC.edgeSideMm, 6);
      expect(footprint.y).toBeCloseTo(panel.y + BARCODE_SPEC.edgeTopMm, 6);
    });
  });

  test('recipient offsets do not move the panel (it is the paper, not the text)', () => {
    const plain = buildInvitationLayout(settings(), textStyle).passes[0].recipientPanel;
    const moved = buildInvitationLayout(settings({ recipientOffset: { x: 10, y: 10 } }), textStyle).passes[0].recipientPanel;
    expect(moved).toEqual(plain);
  });
});

// ---- הברקוד בכל ארבע הפינות, בשני הכיוונים ----

const CORNERS = ['top-right', 'top-left', 'bottom-right', 'bottom-left'];
const CASES = CORNERS.flatMap((corner) => ['horizontal', 'vertical'].map((orientation) => [corner, orientation]));
const unitSize = getShipmentUnitMinSize(101);
const footprintOn = (panel, corner, orientation) => placeShipmentBarcode(panel, { ...BARCODE_SPEC, orientation }, unitSize, { corner });
const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe('invitation: the barcode stays on the front in every corner and orientation', () => {
  const s = { ...createDefaultInvitationSettings(), senders: [sender] };
  const layout = buildInvitationLayout(s, textStyle);
  const { widthMm: W, heightMm: H } = resolveInvitationDimensions(s);
  const tab = Number(s.flapDepthMm);
  const sheetHeight = getOpenSheetSize(s).heightMm;
  const tabArea = { x: 0, y: 0, width: W, height: tab };
  const innerArea = { x: 0, y: tab + H, width: W, height: sheetHeight - tab - H };

  test.each(CASES)('%s, %s: open sheet - not on the tab, not on the inner panel, clear of both folds', (corner, orientation) => {
    const placement = footprintOn(layout.passes[0].recipientPanel, corner, orientation);
    const { footprint } = placement;
    expect(placement.fits).toBe(true);
    expect(overlaps(footprint, tabArea)).toBe(false);
    expect(overlaps(footprint, innerArea)).toBe(false);
    expect(footprint.y).toBeGreaterThanOrEqual(tab + FOLD_GAP_MM);
    expect(footprint.y + footprint.height).toBeLessThanOrEqual(tab + H - FOLD_GAP_MM);
  });

  test.each(CASES)('%s, %s: folded invitation - on the front view only, clear of both folds', (corner, orientation) => {
    const { front, back } = layout.finishedViews;
    const { footprint, fits } = footprintOn(front.recipientPanel, corner, orientation);
    expect(fits).toBe(true);
    expect(footprint.x).toBeGreaterThanOrEqual(0);
    expect(footprint.x + footprint.width).toBeLessThanOrEqual(W);
    expect(footprint.y).toBeGreaterThanOrEqual(FOLD_GAP_MM);
    expect(footprint.y + footprint.height).toBeLessThanOrEqual(H - FOLD_GAP_MM);
    // הלשונית והחלק הפנימי נמצאים בגב המקופל - ולגב אין חלק של נמען, ולכן אין עליו ברקוד
    expect(back.recipientPanel).toBeUndefined();
  });

  test.each(CORNERS)('%s: the open sheet and the folded front put the barcode in the same place on the front', (corner) => {
    const open = footprintOn(layout.passes[0].recipientPanel, corner, 'horizontal').footprint;
    const folded = footprintOn(layout.finishedViews.front.recipientPanel, corner, 'horizontal').footprint;
    expect(open.x).toBeCloseTo(folded.x, 6);
    expect(open.y - tab).toBeCloseTo(folded.y, 6);
  });
});

describe('envelope: the barcode stays on the front in every corner and orientation', () => {
  test.each(Object.keys(MODES).flatMap((mode) => CASES.map((c) => [mode, ...c])))('%s, %s, %s', (mode, corner, orientation) => {
    const layout = buildEnvelopeLayout({ ...createDefaultEnvelopeSettings(), senders: [sender], ...MODES[mode] }, textStyle);
    const panel = layout.passes[0].recipientPanel;
    const { footprint, fits } = footprintOn(panel, corner, orientation);
    expect(fits).toBe(true);
    expect(footprint.y).toBeGreaterThanOrEqual(panel.y);
    expect(footprint.y + footprint.height).toBeLessThanOrEqual(panel.y + panel.height);
    expect(footprint.x).toBeGreaterThanOrEqual(0);
    expect(footprint.x + footprint.width).toBeLessThanOrEqual(panel.width);
  });
});

describe('a sender in the corner and a barcode in the same corner overlap (a warning only)', () => {
  const corner = (cornerSide) => ({ printSender: true, senderPlacement: 'frontCorner', cornerSide });

  test.each([
    ['invitation', (o) => buildInvitationLayout({ ...createDefaultInvitationSettings(), senders: [sender], ...o }, textStyle)],
    ['envelope', (o) => buildEnvelopeLayout({ ...createDefaultEnvelopeSettings(), senders: [sender], ...o }, textStyle)],
  ])('%s: sender right -> top-right overlaps, bottom-right and top-left do not', (product, build) => {
    const layout = build(corner('right'));
    const pass = layout.passes[0];
    const senderRect = pass.blocks.find((block) => block.role === 'senders').rect;
    expect(overlaps(footprintOn(pass.recipientPanel, 'top-right', 'horizontal').footprint, senderRect)).toBe(true);
    expect(overlaps(footprintOn(pass.recipientPanel, 'bottom-right', 'horizontal').footprint, senderRect)).toBe(false);
    expect(overlaps(footprintOn(pass.recipientPanel, 'top-left', 'horizontal').footprint, senderRect)).toBe(false);
    // ובשולח משמאל - הפוך
    const left = build(corner('left')).passes[0];
    const leftRect = left.blocks.find((block) => block.role === 'senders').rect;
    expect(overlaps(footprintOn(left.recipientPanel, 'top-left', 'horizontal').footprint, leftRect)).toBe(true);
    expect(overlaps(footprintOn(left.recipientPanel, 'top-right', 'horizontal').footprint, leftRect)).toBe(false);
  });
});
