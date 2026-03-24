import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Upload, Send, User, Receipt, Calculator, ChevronRight, Trash2, Plus } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ReceiptData, ReceiptItem, ChatMessage, PersonTotal } from './types';
import { parseReceiptImage, processCommand } from './lib/gemini';

export default function App() {
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [assignments, setAssignments] = useState<Record<string, string[]>>({});
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Scroll to bottom of chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsParsing(true);
    try {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64Data = (reader.result as string).split(',')[1];
        const data = await parseReceiptImage(base64Data, file.type);
        setReceipt(data);
        setMessages([{ role: 'model', text: "Receipt parsed! Now tell me who had what. For example: 'Dhruv had the nachos' or 'Sarah and Sue shared the pizza'." }]);
      };
      reader.readAsDataURL(file);
    } catch (error) {
      console.error("Error parsing receipt:", error);
      const errorMessage = error instanceof Error ? error.message : "Sorry, I couldn't parse that receipt. Please try again.";
      setMessages(prev => [...prev, { role: 'model', text: errorMessage }]);
    } finally {
      setIsParsing(false);
    }
  };

  const handleSendCommand = async () => {
    if (!input.trim() || !receipt || isProcessing) return;

    const userMessage = input.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', text: userMessage }]);
    setIsProcessing(true);

    try {
      const { assignments: newAssignments, feedback } = await processCommand(userMessage, receipt.items, assignments);
      
      const updatedAssignments = { ...assignments };
      newAssignments.forEach(asgn => {
        const item = receipt.items.find(i => i.name.toLowerCase().includes(asgn.itemName.toLowerCase()) || asgn.itemName.toLowerCase().includes(i.name.toLowerCase()));
        if (item) {
          const currentPeople = updatedAssignments[item.id] || [];
          if (!currentPeople.includes(asgn.person)) {
            updatedAssignments[item.id] = [...currentPeople, asgn.person];
          }
        }
      });

      setAssignments(updatedAssignments);
      setMessages(prev => [...prev, { role: 'model', text: feedback }]);
    } catch (error) {
      console.error("Error processing command:", error);
      const errorMessage = error instanceof Error ? error.message : "I had trouble understanding that. Could you try rephrasing?";
      setMessages(prev => [...prev, { role: 'model', text: errorMessage }]);
    } finally {
      setIsProcessing(false);
    }
  };

  const totals = useMemo(() => {
    if (!receipt) return [];

    const personMap: Record<string, number> = {};
    const allPeople = new Set<string>();

    Object.values(assignments).flat().forEach((p: string) => allPeople.add(p));

    allPeople.forEach(person => {
      let subtotal = 0;
      receipt.items.forEach(item => {
        const assignedTo = assignments[item.id] || [];
        if (assignedTo.includes(person)) {
          subtotal += item.price / assignedTo.length;
        }
      });
      personMap[person] = subtotal;
    });

    const subtotalSum = Object.values(personMap).reduce((a, b) => a + b, 0);
    const taxTipRatio = subtotalSum > 0 ? (receipt.tax + receipt.tip) / receipt.subtotal : 0;

    return Array.from(allPeople).map(name => {
      const sub = personMap[name];
      const tax = sub * (receipt.tax / receipt.subtotal);
      const tip = sub * (receipt.tip / receipt.subtotal);
      return {
        name,
        subtotal: sub,
        tax,
        tip,
        total: sub + tax + tip
      };
    });
  }, [receipt, assignments]);

  const removeItemAssignment = (itemId: string, person: string) => {
    setAssignments(prev => ({
      ...prev,
      [itemId]: prev[itemId].filter(p => p !== person)
    }));
  };

  return (
    <div className="flex h-screen bg-zinc-50 font-sans text-zinc-900 overflow-hidden">
      {/* Left Pane: Receipt Items */}
      <div className="w-1/2 border-r border-zinc-200 flex flex-col bg-white">
        <header className="p-6 border-b border-zinc-100 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Receipt Items</h1>
            <p className="text-sm text-zinc-500">AI-parsed items from your receipt</p>
          </div>
          <button 
            onClick={() => fileInputRef.current?.click()}
            disabled={isParsing}
            className="flex items-center gap-2 px-4 py-2 bg-zinc-900 text-white rounded-full hover:bg-zinc-800 transition-colors disabled:opacity-50"
          >
            {isParsing ? <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" /> : <Upload size={18} />}
            <span>{receipt ? 'Upload New' : 'Upload Receipt'}</span>
          </button>
          <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept="image/*" className="hidden" />
        </header>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {!receipt && !isParsing && (
            <div className="h-full flex flex-col items-center justify-center text-zinc-400 space-y-4">
              <Receipt size={48} strokeWidth={1} />
              <p>Upload a receipt to get started</p>
            </div>
          )}

          {isParsing && (
            <div className="space-y-4">
              {[1, 2, 3, 4].map(i => (
                <div key={i} className="h-16 bg-zinc-100 animate-pulse rounded-xl" />
              ))}
            </div>
          )}

          {receipt && (
            <div className="space-y-3">
              {receipt.items.map((item) => (
                <motion.div 
                  layout
                  key={item.id}
                  className="p-4 rounded-2xl border border-zinc-100 bg-zinc-50/50 hover:bg-zinc-50 transition-colors"
                >
                  <div className="flex justify-between items-start mb-2">
                    <span className="font-medium">{item.name}</span>
                    <span className="font-mono text-sm">${item.price.toFixed(2)}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <AnimatePresence>
                      {assignments[item.id]?.map(person => (
                        <motion.span 
                          initial={{ scale: 0.8, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0.8, opacity: 0 }}
                          key={person}
                          className="inline-flex items-center gap-1 px-2 py-1 bg-white border border-zinc-200 rounded-full text-xs font-medium text-zinc-600"
                        >
                          <User size={12} />
                          {person}
                          <button onClick={() => removeItemAssignment(item.id, person)} className="hover:text-red-500">
                            <Trash2 size={10} />
                          </button>
                        </motion.span>
                      ))}
                    </AnimatePresence>
                    {!assignments[item.id]?.length && (
                      <span className="text-[10px] uppercase tracking-wider text-zinc-400 font-bold">Unassigned</span>
                    )}
                  </div>
                </motion.div>
              ))}
              
              <div className="mt-8 pt-6 border-t border-zinc-100 space-y-2 text-sm text-zinc-500">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="font-mono">${receipt.subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tax</span>
                  <span className="font-mono">${receipt.tax.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tip</span>
                  <span className="font-mono">${receipt.tip.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-lg font-bold text-zinc-900 pt-2">
                  <span>Total</span>
                  <span className="font-mono">${receipt.total.toFixed(2)}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Pane: Chat & Summary */}
      <div className="w-1/2 flex flex-col bg-zinc-50">
        {/* Summary Section */}
        <div className="p-6 bg-white border-b border-zinc-200">
          <div className="flex items-center gap-2 mb-4">
            <Calculator size={20} className="text-zinc-400" />
            <h2 className="text-lg font-bold">Split Summary</h2>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {totals.length === 0 ? (
              <p className="col-span-2 text-sm text-zinc-400 italic">No assignments yet. Use the chat below to assign items.</p>
            ) : (
              totals.map(person => (
                <motion.div 
                  layout
                  key={person.name}
                  className="p-4 rounded-2xl bg-zinc-900 text-white"
                >
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-sm font-medium opacity-70">{person.name}</span>
                    <span className="text-xs opacity-50">Total</span>
                  </div>
                  <div className="text-2xl font-bold font-mono">${person.total.toFixed(2)}</div>
                  <div className="mt-2 pt-2 border-t border-white/10 text-[10px] flex justify-between opacity-60">
                    <span>Base: ${person.subtotal.toFixed(2)}</span>
                    <span>+ Tax/Tip</span>
                  </div>
                </motion.div>
              ))
            )}
          </div>
        </div>

        {/* Chat Section */}
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {messages.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-zinc-400 text-center px-12 space-y-2">
                <p className="font-medium">Welcome to Bill Splitter AI</p>
                <p className="text-sm">Upload a receipt, then tell me who shared what. I'll handle the math!</p>
              </div>
            )}
            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] p-4 rounded-2xl text-sm ${
                  msg.role === 'user' 
                    ? 'bg-zinc-200 text-zinc-900 rounded-tr-none' 
                    : 'bg-white border border-zinc-200 text-zinc-600 rounded-tl-none shadow-sm'
                }`}>
                  {msg.text}
                </div>
              </div>
            ))}
            {isProcessing && (
              <div className="flex justify-start">
                <div className="bg-white border border-zinc-200 p-4 rounded-2xl rounded-tl-none shadow-sm flex gap-1">
                  <span className="w-1.5 h-1.5 bg-zinc-300 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-1.5 h-1.5 bg-zinc-300 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="w-1.5 h-1.5 bg-zinc-300 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Chat Input */}
          <div className="p-6 bg-white border-t border-zinc-200">
            <div className="relative">
              <input 
                type="text" 
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSendCommand()}
                placeholder={receipt ? "e.g. Dhruv had the nachos..." : "Upload a receipt first..."}
                disabled={!receipt || isProcessing}
                className="w-full pl-4 pr-12 py-3 bg-zinc-100 border-none rounded-2xl focus:ring-2 focus:ring-zinc-900 transition-all disabled:opacity-50"
              />
              <button 
                onClick={handleSendCommand}
                disabled={!receipt || isProcessing || !input.trim()}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 bg-zinc-900 text-white rounded-xl hover:bg-zinc-800 transition-colors disabled:opacity-50"
              >
                <Send size={18} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
