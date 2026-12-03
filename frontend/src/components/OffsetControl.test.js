import { act } from 'react';
import { createRoot } from 'react-dom/client';
import OffsetControl, { describeOffset } from './OffsetControl';
import { MODAL_TEXTS } from '../pages/HardCodePage';

// החצים בעמוד RTL, כמו באפליקציה: ▶ מזיז ימינה (x גדל) ו-◀ שמאלה, בלי היפוך
global.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

beforeEach(() => {
  container = document.createElement('div');
  container.setAttribute('dir', 'rtl');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function mountControl(props) {
  const onChange = jest.fn();
  // eslint-disable-next-line testing-library/no-unnecessary-act
  act(() => root.render(<OffsetControl id="recipient" label="מיקום" value={{ x: 0, y: 0 }} onChange={onChange} {...props} />));
  return onChange;
}

const arrow = (key) => container.querySelector(`[data-offset-arrow="${key}"]`);
const click = (element) => act(() => element.dispatchEvent(new MouseEvent('click', { bubbles: true })));
const resetButton = () => Array.from(container.querySelectorAll('button')).find((button) => button.textContent === MODAL_TEXTS.OFFSET_RESET);

describe('the arrows, in a right-to-left page', () => {
  test.each([
    ['right', { x: 1, y: 0 }],
    ['left', { x: -1, y: 0 }],
    ['up', { x: 0, y: -1 }],
    ['down', { x: 0, y: 1 }],
  ])('%s moves 1 mm that way', (key, expected) => {
    const onChange = mountControl();
    click(arrow(key));
    expect(onChange).toHaveBeenCalledWith(expected);
  });

  test('each click adds to the current position', () => {
    const onChange = mountControl({ value: { x: 2, y: -3 } });
    click(arrow('right'));
    expect(onChange).toHaveBeenCalledWith({ x: 3, y: -3 });
    click(arrow('up'));
    expect(onChange).toHaveBeenLastCalledWith({ x: 2, y: -4 });
  });

  test('the arrows are laid out left to right even inside RTL: ◀ on the left, ▶ on the right', () => {
    mountControl();
    const grid = arrow('right').parentElement;
    expect(grid.style.direction).toBe('ltr');
    expect(grid.style.gridTemplateAreas).toBe('". n ." "w . e" ". s ."');
    expect(arrow('right').style.gridArea).toBe('e');
    expect(arrow('left').style.gridArea).toBe('w');
    expect(arrow('right').getAttribute('aria-label')).toBe(MODAL_TEXTS.OFFSET_RIGHT);
  });
});

describe('the status and the reset', () => {
  test('the status describes the position in words', () => {
    expect(describeOffset({ x: 0, y: 0 })).toBe(MODAL_TEXTS.OFFSET_NONE);
    expect(describeOffset({ x: 1, y: -2 })).toBe('2 מ"מ למעלה, 1 מ"מ ימינה');
    expect(describeOffset({ x: -3, y: 4 })).toBe('4 מ"מ למטה, 3 מ"מ שמאלה');
    expect(describeOffset(undefined)).toBe(MODAL_TEXTS.OFFSET_NONE);
  });

  test('the status is shown under the arrows', () => {
    mountControl({ value: { x: 1, y: -2 } });
    expect(container.querySelector('[data-offset-status]').textContent).toBe('2 מ"מ למעלה, 1 מ"מ ימינה');
  });

  test('reset goes back to the regular place, and is off when already there', () => {
    let onChange = mountControl({ value: { x: 5, y: 1 } });
    click(resetButton());
    expect(onChange).toHaveBeenCalledWith({ x: 0, y: 0 });
    onChange = mountControl({ value: { x: 0, y: 0 } });
    expect(resetButton().disabled).toBe(true);
  });

  test('when the layout stopped the text at a limit, it says so', () => {
    mountControl({ value: { x: 0, y: -30 }, applied: { x: 0, y: -12 } });
    expect(container.textContent).toContain(MODAL_TEXTS.OFFSET_AT_LIMIT);
    mountControl({ value: { x: 0, y: -3 }, applied: { x: 0, y: -3 } });
    expect(container.textContent).not.toContain(MODAL_TEXTS.OFFSET_AT_LIMIT);
  });
});
