import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeBleImu } from '../dist/ble-imu.js';
import { calibrationPose, detectImuFlip, fromEuler } from '../dist/telemetry.js';
import { validMotorLayout } from '../dist/readiness.js';
import {fitAccel} from '../dist/accel-calib.js';

test('BLE IMU preserves sequence and signed fixed-point units', () => {
  const value = new DataView(new ArrayBuffer(20));
  value.setUint8(0,1);
  assert.equal(decodeBleImu(value),null);
  value.setUint8(1,1);
  value.setUint32(2,0xf0000012,true);
  [-70,25,980,-1239,-80,-58,3447].forEach((v,i)=>value.setInt16(6+i*2,v,true));
  assert.deepEqual(decodeBleImu(value),{
    n:0xf0000012,accel:[-.07,.025,.98],gyro:[-1.239,-.08,-.058],temp:34.47,mag:null
  });
  assert.equal(decodeBleImu(new DataView(new ArrayBuffer(19))),null);
});

test('pose requires level, upright, steady, contiguous samples in the selected mount', () => {
  const flat = Array.from({length:10},(_,n)=>({n,accel:[0,0,1],gyro:[-1,0,0]}));
  const identity = fromEuler(0,0,0);
  assert.equal(calibrationPose(flat,identity),'ready');
  assert.equal(calibrationPose(flat.slice(1),identity),'hold');
  assert.equal(calibrationPose(flat.map((s,i)=>({...s,n:i*2})),identity),'hold');
  assert.equal(calibrationPose(flat.map((s,i)=>({...s,gyro:[i%2,0,0]})),identity),'moving');
  assert.equal(calibrationPose(flat.map(s=>({...s,accel:[.2,0,.98]})),identity),'tilted');
  assert.equal(calibrationPose(flat,fromEuler(180,0,0)),'tilted');
  const inverted = flat.map(s=>({...s,accel:[0,0,-1]}));
  assert.equal(calibrationPose(inverted,fromEuler(180,0,90)),'ready');
});

test('readiness requires four unique corners with matching rotations on each diagonal', () => {
  assert.equal(validMotorLayout([1,6,7,4]),true);
  assert.equal(validMotorLayout([8,5,2,3]),true);
  assert.equal(validMotorLayout([0,6,7,4]),false);
  assert.equal(validMotorLayout([1,1,7,4]),false);
  assert.equal(validMotorLayout([1,2,7,8]),false);
  assert.equal(validMotorLayout(null),false);
});

test('capture detects both IMU faces and rejects tilted or mixed samples', () => {
  const samples = (z) => Array.from({length:30},()=>({accel:[.05,-.03,z]}));
  assert.equal(detectImuFlip(samples(-.99)),true);
  assert.equal(detectImuFlip(samples(.99)),false);
  assert.throws(()=>detectImuFlip([{accel:[.5,0,.86]}]),/level/);
  assert.throws(()=>detectImuFlip([...samples(.99),...samples(-.99)]),/level/);
});

test('six-face fit estimates bias and per-axis gain from opposite faces', () => {
  const faces = [-.93,1.07,-.98,.98,-1.05,.95].map((value,i)=>({axis:i>>1,value}));
  assert.deepEqual(fitAccel(faces),{bias:[70,0,-50],scale:[1000000,1020408,1000000]});
  assert.throws(()=>fitAccel(faces.slice(1)),/six opposite faces/);
});
