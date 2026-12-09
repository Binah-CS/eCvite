import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box,Button,Paper,Stack,Typography,TextField,Chip,Menu,MenuItem,IconButton,Popper,Dialog,DialogTitle,DialogContent,DialogContentText,DialogActions,Table,TableHead,TableBody,TableRow,TableCell,TableContainer,CircularProgress,Tooltip,} from '@mui/material';
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown';
import CloseIcon from '@mui/icons-material/Close';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import AddIcon from '@mui/icons-material/Add';
import { DataGrid, useGridApiRef, gridFilteredSortedRowEntriesSelector } from '@mui/x-data-grid';
import * as XLSX from 'xlsx';
import { getExcelColumns } from '../services/excelColumnsCache';
import ExcelImport from './ExcelImport';
import api from '../services/api';
import { buildIdentityKey } from '../utils/recipientIdentity';
import { useContext } from 'react';
import FilterListIcon from '@mui/icons-material/FilterList';
import FilterBuilder, { valueLabel, newCondition } from './FilterBuilder';
import { ColumnFilterContext, ColumnFilterButton, ColumnFilterMenu } from './ColumnValueFilter';
import { applyColumnFilters, collectColumnValues, conditionsToFilters, withoutColumnFilter } from '../utils/columnFilters';
import { VisibleRowsContext } from '../utils/visibleRowsContext';

// מספר בית: ספרות, ואפשר אות אחת בסוף (כמו "12" או "12א")
const HOUSE_NO_PATTERN = /^\d+[a-zA-Zא-ת]?$/;

// שדות מערכת/ביקורת (לא "פרטי אורח") - לא מנוהלים דרך excel_columns, נשארים קבועים בקוד
const systemColumns = [
  { field: 'hashCode', headerName: 'מפתח', flex: 1, minWidth: 90, editable: false },
  { field: 'changed', headerName: 'שונה', flex: 0.6, minWidth: 70, editable: false, type: 'boolean' },
  { field: 'changeDate', headerName: 'תאריך שינוי', flex: 0.8, minWidth: 90, editable: false },
  { field: 'changeBy', headerName: 'שונה ע"י', flex: 0.8, minWidth: 90, editable: false },
  { field: 'createdBy', headerName: 'נוצר ע"י', flex: 0.8, minWidth: 90, editable: false },
];

const SYSTEM_FIELDS_HIDDEN_BY_DEFAULT = {
  hashCode: false,
  changed: false,
  changeDate: false,
  changeBy: false,
  createdBy: false,
};

// עמודות כתובת - מהן אפשר להעביר ערך שלא מתאים לעמודת "הערת כתובת" (קליק ימני על התא)
const ADDRESS_FIELDS = ['country', 'city', 'neighborhood', 'street', 'houseNo'];

// שוליים קבועים בקצה הטבלה, משוריינים לאייקוני המחיקה/הסטוריה/הוספה הצפים (ר'
// hoveredRow למטה) - ה-DataGrid מקבל קופסה צרה יותר בדיוק ברוחב הזה (paddingInlineEnd),
// כך שאף עמודה, לא משנה כמה תורחב, לא יכולה לרנדר לתוך השטח הזה בכלל
const ROW_ICON_GUTTER_PX = 80;

// עיצוב משותף לכפתורי סרגל הכלים העליון (בטל סינון/מיון, יצוא, הוסף שורה, שמור) -
// כדי שכולם ייראו אחידים בלי להעתיק את אותו אובייקט סגנון בכל כפתור בנפרד
const TOOLBAR_BUTTON_SX = {
  borderRadius: 2,
  textTransform: 'none',
  fontWeight: 600,
  bgcolor: '#ffffff',
  color: '#1e293b',
  borderColor: '#60a5fa',
  py: 0.15,
  px: 1,
  fontSize: '0.75rem',
  '&:hover': { bgcolor: '#eff6ff', borderColor: '#60a5fa' },
};

// "שורות בעמוד" (25/50/100) נשמר בדפדפן (localStorage, לכל מחשב/דפדפן בנפרד) - בלי
// זה הטבלה חזרה ל-25 בכל רענון או מעבר להגדרות וחזרה. try/catch - localStorage
// יכול לזרוק (חלון גלישה פרטית, חסימת אחסון), ואז פשוט נשארים עם ברירת המחדל
const PAGE_SIZE_OPTIONS = [25, 50, 100];
const PAGE_SIZE_STORAGE_KEY = 'recipientsTable.pageSize';

function readSavedPageSize() {
  try {
    const saved = Number(localStorage.getItem(PAGE_SIZE_STORAGE_KEY));
    return PAGE_SIZE_OPTIONS.includes(saved) ? saved : PAGE_SIZE_OPTIONS[0];
  } catch {
    return PAGE_SIZE_OPTIONS[0];
  }
}

function savePageSize(pageSize) {
  try {
    localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(pageSize));
  } catch {
    // לא קריטי - הבחירה פשוט לא תיזכר בפעם הבאה
  }
}

// החיפוש, צ'יפי הסינון, חלון "סינון" והמיון - נשמרים ללשונית (sessionStorage) לפי המשתמשת,
// כדי שחזרה לטבלה (מהתצוגה המקדימה / מההגדרות) תחזיר אותה בדיוק כמו שעזבו אותה (#142).
// לאורך השימוש המקומי בלבד, כמו באקסל - נמחק ביציאה מהמשתמש (ר' handleLogout)
export function tableViewStorageKey(phone) {
  return `tableView-${phone}`;
}

function readSavedTableView(phone) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(tableViewStorageKey(phone)));
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

// תרגום סוג הפעולה מטבלת recipients_history (נקבע ע"י ה-trigger בבסיס הנתונים,
// TG_OP הסטנדרטי של פוסטגרס) לתצוגה בעברית בחלונית ההסטוריה
const HISTORY_OPERATION_LABELS = { INSERT: 'יצירה', UPDATE: 'עדכון', DELETE: 'מחיקה' };

// ברירת המחדל לכל קבוצת כפילות היא תמיד "השאר את שתיהן" - גם כשיש בקבוצה שורה
// חדשה מול נמען קיים עם אותה זהות בדיוק. כדי שזה יעבוד בפועל (ולא ימוזג בשרת
// לרשומה אחת, כי אותם 7 שדות זהות מייצרים את אותו hash_code) - handleConfirmDuplicates
// למטה מוסיפה "מלח" (duplicateSalt) לכל שורה חדשה שנבחרה להישאר, שכופה עליה
// hash שונה בכוונה
const DUPLICATE_GROUP_DEFAULT_CHOICE = 'both';

// קוראת את "זיכרון המקור" (ר' moveValueToAddressNote) - JSON שנשמר בעמודה נפרדת
// (addressNoteSources, לא מוצג בטבלה בכלל) ומתאר אילו ערכים בהערת הכתובת הועברו
// מאיזה שדה. זה מה שמאפשר להציע "החזר ל-X" בלי שום סימן נראה בטקסט של ההערה עצמה
function parseAddressNoteTags(sourcesJson, fieldDefs) {
  let sources;
  try {
    sources = JSON.parse(sourcesJson || '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(sources)) return [];
  return sources
    .map((entry) => {
      if (!entry || !ADDRESS_FIELDS.includes(entry.field) || !entry.value) return null;
      const label = fieldDefs.find((f) => f.technicalName === entry.field)?.displayName || entry.field;
      return { field: entry.field, value: entry.value, label };
    })
    .filter(Boolean);
}

// המיון המובנה של הטבלה (Intl.Collator() בלי locale) לא ממיין נכון לפי א'-ב' עברי -
// collator עם locale 'he' ממיין נכון, וגם numeric:true נותן סדר טבעי למספרים (כמו במספר בית)
const hebrewCollator = new Intl.Collator('he', { numeric: true, sensitivity: 'base' });

// מודדת את הרוחב האמיתי (בפיקסלים) של טקסט כותרת עמודה, בגופן שבו היא באמת מוצגת
// (ר' ColumnHeader למטה) - מדויקת הרבה יותר מהערכה גסה לפי מספר תווים, כדי שהרוחב
// האוטומטי של עמודה יתאים בדיוק לטקסט ולא יחתוך אותו ב-"...". קנבס אחד משותף לכל
// המדידות (לא נוצר מחדש בכל קריאה) - measureText לא תלוי בכלל בכך שהקנבס מחובר לעץ ה-DOM
let measureCanvasContext = null;
function measureHeaderTextWidth(text) {
  if (!measureCanvasContext) {
    measureCanvasContext = document.createElement('canvas').getContext('2d');
  }
  measureCanvasContext.font = '700 14px "Rubik", "Segoe UI", Arial, sans-serif';
  return measureCanvasContext.measureText(text).width;
}

// כשעמודה שממיינים בה שווה בין שתי שורות (לדוגמה שתי שורות עם אותו שם פרטי) - "תת המיון"
// שובר את השוויון לפי שרשרת עמודות נוספות שהמשתמשת בוחרת בעצמה (אפשר כמה, לפי סדר עדיפות),
// כל אחת לפי א'-ב'. ה-DataGrid בגרסה הזו (Community) תומך רק בעמודת מיון אחת בו-זמנית,
// אז זו הדרך היחידה לקבל בפועל "מיון בתוך מיון" בלי לשדרג לגרסת Pro בתשלום
function createTextSortComparator(field, secondaryFields) {
  return (value1, value2, param1, param2) => {
    const primary = hebrewCollator.compare(String(value1 ?? ''), String(value2 ?? ''));
    if (primary !== 0) return primary;

    const row1 = param1.api.getRow(param1.id);
    const row2 = param2.api.getRow(param2.id);
    for (const secondaryField of secondaryFields) {
      if (secondaryField === field) continue;
      const secondary = hebrewCollator.compare(
        String(row1?.[secondaryField] ?? ''),
        String(row2?.[secondaryField] ?? '')
      );
      if (secondary !== 0) return secondary;
    }
    return 0;
  };
}

// כותרת עמודה מותאמת אישית: מיון קורה רק בלחיצה על חץ המיון הקטן (לא בכל מקום
// בכותרת, כמו שהיה בברירת המחדל של הרכיב) - ודאבל-קליק על שם העמודה "משחרר" אותה
// לגרירה, כדי לסדר מחדש את מיקום העמודות. הרחבה/הצרה נעשית ע"י גרירת הקו הדק שבצד
// העמודה. שתי התכונות (גרירה וסידור, הרחבה) לא קיימות בגרסה החינמית של ה-DataGrid
// (הן פיצ'ר בתשלום, Pro) ולכן נבנו כאן ידנית מאפס
function ColumnHeader({
  headerName,
  field,
  sortDirection,
  onSortClick,
  isDragArmed,
}) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', width: '100%', height: '100%', position: 'relative', zIndex: 2, pr: '24px' }}>
      <Typography
        noWrap
        data-column-title="true"
        sx={{
          fontWeight: 700,
          color: '#4b5563',
          fontFamily: '"Rubik", "Segoe UI", Arial, sans-serif',
          letterSpacing: '0.01em',
          fontSize: 'inherit',
          cursor: isDragArmed ? 'grabbing' : 'grab',
          bgcolor: isDragArmed ? '#eff6ff' : 'transparent',
          borderRadius: 1,
          px: 0.5,
          flex: 1,
          minWidth: 0,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {headerName}
      </Typography>
      <ColumnFilterButton field={field} headerName={headerName} />
      <IconButton
        size="small"
        data-sort-icon="true"
        onClick={(event) => {
          event.stopPropagation();
          onSortClick(field);
        }}
        sx={{ p: 0.25, flexShrink: 0 }}
      >
        {sortDirection === 'asc' ? (
          <ArrowUpwardIcon sx={{ fontSize: 14 }} />
        ) : sortDirection === 'desc' ? (
          <ArrowDownwardIcon sx={{ fontSize: 14 }} />
        ) : (
          <ArrowUpwardIcon sx={{ fontSize: 14, opacity: 0.25 }} />
        )}
      </IconButton>
    </Box>
  );
}

export default function DataTable({ records, loading, onSave, onAutoSave, onSelectionChange, onDeleteRows, initialSelectedIds, onImport, onOpenPrint, columnPreferences, profileMenu, onColumnOrderChange, phone, saveRef }) {
  const [rows, setRows] = useState(records);
  const [selectionModel, setSelectionModel] = useState(initialSelectedIds || []);
  const [activeRowId, setActiveRowId] = useState(null);
  const [savedTableView] = useState(() => readSavedTableView(phone));
  const [sortModel, setSortModel] = useState(Array.isArray(savedTableView.sortModel) ? savedTableView.sortModel : []);
  const [activeFilters, setActiveFilters] = useState(Array.isArray(savedTableView.activeFilters) ? savedTableView.activeFilters : []);
  const [inputValue, setInputValue] = useState(typeof savedTableView.inputValue === 'string' ? savedTableView.inputValue : '');
  const [fieldDefs, setFieldDefs] = useState([]);
  const [keyboardRange, setKeyboardRange] = useState(null); // { rowIds, fields } לבחירת Ctrl+Shift+חץ
  const [findReplaceOpen, setFindReplaceOpen] = useState(false);
  const [findValue, setFindValue] = useState('');
  const [replaceValue, setReplaceValue] = useState('');

  const [problemQueue, setProblemQueue] = useState([]); // תור התאים שקופצים ביניהם לתיקון (כפתור "תיקון שדות") - {id, field}
  const [duplicateGroups, setDuplicateGroups] = useState([]); // [[row, row, ...], ...] - קבוצות שורות עם אותה זהות (בעל/אישה/שם משפחה/טלפון/כתובת)
  const [duplicateChoices, setDuplicateChoices] = useState({}); // groupIndex -> 'both' | id של השורה שנשארת
  const [duplicateDialogOpen, setDuplicateDialogOpen] = useState(false);
  const duplicateDialogOpenRef = useRef(duplicateDialogOpen); // ל-Ctrl+S - לא לפתוח שוב את חלונית הכפילויות כשהיא כבר פתוחה
  duplicateDialogOpenRef.current = duplicateDialogOpen;
  const [contextMenu, setContextMenu] = useState(null); // { mouseX, mouseY, id, field } - קליק ימני על תא בשורה
  const [exportMenuAnchor, setExportMenuAnchor] = useState(null); // כפתור "יצוא" - תפריט הדפסת מדבקות / הורדת קובץ
  const [secondarySortFields, setSecondarySortFields] = useState([]); // תת-מיון: שרשרת עמודות לשבירת שוויון, לפי בחירת המשתמשת
  const [columnOrder, setColumnOrder] = useState(null); // null = סדר ברירת המחדל (defaultOrder) - אחרת מערך שמות שדות בסדר שהמשתמשת גררה
  const [columnWidths, setColumnWidths] = useState({}); // technicalName -> רוחב בפיקסלים, רק לעמודות שהורחבו/צומצמו ידנית
  const [minWidthOverrides, setMinWidthOverrides] = useState({}); // technicalName -> רוחב מינימלי מתוקן (רשת ביטוח נגד חיתוך כותרות, למטה) - עמודת flex עדיין גדלה, רק עם רצפה גבוהה יותר
  const [dragArmedField, setDragArmedField] = useState(null); // איזו עמודה "משוחררת" לגרירה אחרי דאבל-קליק על הכותרת שלה
  const dragTrackingRef = useRef(null); // { field, startX, startY, moved } בזמן גרירת עמודה לסידור מחדש
  const resizingRef = useRef(null); // { field, startX, startWidth } בזמן גרירת קו ההרחבה
  const onColumnOrderChangeRef = useRef(onColumnOrderChange);
  useEffect(() => {
    onColumnOrderChangeRef.current = onColumnOrderChange;
  }, [onColumnOrderChange]);
  const appliedInitialSelection = useRef(false);
  const ctrlAStageRef = useRef(false);
  const apiRef = useGridApiRef();
  // ה-columns מחושבות רק פעם אחת (memo תלוי ב-fieldDefs) והפעולות שבתוכן (renderCell)
  // צריכות תמיד את השורות העדכניות ביותר - לכן משתמשים ב-ref ולא סוגרים על rows ישירות
  const rowsRef = useRef(rows);

  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);
  const gridContainerRef = useRef(null);
  // דגל שמסמן שהיציאה מהשדה (blur) הבאה נגרמה ע"י Enter (ולא ע"י לחיצת עכבר על שדה
  // אחר) - נקבע ממש לפני ה-blur() היזום, ונקרא/מתאפס ב-handleFocusOut. רק Enter אמור
  // לגרום לקפיצה האוטומטית לתיקון הבא; לחיצת עכבר על שדה אחר צריכה לתת לערוך אותו
  // בשקט, גם אם זה בטעות פותר תא תיקון קודם
  const blurredViaEnterRef = useRef(false);
  const suppressNextJumpRef = useRef(false);
  const problemQueueRef = useRef(problemQueue);
  useEffect(() => {
    problemQueueRef.current = problemQueue;
  }, [problemQueue]);

  // ל-DataGrid (בגרסה הזו) אין prop מובנה של onCellContextMenu - לכן מאזינים ישירות
  // לאירוע contextmenu הטבעי של הדפדפן על הקונטיינר, ומזהים את התא/שורה לפי data-field/data-id
  useEffect(() => {
    const container = gridContainerRef.current;
    if (!container) return undefined;

    const handleNativeContextMenu = (event) => {
      const cellEl = event.target.closest('.MuiDataGrid-cell');
      if (!cellEl) return;
      // קליק ימני על כל תא בשורה פותח את תפריט השורה (מחיקה, הוספה מעל/מתחת, היסטוריה - #95).
      // בעמודות כתובת יש בו גם "העבר להערת כתובת", ובעמודת הערת הכתובת - "החזר ל..."
      const field = cellEl.getAttribute('data-field');
      const rowEl = event.target.closest('.MuiDataGrid-row');
      const id = rowEl ? rowEl.getAttribute('data-id') : null;
      if (!id) return;

      event.preventDefault();
      setContextMenu({ mouseX: event.clientX + 2, mouseY: event.clientY - 6, id, field });
    };

    container.addEventListener('contextmenu', handleNativeContextMenu);
    return () => container.removeEventListener('contextmenu', handleNativeContextMenu);
  }, []);

  // כפתור מחיקה צף שנשאר תמיד באותו קצה קבוע של המסך (לא בתוך עמודה של הטבלה עצמה) -
  // כי ה-DataGrid בגרסה הזו ממקם את התאים שלו בעצמו (position אבסולוטי), וזה מתנגש עם
  // ניסיון להצמיד עמודה רגילה. במקום זה עוקבים אחרי מיקום השורה שבריחוף ומציירים מעליה.
  const [hoveredRow, setHoveredRow] = useState(null); // { id, top, height, inGutter }
  // תפריט "הוסף שורה מעל/מתחת" - נפתח מאייקון ה-"+" ליד הפח/היסטוריה (ר' JSX למטה)
  // left/top (לא anchorEl!) - אם היינו מצמידים את התפריט לאלמנט ה-DOM של האייקון
  // עצמו, הוא עלול "להתנתק" ממנו: האייקון מצויר רק כש-hoveredRow אמת, ופתיחת
  // התפריט (ה-backdrop השקוף שלו) יכולה לגרום לעכבר "לצאת" מתחום הטבלה ולאפס את
  // hoveredRow מיד - מה שמסיר את האייקון מה-DOM ממש באותו רגע שהתפריט מנסה
  // להתמקם לפיו, וה-browser ממקם אותו ב-(0,0), בפינת המסך, במקום ליד השורה
  const [insertMenu, setInsertMenu] = useState(null); // { left, top, rowId }
  // המיקום (Y) והקשר האחרונים של העכבר, נשמרים גם מחוץ ל-useEffect של ה-mousemove
  // (ר' למטה) - כדי שאפשר יהיה "לחשב מחדש" את hoveredRow מול מיקום עדכני של השורות
  // בלי שהעכבר יזוז בפועל (ר' useEffect השני, על rows, שמשתמש בזה אחרי מחיקה)
  const lastMouseRef = useRef({ clientY: null, inGutter: false });

  // מזהה שורה לפי גובה נתון (Y) מול המלבן של כל שורה, לא לפי "מעל איזה אלמנט ה-DOM
  // העכבר נמצא" - כי השוליים השמורים לאייקונים (ROW_ICON_GUTTER_PX) הם שטח ריק מחוץ
  // לרינדור של ה-DataGrid עצמו, בלי שום .MuiDataGrid-row שם. בדיקה לפי אלמנט DOM
  // הייתה מאפסת את הריחוף (ורק אז מסתירה את האייקונים) ברגע שהעכבר עוזב את תא
  // הטבלה ונכנס לשוליים - מה שמנע גלישה ישירה מהטבלה אל האייקונים באותה תנועה.
  // פונקציה משותפת (לא רק inline בתוך handleMouseMove) כדי שגם ה-useEffect השני,
  // שמחשב מחדש אחרי שינוי ב-rows בלי תנועת עכבר אמיתית, ישתמש באותה לוגיקה בדיוק
  const computeHoveredRowAt = (clientY, inGutter) => {
    const container = gridContainerRef.current;
    if (!container || clientY === null) return null;
    const containerRect = container.getBoundingClientRect();
    const rowEls = container.querySelectorAll('.MuiDataGrid-row');
    for (const rowEl of rowEls) {
      const rect = rowEl.getBoundingClientRect();
      if (clientY >= rect.top && clientY <= rect.bottom) {
        const id = rowEl.getAttribute('data-id');
        const top = rect.top - containerRect.top;
        const height = rect.height;
        return { id, top, height, inGutter };
      }
    }
    return null;
  };

  // אחרי שרשימת השורות משתנה (בעיקר: מחיקת שורה דרך אייקון הפח) - hoveredRow עדיין
  // מצביע על המיקום/מזהה *הישנים* (מחושב רק ב-mousemove אמיתי, לא בשינוי תוכן מתחת
  // לעכבר שלא זז בפועל) - בלי זה, מחיקת שתי שורות ברצף מאותו מיקום עכבר (בלי להזיז
  // אותו בין הלחיצות) "מפספסת" את השנייה: האייקון מצויר נכון (במיקום הנכון ויזואלית,
  // כי זה פשוט המקום של השורה הבאה עכשיו), אבל ה-id ששמור ב-hoveredRow עדיין שייך
  // לשורה שכבר נמחקה - מחיקה "בלי אפקט" של מזהה שכבר לא קיים. מחשבים מחדש כאן מול
  // המיקום האחרון הידוע של העכבר (לא אירוע mousemove חדש) ברגע שה-DOM כבר התעדכן
  useEffect(() => {
    if (lastMouseRef.current.clientY === null) return;
    setHoveredRow(computeHoveredRowAt(lastMouseRef.current.clientY, lastMouseRef.current.inGutter));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  useEffect(() => {
    const container = gridContainerRef.current;
    if (!container) return undefined;

    // querySelectorAll + getBoundingClientRect על כל שורה הוא חישוב layout יקר (כופה
    // reflow) - להריץ אותו בכל אירוע mousemove בנפרד (יכול לירות הרבה יותר מ-60 בשנייה)
    // גורם לעומס שמעכב את הצביעה הטבעית (CSS :hover) של השורה עצמה, בדיוק העיכוב/קפיצה
    // שתוארה. requestAnimationFrame מגביל את החישוב לכל היותר פעם אחת לפריים
    let rafId = null;
    // האם העכבר נמצא כרגע מעל שורה אמיתית ב-DOM, או בשוליים הריקים (מחוץ לרינדור
    // של ה-DataGrid) - נקבע לפי event.target, לא לפי חישוב Y. חשוב כי app-row-hovered
    // (למטה, ב-getRowClassName) חייב לפעול אך ורק בשוליים: hoveredRow מתעדכן דרך
    // requestAnimationFrame (מפגר מטבעו כרבע-שנייה אחרי אירועי עכבר אמיתיים), אז אם
    // הוא היה שולט בצביעה גם כשעומדים ממש על שורה, בתנועה מהירה בין שורות הוא "מפגר"
    // אחרי ה-hover הטבעי (מיידי, ללא עיכוב בכלל) של הדפדפן - וזה נראה כמו שורה תקועה
    // שנשארת צבועה רגע אחרי שעוזבים אותה. בתוך שורה אמיתית, ה-hover הטבעי (:hover)
    // כבר מטפל בצביעה בלי שום מעורבות של ה-state הזה, ולכן בלי שום פיגור אפשרי
    const handleMouseMove = (event) => {
      if (event.target.closest('[data-row-delete-icon], [data-row-history-icon], [data-row-insert-icon]')) return;
      // תמיד מעדכן את המיקום העדכני ביותר, גם כשכבר יש פריים ממתין - כדי שהחישוב
      // בפועל (למטה) יריץ מול מיקום העכבר האמיתי ברגע שהפריים רץ, לא מול המיקום
      // שהיה כשה-mousemove *הראשון* בפריים הזה תזמן אותו (שהיה נשאר "תקוע" לולא זה)
      lastMouseRef.current = { clientY: event.clientY, inGutter: !event.target.closest('.MuiDataGrid-row') };
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        const { clientY, inGutter } = lastMouseRef.current;
        setHoveredRow((prev) => {
          const next = computeHoveredRowAt(clientY, inGutter);
          if (prev && next && String(prev.id) === String(next.id) && prev.top === next.top && prev.height === next.height && prev.inGutter === next.inGutter) return prev;
          if (prev === null && next === null) return prev;
          return next;
        });
      });
    };

    const handleMouseLeave = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastMouseRef.current = { clientY: null, inGutter: false };
      setHoveredRow(null);
    };

    container.addEventListener('mousemove', handleMouseMove);
    container.addEventListener('mouseleave', handleMouseLeave);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      container.removeEventListener('mousemove', handleMouseMove);
      container.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);


  // סדר העמודות ומה מוצג כברירת מחדל נקבעים ב-excel_columns (ב-Neon), לא בקוד -
  // נטען פעם אחת (getExcelColumns ממטמנת) ולא בכל טעינה מחדש
    useEffect(() => {
        getExcelColumns()
            .then((data) => {
                console.log("EXCEL COLUMNS:", data);
                setFieldDefs(data);
            })
            .catch((err) => {
                console.log("COLUMN ERROR:", err);
                setFieldDefs([]);
            });
    }, []);
  // ברשומות שמגיעות מהשרת החדש (Recipients) אין יותר שדה id מספרי - המזהה הייחודי
  // האמיתי הוא ה-hashCode (מפתח ראשי של הטבלה בפועל) - ה-DataGrid חייב שדה id ייחודי
  // לכל שורה, אז ממלאים אותו מה-hashCode כשהוא חסר
  useEffect(() => {
    setRows(records.map((r) => ({ ...r, id: r.id ?? r.hashCode })));
  }, [records]);

  // משחזרת פעם אחת בלבד את הבחירה שהייתה קיימת (חוזרים מתצוגה מקדימה), ברגע שהשורות נטענות
  useEffect(() => {
    if (!appliedInitialSelection.current && rows.length && initialSelectedIds && initialSelectedIds.length) {
      const matched = rows.filter((row) => initialSelectedIds.includes(row.id));
      if (matched.length) {
        onSelectionChange(matched);
      }
      appliedInitialSelection.current = true;
    }
  }, [rows, initialSelectedIds, onSelectionChange]);

// מקבצת שורות לפי אותה זהות (אותם שדות הזהות שמשמשים גם את ה-hash) ומחזירה רק קבוצות שיש בהן יותר משורה אחת - שורות עם זהות ריקה (כל השדות ריקים) לא נחשבות כפילות - כל שורה כזו נשארת לבדה
  const findDuplicateGroups = (rowsToCheck) => {
    const byKey = new Map();
    rowsToCheck.forEach((row) => {
      const key = buildIdentityKey(row);
      if (key.replace(/\|/g, '') === '') return;
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push(row);
    });
    // קבוצה שבה לכל השורות כבר יש hashCode משלה - כבר נפתרה בעבר (למשל "השאר את
    // שתיהן" בשמירה קודמת, שנתנה לכל שורה hash נפרד) - אין מה לשאול עליה שוב בכל
    // שמירה. רק קבוצה עם לפחות שורה אחת חדשה/לא-שמורה (בלי hashCode) היא באמת
    // התנגשות שממתינה להחלטה
    return Array.from(byKey.values()).filter(
      (group) => group.length > 1 && group.some((row) => !row.hashCode)
    );
  };

  // מעביר את מזהי המחיקה ישירות לפונקציית השמירה (onSave) במקום להסתמך על ה-state
  // הנפרד pendingDeleteHashCodes ב-DashboardPage - כי כשקוראים למחיקה ולשמירה
  // ברצף באותה קריאה סינכרונית (כמו ב-handleConfirmDuplicates למטה), ה-state ההוא
  // עוד לא הספיק להתעדכן בזמן ש-handleSave כבר קורא אותו (stale closure) - ref כי
  // צריך לשרוד גם אם השמירה נדחית דרך חלונית "יש שדות שגויים" (proceedAfterDuplicates
  // נקרא שוב, בלי extraDeleteIds, מ-handleSaveAnyway/handleFixProblemsNow)
  const pendingExtraDeleteIdsRef = useRef([]);

  // שדות חסרים/שגויים לא עוצרים את השמירה (ר' #82) - הם מוצגים ומתוקנים דרך כפתור
  // "תיקון שדות" הנפרד בסרגל הכלים, ושמירה תמיד נשמרת מיד כמו שהטבלה נמצאת
  const proceedAfterDuplicates = (rowsToSave, extraDeleteIds = []) => {
    if (extraDeleteIds.length) pendingExtraDeleteIdsRef.current = extraDeleteIds;
    const result = onSave(rowsToSave, pendingExtraDeleteIdsRef.current);
    pendingExtraDeleteIdsRef.current = [];
    return result;
  };

  // מחזירה את תוצאת השמירה (Promise של true/false מ-handleSave), או false כשנפתחה חלונית
  // השורות הזהות - אז השמירה תקרה רק אחרי שהמשתמשת תבחר בה (ר' "שמור והדפס", #142)
  const handleSaveClick = () => {
    const groups = findDuplicateGroups(rows);
    if (groups.length > 0) {
      setDuplicateGroups(groups);
      setDuplicateChoices({});
      setDuplicateDialogOpen(true);
      return false;
    }
    return proceedAfterDuplicates(rows);
  };

  // Ctrl+S (או Cmd+S במק) = לחיצה על "שמור", כולל בדיקת הכפילויות. ref כדי שהמאזין
  // (נרשם פעם אחת) תמיד יפעיל את handleSaveClick העדכני, עם השורות הנוכחיות. e.code
  // ולא e.key - כשהמקלדת בעברית המקש S כותב "ד", והקיצור צריך לעבוד בכל שפה. capture
  // כדי שיתפס לפני ה-DataGrid או קלט בתא שעוצרים את האירוע. preventDefault - בלי זה
  // הדפדפן פותח את חלון "שמירת הדף" שלו
  const saveShortcutRef = useRef(handleSaveClick);
  saveShortcutRef.current = handleSaveClick;
  // אותה שמירה בדיוק, גם לדשבורד - בשביל "שמור והדפס" (#142)
  if (saveRef) saveRef.current = handleSaveClick;
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (!(event.ctrlKey || event.metaKey) || event.code !== 'KeyS') return;
      event.preventDefault();
      if (duplicateDialogOpenRef.current) return;
      saveShortcutRef.current();
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, []);

  // לפי הבחירה של המשתמשת בכל קבוצה - 'both' או ה-id של השורה שנשארת. ברירת מחדל - בדיקה לא נבחרה נשארת 'both' (לא מוחקת בלי בחירה מפורשת)
  const handleConfirmDuplicates = () => {
    let updatedRows = rows;
    const idsToDelete = [];
    duplicateGroups.forEach((group, groupIndex) => {
      const choice = duplicateChoices[groupIndex] ?? DUPLICATE_GROUP_DEFAULT_CHOICE;
      if (choice === 'both') {
        // כל שורה חדשה (עוד לא נשמרה) בקבוצה שנשארת - מקבלת "מלח" ייחודי כדי שה-hash
        // שלה בשרת יצא שונה בכוונה מהרשומה הקיימת שאיתה היא חולקת את כל שאר השדות,
        // ולא תתמזג איתה בטעות (ר' Recipients.java generateRowHashCode)
        group.forEach((row) => {
          if (row.hashCode) return;
          const salt = `dup-${Date.now()}-${Math.random().toString(36).slice(2)}`;
          updatedRows = updatedRows.map((r) => (String(r.id) === String(row.id) ? { ...r, duplicateSalt: salt } : r));
        });
        return;
      }
      group.forEach((row) => {
        if (String(row.id) !== String(choice)) {
          updatedRows = updatedRows.filter((r) => String(r.id) !== String(row.id));
          idsToDelete.push(row.id);
        }
      });
    });
    setDuplicateDialogOpen(false);
    setDuplicateGroups([]);
    // מעדכנים את ה-state (rows) בכל מקרה שבו updatedRows השתנה - גם כשאין מחיקות
    // (רק "מלח" נוסף לשורה/שורות שנשארות "שתיהן") - כי אם יש שדות לא תקינים בטבלה,
    // proceedAfterDuplicates למטה יפתח את חלונית "שדות שגויים" בלי לשמור עדיין, ו"שמור
    // בכל זאת" (handleSaveAnyway) שולח את ה-state rows הזה בדיוק - בלי העדכון הזה,
    // המלח היה הולך לאיבוד וה-hash של השורה החדשה היה יוצא זהה לרשומה הקיימת
    if (updatedRows !== rows) {
      setRows(updatedRows);
      onAutoSave(updatedRows);
    }
    if (idsToDelete.length) {
      setSelectionModel((prev) => prev.filter((id) => !idsToDelete.includes(id)));
      // רושמים גם ב-state המתמשך (pendingDeleteHashCodes ב-DashboardPage), לא רק
      // מעבירים ל-onSave הזה במפורש - כדי שאם השמירה הנוכחית נכשלת/נדחית (שדות
      // שגויים וכו') המחיקה עדיין תישלח בפעם הבאה שבאמת שומרים, ולא תלך לאיבוד
      if (onDeleteRows) onDeleteRows(idsToDelete);
    }
    proceedAfterDuplicates(updatedRows, idsToDelete);
  };

  const handleCancelDuplicates = () => {
    setDuplicateDialogOpen(false);
    setDuplicateGroups([]);
  };

  // כפתור "תיקון שדות" - נכנסים לתהליך הקפיצה האוטומטית בין כל השדות החסרים/השגויים
  // שיש כרגע בטבלה (allProblems), בלי קשר לשמירה. לא שומר כלום בעצמו
  const handleShowProblems = () => {
    // מנקים סינון/מיון כדי שכל השורות יהיו גלויות בסדר קבוע - כדי שאפשר יהיה לקפוץ ביניהן
    setActiveFilters([]);
    setInputValue('');
    setSortModel([]);
    setProblemQueue(allProblems);
  };

  const handlePrintLabels = () => {
    setExportMenuAnchor(null);
    if (onOpenPrint) onOpenPrint();
  };

  // אותו שם כמו ב-fix/csv-export של רחלי (שם התוכן נכתב מחדש, בלי הכוכביות
  // בכותרות) - כדי שבמיזוג רק התוכן שלה יחליף את זה, בלי לשנות את מי שקורא לה
  const handleDownloadCsv = () => {
    setExportMenuAnchor(null);
    apiRef.current.exportDataAsCsv({ utf8WithBom: true });
  };

  // קובץ אקסל אמיתי (.xlsx) - בדיוק העמודות שמוצגות בטבלה, באותו סדר, והשורות כפי
  // שהן מוצגות (אחרי סינון ומיון), כמו ההורדה כ-CSV. בלי עמודת תיבות הסימון, בלי
  // ה"*" של שדות חובה בכותרות, "הדפסה" ככן/לא, וגיליון מימין לשמאל
  const handleDownloadXlsx = () => {
    setExportMenuAnchor(null);
    const columns = apiRef.current.getVisibleColumns().filter((col) => !col.field.startsWith('__') && col.headerName);
    const headers = columns.map((col) => String(col.headerName).replace(/\s*\*$/, ''));
    const body = gridFilteredSortedRowEntriesSelector(apiRef).map(({ model }) =>
      columns.map((col) => {
        const value = model[col.field];
        if (col.field === 'print') return value ? 'כן' : 'לא';
        return value ?? '';
      })
    );
    const sheet = XLSX.utils.aoa_to_sheet([headers, ...body]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, 'מוזמנים');
    workbook.Workbook = { Views: [{ RTL: true }] };
    XLSX.writeFile(workbook, 'רשימת מוזמנים.xlsx');
  };

  // שורה חדשה וריקה, עם id מקומי-לתצוגה בלבד (לא hashCode אמיתי - ר' handleSave)
  // - חלק מה-id-ים הקיימים הם hashCode (מחרוזת, לא מספר), מתעלמים מהם בחישוב הבא
  const buildBlankRow = (currentRows) => {
    const numericIds = currentRows.map((row) => Number(row.id)).filter((n) => Number.isFinite(n));
    const nextId = numericIds.length ? Math.max(...numericIds) + 1 : 1;
    return {
      id: nextId,
      prefix: '',
      man: '',
      woman: '',
      lastName: '',
      suffix: '',
      fatherName: '',
      motherName: '',
      phone: '',
      mail: '',
      country: 'ישראל',
      city: '',
      neighborhood: '',
      street: '',
      houseNo: '',
      addressNote: '',
      addressNoteSources: '',
      belongsTo: '',
      print: false,
    };
  };

  const handleAddRow = () => {
    setRows((prevRows) => [buildBlankRow(prevRows), ...prevRows]);

    // גוללים לשורה החדשה (תמיד נוספת בראש הרשימה) - אם המשתמשת גוללה למטה בטבלה
    // לפני שהוסיפה שורה, שלא תצטרך לחפש ידנית איפה היא נוספה
    setTimeout(() => {
      apiRef.current?.scrollToIndexes({ rowIndex: 0, colIndex: 0 });
    }, 0);
  };

  // הוספת שורה ריקה ממש לפני/אחרי שורה ספציפית - נקרא מה"+" שמופיע ליד הגבול
  // העליון/תחתון של שורה בריחוף (ר' hoveredRow). "לפני/אחרי" מתייחס למיקום
  // הנוכחי במערך rows (כלומר כפי שמוצג כרגע) - אם יש מיון/סינון פעיל, זה המיקום
  // בתצוגה הממוינת/מסוננת, לא בהכרח סדר הייבוא המקורי
  const handleInsertRowAt = (targetId, position) => {
    setRows((prevRows) => {
      const idx = prevRows.findIndex((row) => String(row.id) === String(targetId));
      if (idx === -1) return [buildBlankRow(prevRows), ...prevRows];
      const insertIdx = position === 'before' ? idx : idx + 1;
      const next = prevRows.slice();
      next.splice(insertIdx, 0, buildBlankRow(prevRows));
      return next;
    });
  };

  const handleDeleteRows = () => {
    const updatedRows = rows.filter((row) => !selectionModel.includes(row.id));
    setRows(updatedRows);
    setSelectionModel([]);
    onSelectionChange([]);
    onAutoSave(updatedRows);
    // מחיקה מפורשת מיידית בשרת - רק השורות שבאמת סומנו ונלחצו עליהן "מחק", לא לפי השוואת רשימה
    if (onDeleteRows) {
      onDeleteRows(selectionModel);
    }
  };

  // מחיקת שורה בודדת - כפתור הפח שמופיע בריחוף על שורה, בלי צורך לסמן אותה קודם
  const handleDeleteSingleRow = useCallback((id) => {
    const updatedRows = rowsRef.current.filter((row) => String(row.id) !== String(id));
    setRows(updatedRows);
    setSelectionModel((prev) => prev.filter((selectedId) => String(selectedId) !== String(id)));
    onAutoSave(updatedRows);
    if (onDeleteRows) {
      onDeleteRows([id]);
    }
  }, [onAutoSave, onDeleteRows]);

  // הסטוריה של נמען ספציפי - נטענת בלחיצה על אייקון ההסטוריה בשורה, מכל המשתמשות
  // שאי-פעם שינו את הנמען הזה (לא רק המשתמשת הנוכחית)
  const [historyDialog, setHistoryDialog] = useState(null); // { row, entries, loading }

  const handleOpenHistory = useCallback(async (row) => {
    // אם ה-phone עוד לא נטען (מרוץ עם טעינת המשתמשת) - לא שולחים בקשה בכלל, כי
    // השרת דורש אותו לבדיקת ההרשאה ויחזיר שגיאה שהייתה מוצגת כ"אין היסטוריה" בטעות
    if (!phone) {
      setHistoryDialog({ row, entries: [], loading: false, error: true });
      return;
    }
    setHistoryDialog({ row, entries: [], loading: true });
    try {
      const response = await api.getRecipientHistory(row.hashCode, phone);
      setHistoryDialog({ row, entries: response.data, loading: false });
    } catch (err) {
      console.error('לא ניתן היה לטעון את ההסטוריה של הנמען:', err);
      setHistoryDialog({ row, entries: [], loading: false, error: true });
    }
  }, [phone]);

  const handleCloseHistory = () => setHistoryDialog(null);

  const parseHistoryOldData = (oldDataJson) => {
    if (!oldDataJson) return null;
    try {
      const raw = JSON.parse(oldDataJson);
      const camelCased = {};
      Object.entries(raw).forEach(([key, value]) => {
        const camelKey = key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
        camelCased[camelKey] = value;
      });
      return camelCased;
    } catch {
      return null;
    }
  };

  // ממלאת את השורה הנוכחית בערכים הישנים מההסטוריה - לא נשמר בפועל עד "שמור את כל
  // המוזמנים", בדיוק כמו עריכה רגילה של תא (ואז מה שהיה בשורה לפני הבחירה נשמר
  // אוטומטית בהסטוריה כשזה נשמר, כי זה בעצמו עדכון רגיל מבחינת הטריגר בבסיס הנתונים)
  const handleRestoreFromHistory = (oldDataJson) => {
    if (!historyDialog) return;
    // old_data נשמר לפי שמות העמודות האמיתיים בבסיס הנתונים (עם קו תחתון, כמו
    // last_name), אבל השורות בטבלה כאן משתמשות בשמות בסגנון camelCase (lastName) -
    // parseHistoryOldData ממירה ומפרסרת JSON (ר' למעלה) - אותה פונקציה בדיוק
    // משמשת גם להצגת ההיסטוריה בטבלה, כדי לא לשכפל את לוגיקת ההמרה פעמיים
    const camelCased = parseHistoryOldData(oldDataJson);
    if (!camelCased) return;
    // לא דורסים את הזהות של הנמען עצמו (hashCode) - רק את שאר הנתונים שלו
    const { hashCode, id, ...restoredFields } = camelCased;
    const targetId = historyDialog.row.id;
    const updatedRows = rowsRef.current.map((row) =>
      String(row.id) === String(targetId) ? { ...row, ...restoredFields } : row
    );
    setRows(updatedRows);
    onAutoSave(updatedRows);
    setHistoryDialog(null);
  };

  const handleCloseContextMenu = () => setContextMenu(null);

  // כל התאים בטבלה (חוץ מכתובת/בוליאני) עובדים ישירות על ה-state, בלי להסתמך על
  // "מצב עריכה" של ה-DataGrid (דאבל-קליק להיכנס לעריכה) - זה עוקף לגמרי בעיה שנתקלנו
  // בה שבה כניסה למצב עריכה לא תמיד עבדה בצורה עקבית. כל תא הוא קלט חי תמיד, שמעדכן
  // את השורה מיד עם כל הקשה
  const updateCellValue = useCallback((id, field, value) => {
    const updatedRows = rowsRef.current.map((row) =>
      String(row.id) === String(id) ? { ...row, [field]: value } : row
    );
    setRows(updatedRows);
    onAutoSave(updatedRows);

    // עדכון הצביעה האדומה על "בעל"/"אישה" תלוי בערך של השדה השני באותה שורה
    // (חובה זוגית - ראו isRequiredEmpty), אז כשמקלידים באחד מהם צריך שגם התא השני
    // "יתעורר" ויבדוק את עצמו מיד, בלי לחכות ל-blur - updateRows מודיע ל-DataGrid
    // במפורש על השורה המעודכנת, בניגוד להסתמכות בלבד על שינוי ה-prop rows. בכוונה
    // *לא* מוציאים כאן משהו מתור התיקונים (problemQueue) - זה עדיין קורה רק ב-blur
    // (handleFocusOut), אחרת כל הקשה בודדת הייתה מפעילה את אפקט "הקפיצה לבעיה הבאה"
    // וגונבת את הפוקוס מהשדה תוך כדי שעדיין מקלידים בו
    if (field === 'man' || field === 'woman') {
      const updatedRow = updatedRows.find((row) => String(row.id) === String(id));
      if (updatedRow && apiRef.current?.updateRows) {
        apiRef.current.updateRows([updatedRow]);
      }
    }
  }, [onAutoSave, apiRef]);

  const focusGridCell = useCallback((id, field, rowIndex) => {
    const grid = apiRef.current;
    if (!grid) return false;
    grid.scrollToIndexes({ rowIndex, colIndex: grid.getColumnIndex(field) });
    setActiveRowId(id);

    const focusTarget = (attempt = 0) => {
      const rowElement = Array.from(
        gridContainerRef.current?.querySelectorAll('.MuiDataGrid-row') ?? []
      ).find((element) => String(element.getAttribute('data-id')) === String(id));
      const input = rowElement?.querySelector(`[data-field="${field}"] input, [data-field="${field}"] textarea`);
      if (input) input.focus();
      else if (attempt < 4) setTimeout(() => focusTarget(attempt + 1), 25);
    };
    requestAnimationFrame(() => focusTarget());
    return true;
  }, [apiRef]);

  // מעביר מוקד לתא אחר לפי השורות והעמודות שמוצגות כרגע. משתמשים ב-API של הגריד
  // כדי שהניווט יכבד מיון, סינון, הסתרת עמודות וסדר עמודות שהמשתמשת בחרה.
  const moveCellFocus = useCallback((id, field, rowDelta = 0, columnDelta = 0) => {
    const grid = apiRef.current;
    if (!grid?.getVisibleColumns) return false;

    const visibleFields = grid
      .getVisibleColumns()
      .map((column) => column.field)
      .filter((columnField) =>
        !columnField.startsWith('__') &&
        !systemColumns.some((column) => column.field === columnField)
      );
    const rowEntries = gridFilteredSortedRowEntriesSelector(apiRef);
    const rowIndex = rowEntries.findIndex((entry) => String(entry.id) === String(id));
    const columnIndex = visibleFields.indexOf(field);
    if (rowIndex === -1 || columnIndex === -1) return false;

    let nextRowIndex = rowIndex + rowDelta;
    let nextColumnIndex = columnIndex + columnDelta;

    // Tab מתנהג כמו Excel ועובר לתחילת/סוף השורה הסמוכה בקצה הטבלה.
    if (nextColumnIndex >= visibleFields.length) {
      nextColumnIndex = 0;
      nextRowIndex += 1;
    } else if (nextColumnIndex < 0) {
      nextColumnIndex = visibleFields.length - 1;
      nextRowIndex -= 1;
    }
    if (nextRowIndex < 0 || nextRowIndex >= rowEntries.length) return false;

    const nextId = rowEntries[nextRowIndex].id;
    const nextField = visibleFields[nextColumnIndex];
    return focusGridCell(nextId, nextField, nextRowIndex);
  }, [apiRef, focusGridCell]);

  const getGridNavigation = useCallback(() => {
    const grid = apiRef.current;
    if (!grid?.getVisibleColumns) return null;
    return {
      fields: grid.getVisibleColumns().map((column) => column.field).filter((columnField) =>
        !columnField.startsWith('__') && !systemColumns.some((column) => column.field === columnField)
      ),
      rows: gridFilteredSortedRowEntriesSelector(apiRef),
    };
  }, [apiRef]);

  const jumpToDataEdge = useCallback((id, field, key, extendSelection) => {
    const navigation = getGridNavigation();
    if (!navigation) return false;
    const { fields, rows: rowEntries } = navigation;
    const rowIndex = rowEntries.findIndex((entry) => String(entry.id) === String(id));
    const fieldIndex = fields.indexOf(field);
    if (rowIndex < 0 || fieldIndex < 0) return false;

    const vertical = key === 'ArrowUp' || key === 'ArrowDown';
    // גם כאן סדר העמודות הפנימי הוא RTL, לכן ימינה/שמאלה הפוכים רק בציר האופקי.
    const direction = vertical
      ? (key === 'ArrowUp' ? -1 : 1)
      : (key === 'ArrowLeft' ? 1 : -1);
    let targetRow = rowIndex;
    let targetField = fieldIndex;
    const limit = vertical ? rowEntries.length : fields.length;
    for (let index = vertical ? rowIndex + direction : fieldIndex + direction;
      index >= 0 && index < limit;
      index += direction) {
      const model = vertical ? rowEntries[index].model : rowEntries[rowIndex].model;
      const value = model?.[vertical ? field : fields[index]];
      if (String(value ?? '').trim() !== '') {
        if (vertical) targetRow = index;
        else targetField = index;
      }
    }

    if (extendSelection) {
      const fromRow = Math.min(rowIndex, targetRow);
      const toRow = Math.max(rowIndex, targetRow);
      const fromField = Math.min(fieldIndex, targetField);
      const toField = Math.max(fieldIndex, targetField);
      setKeyboardRange({
        rowIds: rowEntries.slice(fromRow, toRow + 1).map((entry) => String(entry.id)),
        fields: fields.slice(fromField, toField + 1),
      });
    } else {
      setKeyboardRange(null);
    }
    return focusGridCell(rowEntries[targetRow].id, fields[targetField], targetRow);
  }, [focusGridCell, getGridNavigation]);

  const handleDataCellShortcut = useCallback((id, field, event) => {
    if (event.ctrlKey && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      const moved = jumpToDataEdge(id, field, event.key, event.shiftKey);
      if (moved) {
        event.preventDefault();
        event.stopPropagation();
      }
      return moved;
    }
    if (event.ctrlKey && event.key.toLowerCase() === 'a') {
      const navigation = getGridNavigation();
      const ids = ctrlAStageRef.current
        ? apiRef.current.getAllRowIds()
        : navigation?.rows.map((entry) => entry.id) ?? [];
      ctrlAStageRef.current = true;
      setTimeout(() => { ctrlAStageRef.current = false; }, 900);
      setSelectionModel(ids);
      onSelectionChange(ids);
      event.preventDefault();
      event.stopPropagation();
      return true;
    }
    if (event.ctrlKey && event.key === ';') {
      updateCellValue(id, field, new Date().toISOString().slice(0, 10));
      event.preventDefault();
      event.stopPropagation();
      return true;
    }
    if (event.ctrlKey && event.shiftKey && (event.key === '4' || event.key === '$')) {
      const currentValue = apiRef.current.getCellValue(id, field);
      const numericValue = Number(String(currentValue ?? '').replace(/[^0-9.-]/g, ''));
      if (!Number.isNaN(numericValue)) updateCellValue(id, field, `₪${numericValue.toFixed(2)}`);
      event.preventDefault();
      event.stopPropagation();
      return true;
    }
    if (event.ctrlKey && event.key.toLowerCase() === 'h') {
      setFindReplaceOpen(true);
      event.preventDefault();
      event.stopPropagation();
      return true;
    }
    // מבטלים הדבקה מיוחדת: היא אינה קיצור פעיל בטבלה זו.
    if (event.ctrlKey && event.key.toLowerCase() === 'v' && (event.shiftKey || event.altKey)) {
      event.preventDefault();
      event.stopPropagation();
      return true;
    }
    return false;
  }, [apiRef, getGridNavigation, jumpToDataEdge, onSelectionChange, updateCellValue]);

  // handlers משותפים ל-input בתוך תא טבלה (renderAddressCell/renderTextCell) - בלי
  // stopPropagation ב-onKeyDown ה-DataGrid תופס את מקש הרווח כקיצור מקלדת שלו (למשל
  // גלילה/בחירה) במקום לתת לו סתם להקליד תו רווח רגיל. Enter/Tab והחצים מנווטים
  // בין תאים; אם אין תא יעד (למשל אחרי השורה האחרונה), Enter שומר את התנהגות ה-blur
  // הקיימת כדי שתור התיקונים ימשיך לעבוד.
  const createCellInputHandlers = useCallback((id, field) => ({
    onChange: (event) => updateCellValue(id, field, event.target.value),
    onClick: (event) => event.stopPropagation(),
    onKeyDown: (event) => {
      if (handleDataCellShortcut(id, field, event)) return;

      if (event.altKey && event.key === 'Enter') {
        const input = event.currentTarget;
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? start;
        updateCellValue(id, field, `${input.value.slice(0, start)}\n${input.value.slice(end)}`);
        event.preventDefault();
        event.stopPropagation();
        requestAnimationFrame(() => input.setSelectionRange(start + 1, start + 1));
        return;
      }

      if (event.key === 'F4') {
        const input = event.currentTarget;
        const start = input.selectionStart ?? 0;
        const before = input.value.slice(0, start);
        const match = before.match(/\$?[A-Z]+\$?\d+$/i);
        if (match) {
          const reference = match[0];
          const plain = reference.replace(/\$/g, '');
          const next = reference.startsWith('$') && reference.includes('$', 1)
            ? `${plain.match(/[A-Z]+/i)[0]}$${plain.match(/\d+/)[0]}`
            : reference.startsWith('$')
            ? `$${plain}`
            : `$${plain.match(/[A-Z]+/i)[0]}$${plain.match(/\d+/)[0]}`;
          updateCellValue(id, field, `${input.value.slice(0, start - reference.length)}${next}${input.value.slice(start)}`);
          event.preventDefault();
          event.stopPropagation();
          return;
        }
      }
      let moved = false;

      if (event.key === 'Tab') {
        moved = moveCellFocus(id, field, 0, event.shiftKey ? -1 : 1);
      } else if (event.key === 'Enter') {
        moved = moveCellFocus(id, field, event.shiftKey ? -1 : 1, 0);
      } else if (event.key === 'ArrowUp') {
        moved = moveCellFocus(id, field, -1, 0);
      } else if (event.key === 'ArrowDown') {
        moved = moveCellFocus(id, field, 1, 0);
      // ב-RTL סדר העמודות הפנימי של ה-DataGrid הפוך לכיוון החזותי.
      } else if (event.key === 'ArrowLeft') {
        moved = moveCellFocus(id, field, 0, 1);
      } else if (event.key === 'ArrowRight') {
        moved = moveCellFocus(id, field, 0, -1);
      }

      if (moved) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.key === ' ') {
        event.stopPropagation();
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        event.stopPropagation();
        blurredViaEnterRef.current = true;
        event.currentTarget.blur();
      }
    },
  }), [handleDataCellShortcut, moveCellFocus, updateCellValue]);

  const handleBooleanCellKeyDown = useCallback((id, field, event) => {
    if (handleDataCellShortcut(id, field, event)) return;
    let moved = false;
    if (event.key === 'Tab') {
      moved = moveCellFocus(id, field, 0, event.shiftKey ? -1 : 1);
    } else if (event.key === 'Enter' || event.key === 'ArrowDown') {
      moved = moveCellFocus(id, field, 1, 0);
    } else if (event.key === 'ArrowUp') {
      moved = moveCellFocus(id, field, -1, 0);
    } else if (event.key === 'ArrowLeft') {
      moved = moveCellFocus(id, field, 0, 1);
    } else if (event.key === 'ArrowRight') {
      moved = moveCellFocus(id, field, 0, -1);
    }
    if (moved || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === ' ') event.currentTarget.click();
    }
  }, [handleDataCellShortcut, moveCellFocus]);

  // מעבירה את הערך מתא בעמודת כתובת (כשהוא לא מתאים) לעמודת "הערת כתובת" -
  // ומרוקנת את התא המקורי. אם כבר יש תוכן בהערת הכתובת, משרשרת אליו (מופרד ב-";")
  // במקום לדרוס - בלי שום תיוג נראה בטקסט עצמו. מאיזה שדה הערך הגיע נשמר בנפרד,
  // ב-addressNoteSources (JSON, עמודה נפרדת ב-DB שלא מוצגת בטבלה בכלל) - כך
  // שאפשר יהיה להחזיר אותו בעתיד גם אחרי רענון (ר' handleReturnFromAddressNote)
  const moveValueToAddressNote = useCallback((id, field) => {
    const updatedRows = rowsRef.current.map((row) => {
      if (String(row.id) !== String(id)) return row;
      const value = String(row[field] ?? '').trim();
      if (!value) return row;
      const existingNote = String(row.addressNote ?? '').trim();
      let sources;
      try {
        sources = JSON.parse(row.addressNoteSources || '[]');
      } catch {
        sources = [];
      }
      if (!Array.isArray(sources)) sources = [];
      sources.push({ field, value });
      return {
        ...row,
        [field]: '',
        addressNote: existingNote ? `${existingNote}; ${value}` : value,
        addressNoteSources: JSON.stringify(sources),
      };
    });
    setRows(updatedRows);
    onAutoSave(updatedRows);
  }, [onAutoSave]);

  const handleMoveToAddressNote = () => {
    if (!contextMenu) return;
    moveValueToAddressNote(contextMenu.id, contextMenu.field);
    setContextMenu(null);
  };

  // מחזירה ערך שהועבר בעבר (ר' למעלה) מהערת הכתובת בחזרה לשדה שממנו הוא הגיע -
  // מוציאה מופע אחד (הראשון התואם) מהטקסט של ההערה (שאר החלקים, כולל טקסט חופשי
  // שהוקלד ידנית, נשארים בדיוק כמו שהיו) ואת אותה רשומה מ-addressNoteSources
  const handleReturnFromAddressNote = (tag) => {
    if (!contextMenu) return;
    const { id } = contextMenu;
    const updatedRows = rowsRef.current.map((row) => {
      if (String(row.id) !== String(id)) return row;
      let removedFromNote = false;
      const remainingChunks = String(row.addressNote ?? '')
        .split(';')
        .map((chunk) => chunk.trim())
        .filter((chunk) => {
          if (!chunk) return false;
          if (!removedFromNote && chunk === tag.value) {
            removedFromNote = true;
            return false;
          }
          return true;
        });

      let sources;
      try {
        sources = JSON.parse(row.addressNoteSources || '[]');
      } catch {
        sources = [];
      }
      if (!Array.isArray(sources)) sources = [];
      let removedFromSources = false;
      sources = sources.filter((entry) => {
        if (!removedFromSources && entry?.field === tag.field && entry?.value === tag.value) {
          removedFromSources = true;
          return false;
        }
        return true;
      });

      return {
        ...row,
        [tag.field]: tag.value,
        addressNote: remainingChunks.join('; '),
        addressNoteSources: JSON.stringify(sources),
      };
    });
    setRows(updatedRows);
    onAutoSave(updatedRows);
    setContextMenu(null);
  };

  // אייקון קטן שמופיע כשעוברים עם העכבר על תא בעמודת כתובת - לחיצה עליו מעבירה
  // את הערך ישירות ל"הערת כתובת", כדי שהאפשרות תהיה גלויה ולא רק דרך קליק ימני
  const renderAddressCell = useCallback((params) => {
    const { id, field, value } = params;
    return (
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          width: '100%',
          height: '100%',
          px: 1,
        }}
      >
        <textarea
          rows={1}
          value={value ?? ''}
          {...createCellInputHandlers(id, field)}
          style={{
            flex: 1,
            minWidth: 0,
            border: 'none',
            outline: 'none',
            height: '100%',
            resize: 'none',
            overflow: 'hidden',
            font: 'inherit',
            background: 'transparent',
          }}
        />
      </Box>
    );
  }, [createCellInputHandlers]);

  // תא טקסט חי - קלט חופשי לגמרי תמיד, ואם יש pickListField (עמודות קידומת/סיום/
  // שייך ל) גם חץ קטן לצידו שפותח Menu לבחירה מהערכים הקיימים באותה עמודה. שתי
  // האפשרויות זמינות בו-זמנית. הרשימה מחושבת מ-rowsRef בזמן אמת כשפותחים אותה (לא
  // memo שתלוי ב-rows) - בכוונה, כי memo כזה היה יוצר מערך options חדש בכל הקשה,
  // מה שהיה מכריח את columns כולו להיווצר מחדש וגורם ל-DataGrid לאבד פוקוס מהקלט
  // אחרי כל אות (בדיוק הבאג שנתקלנו בו)
  const renderTextCell = useCallback((pickListField) => {
    const TextCell = (params) => {
      const { id, field, value } = params;
      const [menuOpen, setMenuOpen] = useState(false);
      const [menuOptions, setMenuOptions] = useState([]);
      const [expanded, setExpanded] = useState(false); // "שייך ל" עם כמה ערכים - הוצג במלואו ביוזמת המשתמשת
      const [isFocused, setIsFocused] = useState(false); // האם נמצאים בעריכה בפועל (לא רק "הצצה")
      const boxRef = useRef(null);

      // "שייך ל" יכול להכיל כמה ערכים מופרדים בפסיק (למשל נמען ששייך גם ל"עבודה"
      // וגם ל"שכנים") - כשזה ארוך, מציגים רק את הערך הראשון + תגית "+N", ורק לחיצה
      // על התגית (או כניסה לעריכה) חושפת את הכל. זה ויזואלי בלבד - הערך עצמו בתא
      // (ולכן גם החיפוש, שמסתמך עליו) לא משתנה כלל. "הצצה" (לחיצה על "+N" בלי להיכנס
      // בפועל לעריכה) לא סוגרת את עצמה לבד ב-blur (כי הפוקוס אף פעם לא עבר ל-input) -
      // לכן יש לה תגית "כווץ" נפרדת לחזרה מפורשת, בעוד שיציאה מעריכה אמיתית עדיין
      // מכווצת אוטומטית
      const valueParts = String(value ?? '').split(',').map((s) => s.trim()).filter(Boolean);
      const isMultiValue = field === 'belongsTo' && valueParts.length > 1;
      const showCollapsed = isMultiValue && !expanded;
      const showExpandedPeek = isMultiValue && expanded && !isFocused;

      // בכוונה בלי MUI Menu כאן - ל-Menu יש "backdrop" בלתי נראה שמכסה את כל הדף
      // (כדי לזהות קליק-מחוץ-לתפריט) והוא תופס את הקליק השני של דאבל-קליק על אותו
      // input לפני שהוא מגיע אליו בכלל - זה מה ששבר את "בחירת מילה שלמה" בעמודות
      // האלה בלבד. הפתרון: Popper (לא Menu/Popover) - אותו מנוע מיקום חכם מול
      // עוגן (כולל RTL נכון), אבל בלי backdrop ובלי modal - ופורטל אוטומטי ל-body
      // כדי לא להיחתך ע"י overflow:hidden של התא
      const openMenu = () => {
        const values = Array.from(
          new Set(
            rowsRef.current
              .map((row) => row[pickListField])
              .filter((v) => v && String(v).trim())
          )
        );
        setMenuOptions(values);
        setMenuOpen(true);
      };
      const closeMenu = () => setMenuOpen(false);

      // מסננת את הרשימה תוך כדי הקלדה - רק ערכים שמתחילים במה שכבר הוקלד, כדי
      // שאפשר יהיה גם להקליד חופשי וגם לראות מיד אילו ערכים קיימים תואמים
      const typed = String(value ?? '').trim();
      const filteredOptions = typed
        ? menuOptions.filter((option) => option.startsWith(typed))
        : menuOptions;

      return (
        <Box ref={boxRef} sx={{ display: 'flex', alignItems: 'center', width: '100%', height: '100%', px: 1, position: 'relative' }}>
          <textarea
            rows={1}
            value={value ?? ''}
            {...createCellInputHandlers(id, field)}
            // לחיצה/כניסה לתא בעמודות הבחירה פותחת את רשימת הערכים הקיימים, בלי צורך
            // ללחוץ בנפרד על חץ - אפשר עדיין להקליד חופשי במקביל. כניסה לעריכה תמיד
            // חושפת את הטקסט המלא (גם אם "שייך ל" מכווץ כרגע), ויציאה ממנה מכווצת שוב
            onFocus={() => {
              setIsFocused(true);
              setExpanded(true);
              if (pickListField) openMenu();
            }}
            onBlur={() => {
              setIsFocused(false);
              setExpanded(false);
              closeMenu();
            }}
            style={{
              flex: 1,
              minWidth: 0,
              border: 'none',
              outline: 'none',
              height: '100%',
              resize: 'none',
              overflow: 'hidden',
              font: 'inherit',
              background: 'transparent',
              opacity: showCollapsed ? 0 : 1,
              // בהצצה (showExpandedPeek) יש תגית "כווץ" צפה מעל התא - משאירים לה מקום
              // פנוי מהטקסט כדי שלא תכסה חלק מהתוכן
              paddingInlineEnd: showExpandedPeek ? 40 : 0,
            }}
          />
          {showCollapsed && (
            <Box
              onClick={() => boxRef.current?.querySelector('input')?.focus()}
              sx={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                px: 1,
                gap: 0.5,
                cursor: 'text',
              }}
            >
              <Typography variant="body2" noWrap sx={{ flex: 1, minWidth: 0 }}>
                {valueParts[0]}
              </Typography>
              <Chip
                size="small"
                label={`+${valueParts.length - 1}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => {
                  event.stopPropagation();
                  setExpanded(true);
                }}
                sx={{ height: 20, fontSize: '0.7rem', flexShrink: 0 }}
              />
            </Box>
          )}
          {showExpandedPeek && (
            // בהצצה, הטקסט המלא מוצג ישירות דרך ה-input עצמו (בלי חיתוך/שלוש נקודות) -
            // רק תגית "כווץ" קטנה צפה מעליו בצד, לא מכסה את כל התא כמו במצב המכווץ
            <Chip
              size="small"
              label="כווץ"
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => {
                event.stopPropagation();
                setExpanded(false);
              }}
              sx={{
                position: 'absolute',
                insetInlineEnd: 4,
                top: '50%',
                transform: 'translateY(-50%)',
                height: 20,
                fontSize: '0.7rem',
                bgcolor: '#ffffff',
                boxShadow: 1,
              }}
            />
          )}
          {pickListField && (
            <Popper
              open={menuOpen}
              anchorEl={boxRef.current}
              placement="bottom-start"
              style={{ zIndex: 1300 }}
            >
              <Paper
                elevation={0}
                sx={{
                  width: 'fit-content',
                  maxHeight: 220,
                  overflowY: 'auto',
                  borderRadius: 2,
                  boxShadow: '0 8px 24px rgba(15, 23, 42, 0.16)',
                  border: '1px solid #93c5fd',
                  p: 0.25,
                }}
              >
                {filteredOptions.length ? (
                  filteredOptions.map((option) => (
                    <MenuItem
                      key={option}
                      // מונע מהלחיצה על אפשרות "לגזול" פוקוס מה-input לפני שה-onClick
                      // מספיק לרוץ - כך ה-input אף פעם לא מאבד פוקוס בזמן בחירה
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        updateCellValue(id, field, option);
                        closeMenu();
                      }}
                      sx={{
                        fontSize: '0.875rem',
                        minHeight: 26,
                        py: 0,
                        borderRadius: 1.5,
                        my: 0.15,
                        '&:hover': { bgcolor: '#eff6ff' },
                      }}
                    >
                      {option}
                    </MenuItem>
                  ))
                ) : (
                  <MenuItem disabled sx={{ fontSize: '0.875rem', minHeight: 26, py: 0, borderRadius: 1.5 }}>
                    {menuOptions.length ? 'אין ערך קיים שמתחיל כך' : 'אין עדיין ערכים בעמודה הזו'}
                  </MenuItem>
                )}
              </Paper>
            </Popper>
          )}
        </Box>
      );
    };
    // עוטפים ב-JSX (לא מחזירים את הפונקציה עצמה) כדי שריאקט יתייחס לכל תא כרכיב
    // אמיתי עם fiber משלו - הכרחי כי יש כאן hooks (useState/useRef) בפנים. בלעדי זה
    // ריאקט "מבלבל" בין hooks של תאים שונים (בדיוק השגיאה "Rendered more hooks...")
    return (params) => <TextCell {...params} />;
  }, [updateCellValue, createCellInputHandlers]);

  // תא בוליאני חי (עמודת "הדפסה") - checkbox רגיל, בלי תלות במצב עריכה בכלל
  const renderBooleanCell = useCallback((params) => {
    const { id, field, value } = params;
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%' }}>
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(event) => updateCellValue(id, field, event.target.checked)}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => handleBooleanCellKeyDown(id, field, event)}
          onFocus={() => setActiveRowId(id)}
        />
      </Box>
    );
  }, [handleBooleanCellKeyDown, updateCellValue]);

    const handleInputChange = (e) => {
    setInputValue(e.target.value);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const trimmedWord = inputValue.trim();
      
      if (trimmedWord && !activeFilters.includes(trimmedWord)) {
        setActiveFilters([...activeFilters, trimmedWord]);
      }
      setInputValue(''); 
    }
  };

  const handleRemoveChip = (chipToRemove) => {
    setActiveFilters(activeFilters.filter((c) => c !== chipToRemove));
  };

  const handleReplaceAll = () => {
    if (!findValue) return;
    const fields = fieldDefs.map((definition) => definition.technicalName);
    const updatedRows = rowsRef.current.map((row) => {
      const next = { ...row };
      fields.forEach((field) => {
        if (typeof next[field] === 'string') {
          next[field] = next[field].split(findValue).join(replaceValue);
        }
      });
      return next;
    });
    setRows(updatedRows);
    onAutoSave(updatedRows);
    setFindReplaceOpen(false);
  };

  // התנאים של חלון "סינון" (ר' FilterBuilder.jsx): [{ id, field, mode, values }].
  // filterBuilderAnchor - הכפתור שהחלון פתוח ממנו, או null כשהוא סגור
  const [filterConditions, setFilterConditions] = useState(
    Array.isArray(savedTableView.filterConditions) ? savedTableView.filterConditions : []
  );
  const [filterBuilderAnchor, setFilterBuilderAnchor] = useState(null);

  // שומרים את מצב הטבלה בכל שינוי - ר' tableViewStorageKey למעלה
  useEffect(() => {
    if (!phone) return;
    try {
      sessionStorage.setItem(
        tableViewStorageKey(phone),
        JSON.stringify({ inputValue, activeFilters, filterConditions, sortModel })
      );
    } catch {
      // לא קריטי - בחזרה לטבלה הסינון פשוט לא יישמר
    }
  }, [phone, inputValue, activeFilters, filterConditions, sortModel]);

  const handleFullReset = () => {
    setActiveFilters([]);
    setInputValue('');
    setSortModel([]);
    setSecondarySortFields([]);
    setFilterConditions([]);
  };

  // שדות "פרטי אורח" בלבד (לא שדות מערכת/ביקורת כמו נוצר ע"י/שונה ע"י/מפתח) -
  // אלה השדות שהחיפוש המהיר אמור לבדוק, אחרת "מנחם" למשל היה תופס גם שורות
  // שרק "נוצר ע"י" מנחם, בלי שום קשר לתוכן האמיתי של השורה
  const searchableFieldNames = useMemo(
    () => fieldDefs.map((f) => f.technicalName),
    [fieldDefs]
  );

  // לוגיקת תת-הסינון והפילטור המשולב
  const searchedRows = useMemo(() => {
    const currentWord = inputValue.trim().toLowerCase();
    const allWords = [...activeFilters.map(f => f.toLowerCase())];
    if (currentWord) allWords.push(currentWord);

    if (allWords.length === 0) return rows;

    return rows.filter((row) => {
      return allWords.every((word) =>
        searchableFieldNames.some((field) => {
          const value = row[field];
          return value !== null && value !== undefined && String(value).toLowerCase().includes(word);
        })
      );
    });
  }, [rows, activeFilters, inputValue, searchableFieldNames]);

  // אחרי החיפוש - הסינון לפי עמודות. אלה השורות שהטבלה מציגה (וש"בחר הכל" מסמן)
  const columnFilters = useMemo(() => conditionsToFilters(filterConditions), [filterConditions]);
  const filteredRows = useMemo(
    () => applyColumnFilters(searchedRows, columnFilters),
    [searchedRows, columnFilters]
  );

  // רשימת הערכים של עמודה בחלון הסינון - מהשורות שעוברות את החיפוש ואת התנאים של
  // שאר העמודות, כמו באקסל (כדי שלא יוצעו ערכים שבכל מקרה לא יוצגו)
  const getFilterValues = (field) =>
    collectColumnValues(applyColumnFilters(searchedRows, withoutColumnFilter(columnFilters, field)), field);

  // אייקון הסינון בכותרת עמודה פותח את רשימת תיבות הסימון שלה (ColumnValueFilter.jsx).
  // היא עורכת את אותו תנאי של העמודה שבחלון "סינון" - כך שתי הדרכים תמיד מסונכרנות
  const [columnFilterMenu, setColumnFilterMenu] = useState(null);
  const handleColumnFilterChange = (filter) => {
    if (!columnFilterMenu) return;
    const { field } = columnFilterMenu;
    setFilterConditions((prev) => {
      if (!filter) return prev.filter((c) => c.field !== field);
      if (prev.some((c) => c.field === field)) {
        return prev.map((c) => (c.field === field ? { ...c, mode: filter.mode, values: filter.values } : c));
      }
      return [...prev, { ...newCondition(), field, mode: filter.mode, values: filter.values }];
    });
  };
  const columnFilterContext = useMemo(() => ({
    activeFields: new Set(Object.keys(columnFilters)),
    openFilterMenu: (field, headerName, anchorEl) => setColumnFilterMenu({ field, headerName, anchorEl }),
  }), [columnFilters]);

  // ההדפסה מדפיסה את השורות כמו שהטבלה מציגה אותן (ר' VisibleRowsContext): rows - אחרי
  // החיפוש והסינון, ובסדר המיון של הטבלה (נקרא מה-DataGrid עצמו, כולל תתי-מיון);
  // filtered - האם יש חיפוש/סינון (בלי שורות מסומנות מדפיסים רק אותן). פונקציה ולא
  // ערך - נקראת רק כשחלון ההדפסה נפתח, ולכן תמיד מחזירה את המיון העדכני
  const visibleRowsRef = useContext(VisibleRowsContext);
  useEffect(() => {
    if (!visibleRowsRef) return undefined;
    visibleRowsRef.current = () => ({
      rows: apiRef.current?.state
        ? gridFilteredSortedRowEntriesSelector(apiRef).map(({ model }) => model)
        : filteredRows,
      filtered: filteredRows !== rows,
    });
    return () => { visibleRowsRef.current = null; };
  }, [visibleRowsRef, filteredRows, rows, apiRef]);

  // ref בנוסף למשתנה עצמו - כדי שאפקט "הקפיצה לתא הבעייתי" (ראו למטה) יוכל לקרוא
  // תמיד את השורות העדכניות ביותר, בלי להיות תלוי ב-filteredRows כ-dependency: אחרת
  // כל הקשה בכל שדה בטבלה (שמשנה rows ולכן filteredRows) הייתה מפעילה מחדש את
  // הקפיצה/פוקוס לבעיה הראשונה בתור - גם כשעורכים משהו אחר לגמרי, לא קשור לתיקונים
  const filteredRowsRef = useRef(filteredRows);
  useEffect(() => {
    filteredRowsRef.current = filteredRows;
  }, [filteredRows]);

  // גוללת אל תא בעייתי נתון וממקדת ישירות ב-input שבתוכו - פונקציה משותפת שנקראת
  // גם כש"תור התיקונים" משתנה מבחוץ (למשל נוצר מחדש בלחיצה על "שמור"), וגם ישירות
  // מ-Enter על שדה כלשהו (ר' handleFocusOut) - שם זה נחוץ גם אם התור עצמו לא השתנה
  // בפועל (Enter על שדה שלא היה בו תיקון בכלל, למשל שדה בשורה חדשה שמוסיפים)
  const jumpToProblem = (target) => {
    if (!target || !apiRef.current) return undefined;
    const rowIndex = filteredRowsRef.current.findIndex((row) => row.id === target.id);
    if (rowIndex === -1) return undefined;
    const colIndex = apiRef.current.getColumnIndex(target.field);
    apiRef.current.scrollToIndexes({ rowIndex, colIndex });
    // 300ms ולא 50 - כדי לוודא שזה קורה אחרי שאנימציית הסגירה של הפופ-אפ ("שמור בכל
    // זאת" / "לתקן עכשיו") מסתיימת לגמרי, אחרת הפופ-אפ "גונב" בחזרה את הפוקוס - מחזירה
    // את מזהה הטיימר כדי שקוראים במסגרת useEffect יוכלו לבטל אותו ב-cleanup אם צריך
    return setTimeout(() => {
      // אם בינתיים המשתמשת כבר הספיקה ללחוץ בעצמה על שדה אחר - לא גונבים ממנה את
      // הפוקוס בחזרה לתא הבעייתי
      const active = document.activeElement;
      if (active && active.tagName === 'INPUT' && active !== document.body) return;
      const input = gridContainerRef.current?.querySelector(
        `[data-id="${target.id}"] [data-field="${target.field}"] input`
      );
      input?.focus();
    }, 300);
  };

 const requiredFields = useMemo(
    () => new Set(fieldDefs.filter((f) => f.isRequired).map((f) => f.technicalName)),
    [fieldDefs]
  );

  // "בעל" ו"אישה" הם לא שני שדות חובה נפרדים - מספיק שאחד מהם מלא. חסר נחשב בעיה
  // רק אם שניהם ריקים יחד. getFieldValue מביא את הערך של השדה השני (בעל/אישה) לפי
  // המקור הזמין בכל מקום שקוראים לזה (row מלא, או apiRef.getCellValue)
  const isRequiredEmpty = (field, value, getFieldValue) => {
    if (field === 'man' || field === 'woman') {
      if (!requiredFields.has('man') && !requiredFields.has('woman')) return false;
      const manVal = field === 'man' ? value : getFieldValue('man');
      const womanVal = field === 'woman' ? value : getFieldValue('woman');
      return !manVal && !womanVal;
    }
    return requiredFields.has(field) && !value;
  };

  // בדיקת מדינה/עיר מול ה-API החיצוני הוסרה - הרשימה שם רק באנגלית, בעוד הנתונים כאן
  // בעברית, כך שכל ערך אמיתי היה נפסל בטעות. נשארה רק בדיקת הפורמט של מספר בית.
  const isValueInvalid = (field, value) => {
    if (!value) return false;
    const text = String(value).trim();
    if (!text) return false;
    if (field === 'houseNo') return !HOUSE_NO_PATTERN.test(text);
    return false;
  };

  // ברמת שורה (editMode="row") השורה כולה נשארת פתוחה לעריכה עד שעוזבים אותה לגמרי -
  // כדי שהצביעה על שדה מסוים תיעלם ברגע שעוזבים אותו (גם עם העכבר, לא רק Enter/Tab),
  // מאזינים ישירות לאירוע focusout הטבעי של הדפדפן (לא תלוי באיך בדיוק עזבו את התא)
  // ובודקים מחדש רק את השדה הספציפי הזה שאיבד פוקוס
  useEffect(() => {
    const container = gridContainerRef.current;
    if (!container || problemQueue.length === 0) return undefined;

    const handleFocusOut = (event) => {
      const cellEl = event.target.closest('.MuiDataGrid-cell');
      if (!cellEl) return;
      const field = cellEl.getAttribute('data-field');
      const rowEl = cellEl.closest('.MuiDataGrid-row');
      const id = rowEl ? rowEl.getAttribute('data-id') : null;
      if (!id || !field) return;

      // ה-blur() הזה נגרם ע"י Enter או ע"י משהו אחר (לחיצת עכבר על שדה אחר וכו')?
      // נקרא ומיד מתאפס - שייך רק ל-blur הנוכחי הזה, לא ידלוף להבא
      const wasEnter = blurredViaEnterRef.current;
      blurredViaEnterRef.current = false;

      // ה-DataGrid מעדכן את הערך בפועל רק אחרי שה-focusout מסתיים. הבדיקה קורית
      // רק כשעוזבים את השדה (לא בכל הקשה) - כדי לא לקפוץ לתא הבא באמצע הקלדה,
      // רק אחרי שבאמת סיימו לערוך אותו
      setTimeout(() => {
        const value = apiRef.current.getCellValue(id, field);
        const stillInvalid =
          isRequiredEmpty(field, value, (f) => apiRef.current.getCellValue(id, f)) ||
          isValueInvalid(field, value);
        if (stillInvalid) return;

        // עוזבים שדה מהזוג "בעל"/"אישה" כשהוא כבר לא בעיה (העדכון החי כבר וידא שזה
        // נבדק נכון) - מוציאים מהתור גם את השדה השני מהזוג, לא רק את זה שעזבנו,
        // אחרת הקפיצה הבאה עדיין הייתה מוצאת אותו ומדגישה אותו בטעות
        const prev = problemQueueRef.current;
        const remaining = prev.filter((p) => {
          if (String(p.id) !== String(id)) return true;
          if (p.field === field) return false;
          if ((field === 'man' || field === 'woman') && (p.field === 'man' || p.field === 'woman')) return false;
          return true;
        });

        if (remaining.length !== prev.length) {
          // התור באמת השתנה (תא תוקן) - מעדכנים אותו, ומדכאים את הקפיצה האוטומטית
          // של האפקט למטה: הקפיצה עצמה מטופלת כאן ישירות, רק כשיצאו עם Enter
          // כשהתור מתרוקן התהליך פשוט נגמר - לא שומרים אוטומטית (התיקון כבר לא חלק
          // מהשמירה, ר' handleShowProblems). שומרים כרגיל ב"שמור את כל המוזמנים"
          suppressNextJumpRef.current = true;
          setProblemQueue(remaining);
        }

        // Enter תמיד קופץ לתיקון הראשון שנשאר בתור - גם אם השדה שעזבו לא היה בכלל
        // חלק מהתיקונים (למשל שדה בשורה חדשה שמוסיפים תוך כדי שיש תיקונים ממתינים).
        // לחיצת עכבר על שדה אחר לא קופצת בכלל, נותנת לערוך בשקט
        if (wasEnter && remaining.length > 0) {
          jumpToProblem(remaining[0]);
        }
      }, 0);
    };

    container.addEventListener('focusout', handleFocusOut);
    return () => container.removeEventListener('focusout', handleFocusOut);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problemQueue, requiredFields]);

  const orderedFieldDefs = useMemo(
      () =>
          fieldDefs
              .slice()
              .sort((a, b) => (a.defaultOrder ?? 999) - (b.defaultOrder ?? 999)),
      [fieldDefs]
  );
  const orderedFieldNames = useMemo(() => orderedFieldDefs.map((f) => f.technicalName), [orderedFieldDefs]);

  // הסדר החזותי בפועל של העמודות בטבלה: בפעם הראשונה - הסדר שהמשתמשת שמרה בעבר
  // (columnPreferences.__order), אם יש כזה, אחרת ברירת המחדל (orderedFieldNames).
  // מהפעם השנייה ואילך columnOrder (מה-state) גובר. משמש רק לבניית columns למטה -
  // לא נוגע בסדר שמשמש את "קפיצה לתא הבעייתי הבא" או את רשימת הבחירה בתיבת המיון,
  // כדי לא לשנות התנהגות קיימת של תכונות אחרות
  useEffect(() => {
    if (orderedFieldNames.length === 0) return;
    setColumnOrder((prev) => {
      const base = prev ?? columnPreferences?.__order ?? orderedFieldNames;
      const stillValid = base.filter((f) => orderedFieldNames.includes(f));
      const missing = orderedFieldNames.filter((f) => !stillValid.includes(f));
      if (prev && stillValid.length === prev.length && missing.length === 0) return prev;
      return [...stillValid, ...missing];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderedFieldNames]);

  const displayFieldDefs = useMemo(() => {
    if (!columnOrder) return orderedFieldDefs;
    return columnOrder
      .map((name) => fieldDefs.find((f) => f.technicalName === name))
      .filter(Boolean);
  }, [columnOrder, fieldDefs, orderedFieldDefs]);

  // עמודות שריקות בכל שורות ההיסטוריה הנוכחית (בחלונית ההיסטוריה) לא מוצגות בכלל -
  // מחושב מחדש בכל פתיחה (תלוי ב-historyDialog), לא גלובלי לכל הנמענים
  const historyOldValuesList = useMemo(() => {
    if (!historyDialog?.entries) return [];
    return historyDialog.entries.map((entry) => parseHistoryOldData(entry.oldData));
  }, [historyDialog]);

  const historyVisibleFieldDefs = useMemo(() => {
    return displayFieldDefs.filter((f) => {
      if (f.technicalName === 'print') return true;
      // גם הערך הנוכחי של הנמען (לא רק הערכים הישנים ששמורים בהיסטוריה) - אחרת עמודה
      // שהתמלאה לראשונה עכשיו (למשל הוספת שם אישה שלא הייתה קודם) מוסתרת לגמרי, כי
      // בכל שינוי קודם היא הייתה ריקה - זה בדיוק המצב לפני שהתווסף אליה ערך בפעם הראשונה
      const currentValue = historyDialog?.row?.[f.technicalName];
      if (currentValue !== null && currentValue !== undefined && String(currentValue).trim() !== '') {
        return true;
      }
      return historyOldValuesList.some((values) => {
        const value = values?.[f.technicalName];
        return value !== null && value !== undefined && String(value).trim() !== '';
      });
    });
  }, [displayFieldDefs, historyOldValuesList, historyDialog]);

  // חץ המיון בכותרת: אם העמודה כבר המיון הראשי - מחזור רגיל (עולה -> יורד -> בטל).
  // אחרת, אותה לוגיקה בדיוק כמו בחירה מתיבת "מיון" (ר' handleAddSortField למטה) -
  // אם אין עדיין מיון ראשי זה הופך להיות הוא, אחרת מצטרף כתת-מיון (שובר שוויון)
  const handleHeaderSortClick = (field) => {
    if (sortModel[0]?.field === field) {
      setSortModel(sortModel[0].sort === 'asc' ? [{ field, sort: 'desc' }] : []);
      return;
    }
    handleAddSortField(field);
  };

  // גרירת עמודה לסידור מחדש - תנועה אחת רציפה (לוחצים, גוררים בלי לשחרר, משחררים
  // ביעד), בלי שלב "בחירה" נפרד קודם. לחיצה בלי תזוזה ממשית (מעל סף קטן) לא נחשבת
  // גרירה בכלל, כדי שקליק רגיל על הכותרת לא יזיז שום דבר בטעות.
  // מחוברת פעם אחת בלבד (useEffect עם [] תלות, ר' למטה) ישירות ל-document, ולא דרך
  // onMouseDown על הכותרת המותאמת אישית עצמה - כי כותרות ה-DataGrid מתחדשות (renderHeader
  // נקרא מחדש) בכל שינוי state, ולפעמים ה-listener על הכותרת לא הספיק להתחבר מחדש
  // בזמן ללחיצה הבאה, מה שגרם לפעמים שגרירה לא נתפסה בכלל
  const orderedFieldNamesRef = useRef(orderedFieldNames);
  useEffect(() => {
    orderedFieldNamesRef.current = orderedFieldNames;
  }, [orderedFieldNames]);

  useEffect(() => {
    const DRAG_MOVE_THRESHOLD_PX = 6;

    const handleGlobalMouseDown = (event) => {
      // תופסים את כל תא הכותרת כברירת מחדל לגרירה (לא רק את הטקסט של השם) - כדי לא
      // להיתקל בבעיות חפיפה עדינות בין רכיבים פנימיים של הרשת (למשל קו ההרחבה, שיש
      // לו z-index גבוה מאוד ברירת מחדל, MUI) - ומוציאים מזה במפורש רק את הבקרות
      // הידועות שכן צריכות להתנהג אחרת: חץ המיון, תפריט העמודה, וקו ההרחבה עצמו
      const headerEl = event.target.closest ? event.target.closest('.MuiDataGrid-columnHeader[data-field]') : null;
      if (!headerEl) return;
      const isExcluded = event.target.closest(
        '[data-sort-icon="true"], [data-filter-icon="true"], .MuiDataGrid-menuIcon, .MuiDataGrid-columnSeparator, .MuiDataGrid-checkboxInput'
      );
      if (isExcluded) return;
      const field = headerEl.getAttribute('data-field');
      if (!field) return;

      event.preventDefault();
      const startX = event.clientX;
      const startY = event.clientY;
      dragTrackingRef.current = { field, startX, startY, moved: false };

      const handleMouseMove = (moveEvent) => {
        const tracking = dragTrackingRef.current;
        if (!tracking || tracking.moved) return;
        const dx = moveEvent.clientX - tracking.startX;
        const dy = moveEvent.clientY - tracking.startY;
        if (Math.abs(dx) > DRAG_MOVE_THRESHOLD_PX || Math.abs(dy) > DRAG_MOVE_THRESHOLD_PX) {
          tracking.moved = true;
          setDragArmedField(field);
        }
      };

      const handleMouseUp = (upEvent) => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
        const tracking = dragTrackingRef.current;
        dragTrackingRef.current = null;
        setDragArmedField(null);
        if (!tracking || !tracking.moved) return; // לחיצה רגילה, לא גרירה בפועל - לא מזיזים כלום

        const sourceField = tracking.field;
        const targetEl = document.elementFromPoint(upEvent.clientX, upEvent.clientY);
        const targetHeaderEl = targetEl?.closest('.MuiDataGrid-columnHeader');
        const targetField = targetHeaderEl?.getAttribute('data-field');
        if (!targetField || sourceField === targetField) return;

        // איפה בדיוק שחררו את העמודה ביחס לעמודת היעד קובע אם להכניס לפניה או אחריה -
        // כדי שאפשר יהיה להזיז לשני הכיוונים (כולל "להחזיר אחורה" עמודה שכבר הוזזה),
        // לא רק "תמיד לפני"
        const targetRect = targetHeaderEl.getBoundingClientRect();
        const dropInRightHalf = upEvent.clientX > targetRect.left + targetRect.width / 2;

        setColumnOrder((prev) => {
          const base = prev ?? orderedFieldNamesRef.current;
          const withoutSource = base.filter((f) => f !== sourceField);
          const targetIndex = withoutSource.indexOf(targetField);
          if (targetIndex === -1) return base;
          const insertIndex = dropInRightHalf ? targetIndex : targetIndex + 1;
          const newOrder = [...withoutSource.slice(0, insertIndex), sourceField, ...withoutSource.slice(insertIndex)];
          onColumnOrderChangeRef.current?.(newOrder);
          return newOrder;
        });
      };

      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousedown', handleGlobalMouseDown);
    return () => document.removeEventListener('mousedown', handleGlobalMouseDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // הרחבה/הצרה של עמודה - גוררים את הקו הדק שבצד העמודה. מתחילים מהרוחב האמיתי
  // הנוכחי (נקרא מה-DOM בפעם הראשונה, כי עד עכשיו הרוחב נקבע לפי flex ולא נשמר במקום
  // אחר) כדי שההרחבה הראשונה לא "תקפוץ" לרוחב אחר בטעות
  const handleResizeStart = (event, field) => {
    event.preventDefault();
    event.stopPropagation();
    const startWidth =
      columnWidths[field] ??
      document.querySelector(`.MuiDataGrid-columnHeader[data-field="${field}"]`)?.getBoundingClientRect().width ??
      120;
    resizingRef.current = { field, startX: event.clientX, startWidth };

    const handleMouseMove = (moveEvent) => {
      if (!resizingRef.current) return;
      const { field: f, startX, startWidth: sw } = resizingRef.current;
      const delta = moveEvent.clientX - startX;
      const newWidth = Math.max(60, sw - delta);
      setColumnWidths((prev) => ({ ...prev, [f]: newWidth }));
    };
    const handleMouseUp = () => {
      resizingRef.current = null;
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  // מחברים את ההרחבה לקו ההפרדה המובנה של הרשת עצמה (בין כותרות העמודות) - הוא
  // כבר ממוקם נכון בדיוק על הקו שרואים על המסך, בניגוד לניסיון קודם לבנות ידית
  // הרחבה עצמאית בתוך הכותרת המותאמת אישית, שיצא במיקום לא מדויק. columnSeparatorMouseDown
  // הוא אירוע פנימי שה-DataGrid כבר מפרסם על כל לחיצה על הקו הזה, גם בגרסה החינמית
  useEffect(() => {
    if (!apiRef.current?.subscribeEvent) return;
    return apiRef.current.subscribeEvent('columnSeparatorMouseDown', (params, event) => {
      handleResizeStart(event, params.field);
    });
    // תלוי רק בטעינה הראשונית - handleResizeStart תמיד קורא את הרוחב העדכני בפועל
    // מה-DOM (לא סוגר על ערך ישן), אז אין צורך לחבר מחדש בכל שינוי columnWidths
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // סורקת את כל השורות (לפי סדר השורות והעמודות בטבלה) ומחזירה רשימה מסודרת של
  // תאים שצריך לתקן - שדות חובה ריקים או ערכים לא תקינים - כדי לדעת לאיזה תא לקפוץ קודם
  const findProblemCells = (rowsToCheck) => {
    const problems = [];
    rowsToCheck.forEach((row) => {
      orderedFieldNames.forEach((field) => {
        const value = row[field];
        const requiredEmpty = isRequiredEmpty(field, value, (f) => row[f]);
        if (requiredEmpty || isValueInvalid(field, value)) {
          problems.push({ id: row.id, field });
        }
      });
    });
    return problems;
  };

  // סיכום קבוע לתחתית המסך - כמה שורות בסה"כ וכמה מהן דורשות תיקון כרגע,
  // לא רק בזמן תהליך הקפיצה האוטומטית אחרי לחיצה על "שמור"
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const allProblems = useMemo(() => findProblemCells(rows), [rows, requiredFields, orderedFieldNames]);
  const problemRowCount = useMemo(
    () => new Set(allProblems.map((p) => p.id)).size,
    [allProblems]
  );

  const columns = useMemo(() => {
    const dynamicColumns = displayFieldDefs.map((f) => {
      const isBoolean = f.technicalName === 'print';
      const pickListField = ['prefix', 'suffix', 'belongsTo'].includes(f.technicalName)
        ? f.technicalName
        : null;
      const showRequiredMark =
        f.isRequired ||
        ((f.technicalName === 'man' || f.technicalName === 'woman') &&
          (requiredFields.has('man') || requiredFields.has('woman')));
      const headerName = showRequiredMark ? `${f.displayName} *` : f.displayName;
      const customWidth = columnWidths[f.technicalName];
      // רוחב מינימלי מחושב לפי המידה האמיתית (בפיקסלים) של טקסט הכותרת
      // (measureHeaderTextWidth, ר' למעלה) - כדי שהכותרת המלאה (כולל סימון חובה *)
      // תמיד תיכנס בלי להיחתך ב-"...". minWidthOverrides (רשת הביטחון למטה) יכול
      // להעלות את הרצפה הזו עוד יותר אם בפועל עדיין התברר שהיא לא הספיקה.
      // אין תקרה עליונה בכוונה - כותרת ארוכה מקבלת בדיוק את הרוחב שהיא צריכה
      const HEADER_OVERHEAD_PX = 56; // ריפוד התא + חץ המיון + מרווח מהקצה
      const autoWidth = Math.max(
        isBoolean ? 90 : 60,
        Math.ceil(measureHeaderTextWidth(headerName)) + HEADER_OVERHEAD_PX,
        minWidthOverrides[f.technicalName] ?? 0
      );
      return {
        field: f.technicalName,
        headerName,
        // עמודה שהורחבה/צומצמה ידנית (גרירת קו ההפרדה) נשארת ברוחב קבוע (flex:0) -
        // כיבוד מפורש של הבחירה הידנית. כל שאר העמודות הן flex:1, כך שכל הרוחב
        // הפנוי שנשאר בטבלה (עד לשוליים השמורים לאייקונים, ר' ROW_ICON_GUTTER_PX)
        // מתחלק ביניהן בשווה, במקום שיישאר רווח ריק בקצה הטבלה
        flex: customWidth ? 0 : 1,
        width: customWidth,
        minWidth: autoWidth,
        // העריכה עצמה מתבצעת דרך קלט חי בתוך renderCell (ראו renderTextCell/
        // renderBooleanCell/renderAddressCell) ולא דרך מצב העריכה של ה-DataGrid -
        // editable נשאר false בכוונה כדי שדאבל-קליק לא ינסה גם לפתוח את עורך ברירת
        // המחדל של הרשת מעל הקלט המותאם אישית שלנו
        editable: false,
        type: isBoolean ? 'boolean' : undefined,
        renderCell: isBoolean
          ? renderBooleanCell
          : ADDRESS_FIELDS.includes(f.technicalName)
          ? renderAddressCell
          : renderTextCell(pickListField),
        sortComparator: isBoolean ? undefined : createTextSortComparator(f.technicalName, secondarySortFields),
        // מיון קורה רק דרך חץ המיון הביתי (renderHeader למטה), לא בכל לחיצה על הכותרת
        sortable: false,
        renderHeader: () => (
          <ColumnHeader
            field={f.technicalName}
            headerName={headerName}
            sortDirection={sortModel[0]?.field === f.technicalName ? sortModel[0].sort : null}
            onSortClick={handleHeaderSortClick}
            isDragArmed={dragArmedField === f.technicalName}
          />
        ),
      };
    });

    return [...dynamicColumns, ...systemColumns];
    // handleHeaderSortClick תלוי רק ב-sortModel, שכבר ברשימת התלויות למטה - אין צורך
    // לחשב מחדש את כל העמודות בכל רינדור רק כי הפונקציה עצמה נוצרת מחדש בכל פעם
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayFieldDefs, renderAddressCell, renderBooleanCell, renderTextCell, secondarySortFields, requiredFields, columnWidths, minWidthOverrides, sortModel, dragArmedField]);

  // רשת ביטחון: הרוחב האוטומטי למעלה הוא הערכה (מדידת טקסט + תקורה קבועה לחץ המיון
  // ולריפוד התא) - אם בכל זאת נשאר קצר מדי בפועל (התקורה האמיתית של עיצוב מסוים
  // גדולה מההערכה), הכותרת עצמה (data-column-title) תיחתך ב-DOM (scrollWidth גדול
  // מ-clientWidth). בודקים את זה ישירות אחרי שהכותרות מתרנדרות ומרחיבים בדיוק
  // בכמות שחסרה - זה מדויק תמיד (מבוסס על המידה האמיתית בדפדפן, לא הערכה) ותקין
  // גם אם עיצוב הכותרת (ColumnHeader) ישתנה בעתיד
  useEffect(() => {
    const container = gridContainerRef.current;
    if (!container) return undefined;
    const timer = setTimeout(() => {
      const titleEls = container.querySelectorAll('[data-column-title="true"]');
      setMinWidthOverrides((prev) => {
        let changed = false;
        const next = { ...prev };
        titleEls.forEach((el) => {
          const overflow = el.scrollWidth - el.clientWidth;
          if (overflow <= 1) return;
          const headerCell = el.closest('.MuiDataGrid-columnHeader');
          const field = headerCell?.getAttribute('data-field');
          if (!field) return;
          const currentWidth = headerCell.getBoundingClientRect().width;
          const needed = Math.ceil(currentWidth + overflow + 4);
          if (!prev[field] || prev[field] < needed) {
            next[field] = needed;
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    }, 50);
    return () => clearTimeout(timer);
  }, [displayFieldDefs]);

  // אותה תיבת בחירה משמשת גם למיון הראשי וגם לתתי-המיון: אם עוד אין מיון ראשי (לא
  // לחצו על החץ בכותרת עמודה), הבחירה הראשונה כאן הופכת להיות המיון הראשי עצמו;
  // מהבחירה השנייה ואילך זה ממשיך כתת-מיון (שובר שוויון), כמו קודם
  const handleAddSortField = (field) => {
    if (!field) return;
    if (sortModel.length === 0) {
      setSortModel([{ field, sort: 'asc' }]);
      return;
    }
    if (field === sortModel[0]?.field || secondarySortFields.includes(field)) return;
    setSecondarySortFields((prev) => [...prev, field]);
  };

  const handleRemovePrimarySort = () => {
    setSortModel([]);
  };

  const handleRemoveSecondarySort = (field) => {
    setSecondarySortFields((prev) => prev.filter((f) => f !== field));
  };

  // ה-DataGrid לא מחשב מחדש את סדר השורות אם רק ה-sortComparator של העמודה השתנה בזמן
  // שה-sortModel עצמו (עמודת המיון הראשית) נשאר זהה - אז כשתת-המיון משתנה, "דוחפים"
  // מחדש את אותו sortModel (מערך חדש עם אותו תוכן) כדי לגרום לו לחשב מחדש בפועל
  useEffect(() => {
    setSortModel((prev) => (prev.length ? [...prev] : prev));
  }, [secondarySortFields]);

  // שדות עם סדר תצוגה 0 (או ללא סדר) מוסתרים כברירת מחדל, לפי ההגדרה ב-excel_columns
  const [columnVisibilityModel, setColumnVisibilityModel] = useState(SYSTEM_FIELDS_HIDDEN_BY_DEFAULT);

  useEffect(() => {
    if (fieldDefs.length === 0) return;
    const model = { ...SYSTEM_FIELDS_HIDDEN_BY_DEFAULT };
    fieldDefs.forEach((f) => {
      // העדפה אישית של המשתמשת (ניהול עמודות) גוברת על ברירת המחדל אם קיימת
      const userChoice = columnPreferences?.[f.technicalName]?.show;
      model[f.technicalName] = userChoice !== undefined ? userChoice : Boolean(f.defaultOrder);
    });
    setColumnVisibilityModel(model);
  }, [fieldDefs, columnPreferences]);

  // בכל פעם שתור התיקונים מתעדכן (לחיצה על "תיקון שדות", או שתוקן תא אחד וקפצנו לבא) -
  // גוללים אל התא הראשון בתור וממקדים ישירות ב-input שבתוכו (התאים הם קלטים חיים
  // תמיד, לא מסתמכים על מצב עריכה של ה-DataGrid, אז אין צורך "לפתוח" עריכה בכלל)
  useEffect(() => {
    // חייב להתאפס תמיד בכל הרצה של האפקט הזה (גם אם התור יצא ריק לגמרי הפעם) - אחרת
    // אם התור התרוקן בדיוק בפעם שדוכאה קפיצה (למשל לחיצת עכבר, לא Enter), הדגל היה
    // נשאר "תקוע" true ומדכא בטעות גם את הקפיצה הבאה האמיתית (למשל אחרי Enter אמיתי).
    // handleFocusOut כבר מטפל בעצמו בקפיצה (jumpToProblem) כשיוצאים עם Enter - האפקט
    // הזה אחראי רק על המקרה שהתור מתעדכן מבחוץ (בעיקר בלחיצה על "תיקון שדות")
    const shouldSuppress = suppressNextJumpRef.current;
    suppressNextJumpRef.current = false;
    if (problemQueue.length === 0 || !apiRef.current || shouldSuppress) return undefined;
    const timer = jumpToProblem(problemQueue[0]);
    return () => clearTimeout(timer);
    // תלוי רק ב-problemQueue בכוונה (לא ב-filteredRows/rows) - אחרת כל הקשה בכל שדה
    // בטבלה (גם בשדה שלא קשור לתיקונים בכלל) הייתה מפעילה מחדש את הקפיצה/פוקוס
    // לתא הבעייתי הראשון, וגונבת פוקוס ממי שרצה לערוך משהו אחר תוך כדי שיש תיקונים
    // ממתינים - עכשיו הקפיצה קורית רק כשתור התיקונים עצמו באמת משתנה
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problemQueue]);

  return (
    <Box sx={{ position: 'relative', height: '100%', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
    <Paper
      elevation={0}
      sx={{
        width: '100%',
        height: '100%',
        borderRadius: 0,
        overflow: 'hidden',
        border: 'none',
        boxShadow: 'none',
        bgcolor: '#f7f8fc',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
      }}
    >
      <Box
        sx={{
          px: 1.5,
          py: 1,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 0.75,
          borderBottom: '1px solid #eef0f3',
          background: '#f7f8fc',
          flexShrink: 0,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          {profileMenu}
          <Typography variant="subtitle1" sx={{ fontWeight: 700, letterSpacing: '-0.01em', color: '#0f172a', whiteSpace: 'nowrap' }}>
            ניהול רשימת מוזמנים
          </Typography>

          <TextField
            label="חיפוש בכל העמודות - הקלידי ולחצי Enter..."
            size="small"
            value={inputValue}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            sx={{
              width: 150,
              bgcolor: '#ffffff',
              '& .MuiOutlinedInput-root': { borderRadius: 2, height: '25px' },
              '& .MuiOutlinedInput-input': { padding: '4px 8px', boxSizing: 'border-box', height: '100%', fontSize: '0.75rem', fontWeight: 600 },
              '& .MuiInputLabel-root': { fontSize: '0.72rem' },
              '& .MuiInputLabel-root:not(.MuiInputLabel-shrink)': { top: '50%', transform: 'translate(14px, -50%) scale(1)' },
            }}
          />

          {/* סינון לפי עמודות - כפתור אחד שפותח את חלון התנאים, ואחריו תגית לכל תנאי
              פעיל (לחיצה עליה פותחת את החלון, ה-X מוחק אותו) */}
          <Button
            variant={Object.keys(columnFilters).length > 0 ? 'contained' : 'outlined'}
            size="small"
            startIcon={<FilterListIcon sx={{ fontSize: '1rem !important' }} />}
            onClick={(e) => setFilterBuilderAnchor(e.currentTarget)}
            sx={{ ...TOOLBAR_BUTTON_SX, whiteSpace: 'nowrap' }}
          >
            סינון{Object.keys(columnFilters).length > 0 ? ` (${Object.keys(columnFilters).length})` : ''}
          </Button>
          {filterConditions.filter((c) => c.field && c.values.length > 0).map((condition) => {
            const label = displayFieldDefs.find((f) => f.technicalName === condition.field)?.displayName || condition.field;
            const values = condition.values.map(valueLabel).join(', ');
            return (
              <Chip
                key={condition.id}
                size="small"
                color="primary"
                variant="outlined"
                label={`${label}: ${condition.mode === 'exclude' ? 'חוץ מ' : ''}${values}`}
                onClick={(e) => setFilterBuilderAnchor(e.currentTarget)}
                onDelete={() => setFilterConditions((prev) => prev.filter((c) => c.id !== condition.id))}
                sx={{ maxWidth: 260 }}
              />
            );
          })}
          <FilterBuilder
            anchorEl={filterBuilderAnchor}
            onClose={() => setFilterBuilderAnchor(null)}
            // רק העמודות שמוצגות בטבלה, באותו סדר (ועמודה שהוסתרה אחרי שכבר סוננה לפיה -
            // נשארת ברשימה, כדי שאפשר יהיה לראות ולהסיר את התנאי שלה)
            fields={displayFieldDefs
              .filter((f) => columnVisibilityModel[f.technicalName] !== false
                || filterConditions.some((c) => c.field === f.technicalName))
              .map((f) => ({ field: f.technicalName, label: f.displayName }))}
            conditions={filterConditions}
            onChange={setFilterConditions}
            getValues={getFilterValues}
          />

          {/* תגיות סינון פעילות + איפוס - ליד תיבת החיפוש עצמה */}
          {activeFilters.map((filter, index) => (
            <Chip
              key={index}
              label={filter}
              onDelete={() => handleRemoveChip(filter)}
              color="primary"
              variant="outlined"
              size="small"
            />
          ))}

          {(activeFilters.length > 0 || inputValue.trim() !== '' || sortModel.length > 0 || secondarySortFields.length > 0 || filterConditions.length > 0) && (
            <Button
              variant="outlined"
              size="small"
              onClick={handleFullReset}
              sx={{ ...TOOLBAR_BUTTON_SX, whiteSpace: 'nowrap' }}
            >
              בטל סינון/מיון
            </Button>
          )}

          {/* תיבת מיון אחת לכול: אם עוד אין מיון ראשי, הבחירה כאן קובעת אותו ישירות -
              בלי צורך ללחוץ קודם על החץ בכותרת של עמודה. ברגע שיש מיון ראשי (מכאן או
              מלחיצה על עמודה), אותה תיבה ממשיכה לשמש לתתי-מיון (שובר שוויון), לפי סדר
              הבחירה, ואפשר להוסיף כמה שרוצים */}
          <TextField
            select
            label={sortModel.length === 0 ? 'מיון' : 'תת-מיון'}
            size="small"
            value=""
            onChange={(e) => handleAddSortField(e.target.value)}
            sx={{
              width: 80,
              bgcolor: '#ffffff',
              '& .MuiOutlinedInput-root': { borderRadius: 2, height: '25px' },
              '& .MuiOutlinedInput-input': { padding: '4px 8px', boxSizing: 'border-box', height: '100%', display: 'flex', alignItems: 'center', fontSize: '0.75rem', fontWeight: 600 },
              '& .MuiInputLabel-root': { fontSize: '0.72rem' },
              '& .MuiInputLabel-root:not(.MuiInputLabel-shrink)': { top: '50%', transform: 'translate(14px, -50%) scale(1)' },
            }}
          >
            {orderedFieldDefs
              .filter((f) => f.technicalName !== sortModel[0]?.field && !secondarySortFields.includes(f.technicalName))
              .map((f) => (
                <MenuItem key={f.technicalName} value={f.technicalName}>
                  {f.displayName}
                </MenuItem>
              ))}
          </TextField>

          {sortModel.length > 0 && (() => {
            const def = orderedFieldDefs.find((f) => f.technicalName === sortModel[0].field);
            return (
              <Chip
                label={`מיון: ${def ? def.displayName : sortModel[0].field}`}
                onDelete={handleRemovePrimarySort}
                color="primary"
                variant="outlined"
                size="small"
              />
            );
          })()}

          {secondarySortFields.map((field, index) => {
            const def = orderedFieldDefs.find((f) => f.technicalName === field);
            return (
              <Chip
                key={field}
                label={`${index + 1}. ${def ? def.displayName : field}`}
                onDelete={() => handleRemoveSecondarySort(field)}
                color="primary"
                variant="outlined"
                size="small"
              />
            );
          })}
        </Box>

        <Stack direction="row" spacing={1}>
          <ExcelImport onImport={onImport} />

          {/* הדפסה ויצוא הם שני כפתורים נפרדים (#87) - "הדפסה" פותח ישר את חלון
              הדפסת המדבקות (כמו Ctrl+P), ו"יצוא" מכיל רק את אפשרויות ההורדה */}
          <Button
            variant="outlined"
            size="small"
            onClick={handlePrintLabels}
            sx={{ ...TOOLBAR_BUTTON_SX, whiteSpace: 'nowrap' }}
          >
            הדפסה
          </Button>

          <Button
            variant="outlined"
            size="small"
            onClick={(event) => setExportMenuAnchor(event.currentTarget)}
            endIcon={<ArrowDropDownIcon />}
            sx={TOOLBAR_BUTTON_SX}
          >
            יצוא
          </Button>

          <Button
            variant="outlined"
            size="small"
            onClick={handleAddRow}
            sx={{ ...TOOLBAR_BUTTON_SX, whiteSpace: 'nowrap' }}
          >
            הוסף שורה
          </Button>
          {/* שדות חובה ריקים או ערכים לא תקינים בכל הטבלה - המספר מתעדכן חי עם כל
              עריכה (allProblems), ולחיצה קופצת לשדה הראשון ומשם לבא אחרי כל תיקון.
              ה-span סביב הכפתור - Tooltip לא מקבל אירועי ריחוף מכפתור disabled */}
          <Tooltip title="השלמת מידע ותיקון בעיות בשדות">
            <span>
              <Button
                variant="outlined"
                size="small"
                onClick={handleShowProblems}
                disabled={allProblems.length === 0}
                sx={{
                  ...TOOLBAR_BUTTON_SX,
                  whiteSpace: 'nowrap',
                  ...(allProblems.length > 0 && { color: '#b45309', borderColor: '#f59e0b' }),
                }}
              >
                תיקון שדות ({allProblems.length})
              </Button>
            </span>
          </Tooltip>
          <Button
            variant="outlined"
            size="small"
            onClick={handleSaveClick}
            title="Ctrl+S"
            sx={{ ...TOOLBAR_BUTTON_SX, whiteSpace: 'nowrap' }}
          >
            שמור
          </Button>
        </Stack>
      </Box>

   <Box ref={gridContainerRef} sx={{ pl: 1.5, pr: 0, pb: 1, pt: 0.75, maxWidth: '100%', position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>

   {/* קופסה צרה יותר מהקונטיינר ב-ROW_ICON_GUTTER_PX קבועים, בדיוק ברוחב אייקוני
       המחיקה/הסטוריה הצפים למטה - ה-DataGrid מקבל את השטח שנשאר ופיזית לא יכול
       לרנדר אף עמודה, לא משנה כמה תורחב, אל תוך השוליים השמורים האלה */}
   <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', paddingInlineEnd: `${ROW_ICON_GUTTER_PX}px` }}>
   <ColumnFilterContext.Provider value={columnFilterContext}>
   <DataGrid
        apiRef={apiRef}
        rows={filteredRows}
        getRowId={(row) => row.hashCode ?? row.id}
        columns={columns}
        loading={loading}
        checkboxSelection
        disableRowSelectionOnClick
        disableColumnReorder
        density="compact"
        rowHeight={32}
        columnHeaderHeight={40}
        // מדגישה את השורה גם כשהעכבר נמצא על אייקוני המחיקה/הסטוריה עצמם, בשוליים
        // השמורים מחוץ לתחום הרינדור של הטבלה - שם ה-hover הטבעי (CSS) לא עובד כי
        // העכבר לא באמת מעל אלמנט השורה. משתמשת ב-hoveredRow (שנשאר מדויק גם כשהעכבר
        // עובר לאייקון, ר' handleMouseMove) במקום להסתמך רק על :hover
        getRowClassName={(params) => {
          const classes = [];
          if (String(params.id) === String(activeRowId)) classes.push('app-active-row');
          if (hoveredRow?.inGutter && String(params.id) === String(hoveredRow.id)) classes.push('app-row-hovered');
          // השורה שעליה נלחץ קליק ימני - מודגשת כל עוד התפריט שלה פתוח (#95)
          if (contextMenu && String(params.id) === String(contextMenu.id)) classes.push('context-menu-target-row');
          return classes.join(' ');
        }}
        onCellClick={(params) => setActiveRowId(params.id)}
        onCellFocusIn={(params) => setActiveRowId(params.id)}
        getCellClassName={(params) => {
          const isInKeyboardRange = keyboardRange?.rowIds.includes(String(params.id)) && keyboardRange.fields.includes(params.field);
          const rangeClass = isInKeyboardRange ? 'keyboard-range-cell' : '';
          // התא שעליו נלחץ קליק ימני (בזמן שתפריט "העבר להערת כתובת" פתוח) - מודגש
          // כדי שיהיה ברור על איזה ערך מדובר. יורד אוטומטית כשהתפריט נסגר (contextMenu
          // חוזר ל-null), לא תלוי בכלל בתור התיקונים למטה
          if (
            contextMenu &&
            String(params.id) === String(contextMenu.id) &&
            params.field === contextMenu.field
          ) {
            return `context-menu-target-cell ${rangeClass}`;
          }

          // צביעה בכלל לא קורית לפני שלוחצים על "תיקון שדות" - שורה חדשה/ריקה לא נצבעת
          // מיד בזמן שממלאים אותה, רק כשבוחרים במפורש לעבור על השדות לתיקון
          if (problemQueue.length === 0) return rangeClass;

          // התא הספציפי שקפצנו אליו כרגע (הראשון בתור התיקונים) - מודגש הרבה יותר חזק
          // מכל שאר תאי הבעיה, כדי שיהיה ברור בבירור לאיפה קפצו
          if (
            String(params.id) === String(problemQueue[0].id) &&
            params.field === problemQueue[0].field
          ) {
            return `current-problem-cell ${rangeClass}`;
          }
          if (isRequiredEmpty(params.field, params.value, (f) => params.row[f])) return `required-empty-cell ${rangeClass}`;
          if (isValueInvalid(params.field, params.value)) return `invalid-value-cell ${rangeClass}`;
          return rangeClass;
        }}
        sx={{
          border: 'none',
          borderRadius: 2,
          flex: 1,
          minHeight: 0,
          fontSize: '0.875rem',
          fontFamily: '"Rubik", "Segoe UI", Arial, sans-serif',
          '& .MuiDataGrid-columnHeaders': {
            backgroundColor: '#f8fafc',
            borderBottom: '2px solid #e2e8f0',
          },
          '& .MuiDataGrid-columnHeaderTitle': {
            fontWeight: 700,
            color: '#4b5563',
            fontFamily: '"Rubik", "Segoe UI", Arial, sans-serif',
            letterSpacing: '0.01em',
          },
          '& .MuiDataGrid-cell': {
            borderBottom: '1px solid #f1f5f9',
          },
          '& .MuiDataGrid-cell:focus, & .MuiDataGrid-cell:focus-within': {
            outline: 'none',
          },
          // ה-input שבתא מקבל את הפוקוס בפועל, ולכן מסגרת ברירת המחדל של הגריד
          // מוסתרת. סימון זה משאיר "סמן תא" ברור גם בעת ניווט במקלדת.
          '& .MuiDataGrid-cell:focus-within': {
            backgroundColor: '#eff6ff !important',
            boxShadow: 'inset 0 0 0 2px #2563eb',
            zIndex: 2,
          },
          '& .keyboard-range-cell': {
            backgroundColor: '#dbeafe !important',
            boxShadow: 'inset 0 0 0 1px #60a5fa',
          },
          // ל-DataGrid יש כלל hover פנימי משלו (theme.palette.action.hover, אפור -
          // ר' GridRootStyles.js: '&:hover, &.Mui-hovered') שמתחרה עם הכללים שלנו על
          // אותה שורה בדיוק. !important מבטיח שהכלל שלנו תמיד מנצח, בלי תלות בסדר
          // טעינה/ספציפיות עדינה - זה בדיוק מה שגרם ל"שורה תקועה" רגע אחרי שעוזבים
          // אותה (הכלל הפנימי של MUI "זוכה" שם לרגע במקומנו)
          '& .MuiDataGrid-row:hover': {
            backgroundColor: '#eff6ff !important',
          },
          '& .MuiDataGrid-row.Mui-hovered:not(:hover):not(.app-row-hovered):not(.Mui-selected)': {
            backgroundColor: 'transparent !important',
          },
          // כשהעכבר על אייקוני המחיקה/הסטוריה עצמם (בשוליים, מחוץ לתחום השורה) - ר'
          // getRowClassName למעלה
          '& .MuiDataGrid-row.app-row-hovered': {
            backgroundColor: '#eff6ff !important',
          },
          '& .MuiDataGrid-row.app-active-row': {
            boxShadow: 'inset 0 0 0 1.5px #60a5fa',
            zIndex: 1,
          },
          '& .MuiDataGrid-row.app-active-row:not(.Mui-selected)': {
            backgroundColor: '#f8fbff !important',
          },
          '& .MuiDataGrid-footerContainer': {
            borderTop: '2px solid #e2e8f0',
            backgroundColor: '#f8fafc',
          },
          // מפרידי העמודות נשארים פעילים לשינוי רוחב, אבל בלי חץ כפול/אייקון גרפי
          // שמעמיס בין הכותרות.
          '& .MuiDataGrid-columnSeparator': {
            cursor: 'default',
          },
          // בעמודות צרות (אחרי גרירה לסידור מחדש) האייקון של קו ההפרדה יכול לחפוף
          // חזותית לכותרת המותאמת אישית שלנו ולגנוב ממנה קליקים (לחיצה על הכותרת
          // הייתה "נופלת" על קו ההפרדה במקום על שם העמודה) - מעלים את מיכל הכותרת
          // מעל קו ההפרדה, שהוא אח (sibling) שלו ברמת ה-DOM, לא רק צאצא שלנו
          // אייקון קו ההפרדה (לא הקו עצמו, רק הצייור הקטן שבתוכו) לא אמור "לתפוס"
          // קליקים בכלל - הוא רק חזותי. הקליק על קו ההפרדה עצמו ממשיך לעבוד רגיל
          // (הרוחב שלו נשאר תקין), רק האייקון החופף לפעמים לכותרת בעמודות צרות
          // מפסיק לחטוף קליקים שמיועדים לשם העמודה
          '& .MuiDataGrid-iconSeparator': {
            display: 'none',
          },
          '& .MuiDataGrid-columnHeaderDraggableContainer': {
            position: 'relative',
            zIndex: 101, // הקו של MUI עצמו z-index:100 - חייבים לעבור אותו
          },
          '& .required-empty-cell': {
            backgroundColor: '#fdecea !important',
            outline: '1.5px solid #e57373',
            outlineOffset: '-1.5px',
            borderRadius: '6px',
          },
          '& .invalid-value-cell': {
            backgroundColor: '#fef3e2 !important',
            outline: '1.5px solid #f0a860',
            outlineOffset: '-1.5px',
            borderRadius: '6px',
          },
          '& .MuiDataGrid-row.context-menu-target-row': {
            backgroundColor: '#dbeafe !important',
          },
          '& .context-menu-target-cell': {
            backgroundColor: '#bfdbfe !important',
          },
          '& .current-problem-cell': {
            backgroundColor: '#ffe4e8 !important',
            outline: '2px solid #e11d48',
            outlineOffset: '-2px',
            borderRadius: '7px',
            fontWeight: 700,
            animation: 'current-problem-pulse 1.4s ease-in-out infinite',
          },
          '@keyframes current-problem-pulse': {
            '0%, 100%': { boxShadow: '0 0 0 4px rgba(225, 29, 72, 0.30)' },
            '50%': { boxShadow: '0 0 0 9px rgba(225, 29, 72, 0.06)' },
          },
        }}
        columnVisibilityModel={columnVisibilityModel}
        onColumnVisibilityModelChange={(model) => setColumnVisibilityModel(model)}
        initialState={{
          pagination: {
            paginationModel: { pageSize: readSavedPageSize() },
          },
        }}
        onPaginationModelChange={(model) => savePageSize(model.pageSize)}
        pageSizeOptions={PAGE_SIZE_OPTIONS}
        localeText={{
          noRowsLabel: 'לא נמצאו רשומות',
          noResultsOverlayLabel: 'לא נמצאו תוצאות',
          toolbarLabel: 'כלים',
          toolbarDensityLabel: 'צפיפות',
          toolbarDensityCompact: 'קומפקטי',
          toolbarDensityStandard: 'רגיל',
          toolbarDensityComfortable: 'נוח',
          toolbarColumns: 'עמודות',
          toolbarColumnsLabel: 'בחר עמודות',
          toolbarFilters: 'סנן',
          toolbarFiltersLabel: 'הראה מסננים',
          toolbarFiltersTooltipHide: 'הסתר מסננים',
          toolbarFiltersTooltipShow: 'הראה מסננים',
          toolbarQuickFilterPlaceholder: 'חיפוש...',
          toolbarExport: 'ייצוא',
          toolbarExportLabel: 'ייצוא',
          toolbarExportCSV: 'הורדה כ־CSV',
          toolbarExportPrint: 'הדפסה',
          columnHeaderFiltersTooltipActive: (count) => `מסננים פעילים: ${count}`,
          columnHeaderFiltersLabel: 'סנן',
          columnHeaderSortIconTooltip: 'מיין',
          columnHeaderSortIconDescription: 'מיין',
          booleanCellTrueLabel: 'כן',
          booleanCellFalseLabel: 'לא',
          columnMenuLabel: 'תפריט',
          columnMenuShowColumns: 'הראה עמודות',
          columnMenuHideColumn: 'הסתר',
          columnMenuUnsort: 'בטל מיון',
          columnMenuSort: 'מיין',
          columnMenuFilter: 'סנן',
          columnMenuManageColumns: 'ניהול עמודות',
          footerTotalRows: 'סה"כ שורות:',
          footerTotalVisibleRows: (visibleCount, totalCount) => `${visibleCount.toLocaleString()} מתוך ${totalCount.toLocaleString()}`,
          filterOperatorContains: 'מכיל',
          filterOperatorEquals: 'שווה',
          filterOperatorStartsWith: 'מתחיל ב',
          filterOperatorEndsWith: 'מסתיים ב',
          filterOperatorIs: 'הוא',
          filterOperatorNot: 'אינו',
          filterOperatorAfter: 'אחרי',
          filterOperatorOnOrAfter: 'בתאריך או אחריו',
          filterOperatorBefore: 'לפני',
          filterOperatorOnOrBefore: 'בתאריך או לפניו',
          filterOperatorIsEmpty: 'ריק',
          filterOperatorIsNotEmpty: 'לא ריק',
          filterOperatorIsAnyOf: 'הוא אחד מ',
          filterValueAny: 'כל אחד',
          filterValueTrue: 'כן',
          filterValueFalse: 'לא',
          columnPinningLeftAriaLabel: 'עמודה מוצמדת לשמאל',
          columnPinningRightAriaLabel: 'עמודה מוצמדת לימין',
          rowGroupingHeaderName: 'קבוצה',
          detailPanelExpandAriaLabel: 'הרחב',
          detailPanelCollapseAriaLabel: 'כווץ',
          pinnedToLeft: 'מוצמד לשמאל',
          pinnedToRight: 'מוצמד לימין',
          unpin: 'בטל הצמדה',
        }}
        editMode="row"
        rowSelectionModel={selectionModel}
        onRowSelectionModelChange={(newSelectionModel) => {
          setSelectionModel(newSelectionModel);
          const fullSelectedRows = rows.filter((row) => newSelectionModel.includes(row.id));
          onSelectionChange(fullSelectedRows);
        }}
        sortModel={sortModel}
        onSortModelChange={(model) => setSortModel(model)}
      />
      </ColumnFilterContext.Provider>
      {columnFilterMenu && (
        <ColumnFilterMenu
          key={columnFilterMenu.field}
          anchorEl={columnFilterMenu.anchorEl}
          headerName={columnFilterMenu.headerName}
          values={getFilterValues(columnFilterMenu.field)}
          filter={columnFilters[columnFilterMenu.field] || null}
          onChange={handleColumnFilterChange}
          onClose={() => setColumnFilterMenu(null)}
        />
      )}
      </Box>
      {hoveredRow && (
        <IconButton
          data-row-delete-icon="true"
          size="small"
          title="מחק שורה"
          onClick={() => handleDeleteSingleRow(hoveredRow.id)}
          sx={{
            position: 'absolute',
            top: hoveredRow.top + hoveredRow.height / 2 - 16,
            insetInlineEnd: 26,
            zIndex: 5,
            bgcolor: 'transparent',
            boxShadow: 'none',
            '&:hover': { bgcolor: 'transparent' },
            '&:hover .row-delete-icon-svg': { color: '#ef4444' },
          }}
        >
          <DeleteOutlineIcon className="row-delete-icon-svg" fontSize="small" sx={{ color: '#94a3b8', transition: 'color 0.15s' }} />
        </IconButton>
      )}
      {hoveredRow && (
        <IconButton
          data-row-history-icon="true"
          size="small"
          title="הסטוריה"
          onClick={() => {
            const row = rowsRef.current.find((r) => String(r.id) === String(hoveredRow.id));
            if (row) handleOpenHistory(row);
          }}
          sx={{
            position: 'absolute',
            top: hoveredRow.top + hoveredRow.height / 2 - 16,
            insetInlineEnd: 2,
            zIndex: 5,
            bgcolor: 'transparent',
            boxShadow: 'none',
            '&:hover': { bgcolor: 'transparent' },
            '&:hover .row-history-icon-svg': { color: '#3b82f6' },
          }}
        >
          <HistoryOutlinedIcon className="row-history-icon-svg" fontSize="small" sx={{ color: '#94a3b8', transition: 'color 0.15s' }} />
        </IconButton>
      )}
      {hoveredRow && (
        <IconButton
          data-row-insert-icon="true"
          size="small"
          title="הוסף שורה"
          onClick={(event) => setInsertMenu({ left: event.clientX, top: event.clientY, rowId: hoveredRow.id })}
          sx={{
            position: 'absolute',
            top: hoveredRow.top + hoveredRow.height / 2 - 16,
            insetInlineEnd: 50,
            zIndex: 5,
            bgcolor: 'transparent',
            boxShadow: 'none',
            '&:hover': { bgcolor: 'transparent' },
            '&:hover .row-insert-icon-svg': { color: '#16a34a' },
          }}
        >
          <AddIcon className="row-insert-icon-svg" fontSize="small" sx={{ color: '#94a3b8', transition: 'color 0.15s' }} />
        </IconButton>
      )}
   </Box>

      {/* תפריט "הוסף שורה מעל/מתחת" - נפתח מאייקון ה-"+" ליד הפח/היסטוריה (ר' למעלה).
          rowId נשמר בזמן הלחיצה על האייקון עצמו, לא נקרא מ-hoveredRow שוב בזמן
          הלחיצה על אחת מהאפשרויות בתפריט - עד אז העכבר כבר יכול לזוז לשורה אחרת */}
      <Menu
        open={Boolean(insertMenu)}
        anchorReference="anchorPosition"
        anchorPosition={insertMenu ? { left: insertMenu.left, top: insertMenu.top } : undefined}
        onClose={() => setInsertMenu(null)}
        // MenuListProps - לא slotProps.list (שם שלא קיים בכלל על Menu, ולכן לא עשה
        // שום דבר) - זה השם הנכון למקום שבו MUI שם ברירת מחדל 8px ריפוד עליון+תחתון
        // על הרשימה הפנימית, בנוסף לריפוד של ה-paper עצמו - שניהם ביחד יצרו את הרווח
        MenuListProps={{ sx: { py: 0 } }}
        slotProps={{
          paper: {
            sx: {
              borderRadius: 2,
              width: 'fit-content',
              minWidth: 'unset',
              maxWidth: 'unset',
              py: 0,
              boxShadow: '0 4px 16px rgba(15,23,42,0.16)',
            },
          },
        }}
      >
        <MenuItem
          onClick={() => { handleInsertRowAt(insertMenu.rowId, 'before'); setInsertMenu(null); }}
          sx={{ gap: 0.4, py: 0.2, px: 0.75, fontSize: '0.65rem', fontWeight: 600, minHeight: 'unset', whiteSpace: 'nowrap' }}
        >
          <ArrowUpwardIcon sx={{ color: '#475569', fontSize: '0.65rem' }} />
          הוסף שורה מעל
        </MenuItem>
        <MenuItem
          onClick={() => { handleInsertRowAt(insertMenu.rowId, 'after'); setInsertMenu(null); }}
          sx={{ gap: 0.4, py: 0.2, px: 0.75, fontSize: '0.65rem', fontWeight: 600, minHeight: 'unset', whiteSpace: 'nowrap' }}
        >
          <ArrowDownwardIcon sx={{ color: '#475569', fontSize: '0.65rem' }} />
          הוסף שורה מתחת
        </MenuItem>
      </Menu>

      <Menu
        open={exportMenuAnchor !== null}
        anchorEl={exportMenuAnchor}
        onClose={() => setExportMenuAnchor(null)}
      >
        <MenuItem onClick={handleDownloadCsv} sx={{ gap: 1, py: 0.5, px: 1.25, fontSize: '0.75rem', fontWeight: 600, minHeight: 'unset' }}>
          <FileDownloadOutlinedIcon sx={{ color: '#475569', fontSize: '1rem' }} />
          הורדה כ-CSV
        </MenuItem>
        <MenuItem onClick={handleDownloadXlsx} sx={{ gap: 1, py: 0.5, px: 1.25, fontSize: '0.75rem', fontWeight: 600, minHeight: 'unset' }}>
          <FileDownloadOutlinedIcon sx={{ color: '#475569', fontSize: '1rem' }} />
          הורדה כ-XLSX (אקסל)
        </MenuItem>
      </Menu>

      <Menu
        open={contextMenu !== null}
        onClose={handleCloseContextMenu}
        anchorReference="anchorPosition"
        anchorPosition={contextMenu !== null ? { top: contextMenu.mouseY, left: contextMenu.mouseX } : undefined}
        transitionDuration={0}
        PaperProps={{
          sx: {
            borderRadius: 2,
            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.16)',
            minWidth: 'unset',
            bgcolor: '#eff6ff',
            border: '1px solid #93c5fd',
            overflow: 'hidden',
          },
        }}
        MenuListProps={{ sx: { py: 0 } }}
      >
        {contextMenu?.field === 'addressNote' && (
          (() => {
            const row = rows.find((r) => String(r.id) === String(contextMenu.id));
            const tags = parseAddressNoteTags(row?.addressNoteSources, fieldDefs);
            if (tags.length === 0) {
              return (
                <MenuItem disabled sx={{ py: 0.5, px: 1, fontSize: '0.78rem', minHeight: 'unset' }}>
                  אין ערכים להחזיר
                </MenuItem>
              );
            }
            return tags.map((tag, index) => (
              <MenuItem
                key={`${tag.field}-${tag.value}-${index}`}
                onClick={() => handleReturnFromAddressNote(tag)}
                sx={{ py: 0.5, px: 1, fontSize: '0.78rem', minHeight: 'unset' }}
              >
                {`החזר ל${tag.label}`}
              </MenuItem>
            ));
          })()
        )}
        {ADDRESS_FIELDS.includes(contextMenu?.field) && (
          <MenuItem
            onClick={handleMoveToAddressNote}
            sx={{ py: 0.5, px: 1, fontSize: '0.78rem', minHeight: 'unset' }}
          >
            העבר להערת כתובת
          </MenuItem>
        )}
        {/* פעולות השורה (#95) - אותן פונקציות כמו האייקונים שמופיעים בריחוף על השורה.
            בעמודות כתובת הן מופיעות אחרי אפשרויות הכתובת */}
        {contextMenu && (() => {
          const { id } = contextMenu;
          const row = rowsRef.current.find((r) => String(r.id) === String(id));
          const itemSx = { gap: 0.75, py: 0.5, px: 1, fontSize: '0.78rem', minHeight: 'unset' };
          const iconSx = { color: '#475569', fontSize: '1rem' };
          return [
            <MenuItem
              key="delete"
              onClick={() => { handleDeleteSingleRow(id); handleCloseContextMenu(); }}
              sx={{ ...itemSx, color: '#b91c1c' }}
            >
              <DeleteOutlineIcon sx={{ ...iconSx, color: '#b91c1c' }} />
              מחק שורה
            </MenuItem>,
            <MenuItem
              key="insert-above"
              onClick={() => { handleInsertRowAt(id, 'before'); handleCloseContextMenu(); }}
              sx={itemSx}
            >
              <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center' }}>
                <AddIcon sx={iconSx} />
                <ArrowUpwardIcon sx={{ ...iconSx, fontSize: '0.8rem' }} />
              </Box>
              הוסף שורה מעל
            </MenuItem>,
            <MenuItem
              key="insert-below"
              onClick={() => { handleInsertRowAt(id, 'after'); handleCloseContextMenu(); }}
              sx={itemSx}
            >
              <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center' }}>
                <AddIcon sx={iconSx} />
                <ArrowDownwardIcon sx={{ ...iconSx, fontSize: '0.8rem' }} />
              </Box>
              הוסף שורה מתחת
            </MenuItem>,
            // שורה חדשה שעוד לא נשמרה (בלי hashCode) - אין לה היסטוריה בשרת
            <MenuItem
              key="history"
              disabled={!row?.hashCode}
              onClick={() => { if (row) handleOpenHistory(row); handleCloseContextMenu(); }}
              sx={itemSx}
            >
              <HistoryOutlinedIcon sx={iconSx} />
              היסטוריה של השורה
            </MenuItem>,
          ];
        })()}
      </Menu>
      {/* חלונית שורות זהות - נבדק בכל לחיצה על "שמור את כל המוזמנים" (handleSaveClick),
          לפני בדיקת השדות החסרים/שגויים. אם כמה שורות בטבלה חלקות אותה זהות (בעל/אישה/
          שם משפחה/טלפון/כתובת) - כמו כשמעתיקים שורה ידנית, או שעריכה הופכת שתי שורות
          לזהות - מציגים את השורות המתנגשות זו מול זו (בדיוק כמו "כבר קיים קובץ בשם הזה"
          בהעתקת קבצים במחשב) ונותנים לבחור: להשאיר את שתיהן, או לבחור איזו מהן להשאיר */}
      <Dialog open={findReplaceOpen} onClose={() => setFindReplaceOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>חיפוש והחלפה</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              autoFocus
              label="חיפוש"
              value={findValue}
              onChange={(event) => setFindValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') handleReplaceAll();
              }}
              fullWidth
            />
            <TextField
              label="החלפה ב־"
              value={replaceValue}
              onChange={(event) => setReplaceValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') handleReplaceAll();
              }}
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFindReplaceOpen(false)}>ביטול</Button>
          <Button variant="contained" onClick={handleReplaceAll} disabled={!findValue}>החלף הכל</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={duplicateDialogOpen} onClose={handleCancelDuplicates} maxWidth="lg" fullWidth>
        <DialogTitle sx={{ fontWeight: 700, letterSpacing: '-0.01em', color: '#0f172a', fontFamily: '"Rubik", "Segoe UI", Arial, sans-serif' }}>
          נמצאו שורות זהות
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2, fontSize: '0.85rem', color: '#64748b' }}>
            נמצאו {duplicateGroups.length} קבוצות של שורות עם אותם פרטי זהות (בעל, אישה, שם משפחה, טלפון וכתובת). אפשר לבחור לכל קבוצה אם להשאיר את שתי השורות, או רק אחת מהן.
          </DialogContentText>
          {duplicateGroups.map((group, groupIndex) => {
            const visibleFieldDefs = displayFieldDefs.filter((f) => {
              if (f.technicalName === 'print') return true;
              return group.some((row) => {
                const value = row[f.technicalName];
                return value !== null && value !== undefined && String(value).trim() !== '';
              });
            });
            const defaultChoice = DUPLICATE_GROUP_DEFAULT_CHOICE;
            return (
              <Box key={groupIndex} sx={{ mb: 3, border: '1px solid #e2e8f0', borderRadius: 2, p: 1.5 }}>
                <TableContainer>
                  <Table
                    size="small"
                    sx={{
                      fontFamily: '"Rubik", "Segoe UI", Arial, sans-serif',
                      '& .MuiTableCell-root': { fontFamily: 'inherit', fontSize: '0.875rem' },
                    }}
                  >
                    <TableHead>
                      <TableRow>
                        <TableCell />
                        {visibleFieldDefs.map((f) => (
                          <TableCell key={f.technicalName} sx={{ fontWeight: 700, color: '#4b5563', letterSpacing: '0.01em', whiteSpace: 'nowrap' }}>{f.displayName}</TableCell>
                        ))}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {group.map((row) => (
                        <TableRow key={row.id}>
                          <TableCell>
                            <input
                              type="radio"
                              name={`duplicate-group-${groupIndex}`}
                              checked={(duplicateChoices[groupIndex] ?? defaultChoice) === String(row.id)}
                              onChange={() => setDuplicateChoices((prev) => ({ ...prev, [groupIndex]: String(row.id) }))}
                            />
                          </TableCell>
                          {visibleFieldDefs.map((f) => {
                            const value = row[f.technicalName];
                            const display = f.technicalName === 'print' ? (value ? 'כן' : 'לא') : (value ?? '');
                            return <TableCell key={f.technicalName} sx={{ whiteSpace: 'nowrap' }}>{display}</TableCell>;
                          })}
                        </TableRow>
                      ))}
                      <TableRow>
                        <TableCell>
                          <input
                            type="radio"
                            name={`duplicate-group-${groupIndex}`}
                            checked={(duplicateChoices[groupIndex] ?? defaultChoice) === 'both'}
                            onChange={() => setDuplicateChoices((prev) => ({ ...prev, [groupIndex]: 'both' }))}
                          />
                        </TableCell>
                        <TableCell colSpan={visibleFieldDefs.length} sx={{ fontWeight: 600, color: '#1e293b' }}>
                          השאר את שתיהן
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            );
          })}
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCancelDuplicates}>ביטול</Button>
          <Button onClick={handleConfirmDuplicates} variant="contained">
            אישור
          </Button>
        </DialogActions>
      </Dialog>

      {/* חלונית היסטוריית שינויים - נפתחת מאייקון ההסטוריה הצף על שורה (handleOpenHistory).
          לחיצה על שורת היסטוריה משחזרת את הערכים הישנים לתוך השורה הנוכחית בטבלה
          (handleRestoreFromHistory) - בדיוק כמו עריכה רגילה של תא, נשמר בפועל רק
          בלחיצה על "שמור את כל המוזמנים", לא מיד */}
      <Dialog open={Boolean(historyDialog)} onClose={handleCloseHistory} maxWidth="xl" fullWidth>
        <DialogTitle>
          <Typography sx={{ fontSize: '1.2rem', fontWeight: 700, letterSpacing: '-0.01em', color: '#0f172a', fontFamily: '"Rubik", "Segoe UI", Arial, sans-serif' }}>
            היסטוריית שינויים
          </Typography>
          {historyDialog?.row && (() => {
            const manName = historyDialog.row.man;
            const womanName = historyDialog.row.woman;
            const womanText = womanName ? (manName ? `ו${womanName}` : womanName) : '';
            const namePart = [manName || '', womanText, historyDialog.row.lastName || ''].filter(Boolean).join(' ');
            return (
              <Typography sx={{ fontSize: '0.95rem', color: '#64748b', fontWeight: 500, fontFamily: '"Rubik", "Segoe UI", Arial, sans-serif', mt: 0.5 }}>
                {namePart}
              </Typography>
            );
          })()}
        </DialogTitle>
        <DialogContent>
          {historyDialog?.loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <CircularProgress size={28} />
            </Box>
          ) : historyDialog?.entries?.length ? (
            <TableContainer>
              <Table
                size="small"
                sx={{
                  fontFamily: '"Rubik", "Segoe UI", Arial, sans-serif',
                  '& .MuiTableCell-root': { fontFamily: 'inherit', fontSize: '0.875rem' },
                }}
              >
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700, color: '#4b5563', letterSpacing: '0.01em' }}>תאריך שינוי</TableCell>
                    <TableCell sx={{ fontWeight: 700, color: '#4b5563', letterSpacing: '0.01em' }}>שונה ע"י</TableCell>
                    <TableCell sx={{ fontWeight: 700, color: '#4b5563', letterSpacing: '0.01em' }}>פעולה</TableCell>
                    {historyVisibleFieldDefs.map((f) => (
                      <TableCell key={f.technicalName} sx={{ fontWeight: 700, color: '#4b5563', letterSpacing: '0.01em', whiteSpace: 'nowrap' }}>{f.displayName}</TableCell>
                    ))}
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {historyDialog.entries.map((entry, index) => {
                    const canRestore = Boolean(entry.oldData);
                    const oldValues = historyOldValuesList[index];
                    return (
                      <TableRow
                        key={index}
                        hover={canRestore}
                        onClick={() => canRestore && handleRestoreFromHistory(entry.oldData)}
                        sx={{
                          cursor: canRestore ? 'pointer' : 'default',
                          opacity: canRestore ? 1 : 0.5,
                          '&:hover .restore-hint': { color: '#1d4ed8' },
                        }}
                      >
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{entry.changeDate ? new Date(entry.changeDate).toLocaleDateString('he-IL') : ''}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{entry.changedByName}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{HISTORY_OPERATION_LABELS[entry.operation] ?? entry.operation}</TableCell>
                        {historyVisibleFieldDefs.map((f) => {
                          const value = oldValues?.[f.technicalName];
                          const display = f.technicalName === 'print' ? (value ? 'כן' : 'לא') : (value ?? '');
                          return (
                            <TableCell key={f.technicalName} sx={{ whiteSpace: 'nowrap' }}>{display}</TableCell>
                          );
                        })}
                        <TableCell sx={{ color: '#3b82f6', fontWeight: 600, fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                          {canRestore ? <span className="restore-hint" style={{ transition: 'color 0.15s' }}>שחזר לגרסה זו</span> : ''}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          ) : historyDialog?.error ? (
            <DialogContentText sx={{ color: '#dc2626' }}>אירעה שגיאה בטעינת ההיסטוריה. נסו לרענן את הדף ולנסות שוב.</DialogContentText>
          ) : (
            <DialogContentText>לא נמצאה היסטוריה עבור נמען זה.</DialogContentText>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseHistory}>סגור</Button>
        </DialogActions>
      </Dialog>
    </Paper>

      {/* שורת בחירה - צפה מעל הכותרת, לא דוחפת את הטבלה למטה כשהיא נפתחת/נסגרת */}
      {selectionModel.length > 0 && (
        <Box
          sx={{
            position: 'absolute',
            top: 0,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 10,
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            px: 1.25,
            py: 0.4,
            bgcolor: '#ffffff',
            borderRadius: 999,
            border: '1px solid #e6e8ec',
            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.12)',
          }}
        >
          <IconButton size="small" onClick={() => { setSelectionModel([]); onSelectionChange([]); }} sx={{ p: 0.25 }}>
            <CloseIcon sx={{ fontSize: '1rem' }} />
          </IconButton>
          <Typography sx={{ fontWeight: 600, color: '#475569', whiteSpace: 'nowrap', fontSize: '0.75rem' }}>
            {selectionModel.length} נבחרו
          </Typography>
          <Button
            variant="outlined"
            color="error"
            size="small"
            onClick={handleDeleteRows}
            sx={{ borderRadius: 999, textTransform: 'none', fontWeight: 600, whiteSpace: 'nowrap', py: 0.15, px: 1, fontSize: '0.75rem' }}
          >
            מחק שורות
          </Button>
        </Box>
      )}

      {/* סיכום קטן ומוצמד לתחתית המסך - נשאר גלוי כל הזמן, גם כשגוללים בטבלה */}
      <Box
        sx={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 20,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          flexWrap: 'wrap',
          gap: 2,
          px: 2.5,
          py: 0.75,
          borderTop: '1px solid #e2e8f0',
          bgcolor: '#ffffff',
          fontSize: '0.75rem',
          boxShadow: '0 -2px 8px rgba(15, 23, 42, 0.05)',
        }}
      >
        {problemQueue.length > 0 && (
          <Typography component="span" sx={{ fontSize: 'inherit', fontWeight: 600, color: '#b45309' }}>
            מתקנים כעת - קופצים אוטומטית לשדה הבא עד שהכל יתוקן...
          </Typography>
        )}
        <Typography component="span" sx={{ fontSize: 'inherit', fontWeight: 600, color: '#334155' }}>
          סה"כ מוזמנים: {rows.length}
        </Typography>
        <Typography
          component="span"
          sx={{ fontSize: 'inherit', fontWeight: 600, color: problemRowCount > 0 ? '#b45309' : '#15803d' }}
        >
          {problemRowCount > 0 ? `דרושים תיקון: ${problemRowCount} שורות` : 'הכל תקין ✓'}
        </Typography>
      </Box>
    </Box>
  );
}



