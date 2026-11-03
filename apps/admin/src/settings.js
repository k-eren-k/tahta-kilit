import { accountRows, appFooter } from '@tahta/web-kit/account-panel.js';
import { guarded, h } from '@tahta/web-kit/dom.js';
import { toast } from '@tahta/web-kit/toast.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { T } from '@tahta/web-kit/tr.js';
import { failureState, sectionLabel, skeletons } from '@tahta/web-kit/widgets.js';
import { createAttempt, createLoader } from './requests.js';
import { createSettingsForm, toRequest, validateValues } from './settings-form.js';

const PATH = '/v1/admin/settings';

export function renderSettings(screen, { client, context, onSessionEnd }) {
  const attempt = createAttempt(onSessionEnd);
  const cached = client.peek(PATH);
  const formHost = h('div', { class: 'stack' });
  const saveButton = h('button', { type: 'button', class: 'btn btn-primary btn-small', onClick: save }, T.save);
  const saveBar = h('div', { class: 'save-bar', hidden: true }, h('span', {}, A.unsavedChanges), saveButton);
  let form = null;
  let saved = null;

  function refreshBar() {
    saveBar.hidden = !form || JSON.stringify(form.read()) === JSON.stringify(saved);
    screen.classList.toggle('screen-fab', !saveBar.hidden);
  }

  function build(settings) {
    form = createSettingsForm(settings, refreshBar);
    saved = form.read();
    formHost.replaceChildren(form.node);
    refreshBar();
  }

  async function save() {
    const values = form.read();
    const problem = validateValues(values);
    if (problem) return toast(problem, 'error');
    const done = await guarded(saveButton, () => attempt(() => client.patch(PATH, toRequest(values))));
    if (!done) return;
    saved = values;
    refreshBar();
    toast(A.settingsSaved);
    client.get(PATH).catch(() => null);
  }

  const guard = createLoader({ onSessionEnd, onFailure: (error) => formHost.replaceChildren(failureState(error, load)) });
  const load = () =>
    guard(async () => {
      const { settings } = await client.get(PATH);
      if (!form || saveBar.hidden) build(settings);
    });

  const account = h('div', { class: 'stack' }, sectionLabel(A.accountTitle), accountRows({ client, onLogout: onSessionEnd }), appFooter());
  screen.append(formHost, account);
  document.body.append(saveBar);
  context.onLeave(() => saveBar.remove());
  if (cached) build(cached.settings);
  else formHost.replaceChildren(...skeletons(3));
  load();
  return null;
}
