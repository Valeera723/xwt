export interface ReceiptItem {
  id: string;
  name: string;
  price: number;
}

export interface ReceiptData {
  items: ReceiptItem[];
  tax: number;
  tip: number;
  subtotal: number;
  total: number;
}

export interface Assignment {
  itemId: string;
  people: string[];
}

export interface PersonTotal {
  name: string;
  subtotal: number;
  tax: number;
  tip: number;
  total: number;
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}
