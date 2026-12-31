/** WhatsApp's own link, which works on phones and computers. Without a number it asks who to send it to. */
export function whatsAppLink(phone: string | null, text: string): string {
  // It needs the country code, without the plus. A number without one could belong to somebody else.
  const digits = phone?.trim().startsWith('+') ? phone.replace(/\D/g, '') : '';
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
