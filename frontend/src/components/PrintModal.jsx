// src/components/PrintModal.jsx
import { useEffect, useRef, useState } from 'react';
import { Modal, Box, Typography, Button, RadioGroup, FormControlLabel, Radio, FormControl, InputLabel, Select, MenuItem, Stack, Divider, Snackbar, Alert, IconButton, Checkbox, TextField } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import { useNavigate } from 'react-router-dom';
import {
  MAX_ENGLISH_SALUTATION_LENGTH,
  loadEnvelopePrintSettings,
  loadInvitationPrintSettings,
  loadLabelPrintSettings,
  saveEnvelopePrintSettings,
  saveInvitationPrintSettings,
  saveLabelPrintSettings,
} from '../utils/labelPrintSettings';
import { RETURN_CHOICE_KEYS, clampEnglishSalutation, resolveInitialChoices } from '../utils/printChoices';
import { orderLikeTable } from '../utils/printOrder';
import EnvelopeSettingsStep from './EnvelopeSettingsStep';
import InvitationSettingsStep from './InvitationSettingsStep';
import EnvelopePreview, { ENVELOPE_NOTICE_TEXTS, ENVELOPE_PREVIEW_CAPTIONS } from './EnvelopePreview';
import { INVITATION_NOTICE_TEXTS, INVITATION_PREVIEW_CAPTIONS } from './invitationTexts';
import { countRecipientLines, createPrintFlagGetter } from './EnvelopeSheet';
import { detectPrintLanguage } from '../pages/PrintPreviewPage';
import {
  buildEnvelopeLayout,
  getEffectiveEnvelopeFontScale,
  getEnvelopeFontScaleRange,
  isEnvelopeSettingsReady,
  normalizeEnvelopeFontScale,
} from '../utils/envelopeLayout';
import { SAVED_ENVELOPE_SETTINGS_KEY, loadInitialEnvelopeSettings, saveSenders, toStoredEnvelopeSettings } from '../utils/envelopePrintSettings';
import {
  SAVED_INVITATION_SETTINGS_KEY,
  loadInitialInvitationSettings,
  toStoredInvitationSettings,
} from '../utils/invitationPrintSettings';
import {
  buildInvitationLayout,
  getEffectiveInvitationFontScale,
  getInvitationFontScaleRange,
  isInvitationSettingsReady,
} from '../utils/invitationLayout';
import {
  DEFAULT_CUSTOM_LABEL_FORMAT,
  getCustomLabelLayout,
  isValidCustomLabelFormat,
} from '../utils/labelFormats';
// 🌟 ייבוא הקבועים החדשים מהעמוד הייעודי
import { MODAL_TEXTS } from '../pages/HardCodePage';
import FontSelect from './FontSelect';
import {
  LETTER_SPACING_LEVELS,
  getFontScriptWarning,
  getLetterSpacingAvailability,
  resolveFontWeight,
} from '../fonts/fonts';
import { getSenderMode } from '../utils/envelopeFormats';
import {
  getScaledLabelSizes,
  getColumns,
  getMaxFontScale,
  clampFontScale,
  FONT_SCALE_MIN,
  FONT_SCALE_STEP,
} from '../utils/labelSheetLayout';

const modalStyle = {
  position: 'absolute',
  top: '50%',
  left: '50%',
  transform: 'translate(-50%, -50%)',
  width: 400,
  bgcolor: 'background.paper',
  boxShadow: 24,
  p: 4,
  borderRadius: 2,
  // חלון גבוה מהמסך (הרבה אפשרויות, או מסך נמוך) לא נחתך: הכותרת והכפתורים נשארים
  // במקום, ורק האפשרויות שביניהם נגללות (ר' שלב 2)
  maxHeight: '96vh',
  display: 'flex',
  flexDirection: 'column',
  boxSizing: 'border-box',
};

// רוחב וגובה קבועים לאזור התצוגה - הם לא זזים/גדלים בעצמם, רק המדבקות בתוכם משתנות
const PREVIEW_PANEL_WIDTH = 260;
const PAGE_BOX_HEIGHT = 190;
const GRID_PADDING_PX = 16; // padding של 1 (8px) מכל צד

// "עמוד" וירטואלי בגודל קבוע - ככל שהמדבקה קטנה יותר, יותר מהן נכנסות באותו שטח בדיוק.
// הגדלים והמרווח מגיעים בקנה מידה מוקטן מאותו מקור אמת שדף ההדפסה האמיתי משתמש בו,
// כך שמספר העמודות שרואים כאן תמיד זהה למספר שיודפס בפועל.
const PAGE_CONTENT_WIDTH = PREVIEW_PANEL_WIDTH - GRID_PADDING_PX;
const PAGE_CONTENT_HEIGHT = PAGE_BOX_HEIGHT - GRID_PADDING_PX;
const { gap: MOCK_GAP_PX, sizes: MOCK_LABEL_SIZES } = getScaledLabelSizes(PAGE_CONTENT_WIDTH);
// השורות שנשלחות לתצוגה המקדימה - במפתח נפרד מהשורות שסומנו בטבלה (dashboardSelectedRows).
// אם הן נשמרות כ"מסומנות", אחרי "ביטול וחזרה" הטבלה מסמנת אותן, וההדפסה הבאה מדפיסה
// אותן שוב במקום את הסינון החדש (#118). הסימון האמיתי נשמר בדשבורד בכל שינוי בחירה
const PRINT_PREVIEW_ROWS_STORAGE_KEY = 'printPreviewRows';
const CUSTOM_ENGLISH_SALUTATION = '__custom__';
const PRESET_ENGLISH_SALUTATIONS = ['', 'To:', 'Dear'];
const ENVELOPE_PREVIEW_WIDTH = PREVIEW_PANEL_WIDTH;
const ENVELOPE_PREVIEW_SAMPLE_ROW = { man: 'ישראל', woman: 'שרה', lastName: 'ישראלי', street: 'הרצל', houseNo: '1', city: 'ירושלים' };

// סוגי ההדפסה שנפרסים במנוע של המעטפות (envelopeLayout): מעטפות, והזמנות בלי מעטפה. לכל אחד
// הפונקציות שלו לטווח הכתב, לכתב בפועל, למוכנות ולפריסה, ועמוד ההדפסה שלו. כל השאר בחלון
// (כתב, פנייה, מדפסת, התצוגה) משותף להם
const FOLDED_PRODUCTS = {
  envelopes: {
    fontRange: getEnvelopeFontScaleRange,
    effectiveFontScale: getEffectiveEnvelopeFontScale,
    isReady: isEnvelopeSettingsReady,
    buildLayout: buildEnvelopeLayout,
    path: '/print-envelopes',
    stateKey: 'envelopeSettings',
    stepTitle: MODAL_TEXTS.ENVELOPE_STEP_2_TITLE,
    previewCaptions: ENVELOPE_PREVIEW_CAPTIONS,
    noticeTexts: ENVELOPE_NOTICE_TEXTS,
  },
  invitations: {
    fontRange: getInvitationFontScaleRange,
    effectiveFontScale: getEffectiveInvitationFontScale,
    isReady: isInvitationSettingsReady,
    buildLayout: buildInvitationLayout,
    path: '/print-invitations',
    stateKey: 'invitationSettings',
    stepTitle: MODAL_TEXTS.INVITATION_STEP_2_TITLE,
    previewCaptions: INVITATION_PREVIEW_CAPTIONS,
    noticeTexts: INVITATION_NOTICE_TEXTS,
  },
};
const isFoldedType = (type) => Object.prototype.hasOwnProperty.call(FOLDED_PRODUCTS, type);

// השם נשאר saveSelectedRows (מההתנהגות הקודמת) כדי לא לשנות את שורות הקריאה, שגם PR פתוח
// אחר (#136) עורך - אבל היא שומרת את השורות שנשלחות לתצוגה המקדימה, לא את השורות שסומנו
function saveSelectedRows(rows) {
  sessionStorage.setItem(PRINT_PREVIEW_ROWS_STORAGE_KEY, JSON.stringify(rows));
}

// מדבקה "ריקה" - ריבוע עם פסים במקום טקסט אמיתי, בדיוק כמו שהדבר נראה בתבניות מדבקות של Word
function MockLabel({ width, height }) {
  return (
    <Box
      sx={{
        width,
        height,
        border: '1px solid #999',
        borderRadius: 0.5,
        bgcolor: '#fff',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 0.5,
        p: 0.5,
      }}
    >
      <Box sx={{ height: 4, width: '80%', bgcolor: 'grey.500', borderRadius: 2 }} />
      <Box sx={{ height: 3, width: '60%', bgcolor: 'grey.400', borderRadius: 2 }} />
    </Box>
  );
}

// תצוגה קטנה בצד: מדבקה בודדת + רשת מדבקות שמדמה איך הדף המודפס ייראה.
// הרוחב הכולל של הפאנל קבוע (PREVIEW_PANEL_WIDTH) ולא משתנה - רק המדבקות עצמן גדלות/קטנות בתוכו.
function LabelSheetPreview({ labelSize, customFormat }) {
  const customLayout = labelSize === 'custom' ? getCustomLabelLayout(customFormat) : null;
  const customScale = customLayout
    ? PAGE_CONTENT_WIDTH / (customLayout.pageWidthMm * (96 / 25.4))
    : 1;
  const size = customLayout
    ? {
        width: customLayout.width * customScale,
        height: customLayout.height * customScale,
      }
    : MOCK_LABEL_SIZES[labelSize] || MOCK_LABEL_SIZES.standard;
  const gap = customLayout ? customLayout.horizontalGap * customScale : MOCK_GAP_PX;
  const verticalGap = customLayout ? customLayout.verticalGap * customScale : gap;
  const columns = customLayout
    ? customLayout.columns
    : getColumns(PAGE_CONTENT_WIDTH, size.width, gap);
  const rowsPerSheet = customLayout
    ? customLayout.rows
    : Math.max(1, Math.floor((PAGE_CONTENT_HEIGHT + verticalGap) / (size.height + verticalGap)));
  const previewRows = Math.min(
    rowsPerSheet,
    Math.max(1, Math.floor((PAGE_CONTENT_HEIGHT + verticalGap) / (size.height + verticalGap))),
  );
  const count = columns * rowsPerSheet;
  const previewCount = columns * previewRows;

  return (
    <Box sx={{ width: PREVIEW_PANEL_WIDTH, flexShrink: 0, flexGrow: 0 }}>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center', mb: 0.5 }}>מדבקה בודדת</Typography>
      <Box sx={{ width: '100%', height: 90, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
        <MockLabel {...size} />
      </Box>

      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center', mt: 1, mb: 0.5 }}>
        תצוגת דף ההדפסה ({count} מדבקות בעמוד)
      </Typography>
      <Box
        sx={{
          width: '100%',
          height: PAGE_BOX_HEIGHT,
          border: '1px solid #ccc',
          borderRadius: 1,
          p: 1,
          bgcolor: '#fafafa',
          display: 'grid',
          gridTemplateColumns: `repeat(${columns}, ${size.width}px)`,
          gridAutoRows: `${size.height}px`,
          justifyContent: 'center',
          alignContent: 'center',
          columnGap: `${gap}px`,
          rowGap: `${verticalGap}px`,
          overflow: 'hidden',
          boxSizing: 'border-box',
        }}
      >
        {Array.from({ length: previewCount }).map((_, i) => (
          <MockLabel key={i} {...size} />
        ))}
      </Box>
    </Box>
  );
}

export default function PrintModal({ open, onClose, selectedRows, records: allRecords = [], visibleRows = null }) {
  const navigate = useNavigate();
  // visibleRows - { rows, filtered } מהטבלה (ר' VisibleRowsContext). כשהטבלה מסוננת (חיפוש
  // או חלון "סינון") - "כולן" הן השורות שמוצגות בה, לא כל הרשימה
  const records = visibleRows?.filtered ? visibleRows.rows : allRecords;

  // אם לא סימנו אף שורה - מדפיסים את כולן, במקום לא להדפיס כלום. בכל מקרה - בסדר המיון
  // של הטבלה, גם שורות שסומנו (אחרת היו יוצאות בסדר שבו סימנו אותן)
  const rowsToPrint = orderLikeTable(selectedRows.length > 0 ? selectedRows : records, visibleRows?.rows)
    .filter((row) => row.printEnabled !== false);
  
  // 1. בדיקה בטוחה עבור השלב (Step)
  const [step, setStep] = useState(() => {
    if (typeof window !== 'undefined') {
      return sessionStorage.getItem('fromPreview') === 'true' ? 2 : 1;
    }
    return 1;
  });

  // הבחירות השמורות של המשתמשת המחוברת, לכל סוג הדפסה בנפרד (בשרת אצלה, ר'
  // labelPrintSettings.js) - אחרי הפעם הראשונה אלה ברירות המחדל שלה. נקרא פעם אחת,
  // כשהחלון נטען. נשמר רק במעבר לתצוגה/להדפסה, שמוציא מהעמוד, ולכן העותק הזה לא מתיישן
  const [userLabelSettings] = useState(loadLabelPrintSettings);
  const [userEnvelopeSettings] = useState(loadEnvelopePrintSettings);
  const [userInvitationSettings] = useState(loadInvitationPrintSettings);
  // הבחירות של סוג ההדפסה, והבחירות של הסוג השני כ-fallback לכל מפתח (ר' printChoices.js).
  // הזמנות: הבחירות השמורות של ההזמנות, ולכל מפתח שחסר - קודם מהמעטפות ואחר כך מהמדבקות
  const savedChoicesFor = (type) => {
    if (type === 'invitations') return { primary: userInvitationSettings, fallback: [userEnvelopeSettings, userLabelSettings] };
    return type === 'envelopes'
      ? { primary: userEnvelopeSettings, fallback: userLabelSettings }
      : { primary: userLabelSettings, fallback: userEnvelopeSettings };
  };

  // חזרה מ"שינוי הגדרות הדפסה" בעמוד המעטפות או ההזמנות. נקרא פעם אחת, לפני שהמפתחות נמחקים.
  // returningType: הסוג שחוזרים אליו, או null
  const [returningType] = useState(() => {
    if (sessionStorage.getItem('fromPreview') !== 'true') return null;
    const type = sessionStorage.getItem('savedPrintType');
    return isFoldedType(type) ? type : null;
  });
  const returningToEnvelopes = returningType === 'envelopes';
  // מה שנבחר לפני המעבר לתצוגה המקדימה, או הבחירה השמורה בשרת, או ברירות המחדל.
  // פרטי השולחים תמיד מהשמירה שלהם (ר' envelopePrintSettings.js)
  const [envelopeSettings, setEnvelopeSettings] = useState(
    () => loadInitialEnvelopeSettings({ returning: returningToEnvelopes, saved: userEnvelopeSettings.envelope }),
  );
  // ההגדרות של ההזמנה: בחזרה מהתצוגה, או השמורות של ההזמנות, או - בפעם הראשונה - ברירות
  // המחדל עם בחירות השולח מהמעטפות. השולחים - אותם שולחים שמורים כמו במעטפות (senderStore)
  const [invitationSettings, setInvitationSettings] = useState(() => loadInitialInvitationSettings({
    returning: returningType === 'invitations',
    saved: userInvitationSettings.invitation,
    savedEnvelope: userEnvelopeSettings.envelope,
  }));

  // סוג ההדפסה שהבחירות שבחלון שייכות לו כרגע. בהתחלה מדבקות, או מעטפות בחזרה מעמוד
  // המעטפות. במעבר לסוג אחר בשלב 1 הבחירות מוחלפות (ר' switchChoicesTo)
  const loadedTypeRef = useRef(returningType ?? 'labels');
  // שינויים שלא נשמרו (לא עברו לתצוגה/להדפסה), לכל סוג - כדי שמעבר למעטפות וחזרה
  // למדבקות לא יאבד אותם. בזיכרון בלבד: לא נשמרים לשום מקום
  const choiceDraftsRef = useRef({});
  const [initialChoices] = useState(() => resolveInitialChoices({
    session: (key) => sessionStorage.getItem(key),
    ...savedChoicesFor(loadedTypeRef.current),
  }));

  // בחירות ייחודיות למדבקות (גודל המדבקה) - רק מהחזרה מהתצוגה או מהשמירה של המדבקות
  const initialChoice = (sessionKey, prefKey, isValid, fallback) => {
    const fromPreview = typeof window !== 'undefined' ? sessionStorage.getItem(sessionKey) : null;
    if (fromPreview !== null && isValid(fromPreview)) return fromPreview;
    const fromUser = userLabelSettings[prefKey];
    if (fromUser !== undefined && fromUser !== null && isValid(String(fromUser))) return String(fromUser);
    return fallback;
  };
  const isLabelSize = (v) => v === 'standard' || v === 'large' || v === 'custom';
  const initialLabelSize = initialChoice('savedLabelSize', 'labelSize', isLabelSize, 'standard');
  const [customFormat, setCustomFormat] = useState(() => {
    try {
      const fromPreview = sessionStorage.getItem('savedCustomFormat');
      const parsed = fromPreview ? JSON.parse(fromPreview) : userLabelSettings.customFormat;
      return isValidCustomLabelFormat(parsed)
        ? { ...DEFAULT_CUSTOM_LABEL_FORMAT, ...parsed }
        : { ...DEFAULT_CUSTOM_LABEL_FORMAT };
    } catch {
      return { ...DEFAULT_CUSTOM_LABEL_FORMAT };
    }
  });
  const customLayout = getCustomLabelLayout(customFormat);
  const customFormatValid = Boolean(customLayout);

  // 2. גודל המדבקה
  const [labelSize, setLabelSize] = useState(initialLabelSize);

  // גודל הכתב מוגבל לפי סוג ההדפסה: במדבקות - עד המקסימום שנכנס בגודל המדבקה שנבחר (ר'
  // getMaxFontScale); במעטפות - הבחירה עצמה, בלי התקרה של המעטפה (היא מוחלת רק בחישוב,
  // ר' getEffectiveEnvelopeFontScale)
  const fontScaleFor = (type, scale, size = labelSize, format = customFormat) => (isFoldedType(type)
    ? normalizeEnvelopeFontScale(scale)
    : clampFontScale(scale, size, size === 'custom' ? getCustomLabelLayout(format)?.height : undefined));

  // 3. המדפסת. 3.1 אופן קבלת ההדפסה (רלוונטי רק כשבוחרים במדפסת המשרד)
  const [printer, setPrinter] = useState(initialChoices.printer);
  const [deliveryMethod, setDeliveryMethod] = useState(initialChoices.deliveryMethod);

  // 4. סוג הכתב - id מ-fonts.js. 4.1 כתב לאנגלית - אופציונלי, '' = "כמו העברית"
  const [fontType, setFontType] = useState(initialChoices.fontType);
  const [englishFontType, setEnglishFontType] = useState(initialChoices.englishFontType);

  // 5. גודל כתב (אחוז מהגודל הרגיל, 100 = כמו היום)
  const [fontScale, setFontScale] = useState(() =>
    fontScaleFor(loadedTypeRef.current, initialChoices.fontScale, initialLabelSize));

  // 6. עובי כתב לכל הכתובת, כולל השם - "רגיל" או "מודגש". null = עוד לא נבחר ואין ערך שמור:
  // אז העובי בפועל הוא ברירת המחדל של סוג ההדפסה (effectiveFontWeight, ר' resolveFontWeight)
  const [fontWeight, setFontWeight] = useState(initialChoices.fontWeight);

  // 6.1 ריווח אותיות - רק במעטפות. לא חל על כתב יד מחובר (ר' getLetterSpacingAvailability)
  const [letterSpacing, setLetterSpacing] = useState(initialChoices.letterSpacing);

  // הפנייה באנגלית: ערך מהרשימה, או "מותאמת אישית" עם הטקסט שלה
  const splitEnglishSalutation = (value) => (PRESET_ENGLISH_SALUTATIONS.includes(value)
    ? { select: value, custom: '' }
    : { select: CUSTOM_ENGLISH_SALUTATION, custom: value });
  const [englishSalutation, setEnglishSalutation] = useState(
    () => splitEnglishSalutation(initialChoices.englishSalutation).select);
  const [customEnglishSalutation, setCustomEnglishSalutation] = useState(
    () => splitEnglishSalutation(initialChoices.englishSalutation).custom);
  const selectedEnglishSalutation = englishSalutation === CUSTOM_ENGLISH_SALUTATION
    ? clampEnglishSalutation(customEnglishSalutation.trim())
    : englishSalutation;

  // 5. שורה ריקה במקום הכתובת כשלנמען אין רחוב/מספר בית - מסומן כברירת מחדל
  const [emptyLineWhenNoAddress, setEmptyLineWhenNoAddress] = useState(initialChoices.emptyLineWhenNoAddress);

  // 7. "לכבוד" במדבקה בעברית - האם להדפיס אותו, האם בשורה נפרדת מעל השם (ברירת
  // המחדל), ואם כן באיזה צד. נשמר למשתמשת כמו שאר הבחירות
  const [greetingShow, setGreetingShow] = useState(initialChoices.greetingShow);
  const [greetingSeparateLine, setGreetingSeparateLine] = useState(initialChoices.greetingSeparateLine);
  const [greetingAlign, setGreetingAlign] = useState(initialChoices.greetingAlign);

  // הערכים שנשמרו בחזרה מהתצוגה המקדימה ("שינוי הגדרות הדפסה") נקראים פעם אחת - כבר
  // נקלטו למעלה - ונמחקים מיד. בלי זה, ערך שנשאר (למשל אחרי הדפסה מהתצוגה המקדימה
  // עצמה, או אחרי התנתקות) היה גובר בפעם הבאה על הבחירות השמורות של המשתמשת - או
  // אפילו עובר למשתמשת אחרת שמתחברת באותה לשונית
  useEffect(() => {
    ['savedPrintType', SAVED_ENVELOPE_SETTINGS_KEY, SAVED_INVITATION_SETTINGS_KEY, 'savedLabelSize', 'savedCustomFormat', ...RETURN_CHOICE_KEYS]
      .forEach((key) => sessionStorage.removeItem(key));
  }, []);

  // הבחירות המשותפות כפי שהן עכשיו בחלון - מה שנשמר לכל סוג, ומה שנשמר כטיוטה במעבר בין
  // סוגים. fontWeight נשמר כפי שנבחר: null כשלא נבחר, כדי שמשתמשת שלא בחרה עובי תקבל גם
  // בפעם הבאה את ברירת המחדל של סוג ההדפסה
  const currentChoices = () => ({
    fontType, englishFontType, printer, deliveryMethod, fontScale, fontWeight, letterSpacing,
    englishSalutation: selectedEnglishSalutation, emptyLineWhenNoAddress, greetingShow, greetingSeparateLine, greetingAlign,
  });

  // נשמר אצל המשתמשת בשרת בכל מעבר לתצוגה המקדימה/להדפסה - כדי שבפעם הבאה החלון
  // ייפתח אצלה עם הבחירות האלה. לא מחכים לתשובה - ההדפסה לא תלויה בשמירה
  const rememberChoices = () => {
    saveLabelPrintSettings({ ...currentChoices(), labelSize, customFormat });
  };

  // מעבר לסוג הדפסה אחר בשלב 1: הבחירות של הסוג הקודם נשמרות כטיוטה, והחלון מקבל את
  // הטיוטה של הסוג החדש אם יש (חזרה אליו באותו חלון), ואחרת את הבחירות השמורות שלו
  const switchChoicesTo = (type) => {
    if (loadedTypeRef.current === type) return;
    choiceDraftsRef.current[loadedTypeRef.current] = {
      ...currentChoices(),
      englishSalutationSelect: englishSalutation,
      customEnglishSalutation,
    };
    const next = choiceDraftsRef.current[type] ?? resolveInitialChoices(savedChoicesFor(type));
    const salutation = next.englishSalutationSelect !== undefined
      ? { select: next.englishSalutationSelect, custom: next.customEnglishSalutation }
      : splitEnglishSalutation(next.englishSalutation);
    setFontType(next.fontType);
    setEnglishFontType(next.englishFontType);
    setPrinter(next.printer);
    setDeliveryMethod(next.deliveryMethod);
    setFontScale(fontScaleFor(type, next.fontScale));
    setFontWeight(next.fontWeight);
    setLetterSpacing(next.letterSpacing);
    setEnglishSalutation(salutation.select);
    setCustomEnglishSalutation(salutation.custom);
    setEmptyLineWhenNoAddress(next.emptyLineWhenNoAddress);
    setGreetingShow(next.greetingShow);
    setGreetingSeparateLine(next.greetingSeparateLine);
    setGreetingAlign(next.greetingAlign);
    loadedTypeRef.current = type;
  };

  // מעבר לגודל מדבקה קטן יותר מוריד גודל כתב שכבר לא נכנס בו למקסימום החדש
  const handleLabelSizeChange = (newSize) => {
    setLabelSize(newSize);
    setFontScale((current) => clampFontScale(
      current,
      newSize,
      newSize === 'custom' ? customLayout?.height : undefined
    ));
  };

  const [printType, setPrintType] = useState(returningType ?? 'labels');
  // מעטפות או הזמנות: כל מה שמשותף להם בחלון. foldedProduct / foldedSettings - של הסוג שנבחר
  const isFolded = isFoldedType(printType);
  const isInvitations = printType === 'invitations';
  const foldedProduct = isFolded ? FOLDED_PRODUCTS[printType] : null;
  const foldedSettings = isInvitations ? invitationSettings : envelopeSettings;
  const effectiveFontWeight = resolveFontWeight(fontWeight, printType);
  // ההערה ליד ריווח האותיות: מושבת כשאף שפה לא מקבלת ריווח, הערה כשרק אחת לא מקבלת
  const spacingAvailability = getLetterSpacingAvailability(fontType, englishFontType);
  const letterSpacingDisabled = !spacingAvailability.he && !spacingAvailability.en;
  const letterSpacingNote = letterSpacingDisabled
    ? MODAL_TEXTS.LETTER_SPACING_UNAVAILABLE
    : ['he', 'en'].filter((language) => !spacingAvailability[language]).map((language) => MODAL_TEXTS.LETTER_SPACING_NOT_FOR[language])[0] ?? null;
  const [notification, setNotification] = useState('');

  // גודל הכתב משותף לשני סוגי ההדפסה, אבל התקרה שלו נגזרת ממה שמדפיסים עליו
  // המעטפות: אותן שורות נמענים ואותן אפשרויות טקסט כמו בעמוד ההדפסה, כך שהתקרה כאן ושם
  // זהה. בלי נמענים התצוגה מראה נמען לדוגמה, והתקרה לפיו
  const envelopeTextOptions = { englishSalutation: selectedEnglishSalutation, emptyLineWhenNoAddress, greetingShow, greetingSeparateLine, greetingAlign };
  const envelopePrintFlag = createPrintFlagGetter();
  const envelopeRows = rowsToPrint.length > 0 ? rowsToPrint : [ENVELOPE_PREVIEW_SAMPLE_ROW];
  const envelopeRecipientLines = isFolded ? countRecipientLines(envelopeRows, envelopePrintFlag, envelopeTextOptions) : null;
  const envelopeFontRange = isFolded ? foldedProduct.fontRange(foldedSettings, envelopeRecipientLines) : null;

  // אזהרה על הכתבים רק לפי השפות של הכתובות שבאמת יודפסו (detectPrintLanguage): הנמענים,
  // ובמעטפות עם שולח - גם השולחים (כמו ב-SenderText). בלי נמענים אין אזהרה
  const printedLanguages = new Set(rowsToPrint.map((row) => detectPrintLanguage(row, envelopePrintFlag)));
  if (isFolded && rowsToPrint.length > 0 && getSenderMode(foldedSettings) !== 'none') {
    foldedSettings.senders
      .filter((sender) => String(sender?.name ?? '').trim())
      .forEach((sender) => printedLanguages.add(detectPrintLanguage({ ...sender, display: sender.name }, () => true)));
  }
  const fontScriptWarning = getFontScriptWarning(fontType, englishFontType, [...printedLanguages]);

  const clampLabelFontScale = (scale) => clampFontScale(scale, labelSize, labelSize === 'custom' ? customLayout?.height : undefined);
  const minCurrentFontScale = isFolded ? envelopeFontRange.min : FONT_SCALE_MIN;
  const maxCurrentFontScale = isFolded
    ? envelopeFontRange.max
    : getMaxFontScale(labelSize, labelSize === 'custom' ? customLayout?.height : undefined);
  // במעטפות fontScale הוא הבחירה, והמונה מציג את מה שבאמת מודפס: הבחירה בתוך הטווח של
  // המעטפה הנוכחית (גבולות ב-pt ומה שנכנס). כשהטווח משתנה, הכתב חוזר לבחירה. +/- זזים
  // מהגודל המוצג, כך שבחירה שמורה מתחת למינימום (למשל 70%) עולה כבר בלחיצה הראשונה.
  // במדבקות שני הערכים זהים
  const displayedFontScale = isFolded
    ? foldedProduct.effectiveFontScale(fontScale, foldedSettings, envelopeRecipientLines)
    : fontScale;
  const stepFontScale = (delta) => setFontScale((s) => {
    if (!isFolded) return clampLabelFontScale(s + delta);
    const next = foldedProduct.effectiveFontScale(s, foldedSettings, envelopeRecipientLines) + delta;
    return Math.min(Math.max(next, envelopeFontRange.min), envelopeFontRange.max);
  });

  const printDisabled = isFolded
    ? !foldedProduct.isReady(foldedSettings)
    : labelSize === 'large' || (labelSize === 'custom' && !customFormatValid);

  // שינוי מידות או מצב שולח לא נוגע בבחירת הכתב. מעטפה קטנה יותר מקטינה רק את הכתב בפועל,
  // וכך ערכים זמניים בזמן הקלדת המידות (למשל גובה 1) לא מאבדים את הבחירה
  const handleEnvelopeSettingsChange = (next) => {
    if (next.senders !== envelopeSettings.senders) {
      saveSenders(next.senders);
      setInvitationSettings((current) => ({ ...current, senders: next.senders }));
    }
    setEnvelopeSettings(next);
  };

  // אותו דבר להזמנה. השולחים משותפים: שינוי כאן נשמר באותו מקום, ומגיע גם למעטפה
  const handleInvitationSettingsChange = (next) => {
    if (next.senders !== invitationSettings.senders) {
      saveSenders(next.senders);
      setEnvelopeSettings((current) => ({ ...current, senders: next.senders }));
    }
    setInvitationSettings(next);
  };

  const enterEnvelopeSettings = () => {
    setStep(2);
  };

  // המעבר לעמוד המעטפות או ההזמנות. הזרימה של המדבקות למטה לא עוברת כאן בכלל
  const goToFolded = (autoPrint) => {
    // כל הבחירות נזכרות כמו במדבקות, אבל בשדה של המעטפות - הבחירות של המדבקות לא משתנות.
    // ההזמנות נשמרות בשדה שלהן, כך ששינוי באחד לא משנה את השני. השולחים לא כאן (ר'
    // toStoredEnvelopeSettings / toStoredInvitationSettings)
    if (isInvitations) saveInvitationPrintSettings({ ...currentChoices(), invitation: toStoredInvitationSettings(invitationSettings) });
    else saveEnvelopePrintSettings({ ...currentChoices(), envelope: toStoredEnvelopeSettings(envelopeSettings) });
    const textStyle = { fontType, englishFontType, fontScale, fontWeight: effectiveFontWeight, letterSpacing, emptyLineWhenNoAddress, greetingShow, greetingSeparateLine, greetingAlign };
    saveSelectedRows(rowsToPrint);
    navigate(foldedProduct.path, {
      // fontWeightChoice: הבחירה עצמה (null = לא נבחר), כדי ש"שינוי הגדרות הדפסה" לא ישמור
      // את ברירת המחדל כאילו נבחרה (ר' saveFontWeightForReturn)
      state: { selectedItems: rowsToPrint, [foldedProduct.stateKey]: foldedSettings, ...textStyle, fontWeightChoice: fontWeight, printer, deliveryMethod, englishSalutation: selectedEnglishSalutation, autoPrint },
    });
  };

  // פונקציה שמטפלת במעבר משלב 1 לשלב 2
  const handleNextStep = () => {
    if (printType === 'labels' || isFolded) switchChoicesTo(printType);
    if (printType === 'labels') {
      // הכתב משותף, ואם קודם נבחר כתב גדול למעטפה הוא צריך להיכנס גם במדבקה
      setFontScale((current) => clampFontScale(current, labelSize, labelSize === 'custom' ? customLayout?.height : undefined));
      setStep(2);
    } else if (isFolded) {
      enterEnvelopeSettings();
    } else {
      // 🌟 שימוש בפונקציית הטקסט הדינמית מהקבועים
      setNotification(MODAL_TEXTS.NOT_AVAILABLE_ALERT(printType));
    }
  };

  const handlePrint = () => {
    if (isFolded) {
      goToFolded(true);
      sessionStorage.removeItem('fromPreview');
      sessionStorage.removeItem('savedEnglishSalutation');
      onClose();
      setStep(1);
      return;
    }
    rememberChoices();
    // אותו דף הדפסה בדיוק כמו מה"תצוגה מקדימה" - רק עם דגל שגורם לו לפתוח את חלון
    // ההדפסה של הדפדפן מיד בכניסה, בלי לחכות שילחצו שוב על "הדפס" שם
    saveSelectedRows(rowsToPrint);
    navigate('/print-preview', {
      state: { selectedItems: rowsToPrint, labelSize, customFormat, printer, fontType, englishFontType, deliveryMethod, fontScale, fontWeight: effectiveFontWeight, fontWeightChoice: fontWeight, englishSalutation: selectedEnglishSalutation, emptyLineWhenNoAddress, greetingShow, greetingSeparateLine, greetingAlign, autoPrint: true },
    });

    ['fromPreview', 'savedLabelSize', 'savedCustomFormat', ...RETURN_CHOICE_KEYS]
      .forEach((key) => sessionStorage.removeItem(key));

    onClose();
    setStep(1);
  };

  const handlePreview = () => {
    if (isFolded) {
      goToFolded(false);
      return;
    }
    rememberChoices();
    saveSelectedRows(rowsToPrint);
    navigate('/print-preview', { state: { selectedItems: rowsToPrint, labelSize, customFormat, printer, fontType, englishFontType, deliveryMethod, fontScale, fontWeight: effectiveFontWeight, fontWeightChoice: fontWeight, englishSalutation: selectedEnglishSalutation, emptyLineWhenNoAddress, greetingShow, greetingSeparateLine, greetingAlign } });
  };

  // הפריסה של התצוגה: לפי הנמען שמוצג (צד השולח בפינה והמיקום שלו), והכתב לפי כל הנמענים.
  // בהזמנה ממנה גם ההיסטים שבאמת הוחלו, שמוצגים ליד החצים
  const previewRow = envelopeRows[0];
  const foldedPreviewLayout = isFolded && step === 2
    ? foldedProduct.buildLayout(
      foldedSettings,
      { fontType, englishFontType, fontScale, fontWeight: effectiveFontWeight, letterSpacing },
      {
        recipientLanguage: detectPrintLanguage(previewRow, envelopePrintFlag),
        recipientLines: countRecipientLines([previewRow], envelopePrintFlag, envelopeTextOptions),
        runRecipientLines: envelopeRecipientLines,
      },
    )
    : null;

  return (
    <>
    <Modal open={open} onClose={onClose}>
      <Box sx={{ ...modalStyle, width: step === 2 ? 740 : 400 }}>
        
        {/* --- שלב 1: על מה תרצה להדפיס? --- */}
        {step === 1 && (
          <Box>
            <Typography variant="h6" mb={2}>{MODAL_TEXTS.STEP_1_TITLE}</Typography>
            {/* שתי עמודות שוות, נקראות לפי שורות: "מדבקות לחלוקה" מול "מדבקות", "הזמנות (ללא
                מעטפה)" מול "מעטפות", ורשימות מתחת ל"מעטפות". "מדבקות לחלוקה" ורשימות עוד לא
                מחוברות להדפסה */}
            <RadioGroup value={printType} onChange={(e) => setPrintType(e.target.value)} sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
              <FormControlLabel value="labels" control={<Radio />} label={MODAL_TEXTS.LABEL_OPTION} />
              <FormControlLabel value="distributionLabels" control={<Radio />} label={MODAL_TEXTS.DISTRIBUTION_LABELS_OPTION} />
              <FormControlLabel value="envelopes" control={<Radio />} label={MODAL_TEXTS.ENVELOPES_OPTION} sx={{ gridColumn: 1 }} />
              <FormControlLabel value="invitations" control={<Radio />} label={MODAL_TEXTS.INVITATIONS_OPTION} />
              <FormControlLabel value="lists" control={<Radio />} label={MODAL_TEXTS.LISTS_OPTION} sx={{ gridColumn: 1 }} />
            </RadioGroup>
            
            <Stack direction="row" spacing={2} justifyContent="flex-end" mt={3}>
              <Button onClick={onClose} color="inherit">{MODAL_TEXTS.BUTTON_CANCEL}</Button>
              <Button variant="contained" onClick={handleNextStep}>{MODAL_TEXTS.BUTTON_NEXT}</Button>
            </Stack>
          </Box>
        )}

        {/* --- שלב 2: הגדרות מדבקה ומדפסת --- */}
        {step === 2 && (
          <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <Typography variant="h6" mb={3}>{isFolded ? foldedProduct.stepTitle : MODAL_TEXTS.STEP_2_TITLE}</Typography>

            {/* רק האזור הזה נגלל כשהאפשרויות לא נכנסות. pt - כדי שהתווית של השדה העליון
                (שיושבת מעל המסגרת שלו) לא תיחתך בראש אזור הגלילה */}
            <Stack direction="row" spacing={3} alignItems="stretch" sx={{ flex: 1, minHeight: 0, overflowY: 'auto', pt: 1 }}>
              <Stack spacing={2} sx={{ flex: 1 }}>
                <FontSelect
                  id="font"
                  label={MODAL_TEXTS.FONT_INPUT_LABEL}
                  value={fontType}
                  onChange={setFontType}
                  requireScript="he"
                />
                <FontSelect
                  id="english-font"
                  label={MODAL_TEXTS.FONT_ENGLISH_INPUT_LABEL}
                  value={englishFontType}
                  onChange={setEnglishFontType}
                  requireScript="en"
                  emptyOptionLabel={MODAL_TEXTS.FONT_ENGLISH_SAME_AS_PRIMARY}
                />
                {fontScriptWarning && (
                  <Typography variant="caption" color="warning.main" sx={{ mt: '4px !important', lineHeight: 1.4 }}>
                    {fontScriptWarning}
                  </Typography>
                )}

                {/* גודל ועובי כתב - מתחת לבחירת הכתב. ה-+ נעצר (מושבת) במקסימום שנכנס
                    בגודל המדבקה שנבחר, כך שאי אפשר לבחור גודל שנחתך */}
                {/* גודל ועובי - בלוק צפוף אחד, שורה לכל אחד (כותרת מימין, בחירה משמאל) */}
                <Box sx={{ mt: '8px !important' }}>
                <Stack direction="row" alignItems="center" spacing={1}>
                  <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                    {MODAL_TEXTS.FONT_SIZE_INPUT_LABEL}
                  </Typography>
                  <IconButton
                    size="small"
                    onClick={() => stepFontScale(-FONT_SCALE_STEP)}
                    disabled={displayedFontScale <= minCurrentFontScale}
                  >
                    <RemoveIcon fontSize="small" />
                  </IconButton>
                  <Typography sx={{ minWidth: 48, textAlign: 'center', fontWeight: 600 }}>
                    {displayedFontScale}%
                  </Typography>
                  <IconButton
                    size="small"
                    onClick={() => stepFontScale(FONT_SCALE_STEP)}
                    disabled={displayedFontScale >= maxCurrentFontScale}
                  >
                    <AddIcon fontSize="small" />
                  </IconButton>
                </Stack>

                <Stack direction="row" alignItems="center" spacing={1}>
                  <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                    {MODAL_TEXTS.FONT_WEIGHT_INPUT_LABEL}
                  </Typography>
                  <RadioGroup
                    row
                    value={effectiveFontWeight}
                    onChange={(e) => setFontWeight(e.target.value)}
                    sx={{ '& .MuiFormControlLabel-label': { fontSize: '0.875rem' } }}
                  >
                    <FormControlLabel value="regular" control={<Radio size="small" />} label={MODAL_TEXTS.FONT_WEIGHT_REGULAR} />
                    <FormControlLabel value="bold" control={<Radio size="small" />} label={MODAL_TEXTS.FONT_WEIGHT_BOLD} sx={{ mr: 0 }} />
                  </RadioGroup>
                </Stack>

                {/* ריווח אותיות - רק במעטפות ובהזמנות. מושבת כשכל הכתבים שנבחרו מחוברים, ועם הערה
                    כשרק אחד מהם מחובר (הריווח נקבע לכל כתובת לפי הכתב של השפה שלה) */}
                {isFolded && (
                  <>
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                        {MODAL_TEXTS.LETTER_SPACING_INPUT_LABEL}
                      </Typography>
                      <RadioGroup
                        row
                        value={letterSpacing}
                        onChange={(e) => setLetterSpacing(e.target.value)}
                        sx={{ '& .MuiFormControlLabel-label': { fontSize: '0.875rem' } }}
                      >
                        {LETTER_SPACING_LEVELS.map(({ id }, index) => (
                          <FormControlLabel
                            key={id}
                            value={id}
                            disabled={letterSpacingDisabled}
                            control={<Radio size="small" />}
                            label={MODAL_TEXTS.LETTER_SPACING_OPTIONS[id]}
                            sx={index === LETTER_SPACING_LEVELS.length - 1 ? { mr: 0 } : undefined}
                          />
                        ))}
                      </RadioGroup>
                    </Stack>
                    {letterSpacingNote && (
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.4 }}>
                        {letterSpacingNote}
                      </Typography>
                    )}
                  </>
                )}
                </Box>

                {/* "לכבוד" במדבקה בעברית - המיקום רלוונטי רק כשהוא בשורה נפרדת */}
                <Box sx={{ display: 'flex', flexDirection: 'column', '& .MuiFormControlLabel-label': { fontSize: '0.875rem' } }}>
                  <FormControlLabel
                    control={<Checkbox size="small" checked={greetingShow} onChange={(e) => setGreetingShow(e.target.checked)} />}
                    label={MODAL_TEXTS.GREETING_SHOW}
                  />
                  {greetingShow && (
                    <FormControlLabel
                      control={<Checkbox size="small" checked={greetingSeparateLine} onChange={(e) => setGreetingSeparateLine(e.target.checked)} />}
                      label={MODAL_TEXTS.GREETING_SEPARATE_LINE}
                    />
                  )}
                  {greetingShow && greetingSeparateLine && (
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                        {MODAL_TEXTS.GREETING_ALIGN_LABEL}
                      </Typography>
                      <RadioGroup row value={greetingAlign} onChange={(e) => setGreetingAlign(e.target.value)}>
                        <FormControlLabel value="right" control={<Radio size="small" />} label={MODAL_TEXTS.GREETING_ALIGN_RIGHT} />
                        <FormControlLabel value="center" control={<Radio size="small" />} label={MODAL_TEXTS.GREETING_ALIGN_CENTER} />
                        <FormControlLabel value="left" control={<Radio size="small" />} label={MODAL_TEXTS.GREETING_ALIGN_LEFT} sx={{ mr: 0 }} />
                      </RadioGroup>
                    </Stack>
                  )}
                </Box>

                <FormControl fullWidth>
                  <InputLabel id="english-salutation-label">פנייה באנגלית</InputLabel>
                  <Select
                    labelId="english-salutation-label"
                    value={englishSalutation}
                    label="פנייה באנגלית"
                    onChange={(e) => setEnglishSalutation(e.target.value)}
                  >
                    <MenuItem value="">ללא פנייה</MenuItem>
                    <MenuItem value="To:">To:</MenuItem>
                    <MenuItem value="Dear">Dear</MenuItem>
                    <MenuItem value={CUSTOM_ENGLISH_SALUTATION}>פנייה מותאמת אישית</MenuItem>
                  </Select>
                </FormControl>

                {englishSalutation === CUSTOM_ENGLISH_SALUTATION && (
                  <TextField
                    fullWidth
                    label="פנייה מותאמת אישית באנגלית"
                    value={customEnglishSalutation}
                    onChange={(e) => setCustomEnglishSalutation(e.target.value)}
                    placeholder="למשל: Attention:"
                    inputProps={{ dir: 'ltr', maxLength: MAX_ENGLISH_SALUTATION_LENGTH }}
                  />
                )}

                {/* במעטפות ובהזמנות מתחלף רק בלוק הגודל. הכתב, הפנייה והמדפסת משותפים */}
                {isInvitations && (
                  <InvitationSettingsStep
                    settings={invitationSettings}
                    onChange={handleInvitationSettingsChange}
                    appliedOffsets={foldedPreviewLayout?.appliedOffsets}
                  />
                )}
                {printType === 'envelopes' && (
                  <EnvelopeSettingsStep settings={envelopeSettings} onChange={handleEnvelopeSettingsChange} />
                )}
                {!isFolded && (<>
                <FormControl fullWidth>
                  <InputLabel id="size-label">{MODAL_TEXTS.SIZE_INPUT_LABEL}</InputLabel>
                  <Select
                    labelId="size-label"
                    value={labelSize}
                    label={MODAL_TEXTS.SIZE_INPUT_LABEL}
                    onChange={(e) => handleLabelSizeChange(e.target.value)}
                  >
                    <MenuItem value="standard">{MODAL_TEXTS.SIZE_STANDARD}</MenuItem>
                    <MenuItem value="large">{MODAL_TEXTS.SIZE_LARGE}</MenuItem>
                    <MenuItem value="custom">מידות מותאמות אישית</MenuItem>
                  </Select>
                </FormControl>

                {labelSize === 'large' && (
                  <Typography variant="body2" color="error">
                    {MODAL_TEXTS.SIZE_LARGE_UNAVAILABLE}
                  </Typography>
                )}

                {labelSize === 'custom' && (
                  <Stack spacing={1}>
                    <Typography variant="body2" color="text.secondary">מידות במילימטרים</Typography>
                    {[
                      ['pageWidthMm', 'רוחב דף'],
                      ['pageHeightMm', 'גובה דף'],
                      ['labelWidthMm', 'רוחב מדבקה'],
                      ['labelHeightMm', 'גובה מדבקה'],
                      ['topMarginMm', 'שוליים עליונים'],
                      ['rightMarginMm', 'שוליים ימניים'],
                      ['bottomMarginMm', 'שוליים תחתונים'],
                      ['leftMarginMm', 'שוליים שמאליים'],
                      ['horizontalGapMm', 'רווח אופקי בין מדבקות'],
                      ['verticalGapMm', 'רווח אנכי בין מדבקות'],
                    ].map(([field, label]) => (
                      <TextField
                        key={field}
                        size="small"
                        type="number"
                        label={label}
                        inputProps={{ min: 0, step: 0.1 }}
                        value={customFormat[field]}
                        onChange={(event) => {
                          const value = event.target.value;
                          setCustomFormat((current) => ({
                            ...current,
                            [field]: value === '' ? '' : Number(value),
                          }));
                        }}
                      />
                    ))}
                    {!customFormatValid && (
                      <Typography variant="caption" color="error">
                        בדקו שהמידות חיוביות ושנכנסת לפחות מדבקה אחת בדף.
                      </Typography>
                    )}
                  </Stack>
                )}

                </>)}

                <FormControl fullWidth>
                  <InputLabel id="printer-label">{MODAL_TEXTS.PRINTER_INPUT_LABEL}</InputLabel>
                  <Select
                    labelId="printer-label"
                    value={printer}
                    label={MODAL_TEXTS.PRINTER_INPUT_LABEL}
                    onChange={(e) => setPrinter(e.target.value)}
                  >
                    <MenuItem value="home">{MODAL_TEXTS.PRINTER_HOME}</MenuItem>
                    <MenuItem value="office">{MODAL_TEXTS.PRINTER_OFFICE}</MenuItem>
                  </Select>
                </FormControl>

                {/* מוצג רק כשבוחרים במדפסת המשרד - איך יגיע ההדפס אליה */}
                {printer === 'office' && (
                  <Box>
                    <Typography variant="body2" color="text.secondary" mb={0.5}>
                      {MODAL_TEXTS.DELIVERY_INPUT_LABEL}
                    </Typography>
                    <RadioGroup value={deliveryMethod} onChange={(e) => setDeliveryMethod(e.target.value)}>
                      <FormControlLabel value="courier" control={<Radio />} label={MODAL_TEXTS.DELIVERY_COURIER} />
                      <FormControlLabel value="pickup" control={<Radio />} label={MODAL_TEXTS.DELIVERY_PICKUP} />
                    </RadioGroup>
                  </Box>
                )}

                <FormControlLabel
                  control={<Checkbox checked={emptyLineWhenNoAddress} onChange={(e) => setEmptyLineWhenNoAddress(e.target.checked)} />}
                  label={MODAL_TEXTS.EMPTY_LINE_NO_ADDRESS}
                />
              </Stack>

              <Divider orientation="vertical" flexItem sx={{ mx: 1 }} />

              {isFolded ? (
                <EnvelopePreview
                  width={ENVELOPE_PREVIEW_WIDTH}
                  layout={foldedPreviewLayout}
                  row={previewRow}
                  senders={foldedSettings.senders}
                  textOptions={envelopeTextOptions}
                  getPrintFlag={envelopePrintFlag}
                  captions={foldedProduct.previewCaptions}
                  noticeTexts={foldedProduct.noticeTexts}
                />
              ) : (
                <LabelSheetPreview labelSize={labelSize} customFormat={customFormat} />
              )}
            </Stack>

            <Stack direction="row" spacing={1} justifyContent="space-between" mt={4}>
              <Button onClick={() => setStep(1)} color="inherit">{MODAL_TEXTS.BUTTON_BACK}</Button>
              <Stack direction="row" spacing={1}>
                <Button variant="outlined" onClick={handlePreview} disabled={printDisabled}>{MODAL_TEXTS.BUTTON_PREVIEW}</Button>
                <Button variant="contained" onClick={handlePrint} color="success" disabled={printDisabled}>{MODAL_TEXTS.BUTTON_PRINT}</Button>
              </Stack>
            </Stack>
          </Box>
        )}

      </Box>
    </Modal>
    <Snackbar
      open={Boolean(notification)}
      autoHideDuration={6000}
      onClose={() => setNotification('')}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    >
      <Alert severity="info" variant="filled" onClose={() => setNotification('')}>
        {notification}
      </Alert>
    </Snackbar>
    </>
  );
}
