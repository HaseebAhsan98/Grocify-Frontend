import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/auth-middleware';
import { db } from '@/lib/firebase-admin';

// GET /api/products - Get paginated products
export async function GET(request: NextRequest) {
    try {
        const authResult = await verifyToken(request);
        if (authResult.error) {
            return NextResponse.json({ error: authResult.error }, { status: authResult.status });
        }

        const searchParams = request.nextUrl.searchParams;
        const page = parseInt(searchParams.get('page') || '1');
        const limit = parseInt(searchParams.get('limit') || '12');
        const lastDocId = searchParams.get('lastDocId');

        let query = db.collection('products')
            .where('status', '==', 1) // Only active products
            .orderBy('createdAt', 'desc')
            .limit(limit);

        // If we have a lastDocId, start after that document
        if (lastDocId) {
            const lastDoc = await db.collection('products').doc(lastDocId).get();
            if (lastDoc.exists) {
                query = query.startAfter(lastDoc);
            }
        }

        const snapshot = await query.get();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const products = snapshot.docs.map((doc: any) => ({
            id: doc.id,
            ...doc.data()
        }));

        // Get total count for pagination info
        const totalSnapshot = await db.collection('products').where('status', '==', 1).get();
        const totalProducts = totalSnapshot.size;

        return NextResponse.json({
            products,
            pagination: {
                page,
                limit,
                total: totalProducts,
                hasMore: snapshot.docs.length === limit,
                lastDocId: snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1].id : null
            }
        });
    } catch (error) {
        console.error('Get products error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
