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

// Search products by name prefix (efficient Firestore query)
async function handleSearch(
    search: string,
    limit: number,
    category?: string | null,
    supplier?: string | null
) {
    try {
        // Create the search end string for prefix matching
        const searchEnd = search + '\uf8ff';

        // Build search query - using lowercase name field for case-insensitive search
        // Note: This requires a 'nameLower' field in your products, or you can search 'name' directly
        let query: admin.firestore.Query = db.collection('products')
            .where('status', '==', 1)
            .orderBy('name')
            .startAt(search.charAt(0).toUpperCase() + search.slice(1))
            .endAt(search.charAt(0).toUpperCase() + search.slice(1) + '\uf8ff')
            .limit(limit);

        const snapshot = await query.get();

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let products = snapshot.docs.map((doc: any) => ({
            id: doc.id,
            ...doc.data()
        }));

        // Apply additional filters client-side since Firestore limits compound queries
        if (category && category !== 'all') {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            products = products.filter((p: any) => p.category === category);
        }
        if (supplier) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            products = products.filter((p: any) => p.supplier === supplier);
        }

        // Also search for products where name contains the search term (case variations)
        // Try additional queries for better coverage
        const additionalQueries = [
            // Lowercase start
            db.collection('products')
                .where('status', '==', 1)
                .orderBy('name')
                .startAt(search.toLowerCase())
                .endAt(search.toLowerCase() + '\uf8ff')
                .limit(limit),
            // Uppercase start
            db.collection('products')
                .where('status', '==', 1)
                .orderBy('name')
                .startAt(search.toUpperCase())
                .endAt(search.toUpperCase() + '\uf8ff')
                .limit(limit)
        ];

        const additionalSnapshots = await Promise.all(additionalQueries.map(q => q.get()));

        // Combine and deduplicate results
        const seenIds = new Set(products.map((p: { id: string }) => p.id));

        for (const additionalSnapshot of additionalSnapshots) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            additionalSnapshot.docs.forEach((doc: any) => {
                if (!seenIds.has(doc.id)) {
                    const product = { id: doc.id, ...doc.data() };
                    // Apply filters
                    if (category && category !== 'all' && product.category !== category) return;
                    if (supplier && product.supplier !== supplier) return;
                    products.push(product);
                    seenIds.add(doc.id);
                }
            });
        }

        // Limit final results
        products = products.slice(0, limit);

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
