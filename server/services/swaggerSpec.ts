export const swaggerDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Haze Editorial Microservices API',
    version: '1.0.0',
    description:
      'RESTful API documentation for online media user management, RBAC permissions, AES-256-GCM PII encryption, CMS article publishing, and WebSocket real-time notifications.',
  },
  servers: [
    {
      url: '/api/v1',
      description: 'API Gateway (v1 Microservices Router)',
    },
  ],
  tags: [
    { name: 'Auth', description: 'JWT authentication, workspace admin claim, and registration' },
    { name: 'Users', description: 'User directory CRUD and authorized AES-256-GCM PII decryption' },
    { name: 'Roles', description: 'Role-Based Access Control (RBAC) policy management' },
    { name: 'Articles', description: 'Online news & blogpost editorial workflow' },
    { name: 'Notifications', description: 'WebSocket-backed real-time notification feed' },
    { name: 'Chat & Mail', description: 'Newsroom real-time channels and editorial inbox' },
    { name: 'Gallery & Analytics', description: 'Media assets and editorial traffic analytics' },
    { name: 'Settings', description: 'Self-service profile encryption and password rotation' },
    { name: 'Header & Ads', description: 'Frontend GSC/GA/AdSense header injection and display ad slot configuration' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      LoginRequest: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email', example: 'editor@haze.press' },
          password: { type: 'string', format: 'password', example: 'Editorial#2026' },
        },
      },
      BootstrapAdminRequest: {
        type: 'object',
        required: ['name', 'email', 'password'],
        properties: {
          name: { type: 'string', example: 'Nadia Kusuma' },
          email: { type: 'string', format: 'email', example: 'admin@haze.press' },
          password: { type: 'string', format: 'password', example: 'Editorial#2026' },
          phone: { type: 'string', example: '+62 811 8902 4410' },
          nationalId: { type: 'string', example: 'PRESS-ID-2026-0001' },
        },
      },
      CreateUserRequest: {
        type: 'object',
        required: ['name', 'email', 'roleId'],
        properties: {
          name: { type: 'string' },
          email: { type: 'string', format: 'email' },
          roleId: {
            type: 'string',
            enum: ['super_admin', 'managing_editor', 'senior_journalist', 'contributor', 'subscriber'],
          },
          department: { type: 'string' },
          phone: { type: 'string', description: 'Encrypted at rest with AES-256-GCM' },
          address: { type: 'string', description: 'Encrypted at rest with AES-256-GCM' },
          nationalId: { type: 'string', description: 'Encrypted at rest with AES-256-GCM' },
        },
      },
      CreateArticleRequest: {
        type: 'object',
        required: ['title', 'category', 'body'],
        properties: {
          title: { type: 'string' },
          category: {
            type: 'string',
            example: 'Technology',
            description: 'Rubric category name managed via /categories',
          },
          excerpt: { type: 'string' },
          body: { type: 'string', description: 'Sanitized WYSIWYG HTML article content' },
          coverImage: { type: 'string' },
          tags: {
            type: 'array',
            items: { type: 'string' },
            description: 'Up to 10 editorial topic tags',
          },
          status: { type: 'string', enum: ['draft', 'review', 'published', 'archived'] },
        },
      },
      SiteHeaderSettingsRequest: {
        type: 'object',
        properties: {
          enabled: { type: 'boolean', example: true },
          gscVerificationToken: { type: 'string', example: '<meta name="google-site-verification" content="abc123XYZ..." />' },
          gaMeasurementId: { type: 'string', example: 'G-HAZE2026XY' },
          adsenseClientId: { type: 'string', example: 'ca-pub-1234567890123456' },
          customMetaTags: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string', example: 'msvalidate.01' },
                content: { type: 'string', example: 'BING_VERIFICATION_HASH' },
              },
            },
          },
        },
      },
      AdSlotRequest: {
        type: 'object',
        required: ['name', 'formatType', 'placement', 'sizePreset'],
        properties: {
          name: { type: 'string', example: 'In-Article AdSense 300x250' },
          formatType: { type: 'string', enum: ['html_size', 'manual_image'] },
          placement: { type: 'string', enum: ['header_banner', 'sidebar_rect', 'in_article', 'footer_banner'] },
          sizePreset: {
            type: 'string',
            enum: ['728x90', '300x250', '336x280', '160x600', '320x100', '970x250', 'responsive', 'custom'],
          },
          width: { type: 'number', example: 300 },
          height: { type: 'number', example: 250 },
          rawHtml: { type: 'string' },
          adsenseClientId: { type: 'string', example: 'ca-pub-1234567890123456' },
          adsenseSlotId: { type: 'string', example: '1234567890' },
          imageUrl: { type: 'string', example: '/src/assets/images/gallery_press_summit_1795834434700.jpg' },
          targetUrl: { type: 'string', example: 'https://haze.press/events' },
          altText: { type: 'string', example: 'Editorial Partner Banner' },
          active: { type: 'boolean', example: true },
        },
      },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['Analytics'],
        summary: 'Microservices gateway health check',
        responses: {
          '200': { description: 'Gateway and WebSocket hub status' },
        },
      },
    },
    '/auth/status': {
      get: {
        tags: ['Auth'],
        summary: 'Check whether first-run Super Admin has been claimed',
        responses: {
          '200': { description: 'Returns { adminClaimed: boolean }' },
        },
      },
    },
    '/auth/bootstrap-admin': {
      post: {
        tags: ['Auth'],
        summary: 'Claim initial Super Admin account (one-time bootstrap)',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/BootstrapAdminRequest' } },
          },
        },
        responses: {
          '201': { description: 'Admin created and JWT Bearer token returned' },
          '409': { description: 'Admin already claimed' },
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Authenticate user and issue HS256 JWT token',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/LoginRequest' } },
          },
        },
        responses: {
          '200': { description: 'JWT token and user claims returned' },
          '401': { description: 'Invalid credentials' },
        },
      },
    },
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a new contributor account with scrypt password hashing & AES-256-GCM PII encryption',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/BootstrapAdminRequest' } },
          },
        },
        responses: {
          '201': { description: 'Account created and JWT returned' },
        },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get authenticated profile and decoded JWT permissions',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Authenticated user DTO and token claims' },
          '401': { description: 'Missing or invalid JWT' },
        },
      },
    },
    '/users': {
      get: {
        tags: ['Users'],
        summary: 'List all users with masked PII (requires users:read)',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Array of users with masked PII metadata' },
        },
      },
      post: {
        tags: ['Users'],
        summary: 'Create user and encrypt sensitive PII fields with AES-256-GCM (requires users:write)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/CreateUserRequest' } },
          },
        },
        responses: {
          '201': { description: 'Created user record' },
        },
      },
    },
    '/users/{id}': {
      patch: {
        tags: ['Users'],
        summary: 'Update user profile, role, or encrypted PII (requires users:write)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Updated user DTO' },
        },
      },
      delete: {
        tags: ['Users'],
        summary: 'Remove user from directory (requires users:delete)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'User deleted' },
        },
      },
    },
    '/users/{id}/decrypt-pii': {
      post: {
        tags: ['Users'],
        summary: 'Authorized AES-256-GCM decryption of user PII (requires users:decrypt_pii)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Decrypted PII fields and ciphertext preview' },
          '403': { description: 'Insufficient RBAC permission' },
        },
      },
    },
    '/roles': {
      get: {
        tags: ['Roles'],
        summary: 'List RBAC roles and permission matrices',
        responses: { '200': { description: 'Roles array' } },
      },
      post: {
        tags: ['Roles'],
        summary: 'Create or update RBAC role permissions (requires roles:manage)',
        security: [{ bearerAuth: [] }],
        responses: { '201': { description: 'Role saved' } },
      },
    },
    '/articles': {
      get: {
        tags: ['Articles'],
        summary: 'List editorial news articles and blogposts',
        responses: { '200': { description: 'Articles list' } },
      },
      post: {
        tags: ['Articles'],
        summary: 'Create or publish a new editorial article (triggers WebSocket broadcast)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/CreateArticleRequest' } },
          },
        },
        responses: { '201': { description: 'Article created' } },
      },
    },
    '/articles/{id}': {
      patch: {
        tags: ['Articles'],
        summary: 'Update article content or publication status',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Article updated' } },
      },
      delete: {
        tags: ['Articles'],
        summary: 'Delete an article',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Article deleted' } },
      },
    },
    '/categories': {
      get: {
        tags: ['Articles'],
        summary: 'List rubric categories with custom URL slugs',
        responses: { '200': { description: 'Categories list' } },
      },
      post: {
        tags: ['Articles'],
        summary: 'Create a new rubric category and URL slug (requires articles:write)',
        security: [{ bearerAuth: [] }],
        responses: { '201': { description: 'Category created' } },
      },
    },
    '/categories/{id}': {
      patch: {
        tags: ['Articles'],
        summary: 'Edit rubric category name, URL slug, or active status (requires articles:write)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Category updated' } },
      },
      delete: {
        tags: ['Articles'],
        summary: 'Delete a rubric category (requires articles:delete)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Category deleted' } },
      },
    },
    '/pages': {
      get: {
        tags: ['Articles'],
        summary: 'List static CMS pages',
        responses: { '200': { description: 'Static pages list' } },
      },
      post: {
        tags: ['Articles'],
        summary: 'Create a static page with custom URL slug (requires articles:write)',
        security: [{ bearerAuth: [] }],
        responses: { '201': { description: 'Static page created' } },
      },
    },
    '/pages/{id}': {
      patch: {
        tags: ['Articles'],
        summary: 'Edit static page content, slug, or status (requires articles:write)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Static page updated' } },
      },
      delete: {
        tags: ['Articles'],
        summary: 'Delete a static page (requires articles:delete)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Static page deleted' } },
      },
    },
    '/messages': {
      get: {
        tags: ['Chat & Mail'],
        summary: 'Fetch newsroom channel messages',
        responses: { '200': { description: 'Messages list' } },
      },
      post: {
        tags: ['Chat & Mail'],
        summary: 'Send chat message and broadcast via WebSocket',
        security: [{ bearerAuth: [] }],
        responses: { '201': { description: 'Message delivered' } },
      },
    },
    '/mail': {
      get: {
        tags: ['Chat & Mail'],
        summary: 'Fetch editorial inbox messages',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Mail list' } },
      },
      post: {
        tags: ['Chat & Mail'],
        summary: 'Send editorial mail pitch or notice',
        security: [{ bearerAuth: [] }],
        responses: { '201': { description: 'Mail sent' } },
      },
    },
    '/gallery': {
      get: {
        tags: ['Gallery & Analytics'],
        summary: 'List editorial media gallery assets',
        responses: { '200': { description: 'Gallery items' } },
      },
      post: {
        tags: ['Gallery & Analytics'],
        summary: 'Register new gallery image asset',
        security: [{ bearerAuth: [] }],
        responses: { '201': { description: 'Asset added' } },
      },
    },
    '/uploads/feature-image': {
      post: {
        tags: ['Articles'],
        summary: 'Upload feature cover image (JPEG, PNG, WEBP, GIF <= 5MB) with magic-byte validation',
        security: [{ bearerAuth: [] }],
        responses: {
          '201': { description: 'Image uploaded and stored safely under /uploads/' },
          '400': { description: 'Invalid image format or file signature mismatch' },
        },
      },
    },
    '/analytics': {
      get: {
        tags: ['Gallery & Analytics'],
        summary: 'Fetch editorial readership, funnel, and category analytics',
        responses: { '200': { description: 'Analytics summary' } },
      },
    },
    '/notifications': {
      get: {
        tags: ['Notifications'],
        summary: 'Fetch real-time notification feed',
        responses: { '200': { description: 'Notifications list' } },
      },
    },
    '/settings/profile': {
      put: {
        tags: ['Settings'],
        summary: 'Update own profile and re-encrypt PII fields',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Profile updated' } },
      },
    },
    '/settings/password': {
      put: {
        tags: ['Settings'],
        summary: 'Rotate password with current scrypt hash verification',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Password updated' } },
      },
    },
    '/site-settings/public': {
      get: {
        tags: ['Header & Ads'],
        summary: 'Fetch active GSC/GA/AdSense header settings, general branding/menus/contact/social settings, and active ad slots',
        responses: { '200': { description: 'Active header integrations, site profile, and ad slots' } },
      },
    },
    '/site-settings/general': {
      get: {
        tags: ['Header & Ads'],
        summary: 'Get site branding (icon, logo, media name, tagline), header/page menus, contact info, and social links',
        responses: { '200': { description: 'Site general profile settings' } },
      },
      put: {
        tags: ['Header & Ads'],
        summary: 'Validate and save header menu, page menu, icon/logo/tagline, contact address, and social links (requires seo:manage)',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Site general profile saved and broadcast via WebSocket' } },
      },
    },
    '/site-settings/header': {
      get: {
        tags: ['Header & Ads'],
        summary: 'Get full site header code configuration',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Header integration config' } },
      },
      put: {
        tags: ['Header & Ads'],
        summary: 'Validate, sanitize, and save GSC/GA/AdSense header integrations (requires seo:manage)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/SiteHeaderSettingsRequest' } },
          },
        },
        responses: { '200': { description: 'Header settings saved and broadcast over WebSocket' } },
      },
    },
    '/ads': {
      get: {
        tags: ['Header & Ads'],
        summary: 'List all configured AdSense size-based and manual display image ad slots',
        responses: { '200': { description: 'Array of ad slots' } },
      },
      post: {
        tags: ['Header & Ads'],
        summary: 'Create a size-based HTML AdSense slot or manual image display ad (requires ads:manage)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/AdSlotRequest' } },
          },
        },
        responses: { '201': { description: 'Ad slot created' } },
      },
    },
    '/ads/{id}': {
      patch: {
        tags: ['Header & Ads'],
        summary: 'Update ad slot or toggle active status (requires ads:manage)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Ad slot updated' } },
      },
      delete: {
        tags: ['Header & Ads'],
        summary: 'Delete an ad slot (requires ads:manage)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Ad slot deleted' } },
      },
    },
    '/system/cache-stats': {
      get: {
        tags: ['Settings'],
        summary: 'Inspect server cache buckets, hit/miss telemetry, cache epoch, and uploads storage totals',
        responses: { '200': { description: 'Server cache & uploads statistics' } },
      },
    },
    '/system/clear-cache': {
      post: {
        tags: ['Settings'],
        summary: 'Clear server API/SQL caches by scope, increment cache epoch, and broadcast WebSocket invalidation (requires settings:manage)',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Cache cleared and WebSocket invalidation emitted' },
          '403': { description: 'Insufficient RBAC permission (settings:manage required)' },
        },
      },
    },
  },
};
