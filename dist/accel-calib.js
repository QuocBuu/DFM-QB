import {gyroBias, inverse, rotate} from './telemetry.js';

export const accelFaces = [
  ['Top up',[0,0,1]], ['Bottom up',[0,0,-1]], ['Nose up',[1,0,0]],
  ['Nose down',[-1,0,0]], ['Left side up',[0,1,0]], ['Right side up',[0,-1,0]]
];

export function fitAccel(faces) {
  const ranges = [0,1,2].map(axis => faces.filter(face=>face.axis===axis).map(face=>face.value).sort((a,b)=>a-b));
  if (ranges.some(range=>range.length!==2||range[0]>=-.8||range[1]<=.8)) throw new Error('Capture all six opposite faces.');
  return {
    bias:ranges.map(([lo,hi])=>Math.round(500*(hi+lo))),
    scale:ranges.map(([lo,hi])=>Math.round(2000000/(hi-lo)))
  };
}

export class AccelCalibration {
  constructor(start,save) {
    this.root=document.getElementById('accelWizard');
    this.status=this.root.querySelector('output');
    this.capture=this.root.querySelector('[data-capture]');
    this.save=this.root.querySelector('[data-save]');
    this.faces=new Map();
    this.buttons=accelFaces.map(([name],index)=>{
      const button=document.createElement('button');
      button.type='button';button.className='btn btn-secondary';button.textContent=name;
      button.onclick=()=>{this.face=index;this.pending=null;start();this.render();};
      this.root.querySelector('.actions').append(button);
      return button;
    });
    this.face=0;
    this.capture.onclick=()=>{
      if (!this.pending)return;
      this.faces.set(this.face,this.pending);
      this.face=this.buttons.findIndex((_,i)=>!this.faces.has(i));
      if (this.face<0)this.face=0;
      this.pending=null;this.render();
    };
    this.save.onclick=()=>{
      try {save(fitAccel([...this.faces.values()]));}
      catch(error){document.getElementById('accelSaveStatus').textContent=error.message;}
    };
    this.root.querySelector('[data-reset]').onclick=()=>this.reset();
    this.render();
  }

  reset() {
    this.faces.clear();this.face=0;this.pending=null;this.render();
  }

  update(samples,mount,canSave) {
    const recent=samples.slice(-30),target=accelFaces[this.face][1];
    this.canSave=canSave;
    this.pending=null;
    if (recent.length===30 && recent.every((sample,i)=>{
      const a=rotate(mount,sample.accel);
      return (i===0||sample.n===((recent[i-1].n+1)>>>0)) &&
        a.reduce((sum,x,axis)=>sum+x*target[axis],0)>Math.hypot(...a)*.98;
    })) {
      try {
        gyroBias(recent);
        const raw=rotate(inverse(mount),target);
        const axis=raw.findIndex(x=>Math.abs(x)>.9);
        this.pending={axis,value:recent.reduce((sum,s)=>sum+s.accel[axis],0)/recent.length};
      } catch {}
    }
    this.render();
  }

  render() {
    this.root.dataset.ready=String(!!this.pending);
    this.capture.disabled=!this.pending;
    this.save.disabled=this.faces.size!==6||!this.canSave;
    const name=accelFaces[this.face][0];
    this.root.querySelector('[data-frame]').setAttribute('transform',
      `rotate(${[0,180,-90,90,90,-90][this.face]} 80 53)`);
    this.root.querySelector('figcaption').textContent=this.face<4?`Side view · ${name}`:`Rear view · ${name}`;
    this.buttons.forEach((button,i)=>{
      button.setAttribute('aria-pressed',String(this.face===i));
      button.textContent=accelFaces[i][0]+(this.faces.has(i)?' ✓':'');
    });
    const message=`${this.faces.size}/6 · ${name} · ${this.pending?'Still. Capture this face.':'Hold the selected face up and still.'}`;
    if (this.status.textContent!==message) this.status.textContent=message;
  }
}
