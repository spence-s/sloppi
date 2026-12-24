import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {constants} from 'node:os';
import {basename} from 'node:path';
import process from 'node:process';
import {
  createLocalBashOperations,
  type BashOperations,
  type ExtensionAPI,
} from '@earendil-works/pi-coding-agent';

/**
Runs user-entered host commands through the user's zsh startup file so aliases
and shell functions remain available without enabling interactive terminal UI.
The shell stays non-interactive even when a command needs terminal input; enabling
interactive mode can trigger prompt plugins' job-control initialization errors.
Before evaluation, a startup-disabled Zsh child records the original input with
native history builtins. Only this recorder is interactive, because fc does not
write files in non-interactive shells; it does not load .zshrc or prompt plugins.
Completion is published after Pi can record the Bash result. A synchronous
operations handoff lets other extensions wrap execution without relying on the
load order of Pi's short-circuiting user_bash handlers.
*/
export default function zshrc(pi: ExtensionAPI): void {
  const userShell = process.env.SHELL;
  if (userShell === undefined || basename(userShell) !== 'zsh') {
    return;
  }

  const local = createLocalBashOperations({shellPath: userShell});
  /**
  Prepends only a native history append to the existing alias-aware evaluation.
  Passing the original input as an argument prevents it from executing in the
  recorder, and recording first retains commands that exit or are terminated.
  */
  pi.on('user_bash', (event, ctx) => {
    // Pi strips the first two bangs and marks the command as excluded.
    const isTripleBang = event.excludeFromContext && event.command.startsWith('!');
    const input = isTripleBang ? event.command.slice(1).trimStart() : event.command.replace(/^\s*i[\t ]+/v, '');
    const requiresFullTerminal = isTripleBang || /^(?:\/usr\/bin\/)?sudo(?:edit|\s+(?:-e|--edit))(?:\s|$)/v.test(input);
    const isSudo = /^\s*(?:\/usr\/bin\/)?sudo(?:\s|$)/v.test(input);
    const hasTerminal = ctx?.mode === 'tui' && process.stdin.isTTY;
    const requiresInput = input !== event.command || requiresFullTerminal;
    if (requiresInput && !hasTerminal) {
      throw new Error('Interactive commands require a terminal in Pi TUI mode.');
    }

    if (requiresFullTerminal && (!process.stdout.isTTY || !process.stderr.isTTY)) {
      throw new Error('Full terminal commands require stdout and stderr attached to a terminal.');
    }

    // Inherit history settings as arguments, not exported environment variables.
    // Keep the entry in the child only, avoiding a duplicate save by the parent.
    const record = `if [[ -n $HISTFILE && $HISTSIZE -gt 0 && $SAVEHIST -gt 0 ]]; then
  '${userShell.replaceAll('\'', '\'"\'"\'')}' -fi -c 'HISTFILE=$1 HISTSIZE=$2 SAVEHIST=$3; builtin print -rs -- "$4"; builtin fc -AI; SAVEHIST=0' sloppi-history "$HISTFILE" "$HISTSIZE" "$SAVEHIST" '${input.replaceAll('\'', '\'"\'"\'')}' || true
fi`;
    const command = `source ~/.zshrc\neval -- '${`${record}\n${input}`.replaceAll('\'', '\'"\'"\'')}'`;
    const execution: {command: string; operations: BashOperations} = {
      command: event.command,
      operations: {
        /**
        Give prompt-based commands the foreground terminal without recording stdin.
        Defer completion so listeners cannot resume before Pi records the result.
        */
        async exec(_prefixedCommand, commandCwd, options) {
          try {
            if (!hasTerminal || (!requiresInput && !isSudo)) {
              return await local.exec(command, commandCwd, options);
            }

            return await ctx.ui.custom<{exitCode: number}>(async (tui, _theme, _keys, done) => {
              tui.stop();
              try {
                const child = spawn(userShell, ['-c', command], {
                  cwd: commandCwd,
                  env: {...process.env, ...options.env},
                  stdio: requiresFullTerminal ? 'inherit' : ['inherit', 'pipe', 'pipe'],
                  signal: options.signal,
                  timeout: options.timeout === undefined ? undefined : options.timeout * 1000,
                });
                // Show prompts while Pi is paused and retain command output after redraw.
                child.stdout?.on('data', options.onData);
                child.stderr?.on('data', options.onData);
                child.stdout?.pipe(process.stdout, {end: false});
                child.stderr?.pipe(process.stderr, {end: false});
                await once(child, 'close');
                const exitCode = child.signalCode === null ? child.exitCode ?? 1 : 128 + constants.signals[child.signalCode];
                done({exitCode});
              } finally {
                tui.start();
                tui.requestRender(true);
              }

              return {render: () => [], invalidate: () => undefined};
            });
          } finally {
            // Let Pi record the Bash result before listeners start a continuation turn.
            setImmediate(() => {
              pi.events.emit('sloppi:user-bash-end', event.command);
            });
          }
        },
      },
    };
    // Event-bus listeners run synchronously even if their extension loaded later.
    pi.events.emit('sloppi:user-bash-operations', execution);
    return {operations: execution.operations};
  });
}
