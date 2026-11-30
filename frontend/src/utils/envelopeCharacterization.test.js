// טסט אפיון: מקבע את הפלט המלא של המעטפות - הפריסה, טווח הכתב, הציור, התצוגה, חלון ההגדרות
// ועמוד ההדפסה - על מטריצה של מצבים. נוצר לפני הריפקטור שמכין את ההזמנות, וכל שינוי בו
// (אפילו מספר אחד) אומר שהתנהגות המעטפות השתנתה
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import EnvelopeSheet from '../components/EnvelopeSheet';
import EnvelopePreview from '../components/EnvelopePreview';
import EnvelopeSettingsStep from '../components/EnvelopeSettingsStep';
import EnvelopePrintPage from '../pages/EnvelopePrintPage';
import {
  buildEnvelopeLayout,
  getEffectiveEnvelopeFontScale,
  getEnvelopeFontScaleRange,
  getMaxSenders,
  isEnvelopeSettingsReady,
} from './envelopeLayout';
import {
  createDefaultEnvelopeSettings,
  createEmptySender,
  getCustomSizeError,
  resolveEnvelopeDimensions,
} from './envelopeFormats';
import { resolveInitialChoices } from './printChoices';

global.IS_REACT_ACT_ENVIRONMENT = true;

const hebrewRow = { id: 1, man: 'ישראל', woman: 'שרה', lastName: 'ישראלי', street: 'הרצל', houseNo: '1', city: 'ירושלים' };
const englishRow = { id: 2, display: 'Mr. John Smith', street: 'Main St', houseNo: '5', city: 'London', country: 'England' };
const heSender = { ...createEmptySender(), name: 'כהן', street: 'הרצל', houseNo: '12', city: 'ירושלים', zip: '9100001', country: 'ישראל' };
const enSender = { ...createEmptySender(), name: 'Cohen', street: 'Main St', houseNo: '5', city: 'London' };
const textOptions = {
  englishSalutation: 'Dear', emptyLineWhenNoAddress: true, greetingShow: true, greetingSeparateLine: true, greetingAlign: 'right',
};
const printAll = () => true;

const SIZES = [
  { sizeId: 'a7' },
  { sizeId: 'c6' },
  { sizeId: 'custom', customSize: { widthMm: 220, heightMm: 110 } },
  { sizeId: 'custom', customSize: { widthMm: 115, heightMm: 82 } },
];
const PLACEMENTS = [
  { printSender: false },
  { printSender: true, senderPlacement: 'openFlap', flapShape: 'straight', flapDepthMm: 40 },
  { printSender: true, senderPlacement: 'openFlap', flapShape: 'straight', flapDepthMm: 18 },
  { printSender: true, senderPlacement: 'openFlap', flapShape: 'triangular', flapDepthMm: 45 },
  { printSender: true, senderPlacement: 'frontCorner', cornerSide: 'auto' },
  { printSender: true, senderPlacement: 'frontCorner', cornerSide: 'left' },
];
const SENDERS = [[heSender], [heSender, enSender]];
const STYLES = [
  { fontType: 'heebo', englishFontType: '', fontScale: 100, fontWeight: 'bold', letterSpacing: 'normal' },
  { fontType: 'heebo', englishFontType: 'dancing-script', fontScale: 160, fontWeight: 'regular', letterSpacing: 'wider' },
];
const LINE_SETS = [undefined, { nameLines: 2, detailLines: 2 }, { nameLines: 2, detailLines: 9 }];

function cases() {
  const result = [];
  SIZES.forEach((size) => PLACEMENTS.forEach((placement) => SENDERS.forEach((senders) => {
    result.push({ ...createDefaultEnvelopeSettings(), ...size, ...placement, senders });
  })));
  return result;
}

describe('envelope behavior is fixed', () => {
  test('layouts, font ranges and readiness for every combination', () => {
    const out = cases().map((settings) => ({
      settings: { ...settings, senders: settings.senders.length },
      dimensions: resolveEnvelopeDimensions(settings),
      ready: isEnvelopeSettingsReady(settings),
      maxSenders: getMaxSenders(settings),
      ranges: LINE_SETS.map((lines) => getEnvelopeFontScaleRange(settings, lines)),
      effective: LINE_SETS.map((lines) => getEffectiveEnvelopeFontScale(130, settings, lines)),
      layouts: [[0, 'he', 0], [1, 'en', 2], [0, 'en', 1], [1, 'he', 1]].map(([style, recipientLanguage, lines]) => (
        buildEnvelopeLayout(settings, STYLES[style], { recipientLanguage, recipientLines: LINE_SETS[lines], runRecipientLines: LINE_SETS[2] })
      )),
    }));
    // שורה אחת לכל מצב, כדי שהקובץ יישאר קטן
    expect(out.map((entry) => JSON.stringify(entry))).toMatchSnapshot();
  });

  test('invalid inputs', () => {
    const base = createDefaultEnvelopeSettings();
    const inputs = [
      { ...base, sizeId: 'custom', customSize: { widthMm: '', heightMm: 100 } },
      { ...base, sizeId: 'custom', customSize: { widthMm: 100, heightMm: 150 } },
      { ...base, sizeId: 'custom', customSize: { widthMm: 90, heightMm: 300 } },
      { ...base, sizeId: 'custom', customSize: { widthMm: 100, heightMm: 70 } },
      { ...base, sizeId: 'custom', customSize: { widthMm: 400, heightMm: 200 } },
      { ...base, sizeId: 'custom', customSize: { widthMm: '200', heightMm: '120' } },
      { ...base, sizeId: 'nope' },
      { ...base, printSender: true, senderPlacement: 'openFlap', flapDepthMm: 500, senders: [heSender] },
      { ...base, printSender: true, senderPlacement: 'openFlap', flapDepthMm: '30', senders: [heSender] },
      { ...base, printSender: true, senderPlacement: 'weird', senders: [heSender] },
      { ...base, printSender: true, senderPlacement: 'openFlap', senders: [createEmptySender()] },
    ];
    expect(inputs.map((settings) => ({
      error: getCustomSizeError(settings.customSize),
      dimensions: resolveEnvelopeDimensions(settings),
      ready: isEnvelopeSettingsReady(settings),
      range: getEnvelopeFontScaleRange(settings),
      layout: buildEnvelopeLayout(settings, STYLES[0]),
    }))).toMatchSnapshot();
  });

  test('shared print choices', () => {
    const session = { savedFontType: 'heebo', savedLetterSpacing: 'bad' };
    expect([
      resolveInitialChoices(),
      resolveInitialChoices({ primary: { fontScale: 120, printer: 'office' }, fallback: { letterSpacing: 'wider', fontWeight: 'bold' } }),
      resolveInitialChoices({ session: (key) => session[key] ?? null, primary: { greetingAlign: 'left' }, fallback: { greetingAlign: 'right' } }),
      resolveInitialChoices({ primary: {}, fallback: { printer: 'printer1', englishSalutation: 'x'.repeat(80) } }),
    ]).toMatchSnapshot();
  });
});

describe('envelope rendering is fixed', () => {
  let container;
  let root;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function html(element) {
    // eslint-disable-next-line testing-library/no-unnecessary-act
    act(() => root.render(element));
    return container.innerHTML;
  }

  const sample = () => cases().filter((_, index) => index % 3 === 0);

  test('sheets and previews', () => {
    const out = sample().flatMap((settings) => [hebrewRow, englishRow].map((row) => {
      const layout = buildEnvelopeLayout(settings, STYLES[1], { recipientLanguage: row === englishRow ? 'en' : 'he' });
      if (!layout) return null;
      const sheets = html(
        <>
          {[layout.passes[0], ...(layout.finishedViews ? [layout.finishedViews.front, layout.finishedViews.back] : [])].map((surface, i) => (
            <EnvelopeSheet key={i} surface={surface} row={row} senders={settings.senders} typography={layout.typography} textOptions={textOptions} getPrintFlag={printAll} breakAfter={i === 0} className="x" />
          ))}
        </>,
      );
      const preview = html(
        <EnvelopePreview layout={layout} row={row} senders={settings.senders} textOptions={textOptions} getPrintFlag={printAll} width={260} />,
      );
      return { sheets, preview };
    }));
    out.push(html(<EnvelopePreview layout={null} row={hebrewRow} senders={[]} textOptions={textOptions} getPrintFlag={printAll} width={260} />));
    expect(out).toMatchSnapshot();
  });

  test('settings step', () => {
    const base = createDefaultEnvelopeSettings();
    const variants = [
      base,
      { ...base, sizeId: 'custom', customSize: { widthMm: 100, heightMm: 150 } },
      { ...base, sizeId: 'custom', customSize: { widthMm: 50, heightMm: 40 } },
      { ...base, printSender: true, senderPlacement: 'openFlap', senders: [heSender] },
      { ...base, printSender: true, senderPlacement: 'openFlap', flapDepthMm: 500, senders: [heSender, createEmptySender()] },
      { ...base, printSender: true, senderPlacement: 'openFlap', flapShape: 'triangular', senders: [heSender, enSender] },
      { ...base, printSender: true, senderPlacement: 'frontCorner', cornerSide: 'auto', senders: [heSender] },
      { ...base, printSender: true, senderPlacement: 'frontCorner', cornerSide: 'right', senders: [heSender] },
    ];
    expect(variants.map((settings) => html(<EnvelopeSettingsStep settings={settings} onChange={() => {}} />))).toMatchSnapshot();
  });

  test('print page', () => {
    const base = createDefaultEnvelopeSettings();
    const variants = [
      { ...base },
      { ...base, printSender: true, senderPlacement: 'openFlap', senders: [heSender, enSender] },
      { ...base, sizeId: 'c6', printSender: true, senderPlacement: 'frontCorner', senders: [heSender] },
      { ...base, sizeId: 'custom', customSize: { widthMm: 10, heightMm: 10 } },
    ];
    const out = variants.map((envelopeSettings) => html(
      <MemoryRouter initialEntries={[{ pathname: '/print-envelopes', state: {
        selectedItems: [hebrewRow, englishRow], envelopeSettings, fontType: 'heebo', englishFontType: '', fontScale: 110,
        fontWeight: 'bold', letterSpacing: 'wide', ...textOptions,
      } }]}
      >
        <EnvelopePrintPage />
      </MemoryRouter>,
    ));
    expect(out).toMatchSnapshot();
  });
});
