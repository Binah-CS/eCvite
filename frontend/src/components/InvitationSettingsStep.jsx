// src/components/InvitationSettingsStep.jsx
// החלק של ההזמנה בחלון ההגדרות (הדפסה על ההזמנה, בלי מעטפה). כמו EnvelopeSettingsStep, הרכיב
// לא שומר state משלו, והגדרות הכתב והפנייה נשארות ב-PrintModal. שני אזורים:
//   - "מבנה ההזמנה": הגודל המקופל, גובה הלשונית וצורתה (תמיד - הדף הפיזי תמיד כולל לשונית),
//     גובה החלק המתקפל פנימה, גודל הדף הפתוח, ומיקום הנמען
//   - "שולח": האם להדפיס, מיקום (על הלשונית או בפינה, כמו במעטפה), פרטים ומיקום השולח
// בחירת הגודל (SizePicker) ופרטי השולחים (SendersEditor) הם אותם רכיבים של המעטפה.
// appliedOffsets - ההיסטים שבאמת הוחלו (מהפריסה), כדי להראות כשהטקסט הגיע לגבול
import { Alert, Box, Checkbox, Divider, FormControlLabel, InputAdornment, Radio, RadioGroup, Stack, TextField, Typography } from '@mui/material';
import { MODAL_TEXTS } from '../pages/HardCodePage';
import { getDefaultFlapDepth, getSenderMode, isValidFlapDepth } from '../utils/envelopeFormats';
import { getMaxSenders } from '../utils/envelopeLayout';
import {
  INVITATION_SIZES,
  INVITATION_SIZE_LIMITS,
  getDefaultFirstPanel,
  getOpenSheetSize,
  isLongSheet,
  resolveFirstPanelMm,
  resolveInvitationDimensions,
} from '../utils/invitationFormats';
import SizePicker from './SizePicker';
import SendersEditor from './SendersEditor';
import OffsetControl from './OffsetControl';
import BarcodeCornerPicker from './BarcodeCornerPicker';
import { isBarcodeFeatureEnabled, resolveShipmentPlacement } from '../utils/barcodeSpec';
import InfoHint from './InfoHint';

const numberFromInput = (value) => (value === '' ? '' : Number(value));

const INVITATION_SIZE_TEXTS = {
  labelId: 'invitation-size-label',
  label: MODAL_TEXTS.INVITATION_SIZE_INPUT_LABEL,
  custom: MODAL_TEXTS.INVITATION_SIZE_CUSTOM,
  mmNote: MODAL_TEXTS.INVITATION_MM_NOTE,
  width: MODAL_TEXTS.INVITATION_WIDTH,
  height: MODAL_TEXTS.INVITATION_HEIGHT,
  errors: MODAL_TEXTS.INVITATION_SIZE_ERRORS,
  // בשלב הזה הזמנה שוכבת בלבד, ולכן אין הצעה להחליף רוחב וגובה
  swap: null,
};

function SectionTitle({ children }) {
  return <Typography variant="subtitle2" fontWeight={700}>{children}</Typography>;
}

// שדה מספר עם כיתוב קבוע מתחתיו, והסבר מורחב ב-ⓘ בתוך השדה. לא בתווית: התווית של MUI לא
// תמיד מקבלת ריחוף, ואז ה-Tooltip לא היה נפתח
function NumberField({ id, label, info, help, error, value, onChange }) {
  return (
    <TextField
      id={id}
      size="small"
      type="number"
      label={label}
      inputProps={{ min: 0, step: 1 }}
      InputProps={{ endAdornment: <InputAdornment position="end"><InfoHint title={info} /></InputAdornment> }}
      value={value ?? ''}
      error={Boolean(error)}
      helperText={error || help}
      onChange={(event) => onChange(numberFromInput(event.target.value))}
    />
  );
}

export default function InvitationSettingsStep({ settings, onChange, appliedOffsets = null }) {
  const update = (patch) => onChange({ ...settings, ...patch });
  const dimensions = resolveInvitationDimensions(settings);
  const sheet = getOpenSheetSize(settings);
  const senderMode = getSenderMode(settings);
  const maxSenders = getMaxSenders(settings);
  const tabError = dimensions && !isValidFlapDepth(settings.flapDepthMm, dimensions.heightMm)
    ? MODAL_TEXTS.INVITATION_TAB_HEIGHT_INVALID : null;
  const innerError = dimensions && resolveFirstPanelMm(settings.firstPanelMm, dimensions.heightMm) === null
    ? MODAL_TEXTS.INVITATION_INNER_HEIGHT_INVALID : null;

  return (
    <Stack spacing={2} data-invitation-settings="">
      <SectionTitle>{MODAL_TEXTS.INVITATION_STRUCTURE_TITLE}</SectionTitle>
      <SizePicker
        sizes={INVITATION_SIZES}
        sizeId={settings.sizeId}
        customSize={settings.customSize}
        limits={INVITATION_SIZE_LIMITS}
        texts={INVITATION_SIZE_TEXTS}
        onSizeChange={(sizeId) => update({
          sizeId,
          flapDepthMm: getDefaultFlapDepth(sizeId, INVITATION_SIZES),
          firstPanelMm: getDefaultFirstPanel(sizeId),
        })}
        onCustomSizeChange={(customSize) => update({ customSize })}
      />

      <NumberField
        id="invitation-tab-height"
        label={MODAL_TEXTS.INVITATION_TAB_HEIGHT}
        info={MODAL_TEXTS.INVITATION_TAB_HEIGHT_INFO}
        help={MODAL_TEXTS.INVITATION_TAB_HEIGHT_HELP}
        error={tabError}
        value={settings.flapDepthMm}
        onChange={(flapDepthMm) => update({ flapDepthMm })}
      />

      <Stack direction="row" alignItems="center" spacing={1}>
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>{MODAL_TEXTS.INVITATION_TAB_SHAPE}</Typography>
        <RadioGroup row value={settings.flapShape} onChange={(event) => update({ flapShape: event.target.value })}>
          <FormControlLabel value="straight" control={<Radio size="small" />} label={MODAL_TEXTS.ENVELOPE_FLAP_STRAIGHT} />
          <FormControlLabel value="triangular" control={<Radio size="small" />} label={MODAL_TEXTS.ENVELOPE_FLAP_TRIANGULAR} sx={{ mr: 0 }} />
        </RadioGroup>
      </Stack>

      <NumberField
        id="invitation-inner-height"
        label={MODAL_TEXTS.INVITATION_INNER_HEIGHT}
        info={MODAL_TEXTS.INVITATION_INNER_HEIGHT_INFO}
        help={MODAL_TEXTS.INVITATION_INNER_HEIGHT_HELP}
        error={innerError}
        value={settings.firstPanelMm}
        onChange={(firstPanelMm) => update({ firstPanelMm: firstPanelMm === '' ? null : firstPanelMm })}
      />

      {sheet && (
        <Box data-open-sheet-size="">
          <Typography variant="body2" color="text.secondary">{MODAL_TEXTS.INVITATION_OPEN_SIZE(sheet.widthMm, sheet.heightMm)}</Typography>
          {isLongSheet(sheet) && <Alert severity="warning" sx={{ mt: 1 }}>{MODAL_TEXTS.INVITATION_LONG_SHEET}</Alert>}
        </Box>
      )}

      <OffsetControl
        id="recipient"
        label={MODAL_TEXTS.INVITATION_RECIPIENT_POSITION}
        value={settings.recipientOffset}
        applied={appliedOffsets?.recipient}
        onChange={(recipientOffset) => update({ recipientOffset })}
      />

      {/* פינת ברקוד המשלוח - רק כשהכלי פעיל (הדגל המקומי). בלי בחירה שמורה: ימין למעלה */}
      {isBarcodeFeatureEnabled() && (
        <BarcodeCornerPicker
          value={resolveShipmentPlacement(settings)}
          onChange={(shipmentBarcode) => update({ shipmentBarcode })}
        />
      )}

      <Divider />
      <SectionTitle>{MODAL_TEXTS.INVITATION_SENDER_TITLE}</SectionTitle>
      <FormControlLabel
        control={<Checkbox checked={settings.printSender} onChange={(event) => update({ printSender: event.target.checked })} />}
        label={MODAL_TEXTS.ENVELOPE_PRINT_SENDER}
      />

      {settings.printSender && (
        <Stack spacing={2}>
          <Box>
            <Typography variant="body2" color="text.secondary">{MODAL_TEXTS.ENVELOPE_SENDER_PLACEMENT}</Typography>
            <RadioGroup value={senderMode} onChange={(event) => update({ senderPlacement: event.target.value })}>
              <FormControlLabel value="openFlap" control={<Radio size="small" />} label={MODAL_TEXTS.INVITATION_PLACEMENT_FLAP} />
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

          <SendersEditor senders={settings.senders} maxSenders={maxSenders} onChange={(senders) => update({ senders })} />

          <OffsetControl
            id="sender"
            label={MODAL_TEXTS.INVITATION_SENDER_POSITION}
            value={settings.senderOffset}
            applied={appliedOffsets?.sender}
            // על הלשונית השולח מודפס הפוך, והחצים פועלים לפי ההזמנה המקופלת (כיוון הקריאה)
            note={senderMode === 'openFlap' ? MODAL_TEXTS.INVITATION_FLAP_SENDER_DIRECTION_NOTE : null}
            onChange={(senderOffset) => update({ senderOffset })}
          />
        </Stack>
      )}
    </Stack>
  );
}
