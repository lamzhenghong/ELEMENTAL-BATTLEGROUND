type DeviceInfo = Pick<Navigator, 'userAgent' | 'maxTouchPoints'>;

// iPadOS can request the desktop site and report a Mac user agent.
export const isAppleTouchDevice = (device: DeviceInfo) =>
  /iPhone|iPad|iPod/i.test(device.userAgent)
  || (/Macintosh/i.test(device.userAgent) && device.maxTouchPoints > 1);

export const isTouchGameDevice = (device: DeviceInfo) =>
  /Android/i.test(device.userAgent) || isAppleTouchDevice(device);
