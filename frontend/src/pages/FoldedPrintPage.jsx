// src/pages/FoldedPrintPage.jsx
// עמוד התצוגה וההדפסה של מוצר שמודפס דף לכל נמען לפי פריסה של envelopeLayout (מעטפות, ובהמשך
// הזמנות). כל מה שייחודי למוצר מגיע ב-product:
//   printType            - סוג ההדפסה (עובי ברירת מחדל, וחזרה לחלון ההגדרות)
//   stateKey             - שם ההגדרות של המוצר ב-location.state
//   loadSettings()       - ההגדרות בכניסה ישירה לעמוד, בלי state
//   saveSettingsForReturn(settings) - לפני "שינוי הגדרות הדפסה"
//   buildLayout(settings, textStyle, options) - הפריסה של דף אחד (null כשאי אפשר)
//   hint(pass, settings) - ההנחיה למדפסת מעל הדפים
//   texts                - { printButton, nothingToPrint }
//   previewCaptions      - כיתובים לתצוגה (אופציונלי, ברירת המחדל של EnvelopePreview)
//   noticeTexts          - טקסטים להודעות הגלישה וההשמטה (אופציונלי, ברירת המחדל של EnvelopeNotices)
//   extraNotices(layout, settings) - אזהרות נוספות של המוצר (אופציונלי, רשימת מחרוזות)
//   showBarcodes         - ברקוד משלוח לכל נמען מ-coded.csv (אופציונלי, ר' ShipmentBarcodeTools)
import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import EnvelopePreview, { EnvelopeNotices, useEnvelopeOverflow } from '../components/EnvelopePreview';
import EnvelopeSheet, { countRecipientLines, createPrintFlagGetter } from '../components/EnvelopeSheet';
import { FONT_SCALE_DEFAULT } from '../utils/labelSheetLayout';
import { saveFontWeightForReturn } from '../utils/labelPrintSettings';
import { detectPrintLanguage, getSavedPrintPreviewRows, saveSelectedRows } from './PrintPreviewPage';
import { normalizeFontPair, normalizeLetterSpacing, printWhenFontsReady, resolveFontWeight } from '../fonts/fonts';
import ShipmentBarcodeTools, { isShipmentBarcodeEnabled, useShipmentBarcodes } from '../components/ShipmentBarcodeTools';
import { resolveShipmentPlacement } from '../utils/barcodeSpec';

const SHEET_CLASS = 'envelope-print-sheet';
const PREVIEW_WIDTH = 640;

// margin: 0 כי הטקסט ממוקם ביחס לקצה הדף עצמו, והשוליים כבר חלק מהפריסה.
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

export default function FoldedPrintPage({ product }) {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state || {};
  const {
    selectedItems = [],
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
  } = state;
  // ids מ-fonts.js: כתב לעברית וכתב לאנגלית. ערך ישן או חסר מתורגם (ר' normalizeFontPair)
  const { fontType, englishFontType } = normalizeFontPair(receivedFontType, receivedEnglishFontType);
  // בלי עובי (כניסה ישירה לעמוד) - ברירת המחדל של סוג ההדפסה
  const fontWeight = resolveFontWeight(receivedFontWeight, product.printType);

  const rows = selectedItems.length > 0 ? selectedItems : getSavedPrintPreviewRows();
  const settings = state[product.stateKey] ?? product.loadSettings();
  const letterSpacing = normalizeLetterSpacing(receivedLetterSpacing);
  const textStyle = { fontType, englishFontType, fontScale, fontWeight, letterSpacing };
  const textOptions = { englishSalutation, emptyLineWhenNoAddress, greetingShow, greetingSeparateLine, greetingAlign };
  const getPrintFlag = createPrintFlagGetter();
  // הכתב אחד לכל ההדפסה, לפי השורות של כל הנמענים. הפריסה של כל דף נבנית לפי הנמען
  // שלו: צד השולח בפינה לפי השפה, והמיקום של הנמען לפי השורות שלו. גודל הדף זהה בכולם
  const runRecipientLines = countRecipientLines(rows, getPrintFlag, textOptions);
  const layoutFor = (row) => product.buildLayout(settings, textStyle, {
    recipientLanguage: detectPrintLanguage(row, getPrintFlag),
    recipientLines: countRecipientLines([row], getPrintFlag, textOptions),
    runRecipientLines,
  });
  const layout = rows.length > 0 ? layoutFor(rows[0]) : product.buildLayout(settings, textStyle);
  const canPrint = Boolean(layout) && rows.length > 0;
  const extraNotices = (canPrint && product.extraNotices?.(layout, settings)) || [];
  const firstPass = layout?.passes[0];

  const [sheetsRef, overflow] = useEnvelopeOverflow({ layout, senders: settings.senders, textOptions, content: rows });
  // בלי showBarcodes או בלי הדגל המקומי - lookup מחזיר null, והדפים בדיוק כמו קודם
  const barcodes = useShipmentBarcodes({
    enabled: isShipmentBarcodeEnabled(product), rows, containerRef: sheetsRef, layout, placement: resolveShipmentPlacement(settings),
  });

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

  // אותם מפתחות שחלון ההדפסה קורא בחזרה, בנוסף לסוג ההדפסה ולהגדרות המוצר. זו הדרך
  // היחידה שההגדרות נשמרות בה: "ביטול וחזרה" לא שומר כלום, ולכן החלון יתחיל מההתחלה
  const backToSettings = () => {
    sessionStorage.setItem('fromPreview', 'true');
    sessionStorage.setItem('savedPrintType', product.printType);
    product.saveSettingsForReturn(settings);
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
              {product.texts.printButton}
            </Button>
            <Button variant="text" onClick={backToDashboard}>ביטול וחזרה</Button>
          </Stack>
        </Box>
        {firstPass && (
          <Typography variant="body2" color="text.secondary" mb={2}>
            {product.hint(firstPass, settings)}
          </Typography>
        )}
        <ShipmentBarcodeTools barcodes={barcodes} rowsCount={rows.length} />
        {/* אזהרות של המוצר עצמו (בהזמנה: דף ארוך במיוחד). לא חוסמות הדפסה */}
        {canPrint && extraNotices.length > 0 && (
          <Box mb={2}>
            {extraNotices.map((notice) => <Alert key={notice} severity="warning" sx={{ mt: 1 }}>{notice}</Alert>)}
          </Box>
        )}
        {/* ההערות בתוך ה-Box שמוסתר בהדפסה, כמו הכפתורים. גלישה לא חוסמת הדפסה. textOverlap
            קיים רק בהזמנה (חפיפה בין שולח בפינה לנמען) */}
        {canPrint && (overflow.sender || overflow.recipients > 0 || layout.omittedSenderCount > 0 || layout.textOverlap) && (
          <Box mb={2}>
            <EnvelopeNotices layout={layout} overflow={overflow} countRecipients texts={product.noticeTexts} />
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
              captions={product.previewCaptions}
              noticeTexts={product.noticeTexts}
              shipment={barcodes.lookup(rows[0])}
            />
          </Box>
        )}
      </Box>

      {/* הגלישה נמדדת על הדפים עצמם: השולח זהה בכולם, והנמענים נספרים לפי דף */}
      <div ref={sheetsRef}>
        {!canPrint ? (
          <Typography color="error">{product.texts.nothingToPrint}</Typography>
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
                shipment={barcodes.lookup(row)}
                breakAfter={rowIndex < rows.length - 1 || passIndex < rowLayout.passes.length - 1}
              />
            ));
          })
        )}
      </div>
    </Box>
  );
}
