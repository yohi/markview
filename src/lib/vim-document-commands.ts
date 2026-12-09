import { Vim } from '@replit/codemirror-vim';

type Command = 'write' | 'quit' | 'writequit' | 'xit' | 'edit' | 'enew' | 'invalid';
type Handler = (command: Command, argument: string) => void;
let installed = false;
let handler: Handler | undefined;

// defineEx is global in codemirror-vim; bind the current application instance separately.
export function bindVimDocumentCommands(next: Handler): () => void {
  if (!installed) {
    const register = (name: string, prefix: string, command: Command) => {
      Vim.defineEx(name, prefix, (_cm, params) => {
        const raw = params?.argString || '';
        const argument = raw.trim();
        if (params?.line !== undefined || params?.lineEnd !== undefined) {
          handler?.('invalid', 'Range document commands are not supported.'); return;
        }
        if (command === 'quit' && raw === '!') { handler?.(command, '!'); return; }
        if (raw.startsWith('!') || argument.startsWith('!')) { handler?.('invalid', 'Forced document commands are not supported.'); return; }
        if (command === 'edit' && !argument) { handler?.('invalid', 'Specify a saved document title.'); return; }
        if (command !== 'write' && command !== 'edit' && argument) { handler?.('invalid', 'Unexpected document command argument.'); return; }
        handler?.(command, argument);
      });
    };
    register('write', 'w', 'write');
    register('quit', 'q', 'quit');
    register('wq', 'wq', 'writequit');
    register('xit', 'x', 'xit');
    register('edit', 'e', 'edit');
    register('enew', 'enew', 'enew');
    installed = true;
  }
  handler = next;
  return () => { if (handler === next) handler = undefined; };
}
