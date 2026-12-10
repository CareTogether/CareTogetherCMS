export function saveBarStatus({
  dirty,
  saving,
  editing = false,
  error,
  saved = false,
}: {
  dirty: boolean;
  saving: boolean;
  editing?: boolean;
  error?: string;
  saved?: boolean;
}) {
  const unsaved = 'There are unsaved changes';
  if (saving) return { kind: 'saving', text: 'Saving…' } as const;
  if (editing)
    return { kind: 'editing', text: 'Cell edit in progress' } as const;
  if (error)
    return {
      kind: 'error',
      text: dirty ? unsaved : 'Changes could not be saved',
    } as const;
  if (dirty) return { kind: 'draft', text: unsaved } as const;
  if (saved)
    return { kind: 'saved', text: 'Changes saved successfully' } as const;
  return { kind: 'clean', text: '' } as const;
}
