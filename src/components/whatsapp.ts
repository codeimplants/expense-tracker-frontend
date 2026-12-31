import { Linking } from 'react-native';
import { whatsAppLink } from './whatsapp-link';

/** Opens WhatsApp with the message ready to send. The person still presses Send there. */
export const openWhatsApp = (phone: string | null, text: string): Promise<unknown> => Linking.openURL(whatsAppLink(phone, text));
