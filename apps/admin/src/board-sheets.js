import { h } from '@tahta/web-kit/dom.js';
import { field, textInput } from '@tahta/web-kit/forms.js';
import { icon } from '@tahta/web-kit/icons.js';
import { formSheet } from '@tahta/web-kit/sheets.js';
import { showError } from '@tahta/web-kit/toast.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { T } from '@tahta/web-kit/tr.js';
import { scanPairingCode, scanSupported } from './scanner.js';

const CODE_LENGTH = 6;

function codeInput() {
  const input = textInput({ inputmode: 'numeric', maxlength: CODE_LENGTH, name: 'code' });
  input.classList.add('input-code');
  input.addEventListener('input', () => {
    input.value = input.value.replace(/\D/g, '').slice(0, CODE_LENGTH);
  });
  return input;
}

function scanButton(onDetected) {
  const supported = scanSupported();
  return h(
    'button',
    {
      type: 'button',
      class: 'btn btn-tonal btn-block',
      disabled: !supported,
      onClick: supported
        ? async () => {
            const scanned = await scanPairingCode();
            if (scanned) onDetected(scanned);
          }
        : null,
    },
    icon('qr'),
    supported ? A.scanQr : A.scanSoon,
  );
}

export function openPairSheet({ onPair, onSessionEnd }) {
  const code = codeInput();
  const className = textInput({ maxlength: 60, autocapitalize: 'sentences', name: 'className' });
  const codeField = field(A.pairingCode, code);
  const nameField = field(A.className, className, { hint: A.classNameHint });

  function explain(error) {
    if (error.status === 401) return onSessionEnd();
    if (error.code === 'pairing_invalid') return codeField.setError(error.message);
    if (error.code === 'conflict') return nameField.setError(error.message);
    showError(error);
  }

  return formSheet({
    title: A.addBoard,
    subtitle: A.pairingHelp,
    body: h(
      'div',
      { class: 'stack' },
      scanButton((scanned) => {
        code.value = scanned;
        codeField.setError('');
        className.focus();
      }),
      codeField,
      nameField,
    ),
    submitLabel: A.addBoard,
    focus: false,
    onSubmit: async () => {
      codeField.setError(code.value.length === CODE_LENGTH ? '' : A.codeIncomplete);
      nameField.setError(className.value.trim() ? '' : T.required);
      if (code.value.length !== CODE_LENGTH || !className.value.trim()) return false;
      try {
        return await onPair(code.value, className.value.trim());
      } catch (error) {
        explain(error);
        return false;
      }
    },
  });
}

export function openRenameSheet({ board, onRename }) {
  const input = textInput({ value: board.className, maxlength: 60, autocapitalize: 'sentences', name: 'className' });
  const nameField = field(A.className, input);
  return formSheet({
    title: A.renameTitle,
    subtitle: board.className,
    body: nameField,
    onSubmit: async () => {
      nameField.setError(input.value.trim() ? '' : T.required);
      return input.value.trim() ? onRename(input.value.trim()) : false;
    },
  });
}
