import { act } from 'react';
import { createRoot } from 'react-dom/client';
import InvitationSettingsStep from './InvitationSettingsStep';
import { EnvelopeNotices } from './EnvelopePreview';
import { MODAL_TEXTS } from '../pages/HardCodePage';
import { createEmptySender, createDefaultEnvelopeSettings } from '../utils/envelopeFormats';
import { buildEnvelopeLayout } from '../utils/envelopeLayout';
import { INVITATION_SIZES, createDefaultInvitationSettings } from '../utils/invitationFormats';
import { buildInvitationLayout } from '../utils/invitationLayout';

global.IS_REACT_ACT_ENVIRONMENT = true;

const sender = { ...createEmptySender(), name: 'כהן', street: 'הרצל', city: 'ירושלים' };
const textStyle = { fontType: 'heebo', fontScale: 100, fontWeight: 'bold' };
const settings = (overrides = {}) => ({ ...createDefaultInvitationSettings(), senders: [sender], ...overrides });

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

function render(element) {
  // eslint-disable-next-line testing-library/no-unnecessary-act
  act(() => root.render(element));
}

function mountStep(value, extra = {}) {
  const onChange = jest.fn();
  render(<InvitationSettingsStep settings={value} onChange={onChange} {...extra} />);
  return onChange;
}

const text = () => container.textContent;
const field = (id) => container.querySelector(`#${id}`);
const click = (element) => act(() => element.dispatchEvent(new MouseEvent('click', { bubbles: true })));
const typeInto = (input, value) => act(() => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
});

describe('the invitation structure', () => {
  test('two sections, and the tab is always there - even without a sender', () => {
    mountStep(settings({ printSender: false }));
    expect(text()).toContain(MODAL_TEXTS.INVITATION_STRUCTURE_TITLE);
    expect(text()).toContain(MODAL_TEXTS.INVITATION_SENDER_TITLE);
    expect(field('invitation-tab-height')).not.toBeNull();
    expect(text()).toContain(MODAL_TEXTS.INVITATION_TAB_SHAPE);
    expect(field('invitation-inner-height')).not.toBeNull();
    expect(container.querySelector('[data-offset-control="sender"]')).toBeNull();
  });

  test('the open sheet size is shown, from the folded size, the tab and the inner panel', () => {
    const { widthMm, heightMm, defaultFlapDepthMm } = INVITATION_SIZES[0];
    mountStep(settings());
    expect(container.querySelector('[data-open-sheet-size]').textContent)
      .toBe(MODAL_TEXTS.INVITATION_OPEN_SIZE(widthMm, defaultFlapDepthMm + 2 * heightMm));
  });

  test('a long open sheet gets the warning, a regular one does not', () => {
    mountStep(settings());
    expect(text()).not.toContain(MODAL_TEXTS.INVITATION_LONG_SHEET);
    mountStep(settings({ sizeId: 'custom', customSize: { widthMm: 200, heightMm: 160 }, flapDepthMm: 50 }));
    expect(text()).toContain(MODAL_TEXTS.INVITATION_LONG_SHEET);
  });

  test('a tab or an inner panel taller than the folded invitation is an error under its field', () => {
    mountStep(settings({ flapDepthMm: 500, firstPanelMm: 500 }));
    expect(text()).toContain(MODAL_TEXTS.INVITATION_TAB_HEIGHT_INVALID);
    expect(text()).toContain(MODAL_TEXTS.INVITATION_INNER_HEIGHT_INVALID);
  });

  test('the fields that are not obvious have a fixed help text and an ⓘ', () => {
    mountStep(settings());
    expect(text()).toContain(MODAL_TEXTS.INVITATION_TAB_HEIGHT_HELP);
    expect(text()).toContain(MODAL_TEXTS.INVITATION_INNER_HEIGHT_HELP);
    const hints = Array.from(container.querySelectorAll('[data-info-hint]')).map((node) => node.getAttribute('aria-label'));
    expect(hints).toEqual(expect.arrayContaining([MODAL_TEXTS.INVITATION_TAB_HEIGHT_INFO, MODAL_TEXTS.INVITATION_INNER_HEIGHT_INFO]));
  });

  test('typing a tab height updates the settings as a number, and clearing the inner panel means "as the front"', () => {
    const onChange = mountStep(settings({ firstPanelMm: 120 }));
    typeInto(field('invitation-tab-height'), '35');
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ flapDepthMm: 35 }));
    typeInto(field('invitation-inner-height'), '');
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ firstPanelMm: null }));
  });

  test('a portrait custom size is an error, without the swap button of the envelope', () => {
    mountStep(settings({ sizeId: 'custom', customSize: { widthMm: 130, heightMm: 180 } }));
    expect(text()).toContain(MODAL_TEXTS.INVITATION_SIZE_ERRORS.swapped);
    expect(text()).not.toContain(MODAL_TEXTS.ENVELOPE_SWAP_SIZE);
  });
});

describe('the sender', () => {
  test('placement, details and position appear only when printing a sender', () => {
    mountStep(settings({ printSender: true, senderPlacement: 'openFlap' }));
    expect(text()).toContain(MODAL_TEXTS.INVITATION_PLACEMENT_FLAP);
    expect(text()).toContain(MODAL_TEXTS.ENVELOPE_SENDER_NAME);
    expect(container.querySelector('[data-offset-control="sender"]')).not.toBeNull();
    expect(text()).not.toContain(MODAL_TEXTS.ENVELOPE_CORNER_SIDE);
  });

  test('in the corner the side can be chosen, like in the envelope', () => {
    mountStep(settings({ printSender: true, senderPlacement: 'frontCorner' }));
    expect(text()).toContain(MODAL_TEXTS.ENVELOPE_CORNER_SIDE);
  });

  test('only for a sender on the tab: a note that the arrows follow the folded invitation', () => {
    mountStep(settings({ printSender: true, senderPlacement: 'openFlap' }));
    expect(container.querySelector('[data-offset-control="sender"] [data-offset-note]').textContent)
      .toBe(MODAL_TEXTS.INVITATION_FLAP_SENDER_DIRECTION_NOTE);
    expect(container.querySelector('[data-offset-control="recipient"] [data-offset-note]')).toBeNull();
    mountStep(settings({ printSender: true, senderPlacement: 'frontCorner' }));
    expect(container.querySelector('[data-offset-note]')).toBeNull();
  });

  test('the placement on the tab says "the back of the invitation", not of the envelope', () => {
    mountStep(settings({ printSender: true }));
    expect(text()).toContain(MODAL_TEXTS.INVITATION_PLACEMENT_FLAP);
    expect(text()).not.toContain(MODAL_TEXTS.ENVELOPE_PLACEMENT_FLAP);
  });
});

describe('the position arrows are wired to the settings', () => {
  test('▶ of the recipient moves the recipient right, ▲ of the sender moves the sender up', () => {
    const onChange = mountStep(settings({ printSender: true, recipientOffset: { x: 0, y: 0 }, senderOffset: { x: 0, y: 0 } }));
    click(container.querySelector('[data-offset-control="recipient"] [data-offset-arrow="right"]'));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ recipientOffset: { x: 1, y: 0 } }));
    click(container.querySelector('[data-offset-control="sender"] [data-offset-arrow="up"]'));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ senderOffset: { x: 0, y: -1 } }));
  });
});

describe('overlap of a corner sender and the recipient', () => {
  const corner = (overrides = {}) => settings({ printSender: true, senderPlacement: 'frontCorner', ...overrides });

  test('moving the recipient up into the corner sender is reported; without moving it is not', () => {
    expect(buildInvitationLayout(corner(), textStyle).textOverlap).toBe(false);
    expect(buildInvitationLayout(corner({ recipientOffset: { x: 0, y: -40 } }), textStyle).textOverlap).toBe(true);
    expect(buildInvitationLayout(corner({ senderOffset: { x: 0, y: 40 } }), textStyle).textOverlap).toBe(true);
  });

  test('a sender on the tab never overlaps the recipient', () => {
    const onTab = settings({ printSender: true, senderPlacement: 'openFlap', recipientOffset: { x: 0, y: -40 } });
    expect(buildInvitationLayout(onTab, textStyle).textOverlap).toBe(false);
  });

  test('the warning is shown with the overflow warnings, and an envelope never shows it', () => {
    render(<EnvelopeNotices layout={buildInvitationLayout(corner({ recipientOffset: { x: 0, y: -40 } }), textStyle)} />);
    expect(text()).toContain(MODAL_TEXTS.INVITATION_TEXT_OVERLAP);
    render(<EnvelopeNotices layout={buildInvitationLayout(corner(), textStyle)} />);
    expect(text()).not.toContain(MODAL_TEXTS.INVITATION_TEXT_OVERLAP);
    const envelope = { ...createDefaultEnvelopeSettings(), printSender: true, senderPlacement: 'frontCorner', senders: [sender] };
    render(<EnvelopeNotices layout={buildEnvelopeLayout(envelope, textStyle)} />);
    expect(text()).not.toContain(MODAL_TEXTS.INVITATION_TEXT_OVERLAP);
  });
});
