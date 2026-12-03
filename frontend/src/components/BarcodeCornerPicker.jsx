// src/components/BarcodeCornerPicker.jsx
// בחירת הפינה של ברקוד המשלוח: ריבוע קטן שמייצג את החזית, עם ארבעה כפתורים בפינותיו
// (ToggleButtonGroup, בחירה אחת). הפינה בכיוון הקריאה של כתובת הנמען.
//
// הסידור נקבע ב-style (direction: ltr ו-grid) ולא ב-sx, כמו ב-OffsetControl: מטמון ה-RTL
// של MUI לא נוגע ב-style, ולכן "ימין" נשאר בצד ימין גם בממשק RTL.
//
// value - הבחירה המלאה (resolveShipmentPlacement: { corner, offset }). onChange מקבל אותה
// עם הפינה החדשה, וה-offset נשמר כמו שהוא - כדי שאפשר יהיה להוסיף בהמשך הזזה במ"מ עם
// OffsetControl לצד הבחירה, בלי לשנות את הרכיב הזה
import { Stack, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import { MODAL_TEXTS } from '../pages/HardCodePage';
import { BARCODE_CORNERS, sanitizeShipmentPlacement } from '../utils/barcodeSpec';
import InfoHint from './InfoHint';

// אייקון קטן שנראה כמו ברקוד: פסים אנכיים בעוביים שונים, בצבע הטקסט (currentColor) - ולכן
// לבן כשהכפתור נבחר (color: primary.contrastText)
const ICON_BARS = [{ x: 0, w: 1.5 }, { x: 2.5, w: 1 }, { x: 4.5, w: 2 }, { x: 7.5, w: 1 }, { x: 9.5, w: 1.5 }, { x: 12, w: 1 }];

function BarcodeIcon() {
  return (
    <svg data-barcode-icon="" aria-hidden="true" focusable="false" viewBox="0 0 13 10" width={13} height={10} style={{ display: 'block' }}>
      {ICON_BARS.map(({ x, w }) => <rect key={x} x={x} y={0} width={w} height={10} fill="currentColor" />)}
    </svg>
  );
}

const GRID_AREAS ={ 'top-left': 'tl', 'top-right': 'tr', 'bottom-left': 'bl', 'bottom-right': 'br' };

export default function BarcodeCornerPicker({ value, onChange }) {
  const placement = sanitizeShipmentPlacement(value);

  return (
    <Stack direction="row" alignItems="center" spacing={1} data-barcode-corner-picker="">
      <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
        {MODAL_TEXTS.BARCODE_CORNER_LABEL} <InfoHint title={MODAL_TEXTS.BARCODE_CORNER_INFO} />
      </Typography>
      <ToggleButtonGroup
        exclusive
        size="small"
        value={placement.corner}
        aria-label={MODAL_TEXTS.BARCODE_CORNER_LABEL}
        // לחיצה על הפינה שכבר נבחרה מחזירה null - נשארים עם הבחירה הקיימת
        onChange={(event, corner) => {
          if (corner) onChange({ ...placement, corner });
        }}
        style={{
          direction: 'ltr',
          display: 'grid',
          gridTemplateAreas: '"tl . tr" ". . ." "bl . br"',
          gridTemplateColumns: '24px 28px 24px',
          gridTemplateRows: '24px 8px 24px',
          border: '1px solid #9ca3af',
          borderRadius: 4,
          padding: 2,
        }}
      >
        {BARCODE_CORNERS.map((corner) => (
          <Tooltip key={corner} title={MODAL_TEXTS.BARCODE_CORNERS[corner]} placement="top">
            <ToggleButton
              value={corner}
              aria-label={MODAL_TEXTS.BARCODE_CORNERS[corner]}
              data-barcode-corner={corner}
              style={{ gridArea: GRID_AREAS[corner], padding: 0, minWidth: 0, border: 'none', borderRadius: 3 }}
              sx={{ '&.Mui-selected, &.Mui-selected:hover': { bgcolor: 'primary.main', color: 'primary.contrastText' } }}
            >
              <BarcodeIcon />
            </ToggleButton>
          </Tooltip>
        ))}
      </ToggleButtonGroup>
    </Stack>
  );
}
