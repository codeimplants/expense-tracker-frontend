import { API_BASE_URL } from '@/config';

/** Without an address, a finished build expects the API on its own address, behind the same web server. */
export const apiUrl: string = API_BASE_URL || (__DEV__ ? `http://${window.location.hostname}:4003` : window.location.origin);
