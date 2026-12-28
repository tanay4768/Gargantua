import { DEFAULT_BEAMING, type BlackHole, type Mode } from './blackhole';

/** Controls for choosing the look during development. Only loaded with ?tune; visitors never see it. */
export function addTuningPanel(hole: BlackHole): void {
  const panel = document.createElement('div');
  panel.style.cssText =
    'position:fixed;left:16px;bottom:16px;padding:14px 16px;background:#111d;border:1px solid #555;' +
    'border-radius:8px;font:14px system-ui;display:grid;gap:10px;width:300px;color:#eee';

  const buttons = document.createElement('div');
  buttons.style.cssText = 'display:flex;gap:6px';
  const choices: [Mode, string][] = [
    ['grid', 'Bent sky'],
    ['checker', 'Shape check'],
    ['stars', 'Stars'],
    ['disk', 'Full'],
  ];
  const select = (mode: Mode): void => {
    hole.mode = mode;
    for (const button of buttons.querySelectorAll('button')) {
      const on = button.dataset.mode === mode;
      button.setAttribute('aria-pressed', String(on));
      button.style.background = on ? '#eee' : '#333';
      button.style.color = on ? '#111' : '#eee';
    }
  };
  for (const [mode, label] of choices) {
    const button = document.createElement('button');
    button.textContent = label;
    button.dataset.mode = mode;
    button.style.cssText = 'flex:1;padding:6px;border:0;border-radius:5px;cursor:pointer';
    button.addEventListener('click', () => select(mode));
    buttons.append(button);
  }

  const label = document.createElement('label');
  label.style.cssText = 'display:grid;gap:4px';
  const text = document.createElement('span');
  const slider = document.createElement('input');
  Object.assign(slider, { type: 'range', min: '0', max: '1', step: '0.05', value: String(DEFAULT_BEAMING) });
  const update = (): void => {
    hole.beaming = Number(slider.value);
    text.textContent = `Brighter side: ${slider.value} (0 film, 1 physics)`;
  };
  slider.addEventListener('input', update);
  label.append(text, slider);

  panel.append(buttons, label);
  document.body.append(panel);
  select('disk');
  update();
}
