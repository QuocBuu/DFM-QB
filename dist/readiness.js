import { splitLayout } from './motor-settings.js';

export function validMotorLayout(layout) {
  if (layout?.length !== 4 || !layout.every(value=>Number.isInteger(value)&&value>=1&&value<=8)) return false;
  const directions = new Map(layout.map(value=>{
    const entry=splitLayout(value);
    return [entry.position,entry.direction];
  }));
  return directions.size===4 && directions.get(1)===directions.get(4) &&
    directions.get(2)===directions.get(3) && directions.get(1)!==directions.get(2);
}

export function renderReadiness(checks,wireless) {
  const count = checks.filter(Boolean).length;
  const next = checks.indexOf(false);
  const steps = ['Connect to Flight.', 'Start the live IMU stream.',
    wireless?'Connect via USB to verify the active gyro profile.':'Calibrate and verify the active gyro profile.',
    wireless?'Connect via USB to verify the stored motor layout.':'Save all four motor positions and their observed directions.'];
  const message = count===checks.length ? 'Setup verified. This firmware keeps arming disabled.'
    : steps[next];
  const status = document.getElementById('readinessText');
  const summary = `${count}/${checks.length} setup checks · ${message}`;
  if (status.textContent!==summary) status.textContent=summary;
  document.querySelectorAll('#flightReadiness li').forEach((step,i)=>{
    const state=checks[i]?'Verified':'Pending';
    if (step.dataset.state!==state) {
      step.dataset.state=state;
      step.querySelector('small').textContent=state;
    }
  });
}
