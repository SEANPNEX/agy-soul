import { execFile } from 'node:child_process';

/**
 * Execute Antigravity's `agentapi` asynchronously without blocking the Node.js event loop.
 * Uses `ANTIGRAVITY_AGENTAPI_EXE` (`language_server agentapi ...`) when provided by the host.
 *
 * @param {string[]} args
 * @param {{ projectId?: string, env?: Record<string, string | undefined>, execFileImpl?: typeof execFile }} [options]
 * @returns {Promise<any>}
 */
export function runAgentApi(args, { projectId, env = process.env, execFileImpl = execFile } = {}) {
  const childEnv = { ...env };
  if (projectId) {
    childEnv.ANTIGRAVITY_PROJECT_ID = projectId;
  }
  const exe = env?.ANTIGRAVITY_AGENTAPI_EXE;
  const file = exe || 'agentapi';
  const execArgs = exe ? ['agentapi', ...args] : args;

  return new Promise((resolve, reject) => {
    execFileImpl(
      file,
      execArgs,
      {
        encoding: 'utf-8',
        env: childEnv,
        windowsHide: true,
        timeout: 15000,
        maxBuffer: 16 * 1024 * 1024,
      },
      (err, stdout) => {
        if (err) {
          reject(err);
          return;
        }
        try {
          const out = String(stdout ?? '').trim();
          resolve(out ? JSON.parse(out) : {});
        } catch (parseErr) {
          reject(parseErr);
        }
      },
    );
  });
}

/**
 * Call immediately after `app.run()`: replaces `sidecar_sdk`'s built-in synchronous
 * `execFileSync('agentapi', ...)` handlers on `/_sidecar/*` with non-blocking async `execFile`.
 *
 * @param {any} app
 * @param {{ env?: Record<string, string | undefined>, execFileImpl?: typeof execFile }} [options]
 */
export function installAsyncHostRoutes(app, options = {}) {
  if (!app || typeof app.api !== 'function') {
    throw new Error('installAsyncHostRoutes requires a SidecarApp instance with .api()');
  }
  const run = (args, extra = {}) => runAgentApi(args, { ...options, ...extra });

  app.api(
    '/_sidecar/send-message',
    (data = {}) => {
      const args = ['send-message'];
      if (data.title) {
        args.push('--title', String(data.title));
      }
      args.push(String(data.conversationId || ''), String(data.message || ''));
      return run(args, { projectId: data.projectId });
    },
    'POST',
  );

  app.api(
    '/_sidecar/new-conversation',
    (data = {}) =>
      run(
        ['new-conversation', '--model', String(data.model || 'flash'), String(data.message || '')],
        { projectId: data.projectId },
      ),
    'POST',
  );

  app.api(
    '/_sidecar/get-conversation-metadata',
    (data = {}) => run(['get-conversation-metadata', String(data.conversationId || '')]),
    'POST',
  );

  return app;
}

const GUARDED_PROCESSES = new WeakSet();

/**
 * Suppress stray `EPIPE` errors when the host closes sidecar stdio pipes so the
 * process remains healthy instead of crashing in a restart loop.
 *
 * @param {NodeJS.Process | any} [proc=process]
 * @param {{ exitOnFatal?: boolean }} [options]
 */
export function installEpipeGuard(proc = process, { exitOnFatal = true } = {}) {
  if (!proc || GUARDED_PROCESSES.has(proc)) {
    return false;
  }
  GUARDED_PROCESSES.add(proc);

  const isEpipe = (err) => Boolean(err && err.code === 'EPIPE');

  for (const stream of [proc.stdout, proc.stderr]) {
    stream?.on?.('error', (err) => {
      if (!isEpipe(err)) {
        throw err;
      }
    });
  }

  const onFatal = (err) => {
    if (isEpipe(err)) {
      return;
    }
    try {
      console.error('[agy-soul] fatal:', err);
    } catch {
      // Ignore secondary logging pipe errors
    }
    if (exitOnFatal && typeof proc.exit === 'function') {
      proc.exit(1);
    }
  };

  proc.on?.('uncaughtException', onFatal);
  proc.on?.('unhandledRejection', onFatal);
  return true;
}
