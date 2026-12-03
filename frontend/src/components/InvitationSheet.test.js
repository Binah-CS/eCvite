import { act } from 'react';
import { createRoot } from 'react-dom/client';
import EnvelopeSheet from './EnvelopeSheet';
import { buildInvitationLayout } from '../utils/invitationLayout';
import { buildEnvelopeLayout } from '../utils/envelopeLayout';
import { INVITATION_PANEL_CAPTIONS, createDefaultInvitationSettings } from '../utils/invitationFormats';
import { createDefaultEnvelopeSettings } from '../utils/envelopeFormats';

// ההזמנה מצוירת באותו EnvelopeSheet. שמות החלקים נמצאים בתוך ה-SVG של הקווים, שמוסתר בהדפסה
global.IS_REACT_ACT_ENVIRONMENT = true;

const row = { man: 'ישראל', woman: 'שרה', lastName: 'ישראלי', street: 'הרצל', houseNo: '1', city: 'ירושלים' };
const textOptions = {
  englishSalutation: '', emptyLineWhenNoAddress: true, greetingShow: true, greetingSeparateLine: true, greetingAlign: 'center',
};
const textStyle = { fontType: 'heebo', fontScale: 100, fontWeight: 'bold' };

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

function draw(layout) {
  // eslint-disable-next-line testing-library/no-unnecessary-act
  act(() => {
    root.render(
      <EnvelopeSheet surface={layout.passes[0]} row={row} senders={[]} typography={layout.typography} textOptions={textOptions} getPrintFlag={() => true} />,
    );
  });
}

test('the invitation draws the names of its panels inside the guides, which are hidden when printing', () => {
  draw(buildInvitationLayout(createDefaultInvitationSettings(), textStyle));
  const captions = Array.from(container.querySelectorAll('svg.envelope-guides text')).map((node) => node.textContent);
  expect(captions).toEqual([INVITATION_PANEL_CAPTIONS.tab, INVITATION_PANEL_CAPTIONS.front, INVITATION_PANEL_CAPTIONS.inner]);
});

test('an envelope has no panel names', () => {
  draw(buildEnvelopeLayout(createDefaultEnvelopeSettings(), textStyle));
  expect(container.querySelectorAll('svg text')).toHaveLength(0);
});
