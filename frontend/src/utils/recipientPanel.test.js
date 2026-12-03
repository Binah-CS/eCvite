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
      expect(footprint.x).toBeCloseTo(BARCODE_SPEC.edgeSideMm, 6);
    });
  });

  test('recipient offsets do not move the panel (it is the paper, not the text)', () => {
    const plain = buildInvitationLayout(settings(), textStyle).passes[0].recipientPanel;
    const moved = buildInvitationLayout(settings({ recipientOffset: { x: 10, y: 10 } }), textStyle).passes[0].recipientPanel;
    expect(moved).toEqual(plain);
  });
});
