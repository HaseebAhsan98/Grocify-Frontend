import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/auth-middleware';
import { db } from '@/lib/firebase-admin';
import admin from 'firebase-admin';

// GET /api/products - Get paginated products with optional search and filters
export async function GET(request: NextRequest) {
    try {
        const authResult = await verifyToken(request);
        if (authResult.error) {
            return NextResponse.json({ error: authResult.error }, { status: authResult.status });
        }

        const searchParams = request.nextUrl.searchParams;
        const limit = parseInt(searchParams.get('limit') || '12');
        const lastDocId = searchParams.get('lastDocId');
        const search = searchParams.get('search')?.trim().toLowerCase();
        const category = searchParams.get('category');
        const subCategory = searchParams.get('subCategory');
        const minPrice = searchParams.get('minPrice');
        const maxPrice = searchParams.get('maxPrice');
        const supplier = searchParams.get('supplier');

        // If search is provided, use search-specific query
        if (search && search.length >= 2) {
            return await handleSearch(search, limit, category, supplier);
        }

        // Build base query
        let query: admin.firestore.Query = db.collection('products')
            .where('status', '==', 1);

        // Apply category filter
        if (category && category !== 'all') {
            query = query.where('category', '==', category);
        }

        // Apply subCategory filter
        if (subCategory) {
            query = query.where('subCategory', '==', subCategory);
        }

        // Apply supplier filter
        if (supplier) {
            query = query.where('supplier', '==', supplier);
        }

        // Apply price filters (requires composite index)
        if (minPrice) {
            query = query.where('newPrice', '>=', parseFloat(minPrice));
        }
        if (maxPrice) {
            query = query.where('newPrice', '<=', parseFloat(maxPrice));
        }

        // Order and limit
        query = query.orderBy('createdAt', 'desc').limit(limit);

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

        // Hardcoded total count to avoid expensive query
        const totalProducts = 11457;

        return NextResponse.json({
            products,
            pagination: {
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

// Search products by name containing search term
// This fetches products and filters them server-side for partial matches
async function handleSearch(
    search: string,
    limit: number,
    category?: string | null,
    supplier?: string | null
) {
    try {
        const searchLower = search.toLowerCase();

        // Build base query - fetch a larger batch to search through
        // Limit to 200 to stay within free tier read limits
        let query: admin.firestore.Query = db.collection('products')
            .where('status', '==', 1);

        // Apply category filter if provided (reduces the set to search)
        if (category && category !== 'all') {
            query = query.where('category', '==', category);
        }

        // Apply supplier filter if provided
        if (supplier) {
            query = query.where('supplier', '==', supplier);
        }

        // Fetch products (limit to 200 for performance on free tier)
        query = query.orderBy('createdAt', 'desc').limit(200);

        const snapshot = await query.get();

        // Filter products where name contains the search term (case-insensitive)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const products = snapshot.docs
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .map((doc: any) => ({
                id: doc.id,
                ...doc.data()
            }))
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .filter((product: any) => {
                if (!product.name) return false;
                return product.name.toLowerCase().includes(searchLower);
            });

        // Return all matching products (no artificial limit since we already filtered)

        return NextResponse.json({
            products,
            pagination: {
                limit,
                total: products.length,
                hasMore: false, // Search results don't paginate for simplicity
                lastDocId: null
            },
            isSearchResult: true
        });
    } catch (error) {
        console.error('Search error:', error);
        return NextResponse.json({ error: 'Search failed' }, { status: 500 });
    }
}
