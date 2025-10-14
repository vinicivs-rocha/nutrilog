// Tipos para dispositivos seriais na UI
export interface SerialDevice {
  path: string;
  manufacturer?: string;
  serialNumber?: string;
  pnpId?: string;
  locationId?: string;
  vendorId?: string;
  productId?: string;
}

export interface DeviceWithStatus extends SerialDevice {
  status: 'disconnected' | 'connecting' | 'connected' | 'error';
}

// Função para determinar o tipo de dispositivo baseado em suas propriedades
export function getDeviceType(device: SerialDevice): 'CDC' | 'USB-UART' | 'Unknown' {
  if (device.manufacturer) {
    const manufacturer = device.manufacturer.toLowerCase();
    
    // Verificar CDC
    if (manufacturer.includes('arduino') || 
        manufacturer.includes('cdc') || 
        manufacturer.includes('communication device class')) {
      return 'CDC';
    }
    
    // Verificar USB-UART
    if (manufacturer.includes('ftdi') ||
        manufacturer.includes('silicon labs') ||
        manufacturer.includes('prolific') ||
        manufacturer.includes('ch340') ||
        manufacturer.includes('cp210') ||
        manufacturer.includes('usb-uart') ||
        manufacturer.includes('usb uart')) {
      return 'USB-UART';
    }
  }
  
  // Verificar por Vendor IDs
  if (device.vendorId) {
    const cdcVendors = ['2341', '239a', '2e8a']; // Arduino, Adafruit, Raspberry Pi
    const uartVendors = ['0403', '10c4', '067b', '1a86']; // FTDI, Silicon Labs, Prolific, CH340
    
    if (cdcVendors.includes(device.vendorId.toLowerCase())) {
      return 'CDC';
    }
    if (uartVendors.includes(device.vendorId.toLowerCase())) {
      return 'USB-UART';
    }
  }
  
  // Verificar por padrões no path
  if (device.path) {
    if (device.path.includes('ttyACM')) {
      return 'CDC';
    }
    if (device.path.includes('ttyUSB')) {
      return 'USB-UART';
    }
  }
  
  return 'Unknown';
}
