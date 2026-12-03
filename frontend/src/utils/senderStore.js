// המקום היחיד שטוען ושומר את פרטי השולחים - לכל מוצר שמדפיס שולח (מעטפות, הזמנות), כך
// ששניהם תמיד רואים את אותם שולחים. היום ב-localStorage, בנפרד לכל משתמשת (לפי טלפון, כמו
// records-${phone} ב-DashboardPage), ולא מתאפסים לעולם. כשהשולחים יישמרו בשרת אצל
// המשתמשת, מחליפים רק את הקובץ הזה.
// כל גישה עטופה ב-try/catch - אחסון חסום, מלא או ערך פגום לא יכולים לשבור את ההדפסה
import { MAX_SENDERS, SENDER_FIELDS, createEmptySender } from './envelopeFormats';

function getSendersStorageKey() {
  let phone = '';
  try {
    phone = JSON.parse(sessionStorage.getItem('user') || 'null')?.phone ?? '';
  } catch {
    phone = '';
  }
  // השם ההיסטורי של המפתח נשמר, כדי ששולחים שכבר נשמרו לא יאבדו
  return `envelopeSenders-${phone || 'guest'}`;
}

function sanitizeSender(raw) {
  const sender = createEmptySender();
  SENDER_FIELDS.forEach((field) => {
    if (typeof raw?.[field] === 'string') sender[field] = raw[field];
  });
  return sender;
}

export function loadSavedSenders() {
  try {
    const parsed = JSON.parse(localStorage.getItem(getSendersStorageKey()) || 'null');
    const senders = Array.isArray(parsed) ? parsed.slice(0, MAX_SENDERS).map(sanitizeSender) : [];
    return senders.length > 0 ? senders : [createEmptySender()];
  } catch {
    return [createEmptySender()];
  }
}

export function saveSenders(senders) {
  try {
    localStorage.setItem(getSendersStorageKey(), JSON.stringify(senders));
  } catch (err) {
    console.error('שמירת פרטי השולח בדפדפן נכשלה:', err);
  }
}
