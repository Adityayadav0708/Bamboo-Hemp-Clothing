/**
 * test_api.js
 * Comprehensive automated test suite for Bamboo & Hemp REST API.
 * Runs in-process on an isolated test port (5099) and verifies all required routes.
 */
require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');

async function runTests() {
  console.log('🧪 Starting Bamboo & Hemp Full API Test Suite...');
  await connectDB();

  const server = app.listen(5099, async () => {
    const BASE = 'http://localhost:5099/api/v1';
    let failed = 0;
    let passed = 0;

    const assert = (condition, message) => {
      if (condition) {
        console.log(`  ✅ [PASS] ${message}`);
        passed++;
      } else {
        console.error(`  ❌ [FAIL] ${message}`);
        failed++;
      }
    };

    try {
      // 1. Health
      console.log('\n--- 1. Health & System ---');
      const resHealth = await fetch(`${BASE}/health`);
      const health = await resHealth.json();
      assert(resHealth.status === 200 && health.success === true, 'GET /api/v1/health returns 200 healthy');

      // 2. Categories
      console.log('\n--- 2. Public Catalogue: Categories ---');
      const resCats = await fetch(`${BASE}/categories`);
      const cats = await resCats.json();
      assert(resCats.status === 200 && cats.data?.length === 4, `GET /api/v1/categories returns 4 categories (got ${cats.data?.length})`);

      const resCatSlug = await fetch(`${BASE}/categories/bamboo-tshirts`);
      const catSlug = await resCatSlug.json();
      assert(resCatSlug.status === 200 && catSlug.data?.slug === 'bamboo-tshirts' && typeof catSlug.data?.productCount === 'number', `GET /api/v1/categories/bamboo-tshirts returns category metadata & productCount (${catSlug.data?.productCount})`);

      // 3. Products & Filters
      console.log('\n--- 3. Public Catalogue: Products & Filtering ---');
      const resProds = await fetch(`${BASE}/products`);
      const prods = await resProds.json();
      assert(resProds.status === 200 && prods.data?.length >= 18, `GET /api/v1/products returns all authentic products (got ${prods.data?.length})`);

      const resFiltered = await fetch(`${BASE}/products?category=bamboo-tshirts&size=M&minPrice=800&maxPrice=1500&sort=price-asc`);
      const filteredProds = await resFiltered.json();
      assert(resFiltered.status === 200 && filteredProds.data?.length > 0, `GET /api/v1/products category+size+price filter returned ${filteredProds.data?.length} item(s)`);

      // 4. Product by Slug & Related
      console.log('\n--- 4. Product Details by Slug ---');
      const testSlug = 'bamboo-round-neck-tshirt-men';
      const resSingle = await fetch(`${BASE}/products/${testSlug}`);
      const single = await resSingle.json();
      assert(resSingle.status === 200 && single.data?.slug === testSlug, `GET /api/v1/products/${testSlug} returns valid PDP data with name: "${single.data?.name}"`);
      assert(single.data?.variants?.length > 0, `Product variants attached (${single.data?.variants?.length} variants)`);

      const resRelated = await fetch(`${BASE}/products/${testSlug}/related?limit=4`);
      const relatedData = await resRelated.json();
      assert(resRelated.status === 200 && relatedData.data?.length > 0 && Array.isArray(relatedData.data[0]?.variants), `GET /api/v1/products/${testSlug}/related returned ${relatedData.data?.length} related item(s) with variants`);

      // 5. Product Search
      console.log('\n--- 5. Search Products ---');
      const resSearch = await fetch(`${BASE}/products/search?q=hemp&sort=rating`);
      const searchData = await resSearch.json();
      assert(resSearch.status === 200 && searchData.data?.length > 0, `GET /api/v1/products/search?q=hemp found ${searchData.data?.length} hemp products`);

      // 6. User Registration
      console.log('\n--- 6. Authentication: Register ---');
      const testEmail = `test_user_${Date.now()}@bamboohemp.com`;
      const resReg = await fetch(`${BASE}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Test Developer',
          email: testEmail,
          password: 'Password@123',
          phone: '+91 9999900000'
        })
      });
      const regData = await resReg.json();
      assert(resReg.status === 201 && regData.data?.token, `POST /api/v1/auth/register created user and issued JWT token`);

      // 7. User Login
      console.log('\n--- 7. Authentication: Login ---');
      const resLogin = await fetch(`${BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: testEmail,
          password: 'Password@123'
        })
      });
      const loginData = await resLogin.json();
      const authToken = loginData.data?.token;
      assert(resLogin.status === 200 && !!authToken, `POST /api/v1/auth/login authenticated successfully`);

      // 8. Auth Me (Protected Route)
      console.log('\n--- 8. Authentication: Protected /me ---');
      const resMe = await fetch(`${BASE}/auth/me`, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      const meData = await resMe.json();
      assert(resMe.status === 200 && meData.data?.user?.email === testEmail, `GET /api/v1/auth/me returns authenticated user details (${meData.data?.user?.email})`);

      // 9. Cart Backend CRUD & Sync
      console.log('\n--- 9. Cart Persistence & Sync ---');
      const authHeaders = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`
      };

      const resAddCart = await fetch(`${BASE}/cart/items`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          slug: 'bamboo-round-neck-tshirt-men',
          size: 'M',
          color: 'pitch-black',
          quantity: 2
        })
      });
      const cartAddData = await resAddCart.json();
      const addedCartItem = cartAddData.data?.items?.[0];
      assert(resAddCart.status === 200 && cartAddData.data?.itemCount === 2 && !!addedCartItem?.variantId, `POST /api/v1/cart/items resolves variant & adds 2 units (itemCount=${cartAddData.data?.itemCount})`);

      const resPatchCart = await fetch(`${BASE}/cart/items/${encodeURIComponent(addedCartItem.variantId)}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ quantity: 3 })
      });
      const cartPatchData = await resPatchCart.json();
      assert(resPatchCart.status === 200 && cartPatchData.data?.itemCount === 3, `PATCH /api/v1/cart/items/:id updated quantity to 3`);

      const resSyncCart = await fetch(`${BASE}/cart/sync`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          items: [{ slug: 'heritage-hemp-boxy-tee', size: 'L', color: 'natural-sand', quantity: 1 }]
        })
      });
      const cartSyncData = await resSyncCart.json();
      assert(resSyncCart.status === 200 && cartSyncData.data?.itemCount === 4, `POST /api/v1/cart/sync merged guest item (total items=${cartSyncData.data?.itemCount})`);

      const resRemoveCart = await fetch(`${BASE}/cart/items/${encodeURIComponent(cartSyncData.data.items[1]?.variantId || addedCartItem.variantId)}`, {
        method: 'DELETE',
        headers: authHeaders
      });
      const cartRemoveData = await resRemoveCart.json();
      assert(resRemoveCart.status === 200 && cartRemoveData.data?.items?.length === 1, `DELETE /api/v1/cart/items/:id removed 1 line item`);

      // 10. Checkout Quote & Place Order
      console.log('\n--- 10. Cart & Checkout Quote ---');
      const quoteItems = [
        {
          productId: single.data?._id,
          variantId: single.data?.variants?.[0]?._id,
          slug: single.data?.slug,
          name: single.data?.name,
          price: single.data?.variants?.[0]?.price || 990,
          quantity: 2
        }
      ];
      const resQuote = await fetch(`${BASE}/checkout/quote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: quoteItems,
          couponCode: 'WELCOME10',
          deliveryMethod: 'express',
          paymentMethod: 'cod'
        })
      });
      const quoteData = await resQuote.json();
      assert(
        resQuote.status === 200 &&
        quoteData.data?.shippingFeeRupees === 149 &&
        quoteData.data?.codFeeRupees === 49 &&
        quoteData.data?.finalPayableRupees > 0,
        `POST /api/v1/checkout/quote calculated express+COD total: ₹${quoteData.data?.finalPayableRupees}`
      );

      // 11. Place Order & Verify Cart Cleared
      console.log('\n--- 11. Place Order ---');
      const resOrder = await fetch(`${BASE}/checkout/orders`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          items: quoteItems,
          guestEmail: testEmail,
          address: {
            recipientName: 'Test Developer',
            addressLine1: '123 Green Lane',
            city: 'Bengaluru',
            state: 'Karnataka',
            postalCode: '560001',
            country: 'India',
            phone: '9999900000'
          },
          deliveryMethod: 'express',
          paymentMethod: 'cod',
          couponCode: 'WELCOME10'
        })
      });
      const orderResult = await resOrder.json();
      assert(resOrder.status === 201 && !!orderResult.data?.orderNumber, `POST /api/v1/checkout/orders created order: ${orderResult.data?.orderNumber}`);

      const resCartAfterOrder = await fetch(`${BASE}/cart`, { headers: authHeaders });
      const cartAfterOrder = await resCartAfterOrder.json();
      assert(resCartAfterOrder.status === 200 && cartAfterOrder.data?.itemCount === 0, `Cart automatically cleared after live order creation`);

      // 12. Customer Orders History
      console.log('\n--- 12. Customer Orders History ---');
      const resCustOrders = await fetch(`${BASE}/customer/orders`, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      const custOrders = await resCustOrders.json();
      assert(resCustOrders.status === 200 && custOrders.data?.length > 0, `GET /api/v1/customer/orders retrieved ${custOrders.data?.length} order(s) for customer`);

      // 13. Customer Profile & Saved Addresses CRUD
      console.log('\n--- 13. Customer Profile & Address CRUD ---');
      const resUnauthProfile = await fetch(`${BASE}/auth/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName: 'Hacker' })
      });
      assert(resUnauthProfile.status === 401, `Unauthenticated PUT /api/v1/auth/profile blocked with 401`);

      const resProfileUpdate = await fetch(`${BASE}/auth/profile`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ fullName: 'Updated Developer', phone: '9876543210' })
      });
      const profileUpdateData = await resProfileUpdate.json();
      assert(
        resProfileUpdate.status === 200 &&
        profileUpdateData.data?.user?.fullName === 'Updated Developer' &&
        profileUpdateData.data?.user?.phone === '9876543210',
        `PUT /api/v1/auth/profile updated name and phone`
      );

      const resAddAddr = await fetch(`${BASE}/customer/addresses`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          recipientName: 'Updated Developer',
          addressLine1: '42 Eco Avenue',
          city: 'Bengaluru',
          state: 'Karnataka',
          postalCode: '560038',
          phone: '9876543210',
          isDefault: true
        })
      });
      const addAddrData = await resAddAddr.json();
      const createdAddrId = addAddrData.data?.address?._id;
      assert(resAddAddr.status === 201 && !!createdAddrId, `POST /api/v1/customer/addresses saved address (${createdAddrId})`);

      const resEditAddr = await fetch(`${BASE}/customer/addresses/${createdAddrId}`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ city: 'Mysuru', postalCode: '570001' })
      });
      const editAddrData = await resEditAddr.json();
      assert(resEditAddr.status === 200 && editAddrData.data?.address?.city === 'Mysuru', `PUT /api/v1/customer/addresses/:id updated city to Mysuru`);

      const resDelAddr = await fetch(`${BASE}/customer/addresses/${createdAddrId}`, {
        method: 'DELETE',
        headers: authHeaders
      });
      const delAddrData = await resDelAddr.json();
      assert(resDelAddr.status === 200 && delAddrData.data?.addresses?.length === 0, `DELETE /api/v1/customer/addresses/:id removed saved address`);

      // 14. Admin Route Security & Metrics
      console.log('\n--- 14. Admin Route Protection & Metrics ---');
      const resUnauthMetrics = await fetch(`${BASE}/admin/metrics`);
      assert(resUnauthMetrics.status === 401, `Unauthenticated GET /api/v1/admin/metrics rejected with 401 (got ${resUnauthMetrics.status})`);

      const resCustMetrics = await fetch(`${BASE}/admin/metrics`, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      assert(resCustMetrics.status === 403, `Customer GET /api/v1/admin/metrics rejected with 403 (got ${resCustMetrics.status})`);

      const resAdminLogin = await fetch(`${BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@bamboohemp.com', password: 'Admin@12345' })
      });
      const adminLoginData = await resAdminLogin.json();
      const adminToken = adminLoginData.data?.token;
      assert(resAdminLogin.status === 200 && !!adminToken, 'Admin login issues valid admin JWT token');

      const resMetrics = await fetch(`${BASE}/admin/metrics`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const metrics = await resMetrics.json();
      assert(resMetrics.status === 200 && metrics.success === true, `Authenticated admin GET /api/v1/admin/metrics returns store analytics`);

      // 15. Admin Cloudinary Media Status, Upload Security & Product Image Order
      console.log('\n--- 15. Admin Cloudinary Media & Product Photo Order ---');
      const resUnauthMedia = await fetch(`${BASE}/admin/media/status`);
      assert(resUnauthMedia.status === 401, `Unauthenticated GET /api/v1/admin/media/status rejected with 401`);

      const resCustMedia = await fetch(`${BASE}/admin/media/status`, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      assert(resCustMedia.status === 403, `Customer GET /api/v1/admin/media/status rejected with 403`);

      const resAdminMedia = await fetch(`${BASE}/admin/media/status`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const adminMediaData = await resAdminMedia.json();
      assert(
        resAdminMedia.status === 200 &&
          adminMediaData.success === true &&
          typeof adminMediaData.data?.configured === 'boolean',
        `Admin GET /api/v1/admin/media/status returns Cloudinary config status (configured=${adminMediaData.data?.configured})`
      );

      const uploadForm = new FormData();
      const tinyPng = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        'base64'
      );
      uploadForm.append('images', new Blob([tinyPng], { type: 'image/png' }), 'test-pixel.png');

      const resCustUpload = await fetch(`${BASE}/admin/media/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
        body: uploadForm
      });
      assert(resCustUpload.status === 403, `Customer POST /api/v1/admin/media/upload rejected with 403`);

      const uploadFormAdmin = new FormData();
      uploadFormAdmin.append('images', new Blob([tinyPng], { type: 'image/png' }), 'test-pixel.png');
      const resAdminUpload = await fetch(`${BASE}/admin/media/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: uploadFormAdmin
      });
      const adminUploadData = await resAdminUpload.json();
      assert(
        (resAdminUpload.status === 503 && adminUploadData.error?.code === 'CLOUDINARY_NOT_CONFIGURED') ||
          (resAdminUpload.status === 201 && adminUploadData.success === true),
        `Admin POST /api/v1/admin/media/upload enforces Cloudinary readiness cleanly (status=${resAdminUpload.status})`
      );

      const resAdminProducts = await fetch(`${BASE}/admin/products`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const adminProductsData = await resAdminProducts.json();
      const targetProd = adminProductsData.data?.[0];
      assert(!!targetProd && !!(targetProd._id || targetProd.id), `GET /api/v1/admin/products returns target product for image ordering`);

      if (targetProd) {
        const prodId = targetProd._id || targetProd.id;
        const originalImages = Array.isArray(targetProd.images) ? targetProd.images : [];
        const promotedUrl = 'https://res.cloudinary.com/demo/image/upload/v1/bamboo-hemp-promoted.jpg';
        const secondaryUrl = '/images/products/heelium-men-tee-black.png';

        const resCustPatchImg = await fetch(`${BASE}/admin/products/${prodId}/images`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify({
            images: [{ url: secondaryUrl }, { url: promotedUrl }],
            primaryIndex: 1
          })
        });
        assert(resCustPatchImg.status === 403, `Customer PATCH /api/v1/admin/products/:id/images rejected with 403`);

        const resPatchImg = await fetch(`${BASE}/admin/products/${prodId}/images`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({
            images: [
              { url: secondaryUrl, altText: 'Secondary Slide' },
              { url: promotedUrl, altText: 'Promoted First Slide' }
            ],
            primaryIndex: 1
          })
        });
        const patchImgData = await resPatchImg.json();
        assert(
          resPatchImg.status === 200 &&
            patchImgData.success === true &&
            patchImgData.data?.images?.[0]?.url === promotedUrl &&
            patchImgData.data?.images?.[0]?.isPrimary === true &&
            patchImgData.data?.images?.[0]?.sortOrder === 0 &&
            patchImgData.data?.images?.[1]?.url === secondaryUrl,
          `PATCH /api/v1/admin/products/:id/images sets chosen primary photo at slide #1`
        );

        const resPublicProd = await fetch(`${BASE}/products/${targetProd.slug}`);
        const publicProdData = await resPublicProd.json();
        assert(
          resPublicProd.status === 200 &&
            publicProdData.data?.images?.[0]?.url === promotedUrl &&
            publicProdData.data?.images?.length === 2,
          `Storefront GET /api/v1/products/:slug serves promoted photo first for customer slider`
        );

        // Restore original product images cleanly
        const restorePayload =
          originalImages.length > 0
            ? originalImages.map((img, idx) => ({
                url: typeof img === 'string' ? img : img.url,
                publicId: typeof img === 'object' ? img.publicId || '' : '',
                altText: typeof img === 'object' ? img.altText || '' : '',
                isPrimary: idx === 0,
                sortOrder: idx
              }))
            : [{ url: secondaryUrl, isPrimary: true, sortOrder: 0 }];

        const resRestoreImg = await fetch(`${BASE}/admin/products/${prodId}/images`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ images: restorePayload, primaryIndex: 0 })
        });
        assert(resRestoreImg.status === 200, `Restored original product photos cleanly after test`);
      }

      // 16. Phase 1: Admin Product CRUD, Price Persistence, Publish/Archive & Stock Movement
      console.log('\n--- 16. Phase 1: Product CRUD, Publish/Archive & Stock Movement ---');
      const { Product, Variant, InventoryMovement, Coupon, StoreSettings, Order } = require('./models');
      const createdSlug = `test-bamboo-hoodie-${Date.now()}`;
      const resCreateProd = await fetch(`${BASE}/admin/products`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          name: 'Test Bamboo Hoodie',
          slug: createdSlug,
          fabricType: 'bamboo',
          categoryIds: ['bamboo-tshirts'],
          status: 'draft',
          variants: [
            { sku: `TEST-HD-${Date.now()}`, size: 'M', color: { name: 'Sage', hex: '#8FA888' }, price: 1599, mrp: 2199, inventoryCount: 15 }
          ]
        })
      });
      const createProdData = await resCreateProd.json();
      const createdProdId = createProdData.data?._id;
      const createdVarId = createProdData.data?.variants?.[0]?._id;
      assert(resCreateProd.status === 201 && !!createdProdId && !!createdVarId, `POST /api/v1/admin/products persisted Product & Variant to MongoDB (${createdProdId})`);

      const resPatchPrice = await fetch(`${BASE}/admin/products/${createdProdId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ variantPrice: 1399 })
      });
      const updatedVarDoc = await Variant.findById(createdVarId).lean();
      assert(resPatchPrice.status === 200 && updatedVarDoc?.price === 1399, `PATCH /api/v1/admin/products/:id updated Variant.price in MongoDB (₹${updatedVarDoc?.price})`);

      const resPub = await fetch(`${BASE}/admin/products/${createdProdId}/publish`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const pubDoc = await Product.findById(createdProdId).lean();
      assert(resPub.status === 200 && pubDoc?.status === 'active', `POST /api/v1/admin/products/:id/publish set MongoDB status='active'`);

      const resArch = await fetch(`${BASE}/admin/products/${createdProdId}/archive`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const archDoc = await Product.findById(createdProdId).lean();
      assert(resArch.status === 200 && archDoc?.status === 'archived', `POST /api/v1/admin/products/:id/archive set MongoDB status='archived'`);

      const resAdj = await fetch(`${BASE}/admin/inventory/adjustments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ variantId: createdVarId, changeAmount: 10, reason: 'purchase_receipt' })
      });
      const adjVarDoc = await Variant.findById(createdVarId).lean();
      const movDoc = await InventoryMovement.findOne({ variantId: createdVarId, type: 'Restock' }).lean();
      assert(resAdj.status === 200 && adjVarDoc?.inventoryCount === 25 && movDoc?.changeQuantity === 10, `POST /api/v1/admin/inventory/adjustments updated Variant (25) & created InventoryMovement`);

      // Cleanup temporary test product & variant & movement
      await InventoryMovement.deleteMany({ variantId: createdVarId });
      await Variant.deleteMany({ productId: createdProdId });
      await Product.findByIdAndDelete(createdProdId);

      // 17. Phase 2: Coupons CRUD & Store Settings
      console.log('\n--- 17. Phase 2: Coupons CRUD & Store Settings ---');
      const resUnauthCoupons = await fetch(`${BASE}/admin/coupons`);
      assert(resUnauthCoupons.status === 401, `Unauthenticated GET /api/v1/admin/coupons blocked with 401`);

      const resCustCoupons = await fetch(`${BASE}/admin/coupons`, { headers: { Authorization: `Bearer ${authToken}` } });
      assert(resCustCoupons.status === 403, `Customer GET /api/v1/admin/coupons blocked with 403`);

      const testCouponCode = `FEST${Date.now().toString().slice(-4)}`;
      const resCreateCoupon = await fetch(`${BASE}/admin/coupons`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ code: testCouponCode, type: 'fixed', value: 250, minCartValue: 1000, description: 'Test festive ₹250 off' })
      });
      const createCouponData = await resCreateCoupon.json();
      const createdCouponId = createCouponData.data?._id;
      assert(resCreateCoupon.status === 201 && createCouponData.data?.code === testCouponCode, `POST /api/v1/admin/coupons created coupon ${testCouponCode} in MongoDB`);

      const resValidateCoupon = await fetch(`${BASE}/checkout/validate-coupon`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: testCouponCode, cartTotal: 1500 })
      });
      const validateCouponData = await resValidateCoupon.json();
      assert(resValidateCoupon.status === 200 && validateCouponData.data?.discountAmount === 250, `POST /api/v1/checkout/validate-coupon calculated ₹250 discount for ${testCouponCode}`);

      const resDeactivateCoupon = await fetch(`${BASE}/admin/coupons/${createdCouponId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      assert(resDeactivateCoupon.status === 200 && (await Coupon.findById(createdCouponId).lean())?.isActive === false, `DELETE /api/v1/admin/coupons/:id soft-deactivated coupon cleanly`);
      await Coupon.findByIdAndDelete(createdCouponId);

      const origSettings = await StoreSettings.findOne({}).lean();
      const resSaveSettings = await fetch(`${BASE}/admin/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ lowStockThreshold: 7 })
      });
      const pubSettings = await (await fetch(`${BASE}/store/settings`)).json();
      assert(resSaveSettings.status === 200 && pubSettings.data?.storeName, `PUT /api/v1/admin/settings persisted StoreSettings & GET /api/v1/store/settings accessible`);
      if (origSettings) {
        await StoreSettings.findByIdAndUpdate(origSettings._id, { lowStockThreshold: origSettings.lowStockThreshold ?? 5 });
      }

      // 18. Phase 3: Customers Directory & Order Tracking
      console.log('\n--- 18. Phase 3: Customers Directory & Order Tracking ---');
      const resCustomers = await fetch(`${BASE}/admin/customers?search=${encodeURIComponent(testEmail)}`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const customersData = await resCustomers.json();
      const foundCustomer = customersData.data?.find((c) => c.email === testEmail);
      assert(resCustomers.status === 200 && !!foundCustomer && foundCustomer.orderCount >= 1, `GET /api/v1/admin/customers returns registered customer with aggregated orderCount=${foundCustomer?.orderCount}`);

      const resCustDetail = await fetch(`${BASE}/admin/customers/${foundCustomer._id}`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const custDetailData = await resCustDetail.json();
      assert(resCustDetail.status === 200 && Array.isArray(custDetailData.data?.orders) && custDetailData.data.orders.length >= 1, `GET /api/v1/admin/customers/:id returns customer profile & order history`);

      const placedOrderId = orderResult.data?._id || orderResult.data?.orderNumber;
      const resOrderProc = await fetch(`${BASE}/admin/orders/${placedOrderId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: 'Processing' })
      });
      assert(resOrderProc.status === 200, `PATCH /api/v1/admin/orders/:id/status transitioned Placed -> Processing`);

      const resTracking = await fetch(`${BASE}/admin/orders/${placedOrderId}/tracking`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          courierName: 'Delhivery Express',
          trackingNumber: 'DLV-99887766',
          trackingUrl: 'https://www.delhivery.com/track/DLV-99887766'
        })
      });
      const trackingData = await resTracking.json();
      const custOrderRes = await (await fetch(`${BASE}/customer/orders/${placedOrderId}`, { headers: { Authorization: `Bearer ${authToken}` } })).json();
      assert(
        resTracking.status === 200 &&
          trackingData.data?.orderStatus === 'Shipped' &&
          custOrderRes.data?.trackingInfo?.trackingNumber === 'DLV-99887766',
        `PATCH /api/v1/admin/orders/:id/tracking saved trackingInfo & exposed to customer view`
      );

      // 19. Phase 4: Sales & Inventory Analytics
      console.log('\n--- 19. Phase 4: Sales & Inventory Analytics ---');
      const resUnauthAna = await fetch(`${BASE}/admin/analytics`);
      assert(resUnauthAna.status === 401, `Unauthenticated GET /api/v1/admin/analytics rejected with 401`);
      const resAnalytics = await fetch(`${BASE}/admin/analytics?range=30d&granularity=daily`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const analyticsData = await resAnalytics.json();
      assert(
        resAnalytics.status === 200 &&
          typeof analyticsData.data?.kpis?.totalRevenue === 'number' &&
          Array.isArray(analyticsData.data?.revenueSeries),
        `GET /api/v1/admin/analytics returns real MongoDB aggregations`
      );

      const resInvAna = await fetch(`${BASE}/admin/inventory/analytics`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const invAnaData = await resInvAna.json();
      assert(
        resInvAna.status === 200 &&
          typeof invAnaData.data?.summary?.totalValuation === 'number' &&
          Array.isArray(invAnaData.data?.movements),
        `GET /api/v1/admin/inventory/analytics returns valuation, velocity & InventoryMovement ledger`
      );

      // 20. Phase 5: Payments & Returns Lifecycle
      console.log('\n--- 20. Phase 5: Payments & Returns Workflow ---');
      const { ReturnRequest, Payment, AdminNotification, NewsletterSubscriber, CustomerInquiry, StoreContent } = require('./models');
      const resPayments = await fetch(`${BASE}/admin/payments`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const paymentsData = await resPayments.json();
      assert(
        resPayments.status === 200 && Array.isArray(paymentsData.data) && paymentsData.gateway?.configured === false,
        `GET /api/v1/admin/payments returns payment ledger & honest gateway readiness status`
      );

      const resVerifyUnconf = await fetch(`${BASE}/payments/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: placedOrderId, gatewayOrderId: 'o1', gatewayPaymentId: 'p1', signature: 'sig' })
      });
      assert(resVerifyUnconf.status === 503, `POST /api/v1/payments/verify returns 503 honestly when Razorpay secrets are absent`);

      // Transition test order to Delivered so customer can request return
      await fetch(`${BASE}/admin/orders/${placedOrderId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: 'Delivered' })
      });

      const resReqRet = await fetch(`${BASE}/customer/orders/${placedOrderId}/return`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ reason: 'Size Exchange', customerNotes: 'Need L size' })
      });
      const reqRetData = await resReqRet.json();
      const returnId = reqRetData.data?._id;
      assert(resReqRet.status === 201 && reqRetData.data?.status === 'Requested', `POST /api/v1/customer/orders/:orderId/return created ReturnRequest (${returnId})`);

      const resRetApprove = await fetch(`${BASE}/admin/returns/${returnId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: 'Approved', adminNotes: 'Approved QA return' })
      });
      assert(resRetApprove.status === 200 && (await resRetApprove.json()).data?.status === 'Approved', `PATCH /api/v1/admin/returns/:id/status transitions Requested -> Approved`);

      // Cleanup Phase 5 test records
      await ReturnRequest.findByIdAndDelete(returnId);
      await Payment.deleteMany({ orderNumber: orderResult.data?.orderNumber });
      await Order.findOneAndDelete({ orderNumber: orderResult.data?.orderNumber });

      // 21. Phase 6: Notifications, CMS Content, Newsletter & Customer Inquiries
      console.log('\n--- 21. Phase 6: Notifications, CMS Content, Newsletter & Inquiries ---');
      const subEmail = `newsletter_${Date.now()}@bamboohemp.com`;
      const resSub = await fetch(`${BASE}/newsletter/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: subEmail, source: 'test' })
      });
      assert(resSub.status === 201, `POST /api/v1/newsletter/subscribe saved subscriber in MongoDB`);

      const resAdminSubs = await fetch(`${BASE}/admin/newsletter?search=${encodeURIComponent(subEmail)}`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const adminSubsData = await resAdminSubs.json();
      assert(resAdminSubs.status === 200 && adminSubsData.data?.length >= 1, `GET /api/v1/admin/newsletter returns subscribers`);

      const resInq = await fetch(`${BASE}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'QA Tester', email: testEmail, subject: 'Size Question', message: 'Check chest sizing' })
      });
      const inqData = await resInq.json();
      assert(resInq.status === 201 && inqData.data?._id, `POST /api/v1/contact created CustomerInquiry (${inqData.data?._id})`);

      const resNotif = await fetch(`${BASE}/admin/notifications?limit=20`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const notifData = await resNotif.json();
      assert(
        resNotif.status === 200 && Array.isArray(notifData.data?.notifications) && notifData.data.notifications.length >= 1,
        `GET /api/v1/admin/notifications recorded real events (${notifData.data?.notifications?.length} found)`
      );

      const resCmsGet = await fetch(`${BASE}/store/content`);
      const cmsOrig = (await resCmsGet.json()).data;
      const resCmsPut = await fetch(`${BASE}/admin/content`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ announcementText: cmsOrig.announcementText })
      });
      assert(resCmsPut.status === 200 && (await resCmsPut.json()).success === true, `PUT /api/v1/admin/content & GET /api/v1/store/content verified`);

      // Cleanup Phase 6 test documents
      await NewsletterSubscriber.deleteOne({ email: subEmail });
      await CustomerInquiry.findByIdAndDelete(inqData.data?._id);
      await AdminNotification.deleteMany({ resourceId: { $in: [orderResult.data?.orderNumber, String(inqData.data?._id), foundCustomer._id.toString()] } });
      if (origSettings === null) {
        await StoreContent.findOne({});
      }

      // 22. Phase 7: Bulk Category, Bulk Stock, Segmentation, GST Tax Report & Audit Filters
      console.log('\n--- 22. Phase 7: Bulk Actions, Segmentation, Tax Report & Audit Filtering ---');
      const { Category, AuditLog, User } = require('./models');
      const p7Slug = `p7-bulk-test-${Date.now()}`;
      const resP7Prod = await fetch(`${BASE}/admin/products`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          name: 'Phase7 Bulk Test Shirt',
          slug: p7Slug,
          fabricType: 'hemp',
          categoryIds: ['bamboo-tshirts'],
          status: 'draft',
          variants: [
            { sku: `P7-A-${Date.now()}`, size: 'S', color: { name: 'Ivory', hex: '#F2EFE8' }, price: 1200, mrp: 1500, inventoryCount: 10 },
            { sku: `P7-B-${Date.now()}`, size: 'M', color: { name: 'Olive', hex: '#2B5741' }, price: 1200, mrp: 1500, inventoryCount: 20 }
          ]
        })
      });
      const p7Data = await resP7Prod.json();
      const p7Id = p7Data.data?._id;
      const p7Var1 = p7Data.data?.variants?.[0]?._id;
      const p7Var2 = p7Data.data?.variants?.[1]?._id;

      const resBulkCat = await fetch(`${BASE}/admin/products/bulk-category`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ ids: [p7Id], categorySlug: 'mens-innerwear' })
      });
      const bulkCatJson = await resBulkCat.json();
      assert(resBulkCat.status === 200 && bulkCatJson.data?.updatedCount >= 1, `POST /api/v1/admin/products/bulk-category reassigned category cleanly`);

      // Test atomic pre-validation on invalid bulk stock payload
      const resBulkBad = await fetch(`${BASE}/admin/inventory/bulk-adjustments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          items: [
            { variantId: p7Var1, changeAmount: 5 },
            { variantId: 'non-existent-sku-999', changeAmount: 5 }
          ]
        })
      });
      assert(resBulkBad.status === 404 && (await Variant.findById(p7Var1).lean())?.inventoryCount === 10, `POST /api/v1/admin/inventory/bulk-adjustments pre-validates all items before writing`);

      const resBulkAdj = await fetch(`${BASE}/admin/inventory/bulk-adjustments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          reason: 'manual_correction',
          items: [
            { variantId: p7Var1, changeAmount: 5 },
            { variantId: p7Var2, changeAmount: -3 }
          ]
        })
      });
      const bulkAdjJson = await resBulkAdj.json();
      const v1After = await Variant.findById(p7Var1).lean();
      const v2After = await Variant.findById(p7Var2).lean();
      const p7MovCount = await InventoryMovement.countDocuments({ variantId: { $in: [p7Var1, p7Var2] } });
      assert(
        resBulkAdj.status === 200 &&
          bulkAdjJson.data?.adjustedCount === 2 &&
          v1After?.inventoryCount === 15 &&
          v2After?.inventoryCount === 17 &&
          p7MovCount === 2,
        `POST /api/v1/admin/inventory/bulk-adjustments adjusted 2 SKUs with individual InventoryMovement entries`
      );

      // Update product keeping only variant 1 -> variant 2 becomes isActive: false
      await fetch(`${BASE}/admin/products/${p7Id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          variants: [
            { _id: p7Var1, sku: v1After.sku, size: 'S', color: v1After.color, price: 1200, mrp: 1500, inventoryCount: 15 }
          ]
        })
      });
      const v2Deact = await Variant.findById(p7Var2).lean();
      assert(v2Deact?.isActive === false, `PATCH /api/v1/admin/products/:id deactivates omitted variants safely`);

      // Customer segmentation
      const resSegCust = await fetch(`${BASE}/admin/customers?segment=New`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const segCustJson = await resSegCust.json();
      assert(
        resSegCust.status === 200 &&
          segCustJson.segmentCounts &&
          typeof segCustJson.segmentCounts['High-Value'] === 'number',
        `GET /api/v1/admin/customers computes segmentCounts & filters by segment`
      );

      // Tax / GST Report
      const resTax = await fetch(`${BASE}/admin/reports/tax?range=all`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const taxJson = await resTax.json();
      assert(
        resTax.status === 200 &&
          typeof taxJson.data?.summary?.gstPercent === 'number' &&
          typeof taxJson.data?.summary?.totalGstCollected === 'number' &&
          Array.isArray(taxJson.data?.orders),
        `GET /api/v1/admin/reports/tax returns GST breakdown (CGST/SGST) & invoice rows`
      );

      // Filtered audit logs + immutability check
      const resAuditFilt = await fetch(`${BASE}/admin/audit-logs?action=product.bulk_category_update&resourceType=Product`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const auditFiltJson = await resAuditFilt.json();
      const resAuditDel = await fetch(`${BASE}/admin/audit-logs/any-id`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      assert(
        resAuditFilt.status === 200 &&
          auditFiltJson.data?.some((l) => l.action === 'product.bulk_category_update') &&
          resAuditDel.status === 404,
        `GET /api/v1/admin/audit-logs filters accurately & Audit Logs remain append-only`
      );

      // Cleanup Phase 7 records
      await InventoryMovement.deleteMany({ variantId: { $in: [p7Var1, p7Var2] } });
      await Variant.deleteMany({ productId: p7Id });
      await Product.findByIdAndDelete(p7Id);
      await AuditLog.deleteMany({ entityId: { $in: [String(p7Id), v1After?.sku, v2After?.sku] } });

      // 23. Phase 8: Categories CRUD, Admin Users & Roles, Extended CMS
      console.log('\n--- 23. Phase 8: Categories CRUD, Admin Users Roles & Extended CMS ---');
      const testCatSlug = `test-cat-${Date.now()}`;
      const resCatCreate = await fetch(`${BASE}/admin/categories`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ name: 'Test Hemp Travel', slug: testCatSlug, displayOrder: 99, isActive: false })
      });
      const catCreateJson = await resCatCreate.json();
      const createdCatId = catCreateJson.data?._id;
      const resCatPatch = await fetch(`${BASE}/admin/categories/${createdCatId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ name: 'Test Hemp Travel Updated', isActive: true })
      });
      const catPatchJson = await resCatPatch.json();
      assert(
        resCatCreate.status === 201 &&
          resCatPatch.status === 200 &&
          catPatchJson.data?.name === 'Test Hemp Travel Updated',
        `Categories CRUD (POST & PATCH /api/v1/admin/categories) persisted to MongoDB`
      );
      await Category.findByIdAndDelete(createdCatId);

      const resUsers = await fetch(`${BASE}/admin/users?role=admin`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const usersJson = await resUsers.json();
      const adminTokenPayload = JSON.parse(Buffer.from(adminToken.split('.')[1], 'base64').toString());
      const adminSelfId = adminTokenPayload.userId || adminTokenPayload.id || adminTokenPayload._id || usersJson.data?.[0]?._id;

      const resSelfDemote = await fetch(`${BASE}/admin/users/${adminSelfId}/role`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ role: 'customer' })
      });
      const resRolePromo = await fetch(`${BASE}/admin/users/${foundCustomer._id}/role`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ role: 'staff' })
      });
      const promoCheck = await User.findById(foundCustomer._id).lean();
      await fetch(`${BASE}/admin/users/${foundCustomer._id}/role`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ role: 'customer' })
      });
      assert(
        resUsers.status === 200 &&
          resSelfDemote.status === 400 &&
          resRolePromo.status === 200 &&
          promoCheck?.role === 'staff',
        `Admin users role management updates staff roles & blocks self-demotion (400)`
      );
      await AuditLog.deleteMany({ entityId: { $in: [String(createdCatId), foundCustomer._id.toString()] } });
      await AdminNotification.deleteMany({ resourceId: foundCustomer._id.toString() });

      // 24. Phase 9: Security Headers & Rate Limiting
      console.log('\n--- 24. Phase 9: Security Headers & Rate Limiting ---');
      assert(
        resHealth.headers.get('x-content-type-options') === 'nosniff' &&
          resHealth.headers.get('x-frame-options') === 'DENY' &&
          !resHealth.headers.get('x-powered-by') &&
          Boolean(resHealth.headers.get('x-ratelimit-limit')),
        `Security headers (nosniff, DENY, no x-powered-by, X-RateLimit-Limit) active on API responses`
      );

      // 25. Full Admin Route Access Matrix & IDOR Security Audit
      console.log('\n--- 25. Full Admin Route Access Matrix & IDOR Security Audit ---');
      const secEmail = `sec_probe_${Date.now()}@bamboohemp.com`;
      const resSecReg = await fetch(`${BASE}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName: 'Role Injection Probe', email: secEmail, password: 'Password@123', role: 'admin' })
      });
      const secRegJson = await resSecReg.json();
      const probeToken = secRegJson.data?.token;
      const probeUserId = secRegJson.data?.user?._id;
      assert(
        resSecReg.status === 201 && secRegJson.data?.user?.role === 'customer',
        `POST /api/v1/auth/register ignores injected role:'admin' and forces role:'customer'`
      );

      // Tampered JWT claiming role:'admin'
      const [hPart, , sPart] = authToken.split('.');
      const forgedPayload = Buffer.from(JSON.stringify({ userId: probeUserId, role: 'admin', email: secEmail })).toString('base64url');
      const forgedToken = `${hPart}.${forgedPayload}.${sPart}`;

      const adminGetRoutes = [
        '/admin/metrics',
        '/admin/products',
        '/admin/categories',
        '/admin/media/status',
        '/admin/inventory',
        '/admin/orders',
        '/admin/coupons',
        '/admin/customers',
        '/admin/users',
        '/admin/audit-logs',
        '/admin/settings',
        '/admin/analytics',
        '/admin/inventory/analytics',
        '/admin/reports/tax',
        '/admin/payments',
        '/admin/payments/status',
        '/admin/returns',
        '/admin/notifications',
        '/admin/content',
        '/admin/newsletter',
        '/admin/inquiries'
      ];

      let allAdminBlockedAnon = true;
      let allAdminBlockedCust = true;
      let allAdminBlockedForged = true;
      let allAdminPassValid = true;
      const matrixFailures = [];

      for (const route of adminGetRoutes) {
        const [rAnon, rCust, rForged, rAdmin] = await Promise.all([
          fetch(`${BASE}${route}`),
          fetch(`${BASE}${route}`, { headers: { Authorization: `Bearer ${probeToken}` } }),
          fetch(`${BASE}${route}`, { headers: { Authorization: `Bearer ${forgedToken}` } }),
          fetch(`${BASE}${route}`, { headers: { Authorization: `Bearer ${adminToken}` } })
        ]);
        if (rAnon.status !== 401) {
          allAdminBlockedAnon = false;
          matrixFailures.push(`anon ${route}=${rAnon.status}`);
        }
        if (rCust.status !== 403) {
          allAdminBlockedCust = false;
          matrixFailures.push(`cust ${route}=${rCust.status}`);
        }
        if (rForged.status !== 401) {
          allAdminBlockedForged = false;
          matrixFailures.push(`forged ${route}=${rForged.status}`);
        }
        if (rAdmin.status !== 200) {
          allAdminPassValid = false;
          matrixFailures.push(`admin ${route}=${rAdmin.status}`);
        }
      }

      const adminWriteChecks = [
        { method: 'POST', path: '/admin/products', body: { name: 'X' } },
        { method: 'POST', path: '/admin/products/bulk-category', body: { ids: [] } },
        { method: 'POST', path: '/admin/categories', body: { name: 'X' } },
        { method: 'POST', path: '/admin/inventory/adjustments', body: {} },
        { method: 'POST', path: '/admin/inventory/bulk-adjustments', body: {} },
        { method: 'PUT', path: '/admin/settings', body: {} },
        { method: 'PUT', path: '/admin/content', body: {} },
        { method: 'PATCH', path: `/admin/users/${probeUserId}/role`, body: { role: 'admin' } }
      ];
      for (const w of adminWriteChecks) {
        const rCustWrite = await fetch(`${BASE}${w.path}`, {
          method: w.method,
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${probeToken}` },
          body: JSON.stringify(w.body)
        });
        if (rCustWrite.status !== 403) {
          allAdminBlockedCust = false;
          matrixFailures.push(`cust ${w.method} ${w.path}=${rCustWrite.status}`);
        }
      }

      assert(
        allAdminBlockedAnon && allAdminBlockedCust && allAdminBlockedForged && allAdminPassValid,
        `All ${adminGetRoutes.length} admin GET routes & ${adminWriteChecks.length} admin write routes enforced 401/403 vs 200 (${matrixFailures.join(', ') || 'zero leaks'})`
      );

      // Customer Order IDOR checks
      const resUnauthCustOrders = await fetch(`${BASE}/customer/orders?email=customer@bamboohemp.com`);
      const anyOrder = await Order.findOne({}).lean();
      let idorBlocked = resUnauthCustOrders.status === 401;
      if (anyOrder) {
        const rIdorView = await fetch(`${BASE}/customer/orders/${anyOrder.orderNumber}`, {
          headers: { Authorization: `Bearer ${probeToken}` }
        });
        const rIdorCancel = await fetch(`${BASE}/customer/orders/${anyOrder.orderNumber}/cancel`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${probeToken}` },
          body: JSON.stringify({ reason: 'Unauthorized attempt' })
        });
        if (rIdorView.status !== 403 || rIdorCancel.status !== 403) {
          idorBlocked = false;
        }
      }
      assert(idorBlocked, `Customer order list/detail/cancel endpoints block unauthenticated email enumeration (401) and cross-user IDOR (403)`);

      await User.findByIdAndDelete(probeUserId);
      await AdminNotification.deleteMany({ resourceId: String(probeUserId) });

      // 26. Admin Upgrades: Global Search & Upgraded Notification Center
      console.log('\n--- 26. Global Search & Notification Center Upgrades ---');
      const resSearchAnon = await fetch(`${BASE}/admin/search?q=bamboo`);
      const resSearchCust = await fetch(`${BASE}/admin/search?q=bamboo`, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      const resSearchAdmin = await fetch(`${BASE}/admin/search?q=bamboo&limit=5`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const searchJson = await resSearchAdmin.json();
      const noCustomerSecrets = (searchJson.data?.customers || []).every(
        (c) => c.password === undefined && c.addresses === undefined
      );
      assert(
        resSearchAnon.status === 401 &&
          resSearchCust.status === 403 &&
          resSearchAdmin.status === 200 &&
          Array.isArray(searchJson.data?.products) &&
          searchJson.data.products.length > 0 &&
          Array.isArray(searchJson.data?.inventory) &&
          searchJson.data.inventory.length > 0 &&
          noCustomerSecrets,
        `GET /api/v1/admin/search enforces 401/403 & returns grouped Products/Inventory without leaking customer secrets`
      );

      // Notification unread-count, deduplication & PATCH read-all
      const { createAdminNotification } = require('./services/auditHelper');
      const dedupeKeyTest = `dedupe_qa_${Date.now()}`;
      await createAdminNotification({
        type: 'order_status',
        title: 'QA Order Shipped',
        message: 'Deduplication check',
        resourceType: 'Order',
        resourceId: dedupeKeyTest,
        link: '/admin/orders',
        dedupeKey: dedupeKeyTest
      });
      await createAdminNotification({
        type: 'order_status',
        title: 'QA Order Shipped Duplicate Attempt',
        message: 'Should be deduplicated',
        resourceType: 'Order',
        resourceId: dedupeKeyTest,
        link: '/admin/orders',
        dedupeKey: dedupeKeyTest
      });
      const dedupeCount = await AdminNotification.countDocuments({ dedupeKey: dedupeKeyTest });

      const resUnreadCount = await fetch(`${BASE}/admin/notifications/unread-count`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const unreadJson = await resUnreadCount.json();
      const resUnreadFilter = await fetch(`${BASE}/admin/notifications?filter=unread`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const unreadFilterJson = await resUnreadFilter.json();
      const resPatchReadAll = await fetch(`${BASE}/admin/notifications/read-all`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      assert(
        dedupeCount === 1 &&
          resUnreadCount.status === 200 &&
          typeof unreadJson.data?.unreadCount === 'number' &&
          unreadJson.data.unreadCount >= 1 &&
          resUnreadFilter.status === 200 &&
          (unreadFilterJson.data?.notifications || []).every((n) => n.isRead === false) &&
          resPatchReadAll.status === 200,
        `Notification center supports order_status type, dedupeKey idempotency, unread-count, filter=unread & PATCH read-all`
      );
      await AdminNotification.deleteMany({ dedupeKey: dedupeKeyTest });

      console.log('\n=======================================================');
      console.log(`📊 Test Summary: ${passed} passed, ${failed} failed.`);
      console.log('=======================================================');

      if (failed > 0) {
        process.exitCode = 1;
      }
    } catch (err) {
      console.error('❌ Test execution error:', err);
      process.exitCode = 1;
    } finally {
      server.close();
      process.exit();
    }
  });
}

runTests();
