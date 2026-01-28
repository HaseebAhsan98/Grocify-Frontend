import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/auth-middleware';
import { db, admin } from '@/lib/firebase-admin';

// GET /api/lists - Get user's lists
export async function GET(request: NextRequest) {
    try {
        const authResult = await verifyToken(request);
        if (authResult.error) {
            return NextResponse.json({ error: authResult.error }, { status: authResult.status });
        }

        const userId = authResult.user!.uid;

        const listsSnapshot = await db
            .collection('users')
            .doc(userId)
            .collection('lists')
            .orderBy('createdAt', 'desc')
            .get();

        const lists = await Promise.all(
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            listsSnapshot.docs.map(async (doc: any) => {
                const listData = doc.data();

                // Get products in this list to calculate total
                const productsSnapshot = await db
                    .collection('users')
                    .doc(userId)
                    .collection('lists')
                    .doc(doc.id)
                    .collection('products')
                    .get();

                if (productsSnapshot.empty) {
                    return {
                        id: doc.id,
                        ...listData,
                        totalPrice: 0
                    };
                }

                // Fetch actual product data to get prices
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const productIds = productsSnapshot.docs.map((doc: any) => doc.id);
                const productsPromises = productIds.map(async (productId) => {
                    const productDoc = await db.collection('products').doc(productId).get();
                    return productDoc.exists ? productDoc.data() : null;
                });

                const products = (await Promise.all(productsPromises)).filter(Boolean);
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const totalPrice = products.reduce((sum: number, product: any) => sum + (product?.newPrice || 0), 0);

                return {
                    id: doc.id,
                    ...listData,
                    totalPrice
                };
            })
        );

        return NextResponse.json({ lists });
    } catch (error) {
        console.error('Get lists error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

// POST /api/lists - Create a new list
export async function POST(request: NextRequest) {
    try {
        const authResult = await verifyToken(request);
        if (authResult.error) {
            return NextResponse.json({ error: authResult.error }, { status: authResult.status });
        }

        const userId = authResult.user!.uid;
        const { name, description } = await request.json();

        if (!name || name.trim() === '') {
            return NextResponse.json({ error: 'List name is required' }, { status: 400 });
        }

        const listData = {
            name: name.trim(),
            description: description?.trim() || '',
            productCount: 0,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        };

        const listRef = await db
            .collection('users')
            .doc(userId)
            .collection('lists')
            .add(listData);

        return NextResponse.json({
            message: 'List created successfully',
            list: {
                id: listRef.id,
                ...listData
            }
        }, { status: 201 });
    } catch (error) {
        console.error('Create list error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
