import { spawn } from 'node:child_process';
import { demoApi, demoConsole, demoEnvironment } from './environment';

const command = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const opts = { shell: process.platform === 'win32', stdio: 'inherit' } as const;
const env = demoEnvironment();
const args = process.argv.slice(2);
if (args[0] === 'prepare') {
  const task = spawn(command, ['run', 'db:migrate'], { ...opts, env });
  task.on('exit', (code) => {
    process.exitCode = code ?? 1;
  });
} else {
  const backend = spawn(command, ['run', 'demo:api'], { ...opts, env });
  const frontend = spawn(command, ['--prefix', 'frontend', 'run', 'start'], {
    ...opts,
    env: {
      ...env,
      API_ORIGIN: demoApi,
      CONSOLE_ORIGIN: demoConsole,
      BILLING_SIMULATOR: 'true',
    },
  });
  let stopping = false;
  const stop = (code: number) => {
    if (stopping) return;
    stopping = true;
    backend.kill();
    frontend.kill();
    process.exitCode = code;
  };
  backend.on('exit', (code) => stop(code ?? 0));
  frontend.on('exit', (code) => stop(code ?? 0));
  process.on('SIGINT', () => stop(0));
  process.on('SIGTERM', () => stop(0));
}
