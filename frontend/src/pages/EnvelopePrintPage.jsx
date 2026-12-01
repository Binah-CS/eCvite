// src/pages/EnvelopePrintPage.jsx
import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Box, Button, Stack, Typography } from '@mui/material';
import EnvelopePreview, { EnvelopeNotices, useEnvelopeOverflow } from '../components/EnvelopePreview';
import EnvelopeSheet, { countRecipientLines, createPrintFlagGetter } from '../components/EnvelopeSheet';
import { buildEnvelopeLayout } from '../utils/envelopeLayout';
import { getSenderMode } from '../utils/envelopeFormats';
import { loadInitialEnvelopeSettings, saveEnvelopeSettingsForReturn } from '../utils/envelopePrintSettings';
import { FONT_SCALE_DEFAULT } from '../utils/labelSheetLayout';
import { saveFontWeightForReturn } from '../utils/labelPrintSettings';
import { detectPrintLanguage, getSavedPrintPreviewRows, saveSelectedRows } from './PrintPreviewPage';
import { MODAL_TEXTS } from './HardCodePage';
import { normalizeFontPair, normalizeLetterSpacing, printWhenFontsReady, resolveFontWeight } from '../fonts/fonts';

const SHEET_CLASS = 'envelope-print-sheet';
const PREVIEW_WIDTH = 640;

// margin: 0 כי הטקסט ממוקם ביחס לקצה המעטפה עצמה, והשוליים כבר חלק מהפריסה.
// ה-CSS כאן בתוך style רגיל, ולכן מטמון ה-RTL של MUI לא נוגע בו
function pageStyles(pass) {
  return `
    .${SHEET_CLASS} { margin: 0 auto 16px; box-shadow: 0 1px 6px rgba(0, 0, 0, 0.25); }
    @media print {
      @page { size: ${pass.pageWidthMm}mm ${pass.pageHeightMm}mm; margin: 0; }
      .${SHEET_CLASS} { margin: 0; box-shadow: none; }
      .envelope-guides { display: none; }
    }
  `;
}

export default function EnvelopePrintPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    selectedItems = [],
    envelopeSettings,
    fontType: receivedFontType,
    englishFontType: receivedEnglishFontType,
    fontScale = FONT_SCALE_DEFAULT,
    fontWeight: receivedFontWeight,
    fontWeightChoice = null,
    letterSpacing: receivedLetterSpacing,
    englishSalutation = '',
    emptyLineWhenNoAddress = true,
    greetingShow = true,
    greetingSeparateLine = true,
    greetingAlign = 'center',
    printer = 'home',
    deliveryMethod = 'courier',
    autoPrint = false,
  } = location.state || {};
  // ids מ-fonts.js: כתב לעברית וכתב לאנגלית. ערך ישן או חסר מתורגם (ר' normalizeFontPair)
  const { fontType, englishFontType } = normalizeFontPair(receivedFontType, receivedEnglishFontType);
  // בלי עובי (כניסה ישירה לעמוד) - ברירת המחדל של מעטפות
  const fontWeight = resolveFontWeight(receivedFontWeight, 'envelopes');

  const rows = selectedItems.length > 0 ? selectedItems : getSavedPrintPreviewRows();
  const settings = envelopeSettings ?? loadInitialEnvelopeSettings();
  const letterSpacing = normalizeLetterSpacing(receivedLetterSpacing);
  const textStyle = { fontType, englishFontType, fontScale, fontWeight, letterSpacing };
  const textOptions = { englishSalutation, emptyLineWhenNoAddress, greetingShow, greetingSeparateLine, greetingAlign };
  const getPrintFlag = createPrintFlagGetter();
  // הכתב אחד לכל ההדפסה, לפי השורות של כל הנמענים. הפריסה של כל מעטפה נבנית לפי הנמען
  // שלה: צד השולח בפינה לפי השפה, והמיקום של הנמען לפי השורות שלו. גודל הדף זהה בכולן
  const runRecipientLines = countRecipientLines(rows, getPrintFlag, textOptions);
  const layoutFor = (row) => buildEnvelopeLayout(settings, textStyle, {
    recipientLanguage: detectPrintLanguage(row, getPrintFlag),
    recipientLines: countRecipientLines([row], getPrintFlag, textOptions),
    runRecipientLines,
  });
  const layout = rows.length > 0 ? layoutFor(rows[0]) : buildEnvelopeLayout(settings, textStyle);
  const canPrint = Boolean(layout) && rows.length > 0;
  const firstPass = layout?.passes[0];

  const [sheetsRef, overflow] = useEnvelopeOverflow({ layout, senders: settings.senders, textOptions, content: rows });

  // ב-StrictMode בפיתוח אפקטים רצים פעמיים. בלי ה-ref חלון ההדפסה היה נפתח פעמיים
  const printStartedRef = useRef(false);
  useEffect(() => {
    if (autoPrint && canPrint && !printStartedRef.current) {
      printStartedRef.current = true;
      printWhenFontsReady(textStyle);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const backToDashboard = () => {
    saveSelectedRows(rows);
    navigate('/');
  };

  // אותם מפתחות שחלון ההדפסה קורא בחזרה, בנוסף לסוג ההדפסה ולהגדרות המעטפה. זו הדרך
  // היחידה שההגדרות נשמרות בה: "ביטול וחזרה" לא שומר כלום, ולכן החלון יתחיל מההתחלה
  const backToSettings = () => {
    sessionStorage.setItem('fromPreview', 'true');
    sessionStorage.setItem('savedPrintType', 'envelopes');
    saveEnvelopeSettingsForReturn(settings);
    sessionStorage.setItem('savedPrinter', printer);
    sessionStorage.setItem('savedDeliveryMethod', deliveryMethod);
    sessionStorage.setItem('savedFontType', fontType);
    sessionStorage.setItem('savedEnglishFontType', englishFontType);
    sessionStorage.setItem('savedFontScale', String(fontScale));
    // רק עובי שנבחר במפורש, ולא ברירת המחדל שהודפסה (ר' saveFontWeightForReturn)
    saveFontWeightForReturn(fontWeightChoice);
    sessionStorage.setItem('savedLetterSpacing', letterSpacing);
    sessionStorage.setItem('savedEnglishSalutation', englishSalutation);
    sessionStorage.setItem('savedEmptyLineWhenNoAddress', String(emptyLineWhenNoAddress));
    sessionStorage.setItem('savedGreetingShow', String(greetingShow));
    sessionStorage.setItem('savedGreetingSeparateLine', String(greetingSeparateLine));
    sessionStorage.setItem('savedGreetingAlign', greetingAlign);
    backToDashboard();
  };

  return (
    <Box sx={{ maxWidth: 900, mx: 'auto', p: 3, '@media print': { maxWidth: 'none', m: 0, p: 0 } }}>
      {firstPass && <style>{pageStyles(firstPass)}</style>}

      <Box sx={{ '@media print': { display: 'none' } }}>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={2} pb={2} gap={2} borderBottom="1px solid #e0e0e0">
          <Typography variant="h5" fontWeight="bold">תצוגה מקדימה</Typography>
          <Stack direction="row" spacing={2}>
            <Button variant="outlined" onClick={backToSettings}>שינוי הגדרות הדפסה</Button>
            <Button variant="contained" color="success" onClick={() => printWhenFontsReady(textStyle)} disabled={!canPrint} sx={{ fontWeight: 'bold' }}>
              {MODAL_TEXTS.ENVELOPE_PRINT_BUTTON}
            </Button>
            <Button variant="text" onClick={backToDashboard}>ביטול וחזרה</Button>
          </Stack>
        </Box>
        {firstPass && (
          <Typography variant="body2" color="text.secondary" mb={2}>
            {MODAL_TEXTS.ENVELOPE_PRINT_HINT(firstPass.pageWidthMm, firstPass.pageHeightMm, getSenderMode(settings))}
          </Typography>
        )}
        {/* ההערות בתוך ה-Box שמוסתר בהדפסה, כמו הכפתורים. גלישה לא חוסמת הדפסה */}
        {canPrint && (overflow.sender || overflow.recipients > 0 || layout.omittedSenderCount > 0) && (
          <Box mb={2}>
            <EnvelopeNotices layout={layout} overflow={overflow} countRecipients />
          </Box>
        )}
        {canPrint && layout.finishedViews && (
          <Box sx={{ display: 'flex', justifyContent: 'center', mb: 3 }}>
            <EnvelopePreview
              width={PREVIEW_WIDTH}
              layout={layout}
              row={rows[0]}
              senders={settings.senders}
              textOptions={textOptions}
              getPrintFlag={getPrintFlag}
              showNotices={false}
            />
          </Box>
        )}
      </Box>

      {/* הגלישה נמדדת על המעטפות עצמן: השולח זהה בכולן, והנמענים נספרים לפי מעטפה */}
      <div ref={sheetsRef}>
        {!canPrint ? (
          <Typography color="error">{MODAL_TEXTS.ENVELOPE_NOTHING_TO_PRINT}</Typography>
        ) : (
          rows.flatMap((row, rowIndex) => {
            const rowLayout = layoutFor(row);
            return rowLayout.passes.map((pass, passIndex) => (
              <EnvelopeSheet
                key={`${row.id ?? row.hashCode ?? rowIndex}-${pass.id}`}
                className={SHEET_CLASS}
                surface={pass}
                row={row}
                senders={settings.senders}
                typography={rowLayout.typography}
                textOptions={textOptions}
                getPrintFlag={getPrintFlag}
                breakAfter={rowIndex < rows.length - 1 || passIndex < rowLayout.passes.length - 1}
              />
            ));
          })
        )}
      </div>
    </Box>
  );
}
