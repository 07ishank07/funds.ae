// Shorter forms: ids fill themselves in, and the fields nobody needs day to day wait in a closed "More options" part at
// the end of the form. Plain data and functions (no imports), so the backend tests can load this file.

/** A new id the website can use, for example "job-3f9a1c7e". Existing ids are never changed: addresses use them. */
export const newId = (prefix) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`

/**
 * The document type with the named fields moved, in this order, into "More options".
 * With an idPrefix, a new document starts with an id already filled in.
 */
export function withMoreOptions(type, names, {idPrefix} = {}) {
  const missing = names.filter((n) => !type.fields.some((f) => f.name === n))
  if (missing.length) throw new Error(`${type.name} has no field ${missing.join(', ')}`)
  const ready = (f) => (f.name === 'id' && idPrefix ? {...f, initialValue: () => ({_type: 'slug', current: newId(idPrefix)})} : f)
  return {
    ...type,
    fieldsets: [...(type.fieldsets || []), {name: 'more', title: 'More options', description: 'You can leave these as they are.', options: {collapsible: true, collapsed: true}}],
    fields: [
      ...type.fields.filter((f) => !names.includes(f.name)).map(ready),
      ...names.map((n) => ({...ready(type.fields.find((f) => f.name === n)), fieldset: 'more'})),
    ],
  }
}
