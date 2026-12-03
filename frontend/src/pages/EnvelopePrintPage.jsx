// src/pages/EnvelopePrintPage.jsx
// עמוד התצוגה וההדפסה של המעטפות: FoldedPrintPage עם מה שייחודי למעטפה
import FoldedPrintPage from './FoldedPrintPage';
import { buildEnvelopeLayout } from '../utils/envelopeLayout';
import { getSenderMode } from '../utils/envelopeFormats';
import { loadInitialEnvelopeSettings, saveEnvelopeSettingsForReturn } from '../utils/envelopePrintSettings';
import { MODAL_TEXTS } from './HardCodePage';

const ENVELOPE_PRODUCT = {
  printType: 'envelopes',
  stateKey: 'envelopeSettings',
  loadSettings: () => loadInitialEnvelopeSettings(),
  saveSettingsForReturn: saveEnvelopeSettingsForReturn,
  buildLayout: buildEnvelopeLayout,
  showBarcodes: true,
  hint: (pass, settings) => MODAL_TEXTS.ENVELOPE_PRINT_HINT(pass.pageWidthMm, pass.pageHeightMm, getSenderMode(settings)),
  texts: {
    printButton: MODAL_TEXTS.ENVELOPE_PRINT_BUTTON,
    nothingToPrint: MODAL_TEXTS.ENVELOPE_NOTHING_TO_PRINT,
  },
};

export default function EnvelopePrintPage() {
  return <FoldedPrintPage product={ENVELOPE_PRODUCT} />;
}
