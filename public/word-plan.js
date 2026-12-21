import { node, button, show, modal } from './ui.js';
import { maxGoal } from './days.js';

function editPlan(goals, onSave) {
  const form = node('form', 'wpForm');
  form.noValidate = true;
  const fields = {};
  for (const [key, id, label] of [
    ['review', 'planReview', '每天复习'],
    ['learn', 'planLearn', '每天学新词'],
  ]) {
    const row = node('label', 'wpField', label);
    const input = node('input');
    input.id = id;
    input.type = 'number';
    input.inputMode = 'numeric';
    input.min = '1';
    input.max = String(maxGoal);
    input.step = '1';
    input.required = true;
    input.value = String(goals[key]);
    input.setAttribute('aria-describedby', 'wpHelp');
    fields[key] = input;
    row.append(input, node('span', '', '词'));
    form.append(row);
  }
  const help = node('small');
  help.id = 'wpHelp';
  help.setAttribute('role', 'status');
  const save = node('button', 'primary', '保存计划');
  save.type = 'submit';
  save.id = 'saveWordPlan';
  function validate() {
    let invalid = false;
    for (const input of Object.values(fields)) {
      const ok = /^\d+$/.test(input.value) && input.validity.valid;
      input.setAttribute('aria-invalid', String(!ok));
      if (!ok) invalid = true;
    }
    save.disabled = invalid;
    help.classList.toggle('wpInvalid', invalid);
    help.textContent = invalid
      ? '两项目标都请输入 1 到 ' + maxGoal.toLocaleString('en-US') + ' 之间的整数。'
      : '调整后今天生效，保留已完成的进度。';
    return !invalid;
  }
  form.addEventListener('input', validate);
  form.onsubmit = (event) => {
    event.preventDefault();
    if (!validate()) return;
    modal.close();
    onSave({ review: fields.review.valueAsNumber, learn: fields.learn.valueAsNumber });
  };
  form.append(
    help,
    node('p', '', '复习和新词进度跨词书累计。到期词不足时，按实际到期数量复习。新词只从当前词书选取。'),
    save,
  );
  validate();
  show('每日单词计划', form);
  modal.scrollTop = 0;
  fields.review.focus();
  fields.review.select();
}

export function drawWordPlan(root, { info, goals, focus, onFocus, onSave }) {
  const { reviewed, learned, due, fresh } = info;
  const header = node('div', 'wpHead');
  const edit = button('调整计划', () => editPlan(goals, onSave), 'link', 'sliders');
  edit.id = 'editWordPlan';
  edit.setAttribute('aria-haspopup', 'dialog');
  const mode = { auto: '自动安排', review: '只复习', learn: '只学新词' }[focus];
  header.append(node('strong', '', '今日计划'), node('small', '', mode), edit);

  function meter(key, name, count, note) {
    const active = focus === key;
    const target = goals[key];
    const tab = button('', () => onFocus(active ? 'auto' : key), 'wpGoal');
    tab.dataset.planFocus = key;
    tab.setAttribute('aria-pressed', String(active));
    tab.title = active ? '恢复自动安排' : key === 'review' ? '只复习到期词' : '只学新词';
    const label = node('span', 'between');
    label.append(node('b', '', name), node('span', '', count + ' / ' + target));
    const bar = node('progress');
    bar.max = target;
    bar.value = Math.min(count, target);
    bar.setAttribute('aria-label', '今日' + name + '进度');
    tab.append(label, bar, node('small', '', note));
    return tab;
  }

  const reviewNote = due ? '还有 ' + due + ' 词到期' : reviewed ? '到期词已复习完' : '今天没有到期词';
  const learnNote = !fresh
    ? '本书新词已学完'
    : learned >= goals.learn
      ? '今日新词已达标'
      : '本书未学 ' + fresh + ' 词';
  root.replaceChildren(
    header,
    meter('review', '复习', reviewed, reviewNote),
    meter('learn', '新词', learned, learnNote),
  );
}
