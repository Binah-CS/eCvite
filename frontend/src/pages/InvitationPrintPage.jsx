// src/pages/InvitationPrintPage.jsx
// עמוד התצוגה וההדפסה של הזמנות (ללא מעטפה): FoldedPrintPage עם מה שייחודי להזמנה. גודל הדף
// בהדפסה הוא הדף הפתוח (pass.pageWidthMm × pass.pageHeightMm, ר' buildInvitationLayout)
import FoldedPrintPage from './FoldedPrintPage';
import { buildInvitationLayout } from '../utils/invitationLayout';
import { isLongSheet } from '../utils/invitationFormats';
import { loadInitialInvitationSettings, saveInvitationSettingsForReturn } from '../utils/invitationPrintSettings';
import { loadEnvelopePrintSettings, loadInvitationPrintSettings } from '../utils/labelPrintSettings';
import { INVITATION_NOTICE_TEXTS, INVITATION_PREVIEW_CAPTIONS } from '../components/invitationTexts';
import { MODAL_TEXTS } from './HardCodePage';

const INVITATION_PRODUCT = {
  printType: 'invitations',
  stateKey: 'invitationSettings',
  // כניסה ישירה לעמוד: ההגדרות השמורות של ההזמנות, ובלעדיהן בחירות השולח מהמעטפות
  loadSettings: () => loadInitialInvitationSettings({
    saved: loadInvitationPrintSettings().invitation,
    savedEnvelope: loadEnvelopePrintSettings().envelope,
  }),
  saveSettingsForReturn: saveInvitationSettingsForReturn,
  buildLayout: buildInvitationLayout,
  showBarcodes: true,
  hint: (pass) => MODAL_TEXTS.INVITATION_PRINT_HINT(pass.pageWidthMm, pass.pageHeightMm),
  texts: {
    printButton: MODAL_TEXTS.INVITATION_PRINT_BUTTON,
    nothingToPrint: MODAL_TEXTS.INVITATION_NOTHING_TO_PRINT,
  },
  previewCaptions: INVITATION_PREVIEW_CAPTIONS,
  noticeTexts: INVITATION_NOTICE_TEXTS,
  extraNotices: (layout) => (isLongSheet(layout.sheet) ? [MODAL_TEXTS.INVITATION_LONG_SHEET] : []),
};

export default function InvitationPrintPage() {
  return <FoldedPrintPage product={INVITATION_PRODUCT} />;
}
