/** Format a calendar day without applying a browser time-zone offset. */
export function frenchDate(iso: string): string {
  return iso.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1");
}
