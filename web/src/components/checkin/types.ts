export type WarehouseOption = { code: string; name: string; city: string }

export type WaInfo = { status: 'terkirim' | 'gagal' | 'pratinjau'; text: string }

export type AcceptedBooking = {
  gatePass: string
  slot: 1 | 2
  slotWindow: string
  date: string
  warehouseCode: string
  warehouseName: string
  phoneMasked: string
}

export type Alternative = {
  warehouseCode: string
  warehouseName: string
  date: string
  slot: 1 | 2
  kind: 'utama' | 'cadangan'
}

export type DemoCode = { sjCode: string; warehouseCode: string; warehouseName: string; date: string }

export type FieldName =
  | 'driverName' | 'phone' | 'warehouseCode' | 'date' | 'plate' | 'sjCode' | 'photoTruck' | 'photoDoc'
