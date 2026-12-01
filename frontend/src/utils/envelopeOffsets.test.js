import { applyOffset, offsetBlock, toReadingOffset, toSheetOffset } from './envelopeLayout';

const center = (rect) => ({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
const inside = (rect, area) => rect.x >= area.x - 1e-9 && rect.y >= area.y - 1e-9
  && rect.x + rect.width <= area.x + area.width + 1e-9 && rect.y + rect.height <= area.y + area.height + 1e-9;

// תיבה שתופסת את כל האזור - כמו הנמען, שהתיבה שלו היא כל השטח שבין השוליים
const area = { x: 10, y: 20, width: 100, height: 60 };

describe('applyOffset', () => {
  test.each([
    ['right', { x: 7, y: 0 }],
    ['left', { x: -7, y: 0 }],
    ['down', { x: 0, y: 5 }],
    ['up', { x: 0, y: -5 }],
    ['diagonal', { x: -12.5, y: 3.25 }],
  ])('the center moves by exactly d (not d/2) - %s, and the box stays inside the area', (_, offset) => {
    const { rect, applied } = applyOffset(area, offset, area, { width: 30, height: 20 });
    expect(applied).toEqual(offset);
    expect(center(rect).x - center(area).x).toBeCloseTo(offset.x, 9);
    expect(center(rect).y - center(area).y).toBeCloseTo(offset.y, 9);
    expect(inside(rect, area)).toBe(true);
  });

  test('the edge on the side of the move stays at the boundary, and the other edge moves by 2d', () => {
    const { rect } = applyOffset(area, { x: 0, y: 5 }, area, { height: 20 });
    expect(rect.y + rect.height).toBeCloseTo(area.y + area.height, 9);
    expect(rect.y).toBeCloseTo(area.y + 10, 9);
  });

  test('a small box that has room just moves, without changing size', () => {
    const box = { x: 40, y: 40, width: 20, height: 10 };
    const { rect } = applyOffset(box, { x: -15, y: 6 }, area);
    expect(rect).toEqual({ x: 25, y: 46, width: 20, height: 10 });
  });

  test('the move stops where the box would get smaller than the text, and reports what was applied', () => {
    // אזור בגובה 60, טקסט בגובה 20: המרכז יכול לזוז עד 20 לכל כיוון
    const down = applyOffset(area, { x: 0, y: 50 }, area, { height: 20 });
    expect(down.applied.y).toBeCloseTo(20, 9);
    expect(down.rect.height).toBeCloseTo(20, 9);
    expect(inside(down.rect, area)).toBe(true);
    const up = applyOffset(area, { x: 0, y: -50 }, area, { height: 20 });
    expect(up.applied.y).toBeCloseTo(-20, 9);
    expect(up.rect.y).toBeCloseTo(area.y, 9);
  });

  test('sideways without a minimum the box may shrink all the way to the margin', () => {
    const { rect, applied } = applyOffset(area, { x: 80, y: 0 }, area);
    expect(applied.x).toBeCloseTo(50, 9);
    expect(rect.width).toBeCloseTo(0, 9);
    expect(rect.x).toBeCloseTo(area.x + area.width, 9);
  });

  test('no offset returns exactly the same rectangle', () => {
    const rect = { x: 10.1, y: 20.3, width: 33.3, height: 7.7 };
    expect(applyOffset(rect, { x: 0, y: 0 }, area).rect).toEqual(rect);
    expect(applyOffset(rect, {}, area).rect).toEqual(rect);
    expect(applyOffset(rect, { x: '', y: null }, area).rect).toEqual(rect);
  });
});

describe('reading direction', () => {
  const upright = { rotationDeg: 0 };
  const flipped = { rotationDeg: 180 };

  test('an upright block moves on the sheet the way it reads', () => {
    expect(toSheetOffset(upright, { x: 3, y: -2 })).toEqual({ x: 3, y: -2 });
  });

  test('a block rotated 180° (the sender on the tab) moves the other way on both axes of the open sheet', () => {
    expect(toSheetOffset(flipped, { x: 3, y: -2 })).toEqual({ x: -3, y: 2 });
    expect(toSheetOffset(flipped, { x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
  });

  test('toReadingOffset undoes toSheetOffset - the same values a future drag in the preview will save', () => {
    [upright, flipped].forEach((block) => [{ x: 3, y: -2 }, { x: -1.5, y: 4 }, { x: 0, y: 7 }].forEach((offset) => {
      expect(toReadingOffset(block, toSheetOffset(block, offset))).toEqual(offset);
    }));
  });

  test('offsetBlock reports the applied offset in the reading direction', () => {
    const block = { role: 'recipient', rotationDeg: 180, rect: { ...area } };
    const { block: moved, applied } = offsetBlock(block, { x: 4, y: 3 }, area, { height: 20 });
    expect(applied).toEqual({ x: 4, y: 3 });
    // על הדף הפתוח: שמאלה ולמעלה
    expect(center(moved.rect).x - center(area).x).toBeCloseTo(-4, 9);
    expect(center(moved.rect).y - center(area).y).toBeCloseTo(-3, 9);
  });

  test('a senders block gets its columns rebuilt for the new box', () => {
    const block = {
      role: 'senders',
      rotationDeg: 180,
      rect: { ...area },
      items: [{ senderIndex: 0, rect: {} }, { senderIndex: 1, rect: {} }],
    };
    const { block: moved } = offsetBlock(block, { x: 10, y: 0 }, area);
    const [first, second] = moved.items;
    expect(first.rect.width).toBeCloseTo(second.rect.width, 9);
    expect(first.rect.x + first.rect.width).toBeCloseTo(moved.rect.width, 9);
  });

  test('no offset keeps the very same block', () => {
    const block = { role: 'recipient', rotationDeg: 0, rect: { ...area } };
    expect(offsetBlock(block, { x: 0, y: 0 }, area).block).toBe(block);
  });
});
