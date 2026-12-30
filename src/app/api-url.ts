import { TurboModuleRegistry, type TurboModule } from 'react-native';
import { API_BASE_URL } from '@/config';

interface SourceCode extends TurboModule {
  getConstants(): { scriptURL?: string };
}
/** In development the API runs on the computer that serves the app's code: 10.0.2.2 from an Android emulator. */
function developmentHost(): string {
  const source = TurboModuleRegistry.get<SourceCode>('SourceCode')?.getConstants().scriptURL ?? '';
  return /^https?:\/\/([^/:]+)/.exec(source)?.[1] ?? '10.0.2.2';
}
export const apiUrl: string = API_BASE_URL || `http://${developmentHost()}:4003`;
