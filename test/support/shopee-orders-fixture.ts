// FICTIONAL Shopee "My Orders" workbook shaped like the real export (P0, 2026-12-10): the real 60 column headers, the first sheet named
// "orders", one row per product line, every value text, order-level money repeated on each product row of its order. Buyer columns carry an
// obvious fake marker so a test can prove they never leave the parser. Built in the test: no shop or buyer data is committed to this public repo.
import ExcelJS from 'exceljs';

export const ORDERS_HEADER = [
  'Order ID', 'Order Status', 'Hot Listing', 'Cancel reason', 'Return / Refund Status', 'Tracking Number*', 'Shipping Option', 'Shipment Method',
  'Estimated Ship Out Date', 'Ship Time', 'Order Creation Date', 'Order Paid Time', 'Parent SKU Reference No.', 'Product Name', 'SKU Reference No.',
  'Variation Name', 'Original Price', 'Deal Price', 'Quantity', 'Returned quantity', 'Product Subtotal', 'Total Discount(PHP)',
  'Price Discount(from Seller)(PHP)', 'Shopee Rebate(PHP)', 'SKU Total Weight', 'Number of Items in Order', 'Order Total Weight',
  'Seller Voucher(PHP)', 'Coin Cashback Voucher Amount Sponsored by Seller', 'Shopee Voucher(PHP)', 'Bundle Deals Indicator(Y/N)',
  'Shopee Bundle Discount(PHP)', 'Seller Bundle Discount(PHP)', 'Shopee Coins Offset(PHP)', 'Credit Card Discount Total(PHP)',
  "Products' Price Paid by Buyer (PHP)", 'Buyer Paid Shipping Fee', 'Shipping Rebate Estimate', 'Reverse Shipping Fee', 'Service Fee', 'Grand Total',
  'Estimated Shipping Fee', 'Username (Buyer)', 'Receiver Name', 'Phone Number', 'Delivery Address', 'Town', 'District', 'City', 'Province',
  'Country', 'Zip Code', 'Remark from buyer', 'Order Complete Time', 'Note', 'Invoice request type', 'Invoice type', 'Name', 'Business number', 'Address',
];

/** Put in every buyer column, so a test can search the parser's output, the run and any error for it. */
export const BUYER_MARKER = 'FAKE-BUYER-PII';
const BUYER_COLUMNS = ['Tracking Number*', 'Username (Buyer)', 'Receiver Name', 'Phone Number', 'Delivery Address', 'Town', 'District', 'City', 'Province', 'Zip Code', 'Remark from buyer', 'Name', 'Business number', 'Address'];

export interface FixtureOrder {
  id: string;
  status?: string;
  refund?: string;
  /** 'YYYY-MM-DD HH:mm', PH time, as the export writes it. */
  created: string;
  /** Each product row: its Product Subtotal and Quantity. */
  lines: {subtotal: number; qty?: number; refund?: string}[];
  sellerVoucher?: number;
  coinCashback?: number;
  sellerBundle?: number;
  /** A string ('' or '-') writes that text: a fee Shopee has not filled yet. */
  serviceFee?: number | string;
  estShipping?: number;
  shippingRebate?: number;
  buyerShipping?: number;
  shopeeVoucher?: number;
}

const txt = (n: number | string): string => (typeof n === 'string' ? n : String(n));

export async function ordersFile(orders: FixtureOrder[], opts: {header?: string[]; sheetName?: string} = {}): Promise<Buffer> {
  const header = opts.header ?? ORDERS_HEADER;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(opts.sheetName ?? 'orders');
  ws.addRow(header);
  for (const o of orders) {
    for (const [i, l] of o.lines.entries()) {
      const v: Record<string, string> = {
        'Order ID': o.id, 'Order Status': o.status ?? 'Completed', 'Return / Refund Status': l.refund ?? o.refund ?? '', 'Order Creation Date': o.created,
        'Product Name': `Fake treat ${i + 1}`, 'Deal Price': txt(l.subtotal), Quantity: txt(l.qty ?? 1), 'Product Subtotal': txt(l.subtotal),
        'Seller Voucher(PHP)': txt(o.sellerVoucher ?? 0), 'Coin Cashback Voucher Amount Sponsored by Seller': txt(o.coinCashback ?? 0), 'Seller Bundle Discount(PHP)': txt(o.sellerBundle ?? 0),
        'Service Fee': txt(o.serviceFee ?? 0), 'Estimated Shipping Fee': txt(o.estShipping ?? 0), 'Shipping Rebate Estimate': txt(o.shippingRebate ?? 0),
        'Buyer Paid Shipping Fee': txt(o.buyerShipping ?? 0), 'Shopee Voucher(PHP)': txt(o.shopeeVoucher ?? 0), 'Country': 'Philippines',
      };
      for (const h of BUYER_COLUMNS) v[h] = `${BUYER_MARKER} ${h}`;
      ws.addRow(header.map((h) => v[h] ?? ''));
    }
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
