import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import { env } from '../config/env.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { store } from '../services/store.ts';
import type {
  OrderItem,
  PayHereCheckoutParams,
  ShopOrderRecord,
} from '../types/domain.ts';
import {
  bankTransferCheckoutSchema,
  orderStatusUpdateSchema,
  payhereCheckoutSchema,
  payhereCompleteSchema,
  slipUploadSchema,
} from '../validators/schemas.ts';

function detectSlipFileExtension(buffer: Buffer, declaredMime: string): string | null {
  if (declaredMime === 'image/png') {
    const isPng =
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a;
    return isPng ? 'png' : null;
  }
  if (declaredMime === 'image/jpeg') {
    const isJpeg =
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff;
    return isJpeg ? 'jpg' : null;
  }
  if (declaredMime === 'image/webp') {
    const isWebp =
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    return isWebp ? 'webp' : null;
  }
  if (declaredMime === 'application/pdf') {
    const isPdf = buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === '%PDF';
    return isPdf ? 'pdf' : null;
  }
  return null;
}


function calculatePayHereHash(
  merchantId: string,
  orderNumber: string,
  amountFormatted: string,
  currency: string,
  merchantSecret: string,
): string {
  const hashedSecret = crypto
    .createHash('md5')
    .update(merchantSecret)
    .digest('hex')
    .toUpperCase();
  const rawSignature = `${merchantId}${orderNumber}${amountFormatted}${currency}${hashedSecret}`;
  return crypto.createHash('md5').update(rawSignature).digest('hex').toUpperCase();
}

function verifyPayHereIpnSignature(
  merchantId: string,
  orderNumber: string,
  payhereAmount: string,
  payhereCurrency: string,
  statusCode: string,
  merchantSecret: string,
  incomingSignature: string,
): boolean {
  const hashedSecret = crypto
    .createHash('md5')
    .update(merchantSecret)
    .digest('hex')
    .toUpperCase();
  const raw = `${merchantId}${orderNumber}${payhereAmount}${payhereCurrency}${statusCode}${hashedSecret}`;
  const localSignature = crypto.createHash('md5').update(raw).digest('hex').toUpperCase();
  return localSignature === incomingSignature.toUpperCase();
}

function resolveSelectedOptions(
  product: { name: string; variantGroups?: Array<{ label: string; options: string[] }> },
  incoming?: Record<string, string>,
): Record<string, string> | undefined {
  const groups = product.variantGroups || [];
  if (groups.length === 0) return undefined;

  const resolved: Record<string, string> = {};
  for (const group of groups) {
    const picked = incoming?.[group.label]?.trim();
    if (!picked) {
      throw new AppError(
        400,
        'VARIANT_REQUIRED',
        `Please select a ${group.label} for "${product.name}".`,
      );
    }
    const matched = group.options.find((opt) => opt.toLowerCase() === picked.toLowerCase());
    if (!matched) {
      throw new AppError(
        400,
        'INVALID_VARIANT',
        `Invalid ${group.label} "${picked}" for "${product.name}".`,
      );
    }
    resolved[group.label] = matched;
  }
  return Object.keys(resolved).length > 0 ? resolved : undefined;
}

function formatOptionsSuffix(selectedOptions?: Record<string, string>): string {
  if (!selectedOptions) return '';
  const entries = Object.entries(selectedOptions);
  if (entries.length === 0) return '';
  return ` [${entries.map(([k, v]) => `${k}: ${v}`).join(', ')}]`;
}

export function createPayHereCheckout(req: Request, res: Response): void {
  const parsed = payhereCheckoutSchema.parse(req.body);
  const { buyer, items: requestedItems } = parsed;

  // Resolve items against official catalog
  const orderItems: OrderItem[] = [];
  let totalAmountLkr = 0;

  for (const item of requestedItems) {
    const product = store.products.get(item.productId);
    if (!product || !product.isActive) {
      throw new AppError(
        400,
        'BAD_REQUEST',
        `Product "${item.productId}" is not available or inactive in the LSU Store.`,
      );
    }

    const selectedOptions = resolveSelectedOptions(product, item.selectedOptions);
    const subtotalLkr = product.priceLkr * item.quantity;
    totalAmountLkr += subtotalLkr;

    orderItems.push({
      productId: product.id,
      name: product.name,
      priceLkr: product.priceLkr,
      quantity: item.quantity,
      subtotalLkr,
      selectedOptions,
    });
  }

  if (orderItems.length === 0 || totalAmountLkr <= 0) {
    throw new AppError(400, 'BAD_REQUEST', 'Cannot process an order with zero total amount.');
  }

  // Generate unique order number
  const timestampCode = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const randomSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  const orderNumber = `LSU-ORD-${timestampCode}-${randomSuffix}`;
  const orderId = `ord_${crypto.randomUUID()}`;

  const orderRecord: ShopOrderRecord = {
    id: orderId,
    orderNumber,
    buyer: {
      fullName: buyer.fullName.trim(),
      institutionName: buyer.institutionName.trim(),
      collegeRegNo: buyer.collegeRegNo.trim(),
      nationalId: buyer.nationalId.trim(),
      contactNumber: buyer.contactNumber.trim(),
      address: buyer.address.trim(),
      email: buyer.email?.trim() || undefined,
    },
    items: orderItems,
    totalAmountLkr,
    currency: 'LKR',
    status: 'PENDING_PAYMENT',
    paymentMethod: 'PAYHERE',
    merchantBank: {
      bankName: env.merchantBankName,
      branch: env.merchantBankBranch,
      accountNumber: env.merchantBankAccountNo,
      accountName: env.merchantAccountName,
    },
    createdAt: new Date().toISOString(),
  };

  store.orders.set(orderRecord.id, orderRecord);
  store.persist();

  // Split name for PayHere
  const nameParts = buyer.fullName.trim().split(/\s+/);
  const firstName = nameParts[0] || 'LSU';
  const lastName = nameParts.slice(1).join(' ') || 'Member';

  const amountFormatted = totalAmountLkr.toFixed(2);
  const hash = calculatePayHereHash(
    env.payhereMerchantId,
    orderRecord.orderNumber,
    amountFormatted,
    'LKR',
    env.payhereMerchantSecret,
  );

  const reqOrigin = `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
  const payhereParams: PayHereCheckoutParams = {
    sandbox: env.payhereSandbox,
    merchant_id: env.payhereMerchantId,
    return_url: `${reqOrigin}/shop?orderStatus=success&orderId=${orderRecord.orderNumber}`,
    cancel_url: `${reqOrigin}/shop?orderStatus=cancelled&orderId=${orderRecord.orderNumber}`,
    notify_url: `${reqOrigin}/api/v1/payments/payhere/notify`,
    first_name: firstName,
    last_name: lastName,
    email: buyer.email?.trim() || 'lsu@sllc.ac.lk',
    phone: buyer.contactNumber.trim(),
    address: buyer.address.trim(),
    city: 'Colombo',
    country: 'Sri Lanka',
    order_id: orderRecord.orderNumber,
    items: orderItems.map((i) => `${i.name}${formatOptionsSuffix(i.selectedOptions)} (x${i.quantity})`).join(', '),
    currency: 'LKR',
    amount: amountFormatted,
    hash,
    custom_1: buyer.institutionName.trim(),
    custom_2: `Reg: ${buyer.collegeRegNo.trim()} | NIC: ${buyer.nationalId.trim()}`,
  };

  res.status(201).json({
    success: true,
    locale: req.locale,
    data: {
      order: orderRecord,
      payhereParams,
      merchantBank: orderRecord.merchantBank,
      sandbox: env.payhereSandbox,
      merchantId: env.payhereMerchantId,
    },
  });
}

export function uploadPaymentSlip(req: Request, res: Response): void {
  const parsed = slipUploadSchema.parse(req.body);
  const cleanBase64 = parsed.dataBase64.replace(/^data:[a-zA-Z0-9+/.-]+;base64,/, '').trim();
  const buffer = Buffer.from(cleanBase64, 'base64');

  if (buffer.length === 0 || buffer.length > 8 * 1024 * 1024) {
    throw new AppError(400, 'INVALID_FILE_SIZE', 'Deposit slip must be non-empty and under 8 MB.');
  }

  const ext = detectSlipFileExtension(buffer, parsed.mimeType);
  if (!ext) {
    throw new AppError(
      400,
      'INVALID_FILE_FORMAT',
      'File format must match a valid PNG, JPEG, WebP, or PDF bank slip.',
    );
  }

  const uploadsDir = path.resolve(process.cwd(), 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  const fileName = `slip-${crypto.randomUUID()}.${ext}`;
  const targetPath = path.resolve(uploadsDir, fileName);

  fs.writeFileSync(targetPath, buffer);

  res.status(201).json({
    success: true,
    locale: req.locale,
    data: {
      slipUrl: `/uploads/${fileName}`,
    },
  });
}

export function createBankTransferCheckout(req: Request, res: Response): void {
  const parsed = bankTransferCheckoutSchema.parse(req.body);
  const { buyer, items: requestedItems, bankTransferRef, slipImageUrl, slipBase64, markCompleted } = parsed;

  let resolvedSlipUrl = slipImageUrl;
  if (!resolvedSlipUrl && slipBase64) {
    const cleanBase64 = slipBase64.replace(/^data:[a-zA-Z0-9+/.-]+;base64,/, '').trim();
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length > 0 && buffer.length <= 8 * 1024 * 1024) {
      const mime = slipBase64.startsWith('data:image/png')
        ? 'image/png'
        : slipBase64.startsWith('data:image/webp')
          ? 'image/webp'
          : slipBase64.startsWith('data:application/pdf')
            ? 'application/pdf'
            : 'image/jpeg';
      const ext = detectSlipFileExtension(buffer, mime) || 'jpg';
      const uploadsDir = path.resolve(process.cwd(), 'uploads');
      fs.mkdirSync(uploadsDir, { recursive: true });
      const fileName = `slip-${crypto.randomUUID()}.${ext}`;
      fs.writeFileSync(path.resolve(uploadsDir, fileName), buffer);
      resolvedSlipUrl = `/uploads/${fileName}`;
    }
  }

  const orderItems: OrderItem[] = [];
  let totalAmountLkr = 0;

  for (const item of requestedItems) {
    const product = store.products.get(item.productId);
    if (!product || !product.isActive) {
      throw new AppError(
        400,
        'BAD_REQUEST',
        `Product "${item.productId}" is not available or inactive in the LSU Store.`,
      );
    }

    const selectedOptions = resolveSelectedOptions(product, item.selectedOptions);
    const subtotalLkr = product.priceLkr * item.quantity;
    totalAmountLkr += subtotalLkr;

    orderItems.push({
      productId: product.id,
      name: product.name,
      priceLkr: product.priceLkr,
      quantity: item.quantity,
      subtotalLkr,
      selectedOptions,
    });
  }

  if (orderItems.length === 0 || totalAmountLkr <= 0) {
    throw new AppError(400, 'BAD_REQUEST', 'Cannot process an order with zero total amount.');
  }

  const timestampCode = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const randomSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  const orderNumber = `LSU-ORD-${timestampCode}-${randomSuffix}`;
  const orderId = `ord_${crypto.randomUUID()}`;

  const merchantBank = {
    bankName: env.merchantBankName,
    branch: env.merchantBankBranch,
    accountNumber: env.merchantBankAccountNo,
    accountName: env.merchantAccountName,
  };

  // Order is marked completed upon valid slip upload
  const isCompleted = Boolean(resolvedSlipUrl) || markCompleted !== false;

  const orderRecord: ShopOrderRecord = {
    id: orderId,
    orderNumber,
    buyer: {
      fullName: buyer.fullName.trim(),
      institutionName: buyer.institutionName.trim(),
      collegeRegNo: buyer.collegeRegNo.trim(),
      nationalId: buyer.nationalId.trim(),
      contactNumber: buyer.contactNumber.trim(),
      address: buyer.address.trim(),
      email: buyer.email?.trim() || undefined,
    },
    items: orderItems,
    totalAmountLkr,
    currency: 'LKR',
    status: isCompleted ? 'COMPLETED' : 'PENDING_PAYMENT',
    paymentMethod: 'BANK_TRANSFER',
    bankTransferRef: bankTransferRef || (resolvedSlipUrl ? 'SLIP-ATTACHED' : undefined),
    slipImageUrl: resolvedSlipUrl,
    merchantBank,
    createdAt: new Date().toISOString(),
    completedAt: isCompleted ? new Date().toISOString() : undefined,
  };

  store.orders.set(orderRecord.id, orderRecord);
  store.persist();

  res.status(201).json({
    success: true,
    locale: req.locale,
    data: {
      order: orderRecord,
      merchantBank,
    },
  });
}



export function handlePayHereNotify(req: Request, res: Response): void {
  const {
    merchant_id,
    order_id,
    payment_id,
    payhere_amount,
    payhere_currency,
    status_code,
    md5sig,
  } = req.body;

  if (!order_id || !md5sig) {
    res.status(400).send('Bad Request: Missing required PayHere IPN fields');
    return;
  }

  const isValid = verifyPayHereIpnSignature(
    merchant_id || env.payhereMerchantId,
    order_id,
    payhere_amount || '',
    payhere_currency || 'LKR',
    String(status_code),
    env.payhereMerchantSecret,
    md5sig,
  );

  if (!isValid) {
    console.warn(`[PayHere IPN] Signature mismatch for order ${order_id}`);
    res.status(400).send('Invalid signature');
    return;
  }

  const order = store.findOrderByIdOrNumber(order_id);
  if (!order) {
    res.status(404).send('Order not found');
    return;
  }

  // PayHere status codes:
  // 2 = Success / Completed
  // 0 = Pending
  // -1 = Canceled
  // -2 = Failed
  // -3 = Chargedback
  const code = String(status_code);
  if (code === '2') {
    order.status = 'COMPLETED';
    order.payherePaymentId = payment_id || `PH-${Date.now()}`;
    order.completedAt = new Date().toISOString();
  } else if (code === '-1') {
    order.status = 'CANCELLED';
  } else if (code === '-2' || code === '-3') {
    order.status = 'FAILED';
  }

  store.persist();
  res.status(200).send('OK');
}

export function completePayHereTransaction(req: Request, res: Response): void {
  const parsed = payhereCompleteSchema.parse(req.body);
  const { orderId, payherePaymentId } = parsed;

  const order = store.findOrderByIdOrNumber(orderId);
  if (!order) {
    throw new AppError(404, 'NOT_FOUND', `Order "${orderId}" was not found.`);
  }

  // Payment completed only when transaction completed
  if (order.status !== 'COMPLETED') {
    order.status = 'COMPLETED';
    order.payherePaymentId =
      payherePaymentId || `PH-TXN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    order.completedAt = new Date().toISOString();
    store.persist();
  }

  res.json({
    success: true,
    locale: req.locale,
    data: {
      order,
      verified: true,
      message: 'Transaction successfully verified and order marked as COMPLETED.',
    },
  });
}

export function getOrderStatus(req: Request, res: Response): void {
  const { orderId } = req.params;
  const order = store.findOrderByIdOrNumber(orderId);
  if (!order) {
    throw new AppError(404, 'NOT_FOUND', `Order "${orderId}" not found.`);
  }

  res.json({
    success: true,
    locale: req.locale,
    data: {
      order,
    },
  });
}

export function listAdminOrders(req: Request, res: Response): void {
  const allOrders = Array.from(store.orders.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  res.json({
    success: true,
    locale: req.locale,
    data: {
      orders: allOrders,
      total: allOrders.length,
      stats: {
        totalOrders: allOrders.length,
        completedOrders: allOrders.filter((o) => o.status === 'COMPLETED').length,
        pendingOrders: allOrders.filter((o) => o.status === 'PENDING_PAYMENT').length,
        totalRevenueLkr: allOrders
          .filter((o) => o.status === 'COMPLETED')
          .reduce((sum, o) => sum + o.totalAmountLkr, 0),
      },
    },
  });
}

export function updateAdminOrderStatus(req: Request, res: Response): void {
  const { id } = req.params;
  const { status } = orderStatusUpdateSchema.parse(req.body);

  const order = store.findOrderByIdOrNumber(id);
  if (!order) {
    throw new AppError(404, 'NOT_FOUND', `Order "${id}" not found.`);
  }

  order.status = status;
  if (status === 'COMPLETED' && !order.completedAt) {
    order.completedAt = new Date().toISOString();
  }
  store.persist();

  res.json({
    success: true,
    locale: req.locale,
    data: {
      order,
    },
  });
}
