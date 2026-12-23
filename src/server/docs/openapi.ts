export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: "Law Students' Union of Sri Lanka (LSU Sri Lanka) API",
    version: '2.0.0',
    description:
      'Public read-only content API and allowlist-protected Staff RBAC API (admin, shop_owner, editor) verified via Firebase ID tokens.',
    contact: {
      name: "Law Students' Union of Sri Lanka Secretariat",
      email: 'lsu@sllc.ac.lk',
    },
  },
  servers: [{ url: '/api/v1', description: 'API v1 Base Path' }],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'Firebase ID Token',
      },
    },
  },
  paths: {
    '/articles': {
      get: {
        summary: 'List published news articles (public read-only)',
        responses: { '200': { description: 'Published articles list' } },
      },
    },
    '/shop/products': {
      get: {
        summary: 'List active shop products in LKR (public read-only)',
        responses: { '200': { description: 'Active products list' } },
      },
    },
    '/admin/me': {
      get: {
        summary: 'Verify Google Firebase ID token against root admin and StaffUser email allowlist',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Authenticated staff record' }, '403': { description: 'Not allowlisted or blocked' } },
      },
    },
    '/admin/staff': {
      get: { summary: 'List staff users (admin only)', security: [{ BearerAuth: [] }], responses: { '200': { description: 'Staff list' } } },
      post: { summary: 'Pre-authorize staff user (admin only)', security: [{ BearerAuth: [] }], responses: { '201': { description: 'Staff created' } } },
    },
    '/admin/articles': {
      get: { summary: 'List all articles including drafts (admin/editor)', security: [{ BearerAuth: [] }], responses: { '200': { description: 'Articles list' } } },
      post: { summary: 'Create news article (admin/editor)', security: [{ BearerAuth: [] }], responses: { '201': { description: 'Article created' } } },
    },
    '/admin/products': {
      get: { summary: 'List all products including inactive (admin/shop_owner)', security: [{ BearerAuth: [] }], responses: { '200': { description: 'Products list' } } },
      post: { summary: 'Create shop product (admin/shop_owner)', security: [{ BearerAuth: [] }], responses: { '201': { description: 'Product created' } } },
    },
    '/admin/events': {
      get: { summary: 'List all events including drafts (admin only)', security: [{ BearerAuth: [] }], responses: { '200': { description: 'Events list' } } },
      post: { summary: 'Create and publish event (admin only)', security: [{ BearerAuth: [] }], responses: { '201': { description: 'Event created' } } },
    },
    '/admin/notices': {
      get: { summary: 'List all official notices (admin only)', security: [{ BearerAuth: [] }], responses: { '200': { description: 'Notices list' } } },
      post: { summary: 'Create and publish official notice (admin only)', security: [{ BearerAuth: [] }], responses: { '201': { description: 'Notice created' } } },
    },
    '/admin/publications': {
      get: { summary: 'List all publications (admin only)', security: [{ BearerAuth: [] }], responses: { '200': { description: 'Publications list' } } },
      post: { summary: 'Create and publish publication (admin only)', security: [{ BearerAuth: [] }], responses: { '201': { description: 'Publication created' } } },
    },
  },
};
