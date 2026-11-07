import { h } from '@tahta/web-kit/dom.js';
import { field, textInput } from '@tahta/web-kit/forms.js';
import { formSheet } from '@tahta/web-kit/sheets.js';
import { showError } from '@tahta/web-kit/toast.js';
import { A } from '@tahta/web-kit/tr-admin.js';

const CODE_LENGTH = 8;

export function openRemovalSheet({ board, onRemove, onSessionEnd }) {
  const input = textInput({ inputmode: 'numeric', maxlength: CODE_LENGTH, name: 'removalCode', autocomplete: 'off' });
  input.classList.add('input-code');
  const inputField = field(A.removeCode, input);
  input.addEventListener('input', () => {
    input.value = input.value.replace(/\D/g, '').slice(0, CODE_LENGTH);
    inputField.setError('');
    if (input.value.length === CODE_LENGTH && input.form) input.form.requestSubmit();
  });
  return formSheet({
    title: A.removeTitle,
    subtitle: board.className,
    body: h('div', { class: 'stack' }, h('p', { class: 'muted' }, A.removeText), inputField),
    submitLabel: A.removeBoard,
    danger: true,
    onSubmit: async () => {
      if (input.value.length !== CODE_LENGTH) return inputField.setError(A.removeWrong) || false;
      try {
        await onRemove(input.value);
        return true;
      } catch (error) {
        if (error.status === 401) onSessionEnd();
        else if (error.status === 403) inputField.setError(A.removeWrong);
        else if (error.status === 409) showError(new Error(A.removeOffline));
        else showError(error);
        return false;
      }
    },
  });
}
