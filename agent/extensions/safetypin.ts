import type {ExtensionAPI, ExtensionContext} from '@earendil-works/pi-coding-agent';
import type {getSafetyPin} from 'pi-safetypin';

/**
 Observes the configured Safety Pin extension without registering a second sandbox owner.
 */
export default async function safetyPin(pi: ExtensionAPI): Promise<void> {
  const apiUrl = import.meta.resolve('pi-safetypin');
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- Native ESM uses the package's public API rather than Pi's isolated loader copy.
  const api: {getSafetyPin: typeof getSafetyPin} = await import(apiUrl);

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

  // All session_start handlers must finish before checking the shared runtime.
  pi.on('resources_discover', updateStatus);
  pi.on('turn_end', updateStatus);
}
