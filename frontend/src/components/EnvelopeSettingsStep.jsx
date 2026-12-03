// src/components/EnvelopeSettingsStep.jsx
// החלק של המעטפה בחלון ההגדרות: גודל, הדפסת שולח, לשונית ופרטי שולח. הגדרות הכתב
// והפנייה נשארות ב-PrintModal ומשותפות למדבקות. הרכיב לא שומר state משלו.
// בחירת הגודל (SizePicker) ופרטי השולחים (SendersEditor) משותפים למוצרים אחרים
import { Box, Checkbox, FormControlLabel, Radio, RadioGroup, Stack, TextField, Typography } from '@mui/material';
import { MODAL_TEXTS } from '../pages/HardCodePage';
import {
  ENVELOPE_SIZES,
  getDefaultFlapDepth,
  getSenderMode,
  isValidFlapDepth,
  resolveEnvelopeDimensions,
} from '../utils/envelopeFormats';
import { getMaxSenders } from '../utils/envelopeLayout';
import SizePicker from './SizePicker';
import SendersEditor from './SendersEditor';
import BarcodeCornerPicker from './BarcodeCornerPicker';
import { isBarcodeFeatureEnabled, resolveShipmentPlacement } from '../utils/barcodeSpec';

const numberFromInput = (value) => (value === '' ? '' : Number(value));

const ENVELOPE_SIZE_TEXTS = {
  labelId: 'envelope-size-label',
  label: MODAL_TEXTS.ENVELOPE_SIZE_INPUT_LABEL,
  custom: MODAL_TEXTS.ENVELOPE_SIZE_CUSTOM,
  mmNote: MODAL_TEXTS.ENVELOPE_MM_NOTE,
  width: MODAL_TEXTS.ENVELOPE_WIDTH,
  height: MODAL_TEXTS.ENVELOPE_HEIGHT,
  errors: MODAL_TEXTS.ENVELOPE_SIZE_ERRORS,
  swap: MODAL_TEXTS.ENVELOPE_SWAP_SIZE,
};

export default function EnvelopeSettingsStep({ settings, onChange }) {
  const update = (patch) => onChange({ ...settings, ...patch });
  const dimensions = resolveEnvelopeDimensions(settings);
  const senderMode = getSenderMode(settings);
  // שולחים מעבר למה שהמצב (או צורת הלשונית) מדפיס לא מוצגים, אבל גם לא נמחקים - הם חוזרים
  // במעבר ללשונית ישרה. ההודעה על כך מוצגת מתחת לתצוגה (EnvelopeNotices)
  const maxSenders = getMaxSenders(settings);

  return (
    <>
      <SizePicker
        sizes={ENVELOPE_SIZES}
        sizeId={settings.sizeId}
        customSize={settings.customSize}
        texts={ENVELOPE_SIZE_TEXTS}
        onSizeChange={(sizeId) => update({ sizeId, flapDepthMm: getDefaultFlapDepth(sizeId) })}
        onCustomSizeChange={(customSize) => update({ customSize })}
      />

      <FormControlLabel
        control={(
          <Checkbox
            checked={settings.printSender}
            onChange={(event) => update({ printSender: event.target.checked })}
          />
        )}
        label={MODAL_TEXTS.ENVELOPE_PRINT_SENDER}
      />

      {settings.printSender && (
        <Stack spacing={2}>
          <Box>
            <Typography variant="body2" color="text.secondary">{MODAL_TEXTS.ENVELOPE_SENDER_PLACEMENT}</Typography>
            <RadioGroup value={senderMode} onChange={(event) => update({ senderPlacement: event.target.value })}>
              <FormControlLabel value="openFlap" control={<Radio size="small" />} label={MODAL_TEXTS.ENVELOPE_PLACEMENT_FLAP} />
              <FormControlLabel value="frontCorner" control={<Radio size="small" />} label={MODAL_TEXTS.ENVELOPE_PLACEMENT_CORNER} />
            </RadioGroup>
          </Box>

          {senderMode === 'frontCorner' && (
            <Box>
              <Stack direction="row" alignItems="center" spacing={1}>
                <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>{MODAL_TEXTS.ENVELOPE_CORNER_SIDE}</Typography>
                <RadioGroup row value={settings.cornerSide} onChange={(event) => update({ cornerSide: event.target.value })}>
                  <FormControlLabel value="auto" control={<Radio size="small" />} label={MODAL_TEXTS.ENVELOPE_SIDE_AUTO} />
                  <FormControlLabel value="right" control={<Radio size="small" />} label={MODAL_TEXTS.ENVELOPE_SIDE_RIGHT} />
                  <FormControlLabel value="left" control={<Radio size="small" />} label={MODAL_TEXTS.ENVELOPE_SIDE_LEFT} sx={{ mr: 0 }} />
                </RadioGroup>
              </Stack>
              {settings.cornerSide === 'auto' && (
                <Typography variant="caption" color="text.secondary">{MODAL_TEXTS.ENVELOPE_SIDE_AUTO_NOTE}</Typography>
              )}
            </Box>
          )}

          {senderMode === 'openFlap' && (
            <>
              <TextField
                size="small"
                type="number"
                label={MODAL_TEXTS.ENVELOPE_FLAP_DEPTH}
                inputProps={{ min: 0, step: 1 }}
                value={settings.flapDepthMm}
                error={Boolean(dimensions) && !isValidFlapDepth(settings.flapDepthMm, dimensions.heightMm)}
                helperText={dimensions && !isValidFlapDepth(settings.flapDepthMm, dimensions.heightMm)
                  ? MODAL_TEXTS.ENVELOPE_FLAP_DEPTH_INVALID
                  : undefined}
                onChange={(event) => update({ flapDepthMm: numberFromInput(event.target.value) })}
              />

              <Stack direction="row" alignItems="center" spacing={1}>
                <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>{MODAL_TEXTS.ENVELOPE_FLAP_SHAPE}</Typography>
                <RadioGroup row value={settings.flapShape} onChange={(event) => update({ flapShape: event.target.value })}>
                  <FormControlLabel value="straight" control={<Radio size="small" />} label={MODAL_TEXTS.ENVELOPE_FLAP_STRAIGHT} />
                  <FormControlLabel value="triangular" control={<Radio size="small" />} label={MODAL_TEXTS.ENVELOPE_FLAP_TRIANGULAR} sx={{ mr: 0 }} />
                </RadioGroup>
              </Stack>
            </>
          )}

          <SendersEditor senders={settings.senders} maxSenders={maxSenders} onChange={(senders) => update({ senders })} />
        </Stack>
      )}

      {/* פינת ברקוד המשלוח - רק כשהכלי פעיל (הדגל המקומי). בלי בחירה שמורה: ימין למעלה */}
      {isBarcodeFeatureEnabled() && (
        <Box sx={{ mt: 2 }}>
          <BarcodeCornerPicker
            value={resolveShipmentPlacement(settings)}
            onChange={(shipmentBarcode) => update({ shipmentBarcode })}
          />
        </Box>
      )}
    </>
  );
}
