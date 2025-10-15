// Tipos para dispositivos seriais
export interface SerialDevice {
  path: string;
  manufacturer?: string;
  serialNumber?: string;
  pnpId?: string;
  locationId?: string;
  vendorId?: string;
  productId?: string;
}

// Interface para informações do dispositivo
export interface DeviceInfo {
  path: string;
  manufacturer: string;
  serialNumber: string;
  status: 'disconnected' | 'connecting' | 'connected' | 'error';
}

// Funções helper para formatação de dados
export function formatDeviceName(device: SerialDevice): string {
  if (device.manufacturer) {
    return `${device.manufacturer} (${device.path})`;
  }
  return device.path;
}

export function formatDeviceDetails(device: SerialDevice): string {
  const details = [];
  if (device.manufacturer) details.push(`Fabricante: ${device.manufacturer}`);
  if (device.serialNumber) details.push(`Série: ${device.serialNumber}`);
  if (device.vendorId) details.push(`Vendor ID: ${device.vendorId}`);
  if (device.productId) details.push(`Product ID: ${device.productId}`);

  return details.join(' • ');
}

// Função para verificar se uma porta é CDC ou USB-UART
function isCDCOrUSBUART(port: SerialDevice): boolean {
  // Verificar se é uma porta CDC (Communication Device Class)
  const isCDC =
    port.manufacturer &&
    (port.manufacturer.toLowerCase().includes('arduino') ||
      port.manufacturer.toLowerCase().includes('cdc') ||
      port.manufacturer.toLowerCase().includes('communication device class'));

  // Verificar se é uma porta USB-UART
  const isUSBUART =
    port.manufacturer &&
    (port.manufacturer.toLowerCase().includes('ftdi') ||
      port.manufacturer.toLowerCase().includes('silicon labs') ||
      port.manufacturer.toLowerCase().includes('prolific') ||
      port.manufacturer.toLowerCase().includes('ch340') ||
      port.manufacturer.toLowerCase().includes('cp210') ||
      port.manufacturer.toLowerCase().includes('usb-uart') ||
      port.manufacturer.toLowerCase().includes('usb uart'));

  // Verificar por Vendor IDs conhecidos de CDC/USB-UART
  const knownVendorIds = [
    '2341', // Arduino LLC
    '0403', // FTDI
    '10c4', // Silicon Labs
    '067b', // Prolific
    '1a86', // QinHeng Electronics (CH340)
    '10c4', // Silicon Labs (CP210x)
    '239a', // Adafruit
    '2e8a', // Raspberry Pi
  ];

  const isKnownVendor =
    port.vendorId && knownVendorIds.includes(port.vendorId.toLowerCase());

  // Verificar por Product IDs conhecidos
  const knownProductIds = [
    '0043', // Arduino Uno
    '0042', // Arduino Mega
    '6001', // FTDI FT232
    'ea60', // Silicon Labs CP2102
    '7523', // Prolific PL2303
    '7523', // CH340
    '0001', // CP2102
  ];

  const isKnownProduct =
    port.productId && knownProductIds.includes(port.productId.toLowerCase());

  // Verificar por padrões no path (Linux)
  const isLinuxCDC =
    port.path &&
    (port.path.includes('ttyACM') || // CDC ACM
      port.path.includes('ttyUSB')); // USB Serial

  // Verificar por padrões no path (Windows)
  const isWindowsCDC =
    port.path && port.path.includes('COM') && port.manufacturer !== undefined;

  // Verificar por padrões no path (macOS)
  const isMacOSCDC =
    port.path &&
    (port.path.includes('usbserial') || port.path.includes('usbmodem'));

  return (
    isCDC === true ||
    isUSBUART === true ||
    isKnownVendor === true ||
    isKnownProduct === true ||
    isLinuxCDC === true ||
    isWindowsCDC === true ||
    isMacOSCDC === true
  );
}

// Função para listar portas seriais filtradas (CDC e USB-UART apenas)
export async function listSerialPorts(): Promise<SerialDevice[]> {
  try {
    // Dynamic import para evitar problemas de build
    const { SerialPort } = await import('serialport');
    const { MOCK_PORTS } = await import('./mock-arduino');

    const ports = await SerialPort.list();
    console.log('Total de portas encontradas:', ports.length);

    // Filtrar apenas portas CDC e USB-UART
    const filteredPorts = ports.filter(isCDCOrUSBUART);
    console.log('Portas CDC/USB-UART filtradas:', filteredPorts.length);

    // Adicionar portas mock para desenvolvimento
    const mockPorts = MOCK_PORTS.map(mock => ({
      path: mock.path,
      manufacturer: mock.manufacturer,
      serialNumber: mock.serialNumber,
      pnpId: undefined,
      locationId: undefined,
      vendorId: mock.vendorId,
      productId: mock.productId,
    }));

    const allPorts = [
      ...filteredPorts.map(port => ({
        path: port.path,
        manufacturer: port.manufacturer,
        serialNumber: port.serialNumber,
        pnpId: port.pnpId,
        locationId: port.locationId,
        vendorId: port.vendorId,
        productId: port.productId,
      })),
      ...mockPorts,
    ];

    console.log('Portas totais (incluindo mock):', allPorts.length);
    return allPorts;
  } catch (error) {
    console.error('Erro ao listar portas seriais:', error);
    throw new Error('Falha ao listar dispositivos seriais');
  }
}

// Função para verificar se uma porta está disponível
export function isPortAvailable(port: SerialDevice): boolean {
  return Boolean(port.path && port.path.length > 0);
}

// Função para obter o tipo de dispositivo
export function getDeviceType(
  device: SerialDevice
): 'CDC' | 'USB-UART' | 'Unknown' {
  if (device.manufacturer) {
    const manufacturer = device.manufacturer.toLowerCase();

    // Verificar CDC
    if (
      manufacturer.includes('arduino') ||
      manufacturer.includes('cdc') ||
      manufacturer.includes('communication device class')
    ) {
      return 'CDC';
    }

    // Verificar USB-UART
    if (
      manufacturer.includes('ftdi') ||
      manufacturer.includes('silicon labs') ||
      manufacturer.includes('prolific') ||
      manufacturer.includes('ch340') ||
      manufacturer.includes('cp210') ||
      manufacturer.includes('usb-uart') ||
      manufacturer.includes('usb uart')
    ) {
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

// Função para obter status de conexão (placeholder para futuras implementações)
export function getConnectionStatus():
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error' {
  // Por enquanto, todos os dispositivos estão desconectados
  // Esta função será expandida quando implementarmos a funcionalidade de conexão
  return 'disconnected';
}
