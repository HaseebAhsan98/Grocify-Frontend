import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/auth-middleware';
import OpenAI from 'openai';

// Initialize OpenAI client - will be set when first request comes in
let openai: OpenAI | null = null;

const initializeOpenAI = () => {
    if (!openai && process.env.OPENAI_API_KEY) {
        openai = new OpenAI({
            apiKey: process.env.OPENAI_API_KEY,
        });
        console.log('OpenAI client initialized successfully');
    }
};

// POST /api/chatbot/chat - Chat with AI to generate Firebase queries
export async function POST(request: NextRequest) {
    try {
        const authResult = await verifyToken(request);
        if (authResult.error) {
            return NextResponse.json({ error: authResult.error }, { status: authResult.status });
        }

        const { message } = await request.json();

        if (!message || typeof message !== 'string') {
            return NextResponse.json({ error: 'Message is required' }, { status: 400 });
        }

        // Initialize OpenAI if not already done
        initializeOpenAI();

        // Check if OpenAI is available
        if (!openai) {
            return NextResponse.json({
                error: 'Chatbot service is not available. Please configure OpenAI API key.'
            }, { status: 503 });
        }

        // System prompt to guide the AI in generating Firebase queries
        const systemPrompt = `You are a Firebase query generator for a grocery comparison app called Grocify. 
    
Your task is to convert user queries about grocery products into Firebase Firestore queries.

Available collections and their structure:
- products: { id, name, imageUrl, newPrice, oldPrice, quantity, category, subCategory, discount, supplier, status, createdAt, url }
- stores: { id, name, imageUrl, followers, status }
- users: { uid, name, email, createdAt, role }

Available query operations:
- where(field, operator, value) - for filtering
- orderBy(field, direction) - for sorting
- limit(number) - for pagination
- startAfter(doc) - for pagination

Common operators: ==, !=, <, <=, >, >=, in, not-in, array-contains, array-contains-any

Examples of user queries and expected Firebase queries:
- "Show me breakfast products" → {"where": [{"field": "category", "operator": "==", "value": "Breakfast"}]}
- "Find products under 100 rupees" → {"where": [{"field": "newPrice", "operator": "<", "value": 100}]}
- "Show products from Diamond store" → {"where": [{"field": "supplier", "operator": "==", "value": "Diamond"}]}
- "Find products with discount" → {"where": [{"field": "discount", "operator": ">", "value": 0}]}
- "Show cheapest products first" → {"orderBy": [{"field": "newPrice", "direction": "asc"}]}
- "Find products in Breakfast or Dairy category" → {"where": [{"field": "category", "operator": "in", "value": ["Breakfast", "Dairy"]}]}
- "I want to buy honey" → {"where": [{"field": "name", "operator": ">=", "value": "Honey"}, {"field": "name", "operator": "<=", "value": "Honey\\uf8ff"}]}
- "Find honey 1 kg" → {"where": [{"field": "name", "operator": ">=", "value": "Honey"}, {"field": "name", "operator": "<=", "value": "Honey\\uf8ff"}, {"field": "quantity", "operator": ">=", "value": "1 kg"}, {"field": "quantity", "operator": "<=", "value": "1 kg\\uf8ff"}]}

Note: For text searches, use range queries with >= and <= operators for partial matching.
IMPORTANT: Product names are usually longer and descriptive. When users search for specific products, use partial matching:
- For "honey" search: look for products where name contains "honey" (case-insensitive)
- For "1 kg" search: look for products where quantity contains "1 kg" or "1kg"
- Combine multiple conditions when user mentions both product type and quantity

For partial text matching, use range queries with >= and <= operators with \\uf8ff suffix.

Always return a JSON object with:
{
  "query": "the Firebase query object",
  "collection": "products|stores|users",
  "explanation": "brief explanation of what the query does"
}

If the query is unclear or not related to grocery products, return:
{
  "error": "I can only help with grocery product queries. Please ask about products, stores, prices, categories, etc."
}`;

        // Generate Firebase query using OpenAI
        const completion = await openai.chat.completions.create({
            model: "gpt-3.5-turbo",
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: message }
            ],
            temperature: 0.3,
            max_tokens: 500,
        });

        const aiResponse = completion.choices[0]?.message?.content;

        if (!aiResponse) {
            return NextResponse.json({ error: 'Failed to generate response' }, { status: 500 });
        }

        try {
            const parsedResponse = JSON.parse(aiResponse);

            // If there's an error in the AI response, return it
            if (parsedResponse.error) {
                return NextResponse.json({
                    type: 'error',
                    message: parsedResponse.error,
                    query: null
                });
            }

            // Return the generated query
            return NextResponse.json({
                type: 'query',
                message: `I'll help you find: ${parsedResponse.explanation}`,
                query: parsedResponse.query,
                collection: parsedResponse.collection,
                explanation: parsedResponse.explanation
            });

        } catch {
            // If JSON parsing fails, return the raw response
            return NextResponse.json({
                type: 'message',
                message: aiResponse,
                query: null
            });
        }

    } catch (error) {
        console.error('Chatbot error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
