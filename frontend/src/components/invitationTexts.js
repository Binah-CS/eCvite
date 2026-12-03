// src/components/invitationTexts.js
// הטקסטים שההזמנה (ללא מעטפה) מעבירה לרכיבים המשותפים עם המעטפות: כיתובי התצוגה
// (EnvelopePreview) והודעות הגלישה וההשמטה (EnvelopeNotices). מה שכתוב בהם "מעטפה" מוחלף
// בטקסט של הזמנה; טקסט כללי (חזית, גב, שולח בפינה, לשונית ישרה) נשאר אותו טקסט
import { MODAL_TEXTS } from '../pages/HardCodePage';
import { ENVELOPE_NOTICE_TEXTS, ENVELOPE_PREVIEW_CAPTIONS } from './EnvelopePreview';

export const INVITATION_PREVIEW_CAPTIONS = {
  ...ENVELOPE_PREVIEW_CAPTIONS,
  open: MODAL_TEXTS.INVITATION_PREVIEW_OPEN,
  single: MODAL_TEXTS.INVITATION_PREVIEW_SINGLE,
};

export const INVITATION_NOTICE_TEXTS = {
  ...ENVELOPE_NOTICE_TEXTS,
  senderOverflow: MODAL_TEXTS.INVITATION_SENDER_OVERFLOW,
  recipientOverflow: MODAL_TEXTS.INVITATION_RECIPIENT_OVERFLOW,
};
