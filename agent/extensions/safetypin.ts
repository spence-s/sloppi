import type {ExtensionAPI, ExtensionContext, ExtensionFactory} from '@earendil-works/pi-coding-agent';
import type {getSafetyPin} from 'pi-safetypin';

/**
 Loads the extension and its public API through native ESM so Pi's isolated
 extension loaders cannot give the footer a separate sandbox instance.
 */
export default async function safetyPin(pi: ExtensionAPI): Promise<void> {
  const apiUrl = import.meta.resolve('pi-safetypin');
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- The installed package's compiled extension lives beside its public API.
  const extension: {default: ExtensionFactory} = await import(new URL('extension.js', apiUrl).href);
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- A resolved URL keeps this import in the same native ESM cache as the extension.
  const api: {getSafetyPin: typeof getSafetyPin} = await import(apiUrl);
  await extension.default(pi);

  /**
   Observes the existing runtime without starting a sandbox or applying settings.
   */
  const updateStatus = async (_event: unknown, ctx: ExtensionContext): Promise<void> => {
    let isActive = false;
    try {
      const sandbox = await api.getSafetyPin({cwd: ctx.cwd});
      sandbox.getEnvironment();
      isActive = true;
    } catch {
      // Never claim protection when the runtime cannot confirm it.
    }

    const {theme} = ctx.ui;
    ctx.ui.setStatus('sandbox', `${theme.bold(theme.fg(isActive ? 'success' : 'warning', isActive ? '󰕥' : '󰻌'))} ${theme.fg('muted', isActive ? 'sandbox' : 'sandbox inactive')}`);
  };

  pi.on('session_start', updateStatus);
  pi.on('turn_end', updateStatus);
}
