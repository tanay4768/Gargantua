import type { BlackHole, Mode } from './blackhole';
import type { Picture } from './post';

/**
 * Controls for choosing the look during development. Only loaded with ?tune; visitors never see it.
 * Returns a function that shows the speed; call it once per frame.
 */
export function addTuningPanel(
  hole: BlackHole,
  picture: Picture,
): (ms: number, scale: number) => void {
  // Folded, only the speed shows. It starts folded on touch screens, where space is short.
  const panel = document.createElement('details');
  panel.open = !matchMedia('(pointer: coarse)').matches;
  panel.style.cssText =
    'position:fixed;left:10px;bottom:10px;padding:8px 12px;background:#111d;border:1px solid #555;' +
    'border-radius:8px;font:12px system-ui;width:max-content;color:#eee';
  const speed = document.createElement('summary');
  speed.style.cssText = 'cursor:pointer;padding:4px 0';
  speed.textContent = 'Measuring…';
  const body = document.createElement('div');
  body.style.cssText = 'display:grid;gap:6px;width:210px;padding-top:6px';
  panel.append(speed, body);

  const buttons = document.createElement('div');
  buttons.style.cssText = 'display:flex;gap:4px';
  const choices: [Mode, string][] = [
    ['grid', 'Grid'],
    ['checker', 'Shape'],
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
    button.style.cssText = 'flex:1;padding:6px 2px;border:0;border-radius:5px;font:inherit;cursor:pointer';
    button.addEventListener('click', () => select(mode));
    buttons.append(button);
  }

  body.append(buttons);
  const addSlider = (
    name: string,
    [min, max, step]: [number, number, number],
    start: number,
    apply: (value: number) => void,
  ): void => {
    const label = document.createElement('label');
    label.style.cssText = 'display:grid';
    const text = document.createElement('span');
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.style.cssText = 'width:100%;margin:2px 0';
    slider.name = name;
    Object.assign(slider, { min, max, step });
    slider.value = String(start);
    const update = (): void => {
      apply(Number(slider.value));
      text.textContent = `${name}: ${slider.value}`;
    };
    slider.addEventListener('input', update);
    label.append(text, slider);
    body.append(label);
    update();
  };
  addSlider('Brighter side', [0, 1, 0.05], hole.beaming, (v) => (hole.beaming = v));
  addSlider('Temperature', [2500, 9000, 100], hole.temperature, (v) => (hole.temperature = v));
  addSlider('Smoke', [0, 1, 0.05], hole.smoke, (v) => (hole.smoke = v));
  addSlider('Glow', [0, 0.5, 0.01], picture.glow, (v) => (picture.glow = v));
  addSlider('Exposure', [0.2, 3, 0.05], picture.exposure, (v) => (picture.exposure = v));

  const fine = document.createElement('label');
  const fineBox = document.createElement('input');
  fineBox.type = 'checkbox';
  fineBox.checked = hole.fine;
  fineBox.addEventListener('change', () => (hole.fine = fineBox.checked));
  fine.append(fineBox, ' Fine detail');
  body.append(fine);

  const test = document.createElement('a');
  test.href = '?bench&scale=0.35';
  test.textContent = 'Run speed test (under a minute)';
  test.style.cssText = 'color:#9cf;padding:6px 0';
  body.append(test);
  document.body.append(panel);
  select('disk');

  let frames = 0;
  let elapsed = 0;
  return (ms, scale) => {
    frames++;
    elapsed += ms;
    if (elapsed < 500) return;
    speed.textContent = `${Math.round((frames * 1000) / elapsed)} fps at ${Math.round(scale * 100)}%`;
    frames = 0;
    elapsed = 0;
  };
}
