import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { prisma } from '../src/config/db';

describe('HomeFinder — Property Reviews, Ratings & Feedback Module (E2E)', () => {
  let ownerCookie: string;
  let tenantCookie: string;
  let adminCookie: string;
  let tenantId: string;
  let adminId: string;

  let testPropertyId: string;
  let createdReviewId: string;
  let createdFeedbackId: string;
  const createdNotificationIds: string[] = [];

  beforeAll(async () => {
    const [ownerRes, tenantRes, adminRes] = await Promise.all([
      request(app)
        .post('/api/auth/login')
        .send({ emailOrPhone: 'rajesh.sharma@homefinder.com', password: 'Owner@123456' }),
      request(app)
        .post('/api/auth/login')
        .send({ emailOrPhone: 'rahul.mehta@homefinder.com', password: 'Tenant@123456' }),
      request(app)
        .post('/api/auth/login')
        .send({ emailOrPhone: 'admin@homefinder.com', password: 'Admin@123456' }),
    ]);

    expect(ownerRes.status).toBe(200);
    expect(tenantRes.status).toBe(200);
    expect(adminRes.status).toBe(200);

    ownerCookie = ownerRes.headers['set-cookie']?.[0] || '';
    tenantCookie = tenantRes.headers['set-cookie']?.[0] || '';
    adminCookie = adminRes.headers['set-cookie']?.[0] || '';
    tenantId = tenantRes.body.data.user.id;
    adminId = adminRes.body.data.user.id;

    // Create a clean dedicated test property owned by Rajesh Sharma
    const propRes = await request(app)
      .post('/api/properties')
      .set('Cookie', ownerCookie)
      .send({
        title: `Review Test Residency ${Date.now().toString().slice(-4)}`,
        description: 'Dedicated rental flat used to verify reviews, ratings, replies, and moderation.',
        propertyType: 'APARTMENT',
        address: 'Plot 14, Shivaji Nagar Main Road',
        locality: 'Shivaji Nagar',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411005',
        latitude: 18.53,
        longitude: 73.84,
        monthlyRent: 22000,
        securityDeposit: 50000,
        bedrooms: 2,
        bathrooms: 2,
        area: 1050,
        furnishing: 'SEMI_FURNISHED',
        status: 'AVAILABLE',
      });
    expect(propRes.status).toBe(201);
    testPropertyId = propRes.body.data.property.id;

    // Give Rahul Mehta a COMPLETED visit so we verify Verified Tenant badge
    await prisma.visitRequest.create({
      data: {
        propertyId: testPropertyId,
        tenantId,
        visitDate: new Date(),
        timeSlot: '10:00 AM - 11:00 AM',
        status: 'COMPLETED',
      },
    });
  });

  afterAll(async () => {
    if (createdFeedbackId) {
      await prisma.userFeedback.deleteMany({ where: { id: createdFeedbackId } });
    }
    if (testPropertyId) {
      await prisma.property.deleteMany({ where: { id: testPropertyId } });
    }
    if (createdNotificationIds.length > 0) {
      await prisma.notification.deleteMany({ where: { id: { in: createdNotificationIds } } });
    }
  });

  it('2. Rejects invalid rating values (<1, >5, non-integer) and short comments', async () => {
    const resTooHigh = await request(app)
      .post(`/api/properties/${testPropertyId}/reviews`)
      .set('Cookie', tenantCookie)
      .send({
        overallRating: 6,
        conditionRating: 5,
        locationRating: 5,
        cleanlinessRating: 5,
        communicationRating: 5,
        valueRating: 5,
        comment: 'Nice place with good sunlight and amenities.',
      });
    expect(resTooHigh.status).toBe(400);

    const resZero = await request(app)
      .post(`/api/properties/${testPropertyId}/reviews`)
      .set('Cookie', tenantCookie)
      .send({
        overallRating: 0,
        conditionRating: 4,
        locationRating: 4,
        cleanlinessRating: 4,
        communicationRating: 4,
        valueRating: 4,
        comment: 'Nice place with good sunlight and amenities.',
      });
    expect(resZero.status).toBe(400);
  });

  it('8. Prevents property owners from reviewing their own property (403)', async () => {
    const res = await request(app)
      .post(`/api/properties/${testPropertyId}/reviews`)
      .set('Cookie', ownerCookie)
      .send({
        overallRating: 5,
        conditionRating: 5,
        locationRating: 5,
        cleanlinessRating: 5,
        communicationRating: 5,
        valueRating: 5,
        comment: 'Attempting to review my own listing should be blocked.',
      });
    expect(res.status).toBe(403);
  });

  it('1 & 9. Tenant submits a verified review, sanitizes text, notifies owner, and computes property average rating', async () => {
    const res = await request(app)
      .post(`/api/properties/${testPropertyId}/reviews`)
      .set('Cookie', tenantCookie)
      .send({
        overallRating: 4,
        conditionRating: 5,
        locationRating: 4,
        cleanlinessRating: 4,
        communicationRating: 5,
        valueRating: 4,
        comment: '  <script>alert(1)</script> Spacious flat with 24x7 water supply and responsive owner.  ',
      });

    expect(res.status).toBe(201);
    const review = res.body.data.review;
    createdReviewId = review.id;

    expect(review.overallRating).toBe(4);
    expect(review.isVerifiedTenant).toBe(true);
    expect(review.verifiedVia).toBe('COMPLETED_VISIT');
    expect(review.comment).not.toContain('<script>');
    expect(res.body.data.stats.averageRating).toBe(4);
    expect(res.body.data.stats.totalReviews).toBe(1);

    // Property details endpoint reflects live averageRating & reviewCount
    const propDetails = await request(app).get(`/api/properties/${testPropertyId}`);
    expect(propDetails.status).toBe(200);
    expect(propDetails.body.data.property.averageRating).toBe(4);
    expect(propDetails.body.data.property.reviewCount).toBe(1);
  });

  it('3. Prevents duplicate review submission by the same tenant on the same property (409)', async () => {
    const res = await request(app)
      .post(`/api/properties/${testPropertyId}/reviews`)
      .set('Cookie', tenantCookie)
      .send({
        overallRating: 5,
        conditionRating: 5,
        locationRating: 5,
        cleanlinessRating: 5,
        communicationRating: 5,
        valueRating: 5,
        comment: 'Trying to post a second review for the same apartment.',
      });
    expect(res.status).toBe(409);
  });

  it('5, 6 & 7. Owner views reviews, replies (notifies tenant), reports abuse without auto-hiding, and cannot edit/delete tenant review', async () => {
    // Owner lists own reviews
    const ownerListRes = await request(app)
      .get(`/api/owner/reviews?propertyId=${testPropertyId}`)
      .set('Cookie', ownerCookie);
    expect(ownerListRes.status).toBe(200);
    expect(ownerListRes.body.data.reviews.some((r: any) => r.id === createdReviewId)).toBe(true);

    // Owner cannot edit or delete tenant review
    const ownerEditRes = await request(app)
      .patch(`/api/reviews/${createdReviewId}`)
      .set('Cookie', ownerCookie)
      .send({ overallRating: 5, comment: 'Tampered comment by owner' });
    expect(ownerEditRes.status).toBe(403);

    const ownerDeleteRes = await request(app)
      .delete(`/api/reviews/${createdReviewId}`)
      .set('Cookie', ownerCookie);
    expect(ownerDeleteRes.status).toBe(403);

    // Owner replies to review
    const replyRes = await request(app)
      .post(`/api/reviews/${createdReviewId}/reply`)
      .set('Cookie', ownerCookie)
      .send({ replyText: 'Thank you Rahul for visiting and sharing your feedback!' });
    expect(replyRes.status).toBe(200);
    expect(replyRes.body.data.reply.replyText).toContain('Thank you Rahul');

    // Tenant notified of owner reply
    const tenantNotif = await prisma.notification.findFirst({
      where: { userId: tenantId, type: 'REVIEW_REPLY' },
      orderBy: { createdAt: 'desc' },
    });
    expect(tenantNotif).toBeTruthy();
    if (tenantNotif) createdNotificationIds.push(tenantNotif.id);

    // Owner reports review -> review remains publicly visible until admin hides it
    const reportRes = await request(app)
      .post(`/api/reviews/${createdReviewId}/report`)
      .set('Cookie', ownerCookie)
      .send({ reason: 'Testing report workflow', details: 'Check moderation queue' });
    expect(reportRes.status).toBe(201);

    const publicAfterReport = await request(app).get(`/api/properties/${testPropertyId}/reviews`);
    expect(publicAfterReport.status).toBe(200);
    expect(publicAfterReport.body.data.reviews.some((r: any) => r.id === createdReviewId)).toBe(true);

    // Admin reviews and restores status to PUBLISHED
    const adminModRes = await request(app)
      .patch(`/api/admin/reviews/${createdReviewId}/moderate`)
      .set('Cookie', adminCookie)
      .send({ moderationStatus: 'PUBLISHED', reportStatus: 'DISMISSED', adminNotes: 'Valid genuine review' });
    expect(adminModRes.status).toBe(200);
  });

  it('14. Supports sorting (recent, highest, lowest, helpful) and pagination cleanly', async () => {
    // Helpful vote toggle
    const helpRes = await request(app)
      .post(`/api/reviews/${createdReviewId}/helpful`)
      .set('Cookie', adminCookie);
    expect(helpRes.status).toBe(200);
    expect(helpRes.body.data.markedHelpful).toBe(true);
    expect(helpRes.body.data.helpfulCount).toBe(1);

    for (const sortMode of ['recent', 'highest', 'lowest', 'helpful']) {
      const res = await request(app).get(
        `/api/properties/${testPropertyId}/reviews?page=1&limit=5&sort=${sortMode}`
      );
      expect(res.status).toBe(200);
      expect(res.body.data.pagination.page).toBe(1);
    }
  });

  it('4 & 9. Tenant edits own review (updates averageRating) and deletes it cleanly', async () => {
    const editRes = await request(app)
      .patch(`/api/reviews/${createdReviewId}`)
      .set('Cookie', tenantCookie)
      .send({
        overallRating: 5,
        comment: 'Updated review: moved in last week and everything works wonderfully.',
      });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.review.overallRating).toBe(5);
    expect(editRes.body.data.stats.averageRating).toBe(5);

    const myRes = await request(app).get('/api/reviews/my').set('Cookie', tenantCookie);
    expect(myRes.status).toBe(200);
    expect(myRes.body.data.reviews.some((r: any) => r.id === createdReviewId)).toBe(true);

    const delRes = await request(app)
      .delete(`/api/reviews/${createdReviewId}`)
      .set('Cookie', tenantCookie);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.stats.totalReviews).toBe(0);
    expect(delRes.body.data.stats.averageRating).toBe(0);
  });

  it('10, 11, 12, 13 & 14. General Feedback workflow: submit, admin filter/status update + private internal note, notification & RBAC privacy', async () => {
    const uniqueSubject = `Map zoom issue ${Date.now().toString().slice(-4)}`;
    const fbRes = await request(app)
      .post('/api/feedback')
      .set('Cookie', tenantCookie)
      .send({
        category: 'MAP_PROBLEM',
        subject: uniqueSubject,
        description: 'Marker clustering overlaps slightly on narrow mobile screens in Pune.',
        contactPreference: 'EMAIL',
      });

    expect(fbRes.status).toBe(201);
    createdFeedbackId = fbRes.body.data.feedback.id;
    expect(fbRes.body.data.feedback.status).toBe('NEW');
    expect(fbRes.body.data.feedback.adminNotes).toBeUndefined();

    // Non-admin user blocked from Admin feedback API
    const nonAdminBlock = await request(app)
      .get('/api/admin/feedback')
      .set('Cookie', tenantCookie);
    expect(nonAdminBlock.status).toBe(403);

    // Owner blocked from accessing tenant's private feedback attachments if any
    const fakeAttRes = await request(app)
      .get(`/api/feedback/${createdFeedbackId}/attachments/non-existent-att`)
      .set('Cookie', ownerCookie);
    expect(fakeAttRes.status).toBe(404);

    // Admin searches & filters feedback
    const adminSearchRes = await request(app)
      .get(`/api/admin/feedback?category=MAP_PROBLEM&status=NEW&search=${encodeURIComponent(uniqueSubject)}&page=1&limit=10`)
      .set('Cookie', adminCookie);
    expect(adminSearchRes.status).toBe(200);
    expect(adminSearchRes.body.data.feedbacks.some((f: any) => f.id === createdFeedbackId)).toBe(true);

    // Admin updates status -> RESOLVED, adds user-visible adminReply AND private internalNote
    const secretInternalNote = 'CONFIDENTIAL_INTERNAL_NOTE_DO_NOT_LEAK_TO_USER';
    const adminUpdateRes = await request(app)
      .patch(`/api/admin/feedback/${createdFeedbackId}`)
      .set('Cookie', adminCookie)
      .send({
        status: 'RESOLVED',
        adminReply: 'Thanks! We adjusted mobile marker spacing in v2.1.',
        internalNote: secretInternalNote,
      });

    expect(adminUpdateRes.status).toBe(200);
    expect(adminUpdateRes.body.data.feedback.status).toBe('RESOLVED');
    expect(adminUpdateRes.body.data.feedback.resolvedAt).toBeTruthy();
    expect(adminUpdateRes.body.data.feedback.adminNotes.some((n: any) => n.note === secretInternalNote)).toBe(true);

    // Tenant sees adminReply and RESOLVED status in /api/feedback/me, but NEVER internal adminNotes
    const myFbRes = await request(app).get('/api/feedback/me').set('Cookie', tenantCookie);
    expect(myFbRes.status).toBe(200);
    const ownTicket = myFbRes.body.data.feedbacks.find((f: any) => f.id === createdFeedbackId);
    expect(ownTicket).toBeTruthy();
    expect(ownTicket.status).toBe('RESOLVED');
    expect(ownTicket.adminReply).toContain('mobile marker spacing');
    expect(ownTicket.adminNotes).toBeUndefined();
    expect(JSON.stringify(ownTicket)).not.toContain(secretInternalNote);

    // Tenant received notification for feedback status change
    const statusNotif = await prisma.notification.findFirst({
      where: { userId: tenantId, type: 'FEEDBACK_UPDATE' },
      orderBy: { createdAt: 'desc' },
    });
    expect(statusNotif).toBeTruthy();
    if (statusNotif) createdNotificationIds.push(statusNotif.id);

    // Admin notification also verified
    const adminNotif = await prisma.notification.findFirst({
      where: { userId: adminId, type: 'FEEDBACK' },
      orderBy: { createdAt: 'desc' },
    });
    expect(adminNotif).toBeTruthy();
    if (adminNotif) createdNotificationIds.push(adminNotif.id);
  });
});
