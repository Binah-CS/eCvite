// src/components/SizePicker.jsx
// בחירת גודל מטבלת גדלים, או מידות מותאמות עם הסיבה כשהן לא תקינות (וכפתור החלפה כשרק
// הרוחב והגובה הפוכים). משותף לכל מה שנבחר מטבלת גדלים (מעטפות, הזמנות). הרכיב לא שומר
// state משלו: הגודל נבחר דרך onSizeChange, והמידות דרך onCustomSizeChange
import { Button, FormControl, InputLabel, MenuItem, Select, Stack, TextField, Typography } from '@mui/material';
import { CUSTOM_ENVELOPE_ID, ENVELOPE_SIZE_LIMITS, getCustomSizeError } from '../utils/envelopeFormats';

const numberFromInput = (value) => (value === '' ? '' : Number(value));

// texts: labelId, label, custom, mmNote, width, height, errors (לפי הסיבה), swap
export default function SizePicker({ sizes, sizeId, customSize, limits = ENVELOPE_SIZE_LIMITS, texts, onSizeChange, onCustomSizeChange }) {
  const isCustom = sizeId === CUSTOM_ENVELOPE_ID;
  // הסיבה המדויקת מוצגת מתחת לשדות. בכל סיבה פונקציית המידות מחזירה null, ולכן התצוגה
  // והכפתורים נחסמים בלי בדיקה נוספת כאן
  const sizeError = isCustom ? getCustomSizeError(customSize, limits) : null;

  return (
    <>
      <FormControl fullWidth>
        <InputLabel id={texts.labelId}>{texts.label}</InputLabel>
        <Select
          labelId={texts.labelId}
          value={sizeId}
          label={texts.label}
          onChange={(event) => onSizeChange(event.target.value)}
        >
          {sizes.map((size) => <MenuItem key={size.id} value={size.id}>{size.label}</MenuItem>)}
          <MenuItem value={CUSTOM_ENVELOPE_ID}>{texts.custom}</MenuItem>
        </Select>
      </FormControl>

      {isCustom && (
        <Stack spacing={1}>
          <Typography variant="body2" color="text.secondary">{texts.mmNote}</Typography>
          {[
            ['widthMm', texts.width],
            ['heightMm', texts.height],
          ].map(([field, label]) => (
            <TextField
              key={field}
              size="small"
              type="number"
              label={label}
              inputProps={{ min: 0, step: 0.1 }}
              value={customSize[field]}
              onChange={(event) => onCustomSizeChange({ ...customSize, [field]: numberFromInput(event.target.value) })}
            />
          ))}
          {sizeError && (
            <Stack direction="row" alignItems="center" spacing={1}>
              <Typography variant="caption" color="error">{texts.errors[sizeError]}</Typography>
              {/* texts.swap ריק: המוצר לא מציע החלפה (הזמנה - שוכבת בלבד) */}
              {sizeError === 'swapped' && texts.swap && (
                <Button
                  size="small"
                  onClick={() => onCustomSizeChange({ ...customSize, widthMm: customSize.heightMm, heightMm: customSize.widthMm })}
                >
                  {texts.swap}
                </Button>
              )}
            </Stack>
          )}
        </Stack>
      )}
    </>
  );
}
