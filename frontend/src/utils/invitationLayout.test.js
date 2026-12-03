import {
  FOLD_GAP_MM,
  TRIANGLE_SIDE_INSET_MM,
  buildEnvelopeLayout,
  estimateRecipientHeightMm,
  estimateSenderHeightMm,
  getEnvelopeFontScaleRange,
  getEnvelopeMargin,
} from './envelopeLayout';
import { createEmptySender } from './envelopeFormats';
import {
  INVITATION_PANEL_CAPTIONS,
  INVITATION_SIZES,
  LONG_SHEET_WARNING_MM,
  createDefaultInvitationSettings,
  getOpenSheetSize,
  isLongSheet,
  resolveFirstPanelMm,
} from './invitationFormats';
import {
  buildInvitationLayout,
  getEffectiveInvitationFontScale,
  getInvitationFontScaleRange,
  isInvitationSettingsReady,
} from './invitationLayout';

const textStyle = { fontType: 'heebo', englishFontType: '', fontScale: 100, fontWeight: 'bold' };
const sender = { ...createEmptySender(), name: 'כהן', street: 'הרצל', houseNo: '12', city: 'ירושלים' };
const settings = (overrides = {}) => ({ ...createDefaultInvitationSettings(), senders: [sender], ...overrides });
const onTab = (overrides = {}) => settings({ printSender: true, senderPlacement: 'openFlap', ...overrides });
const inCorner = (overrides = {}) => settings({ printSender: true, senderPlacement: 'frontCorner', ...overrides });
const blockOf = (surface, role) => surface.blocks.find((block) => block.role === role);
const center = (rect) => ({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });

const { widthMm: W, heightMm: H, defaultFlapDepthMm: TAB } = INVITATION_SIZES[0];
const dims = { widthMm: W, heightMm: H };
const margin = getEnvelopeMargin(dims);
// אותה הזמנה כמעטפה בגודל המקופל - הבסיס שההזמנה בנויה עליו
const asEnvelope = (invitation) => ({ ...invitation, sizeId: 'custom', customSize: { widthMm: W, heightMm: H } });

describe('the open sheet', () => {
  test.each([
    ['no sender', settings()],
    ['sender on the tab', onTab()],
    ['sender in the corner', inCorner()],
  ])('%s: the page is the tab, the front and the inner panel, one above the other', (_, invitation) => {
    const layout = buildInvitationLayout(invitation, textStyle);
    expect(layout.passes).toHaveLength(1);
    expect(layout.passes[0].pageWidthMm).toBe(W);
    expect(layout.passes[0].pageHeightMm).toBe(TAB + H + H);
  });

  test('a shorter inner panel makes the page shorter by the difference', () => {
    const layout = buildInvitationLayout(onTab({ firstPanelMm: 120 }), textStyle);
    expect(layout.passes[0].pageHeightMm).toBe(TAB + H + 120);
  });

  test('both folds are dashed guides: under the tab and under the front', () => {
    const dashed = buildInvitationLayout(settings(), textStyle).passes[0].guides.filter((guide) => guide.dashed);
    expect(dashed.map((guide) => guide.points)).toEqual([[[0, TAB], [W, TAB]], [[0, TAB + H], [W, TAB + H]]]);
  });

  test('the panel names are in the fold gaps, and only the invitation has them', () => {
    const { panelCaptions } = buildInvitationLayout(onTab(), textStyle).passes[0];
    expect(panelCaptions.map((caption) => caption.text)).toEqual([
      INVITATION_PANEL_CAPTIONS.tab, INVITATION_PANEL_CAPTIONS.front, INVITATION_PANEL_CAPTIONS.inner,
    ]);
    expect(panelCaptions[0].y).toBeGreaterThan(TAB - FOLD_GAP_MM);
    expect(panelCaptions[0].y).toBeLessThan(TAB);
    expect(panelCaptions[1].y).toBeLessThan(TAB + FOLD_GAP_MM);
    expect(panelCaptions[2].y).toBeLessThan(TAB + H + FOLD_GAP_MM);
    expect(buildEnvelopeLayout(asEnvelope(onTab()), textStyle).passes[0].panelCaptions).toBeUndefined();
  });

  test('the size, the tab and the inner panel decide the long-sheet warning', () => {
    expect(getOpenSheetSize(onTab())).toEqual({ widthMm: W, heightMm: TAB + 2 * H });
    expect(isLongSheet(getOpenSheetSize(onTab()))).toBe(TAB + 2 * H > LONG_SHEET_WARNING_MM);
    const tall = onTab({ sizeId: 'custom', customSize: { widthMm: 200, heightMm: 160 }, flapDepthMm: 50 });
    expect(isLongSheet(getOpenSheetSize(tall))).toBe(true);
  });
});

describe('built on the envelope of the folded size', () => {
  test('without offsets, the tab and the front are exactly the open envelope of that size', () => {
    const invitation = buildInvitationLayout(onTab({ senders: [sender, sender] }), textStyle);
    const envelope = buildEnvelopeLayout(asEnvelope(onTab({ senders: [sender, sender] })), textStyle);
    expect(invitation.passes[0].blocks).toEqual(envelope.passes[0].blocks);
    expect(invitation.typography).toEqual(envelope.typography);
  });

  test('in the corner, everything is the envelope front, moved down by the tab', () => {
    const invitation = buildInvitationLayout(inCorner({ cornerSide: 'left' }), textStyle);
    const envelope = buildEnvelopeLayout(asEnvelope(inCorner({ cornerSide: 'left' })), textStyle);
    envelope.passes[0].blocks.forEach((block) => {
      expect(blockOf(invitation.passes[0], block.role).rect).toEqual({ ...block.rect, y: block.rect.y + TAB });
    });
    expect(invitation.finishedViews.front.blocks).toEqual(envelope.passes[0].blocks);
  });

  test('the recipient is inside the front panel', () => {
    [settings(), onTab(), inCorner()].forEach((invitation) => {
      const { rect } = blockOf(buildInvitationLayout(invitation, textStyle).passes[0], 'recipient');
      expect(rect.y).toBeGreaterThanOrEqual(TAB + FOLD_GAP_MM);
      expect(rect.y + rect.height).toBeLessThanOrEqual(TAB + H - FOLD_GAP_MM);
    });
  });

  test('the font size range is the one of the envelope of that size', () => {
    [settings(), onTab(), inCorner()].forEach((invitation) => {
      expect(getInvitationFontScaleRange(invitation)).toEqual(getEnvelopeFontScaleRange(asEnvelope(invitation)));
    });
    expect(getEffectiveInvitationFontScale(500, onTab())).toBe(getInvitationFontScaleRange(onTab()).max);
  });
});

describe('the sender', () => {
  test('on the tab it is rotated 180° on the open sheet and upright on the back', () => {
    const layout = buildInvitationLayout(onTab(), textStyle);
    const open = blockOf(layout.passes[0], 'senders');
    expect(open.rotationDeg).toBe(180);
    expect(open.rect.y + open.rect.height).toBeLessThanOrEqual(TAB - FOLD_GAP_MM);
    const back = blockOf(layout.finishedViews.back, 'senders');
    expect(back.rotationDeg).toBe(0);
    expect(layout.finishedViews.front.blocks.map((block) => block.role)).toEqual(['recipient']);
  });

  test('in the corner it is on the front, and the back has nothing printed', () => {
    const layout = buildInvitationLayout(inCorner(), textStyle);
    expect(blockOf(layout.passes[0], 'senders').rotationDeg).toBe(0);
    expect(blockOf(layout.passes[0], 'senders').rect.y).toBeGreaterThanOrEqual(TAB);
    expect(layout.finishedViews.back.blocks).toEqual([]);
  });

  test('the back shows where a shorter inner panel ends', () => {
    const solidLines = (layout) => layout.finishedViews.back.guides.filter((guide) => !guide.closed && !guide.dashed);
    const equal = buildInvitationLayout(onTab(), textStyle);
    const shorter = buildInvitationLayout(onTab({ firstPanelMm: 100 }), textStyle);
    expect(solidLines(shorter).length).toBe(solidLines(equal).length + 1);
    expect(solidLines(shorter).at(-1).points).toEqual([[0, H - 100], [W, H - 100]]);
  });
});

describe('offsets', () => {
  const recipientCenter = (invitation) => center(blockOf(buildInvitationLayout(invitation, textStyle).passes[0], 'recipient').rect);
  const senderOf = (invitation, view) => {
    const layout = buildInvitationLayout(invitation, textStyle);
    return center(blockOf(view === 'back' ? layout.finishedViews.back : layout.passes[0], 'senders').rect);
  };

  test('the recipient moves by exactly the offset, right and down as it reads', () => {
    const before = recipientCenter(onTab());
    const after = recipientCenter(onTab({ recipientOffset: { x: 6, y: -4 } }));
    expect(after.x - before.x).toBeCloseTo(6, 9);
    expect(after.y - before.y).toBeCloseTo(-4, 9);
  });

  test('an offset moves only its own block', () => {
    const plain = buildInvitationLayout(onTab(), textStyle);
    const moved = buildInvitationLayout(onTab({ recipientOffset: { x: 5, y: 5 } }), textStyle);
    expect(blockOf(moved.passes[0], 'senders')).toEqual(blockOf(plain.passes[0], 'senders'));
  });

  test('the recipient stops before the fold gap: the estimated text never crosses it', () => {
    [-100, 100].forEach((y) => {
      const layout = buildInvitationLayout(onTab({ recipientOffset: { x: 0, y } }), textStyle);
      const { rect } = blockOf(layout.passes[0], 'recipient');
      const textHeight = estimateRecipientHeightMm(layout.typography.recipient);
      const textTop = rect.y + (rect.height - textHeight) / 2;
      expect(textTop).toBeGreaterThanOrEqual(TAB + FOLD_GAP_MM - 1e-9);
      expect(textTop + textHeight).toBeLessThanOrEqual(TAB + H - FOLD_GAP_MM + 1e-9);
      expect(Math.abs(layout.appliedOffsets.recipient.y)).toBeLessThan(100);
    });
  });

  test('sideways the recipient stops at the page margin', () => {
    const layout = buildInvitationLayout(onTab({ recipientOffset: { x: -500, y: 0 } }), textStyle);
    const { rect } = blockOf(layout.passes[0], 'recipient');
    expect(rect.x).toBeCloseTo(margin, 9);
    expect(layout.appliedOffsets.recipient.x).toBeGreaterThan(-500);
  });

  test('on the tab, up/down and right/left are as the sender reads: reversed on the open sheet', () => {
    const before = senderOf(onTab());
    const after = senderOf(onTab({ senderOffset: { x: 3, y: -2 } }));
    expect(after.x - before.x).toBeCloseTo(-3, 9);
    expect(after.y - before.y).toBeCloseTo(2, 9);
  });

  test('on the back of the folded invitation the sender moves exactly as typed', () => {
    const before = senderOf(onTab(), 'back');
    const after = senderOf(onTab({ senderOffset: { x: 3, y: -2 } }), 'back');
    expect(after.x - before.x).toBeCloseTo(3, 9);
    expect(after.y - before.y).toBeCloseTo(-2, 9);
  });

  test('on the tab the sender never reaches the fold gap or the page edge', () => {
    [{ x: 0, y: 100 }, { x: 0, y: -100 }, { x: 200, y: 0 }, { x: -200, y: 0 }].forEach((senderOffset) => {
      const layout = buildInvitationLayout(onTab({ senderOffset }), textStyle);
      const { rect } = blockOf(layout.passes[0], 'senders');
      expect(rect.y).toBeGreaterThanOrEqual(margin - 1e-9);
      expect(rect.y + rect.height).toBeLessThanOrEqual(TAB - FOLD_GAP_MM + 1e-9);
      expect(rect.x).toBeGreaterThanOrEqual(margin - 1e-9);
      expect(rect.x + rect.width).toBeLessThanOrEqual(W - margin + 1e-9);
    });
  });

  test('on a triangular tab the sender stays inside the triangle when it moves away from the fold', () => {
    const plain = buildInvitationLayout(onTab({ flapShape: 'triangular' }), textStyle);
    const height = estimateSenderHeightMm(plain.typography.sender);
    // בכיוון הקריאה "למטה" = רחוק מהקיפול, לכיוון קצה המשולש
    const layout = buildInvitationLayout(onTab({ flapShape: 'triangular', senderOffset: { x: 4, y: 6 } }), textStyle);
    const { rect } = blockOf(layout.passes[0], 'senders');
    const allowedWidth = (W * rect.y) / TAB - 2 * TRIANGLE_SIDE_INSET_MM;
    expect(rect.width).toBeLessThanOrEqual(allowedWidth + 1e-9);
    expect(rect.x).toBeGreaterThanOrEqual((W - allowedWidth) / 2 - 1e-9);
    expect(rect.x + rect.width).toBeLessThanOrEqual((W + allowedWidth) / 2 + 1e-9);
    expect(rect.height).toBeGreaterThanOrEqual(Math.min(height, blockOf(plain.passes[0], 'senders').rect.height) - 1e-9);
  });

  test('a corner sender moves on the front, inside the front panel', () => {
    const before = senderOf(inCorner());
    const after = senderOf(inCorner({ senderOffset: { x: -5, y: 3 } }));
    expect(after.x - before.x).toBeCloseTo(-5, 9);
    expect(after.y - before.y).toBeCloseTo(3, 9);
  });

  test('empty or broken offset values are no offset', () => {
    const plain = buildInvitationLayout(onTab(), textStyle);
    const blank = buildInvitationLayout(onTab({ recipientOffset: { x: '', y: 'x' }, senderOffset: null }), textStyle);
    expect(blank.passes[0].blocks).toEqual(plain.passes[0].blocks);
  });
});

describe('invalid settings', () => {
  test.each([
    ['a tab taller than the folded invitation', { flapDepthMm: H + 1 }],
    ['no tab', { flapDepthMm: 0 }],
    ['an inner panel taller than the front', { firstPanelMm: H + 1 }],
    ['a negative inner panel', { firstPanelMm: -5 }],
    ['broken custom measurements', { sizeId: 'custom', customSize: { widthMm: 50, heightMm: 40 } }],
    ['a portrait custom size', { sizeId: 'custom', customSize: { widthMm: 130, heightMm: 180 } }],
  ])('%s: no layout and not ready, in every sender placement', (_, overrides) => {
    [settings(overrides), onTab(overrides), inCorner(overrides)].forEach((invitation) => {
      expect(buildInvitationLayout(invitation, textStyle)).toBeNull();
      expect(isInvitationSettingsReady(invitation)).toBe(false);
    });
  });

  test('an empty inner panel means the same height as the front', () => {
    expect(resolveFirstPanelMm('', H)).toBe(H);
    expect(resolveFirstPanelMm(null, H)).toBe(H);
    expect(resolveFirstPanelMm('90', H)).toBe(90);
  });

  test('ready needs complete senders, like the envelope', () => {
    expect(isInvitationSettingsReady(settings())).toBe(true);
    expect(isInvitationSettingsReady(onTab())).toBe(true);
    expect(isInvitationSettingsReady(onTab({ senders: [createEmptySender()] }))).toBe(false);
  });
});
