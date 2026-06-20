"use client";

import { useEffect, useState } from 'react';
import { supabase } from '../../utils/supabase';

export default function AdminDashboard() {
  // Security States
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState(false);

  // Data States
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Handle Password Login
  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (password === 'vadodara123') { 
      setIsAuthenticated(true);
      setLoginError(false);
    } else {
      setLoginError(true);
    }
  };

  // Only fetch orders AFTER they log in
  useEffect(() => {
    if (isAuthenticated) {
      fetchOrders();
    }
  }, [isAuthenticated]);

  async function fetchOrders() {
    setLoading(true);
    const { data } = await supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (data) setOrders(data);
    setLoading(false);
  }

  async function updateStatus(orderId: number, currentStatus: string) {
    const newStatus = currentStatus === 'Pending' ? 'Out for Delivery' : 'Delivered';
    await supabase.from('orders').update({ status: newStatus }).eq('id', orderId);
    fetchOrders(); 
  }

  // ==========================================
  // VIEW 1: THE LOGIN SCREEN
  // ==========================================
  if (!isAuthenticated) {
    return (
      <main className="min-h-screen bg-slate-900 flex items-center justify-center p-4 font-sans">
        <div className="bg-white p-8 rounded-3xl shadow-2xl max-w-sm w-full text-center">
          <div className="text-5xl mb-4">🔐</div>
          <h1 className="text-2xl font-black text-slate-800 mb-2">Admin Access</h1>
          <p className="text-slate-500 text-sm mb-6">Enter password to view live orders.</p>
          
          <form onSubmit={handleLogin}>
            <input 
              type="password" 
              placeholder="Enter Password" 
              className="w-full border-2 border-slate-200 rounded-xl p-4 text-center text-lg font-bold tracking-widest focus:border-blue-500 outline-none mb-4"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {loginError && <p className="text-red-500 font-bold text-sm mb-4">Incorrect password!</p>}
            <button type="submit" className="w-full bg-blue-600 text-white font-black text-lg py-4 rounded-xl hover:bg-blue-700 transition-colors shadow-lg">
              Unlock Dashboard
            </button>
          </form>
        </div>
      </main>
    );
  }

  // ==========================================
  // VIEW 2: THE SECURE MISSION CONTROL
  // ==========================================
  return (
    <main className="min-h-screen bg-slate-100 p-6 font-sans">
      <div className="max-w-6xl mx-auto">
        <div className="flex justify-between items-center mb-8 bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
          <div>
            <h1 className="text-3xl font-black text-slate-800">Mission Control</h1>
            <p className="text-slate-500 mt-1">Live Order Management</p>
          </div>
          <button onClick={fetchOrders} className="bg-blue-100 text-blue-700 px-4 py-2 rounded-lg font-bold hover:bg-blue-200 transition-colors">
            ↻ Refresh Orders
          </button>
        </div>

        {loading ? (
          <p className="text-center text-slate-500 font-bold text-lg mt-10">Loading orders...</p>
        ) : orders.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-2xl border border-slate-200">
            <p className="text-4xl mb-4">📭</p>
            <h2 className="text-xl font-bold text-slate-700">No orders yet</h2>
          </div>
        ) : (
          <div className="space-y-6">
            {orders.map((order) => (
              <div key={order.id} className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col md:flex-row gap-6">
                
                {/* 1. Customer Details */}
                <div className="md:w-1/3 border-b md:border-b-0 md:border-r border-slate-100 pb-4 md:pb-0 md:pr-6">
                  <div className="flex justify-between items-start mb-2">
                    <span className="bg-slate-100 text-slate-600 text-xs font-black px-2 py-1 rounded">ORDER #{order.id}</span>
                    <span className="text-xs text-slate-400 font-medium">
                      {new Date(order.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                    </span>
                  </div>
                  <h3 className="text-xl font-black text-slate-800">{order.customer_name}</h3>
                  <p className="text-blue-600 font-bold mb-2">📞 {order.phone}</p>
                  <p className="text-sm text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100">📍 {order.address}</p>
                </div>

                {/* 2. Cart Items */}
                <div className="md:w-1/3 border-b md:border-b-0 md:border-r border-slate-100 pb-4 md:pb-0 md:pr-6">
                  <h4 className="text-xs font-black text-slate-400 mb-3 uppercase tracking-wider">Cart Items</h4>
                  <ul className="space-y-2 text-sm text-slate-700 max-h-32 overflow-y-auto pr-2">
                    {order.cart_items.map((item: any, index: number) => (
                      <li key={index} className="flex justify-between border-b border-slate-50 pb-1 last:border-0">
                        <span className="truncate pr-2 font-medium">{item.quantity}x {item.name}</span>
                        <span className="text-slate-500">₹{item.your_selling_price * item.quantity}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* 3. Payment & Actions */}
                <div className="md:w-1/3 flex flex-col justify-between pl-2">
                  <div>
                    <h4 className="text-xs font-black text-slate-400 mb-1 uppercase tracking-wider">Total Amount</h4>
                    <p className="text-3xl font-black text-green-600 mb-2">₹{order.total_amount}</p>
                    
                    {/* COD / UPI Display */}
                    <div className="mb-4">
                      <span className={`inline-block px-3 py-1 rounded-md text-xs font-bold border ${order.payment_method === 'UPI' ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-green-50 border-green-200 text-green-700'}`}>
                        {order.payment_method === 'UPI' ? '📱 Pay via UPI' : '💵 Collect Cash'}
                      </span>
                    </div>

                    <p className="text-sm text-slate-500 mb-1">Status:</p>
                    <span className={`inline-block px-3 py-1 rounded-full text-sm font-bold ${
                      order.status === 'Pending' ? 'bg-yellow-100 text-yellow-800' : 
                      order.status === 'Out for Delivery' ? 'bg-blue-100 text-blue-800' : 
                      'bg-green-100 text-green-800'
                    }`}>
                      {order.status}
                    </span>
                  </div>
                  {order.status !== 'Delivered' && (
                    <button onClick={() => updateStatus(order.id, order.status)} className="mt-4 w-full bg-slate-900 text-white font-bold py-3 rounded-xl hover:bg-slate-800 transition-colors shadow-md">
                      {order.status === 'Pending' ? 'Mark "Out for Delivery" 🛵' : 'Mark "Delivered" ✅'}
                    </button>
                  )}
                </div>

              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}