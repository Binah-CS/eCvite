// src/components/SendersEditor.jsx
// השדות של השולחים, הסרה והוספה של שולח. משותף לכל מוצר שמדפיס שולח (מעטפות, הזמנות).
// שולחים מעבר ל-maxSenders לא מוצגים, אבל גם לא נמחקים - הם חוזרים כשהמצב מאפשר אותם.
// הרכיב לא שומר state משלו: כל שינוי עובר כרשימה המלאה ב-onChange
import { Box, Button, Stack, TextField, Typography } from '@mui/material';
import { MODAL_TEXTS } from '../pages/HardCodePage';
import { createEmptySender, isSenderComplete } from '../utils/envelopeFormats';

function SenderFields({ sender, index, canRemove, onChange, onRemove }) {
  const field = (name, label, inputProps) => (
    <TextField
      fullWidth
      size="small"
      label={label}
      value={sender[name]}
      inputProps={inputProps}
      onChange={(event) => onChange({ ...sender, [name]: event.target.value })}
    />
  );

  return (
    <Stack spacing={1}>
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Typography variant="body2" fontWeight={600}>{MODAL_TEXTS.ENVELOPE_SENDER_TITLE(index)}</Typography>
        {canRemove && <Button size="small" color="inherit" onClick={onRemove}>{MODAL_TEXTS.ENVELOPE_REMOVE_SENDER}</Button>}
      </Stack>
      {field('name', MODAL_TEXTS.ENVELOPE_SENDER_NAME)}
      <Stack direction="row" spacing={1}>
        {field('street', MODAL_TEXTS.ENVELOPE_SENDER_STREET)}
        <Box sx={{ width: 110, flexShrink: 0 }}>{field('houseNo', MODAL_TEXTS.ENVELOPE_SENDER_HOUSE_NO)}</Box>
      </Stack>
      <Stack direction="row" spacing={1}>
        {field('city', MODAL_TEXTS.ENVELOPE_SENDER_CITY)}
        <Box sx={{ width: 130, flexShrink: 0 }}>{field('zip', MODAL_TEXTS.ENVELOPE_SENDER_ZIP)}</Box>
      </Stack>
      {field('country', MODAL_TEXTS.ENVELOPE_SENDER_COUNTRY)}
      {!isSenderComplete(sender) && (
        <Typography variant="caption" color="error">{MODAL_TEXTS.ENVELOPE_SENDER_INCOMPLETE}</Typography>
      )}
    </Stack>
  );
}

export default function SendersEditor({ senders, maxSenders, onChange }) {
  const visibleSenders = senders.slice(0, maxSenders);
  const updateSender = (index, sender) => onChange(senders.map((current, i) => (i === index ? sender : current)));

  return (
    <>
      {visibleSenders.map((sender, index) => (
        <SenderFields
          key={index}
          sender={sender}
          index={index}
          canRemove={visibleSenders.length > 1}
          onChange={(next) => updateSender(index, next)}
          onRemove={() => onChange(senders.filter((_, i) => i !== index))}
        />
      ))}

      {senders.length < maxSenders && (
        <Button size="small" onClick={() => onChange([...senders, createEmptySender()])}>
          {MODAL_TEXTS.ENVELOPE_ADD_SENDER}
        </Button>
      )}
    </>
  );
}
