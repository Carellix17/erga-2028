import { spawn } from 'node:child_process';
import { validateLoopbackHttpUrl } from './safe-exec.mjs';

export function browserOpenCommand(url, { platform = process.platform } = {}) {
  // Loopback http(s) only, validated before it reaches any launcher.
  const safe = validateLoopbackHttpUrl(url);
  if (platform === 'darwin') return { command: 'open', args: [safe] };
  // rundll32 takes the URL as one argv element; cmd.exe would re-parse & ^ %.
  if (platform === 'win32') return { command: 'rundll32', args: ['url.dll,FileProtocolHandler', safe] };
  return { command: 'xdg-open', args: [safe] };
}

export function openSystemBrowser(url, {
  platform = process.platform,
  spawnImpl = spawn,
} = {}) {
  try {
    const { command, args } = browserOpenCommand(url, { platform });
    const child = spawnImpl(command, args, { stdio: 'ignore', detached: true, shell: false, windowsHide: true });
    child.on('error', () => {});
    child.unref();
    return true;
  } catch {
    return false;
  }
}
