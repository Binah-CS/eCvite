// src/components/InfoHint.jsx
// אייקון ⓘ קטן עם הסבר מורחב ב-Tooltip של MUI. ליד שדה שלא ברור מעצמו, בנוסף לכיתוב הקבוע
// שמתחתיו (helperText). משמש היום בהזמנות, ויכול לשמש באותו סגנון גם במעטפות
import { Tooltip } from '@mui/material';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';

export default function InfoHint({ title }) {
  return (
    <Tooltip title={title} placement="top" enterTouchDelay={0}>
      <InfoOutlinedIcon
        fontSize="small"
        color="action"
        tabIndex={0}
        aria-label={title}
        data-info-hint=""
        sx={{ verticalAlign: 'middle', cursor: 'help' }}
      />
    </Tooltip>
  );
}
