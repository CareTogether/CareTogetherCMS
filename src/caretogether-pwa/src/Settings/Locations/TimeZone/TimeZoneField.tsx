import { Autocomplete, TextField } from '@mui/material';
import { useMemo } from 'react';
import {
  Control,
  Controller,
  FieldValues,
  Path,
  PathValue,
} from 'react-hook-form';
import {
  browserTimeZones,
  timeZoneLabel,
  timeZoneOptions,
} from './timeZoneOptions';

type Props<T extends FieldValues> = {
  name: Path<T>;
  control: Control<T>;
  fullWidth?: boolean;
};

export function TimeZoneField<T extends FieldValues>({
  name,
  control,
  fullWidth,
}: Props<T>) {
  const supportedTimeZones = useMemo(() => browserTimeZones(), []);

  return (
    <Controller
      name={name}
      control={control}
      rules={{ required: 'Time zone is required' }}
      render={({ field, fieldState }) => {
        const options = timeZoneOptions(supportedTimeZones, field.value);
        return (
          <Autocomplete
            options={options}
            groupBy={(option) => option.group}
            getOptionLabel={(option) => timeZoneLabel(option.id)}
            isOptionEqualToValue={(option, value) => option.id === value.id}
            value={options.find((option) => option.id === field.value) ?? null}
            onChange={(_, option) =>
              field.onChange((option?.id ?? '') as PathValue<T, Path<T>>)
            }
            onBlur={field.onBlur}
            fullWidth={fullWidth}
            sx={fullWidth ? undefined : { minWidth: 320 }}
            renderInput={(params) => (
              <TextField
                {...params}
                className="ph-unmask"
                inputRef={field.ref}
                label="Time zone"
                required
                size={fullWidth ? undefined : 'small'}
                error={!!fieldState.error}
                helperText={
                  fieldState.error?.message ??
                  'Dates and due dates for this location are calculated in this time zone'
                }
              />
            )}
          />
        );
      }}
    />
  );
}
