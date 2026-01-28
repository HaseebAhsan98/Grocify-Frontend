import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/auth-middleware';
import { db, admin } from '@/lib/firebase-admin';

// POST /api/stores/[id]/follow - Follow/Unfollow a store
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const authResult = await verifyToken(request);
        if (authResult.error) {
            return NextResponse.json({ error: authResult.error }, { status: authResult.status });
        }

        const { id: storeId } = await params;
        const userId = authResult.user!.uid;
        const { follow } = await request.json();

        const storeDoc = await db.collection('stores').doc(storeId).get();

        if (!storeDoc.exists) {
            return NextResponse.json({ error: 'Store not found' }, { status: 404 });
        }

        const followedStoreRef = db
            .collection('users')
            .doc(userId)
            .collection('followedStores')
            .doc(storeId);

        if (follow) {
            // Follow the store
            await followedStoreRef.set({
                storeId,
                followedAt: admin.firestore.FieldValue.serverTimestamp(),
            });

            // Increment followers count
            await db.collection('stores').doc(storeId).update({
                followers: admin.firestore.FieldValue.increment(1),
            });
        } else {
            // Unfollow the store
            await followedStoreRef.delete();

            // Decrement followers count
            await db.collection('stores').doc(storeId).update({
                followers: admin.firestore.FieldValue.increment(-1),
            });
        }

        // Get updated store data
        const updatedStore = await db.collection('stores').doc(storeId).get();
        const storeData = updatedStore.data();

        return NextResponse.json({
            message: follow ? 'Store followed successfully' : 'Store unfollowed successfully',
            isFollowing: follow,
            followers: storeData?.followers || 0,
        });
    } catch (error) {
        console.error('Follow store error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
