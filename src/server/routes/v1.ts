import { Router } from 'express';
import swaggerUi from 'swagger-ui-express';
import {
  createArticle,
  createEvent,
  createNotice,
  createProduct,
  createPublication,
  createStaffUser,
  deleteArticle,
  deleteEvent,
  deleteNotice,
  deleteProduct,
  deletePublication,
  deleteStaffUser,
  getStaffMe,
  listAdminArticles,
  listAdminEvents,
  listAdminNotices,
  listAdminProducts,
  listAdminPublications,
  listStaffUsers,
  updateArticle,
  updateEvent,
  updateNotice,
  updateProduct,
  updatePublication,
  updateStaffUser,
  uploadStaffImage,
  uploadStaffPdf,
} from '../controllers/adminController.ts';
import {
  getAboutOverview,
  getHomeOverview,
  getPublicArticleBySlug,
  listEvents,
  listPublicArticles,
  listPublicProducts,
  listPublications,
  requestPublicationDownload,
  serveSignedObject,
} from '../controllers/publicController.ts';
import {
  createPayHereCheckout,
  createBankTransferCheckout,
  uploadPaymentSlip,
  handlePayHereNotify,
  completePayHereTransaction,
  getOrderStatus,
  listAdminOrders,
  updateAdminOrderStatus,
} from '../controllers/paymentController.ts';

import { openApiSpec } from '../docs/openapi.ts';
import { requireAuth, requireRole } from '../middleware/auth.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';
import { resolveLocaleMiddleware } from '../middleware/locale.ts';
import { validateRequest } from '../middleware/validate.ts';
import { StaffRole } from '../types/domain.ts';
import {
  articleCreateSchema,
  articleUpdateSchema,
  bankTransferCheckoutSchema,
  eventCreateSchema,
  eventUpdateSchema,
  imageUploadSchema,
  noticeCreateSchema,
  noticeUpdateSchema,
  orderStatusUpdateSchema,
  payhereCheckoutSchema,
  payhereCompleteSchema,
  pdfUploadSchema,
  productCreateSchema,
  productUpdateSchema,
  publicationCreateSchema,
  publicationUpdateSchema,
  slipUploadSchema,
  staffCreateSchema,
  staffUpdateSchema,
} from '../validators/schemas.ts';

export const v1Router = Router();

v1Router.use(resolveLocaleMiddleware);

// OpenAPI / Swagger Documentation
v1Router.get('/openapi.json', (_req, res) => {
  res.json(openApiSpec);
});
v1Router.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

// Health Check
v1Router.get('/health', (_req, res) => {
  res.json({ success: true, status: 'ok', service: 'lsu-srilanka-api-v1' });
});

// ---------------------------------------------------------------------------
// Public Read-Only Endpoints (Zero Login, Zero Visitor DB Persistence)
// ---------------------------------------------------------------------------
v1Router.get('/home', getHomeOverview);
v1Router.get('/about', getAboutOverview);
v1Router.get('/articles', listPublicArticles);
v1Router.get('/articles/:slug', getPublicArticleBySlug);
v1Router.get('/publications', listPublications);
v1Router.post('/publications/:id/download', requestPublicationDownload);
v1Router.get('/shop/products', listPublicProducts);
v1Router.get('/events', listEvents);
v1Router.get('/media/signed-object', serveSignedObject);

// ---------------------------------------------------------------------------
// Staff Authentication & Identity Check (Google Sign-In Allowlist)
// ---------------------------------------------------------------------------
v1Router.get('/admin/me', requireAuth, getStaffMe);

// ---------------------------------------------------------------------------
// Staff User Management (admin only)
// ---------------------------------------------------------------------------
v1Router.get('/admin/staff', requireAuth, requireRole(StaffRole.ADMIN), listStaffUsers);
v1Router.post(
  '/admin/staff',
  requireAuth,
  requireRole(StaffRole.ADMIN),
  validateRequest({ body: staffCreateSchema }),
  createStaffUser,
);
v1Router.patch(
  '/admin/staff/:id',
  requireAuth,
  requireRole(StaffRole.ADMIN),
  validateRequest({ body: staffUpdateSchema }),
  updateStaffUser,
);
v1Router.delete('/admin/staff/:id', requireAuth, requireRole(StaffRole.ADMIN), deleteStaffUser);

// ---------------------------------------------------------------------------
// News Articles Management (admin & editor)
// ---------------------------------------------------------------------------
v1Router.get('/admin/articles', requireAuth, requireRole(StaffRole.ADMIN, StaffRole.EDITOR), listAdminArticles);
v1Router.post(
  '/admin/articles',
  requireAuth,
  requireRole(StaffRole.ADMIN, StaffRole.EDITOR),
  validateRequest({ body: articleCreateSchema }),
  createArticle,
);
v1Router.patch(
  '/admin/articles/:id',
  requireAuth,
  requireRole(StaffRole.ADMIN, StaffRole.EDITOR),
  validateRequest({ body: articleUpdateSchema }),
  updateArticle,
);
v1Router.delete('/admin/articles/:id', requireAuth, requireRole(StaffRole.ADMIN, StaffRole.EDITOR), deleteArticle);
v1Router.post(
  '/admin/articles/upload-image',
  requireAuth,
  requireRole(StaffRole.ADMIN, StaffRole.EDITOR),
  validateRequest({ body: imageUploadSchema }),
  uploadStaffImage,
);

// ---------------------------------------------------------------------------
// Shop Products Management (admin & shop_owner)
// ---------------------------------------------------------------------------
v1Router.get('/admin/products', requireAuth, requireRole(StaffRole.ADMIN, StaffRole.SHOP_OWNER), listAdminProducts);
v1Router.post(
  '/admin/products',
  requireAuth,
  requireRole(StaffRole.ADMIN, StaffRole.SHOP_OWNER),
  validateRequest({ body: productCreateSchema }),
  createProduct,
);
v1Router.patch(
  '/admin/products/:id',
  requireAuth,
  requireRole(StaffRole.ADMIN, StaffRole.SHOP_OWNER),
  validateRequest({ body: productUpdateSchema }),
  updateProduct,
);
v1Router.delete('/admin/products/:id', requireAuth, requireRole(StaffRole.ADMIN, StaffRole.SHOP_OWNER), deleteProduct);
v1Router.post(
  '/admin/products/upload-image',
  requireAuth,
  requireRole(StaffRole.ADMIN, StaffRole.SHOP_OWNER),
  validateRequest({ body: imageUploadSchema }),
  uploadStaffImage,
);

// ---------------------------------------------------------------------------
// Events Management (admin only)
// ---------------------------------------------------------------------------
v1Router.get('/admin/events', requireAuth, requireRole(StaffRole.ADMIN), listAdminEvents);
v1Router.post(
  '/admin/events',
  requireAuth,
  requireRole(StaffRole.ADMIN),
  validateRequest({ body: eventCreateSchema }),
  createEvent,
);
v1Router.patch(
  '/admin/events/:id',
  requireAuth,
  requireRole(StaffRole.ADMIN),
  validateRequest({ body: eventUpdateSchema }),
  updateEvent,
);
v1Router.delete('/admin/events/:id', requireAuth, requireRole(StaffRole.ADMIN), deleteEvent);
v1Router.post(
  '/admin/events/upload-image',
  requireAuth,
  requireRole(StaffRole.ADMIN),
  validateRequest({ body: imageUploadSchema }),
  uploadStaffImage,
);

// ---------------------------------------------------------------------------
// Official Notices Management (admin only)
// ---------------------------------------------------------------------------
v1Router.get('/admin/notices', requireAuth, requireRole(StaffRole.ADMIN), listAdminNotices);
v1Router.post(
  '/admin/notices',
  requireAuth,
  requireRole(StaffRole.ADMIN),
  validateRequest({ body: noticeCreateSchema }),
  createNotice,
);
v1Router.patch(
  '/admin/notices/:id',
  requireAuth,
  requireRole(StaffRole.ADMIN),
  validateRequest({ body: noticeUpdateSchema }),
  updateNotice,
);
v1Router.delete('/admin/notices/:id', requireAuth, requireRole(StaffRole.ADMIN), deleteNotice);
v1Router.post(
  '/admin/notices/upload-image',
  requireAuth,
  requireRole(StaffRole.ADMIN),
  validateRequest({ body: imageUploadSchema }),
  uploadStaffImage,
);

// ---------------------------------------------------------------------------
// Publications Management (admin & editor)
// ---------------------------------------------------------------------------
v1Router.get(
  '/admin/publications',
  requireAuth,
  requireRole(StaffRole.ADMIN, StaffRole.EDITOR),
  listAdminPublications,
);
v1Router.post(
  '/admin/publications',
  requireAuth,
  requireRole(StaffRole.ADMIN, StaffRole.EDITOR),
  validateRequest({ body: publicationCreateSchema }),
  createPublication,
);
v1Router.patch(
  '/admin/publications/:id',
  requireAuth,
  requireRole(StaffRole.ADMIN, StaffRole.EDITOR),
  validateRequest({ body: publicationUpdateSchema }),
  updatePublication,
);
v1Router.delete(
  '/admin/publications/:id',
  requireAuth,
  requireRole(StaffRole.ADMIN, StaffRole.EDITOR),
  deletePublication,
);
v1Router.post(
  '/admin/publications/upload-image',
  requireAuth,
  requireRole(StaffRole.ADMIN, StaffRole.EDITOR),
  validateRequest({ body: imageUploadSchema }),
  uploadStaffImage,
);
v1Router.post(
  '/admin/publications/upload-pdf',
  requireAuth,
  requireRole(StaffRole.ADMIN, StaffRole.EDITOR),
  validateRequest({ body: pdfUploadSchema }),
  uploadStaffPdf,
);

// ---------------------------------------------------------------------------
// PayHere Payment Gateway & Order Endpoints
// ---------------------------------------------------------------------------
v1Router.post(
  '/payments/payhere/checkout',
  validateRequest({ body: payhereCheckoutSchema }),
  asyncHandler(createPayHereCheckout),
);
v1Router.post(
  '/payments/bank-transfer/checkout',
  validateRequest({ body: bankTransferCheckoutSchema }),
  asyncHandler(createBankTransferCheckout),
);
v1Router.post(
  '/payments/upload-slip',
  validateRequest({ body: slipUploadSchema }),
  asyncHandler(uploadPaymentSlip),
);
v1Router.post('/payments/payhere/notify', asyncHandler(handlePayHereNotify));


v1Router.post(
  '/payments/payhere/complete-transaction',
  validateRequest({ body: payhereCompleteSchema }),
  asyncHandler(completePayHereTransaction),
);
v1Router.get('/payments/order-status/:orderId', asyncHandler(getOrderStatus));

// ---------------------------------------------------------------------------
// Shop Orders Management (admin & shop_owner)
// ---------------------------------------------------------------------------
v1Router.get(
  '/admin/orders',
  requireAuth,
  requireRole(StaffRole.ADMIN, StaffRole.SHOP_OWNER),
  asyncHandler(listAdminOrders),
);
v1Router.patch(
  '/admin/orders/:id',
  requireAuth,
  requireRole(StaffRole.ADMIN, StaffRole.SHOP_OWNER),
  validateRequest({ body: orderStatusUpdateSchema }),
  asyncHandler(updateAdminOrderStatus),
);

