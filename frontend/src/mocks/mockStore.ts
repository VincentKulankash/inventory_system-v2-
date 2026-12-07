import type { Product, ProductVariant } from '../types/product';
import type { SaleRecord } from '../types/sale';
import type { Paybill, PaymentMethod } from '../types/settings';
import { buildVariantLabel } from '../utils/format';

function daysAgoIso(daysAgo: number, hour = 10, minute = 30): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export interface MockDatabase {
  products: Product[];
  paymentMethods: PaymentMethod[];
  paybills: Paybill[];
  sales: SaleRecord[];
  nextProductId: number;
  nextVariantId: number;
  nextSaleId: number;
  nextPaymentMethodId: number;
  nextPaybillId: number;
}

function makeVariant(
  variant_id: number,
  product_id: number,
  product_name: string,
  size: string | null,
  color: string | null,
  material: string | null,
  buying_price: number,
  selling_price: number,
  quantity_in_stock: number,
  low_stock_threshold = 5,
  is_active = true,
): ProductVariant {
  return {
    variant_id,
    product_id,
    product_name,
    size,
    color,
    material,
    buying_price,
    selling_price,
    quantity_in_stock,
    low_stock_threshold,
    is_active,
    label: buildVariantLabel(size, color, material),
    created_at: daysAgoIso(30, 9, 0),
  };
}

function createInitialMockDatabase(): MockDatabase {
  const products: Product[] = [
    {
      product_id: 1,
      product_name: 'Classic Denim Jeans',
      description: 'High-waist slim straight denim trousers for everyday retail.',
      category: 'Trousers',
      buying_price: 0,
      selling_price: 0,
      quantity_in_stock: 0,
      low_stock_threshold: 5,
      image_path: null,
      is_active: true,
      created_at: daysAgoIso(45, 9, 0),
      updated_at: daysAgoIso(2, 14, 20),
      variants: [
        makeVariant(101, 1, 'Classic Denim Jeans', '28', 'Indigo Blue', 'Denim', 950, 1800, 14, 5, true),
        makeVariant(102, 1, 'Classic Denim Jeans', '30', 'Indigo Blue', 'Denim', 950, 1800, 4, 5, true),
        makeVariant(103, 1, 'Classic Denim Jeans', '32', 'Jet Black', 'Stretch Denim', 1000, 1950, 11, 5, true),
      ],
    },
    {
      product_id: 2,
      product_name: 'Cotton Crewneck Tee',
      description: 'Breathable 180gsm combed cotton t-shirt.',
      category: 'Tops',
      buying_price: 0,
      selling_price: 0,
      quantity_in_stock: 0,
      low_stock_threshold: 6,
      image_path: null,
      is_active: true,
      created_at: daysAgoIso(40, 10, 0),
      updated_at: daysAgoIso(1, 16, 10),
      variants: [
        makeVariant(104, 2, 'Cotton Crewneck Tee', 'M', 'White', 'Cotton', 350, 750, 22, 6, true),
        makeVariant(105, 2, 'Cotton Crewneck Tee', 'L', 'Forest Green', 'Cotton', 350, 750, 3, 6, true),
        makeVariant(106, 2, 'Cotton Crewneck Tee', 'XL', 'Charcoal', 'Cotton', 380, 800, 0, 5, false),
      ],
    },
    {
      product_id: 3,
      product_name: 'Leather Tote Handbag',
      description: 'Structured everyday tote bag with inner zip pocket.',
      category: 'Accessories',
      buying_price: 1650,
      selling_price: 2900,
      quantity_in_stock: 9,
      low_stock_threshold: 4,
      image_path: null,
      is_active: true,
      created_at: daysAgoIso(32, 11, 15),
      updated_at: daysAgoIso(3, 12, 0),
      variants: [],
    },
    {
      product_id: 4,
      product_name: 'Canvas Low-Top Sneakers',
      description: 'Vulcanized rubber sole everyday casual sneakers.',
      category: 'Footwear',
      buying_price: 0,
      selling_price: 0,
      quantity_in_stock: 0,
      low_stock_threshold: 4,
      image_path: null,
      is_active: true,
      created_at: daysAgoIso(25, 9, 30),
      updated_at: daysAgoIso(1, 11, 45),
      variants: [
        makeVariant(107, 4, 'Canvas Low-Top Sneakers', '40', 'White', 'Canvas', 1100, 2200, 8, 4, true),
        makeVariant(108, 4, 'Canvas Low-Top Sneakers', '42', 'Black', 'Canvas', 1100, 2200, 2, 4, true),
      ],
    },
    {
      product_id: 5,
      product_name: 'Knit Polo Shirt',
      description: 'Textured collared polo suitable for smart-casual wear.',
      category: 'Tops',
      buying_price: 600,
      selling_price: 1250,
      quantity_in_stock: 16,
      low_stock_threshold: 5,
      image_path: null,
      is_active: true,
      created_at: daysAgoIso(20, 14, 0),
      updated_at: daysAgoIso(4, 10, 0),
      variants: [],
    },
    {
      product_id: 6,
      product_name: 'Reversible Dress Belt',
      description: 'Black/brown reversible belt with brushed buckle.',
      category: 'Accessories',
      buying_price: 420,
      selling_price: 900,
      quantity_in_stock: 4,
      low_stock_threshold: 5,
      image_path: null,
      is_active: true,
      created_at: daysAgoIso(18, 8, 45),
      updated_at: daysAgoIso(1, 15, 30),
      variants: [],
    },
    {
      product_id: 7,
      product_name: 'Fleece Zip Hoodie (2025 Batch)',
      description: 'Older seasonal hoodie stock kept inactive for archive reference.',
      category: 'Outerwear',
      buying_price: 1200,
      selling_price: 2300,
      quantity_in_stock: 2,
      low_stock_threshold: 3,
      image_path: null,
      is_active: false,
      created_at: daysAgoIso(90, 9, 0),
      updated_at: daysAgoIso(15, 17, 0),
      variants: [],
    },
  ];

  const paymentMethods: PaymentMethod[] = [
    { payment_method_id: 1, method_name: 'Cash' },
    { payment_method_id: 2, method_name: 'Mpesa' },
  ];

  const paybills: Paybill[] = [
    { paybill_id: 1, paybill_name: 'Mbogo Main Shop Till', paybill_number: '542910', payment_method_id: 2 },
    { paybill_id: 2, paybill_name: 'Mbogo Boutique Paybill', paybill_number: '247247', payment_method_id: 2 },
  ];

  const sales: SaleRecord[] = [
    // Today's sales (for Daily Report + Dashboard)
    {
      sale_id: 1001,
      product_id: 1,
      variant_id: 101,
      product_name: 'Classic Denim Jeans',
      variant: '28 — Indigo Blue — Denim',
      quantity_sold: 2,
      selling_price_at_sale: 1800,
      buying_price_at_sale: 950,
      total_revenue: 3600,
      total_cost: 1900,
      profit: 1700,
      payment_method_id: 2,
      payment_method: 'Mpesa',
      paybill_id: 1,
      paybill: 'Mbogo Main Shop Till',
      sale_date: daysAgoIso(0, 9, 18),
    },
    {
      sale_id: 1002,
      product_id: 5,
      variant_id: null,
      product_name: 'Knit Polo Shirt',
      variant: null,
      quantity_sold: 1,
      selling_price_at_sale: 1250,
      buying_price_at_sale: 600,
      total_revenue: 1250,
      total_cost: 600,
      profit: 650,
      payment_method_id: 1,
      payment_method: 'Cash',
      paybill_id: null,
      paybill: null,
      sale_date: daysAgoIso(0, 11, 5),
    },
    {
      sale_id: 1003,
      product_id: 3,
      variant_id: null,
      product_name: 'Leather Tote Handbag',
      variant: null,
      quantity_sold: 1,
      selling_price_at_sale: 2900,
      buying_price_at_sale: 1650,
      total_revenue: 2900,
      total_cost: 1650,
      profit: 1250,
      payment_method_id: 2,
      payment_method: 'Mpesa',
      paybill_id: 2,
      paybill: 'Mbogo Boutique Paybill',
      sale_date: daysAgoIso(0, 14, 42),
    },
    // Recent historical sales (for Reports & Date Range filtering)
    {
      sale_id: 1004,
      product_id: 4,
      variant_id: 107,
      product_name: 'Canvas Low-Top Sneakers',
      variant: '40 — White — Canvas',
      quantity_sold: 2,
      selling_price_at_sale: 2200,
      buying_price_at_sale: 1100,
      total_revenue: 4400,
      total_cost: 2200,
      profit: 2200,
      payment_method_id: 2,
      payment_method: 'Mpesa',
      paybill_id: 1,
      paybill: 'Mbogo Main Shop Till',
      sale_date: daysAgoIso(1, 16, 10),
    },
    {
      sale_id: 1005,
      product_id: 2,
      variant_id: 104,
      product_name: 'Cotton Crewneck Tee',
      variant: 'M — White — Cotton',
      quantity_sold: 4,
      selling_price_at_sale: 750,
      buying_price_at_sale: 350,
      total_revenue: 3000,
      total_cost: 1400,
      profit: 1600,
      payment_method_id: 1,
      payment_method: 'Cash',
      paybill_id: null,
      paybill: null,
      sale_date: daysAgoIso(2, 13, 25),
    },
    {
      sale_id: 1006,
      product_id: 6,
      variant_id: null,
      product_name: 'Reversible Dress Belt',
      variant: null,
      quantity_sold: 3,
      selling_price_at_sale: 900,
      buying_price_at_sale: 420,
      total_revenue: 2700,
      total_cost: 1260,
      profit: 1440,
      payment_method_id: 1,
      payment_method: 'Cash',
      paybill_id: null,
      paybill: null,
      sale_date: daysAgoIso(4, 15, 40),
    },
    {
      sale_id: 1007,
      product_id: 1,
      variant_id: 103,
      product_name: 'Classic Denim Jeans',
      variant: '32 — Jet Black — Stretch Denim',
      quantity_sold: 2,
      selling_price_at_sale: 1950,
      buying_price_at_sale: 1000,
      total_revenue: 3900,
      total_cost: 2000,
      profit: 1900,
      payment_method_id: 2,
      payment_method: 'Mpesa',
      paybill_id: 1,
      paybill: 'Mbogo Main Shop Till',
      sale_date: daysAgoIso(6, 12, 12),
    },
  ];

  return {
    products,
    paymentMethods,
    paybills,
    sales,
    nextProductId: 8,
    nextVariantId: 109,
    nextSaleId: 1008,
    nextPaymentMethodId: 3,
    nextPaybillId: 3,
  };
}

/**
 * In-memory mock store for Stage 2/3 frontend prototype.
 * Resets on full page reload (does not pretend to be persisted in a database).
 */
export const mockDb: MockDatabase = createInitialMockDatabase();

export function cloneProduct(product: Product): Product {
  return {
    ...product,
    variants: product.variants.map((v) => ({ ...v })),
  };
}
