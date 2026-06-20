import Razorpay from 'razorpay';
import { NextResponse } from 'next/server';

// ⚡ This forces Next.js NOT to cache this file
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  console.log("🔥 API ROUTE HIT! Checking setup...");

  const key_id = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const key_secret = process.env.RAZORPAY_KEY_SECRET;

  console.log("🔑 Key ID exists:", !!key_id);
  console.log("🔑 Key Secret exists:", !!key_secret);

  if (!key_id || !key_secret) {
    console.log("❌ ERROR: Next.js cannot see your .env.local file!");
    return NextResponse.json({ error: "Backend cannot see API keys" }, { status: 500 });
  }

  try {
    const razorpay = new Razorpay({ key_id, key_secret });
    const body = await req.json();
    
    console.log("🛒 Amount received from website: ₹" + body.amount);

    const options = {
      amount: Math.round(body.amount * 100), // Razorpay requires paise
      currency: 'INR',
      receipt: 'rcpt_' + Date.now(),
    };

    console.log("🚀 Sending this exact data to Razorpay:", options);
    
    const order = await razorpay.orders.create(options);
    
    console.log("✅ SUCCESS! Razorpay Order ID:", order.id);
    return NextResponse.json(order);
    
  } catch (error: any) {
    console.log("🚨 CRASH: RAZORPAY REJECTED THE REQUEST!");
    console.log(error); // ⚡ THIS IS THE MAGIC LINE
    return NextResponse.json({ 
      error: error.error?.description || error.message || "Look at your VS Code Terminal for the real error" 
    }, { status: 500 });
  }
}