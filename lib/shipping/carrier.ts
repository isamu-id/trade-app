// 配送業者（ヤマト運輸）との連携の入り口
//
// いまは「仮（mock）」の動きです。ヤマトの配送連携APIを契約したら、
// このファイルの issueShipment だけを本物のAPI呼び出しに差し替えます。
// 呼び出し側（Webhook）は、このファイルの形を前提にしているので、他は変えなくて済みます。

export type ShipmentRequest = {
  shipmentId: string;
  revision?: number; // サイズを変えてQRを出し直すたびに増える
  sizeKey: string;
  sender: { fullName: string; postalCode: string; address: string; phone: string };
  recipient: { fullName: string; postalCode: string; address: string; phone: string };
};

export type ShipmentResult = {
  // 発送のときに、コンビニや営業所の端末にかざすQRコードの中身
  qrPayload: string;
  isMock: boolean;
};

export async function issueShipment(req: ShipmentRequest): Promise<ShipmentResult> {
  // ↓ 仮の動き。本物のAPIでは、送り状を登録して、返ってきたQRコードの情報を返す。
  return {
    qrPayload: `KAECCO-MOCK-${req.shipmentId}-${req.revision ?? 0}`,
    isMock: true,
  };
}
