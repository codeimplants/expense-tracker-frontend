import { ErrorBoundaryScreen } from '@codeimplants/ui-kit';
import { queryClient } from '@/data/client';
import { appInfo } from './app-info';
import { contactFor } from './support';
import type { ServerConfig } from '@app/contract';
import { t } from '@/i18n';

export default function CrashScreen({ error, onReset }: { error: Error; onReset: () => void }) {
  // This stands outside the app's providers, so it reads the saved settings directly.
  const support = queryClient.getQueryData<ServerConfig>(['config'])?.platform?.support;
  return (
    <ErrorBoundaryScreen
      title={t('Something went wrong')} description={t('The app ran into a problem. Your saved changes are safe.')} resetButtonText={t('Try again')} showTips={false}
      error={error} errorContext={{ errorMessage: error.message, appVersion: appInfo.version, platform: appInfo.platform }} onReset={onReset} support={support ? contactFor(support) : undefined}
      resetButtonStyle={{ backgroundColor: '#7A2E77' }}
    />
  );
}
