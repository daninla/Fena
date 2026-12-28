import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const WEB_URL = 'http://localhost:18080';
/** Long enough to pay, short enough to watch an order expire. */
export const PAYMENT_WINDOW_SECONDS = 30;

/**
 * Starts a second, throwaway copy of the application on its own ports, so the
 * tests never touch the data of a running `docker compose up`.
 */
export default function startStack() {
  const compose = (...args: string[]) =>
    // The project name is fixed here: `down -v` must never reach another project.
    execFileSync('docker', ['compose', '-p', 'fena-e2e', ...args], {
      cwd: fileURLToPath(new URL('../../..', import.meta.url)),
      stdio: 'inherit',
      env: {
        ...process.env,
        WEB_PORT: new URL(WEB_URL).port,
        API_PORT: '13000',
        POSTGRES_PORT: '15432',
        RABBITMQ_PORT: '25672',
        RABBITMQ_UI_PORT: '25673',
        PAYMENT_WINDOW_SECONDS: String(PAYMENT_WINDOW_SECONDS),
        EMAIL_RETRY_DELAYS_SECONDS: '5,30,120',
        FAKE_MAIL_FAILURE_RATE: '0',
      },
    });
  const remove = () => compose('down', '--volumes');

  remove();
  try {
    compose('up', '--detach', '--build', '--wait');
  } catch (error) {
    // Show why it did not start, then leave nothing running.
    compose('logs', '--tail', '50');
    remove();
    throw error;
  }
  return remove;
}
