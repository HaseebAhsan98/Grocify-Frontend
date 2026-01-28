import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/auth-middleware';
import { db } from '@/lib/firebase-admin';

interface WhereCondition {
    field: string;
    operator: string;
    value: unknown;
}

interface OrderByCondition {
    field: string;
    direction: 'asc' | 'desc';
}

interface Query {
    where?: WhereCondition[];
    orderBy?: OrderByCondition[];
    limit?: number;
    startAfter?: string;
}

interface Product {
    id: string;
    name?: string;
    [key: string]: unknown;
}

// POST /api/chatbot/execute - Execute Firebase query
export async function POST(request: NextRequest) {
    try {
        const authResult = await verifyToken(request);
        if (authResult.error) {
            return NextResponse.json({ error: authResult.error }, { status: authResult.status });
        }

        const { query, collection } = await request.json() as { query: Query; collection: string };

        if (!query || !collection) {
            return NextResponse.json({ error: 'Query and collection are required' }, { status: 400 });
        }

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let firestoreQuery: any = db.collection(collection);

        // Apply query conditions
        if (query.where) {
            query.where.forEach((condition: WhereCondition) => {
                // Validate field path
                if (!condition.field || typeof condition.field !== 'string') {
                    throw new Error(`Invalid field path: ${condition.field}`);
                }
                // Validate operator
                const validOperators = ['==', '!=', '<', '<=', '>', '>=', 'in', 'not-in', 'array-contains', 'array-contains-any'];
                if (!validOperators.includes(condition.operator)) {
                    throw new Error(`Invalid operator: ${condition.operator}`);
                }
                firestoreQuery = firestoreQuery.where(condition.field, condition.operator, condition.value);
            });
        }

        if (query.orderBy) {
            query.orderBy.forEach((order: OrderByCondition) => {
                firestoreQuery = firestoreQuery.orderBy(order.field, order.direction);
            });
        }

        if (query.limit) {
            firestoreQuery = firestoreQuery.limit(query.limit);
        }

        if (query.startAfter) {
            const lastDoc = await db.collection(collection).doc(query.startAfter).get();
            if (lastDoc.exists) {
                firestoreQuery = firestoreQuery.startAfter(lastDoc);
            }
        }

        const snapshot = await firestoreQuery.get();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let results: Product[] = snapshot.docs.map((doc: any) => ({
            id: doc.id,
            ...doc.data()
        }));

        // If no results and we have text-based queries, try a broader search
        if (results.length === 0 && query.where) {
            const textFields = query.where.filter((condition: WhereCondition) =>
                condition.field === 'name' && (condition.operator === '>=' || condition.operator === '<=')
            );

            if (textFields.length > 0) {
                console.log('No results found, trying broader search...');
                // Try a simpler approach - get all products and filter in memory
                const allProductsSnapshot = await db.collection(collection).limit(100).get();
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const allProducts: Product[] = allProductsSnapshot.docs.map((doc: any) => ({
                    id: doc.id,
                    ...doc.data()
                }));

                // Filter products that contain the search term
                const searchTerm = String(textFields[0].value).toLowerCase();
                results = allProducts.filter((product: Product) =>
                    product.name && product.name.toLowerCase().includes(searchTerm)
                );
            }
        }

        return NextResponse.json({
            results,
            count: results.length,
            hasMore: results.length === (query.limit || 0)
        });

    } catch (error) {
        console.error('Query execution error:', error);
        return NextResponse.json({
            error: 'Failed to execute query',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}
