// Force trigger redeploy
"use client";

import { useEffect, useState } from 'react';
import { supabase } from '../utils/supabase';

declare global {
  interface Window {
    Razorpay: any;
  }
}

const DELIVERY_ZONES: Record<string, number> = {
  '390010': 25, // Makarpura (Hub) -> ₹25 Base Fee
  '390011': 33, // Manjalpur -> ₹25 Base + ₹8 (1km)
  '390014': 41, // Tarsali -> ₹25 Base + ₹16 (2km)
  '390009': 49, // Makarpura GIDC -> ₹25 Base + ₹24 (3km)
};

export default function Home() {
  const [products, setProducts] = useState<any[]>([]);
  const [cart, setCart] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState('Grocery');
  
  const [searchQuery, setSearchQuery] = useState('');

  // Checkout & UI States
  const [showCheckout, setShowCheckout] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState(false);
  
  const [formData, setFormData] = useState({ name: '', phone: '', address: '', pincode: '' });
  const [pincodeError, setPincodeError] = useState(false);
  
  // Payment & Delivery States
  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deliveryFee, setDeliveryFee] = useState(0); 

  useEffect(() => {
    async function fetchProducts() {
      const { data } = await supabase.from('master_products').select('*');
      if (data) setProducts(data);
    }
    fetchProducts();
    loadRazorpayScript(); 
  }, []);

  // Auto-calculate fee when pincode changes
  useEffect(() => {
    if (formData.pincode.length === 6) {
      if (DELIVERY_ZONES[formData.pincode]) {
        setDeliveryFee(DELIVERY_ZONES[formData.pincode]);
        setPincodeError(false);
      } else {
        setDeliveryFee(0);
        setPincodeError(true);
      }
    } else {
      setDeliveryFee(0);
      setPincodeError(false);
    }
  }, [formData.pincode]);

  // Auto-close checkout if cart becomes empty during editing
  useEffect(() => {
    if (cart.length === 0 && showCheckout) {
      setShowCheckout(false);
      setIsSubmitting(false);
    }
  }, [cart, showCheckout]);

  const loadRazorpayScript = () => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    document.body.appendChild(script);
  };

  const addToCart = (product: any, dates?: string[]) => {
    setCart(prevCart => {
      let newCart = [...prevCart];
      const datesToAdd = dates && dates.length > 0 ? dates : [undefined];

      datesToAdd.forEach(d => {
        const existingItem = newCart.find(item => item.id === product.id && item.date === d);
        if (existingItem) {
          newCart = newCart.map(item => (item.id === product.id && item.date === d) ? { ...item, quantity: item.quantity + 1 } : item);
        } else {
          newCart.push({ ...product, quantity: 1, date: d });
        }
      });
      return newCart;
    });
  };

  const removeFromCart = (productId: any, dates?: string[]) => {
    setCart(prevCart => {
      let newCart = [...prevCart];
      const datesToRemove = dates && dates.length > 0 ? dates : [undefined];

      datesToRemove.forEach(d => {
        const existingItem = newCart.find(item => item.id === productId && item.date === d);
        if (existingItem && existingItem.quantity > 1) {
          newCart = newCart.map(item => (item.id === productId && item.date === d) ? { ...item, quantity: item.quantity - 1 } : item);
        } else {
          newCart = newCart.filter(item => !(item.id === productId && item.date === d));
        }
      });
      return newCart;
    });
  };

  const cartItemCount = cart.reduce((total, item) => total + item.quantity, 0);
  const cartTotal = cart.reduce((total, item) => total + (item.your_selling_price * item.quantity), 0);
  const finalAmountToPay = cartTotal + deliveryFee;

  const isFormValid = formData.name.trim() !== '' && 
                      formData.phone.length === 10 && 
                      formData.address.trim() !== '' && 
                      formData.pincode.length === 6 && 
                      !pincodeError && 
                      cart.length > 0;

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormValid) return;
    setIsSubmitting(true);

    if (paymentMethod === 'COD') {
      await saveOrderToDatabase('Cash on Delivery', 'N/A');
    } else {
      await initiateRazorpayPayment();
    }
  };

  const initiateRazorpayPayment = async () => {
    try {
      const res = await fetch('/api/razorpay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: finalAmountToPay })
      });
      
      const orderData = await res.json();

      if (orderData.error) {
        alert("API Error: " + orderData.error);
        setIsSubmitting(false);
        return;
      }

      const options = {
        key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID, 
        amount: orderData.amount,
        currency: orderData.currency,
        name: 'Vadodara Cart',
        description: 'Quick Commerce Order',
        order_id: orderData.id,
        handler: async function (response: any) {
          await saveOrderToDatabase('Paid Online (Verified)', response.razorpay_payment_id);
        },
        prefill: { name: formData.name, contact: formData.phone },
        theme: { color: '#2563eb' },
        modal: {
          ondismiss: function () {
            setIsSubmitting(false);
          }
        }
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', function (response: any) {
        setIsSubmitting(false);
        alert('Payment failed. Reason: ' + response.error.description);
      });
      rzp.open();
      
    } catch (err) {
      setIsSubmitting(false);
      alert("Something went wrong contacting the payment server.");
      console.error(err);
    }
  };

  const saveOrderToDatabase = async (status: string, paymentRef: string) => {
    const fullAddress = `${formData.address}, Pincode: ${formData.pincode}`;
    const { error } = await supabase.from('orders').insert([{
      customer_name: formData.name,
      phone: formData.phone,
      address: fullAddress,
      cart_items: cart, 
      total_amount: finalAmountToPay,
      payment_method: status
    }]);

    setIsSubmitting(false);

    if (!error) {
      setOrderSuccess(true);
      setCart([]); 
      setFormData({ name: '', phone: '', address: '', pincode: '' });
      setDeliveryFee(0);
    } else {
      alert("Something went wrong saving the order.");
    }
  };

  const categoryTabs = [
    { id: 'Grocery', label: 'For You', icon: '🛍️' },
    { id: 'Milk', label: 'Daily Milk', icon: '🥛' },
    { id: 'Flower', label: 'Flowers', icon: '🌸' }
  ];

  const displayedProducts = searchQuery.trim() !== ''
    ? products.filter(p => p.name.toLowerCase().includes(searchQuery.toLowerCase()))
    : products.filter(p => p.category === activeTab);

  return (
    <main className="min-h-screen bg-gray-50 pb-32 font-sans relative text-gray-900">
      
      <div className="sticky top-0 z-20 bg-white">
        <header className="bg-blue-600 text-white p-6 pb-5 shadow-md">
          <h1 className="text-3xl font-extrabold tracking-tight">Vadodara Cart</h1>
          <p className="text-blue-100 text-sm mt-1 mb-4">Delivering to Manjalpur & Makarpura</p>
          
          <div className="relative">
            <span className="absolute left-4 top-3 text-gray-400 text-lg">🔍</span>
            <input 
              type="text" 
              placeholder="Search groceries, milk, flowers..." 
              className="w-full pl-12 pr-10 py-3 rounded-xl text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-300 shadow-sm font-medium"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery('')} 
                className="absolute right-4 top-3 text-gray-400 hover:text-gray-600 font-bold"
              >
                ✕
              </button>
            )}
          </div>
        </header>

        <nav className="bg-white border-b border-gray-200 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          <div className="max-w-6xl mx-auto flex px-4 gap-6">
            {categoryTabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  setSearchQuery(''); 
                }}
                className={`flex flex-col items-center pt-4 pb-3 px-2 border-b-4 ${activeTab === tab.id && !searchQuery ? 'border-blue-600 text-gray-900' : 'border-transparent text-gray-500'}`}
              >
                <div className="text-3xl p-3 bg-gray-50 rounded-2xl mb-2">{tab.icon}</div>
                <span className={`text-sm ${activeTab === tab.id && !searchQuery ? 'font-bold' : 'font-medium'}`}>{tab.label}</span>
              </button>
            ))}
          </div>
        </nav>
      </div>

      <div className="max-w-6xl mx-auto px-4 mt-6">
        {searchQuery && (
          <p className="font-bold text-gray-600 mb-4">
            Search results for <span className="text-blue-600">"{searchQuery}"</span>
          </p>
        )}

        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {displayedProducts.length > 0 ? (
              displayedProducts.map(p => (
                  <ProductCard 
                    key={p.id} 
                    product={p} 
                    cart={cart} 
                    onAdd={addToCart} 
                    onRemove={removeFromCart} 
                  />
              ))
            ) : (
              <div className="col-span-full text-center py-12">
                <div className="text-5xl mb-4">🧐</div>
                <h3 className="text-xl font-bold text-gray-800">No items found</h3>
                <p className="text-gray-500 mt-2">Try searching for something else or browse our categories.</p>
                <button onClick={() => setSearchQuery('')} className="mt-6 bg-blue-100 text-blue-700 font-bold px-6 py-2 rounded-lg">
                  Clear Search
                </button>
              </div>
            )}
        </div>
      </div>

      {!showCheckout && cartItemCount > 0 && (
        <div className="fixed bottom-0 left-0 right-0 bg-white p-4 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)] z-40 border-t border-gray-200">
          <div className="max-w-6xl mx-auto flex justify-between items-center">
            <div>
              <p className="text-sm font-bold text-gray-600">{cartItemCount} Item(s)</p>
              <p className="text-2xl font-black text-gray-900">₹{cartTotal}</p>
            </div>
            {/* ⚡ DIRECT TO CHECKOUT (GUEST MODE) */}
            <button onClick={() => setShowCheckout(true)} className="bg-green-600 text-white font-bold px-8 py-3 rounded-xl shadow-md hover:bg-green-700">
              Checkout
            </button>
          </div>
        </div>
      )}

      {showCheckout && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            {orderSuccess ? (
              <div className="text-center py-8">
                <div className="text-6xl mb-4">🎉</div>
                <h2 className="text-2xl font-black text-gray-900">Order Confirmed!</h2>
                <p className="text-gray-600 mt-2">Your items will be delivered as scheduled.</p>
                <button onClick={() => { setOrderSuccess(false); setShowCheckout(false); }} className="bg-blue-600 text-white font-bold px-6 py-3 rounded-xl w-full mt-6 shadow-md hover:bg-blue-700">Back to Store</button>
              </div>
            ) : (
              <form onSubmit={handleCheckoutSubmit} className="space-y-4">
                <h2 className="text-2xl font-black text-gray-900">Checkout</h2>
                
                <div className="bg-gray-50 p-3 rounded-lg border border-gray-200 max-h-48 overflow-y-auto mb-2">
                  {cart.map((item, index) => (
                    <div key={`${item.id}-${item.date || 'none'}-${index}`} className="flex flex-col text-sm text-gray-700 mb-3 border-b border-gray-200 pb-3 last:border-0 last:mb-0 last:pb-0">
                      <div className="flex justify-between items-start mb-2">
                        <span className="font-bold text-gray-900 pr-2">
                          {item.name} 
                          {item.date && <span className="ml-2 inline-block text-[10px] bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full font-black tracking-wide border border-blue-200">📅 {item.date}</span>}
                        </span>
                        <span className="font-bold text-green-700 whitespace-nowrap">₹{item.your_selling_price * item.quantity}</span>
                      </div>
                      
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-gray-500 font-medium">₹{item.your_selling_price} / each</span>
                        <div className="flex items-center bg-white border border-gray-300 text-gray-800 rounded-lg overflow-hidden shadow-sm">
                          <button type="button" onClick={() => removeFromCart(item.id, item.date ? [item.date] : undefined)} className="px-3 py-1 bg-gray-100 hover:bg-gray-200 font-black text-sm transition-colors">−</button>
                          <span className="w-8 text-center font-black text-sm">{item.quantity}</span>
                          <button type="button" onClick={() => addToCart(item, item.date ? [item.date] : undefined)} className="px-3 py-1 bg-gray-100 hover:bg-gray-200 font-black text-sm transition-colors">+</button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                
                <div className="bg-gray-50 p-3 rounded-lg text-sm border border-gray-200">
                  <div className="flex justify-between text-gray-700 mb-1">
                    <span className="font-medium">Cart Total:</span> 
                    <span className="font-bold text-gray-900">₹{cartTotal}</span>
                  </div>
                  <div className="flex justify-between items-center text-gray-700 mb-2">
                    <span className="font-medium">Delivery Fee:</span> 
                    <span className="font-bold text-gray-900">
                      {deliveryFee > 0 ? `₹${deliveryFee}` : 'Enter Pincode'}
                    </span>
                  </div>
                  <div className="flex justify-between font-black text-lg text-gray-900 mt-2 pt-2 border-t border-gray-200">
                    <span>To Pay:</span> 
                    <span className="text-green-700">₹{finalAmountToPay}</span>
                  </div>
                </div>

                <input required type="text" placeholder="Full Name" className="w-full border border-gray-300 rounded-xl p-3 text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 placeholder-gray-400" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
                
                <div>
                  <input required type="tel" maxLength={10} placeholder="10-Digit Mobile Number" className={`w-full border rounded-xl p-3 text-gray-900 bg-white focus:outline-none focus:ring-2 placeholder-gray-400 tracking-widest ${formData.phone.length > 0 && formData.phone.length !== 10 ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'}`} value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value.replace(/\D/g, '').slice(0, 10)})} />
                  {formData.phone.length > 0 && formData.phone.length !== 10 && (
                    <p className="text-red-500 text-xs font-bold mt-1 ml-1">Must be exactly 10 digits.</p>
                  )}
                </div>
                
                <div>
                  <input required maxLength={6} type="text" placeholder="6-Digit Pincode (e.g. 390010)" className={`w-full border rounded-xl p-3 text-gray-900 bg-white focus:outline-none focus:ring-2 placeholder-gray-400 tracking-widest ${pincodeError ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'}`} value={formData.pincode} onChange={e => setFormData({...formData, pincode: e.target.value.replace(/\D/g, '')})} />
                  {pincodeError && <p className="text-red-500 text-xs font-bold mt-1 ml-1">Sorry, we don't deliver to this area yet.</p>}
                  {formData.pincode.length === 6 && !pincodeError && <p className="text-green-600 text-xs font-bold mt-1 ml-1">✓ Delivery available in this zone.</p>}
                </div>

                <textarea required placeholder="Full Address (House No, Building, Area)" className="w-full border border-gray-300 rounded-xl p-3 h-20 resize-none text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 placeholder-gray-400" value={formData.address} onChange={e => setFormData({...formData, address: e.target.value})} />
                
                <div className="pt-2">
                  <div className="flex gap-3">
                    <label className={`flex-1 border-2 p-3 rounded-xl flex items-center justify-center cursor-pointer transition-all ${paymentMethod === 'COD' ? 'bg-orange-50 border-orange-500 text-orange-700 font-bold' : 'bg-white border-gray-200 text-gray-600 font-medium'}`}>
                      <input type="radio" name="payment" value="COD" className="hidden" checked={paymentMethod === 'COD'} onChange={() => setPaymentMethod('COD')} />
                      💵 Cash
                    </label>
                    <label className={`flex-1 border-2 p-3 rounded-xl flex items-center justify-center cursor-pointer transition-all ${paymentMethod === 'UPI_ONLINE' ? 'bg-blue-50 border-blue-500 text-blue-700 font-bold' : 'bg-white border-gray-200 text-gray-600 font-medium'}`}>
                      <input type="radio" name="payment" value="UPI_ONLINE" className="hidden" checked={paymentMethod === 'UPI_ONLINE'} onChange={() => setPaymentMethod('UPI_ONLINE')} />
                      📱 Pay Online
                    </label>
                  </div>
                </div>

                <button disabled={isSubmitting || !isFormValid} type="submit" className="bg-slate-900 text-white font-black py-4 rounded-xl w-full mt-4 shadow-lg hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed">
                  {isSubmitting ? "Processing..." : `Place Order • ₹${finalAmountToPay}`}
                </button>
                <button type="button" onClick={() => { setShowCheckout(false); setIsSubmitting(false); }} className="w-full text-center text-gray-500 font-bold py-2 hover:text-gray-800">Cancel</button>
              </form>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

function ProductCard({ product, cart, onAdd, onRemove }: { product: any, cart: any[], onAdd: (p: any, dates?: string[]) => void, onRemove: (id: any, dates?: string[]) => void }) {
  
  const isMilk = product.category === 'Milk';

  const [next7Days] = useState(() => {
    return Array.from({length: 7}, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() + 1 + i);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });
  });

  const [selectedDates, setSelectedDates] = useState<string[]>([next7Days[0]]);

  const toggleDate = (date: string) => {
    setSelectedDates(prev => 
      prev.includes(date) ? prev.filter(d => d !== date) : [...prev, date].sort()
    );
  };
  
  const referenceDate = selectedDates[0];
  const quantity = isMilk && selectedDates.length > 0
    ? cart.find(c => c.id === product.id && c.date === referenceDate)?.quantity || 0
    : (!isMilk ? cart.find(c => c.id === product.id && !c.date)?.quantity || 0 : 0);

  return (
    <div className="bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-200 p-4 hover:shadow-md transition-shadow flex flex-col h-full text-gray-900">
      <div className="h-32 flex items-center justify-center bg-white mb-2">
        <img src={product.image_url} alt={product.name} className="max-h-full object-contain mix-blend-multiply" />
      </div>
      <div className="flex-grow flex flex-col">
        <h3 className="text-sm font-bold mt-auto line-clamp-2 text-gray-800">{product.name}</h3>
        <span className="text-xs font-semibold text-gray-500 bg-gray-100 self-start px-2 py-1 rounded mt-2 mb-1">{product.unit || '1 pc'}</span>
        
        <div className="mt-1 flex flex-col space-y-0.5">
          <div className="text-[11px] font-medium text-gray-400 min-h-[16px]">
            {product.mrp > product.your_selling_price && (
              <span className="line-through decoration-red-500 font-bold">MRP: ₹{product.mrp}</span>
            )}
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-xs font-bold text-green-600">Our Price:</span>
            <span className="text-xl font-black text-green-700 leading-tight">
              ₹{product.your_selling_price}
            </span>
          </div>
        </div>
        
        {isMilk && (
          <div className="mt-2 bg-blue-50 p-2 rounded-lg border border-blue-100 shadow-inner">
            <label className="text-[10px] uppercase font-black text-blue-600 block mb-2 tracking-wider">📅 Select Delivery Days</label>
            <div className="flex gap-2 overflow-x-auto pb-2 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
              {next7Days.map(date => {
                const d = new Date(date);
                const dayName = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()];
                const dayNum = d.getDate();
                const isSelected = selectedDates.includes(date);

                return (
                  <button
                    key={date}
                    type="button"
                    onClick={() => toggleDate(date)}
                    className={`flex-shrink-0 flex flex-col items-center justify-center w-11 h-11 rounded-lg border text-xs font-bold transition-all ${
                      isSelected ? 'bg-blue-600 text-white border-blue-600 shadow-md transform scale-105' : 'bg-gray-50 text-gray-500 border-gray-200 hover:border-blue-300'
                    }`}
                  >
                    <span className="text-[9px] uppercase leading-none mb-0.5">{dayName}</span>
                    <span className="text-sm leading-tight">{dayNum}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {selectedDates.length === 0 && isMilk ? (
         <button disabled type="button" className="w-full bg-gray-100 text-gray-400 font-bold py-2 rounded-lg mt-3 border border-gray-200 cursor-not-allowed text-sm">Pick a Day</button>
      ) : quantity > 0 ? (
        <div className="flex items-center bg-green-600 text-white rounded-lg mt-3 overflow-hidden shadow-sm">
          <button type="button" onClick={() => onRemove(product.id, isMilk ? selectedDates : undefined)} className="w-1/3 py-2 hover:bg-green-700 font-black text-lg transition-colors">−</button>
          <span className="w-1/3 text-center font-black">{quantity}</span>
          <button type="button" onClick={() => onAdd(product, isMilk ? selectedDates : undefined)} className="w-1/3 py-2 hover:bg-green-700 font-black text-lg transition-colors">+</button>
        </div>
      ) : (
        <button type="button" onClick={() => onAdd(product, isMilk ? selectedDates : undefined)} className="w-full bg-blue-50 text-blue-700 font-bold py-2 rounded-lg mt-3 border border-blue-200 hover:bg-blue-600 hover:text-white transition-colors text-sm">
          {selectedDates.length > 1 ? `ADD (${selectedDates.length} DAYS)` : 'ADD'}
        </button>
      )}
    </div>
  );
}