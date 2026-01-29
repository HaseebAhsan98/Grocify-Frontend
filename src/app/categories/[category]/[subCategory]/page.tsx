'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/components/Layout';
import { AddToList } from '@/components/AddToList';
import Image from 'next/image';
import Link from 'next/link';

interface Product {
    id: string;
    name: string;
    imageUrl: string;
    newPrice: number;
    oldPrice: number;
    quantity: string;
    category: string;
    subCategory: string;
    discount: number;
    supplier: string;
    createdAt: Date | { toDate: () => Date };
    url: string;
}

interface PaginationInfo {
    limit: number;
    total: number;
    hasMore: boolean;
    lastDocId: string | null;
}

export default function SubCategoryProductsPage() {
    const params = useParams();
    const router = useRouter();
    const category = decodeURIComponent(params.category as string);
    const subCategory = decodeURIComponent(params.subCategory as string);

    const [products, setProducts] = useState<Product[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState('');
    const [pagination, setPagination] = useState<PaginationInfo>({
        limit: 20,
        total: 0,
        hasMore: false,
        lastDocId: null
    });

    const { user } = useAuth();

    const fetchProducts = useCallback(async (isLoadMore = false) => {
        if (!user) return;

        try {
            if (isLoadMore) {
                setLoadingMore(true);
            } else {
                setLoading(true);
            }

            const token = await user.getIdToken();
            const queryParams = new URLSearchParams({
                limit: pagination.limit.toString(),
                category: category,
                subCategory: subCategory,
            });

            if (isLoadMore && pagination.lastDocId) {
                queryParams.append('lastDocId', pagination.lastDocId);
            }

            const response = await fetch(`/api/products?${queryParams}`, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                },
            });

            if (!response.ok) {
                throw new Error('Failed to fetch products');
            }

            const data = await response.json();

            if (isLoadMore) {
                setProducts(prev => [...prev, ...data.products]);
            } else {
                setProducts(data.products);
            }

            setPagination(data.pagination);
        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : 'Failed to load products';
            setError(errorMessage);
        } finally {
            setLoading(false);
            setLoadingMore(false);
        }
    }, [user, category, subCategory, pagination.limit, pagination.lastDocId]);

    useEffect(() => {
        fetchProducts();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user, category, subCategory]);

    const handleLoadMore = () => {
        if (!loadingMore && pagination.hasMore) {
            fetchProducts(true);
        }
    };

    return (
        <ProtectedRoute>
            <AppLayout>
                <div>
                    {/* Breadcrumb */}
                    <nav className="mb-4">
                        <ol className="flex items-center space-x-2 text-sm">
                            <li>
                                <Link href="/categories" className="text-green-600 hover:text-green-700">
                                    Categories
                                </Link>
                            </li>
                            <li className="text-gray-400">/</li>
                            <li>
                                <span className="text-gray-600">{category}</span>
                            </li>
                            <li className="text-gray-400">/</li>
                            <li>
                                <span className="text-gray-900 font-medium">{subCategory}</span>
                            </li>
                        </ol>
                    </nav>

                    {/* Header */}
                    <div className="mb-6 flex items-center justify-between">
                        <div>
                            <h1 className="text-2xl font-bold text-gray-900">{subCategory}</h1>
                            <p className="mt-1 text-sm text-gray-500">
                                {category} • {products.length} products
                            </p>
                        </div>
                        <button
                            onClick={() => router.back()}
                            className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-900 flex items-center"
                        >
                            <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                            </svg>
                            Back
                        </button>
                    </div>

                    {loading ? (
                        <div className="flex items-center justify-center h-64">
                            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-500"></div>
                        </div>
                    ) : error ? (
                        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
                            {error}
                        </div>
                    ) : products.length === 0 ? (
                        <div className="text-center py-12">
                            <svg
                                className="mx-auto h-12 w-12 text-gray-400"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4"
                                />
                            </svg>
                            <h3 className="mt-2 text-sm font-medium text-gray-900">No products found</h3>
                            <p className="mt-1 text-sm text-gray-500">
                                No products available in this subcategory.
                            </p>
                            <Link
                                href="/categories"
                                className="mt-4 inline-flex items-center text-green-600 hover:text-green-700 font-medium"
                            >
                                <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                                </svg>
                                Browse other categories
                            </Link>
                        </div>
                    ) : (
                        <>
                            {/* Products Grid */}
                            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                                {products.map((product) => (
                                    <div
                                        key={product.id}
                                        className="bg-white overflow-hidden shadow rounded-lg hover:shadow-lg transition-shadow duration-300"
                                    >
                                        <div className="relative h-40 bg-gray-100">
                                            <Image
                                                src={product.imageUrl}
                                                alt={product.name}
                                                fill
                                                className="object-contain p-2"
                                            />
                                            {product.discount > 0 && (
                                                <div className="absolute top-2 right-2 bg-red-500 text-white px-2 py-1 rounded-full text-xs font-semibold">
                                                    -{product.discount}%
                                                </div>
                                            )}
                                        </div>
                                        <div className="p-3">
                                            <h3 className="text-sm font-medium text-gray-900 mb-1 line-clamp-2 h-10">
                                                {product.name}
                                            </h3>
                                            <p className="text-xs text-gray-500 mb-2">{product.quantity}</p>
                                            <div className="flex items-baseline space-x-2">
                                                <span className="text-lg font-bold text-green-600">
                                                    Rs. {product.newPrice}
                                                </span>
                                                {product.oldPrice > 0 && (
                                                    <span className="text-sm text-gray-400 line-through">
                                                        Rs. {product.oldPrice}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="mt-2">
                                                <span className="text-xs text-gray-500">{product.supplier}</span>
                                            </div>
                                            {product.url && (
                                                <div className="mt-3">
                                                    <a
                                                        href={product.url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="w-full bg-green-600 text-white text-xs font-medium py-2 px-3 rounded-md hover:bg-green-700 transition-colors flex items-center justify-center mb-2"
                                                    >
                                                        <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                                        </svg>
                                                        Visit Site
                                                    </a>
                                                    <AddToList product={product} />
                                                </div>
                                            )}
                                            {!product.url && (
                                                <div className="mt-3">
                                                    <AddToList product={product} />
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Load More Button */}
                            {pagination.hasMore && (
                                <div className="mt-8 text-center">
                                    <button
                                        onClick={handleLoadMore}
                                        disabled={loadingMore}
                                        className="px-6 py-3 bg-green-600 text-white rounded-md font-medium hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                    >
                                        {loadingMore ? (
                                            <div className="flex items-center">
                                                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                                                Loading...
                                            </div>
                                        ) : (
                                            'Load More Products'
                                        )}
                                    </button>
                                </div>
                            )}

                            {/* Products Count */}
                            <div className="mt-6 text-center text-sm text-gray-500">
                                Showing {products.length} products
                            </div>
                        </>
                    )}
                </div>
            </AppLayout>
        </ProtectedRoute>
    );
}
