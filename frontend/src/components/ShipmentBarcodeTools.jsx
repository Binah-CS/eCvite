// src/components/ShipmentBarcodeTools.jsx
// ברקודי משלוח בעמוד ההדפסה: טעינת coded.csv, ניקוי, סיכום ואזהרות. משותף לכל מוצר שמפעיל
// showBarcodes (הזמנות, מעטפות). הכפתורים וההודעות בתוך האזור שמוסתר בהדפסה.
//
// מוצג רק כשהמוצר מפעיל showBarcodes וגם REACT_APP_ENABLE_BARCODES=true (ב-frontend/.env.local,
// שלא נכנס לגיט) - כך הבנייה לייצור לא משתנה. כשהקידוד יעבור לשרת, מחליפים רק את מקור
// המיפוי (barcodeStore), לא את העמוד ולא את התבנית.
import { useLayoutEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import {
  buildBarcodeMap,
  clearBarcodeStore,
  listRowsWithoutBarcode,
  loadBarcodeStore,
  lookupShipmentBarcode,
  parseCodedCsv,
  saveBarcodeStore,
  summarizeForRows,
} from '../utils/barcodeStore';
import { getExcelColumns } from '../services/excelColumnsCache';
import { NO_SHIPMENT_ISSUES, measureShipmentIssues } from './ShipmentBarcode';
import { isBarcodeFeatureEnabled } from '../utils/barcodeSpec';
import { MODAL_TEXTS } from '../pages/HardCodePage';
import { buildNameLine, detectPrintLanguage, splitHebrewGreeting } from '../pages/PrintPreviewPage';
import { createPrintFlagGetter } from './EnvelopeSheet';

const INVALID_EXAMPLES = 5;
const MISSING_NAMES_SHOWN = 20;

// השם בלבד: כפי שהוא מודפס, אבל בלי "לכבוד" (ובלי פנייה באנגלית). בלי שם - המפתח, ואם גם
// הוא חסר - "(בלי שם)"
function recipientName(row, getPrintFlag) {
  const printLanguage = detectPrintLanguage(row, getPrintFlag);
  const fullLine = buildNameLine(row, getPrintFlag, printLanguage, '');
  const name = splitHebrewGreeting(fullLine, printLanguage, false, false).nameLine.trim();
  return name || row?.hashCode || MODAL_TEXTS.BARCODE_MISSING_NO_NAME;
}

export function isShipmentBarcodeEnabled(product) {
  return Boolean(product?.showBarcodes) && isBarcodeFeatureEnabled();
}

function readFileText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file, 'utf-8');
  });
}

const sameIssues = (a, b) => Object.keys(NO_SHIPMENT_ISSUES).every((key) => a[key] === b[key]);

// המצב של הברקודים בעמוד. containerRef - הדפים עצמם, כדי למדוד חפיפה ויציאה מהחלק.
// layout, rows ו-placement - כדי למדוד מחדש כשהם משתנים. placement - הפינה שנבחרה
// (resolveShipmentPlacement), ועוברת לכל דף יחד עם הברקוד
export function useShipmentBarcodes({ enabled, rows, containerRef, layout, placement = null }) {
  const [store, setStore] = useState(() => (enabled ? loadBarcodeStore() : null));
  const [report, setReport] = useState(null);
  const [issues, setIssues] = useState(NO_SHIPMENT_ISSUES);
  const active = enabled && Boolean(store);
  const placementKey = JSON.stringify(placement ?? null);

  useLayoutEffect(() => {
    let cancelled = false;
    const measure = () => {
      if (cancelled) return;
      const next = active ? measureShipmentIssues(containerRef.current) : NO_SHIPMENT_ISSUES;
      setIssues((current) => (sameIssues(current, next) ? current : next));
    };
    measure();
    // הכתב משפיע על רוחב השורות - מודדים שוב כשהכתבים נטענו
    document.fonts?.ready?.then(measure).catch(() => {});
    return () => { cancelled = true; };
  }, [active, store, rows, layout, containerRef, placementKey]);

  const loadFile = async (file) => {
    if (!file) return;
    let parsed;
    try {
      parsed = parseCodedCsv(await readFileText(file));
    } catch {
      setReport({ error: 'unreadable', fileName: file.name });
      return;
    }
    let columnDefs = [];
    try {
      columnDefs = (await getExcelColumns()) ?? [];
    } catch {
      columnDefs = []; // בלי הגדרות העמודות - רק שמות טכניים מזוהים, ואז יש אזהרה על עמודות הכתובת
    }
    const result = buildBarcodeMap(parsed, Array.isArray(columnDefs) ? columnDefs : []);
    if (result.error) {
      setReport({ error: result.error, fileName: file.name });
      return;
    }
    const next = {
      fileName: file.name,
      loadedAt: new Date().toISOString(),
      entries: result.entries,
      missingAddressFields: result.missingAddressFields,
    };
    const saved = saveBarcodeStore(next);
    setStore(next);
    setReport({ fileName: file.name, totalRows: result.totalRows, invalid: result.invalid, saved });
  };

  const clear = () => {
    clearBarcodeStore();
    setStore(null);
    setReport(null);
  };

  return {
    enabled,
    store,
    report,
    issues,
    summary: active ? summarizeForRows(rows, store) : null,
    missingRows: active ? listRowsWithoutBarcode(rows, store) : [],
    lookup: (row) => {
      const found = active ? lookupShipmentBarcode(row, store) : null;
      return found && placement ? { ...found, placement } : found;
    },
    loadFile,
    clear,
  };
}

// הנמענים בלי ברקוד, בשמות. עד MISSING_NAMES_SHOWN שמות, ואחריהם "ועוד N"
function MissingBarcodeList({ rows }) {
  const getPrintFlag = createPrintFlagGetter();
  const shown = rows.slice(0, MISSING_NAMES_SHOWN);
  const more = rows.length - shown.length;
  return (
    <Alert severity="warning" sx={{ mt: 1 }} data-shipment-missing="">
      <div>{MODAL_TEXTS.BARCODE_MISSING_LIST(rows.length)}</div>
      <Box component="ul" sx={{ m: 0, mt: 0.5, pr: 2.5, pl: 0 }}>
        {shown.map((row, index) => (
          <li key={row.id ?? row.hashCode ?? index} data-shipment-missing-name="">{recipientName(row, getPrintFlag)}</li>
        ))}
      </Box>
      {more > 0 && <div>{MODAL_TEXTS.BARCODE_MISSING_MORE(more)}</div>}
    </Alert>
  );
}

export default function ShipmentBarcodeTools({ barcodes, rowsCount }) {
  const inputRef = useRef(null);
  if (!barcodes?.enabled) return null;
  const { store, report, issues, summary, missingRows = [] } = barcodes;

  const onFileChosen = async (event) => {
    const file = event.target.files?.[0];
    // מאפסים כדי שבחירה חוזרת של אותו קובץ (אחרי הרצה מחדש של הכלי) תיטען שוב
    event.target.value = '';
    await barcodes.loadFile(file);
  };

  const warnings = [];
  if (report?.saved === false) warnings.push(MODAL_TEXTS.BARCODE_SAVE_FAILED);
  if (summary?.addressChanged > 0) warnings.push(MODAL_TEXTS.BARCODE_ADDRESS_CHANGED(summary.addressChanged));
  if (summary?.matched > 0 && store?.missingAddressFields?.length > 0) warnings.push(MODAL_TEXTS.BARCODE_NO_ADDRESS_COLUMNS);
  if (issues.overlap > 0) warnings.push(MODAL_TEXTS.BARCODE_OVERLAP(issues.overlap));
  if (issues.senderOverlap > 0) warnings.push(MODAL_TEXTS.BARCODE_SENDER_OVERLAP(issues.senderOverlap));
  if (issues.outside > 0) warnings.push(MODAL_TEXTS.BARCODE_OUTSIDE(issues.outside));
  const invalid = report?.invalid ?? [];

  return (
    <Box data-shipment-tools="" mb={2}>
      <Stack direction="row" spacing={1} alignItems="center">
        <Button variant="outlined" size="small" onClick={() => inputRef.current?.click()}>
          {MODAL_TEXTS.BARCODE_LOAD_BUTTON}
        </Button>
        {store && (
          <Button variant="text" size="small" color="inherit" onClick={barcodes.clear}>
            {MODAL_TEXTS.BARCODE_CLEAR_BUTTON}
          </Button>
        )}
        <input ref={inputRef} type="file" accept=".csv,text/csv" hidden data-shipment-file="" onChange={onFileChosen} />
      </Stack>

      {report?.error && (
        <Alert severity="error" sx={{ mt: 1 }}>{MODAL_TEXTS.BARCODE_FILE_ERROR(report.error)}</Alert>
      )}

      {store && summary && (
        <Alert severity="info" sx={{ mt: 1 }} data-shipment-summary="">
          <div>{MODAL_TEXTS.BARCODE_LOADED_FROM(store.fileName, store.loadedAt)}</div>
          {report && !report.error && (
            <div>{MODAL_TEXTS.BARCODE_LOAD_SUMMARY({ totalRows: report.totalRows, invalid: invalid.length })}</div>
          )}
          <div>{MODAL_TEXTS.BARCODE_MATCH_SUMMARY({ matched: summary.matched, total: rowsCount, withoutBarcode: summary.withoutBarcode })}</div>
          {invalid.length > 0 && (
            <>
              <div>{MODAL_TEXTS.BARCODE_INVALID_EXAMPLES}</div>
              {invalid.slice(0, INVALID_EXAMPLES).map(({ line, reason, value }) => (
                <div key={`${line}-${reason}`}>{MODAL_TEXTS.BARCODE_INVALID_LINE(line, reason, value)}</div>
              ))}
            </>
          )}
        </Alert>
      )}

      {warnings.map((warning) => (
        <Alert key={warning} severity="warning" sx={{ mt: 1 }}>{warning}</Alert>
      ))}

      {/* לפני ההדפסה ולא אחריה: אין דרך אמינה לדעת מתי ההדפסה הסתיימה */}
      {missingRows.length > 0 && <MissingBarcodeList rows={missingRows} />}

      {summary?.matched > 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          {MODAL_TEXTS.BARCODE_PRINT_SCALE_HINT}
        </Typography>
      )}
    </Box>
  );
}
