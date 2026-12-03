// src/components/OffsetControl.jsx
// הזזה של טקסט במ"מ בעזרת חצים ▲▼◀▶ (1 מ"מ ללחיצה), טקסט שמתאר את המצב וכפתור איפוס.
// הערך הוא { x, y } בכיוון הקריאה של הטקסט בהזמנה המקופלת: x חיובי = ימינה, y חיובי = למטה
// (ר' toSheetOffset ב-envelopeLayout). החצים לא מתהפכים ב-RTL: ▶ תמיד מזיז ימינה. לכן כיוון
// הכתיבה של קבוצת החצים נקבע ב-style (ולא ב-sx), שמטמון ה-RTL של MUI לא הופך.
// applied - ההיסט שבאמת הוחל (מהפריסה). כשהוא קטן מהבחירה, הטקסט הגיע לגבול
import { Box, Button, IconButton, Stack, Typography } from '@mui/material';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowLeftIcon from '@mui/icons-material/KeyboardArrowLeft';
import KeyboardArrowRightIcon from '@mui/icons-material/KeyboardArrowRight';
import { MODAL_TEXTS } from '../pages/HardCodePage';
import { normalizeOffset } from '../utils/envelopeLayout';
import InfoHint from './InfoHint';

const STEP_MM = 1;

// סכום של שברים עשרוניים (0.1 + 0.2) לא יוצא עגול. הצעד שלם, אבל ערך שמור יכול להיות שבר
const round = (value) => Math.round(value * 10) / 10;

export function describeOffset(offset) {
  const { x, y } = normalizeOffset(offset);
  return x === 0 && y === 0 ? MODAL_TEXTS.OFFSET_NONE : MODAL_TEXTS.OFFSET_STATUS({ x, y });
}

export default function OffsetControl({ id, label, value, applied = null, note = null, onChange }) {
  const offset = normalizeOffset(value);
  const move = (dx, dy) => onChange({ x: round(offset.x + dx), y: round(offset.y + dy) });
  const atLimit = Boolean(applied) && (Math.abs(applied.x - offset.x) > 1e-6 || Math.abs(applied.y - offset.y) > 1e-6);
  const isZero = offset.x === 0 && offset.y === 0;

  // gridArea ב-style ולא ב-sx: תוסף ה-RTL של MUI עלול להפוך את המילים left/right גם בערכים
  const arrow = (key, ariaLabel, Icon, dx, dy, gridArea) => (
    <IconButton key={key} size="small" aria-label={ariaLabel} data-offset-arrow={key} onClick={() => move(dx, dy)} style={{ gridArea }}>
      <Icon fontSize="small" />
    </IconButton>
  );

  return (
    <Box data-offset-control={id}>
      <Stack direction="row" alignItems="center" spacing={1}>
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
          {label} <InfoHint title={MODAL_TEXTS.INVITATION_POSITION_INFO} />
        </Typography>
        <div
          style={{
            direction: 'ltr',
            display: 'grid',
            gridTemplateAreas: '". n ." "w . e" ". s ."',
            gridTemplateColumns: 'repeat(3, 32px)',
          }}
        >
          {arrow('up', MODAL_TEXTS.OFFSET_UP, KeyboardArrowUpIcon, 0, -STEP_MM, 'n')}
          {arrow('left', MODAL_TEXTS.OFFSET_LEFT, KeyboardArrowLeftIcon, -STEP_MM, 0, 'w')}
          {arrow('right', MODAL_TEXTS.OFFSET_RIGHT, KeyboardArrowRightIcon, STEP_MM, 0, 'e')}
          {arrow('down', MODAL_TEXTS.OFFSET_DOWN, KeyboardArrowDownIcon, 0, STEP_MM, 's')}
        </div>
      </Stack>
      <Stack direction="row" alignItems="center" spacing={1}>
        <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }} data-offset-status="">
          {describeOffset(offset)}
        </Typography>
        <Button size="small" color="inherit" disabled={isZero} onClick={() => onChange({ x: 0, y: 0 })}>
          {MODAL_TEXTS.OFFSET_RESET}
        </Button>
      </Stack>
      {/* note - הערה קבועה מתחת לחצים (בשולח שעל הלשונית: לפי איזו תצוגה לקרוא את הכיוון) */}
      {note && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }} data-offset-note="">{note}</Typography>
      )}
      {atLimit && (
        <Typography variant="caption" color="warning.main" sx={{ display: 'block' }}>{MODAL_TEXTS.OFFSET_AT_LIMIT}</Typography>
      )}
    </Box>
  );
}
