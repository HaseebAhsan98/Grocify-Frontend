import { NextResponse } from 'next/server';

// GET /api/health - Health check endpoint
export async function GET() {
    return NextResponse.json({ message: 'Grocify API is running!' });
}
