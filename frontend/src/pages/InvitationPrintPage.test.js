// עמוד ההדפסה של ההזמנות: גודל הדף הוא הדף הפתוח, והטקסטים (כפתור, הנחיה, כיתובים, הודעות)
// מדברים על הזמנה ולא על מעטפה
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import InvitationPrintPage from './InvitationPrintPage';
import { MODAL_TEXTS } from './HardCodePage';
import { EnvelopeNotices } from '../components/EnvelopePreview';
import { INVITATION_NOTICE_TEXTS } from '../components/invitationTexts';
import { INVITATION_SIZES, createDefaultInvitationSettings } from '../utils/invitationFormats';
import { buildInvitationLayout } from '../utils/invitationLayout';

global.IS_REACT_ACT_ENVIRONMENT = true;

const ROWS = [{ id: 1, man: 'ישראל', woman: 'שרה', lastName: 'ישראלי', street: 'הרצל', houseNo: '1', city: 'ירושלים' }];
const { widthMm: W, heightMm: H, defaultFlapDepthMm: TAB } = INVITATION_SIZES[0];

let container;
let root;

beforeEach(() => {
  sessionStorage.clear();
  sessionStorage.setItem('user', JSON.stringify({ phone: '0500000000' }));
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function open(invitationSettings = createDefaultInvitationSettings()) {
  // eslint-disable-next-line testing-library/no-unnecessary-act
  act(() => root.render(
    <MemoryRouter initialEntries={[{ pathname: '/print-invitations', state: { selectedItems: ROWS, invitationSettings, fontType: 'heebo' } }]}>
      <InvitationPrintPage />
    </MemoryRouter>,
  ));
}

const text = () => container.textContent;

test('the printed page is the open sheet: tab, front and inner panel', () => {
  open();
  const style = container.querySelector('style').textContent;
  expect(style).toContain(`size: ${W}mm ${TAB + 2 * H}mm`);
  expect(text()).toContain(MODAL_TEXTS.INVITATION_PRINT_HINT(W, TAB + 2 * H));
});

test('the button, the hint and the preview talk about invitations, not envelopes', () => {
  open();
  expect(text()).toContain(MODAL_TEXTS.INVITATION_PRINT_BUTTON);
  expect(text()).toContain(MODAL_TEXTS.INVITATION_PREVIEW_OPEN);
  expect(text()).not.toMatch(/מעטפ/);
});

test('a long open sheet is warned about, a regular one is not', () => {
  open();
  expect(text()).not.toContain(MODAL_TEXTS.INVITATION_LONG_SHEET);
  // MemoryRouter קורא את initialEntries רק בטעינה הראשונה, ולכן העמוד נטען מחדש
  act(() => root.unmount());
  root = createRoot(container);
  open({ ...createDefaultInvitationSettings(), sizeId: 'custom', customSize: { widthMm: 200, heightMm: 160 }, flapDepthMm: 50 });
  expect(text()).toContain(MODAL_TEXTS.INVITATION_LONG_SHEET);
});

test('nothing to print: the invitation message', () => {
  open({ ...createDefaultInvitationSettings(), flapDepthMm: 500 });
  expect(text()).toContain(MODAL_TEXTS.INVITATION_NOTHING_TO_PRINT);
});

describe('overflow notices with the invitation texts', () => {
  const layout = buildInvitationLayout({ ...createDefaultInvitationSettings(), printSender: true, senderPlacement: 'openFlap' }, { fontType: 'heebo' });

  function notices(overflow) {
    // eslint-disable-next-line testing-library/no-unnecessary-act
    act(() => root.render(<EnvelopeNotices layout={layout} overflow={overflow} countRecipients texts={INVITATION_NOTICE_TEXTS} />));
    return text();
  }

  test('the recipient overflow counts invitations', () => {
    expect(notices({ sender: false, recipients: 1 })).toBe(MODAL_TEXTS.INVITATION_RECIPIENT_OVERFLOW(1));
    expect(notices({ sender: false, recipients: 3 })).toContain('ב-3 הזמנות');
  });

  test('the sender overflow on the tab talks about the tab height, not the flap depth of an envelope', () => {
    expect(notices({ sender: true, recipients: 0 })).toBe(MODAL_TEXTS.INVITATION_SENDER_OVERFLOW);
  });

  test('no invitation notice mentions envelopes', () => {
    [MODAL_TEXTS.INVITATION_RECIPIENT_OVERFLOW(null), MODAL_TEXTS.INVITATION_RECIPIENT_OVERFLOW(2), ...Object.values(INVITATION_NOTICE_TEXTS)
      .filter((value) => typeof value === 'string')].forEach((message) => expect(message).not.toMatch(/מעטפ/));
  });
});
