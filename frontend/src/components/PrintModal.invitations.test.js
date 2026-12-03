// חלון ההדפסה עם "הזמנות (ללא מעטפה)": המקום ברשימת הסוגים, שלב 2 של ההזמנה, מה שנשלח לעמוד
// ההזמנות, סדר ה-fallback של בחירות הכתב, והשולחים המשותפים עם המעטפות
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import PrintModal from './PrintModal';
import api from '../services/api';
import { MODAL_TEXTS } from '../pages/HardCodePage';
import { createEmptySender } from '../utils/envelopeFormats';

jest.mock('../services/api', () => {
  const actual = jest.requireActual('../services/api').default;
  return {
    __esModule: true,
    default: {
      ...actual,
      updateLabelPrintSettings: jest.fn(() => Promise.resolve()),
      updateEnvelopePrintSettings: jest.fn(() => Promise.resolve()),
    },
  };
});

global.IS_REACT_ACT_ENVIRONMENT = true;

const PHONE = '0500000000';
const ROWS = [{ id: 1, man: 'ישראל', woman: 'שרה', lastName: 'ישראלי', street: 'הרצל', houseNo: '1', city: 'ירושלים' }];
const sender = { ...createEmptySender(), name: 'כהן', street: 'הרצל', houseNo: '12', city: 'ירושלים' };
const SENDERS_KEY = `envelopeSenders-${PHONE}`;

let container;
let root;
let navigation;

function NavigationTarget() {
  const location = useLocation();
  navigation = { pathname: location.pathname, state: location.state };
  return null;
}

function setup({ user = {}, senders = null } = {}) {
  sessionStorage.setItem('user', JSON.stringify({ phone: PHONE, ...user }));
  if (senders) localStorage.setItem(SENDERS_KEY, JSON.stringify(senders));
  // eslint-disable-next-line testing-library/no-unnecessary-act
  act(() => root.render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<PrintModal open onClose={() => {}} selectedRows={[]} records={ROWS} />} />
        <Route path="*" element={<NavigationTarget />} />
      </Routes>
    </MemoryRouter>,
  ));
}

const body = () => document.body;
const typeInput = (type) => body().querySelector(`input[type="radio"][value="${type}"]`);
const chooseType = (type) => act(() => typeInput(type).click());
const button = (text) => [...body().querySelectorAll('button')].find((b) => b.textContent.trim() === text);
const clickButton = (text) => act(() => button(text).click());
const labelled = (text) => {
  const label = [...body().querySelectorAll('label')].find((l) => l.textContent.trim() === text);
  return label && document.getElementById(label.htmlFor);
};
function typeInto(input, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
const openInvitations = () => {
  chooseType('invitations');
  clickButton(MODAL_TEXTS.BUTTON_NEXT);
};

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  navigation = null;
  jest.clearAllMocks();
  container = document.createElement('div');
  body().appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  body().innerHTML = '';
});

describe('the type list', () => {
  test('"הזמנות (ללא מעטפה)" comes right after "מעטפות", and lists after it', () => {
    setup();
    const values = [...typeInput('labels').closest('[role="radiogroup"]').querySelectorAll('input[type="radio"]')].map((input) => input.value);
    expect(values).toEqual(['labels', 'distributionLabels', 'envelopes', 'invitations', 'lists']);
    expect(typeInput('invitations').closest('label').textContent).toBe(MODAL_TEXTS.INVITATIONS_OPTION);
  });
});

describe('step 2 of the invitation', () => {
  test('its own title, settings and preview, with the shared font settings and letter spacing', () => {
    setup();
    openInvitations();
    expect(body().textContent).toContain(MODAL_TEXTS.INVITATION_STEP_2_TITLE);
    expect(body().querySelector('[data-invitation-settings]')).not.toBeNull();
    expect(body().textContent).toContain(MODAL_TEXTS.INVITATION_PREVIEW_OPEN);
    expect(body().textContent).toContain(MODAL_TEXTS.LETTER_SPACING_INPUT_LABEL);
    expect(body().textContent).toContain(MODAL_TEXTS.FONT_SIZE_INPUT_LABEL);
    // שלושת החלקים מסומנים בתצוגה
    const captions = [...body().querySelectorAll('svg.envelope-guides text')].map((node) => node.textContent);
    expect(captions).toEqual(expect.arrayContaining(['לשונית', 'חזית (כתובת הנמען)', 'חלק מתקפל פנימה']));
  });

  test('a tab taller than the invitation disables preview and print', () => {
    setup();
    openInvitations();
    expect(button(MODAL_TEXTS.BUTTON_PRINT).disabled).toBe(false);
    typeInto(body().querySelector('#invitation-tab-height'), '500');
    expect(button(MODAL_TEXTS.BUTTON_PRINT).disabled).toBe(true);
    expect(button(MODAL_TEXTS.BUTTON_PREVIEW).disabled).toBe(true);
  });

  test('an arrow moves the recipient in the preview settings', () => {
    setup();
    openInvitations();
    act(() => body().querySelector('[data-offset-control="recipient"] [data-offset-arrow="up"]').click());
    expect(body().querySelector('[data-offset-control="recipient"] [data-offset-status]').textContent).toBe('1 מ"מ למעלה');
  });
});

describe('what is sent to the invitation page', () => {
  test('preview goes to /print-invitations with the invitation settings, and does not touch the envelope choices', () => {
    setup();
    openInvitations();
    act(() => body().querySelector('[data-offset-control="recipient"] [data-offset-arrow="right"]').click());
    clickButton(MODAL_TEXTS.BUTTON_PREVIEW);
    expect(navigation.pathname).toBe('/print-invitations');
    expect(navigation.state.invitationSettings.recipientOffset).toEqual({ x: 1, y: 0 });
    expect(navigation.state.envelopeSettings).toBeUndefined();
    expect(navigation.state.autoPrint).toBe(false);
    expect(api.updateEnvelopePrintSettings).not.toHaveBeenCalled();
    expect(api.updateLabelPrintSettings).not.toHaveBeenCalled();
  });

  test('print goes to the same page with autoPrint', () => {
    setup();
    openInvitations();
    clickButton(MODAL_TEXTS.BUTTON_PRINT);
    expect(navigation.pathname).toBe('/print-invitations');
    expect(navigation.state.autoPrint).toBe(true);
  });

  test('font choices come from the envelopes first, then from the labels', () => {
    setup({
      user: {
        envelopePrintSettings: JSON.stringify({ letterSpacing: 'wider', fontScale: 130 }),
        labelPrintSettings: JSON.stringify({ letterSpacing: 'normal', fontScale: 90, printer: 'office', deliveryMethod: 'pickup' }),
      },
    });
    openInvitations();
    clickButton(MODAL_TEXTS.BUTTON_PREVIEW);
    expect(navigation.state.letterSpacing).toBe('wider');
    expect(navigation.state.fontScale).toBe(130);
    expect(navigation.state.printer).toBe('office');
    expect(navigation.state.deliveryMethod).toBe('pickup');
  });
});

describe('senders are shared with the envelopes', () => {
  test('the saved senders are the invitation senders', () => {
    setup({ senders: [sender] });
    openInvitations();
    clickButton(MODAL_TEXTS.BUTTON_PREVIEW);
    expect(navigation.state.invitationSettings.senders).toEqual([sender]);
  });

  test('a sender typed in the invitation is saved in the same place and shows in the envelopes', () => {
    setup({ senders: [sender] });
    openInvitations();
    const printSender = [...body().querySelectorAll('input[type="checkbox"]')]
      .find((input) => input.closest('label')?.textContent === MODAL_TEXTS.ENVELOPE_PRINT_SENDER);
    act(() => printSender.click());
    typeInto(labelled(MODAL_TEXTS.ENVELOPE_SENDER_NAME), 'לוי');
    expect(JSON.parse(localStorage.getItem(SENDERS_KEY))[0].name).toBe('לוי');

    clickButton(MODAL_TEXTS.BUTTON_BACK);
    chooseType('envelopes');
    clickButton(MODAL_TEXTS.BUTTON_NEXT);
    clickButton(MODAL_TEXTS.BUTTON_PREVIEW);
    expect(navigation.state.envelopeSettings.senders[0].name).toBe('לוי');
  });
});
