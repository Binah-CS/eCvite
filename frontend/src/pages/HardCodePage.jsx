// src/pages/HardCodePage.jsx
import React from 'react';
import {
  MAX_ENVELOPE_HEIGHT_MM,
  MAX_ENVELOPE_WIDTH_MM,
  MIN_ENVELOPE_HEIGHT_MM,
  MIN_ENVELOPE_WIDTH_MM,
} from '../utils/envelopeFormats';

// 🌟 הקבועים החדשים של ה-PrintModal שהוצאנו מה-Hard Code:
export const MODAL_TEXTS = {
  STEP_1_TITLE: "על מה תרצה להדפיס?",
  LABEL_OPTION: "מדבקות",
  DISTRIBUTION_LABELS_OPTION: "מדבקות לחלוקה",
  ENVELOPES_OPTION: "מעטפות",
  INVITATIONS_OPTION: "הזמנות (ללא מעטפה)",
  LISTS_OPTION: "רשימות",
  
  STEP_2_TITLE: "הגדרות הדפסה (מדבקות)",
  FONT_INPUT_LABEL: "כתב לעברית",
  FONT_ENGLISH_INPUT_LABEL: "כתב לאנגלית",
  FONT_ENGLISH_SAME_AS_PRIMARY: "כמו העברית",
  FONT_SIZE_INPUT_LABEL: "גודל כתב",
  FONT_WEIGHT_INPUT_LABEL: "עובי כתב",
  FONT_WEIGHT_REGULAR: "רגיל",
  FONT_WEIGHT_BOLD: "מודגש",
  LETTER_SPACING_INPUT_LABEL: "ריווח אותיות",
  LETTER_SPACING_OPTIONS: { normal: "רגיל", wide: "מרווח", wider: "מרווח מאוד" },
  LETTER_SPACING_UNAVAILABLE: "לא זמין בכתב יד מחובר",
  LETTER_SPACING_NOT_FOR: { he: "לא יחול על כתובות בעברית (כתב יד מחובר)", en: "לא יחול על כתובות באנגלית (כתב יד מחובר)" },
  SIZE_INPUT_LABEL: "בחירת גודל מדבקה",
  PRINTER_INPUT_LABEL: "בחירת מדפסת",
  
  SIZE_STANDARD: "סטנדרטי",
  SIZE_LARGE: "גדול",
  SIZE_LARGE_UNAVAILABLE: "אפשרות גודל מדבקה גדול אינה זמינה כרגע",
  
  PRINTER_HOME: "מדפסת ביתית",
  PRINTER_OFFICE: "מדפסת המשרד",

  DELIVERY_INPUT_LABEL: "אופן קבלת ההדפסה",
  DELIVERY_COURIER: "שליח",
  DELIVERY_PICKUP: "איסוף עצמאי",

  EMPTY_LINE_NO_ADDRESS: "השאר שורה ריקה כשאין כתובת",

  GREETING_SHOW: 'הדפס פנייה ("לכבוד")',
  GREETING_SEPARATE_LINE: "פנייה בשורה נפרדת מעל השם",
  GREETING_ALIGN_LABEL: "מיקום הפנייה",
  GREETING_ALIGN_RIGHT: "ימין",
  GREETING_ALIGN_CENTER: "מרכז",
  GREETING_ALIGN_LEFT: "שמאל",

  ENVELOPE_STEP_2_TITLE: "הגדרות הדפסה (מעטפות)",
  ENVELOPE_SIZE_INPUT_LABEL: "בחירת גודל מעטפה",
  ENVELOPE_SIZE_CUSTOM: "מידות מותאמות אישית",
  ENVELOPE_WIDTH: "רוחב מעטפה",
  ENVELOPE_HEIGHT: "גובה מעטפה",
  ENVELOPE_MM_NOTE: "מידות במילימטרים",
  // לפי הסיבה מ-getCustomSizeError. הלשונית על הצלע הארוכה, ולכן הרוחב לפחות כמו הגובה
  ENVELOPE_SIZE_ERRORS: {
    invalid: "בדקו שהמידות חיוביות.",
    swapped: "נראה שהרוחב והגובה הפוכים. הרוחב הוא הצלע הארוכה, שעליה הלשונית.",
    portrait: "הרוחב צריך להיות גדול מהגובה או שווה לו (הלשונית בצלע הארוכה).",
    tooSmall: `המעטפה קטנה מדי. רוחב לפחות ${MIN_ENVELOPE_WIDTH_MM} מ"מ וגובה לפחות ${MIN_ENVELOPE_HEIGHT_MM} מ"מ.`,
    tooLarge: `המעטפה גדולה מדי. רוחב עד ${MAX_ENVELOPE_WIDTH_MM} מ"מ וגובה עד ${MAX_ENVELOPE_HEIGHT_MM} מ"מ.`,
  },
  ENVELOPE_SWAP_SIZE: "החלפה",
  ENVELOPE_PRINT_SENDER: "הדפס גם את פרטי השולח",
  ENVELOPE_SENDER_PLACEMENT: "מיקום השולח",
  ENVELOPE_PLACEMENT_FLAP: "על הלשונית (גב המעטפה)",
  ENVELOPE_PLACEMENT_CORNER: "בפינה העליונה בחזית",
  ENVELOPE_CORNER_SIDE: "צד",
  ENVELOPE_SIDE_AUTO: "אוטומטי",
  ENVELOPE_SIDE_RIGHT: "ימין",
  ENVELOPE_SIDE_LEFT: "שמאל",
  ENVELOPE_SIDE_AUTO_NOTE: "באוטומטי: נמען בעברית - השולח בימין, נמען באנגלית - השולח בשמאל.",
  ENVELOPE_FLAP_DEPTH: "עומק לשונית (מ\"מ)",
  ENVELOPE_FLAP_DEPTH_INVALID: "עומק הלשונית צריך להיות חיובי ולא גדול מגובה המעטפה.",
  ENVELOPE_FLAP_SHAPE: "צורת לשונית",
  ENVELOPE_FLAP_STRAIGHT: "ישרה",
  ENVELOPE_FLAP_TRIANGULAR: "משולשת",
  ENVELOPE_SENDER_TITLE: (index) => `שולח ${index + 1}`,
  ENVELOPE_SENDER_NAME: "שם",
  ENVELOPE_SENDER_STREET: "רחוב",
  ENVELOPE_SENDER_HOUSE_NO: "מספר בית",
  ENVELOPE_SENDER_CITY: "עיר",
  ENVELOPE_SENDER_ZIP: "מיקוד",
  ENVELOPE_SENDER_COUNTRY: "ארץ",
  ENVELOPE_SENDER_INCOMPLETE: "יש למלא שם, רחוב ועיר.",
  ENVELOPE_ADD_SENDER: "הוספת שולח שני",
  ENVELOPE_REMOVE_SENDER: "הסרה",
  ENVELOPE_SENDER_OVERFLOW: "טקסט השולח לא נכנס בשטח הלשונית. כדאי להקטין את הכתב, להגדיל את עומק הלשונית או לקצר את הכתובת.",
  ENVELOPE_SENDER_CORNER_OVERFLOW: "טקסט השולח לא נכנס בפינה. כדאי להקטין את הכתב או לקצר את הכתובת.",
  // count: בעמוד ההדפסה - בכמה מעטפות. null בחלון ההגדרות, שבו מוצג נמען אחד
  ENVELOPE_RECIPIENT_OVERFLOW: (count) => {
    let where = 'כתובת הנמען';
    if (count === 1) where = 'במעטפה אחת כתובת הנמען';
    else if (count > 1) where = `ב-${count} מעטפות כתובת הנמען`;
    return `${where} לא נכנסת במלואה, בדרך כלל בגלל שורה ארוכה שנשברה. כדאי להקטין את הכתב או לקצר את השורה. ההדפסה אפשרית גם כך.`;
  },
  ENVELOPE_ONE_SENDER_NOTE: "בפינה העליונה מודפס השולח הראשון בלבד. להדפסת שני השולחים, בחרו \"על הלשונית\".",
  ENVELOPE_ONE_SENDER_TRIANGULAR_NOTE: "בלשונית משולשת מודפס השולח הראשון בלבד. להדפסת שני השולחים, בחרו לשונית ישרה.",
  ENVELOPE_PREVIEW_OPEN: "מעטפה פתוחה",
  ENVELOPE_PREVIEW_SINGLE: "מעטפה",
  ENVELOPE_PREVIEW_FRONT: "חזית",
  ENVELOPE_PREVIEW_BACK: "גב",
  ENVELOPE_PREVIEW_INVALID: "אין תצוגה: בדקו את המידות.",
  ENVELOPE_PRINT_BUTTON: "הדפס מעטפות",
  ENVELOPE_PRINT_HINT: (widthMm, heightMm, senderMode) => `גודל הדף: ⁦${widthMm}×${heightMm}⁩ מ"מ. בחלון ההדפסה יש לבחור נייר בגודל הזה, קנה מידה 100% וללא שוליים.${{
    openFlap: ' מזינים את המעטפה כשהחזית בצד שעליו המדפסת מדפיסה, הלשונית פתוחה ונכנסת ראשונה.',
    frontCorner: ' מזינים את המעטפה סגורה, כשהחזית בצד שעליו המדפסת מדפיסה והצד העליון שלה נכנס ראשון.',
  }[senderMode] ?? ''}`,
  ENVELOPE_NOTHING_TO_PRINT: "אין מה להדפיס. חזרי לטבלה ובדקי את הנמענים ואת המידות.",

  // הדפסה על ההזמנה (בלי מעטפה). מה שזהה למעטפה (פרטי השולח, מיקום, צד) - בטקסטים של המעטפה
  INVITATION_STEP_2_TITLE: "הגדרות הדפסה (הזמנות)",
  INVITATION_PREVIEW_OPEN: "הזמנה פתוחה",
  INVITATION_STRUCTURE_TITLE: "מבנה ההזמנה",
  INVITATION_SIZE_INPUT_LABEL: "גודל ההזמנה המקופלת",
  INVITATION_SIZE_CUSTOM: "מידות מותאמות אישית",
  INVITATION_WIDTH: "רוחב ההזמנה המקופלת",
  INVITATION_HEIGHT: "גובה ההזמנה המקופלת",
  INVITATION_MM_NOTE: "מידות במילימטרים, של ההזמנה כשהיא מקופלת",
  INVITATION_SIZE_ERRORS: {
    invalid: "יש להזין רוחב וגובה חיוביים.",
    swapped: "בשלב זה רק הזמנה שוכבת: הרוחב צריך להיות לפחות כמו הגובה.",
    portrait: "בשלב זה רק הזמנה שוכבת: הרוחב צריך להיות לפחות כמו הגובה.",
    tooSmall: `ההזמנה קטנה מדי. רוחב לפחות ${MIN_ENVELOPE_WIDTH_MM} מ"מ וגובה לפחות ${MIN_ENVELOPE_HEIGHT_MM} מ"מ.`,
    tooLarge: `ההזמנה גדולה מדי. רוחב עד ${MAX_ENVELOPE_WIDTH_MM} מ"מ וגובה עד ${MAX_ENVELOPE_HEIGHT_MM} מ"מ.`,
  },
  INVITATION_TAB_HEIGHT: "גובה הלשונית (מ\"מ)",
  INVITATION_TAB_HEIGHT_HELP: "מקו הקיפול ועד קצה הלשונית.",
  INVITATION_TAB_HEIGHT_INFO: "הלשונית היא החלק העליון של הדף הפתוח, שמתקפל מעל הגב וסוגר את ההזמנה. מודדים אותה מקו הקיפול ועד הקצה שלה.",
  INVITATION_TAB_HEIGHT_INVALID: "גובה הלשונית צריך להיות חיובי ולא גדול מגובה ההזמנה המקופלת.",
  INVITATION_TAB_SHAPE: "צורת הלשונית",
  INVITATION_INNER_HEIGHT: "גובה החלק המתקפל פנימה (מ\"מ)",
  INVITATION_INNER_HEIGHT_HELP: "אפשר להשאיר ריק: אז הוא בגובה החזית.",
  INVITATION_INNER_HEIGHT_INFO: "החלק התחתון של הדף הפתוח, שמתקפל אל גב החזית. לפעמים הוא קצר במעט מהחזית, כדי שייכנס בקיפול.",
  INVITATION_INNER_HEIGHT_INVALID: "גובה החלק המתקפל פנימה צריך להיות חיובי ולא גדול מגובה ההזמנה המקופלת.",
  INVITATION_OPEN_SIZE: (widthMm, heightMm) => `גודל הדף הפתוח: ⁦${widthMm}×${heightMm}⁩ מ"מ`,
  INVITATION_LONG_SHEET: "הדף ארוך במיוחד, ודאו שהמדפסת תומכת באורך הזה",
  INVITATION_RECIPIENT_POSITION: "מיקום כתובת הנמען",
  INVITATION_SENDER_POSITION: "מיקום השולח",
  INVITATION_POSITION_INFO: "להתאמה להזמנות עם עיטורים. כל לחיצה מזיזה 1 מ\"מ, בכיוון שבו קוראים את הטקסט בהזמנה המקופלת. הטקסט לא עובר את קווי הקיפול.",
  INVITATION_SENDER_TITLE: "שולח",
  OFFSET_UP: "הזזה למעלה",
  OFFSET_DOWN: "הזזה למטה",
  OFFSET_RIGHT: "הזזה ימינה",
  OFFSET_LEFT: "הזזה שמאלה",
  OFFSET_RESET: "איפוס",
  OFFSET_NONE: "במקום הרגיל",
  OFFSET_STATUS: ({ x, y }) => [
    y < 0 && `${-y} מ"מ למעלה`,
    y > 0 && `${y} מ"מ למטה`,
    x > 0 && `${x} מ"מ ימינה`,
    x < 0 && `${-x} מ"מ שמאלה`,
  ].filter(Boolean).join(', '),
  OFFSET_AT_LIMIT: "הגיע לגבול - הטקסט לא זז יותר בכיוון הזה.",
  INVITATION_TEXT_OVERLAP: "השולח בפינה וכתובת הנמען עלולים לחפוף. כדאי להזיז אחד מהם או להקטין את הכתב.",
  INVITATION_PREVIEW_SINGLE: "הזמנה",
  INVITATION_PLACEMENT_FLAP: "על הלשונית (גב ההזמנה)",
  INVITATION_FLAP_SENDER_DIRECTION_NOTE: "הכיוון לפי ההזמנה המקופלת – ראו תצוגת הגב",
  INVITATION_SENDER_OVERFLOW: "טקסט השולח לא נכנס בשטח הלשונית. כדאי להקטין את הכתב, להגדיל את גובה הלשונית או לקצר את הכתובת.",
  // count: בעמוד ההדפסה - בכמה הזמנות. null בחלון ההגדרות, שבו מוצג נמען אחד
  INVITATION_RECIPIENT_OVERFLOW: (count) => {
    let where = 'כתובת הנמען';
    if (count === 1) where = 'בהזמנה אחת כתובת הנמען';
    else if (count > 1) where = `ב-${count} הזמנות כתובת הנמען`;
    return `${where} לא נכנסת במלואה, בדרך כלל בגלל שורה ארוכה שנשברה. כדאי להקטין את הכתב או לקצר את השורה. ההדפסה אפשרית גם כך.`;
  },
  INVITATION_PRINT_BUTTON: "הדפס הזמנות",
  INVITATION_PRINT_HINT: (widthMm, heightMm) => `גודל הדף: \u2066${widthMm}×${heightMm}\u2069 מ"מ – יש לבחור את הגודל הזה בהגדרות המדפסת. מומלץ להדפיס קודם על דף רגיל ולהשוות להזמנה.`,
  INVITATION_NOTHING_TO_PRINT: "אין מה להדפיס. חזרי לטבלה ובדקי את הנמענים ואת המידות.",

  // ברקוד משלוח (ShipmentBarcode) - משותף לכל מוצר, ולכן בלי "מעטפה"/"הזמנה"
  BARCODE_LOAD_BUTTON: "טעינת ברקודים (coded.csv)",
  BARCODE_CLEAR_BUTTON: "ניקוי ברקודים",
  BARCODE_LOADED_FROM: (fileName, loadedAt) => `ברקודים מהקובץ ${fileName || 'ללא שם'}${loadedAt ? `, נטען ${new Date(loadedAt).toLocaleString('he-IL')}` : ''}.`,
  BARCODE_LOAD_SUMMARY: ({ totalRows, invalid }) => `נטענו ${totalRows} שורות מהקובץ, מתוכן ${invalid} פסולות.`,
  BARCODE_MATCH_SUMMARY: ({ matched, total, withoutBarcode }) => `בהדפסה הנוכחית: ${matched} מתוך ${total} נמענים חוברו לברקוד, ${withoutBarcode} נמענים בלי ברקוד.`,
  BARCODE_INVALID_EXAMPLES: "דוגמאות לשורות פסולות:",
  BARCODE_INVALID_LINE: (line, reason, value) => `שורה ${line}: ${{
    missingKey: 'חסר מפתח',
    invalidBarcode: 'ברקוד לא תקין (12 ספרות, בלי אפס מוביל, ספרת ביקורת)',
    duplicateKey: 'המפתח מופיע יותר מפעם אחת',
  }[reason] ?? reason}${value ? ` (⁦${value}⁩)` : ''}`,
  BARCODE_FILE_ERROR: (error) => ({
    empty: "הקובץ ריק.",
    missingKeyColumn: "בקובץ אין עמודה \"מפתח\" (או hashCode). יש לייצא את הרשימה עם העמודה \"מפתח\" ולהריץ שוב את הקידוד.",
    missingBarcodeColumn: "בקובץ אין עמודה barcode. האם זה הקובץ coded.csv מכלי הקידוד?",
    unreadable: "לא הצלחנו לקרוא את הקובץ.",
  }[error] ?? "לא הצלחנו לקרוא את הקובץ."),
  BARCODE_SAVE_FAILED: "הברקודים נטענו, אבל לא נשמרו בדפדפן - אחרי רענון הדף יהיה צריך לטעון שוב.",
  BARCODE_ADDRESS_CHANGED: (count) => `${count} נמענים — הכתובת השתנתה מאז הקידוד, מומלץ לייצא ולהריץ שוב`,
  BARCODE_NO_ADDRESS_COLUMNS: "לא נמצאו עמודות כתובת בקובץ — הברקוד יודפס, בלי שורת קוד הכתובת.",
  BARCODE_OVERLAP: (count) => `ב-${count} דפים הברקוד חופף לכתובת הנמען. כדאי להזיז את הנמען או להקטין את הכתב.`,
  BARCODE_SENDER_OVERLAP: (count) => `ב-${count} דפים הברקוד חופף לשולח. כדאי לבחור פינה אחרת לברקוד או להזיז את השולח.`,
  BARCODE_CORNER_LABEL: "מיקום הברקוד",
  BARCODE_CORNER_INFO: "הפינה של החזית (בכיוון הקריאה של כתובת הנמען) שבה יודפס ברקוד המשלוח.",
  BARCODE_CORNERS: {
    'top-right': "ימין למעלה",
    'top-left': "שמאל למעלה",
    'bottom-right': "ימין למטה",
    'bottom-left': "שמאל למטה",
  },
  BARCODE_OUTSIDE: (count) => `ב-${count} דפים הברקוד לא נכנס בחלק של הנמען (או קרוב מדי לקו קיפול). כדאי לשנות את המרחקים ב-barcodeSpec.js.`,
  BARCODE_PRINT_SCALE_HINT: "ברקודים: בחלון ההדפסה יש לבחור קנה מידה 100% / ברירת מחדל (לא \"התאם לדף\"), ושוליים: ללא. אם הפס השחור העליון בתווית לא מודפס - לסמן \"גרפיקת רקע\".",
  BARCODE_MISSING_LIST: (count) => `${count} נמענים בלי ברקוד - הדפים שלהם יודפסו בלי תווית:`,
  BARCODE_MISSING_MORE: (count) => `ועוד ${count}`,
  BARCODE_MISSING_NO_NAME: "(בלי שם)",

  BUTTON_CANCEL: "ביטול",
  BUTTON_NEXT: "המשך",
  BUTTON_BACK: "חזור",
  BUTTON_PREVIEW: "תצוגה מקדימה",
  BUTTON_PRINT: "הדפס",
  
  NOT_AVAILABLE_ALERT: (type) => `הדפסת ${{ distributionLabels: 'מדבקות לחלוקה', envelopes: 'מעטפות' }[type] || 'רשימות'} אינה זמינה כרגע.`
};

// הקבועים הקודמים ששמרנו (נשארים פה כרגיל)
export const PRINT_CONSTANTS = {
  PREVIEW_TITLE: "תצוגה מקדימה של המדבקות",
  HONORIFIC: "לכבוד הרב",
};

// רשימת הכתבים להדפסה נמצאת ב-src/fonts/fonts.js

export default function HardCodePage() {
  return (
    <div style={{ padding: '20px', direction: 'rtl' }}>
      <h3>עמוד מרכז קבועים וטקסטים</h3>
    </div>
  );
}