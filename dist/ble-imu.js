const serviceId = '9d23af01-f72c-43a7-a222-39708be4b810';
const imuId = '9d23af03-f72c-43a7-a222-39708be4b810';

export function decodeBleImu(value) {
  if (value.byteLength !== 20 || value.getUint8(0) !== 1 || value.getUint8(1) !== 1) return null;
  const vector = offset => [0,1,2].map(i => value.getInt16(offset + 2*i,true)/1000);
  return {n:value.getUint32(2,true),accel:vector(6),gyro:vector(12),
    temp:value.getInt16(18,true)/100,mag:null};
}

export class BleImuLink {
  constructor(onSample,onClose) {
    this.onValue = event => onSample(decodeBleImu(event.target.value));
    this.onDisconnect = () => { this.disconnect(); onClose(); };
  }

  async connect() {
    if (!globalThis.isSecureContext || !navigator.bluetooth) {
      throw new Error('BLE requires a supported browser on HTTPS or localhost.');
    }
    const device = await navigator.bluetooth.requestDevice({filters:[{services:[serviceId]}]});
    this.device = device;
    device.addEventListener('gattserverdisconnected',this.onDisconnect);
    try {
      const server = await device.gatt.connect();
      const service = await server.getPrimaryService(serviceId);
      this.imu = await service.getCharacteristic(imuId);
      this.imu.addEventListener('characteristicvaluechanged',this.onValue);
    } catch (error) {
      this.disconnect();
      if (error.name === 'NotFoundError') throw new Error('This Flight firmware has no BLE IMU service. Update Flight via USB.');
      throw error;
    }
  }

  async stream(enabled) {
    if (enabled) await this.imu.startNotifications();
    else await this.imu.stopNotifications();
  }

  disconnect() {
    this.imu?.removeEventListener('characteristicvaluechanged',this.onValue);
    this.device?.removeEventListener('gattserverdisconnected',this.onDisconnect);
    this.device?.gatt.disconnect();
    this.imu = null;
    this.device = null;
  }
}
